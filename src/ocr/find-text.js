// Finds the printed notes under known headings, and the medicines that were given in the hospital.
import { headingOf } from '../headings.js';
import { around, sureText, UNCLEAR } from './lines.js';

const TEXTS = new Set(['diagnosis', 'complaints', 'past', 'personal', 'family', 'general', 'systemic', 'local', 'course', 'selfcare']);
const FORM = /^(?:\d{1,2}[.)] *)?(tab(?:let)?|t|inj(?:ection)?|cap(?:sule)?|syp|syr(?:up)?|iv ?f|ivf|neb(?:ulisation)?|oint(?:ment)?|drops?|inf(?:usion)?)[. ] */i;
const DOSE = /\b\d+(?:\.\d+)? ?(?:mg|mcg|g|gm|ml|iu|units?|u|meq|l|%|lakhs?)(?:\/(?:\d+ ?)?(?:mg|ml|hr|kg|min|h))?\b/i, ROUTE = /\b(iv|im|sc|s\/c|po|p\/o|oral|orally|sl|inhalation|topical|i\.v\.?|i\.m\.?)\b/i, FREQ = /\b([01½](?: ?- ?[01½]){2,3}|od|bd|tds|tid|qid|hs|sos|stat|q ?\d+ ?h(?:rly)?|once daily|twice daily|thrice daily)\b/i, DATES = /\(?\d{1,2}[/.-]\d{1,2}(?:[/.-]\d{2,4})?(?: ?(?:to|-|–) ?\d{1,2}[/.-]\d{1,2}(?:[/.-]\d{2,4})?)?\)?/;

/** "INJ CEFTRIAXONE 1 G IV BD" in its parts. Null when it does not look like a medicine line. */
export function readDrug(line) {
  const f = line.match(FORM);
  if (!f) return null;
  let rest = line.slice(f[0].length);
  const take = r => { const m = rest.match(r); if (!m) return ''; rest = `${rest.slice(0, m.index)} | ${rest.slice(m.index + m[0].length)}`; return m[0].replace(/^\(|\)$/g, '').trim(); };
  const dates = take(DATES), freq = take(FREQ), dose = take(DOSE), route = take(ROUTE), drug = rest.split('|')[0].replace(/[\s,;:(\-]+$/, '').trim();
  if (!/\p{L}{3}/u.test(drug)) return null;
  const left = rest.split('|').slice(1).join(' ').replace(/[\s,;:()|\-]+/g, ' ').trim();
  return { form: f[1].toUpperCase(), drug, dose, route, freq, dates, left };
}

/** True when the page belongs to a discharge summary. It may be from an earlier stay. */
export const isOldSummary = rows => rows.slice(0, 15).some(r => /discharge\s+(summary|card)/i.test(r.text));

/** Gives { texts: [{ id, text, box }], drugs: [{ drug, box }], allergy, home }. home: the page lists medicines to take at home. */
export function findText(rows) {
  const out = { texts: [], drugs: [], allergy: null, home: false };
  let now = null, last = null;
  for (const [n, r] of rows.entries()) {
    const h = headingOf(r.text);
    let words = r.words;
    if (h) {
      now = h.id; last = null;
      if (now === 'home') out.home = true;
      let used = 0; words = r.words.filter(w => { const from = used; used += w.text.length + 1; return from >= h.all.trimEnd().length; });
    } else if (last && r.box[1] - last > (r.box[3] - r.box[1]) * 5) now = null; // a big empty space ends a section
    last = r.box[3];
    if (!now || !words.length) continue;
    if (now === 'allergy') { const t = sureText(words); if (t && !out.allergy) out.allergy = { text: t, box: r.box }; now = null; continue; }
    if (now === 'treatment') {
      const t = sureText(words), d = readDrug(t);
      if (d) out.drugs.push({ drug: d, box: r.box, n });
      else if (FORM.test(words.map(w => w.text).join(' '))) out.drugs.push({ drug: { form: '', drug: UNCLEAR, dose: '', route: '', freq: '', dates: '', left: '' }, box: r.box, n });
      continue;
    }
    if (!TEXTS.has(now)) continue;
    const t = sureText(words), bad = words.filter(w => w.sure < 70).length > words.length * 0.4;
    if (!t) continue;
    const early = h && /provisional|working|admi/i.test(h.title) ? ` (${h.title.toUpperCase()})` : '';
    const text = (bad ? UNCLEAR : t) + early, before = out.texts.at(-1);
    if (text === UNCLEAR && before?.id === now && before.text === UNCLEAR) before.box = around([before, { box: r.box }]);
    else out.texts.push({ id: now, text, box: r.box });
  }
  return out;
}
