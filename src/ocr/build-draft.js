// Puts everything that was read into the record. Every piece is added in [brackets], so it is yellow until a person confirms it.
// Something that is already filled in is never changed.
import TESTS from '../data/tests.json';
import { readDate, oldestFirst, reorderLabs } from '../dates.js';
import { PATIENT_FIELDS, newGiven } from '../state.js';
import { withoutBrackets } from '../layout.js';
import { UNCLEAR } from './lines.js';

const yellow = t => `[${withoutBrackets(t)}]`;
const key = t => withoutBrackets(t).toUpperCase().replace(/[^\p{L}\p{N}]/gu, '');
const empty = t => !String(t ?? '').trim();

/** The value most pages agree on. A clear value always wins over "unclear". */
function choose(found) {
  const groups = new Map();
  for (const f of found.filter(x => x.text !== UNCLEAR)) { const k = key(f.text); if (!groups.has(k)) groups.set(k, []); groups.get(k).push(f); }
  const best = [...groups.values()].sort((a, b) => b.length - a.length || Math.max(...b.map(x => x.sure)) - Math.max(...a.map(x => x.sure)))[0];
  return best?.[0] ?? found[0] ?? null;
}

/** pages: [{ number, id, read }]. Changes record. Gives { sources, notes }. A source says where on which page a text was read. */
export function buildDraft(record, pages) {
  const sources = [], notes = [];
  const from = (label, text, page, box) => sources.push({ label, text: withoutBrackets(text), page: page.id, number: page.number, picture: page.picture, box });
  const each = name => pages.flatMap(p => p.read[name].map(x => ({ ...x, page: p })));

  /* patient details */
  const fields = each('fields'), by = id => fields.filter(f => f.id === id);
  for (const [id, label] of [['ip', 'IP No'], ['uhid', 'UHID No'], ['name', 'patient name']]) {
    const seen = new Map();
    for (const f of by(id)) if (f.text !== UNCLEAR) { const k = key(f.text).replace(/^(MRS|MR|MS|DR)(?=\p{L}{3})/u, ''); if (!seen.has(k)) seen.set(k, f); }
    if (seen.size > 1) notes.push({ alert: true, text: `The ${label} is not the same on every page: ${[...seen.values()].map(f => `${f.text} (page ${f.page.number})`).join(', ')}. If a page is of another patient, press Undo, remove that page in Upload, and make the summary again.` });
  }

  // With two patients in the pages, the app does not choose between them.
  const mixedUp = notes.length ? new Set(['ip', 'uhid', 'name', 'sexAge', 'abha']) : new Set();
  for (const [id, label] of PATIENT_FIELDS) {
    if (!empty(record.patient[id])) continue;
    if (mixedUp.has(id) && (by(id).length || id === 'sexAge')) { record.patient[id] = yellow(UNCLEAR); continue; }
    let f = choose(by(id));
    if (id === 'sexAge' && (!f || f.text === UNCLEAR)) {
      const sex = choose(by('sex')), age = choose(by('age'));
      if (sex || age) f = { text: [sex?.text, age?.text].filter(Boolean).join(' / '), box: (age ?? sex).box, page: (age ?? sex).page };
    }
    if (f) { record.patient[id] = yellow(f.text); from(label, f.text, f.page, f.box); }
  }
  const allergy = pages.find(p => p.read.allergy);
  if (allergy && empty(record.allergy)) { record.allergy = yellow(`ALLERGY: ${allergy.read.allergy.text}`); from('Allergy', record.allergy, allergy, allergy.read.allergy.box); }

  /* printed notes */
  const texts = each('texts'), filled = new Set(Object.keys(record.text).filter(k => !empty(record.text[k])));
  for (const t of texts) {
    if (filled.has(t.id) || key(record.text[t.id]).includes(key(t.text)) && t.text !== UNCLEAR) continue;
    record.text[t.id] = [record.text[t.id], yellow(t.text)].filter(Boolean).join('\n');
    from(`text.${t.id}`, t.text, t.page, t.box);
  }

  /* blood and urine tables */
  const labs = record.labs, colLabel = j => withoutBrackets(labs.cols[j]);
  const results = each('labs'), groups = new Map();
  for (const x of results.filter(r => r.kind === 'blood')) { const k = `${x.page.id}|${x.date}`; if (!groups.has(k)) groups.set(k, []); groups.get(k).push(x); }
  if (groups.size && !labs.rows.length) labs.rows = TESTS.blood.map(n => [n, ...labs.cols.map(() => '')]);
  for (const list of groups.values()) {
    const { date, time } = list[0], cells = new Map();
    for (const x of list) {
      if (!cells.has(x.row)) cells.set(x.row, { parts: Array(x.parts).fill('-'), box: x.box, all: x });
      const c = cells.get(x.row);
      if (c.parts[x.part] !== '-' && c.parts[x.part] !== x.text) c.parts[x.part] = UNCLEAR; // the same test twice on one page with two values
      else c.parts[x.part] = x.text;
      c.box = [Math.min(c.box[0], x.box[0]), Math.min(c.box[1], x.box[1]), Math.max(c.box[2], x.box[2]), Math.max(c.box[3], x.box[3])];
    }
    const rowOf = name => { let i = labs.rows.findIndex(r => key(r[0]) === key(name)); if (i < 0) { labs.rows.push([name, ...labs.cols.map(() => '')]); i = labs.rows.length - 1; } return i; };
    const sameDay = c => date && readDate(c) !== null && Math.floor(readDate(c) / 864e5) === Math.floor(readDate(date) / 864e5);
    // Two parts of one pair can come from two pages of the same day, such as AST on one and ALT on the other.
    const merge = (old, parts) => { if (empty(old)) return parts.join('/'); const o = withoutBrackets(old).split('/'); if (o.length !== parts.length) return null; const m = o.map((v, k) => (v === '-' ? parts[k] : parts[k] === '-' || parts[k] === v ? v : null)); return m.includes(null) ? null : m.join('/'); };
    const fits = j => [...cells].every(([n, c]) => merge(labs.rows[rowOf(n)][j + 1], c.parts) !== null);
    let j = labs.cols.findIndex((c, k) => sameDay(c) && fits(k));
    if (j < 0) {
      const again = labs.cols.some(sameDay);
      labs.cols.push(date ? yellow(again && time ? `${date} ${time}` : date) : ''); labs.rows.forEach(r => r.push('')); j = labs.cols.length - 1;
      if (date) from('date', labs.cols[j], list[0].page, list[0].dateBox ?? list[0].box);
      else notes.push({ text: `Page ${list[0].page.number}: the date of the tests was not clear. Type it above its column in the blood table.` });
    }
    for (const [n, c] of cells) {
      const i = rowOf(n), old = labs.rows[i][j + 1], text = merge(old, c.parts);
      if (!empty(old) && withoutBrackets(old) === text) continue;
      if (!empty(old) && !old.trim().startsWith('[')) continue; // already confirmed
      labs.rows[i][j + 1] = yellow(text); from(`lab.${n}.${colLabel(j)}`, text, c.all.page, c.box);
    }
  }
  const order = oldestFirst(labs.cols);
  if (order) reorderLabs(labs, order);

  const urine = results.filter(r => r.kind === 'urine');
  if (urine.length && !record.urine.rows.some(r => !empty(r[1]))) {
    const first = urine[0].page, mine = urine.filter(x => x.page === first);
    record.urine.rows = TESTS.urine.map(n => [n, '']);
    record.urine.date = mine[0].date ? yellow(mine[0].date) : '';
    if (mine[0].date) from('date', mine[0].date, first, mine[0].dateBox ?? mine[0].box);
    for (const n of TESTS.urine) {
      const hits = mine.filter(x => x.row === n);
      if (!hits.length) continue;
      const parts = Array(hits[0].parts).fill('-');
      for (const x of hits) parts[x.part] = parts[x.part] === '-' || parts[x.part] === x.text ? x.text : hits[0].parts === 1 ? `${parts[x.part]} / ${x.text}` : UNCLEAR;
      record.urine.rows.find(r => r[0] === n)[1] = yellow(parts.join('/')); from(`urine.${n}`, parts.join('/'), first, hits[0].box);
    }
    const more = [...new Set(urine.filter(x => x.page !== first).map(x => x.page.number))];
    if (more.length) notes.push({ text: `Page ${more.join(', ')}: there is a second urine test. The urine table holds one date. Type the other one under "Other investigations" if it is needed.` });
  }

  /* other investigations */
  const extra = [...results.filter(r => r.kind === 'other').map(x => ({ text: `${x.row}: ${x.text}${x.date ? ` (${x.date})` : ''}`, page: x.page, box: x.box })),
    ...pages.filter(p => p.read.impression).map(p => { const m = p.read.impression; return { text: `${m.title.toUpperCase()}${m.date ? ` (${m.date})` : ''}: ${m.text}`, page: p, box: m.box }; })];
  for (const x of extra) {
    const t = yellow(x.text);
    if (record.text.other.includes(x.text)) continue;
    record.text.other = [record.text.other, t].filter(Boolean).join('\n'); from('text.other', t, x.page, x.box);
  }

  /* medicines given in the hospital. Nothing here ever goes to the medicines to take at home. */
  if (!record.treatment.length) for (const { drug, box, page } of each('drugs')) {
    const { left, ...d } = drug;
    if (record.treatment.some(t => ['drug', 'dose', 'route', 'freq', 'dates'].every(k => key(t[k]) === key(d[k])))) continue;
    const seen = `drug.${page.id}.${Math.round(box[1])}`;
    record.treatment.push({ ...newGiven(), seen, ...Object.fromEntries(Object.entries(d).filter(x => x[1]).map(([k, v]) => [k, yellow(v)])) });
    for (const v of Object.values(d)) if (v) from(seen, v, page, box);
    if (left) notes.push({ text: `Page ${page.number}: "${left}" beside ${d.drug} was not used. Check the line of this medicine.` });
  }
  const list = f => pages.filter(f).map(p => p.number).join(', ');
  const old = list(p => p.read.old), home = list(p => p.read.home);
  if (old) notes.push({ text: `Page ${old} is a discharge summary, maybe from an earlier stay. It was not used.` });
  if (home) notes.push({ text: `Page ${home} lists medicines to take at home. The app never fills these. Type them yourself from the doctor's order.` });
  return { sources, notes };
}

/** Where a yellow text was read, or null when that is not certain. */
export function sourceOf(sources, record, path, text) {
  const [a, b, c, d] = path, t = withoutBrackets(text), clean = v => withoutBrackets(v);
  const label = a === 'patient' ? PATIENT_FIELDS.find(f => f[0] === b)[1] : a === 'allergy' ? 'Allergy' : a === 'text' ? `text.${b}`
    : a === 'labs' && b === 'cols' || a === 'urine' && b === 'date' ? 'date' : a === 'labs' && d > 0 ? `lab.${record.labs.rows[c][0]}.${clean(record.labs.cols[d - 1])}`
      : a === 'urine' ? `urine.${record.urine.rows[c][0]}` : a === 'treatment' ? record.treatment[b].seen : null;
  const all = sources.filter(s => s.label === label && s.text === t);
  // The same words can stand in two places. Then the app does not point at either of them.
  return label && all.length && (label === 'date' || all.every(s => s.page === all[0].page && s.box[1] === all[0].box[1])) ? all[0] : null;
}
