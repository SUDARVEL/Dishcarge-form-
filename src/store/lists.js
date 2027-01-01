// Phrases, illness templates and medicine names. The user can change them. They are kept in this browser.
import PHRASES from '../data/phrases.json';
import TEMPLATES from '../data/templates.json';
import DRUGS from '../data/drugs.json';
import { safeText } from '../state.js';

const KEY = 'discharge-summary-lists';
export const TEMPLATE_SECTIONS = ['complaints', 'past', 'personal', 'family', 'general', 'systemic', 'local', 'other', 'course', 'selfcare', 'emergency'];

const copy = x => JSON.parse(JSON.stringify(x));
export const newLists = () => copy({ phrases: PHRASES, templates: TEMPLATES, drugs: DRUGS });
/** One entry per line. Brackets are removed here, because the app adds its own when it uses the line. */
export const toLines = text => [...new Set(safeText(text).replace(/[[\]]/g, '').split('\n').map(x => x.trim()).filter(Boolean))];

const HAS_DOSE = /\d+(\.\d+)?\s*(mg|mcg|µg|g|gm|ml|iu|units?|%)(?![a-z])/i;
export const cleanDrugName = t => safeText(t).replace(/[[\]\n]/g, ' ').replace(/\s+/g, ' ').trim().toUpperCase();
/** The list only helps with spelling, so a name that carries a dose is refused. */
export const drugNameHasDose = t => HAS_DOSE.test(t);
export const cleanDrugs = list => [...new Set(list.map(cleanDrugName).filter(n => n.length > 1 && !drugNameHasDose(n)))].sort();

const strings = v => (Array.isArray(v) ? toLines(v.filter(x => typeof x === 'string').join('\n')) : []);
const bySection = v => Object.fromEntries(TEMPLATE_SECTIONS.map(k => [k, strings(v?.[k])]).filter(x => x[1].length));
export function cleanLists(raw) {
  const base = newLists();
  if (!raw || typeof raw !== 'object') return base;
  if (raw.phrases && typeof raw.phrases === 'object') base.phrases = bySection(raw.phrases);
  if (Array.isArray(raw.templates)) base.templates = raw.templates.filter(t => t && typeof t.name === 'string' && t.name.trim()).map((t, i) => ({ id: String(t.id ?? `t${i}`), name: safeText(t.name).trim(), lines: bySection(t.lines) }));
  if (Array.isArray(raw.drugs)) base.drugs = cleanDrugs(raw.drugs.filter(x => typeof x === 'string'));
  return base;
}
export function loadLists() { try { return cleanLists(JSON.parse(localStorage.getItem(KEY))); } catch { return newLists(); } }
export function saveLists(lists) { try { localStorage.setItem(KEY, JSON.stringify(lists)); return true; } catch { return false; } }

/** Names that start with the typed letters come first, then names with a later word that does, then the rest. */
export function searchDrugs(list, typed, most = 7) {
  const q = cleanDrugName(typed);
  if (q.length < 2) return [];
  const rank = n => (n.startsWith(q) ? 0 : n.includes(` ${q}`) ? 1 : n.includes(q) ? 2 : 3);
  return list.map(n => [rank(n), n]).filter(x => x[0] < 3).sort((a, b) => a[0] - b[0] || a[1].localeCompare(b[1])).slice(0, most).map(x => x[1]);
}

/** Adds lines to a text as yellow items. Lines that are already there, yellow or confirmed, are not added again. */
export function addYellow(text, lines, joiner = '\n') {
  const have = new Set(text.replace(/[[\]]/g, '').split(joiner === '\n' ? '\n' : ',').map(x => x.trim())), fresh = lines.filter(l => !have.has(l.trim()) && !text.includes(`[${l}]`));
  return [text.trimEnd(), ...fresh.map(l => `[${l}]`)].filter(Boolean).join(joiner);
}
/** A template only ever touches text sections, and everything it adds is yellow. */
export function applyTemplate(record, template, visible = () => true) {
  for (const [id, lines] of Object.entries(template.lines)) {
    if (!TEMPLATE_SECTIONS.includes(id) || !visible(id)) continue;
    record.text[id] = addYellow(record.text[id] ?? '', lines, id === 'emergency' ? ', ' : '\n');
  }
}
