// Finds test results on a printed laboratory page: name, value and date.
import { readDate } from '../dates.js';
import { join, sureText, UNCLEAR } from './lines.js';
import { BLOOD, URINE, OTHER } from './lab-names.js';

const DATE = /(?<!\d)\d{1,2} ?[/.-] ?(?:\d{1,2}|[a-z]{3,9}) ?[/.-] ?(?:\d{4}|\d{2})(?!\d)/gi, TIME = /\b\d{1,2}[:.]\d{2}(?: ?[ap]m)?\b/i;
const NUMBER = /^[<>]?\d[\d,]*(?:\.\d+)?$/, WORDS = /^(?:nil|absent|present|negative|positive|trace|traces|reactive|non[- ]?reactive|not|detected|occasional|few|plenty|normal|seen|\++|\d\+|acidic|alkaline|neutral)$/i;
const RANGE = /\d ?[-–] ?\d|\bto\b|^[<>]/;
const SURE = 50; // check-twice.js also asks for two readings that agree
// Results that are printed with a decimal point. Without one, the point was probably lost in the photo.
const POINT = new Set(['HB/PCV0', 'RBC0', 'PT / INR1', 'HBA1C0', 'CREATININE0', 'SODIUM / POTASSIUM1', 'CALCIUM / PHOSPHOROUS / MAGNESIUM0', 'CALCIUM / PHOSPHOROUS / MAGNESIUM1', 'CALCIUM / PHOSPHOROUS / MAGNESIUM2', 'URIC ACID0', 'BILIRUBIN TOTAL / DIRECT0', 'BILIRUBIN TOTAL / DIRECT1', 'TOTAL PROTEIN0', 'ALBUMIN / GLOBULIN0', 'ALBUMIN / GLOBULIN1', 'SP. GRAVITY / PH0']);
const pointLost = (hit, text, row) => /^\d+$/.test(text) && (POINT.has(`${hit?.x[1]}${hit?.x[2] ?? 0}`) || /\d\.\d+ ?[-–] ?\d+\.\d/.test(row));
const mid = b => (b[0] + b[2]) / 2;
const tidyDate = t => t.replace(/ ?([/.-]) ?/g, '$1');

/** The date a sample was taken. The day of collection is better than the day of the report. Null when the page does not say it clearly. */
export function pageDate(rows) {
  const seen = [];
  for (const r of rows) for (const [i, m] of [...r.text.matchAll(DATE)].entries()) {
    const text = tidyDate(m[0]), before = r.text.slice(0, m.index).toLowerCase(), label = before.slice(Math.max(0, ...['collect', 'sample', 'drawn', 'receiv', 'regist', 'report', 'date', 'birth', 'dob', 'print', 'admi', 'discharge', 'expiry'].map(k => before.lastIndexOf(k))));
    if (readDate(text) === null || /birth|dob|print|admi|discharge|expiry/.test(label)) continue;
    const word = join(r.words.filter(w => text.includes(w.text) || w.text.includes(text))), rank = /collect|sample|drawn|taken/.test(label) ? 0 : /receiv|regist/.test(label) ? 1 : /report/.test(label) ? 2 : /date/.test(label) ? 1.5 : 3;
    const after = r.text.slice(m.index + m[0].length, m.index + m[0].length + 14), time = after.match(TIME)?.[0] ?? '';
    seen.push({ text, time, rank, sure: Math.min(...word.words.map(w => w.sure), 100), row: r, i });
  }
  seen.sort((a, b) => a.rank - b.rank);
  const top = seen[0];
  if (!top || top.sure < 70) return null;
  // Two different days with the same kind of label: the app does not choose.
  if (seen.some(x => x.rank === top.rank && readDate(x.text) !== readDate(top.text))) return null;
  return { text: top.text, time: top.time, box: top.row.box };
}

