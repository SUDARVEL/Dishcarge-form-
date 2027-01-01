// Finds the patient details that are printed beside their labels: name, numbers, dates, ward and so on.
import { readDate } from '../dates.js';
import { around, sureText, UNCLEAR } from './lines.js';

const NO = '(?: ?(?:no|number|num|id|#))?\\.?';
const LABELS = [
  [null, `(?:father|mother|husband|wife|guardian|spouse|attendant|relative|hospital|bystander|test|drug|ref)(?:'?s)?(?: ?/ ?\\w+)*(?: name)?|name of (?:the )?(?:father|husband|guardian|hospital|attender|relative)|[swdc] ?/ ?o|address|religion|occupation|phone|mobile|contact|marital status|nationality|referred by|ref(?:erred)?\\.? (?:by|dr)|sample|specimen|collect\\w*|report\\w*|receiv\\w*|print\\w*|bed(?: ?no)?|room(?: no)?|bill(?: no)?|lab(?: no| id)|barcode|date of birth|d\\.?o\\.?b|blood group|state|city|pin(?: code)?|email|insurance|diagnosis|category|payer|informant|time|visit(?: no)?|order(?: no)?|accession(?: no)?`],
  ['abha', 'abha(?: ?(?:id|no|number|address))*'],
  ['mlc', '(?:mlc|medico ?-?legal(?: case)?)(?: ?(?:status|no|number|case))*'],
  ['uhid', `(?:uhid|u\\.h\\.i\\.d|umr|mrn|mrd|mr|hospital|patient id|registration|regn?|op)${NO}`],
  ['ip', `(?:i\\.?p\\.?(?:d)?|in-? ?patient|admission|adm)(?: ?(?:no|number|id|#))\\.?|ip|ipd`],
  ['sexAge', '(?:age|gender|sex) ?[/&]? ?(?:age|gender|sex)'], ['age', 'age'], ['sex', 'gender|sex'],
  ['admit', '(?:date ?(?:&|and|/)? ?(?:time)? ?of admission|admission date(?: ?(?:&|and|/) ?time)?|admit(?:ted)? (?:date|on)(?: ?(?:&|and|/) ?time)?|admitted|d\\.?o\\.?a)'],
  ['discharge', '(?:date ?(?:&|and|/)? ?(?:time)? ?of discharge|discharge date(?: ?(?:&|and|/) ?time)?|discharged on|d\\.?o\\.?d)'],
  ['department', '(?:department|dept|speciality|specialty)(?: name)?\\.?'],
  ['doctor', '(?:treating |admitting |consulting |primary )?(?:consultant|doctor|physician)(?: ?(?:name|in ?-?charge))?|admitted under|under (?:dr|doctor)'],
  ['ward', 'ward(?: ?(?:name|no|/ ?bed(?: ?no)?))*'], ['unit', 'unit(?: ?(?:name|no))?'],
  ['name', "(?:patient(?:'?s)?|pt\\.?) ?name|name of (?:the )?patient|name"],
].map(([id, p]) => [id, p]);
const FIND = LABELS.map(([id, p]) => [id, new RegExp(`(?<![\\p{L}\\p{N}])(?:${p})(?![\\p{L}\\p{N}])(?= *[:\\-–]|  |$)`, 'giu')]);

/** All labels in a row with their place: [{ id, start, end }]. A label is followed by ":" or ends its cell. */
function labelsIn(text) {
  const all = FIND.flatMap(([id, r], rank) => [...text.matchAll(r)].map(m => ({ id, rank, start: m.index, end: m.index + m[0].length })))
    // "Ward" inside "Female Medical Ward" is not a label. A label starts a cell or has a colon.
    .filter(l => l.start === 0 || /  $/.test(text.slice(0, l.start)) || /^ *:/.test(text.slice(l.end))).sort((a, b) => a.start - b.start || b.end - a.end || a.rank - b.rank), out = [];
  for (const l of all) if (!out.length || l.start >= out.at(-1).end) out.push(l);
  return out;
}
// A capital I is easily read as 1. "1P26..." beside "IP No" is not safe to offer.
const number = t => (/^[1l|]P/.test(t) ? '' : /\d/.test(t) && t.replace(/\s/g, '').length > 2 ? t.replace(/\s*([/\-])\s*/g, '$1') : '');
const CHECK = {
  ip: number, uhid: number, abha: number,
  name: t => (/\p{L}{2}/u.test(t) && !/\d/.test(t) ? t : ''),
  age: t => t.match(/^\d{1,3}(?: ?(?:y(?:ea)?rs?|y|m(?:onth)?s?|d(?:ay)?s?))?\.?(?![\d/])/i)?.[0] ?? '',
  sex: t => t.match(/^(?:male|female|m|f|transgender|other)\b/i)?.[0] ?? '',
  sexAge: t => (/\d/.test(t) && /\b(?:male|female|m|f)\b|\d ?[ymf]/i.test(t) ? t : ''),
  admit: t => (readDate(t) === null ? '' : t), discharge: t => (readDate(t) === null ? '' : t),
};

/** Gives [{ id, text, sure, box }]. text is "unclear" where something is written but could not be read well. */
export function findFields(rows) {
  const out = [];
  for (const [n, r] of rows.entries()) {
    if (/\b(reference|range|results?)\b/i.test(r.text) && !r.text.includes(':')) continue; // the top line of a table of tests
    // Two spaces mark a wide gap, so that a value ends where the next column starts.
    let text = ''; const places = [];
    r.cells.forEach((c, i) => { if (i) text += '  '; c.words.forEach((w, j) => { if (j) text += ' '; places.push({ w, from: text.length, to: text.length + w.text.length }); text += w.text; }); });
    const labels = labelsIn(text);
    labels.forEach((l, i) => {
      if (!l.id) return;
      const until = labels[i + 1]?.start ?? text.length;
      let words = places.filter(p => p.to > l.end && p.from < until).map(p => (p.from < l.end || p.to > until ? { ...p, w: { ...p.w, text: text.slice(Math.max(p.from, l.end), Math.min(p.to, until)) } } : p));
      // A colon is easily read as a doubtful "1" or "I".
      while (words.length && (/^[:;.\-–]*$/.test(words[0].w.text) || (words.length > 1 && words[0].w.sure < 50 && /^[1Il|]$/.test(words[0].w.text)))) words.shift();
      if (words.length) words[0] = { ...words[0], w: { ...words[0].w, text: words[0].w.text.replace(/^[:;.\-–]+/, '') } };
      const gap = words.findIndex((p, j) => j && /  /.test(text.slice(words[j - 1].to, p.from)));
      if (gap > 0) words = words.slice(0, gap);
      if (!words.length || !words.some(p => /[\p{L}\p{N}]/u.test(p.w.text))) return;
      const ws = words.map(p => p.w), said = sureText(ws, 0), plain = ws.map(w => w.text).join(' '), box = around([{ box: places.find(p => p.to > l.start).w.box }, ...ws]);
      const value = said.includes(UNCLEAR) ? UNCLEAR : (CHECK[l.id] ?? (t => t))(said);
      if (value) out.push({ id: l.id, text: value.length > 80 ? UNCLEAR : value, sure: Math.min(...ws.map(w => w.sure)), box, n });
      else if (/\d/.test(plain) || l.id === 'name') out.push({ id: l.id, text: UNCLEAR, sure: 0, box, n });
    });
  }
  return out;
}
