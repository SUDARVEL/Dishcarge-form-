// The patient record: its shape, clean-up, undo and change events.

export const PATIENT_FIELDS = [
  ['ip', 'IP No'], ['uhid', 'UHID No'],
  ['name', 'Patient Name'], ['sexAge', 'Gender / Age'],
  ['department', 'Department'], ['doctor', 'Doctor'],
  ['admit', 'Admit Date'], ['discharge', 'Discharge Date'],
  ['ward', 'Ward'], ['unit', 'Unit'],
  ['abha', 'ABHA ID'], ['mlc', 'MLC status'],
];
export const TEXT_FIELDS = ['diagnosis', 'complaints', 'past', 'personal', 'family', 'general', 'systemic', 'local', 'other', 'course', 'selfcare', 'emergency'];
export const GIVEN_FIELDS = ['form', 'drug', 'dose', 'route', 'freq', 'dates'];
export const HOME_FIELDS = ['form', 'drug', 'dose', 'route', 'freq', 'duration', 'note'];

const blank = keys => Object.fromEntries(keys.map(k => [k, '']));
export const newGiven = () => blank(GIVEN_FIELDS);
export const newHome = () => blank(HOME_FIELDS);

export function newRecord() {
  const now = new Date().toISOString();
  return {
    id: globalThis.crypto?.randomUUID?.() ?? `p${Date.now()}${Math.random().toString(36).slice(2)}`,
    createdAt: now, updatedAt: now,
    patient: blank(PATIENT_FIELDS.map(f => f[0])),
    allergy: '', dx: [], text: blank(TEXT_FIELDS),
    labs: { cols: [], rows: [] }, urine: { date: '', rows: [] },
    treatment: [], discharge: [], review: { opd: '', date: '' }, checks: [], typedBy: '',
  };
}

// Invisible control characters and broken emoji halves (common in pasted text) make Word refuse a file.
export const safeText = v => (v == null || typeof v === 'object' ? '' : String(v))
  .replace(/\r\n?/g, '\n').replace(/[\u000b\u2028\u2029]/g, '\n').replace(/[\t\u00a0]/g, ' ')
  .replace(/[\u0000-\u0008\u000c\u000e-\u001f\ufffe\uffff]/g, '')
  .replace(/[\ud800-\udbff](?![\udc00-\udfff])|(?<![\ud800-\udbff])[\udc00-\udfff]/g, '');

const list = v => (Array.isArray(v) ? v : []);
const pick = (src, keys) => Object.fromEntries(keys.map(k => [k, safeText(src?.[k])]));

/** Turns anything that should be a record into a complete, safe one. It never fills in a medical value. */
export function cleanRecord(raw) {
  const a = raw && typeof raw === 'object' ? raw : {}, r = newRecord();
  const cols = list(a.labs?.cols).map(safeText), width = cols.length + 1;
  return {
    id: safeText(a.id) || r.id, createdAt: safeText(a.createdAt) || r.createdAt, updatedAt: safeText(a.updatedAt) || r.updatedAt,
    patient: pick(a.patient, Object.keys(r.patient)),
    allergy: safeText(a.allergy),
    dx: list(a.dx).map(d => pick(d, ['code', 'name'])),
    text: { ...r.text, ...pick(a.text, Object.keys(a.text ?? {})) },
    labs: { cols, rows: list(a.labs?.rows).filter(Array.isArray).map(row => Array.from({ length: width }, (_, i) => safeText(row[i]))) },
    urine: { date: safeText(a.urine?.date), rows: list(a.urine?.rows).filter(Array.isArray).map(row => [safeText(row[0]), safeText(row[1])]) },
    treatment: list(a.treatment).map(d => pick(d, GIVEN_FIELDS)),
    discharge: list(a.discharge).map(d => pick(d, HOME_FIELDS)),
    review: pick(a.review, ['opd', 'date']),
    checks: list(a.checks).filter(c => c?.text).map(c => ({ level: safeText(c.level), text: safeText(c.text), done: !!c.done })),
    typedBy: safeText(a.typedBy),
  };
}

export const getAt = (obj, path) => path.reduce((o, k) => o?.[k], obj);
export const setAt = (obj, path, value) => { getAt(obj, path.slice(0, -1))[path.at(-1)] = value; };

const UNDO_STEPS = 100;

/** Holds the record being edited. Listeners get 'typing' (only text changed) or 'redraw' (the shape changed). */
export function createStore(first = newRecord()) {
  let record = first, past = [], unsaved = false;
  const listeners = new Set();
  const tell = kind => listeners.forEach(f => f(kind));
  const touch = kind => { record.updatedAt = new Date().toISOString(); unsaved = true; tell(kind); };
  const remember = () => { past.push(JSON.stringify(record)); if (past.length > UNDO_STEPS) past.shift(); };
  return {
    get record() { return record; },
    get canUndo() { return past.length > 0; },
    get unsaved() { return unsaved; },
    on(f) { listeners.add(f); return () => listeners.delete(f); },
    /** Call once before a run of typing, so one Undo takes back the whole run. */
    remember,
    type(path, value) { setAt(record, path, value); touch('typing'); },
    change(f) { remember(); f(record); touch('redraw'); },
    undo() { if (!past.length) return false; record = JSON.parse(past.pop()); touch('redraw'); return true; },
    replace(next) { record = next; past = []; unsaved = false; tell('redraw'); },
    markSaved() { unsaved = false; },
  };
}