/** The place of the result column. A chart with many dates gives one place for each date. */
function columns(rows, i) {
  const r = rows[i], dates = r.cells.flatMap(c => [...c.text.matchAll(DATE)].map(m => ({ date: tidyDate(m[0]), x: mid(c.box), sure: Math.min(...c.words.map(w => w.sure)) }))).filter(d => readDate(d.date) !== null);
  if (dates.length > 1 && new Set(dates.map(d => d.x)).size === dates.length && !/collect|report|receiv|admi/i.test(r.text)) return { dates, box: r.box };
  const result = r.words.find(w => /^(results?|values?|observed|findings?)\b/i.test(w.text)), test = /\b(test|investigation|parameter|examination|description|units?|range|reference|interval)/i.test(r.text);
  if (!result || !test) return null;
  const gaps = r.cells.map(c => Math.abs(mid(c.box) - mid(result.box))).filter(g => g > result.box[3] - result.box[1]);
  return { x: mid(result.box), left: result.box[0], reach: Math.min(...gaps) * 0.6 };
}

/** The piece of a row that holds one value. */
const pieces = words => { const out = []; for (const w of words) { const last = out.at(-1); if (last && /^[-–]$|^to$/i.test(w.text)) last.words.push(w), last.open = true; else if (last?.open) { last.words.push(w); last.open = false; } else out.push({ words: [w] }); } return out.map(p => join(p.words)); };
function valueAt(words, col, urine) {
  const parts = pieces(words), real = parts.filter(p => urine || !RANGE.test(p.text) || /^[<>] ?\d/.test(p.text)).filter(p => NUMBER.test(p.text.replace(/[*HL]$/i, '')) || WORDS.test(p.text) || (urine && /^\d+ ?[-–] ?\d+$/.test(p.text)));
  const first = parts.findIndex(p => /\d/.test(p.text) || WORDS.test(p.text));
  if (first < 0) return null;
  let p = parts[first];
  if (col) {
    const far = q => Math.min(Math.abs(mid(q.box) - col.x), Math.abs(q.box[0] - col.left));
    if (!real.length) return { text: UNCLEAR, box: p.box };
    p = real.reduce((a, q) => (far(q) < far(a) ? q : a));
    if (far(p) > col.reach) return { text: UNCLEAR, box: p.box }; // the result itself was not seen, only the range beside it
  }
  else if (!real.includes(p)) return { text: UNCLEAR, box: p.box };
  // "NOT DETECTED" and "NON REACTIVE" are two words. Losing the first one would turn the result round.
  const at = parts.indexOf(p), group = [p], near = (a, c) => c.box[0] - a.box[2] < (p.box[3] - p.box[1]) * 1.3;
  if (WORDS.test(p.text)) { for (let i = at - 1; i >= 0 && /^(non|not|no)-?$/i.test(parts[i].text); i--) group.unshift(parts[i]); for (let i = at + 1; i < parts.length && WORDS.test(parts[i].text) && near(parts[i - 1], parts[i]); i++) group.push(parts[i]); }
  const all = join(group.flatMap(g => g.words)), text = all.text.replace(/^(\d[\d.,]*) ?[*HL]$/i, '$1');
  return { text: all.words.every(w => w.sure >= SURE) ? text : UNCLEAR, box: all.box };
}
/** Counts are printed in thousands or lakhs on some reports. The scale is kept, because 1.5 and 1,50,000 are the same count. */
const scaleOf = t => (/lakh|lac\b/i.test(t) ? ' LAKHS' : /(?:x|\*)? ?10 ?[\^*°'"“”]? ?[3e]\b|thou|k\/u/i.test(t) ? ' x10^3' : /mill|10 ?[\^*°'"]? ?6\b/i.test(t) ? ' MILLION' : '');

const find = (list, text) => list.map(x => [x, text.match(x[0])]).filter(x => x[1]).map(([x, m]) => ({ x, len: m[0].length }))[0];

/** Gives { results: [{ kind, row, part, parts, text, date, time, box, line }], date } */
export function findLabs(rows) {
  const day = pageDate(rows), results = [];
  let cols = null, urine = false;
  rows.forEach((r, i) => {
    const t = r.text.trim();
    if (/\burine\b/i.test(t) && /routine|complete|analysis|examination|microscop|r\/e/i.test(t) || /^urinalysis|^complete urine/i.test(t)) { urine = true; cols = null; }
    else if (/ha?ematology|ha?emogram|complete blood|biochemistry|blood count|liver function|renal function|serum|lipid profile|coagulation|thyroid/i.test(t) && !/\d/.test(t)) urine = false;
    const c = columns(rows, i);
    if (c) { cols = c; return; }
    const name = t.replace(/^[\d]{1,2}[.)] */, '').replace(/^[^a-z0-9]+/i, ''), cut = t.length - name.length;
    const hit = urine ? find(URINE, name) : find(BLOOD, name), other = !hit || !hit.x[1] ? find(OTHER, name) : null;
    if (!(hit && hit.x[1]) && !other) return;
    // The words that stand after the name of the test.
    let used = 0; const words = r.words.filter(w => { const start = used; used += w.text.length + 1; return start >= cut + (other ?? hit).len - 1; });
    // "CHOLESTEROL HDL RATIO" or a sentence is not a result line.
    const lead = []; for (const w of words) { if (/\d/.test(w.text) || WORDS.test(w.text)) break; lead.push(w.text); }
    if (lead.length > 5 || /ratio/i.test(lead.join(' '))) return;
    const put = (v, date, time, dateBox, slot = 0) => {
      if (!v) return;
      if (!urine && pointLost(hit, v.text, t)) v.text = UNCLEAR;
      const scale = !urine && hit?.x[1] && /^(RBC|WBC|PLATELETS)$/.test(hit.x[1]) && v.text !== UNCLEAR ? scaleOf(t) : '';
      results.push({ kind: other ? 'other' : urine ? 'urine' : 'blood', row: other ? other.x[1] : hit.x[1], part: hit?.x[2] ?? 0, parts: hit?.x[3] ?? 1, text: v.text + scale, date, time, box: [...r.box], dateBox, n: i, slot });
    };
    if (cols?.dates && !urine) {
      const wide = Math.min(...cols.dates.slice(1).map((d, k) => d.x - cols.dates[k].x)) / 2;
      for (const [k, d] of cols.dates.entries()) {
        const here = words.filter(w => Math.abs(mid(w.box) - d.x) < wide && /\d/.test(w.text));
        if (here.length) { const a = join(here); put({ text: here.length === 1 && NUMBER.test(a.text) && here[0].sure >= SURE ? a.text : UNCLEAR }, d.sure >= SURE ? d.date : '', '', cols.box, k); }
      }
    } else put(valueAt(words, cols, urine), day?.text ?? '', day?.time ?? '', day?.box);
  });
  return { results, date: day };
}

/** What a scan, X-ray, ECG or echo report says under "Impression". */
export function findImpression(rows) {
  const top = rows.slice(0, 14).map(r => r.text), title = top.find(t => /\b(x-? ?ray|ultraso\w+|usg|sonogra\w+|c\.?t\.?|mri|m\.r\.i|echo\w*|ecg|doppler|endoscopy|ogd|colonoscopy|eeg)\b/i.test(t) && t.length < 70);
  const at = rows.findIndex(r => /^(impression|conclusion|opinion)\b/i.test(r.text));
  if (!title || at < 0) return null;
  const lines = [rows[at]];
  for (const r of rows.slice(at + 1, at + 9)) { if (/^(dr\b|signature|consultant|radiologist|reported|verified|\*|end of|note|advi[cs]e|suggest)/i.test(r.text)) break; lines.push(r); }
  const said = sureText(lines.flatMap(r => r.words)).replace(/^(impression|conclusion|opinion)\b[\s:\-]*/i, '');
  return said ? { title: title.replace(/^.*?\b(report of|investigation|study|examination) *[:\-] */i, '').replace(/ *(report|scan report)\b.*$/i, '').replace(/[:\s]+$/, ''), text: said, date: pageDate(rows)?.text ?? '', box: lines.reduce((b, r) => [Math.min(b[0], r.box[0]), Math.min(b[1], r.box[1]), Math.max(b[2], r.box[2]), Math.max(b[3], r.box[3])], [...lines[0].box]) } : null;
}
