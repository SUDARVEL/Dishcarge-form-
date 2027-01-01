// The letterhead and the section list. These are kept in this browser. Patient details never go here.
import { SECTIONS } from '../layout.js';

const KEY = 'discharge-summary-format';
const TEXT = ['hospital', 'address', 'phone', 'logoL', 'logoR', 'contact', 'footer'];

export const newSettings = () => ({
  hospital: '', address: '', phone: '', logoL: '', logoR: '', contact: 'AMBULANCE: ______, CASUALTY: ______', footer: '',
  sections: SECTIONS.map(s => ({ ...s })),
});

/** Keeps only what we know, so an old or damaged save can never break the page. */
export function cleanSettings(raw) {
  const base = newSettings();
  if (!raw || typeof raw !== 'object') return base;
  for (const k of TEXT) if (typeof raw[k] === 'string') base[k] = raw[k];
  for (const k of ['logoL', 'logoR']) if (!/^data:image\/(png|jpeg);base64,/.test(base[k])) base[k] = '';
  if (!Array.isArray(raw.sections)) return base;
  const known = new Map(base.sections.map(s => [s.id, s])), out = [];
  for (const s of raw.sections) {
    if (!s || typeof s.id !== 'string') continue;
    const d = known.get(s.id), own = !d && s.own === true;
    if (!d && !own) continue;
    known.delete(s.id);
    if (out.some(x => x.id === s.id)) continue;
    const title = typeof s.title === 'string' ? s.title : d?.title ?? '';
    out.push(own ? { id: s.id, label: title || 'Extra section', title, kind: 'text', opt: false, on: s.on !== false, own: true } : { ...d, title, on: s.on !== false });
  }
  base.sections = [...out, ...known.values()];
  return base;
}
export function loadSettings() {
  try { return cleanSettings(JSON.parse(localStorage.getItem(KEY))); } catch { return newSettings(); }
}
/** Returns false when the browser did not let us save. */
export function saveSettings(C) {
  try { localStorage.setItem(KEY, JSON.stringify(C)); return true; } catch { return false; }
}
