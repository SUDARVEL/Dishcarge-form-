// A single reading can lose a decimal point and still look sure of itself. So every number, name and medicine is read
// three times, and it is used only when at least two readings say the same. Otherwise it is "unclear".
import { UNCLEAR } from './lines.js';
import { findFields } from './find-fields.js';
import { findLabs, findImpression } from './find-labs.js';
import { findText, isOldSummary } from './find-text.js';

/** What one reading of a page says. rows come from toRows(). */
export function readRows(rows) {
  if (isOldSummary(rows)) return { old: true, fields: [], labs: [], impression: null, texts: [], drugs: [], allergy: null, home: false };
  const impression = findImpression(rows);
  return { old: false, fields: findFields(rows), labs: impression ? [] : findLabs(rows).results, impression, ...findText(rows) };
}

const DATE = /\d ?[/.-] ?(?:\d{1,2}|[a-z]{3,9}) ?[/.-] ?\d{2}/i;
/** The lines that hold something worth reading again. */
export function rowsToCheck(rows) {
  const r = readRows(rows), dates = rows.map((x, i) => (DATE.test(x.text) ? i : -1)).filter(i => i >= 0);
  return [...new Set([...r.fields, ...r.labs, ...r.drugs].map(x => x.n).concat(r.old ? [] : dates))].sort((a, b) => a - b);
}

const digits = t => t.replace(/[^\p{L}\p{N}]/gu, '').toUpperCase(), same = t => t.replace(/\s+/g, '').toUpperCase();
/** One value out of several readings. */
export function vote(texts) {
  const clear = texts.filter(t => t && t !== UNCLEAR), count = new Map();
  for (const t of clear) count.set(same(t), [...(count.get(same(t)) ?? []), t]);
  const best = [...count.values()].sort((a, b) => b.length - a.length)[0];
  if (!best || best.length < 2) return UNCLEAR;
  // "1.4" against "14": a point was seen once, so the one without it is not safe.
  if (/\d/.test(best[0]) && !best[0].includes('.') && clear.some(t => t.includes('.') && digits(t) === digits(best[0]))) return UNCLEAR;
  return best[0];
}

/** For words beside a label. Three readings that agree are enough even when the reader doubts one of them. */
function voteField(found) {
  const best = vote(found.map(f => f.text)), mine = found.filter(f => same(f.text) === same(best));
  return best !== UNCLEAR && (mine.length > 2 ? mine.some(f => f.sure >= 70) : mine.every(f => f.sure >= 50)) ? best : UNCLEAR;
}

function together(readings, name, key, settle) {
  const groups = new Map();
  for (const r of readings) for (const x of r[name]) { const k = key(x); if (!groups.has(k)) groups.set(k, []); groups.get(k).push(x); }
  return [...groups.values()].sort((a, b) => a[0].n - b[0].n).map(g => settle(g));
}

export function agree(readings) {
  const [first] = readings;
  if (first.old) return first;
  const date = vote(readings.map(r => r.labs.find(x => x.date && !x.slot)?.date ?? ''));
  return {
    ...first,
    fields: together(readings, 'fields', x => `${x.n}|${x.id}`, g => ({ ...g[0], text: voteField(g), sure: Math.max(...g.map(x => x.sure)) })),
    labs: together(readings, 'labs', x => `${x.n}|${x.kind}|${x.row}|${x.part}|${x.slot}`, g => {
      const d = vote(g.map(x => x.date));
      return { ...g[0], text: vote(g.map(x => x.text)), date: d === UNCLEAR ? (g[0].slot || date === UNCLEAR ? '' : date) : d, dateBox: g.find(x => x.dateBox)?.dateBox };
    }),
    drugs: together(readings, 'drugs', x => x.n, g => ({ ...g[0], drug: Object.fromEntries(Object.keys(g[0].drug).map(k => {
      const all = g.map(x => x.drug[k]);
      return [k, all.some(Boolean) ? vote(all) : ''];
    })) })),
  };
}
