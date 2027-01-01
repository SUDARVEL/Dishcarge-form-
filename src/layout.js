// Turns a record into one list of blocks. The editor, Word and PDF all draw from this list, so they always match.
import { PATIENT_FIELDS, safeText } from './state.js';

export const DRAFT = 'DRAFT - NOT VALID UNTIL CHECKED AND SIGNED BY THE TREATING DOCTOR';
export const BLANK = '______';
const NO_ALLERGY = '[ALLERGY NOT RECORDED - confirm]';
const NO_DATE = '[DATE - confirm]';

// kind says how a section is drawn. opt: left out of the file when empty.
export const SECTIONS = [
  ['dx', 'Diagnosis code table', 'Discharge Description:', 'dx', true],
  ['diagnosis', 'Diagnosis', 'DIAGNOSIS', 'text'],
  ['complaints', 'Presenting complaints', 'PRESENTING COMPLAINTS', 'text'],
  ['past', 'Past history', 'PAST HISTORY', 'text'],
  ['personal', 'Personal history', 'PERSONAL HISTORY', 'text'],
  ['family', 'Family history', 'FAMILY HISTORY', 'text'],
  ['general', 'General examination', 'GENERAL EXAMINATION', 'text'],
  ['systemic', 'Systemic examination', 'S/E:', 'text'],
  ['local', 'Local examination', 'L/E:', 'text', true],
  ['labs', 'Blood test table', 'INVESTIGATIONS:', 'labs'],
  ['urine', 'Urine table', '', 'urine', true],
  ['other', 'Other investigations', '', 'text', true],
  ['course', 'Course in the hospital', 'COURSE IN THE HOSPITAL:', 'text'],
  ['treatment', 'Treatment given in hospital', 'TREATMENT GIVEN:', 'given'],
  ['advice', 'Advice heading', 'ADVICE ON DISCHARGE', 'head'],
  ['selfcare', 'Self care advice', 'SELF CARE ADVICE', 'text'],
  ['medication', 'Medicines to take at home', 'MEDICATION ADVICE', 'home'],
  ['emergency', 'Emergency warning signs', '', 'end', true],
].map(([id, label, title, kind, opt]) => ({ id, label, title, kind, opt: !!opt, on: true }));

const PLACEHOLDER = {
  systemic: 'CVS:\nRS:\nP/A:\nCNS:',
  other: 'ABG, serology, smear, ECG, X-ray, scans, echo, scopy',
};

/* ---------- yellow text ---------- */

/** Splits text into plain and yellow pieces. Text in [square brackets] is yellow. An unclosed bracket stays yellow to the end of its line. */
export function tokens(value) {
  const t = String(value ?? ''), out = [];
  let plain = '', i = 0;
  while (i < t.length) {
    if (t[i] !== '[') { plain += t[i++]; continue; }
    let depth = 0, end = -1;
    for (let j = i; j < t.length; j++) {
      if (t[j] === '[') depth++;
      else if (t[j] === ']' && --depth === 0) { end = j + 1; break; }
    }
    if (end < 0) { const line = t.indexOf('\n', i); end = line < 0 ? t.length : line; }
    if (plain) { out.push({ text: plain, yellow: false }); plain = ''; }
    out.push({ text: t.slice(i, end), yellow: true });
    i = end;
  }
  if (plain) out.push({ text: plain, yellow: false });
  return out;
}
export const withoutBrackets = t => String(t ?? '').replace(/[[\]]/g, '');

/** Lines of a text. A yellow note that runs over two lines stays yellow on both. */
export function splitLines(value) {
  return tokens(value)
    .map(p => (p.yellow ? p.text.split('\n').map(x => withoutBrackets(x).trim()).filter(Boolean).map(x => `[${x}]`).join('\n') : p.text))
    .join('').split('\n').map(x => x.trim()).filter(Boolean);
}
export const oneLine = value => splitLines(value).join(' ');

/* ---------- blocks ---------- */

const cell = (record, bind, o = {}) => {
  const value = safeText(bind.reduce((a, k) => a?.[k], record));
  return { ...o, bind, text: value.trim() ? value : o.fallback ?? value };
};
const fixed = text => ({ text: safeText(text) });
const filled = v => !!String(v ?? '').trim();

function labTable(S, editing) {
  const { cols, rows } = S.labs;
  const keepCol = cols.map((_, j) => editing || rows.some(r => filled(r[j + 1])));
  const keepRow = rows.map(r => editing || r.slice(1).some(filled));
  const js = cols.map((_, j) => j).filter(j => keepCol[j]), is = rows.map((_, i) => i).filter(i => keepRow[i]);
  if (!editing && !is.length) return null;
  const first = Math.max(22, 46 - js.length * 4);
  return {
    type: 'table', id: 'labs', whole: true, index: is,
    head: [fixed('TESTS'), ...js.map(j => cell(S, ['labs', 'cols', j], { label: `Date of column ${j + 1}`, fallback: NO_DATE }))],
    rows: is.map(i => [
      cell(S, ['labs', 'rows', i, 0], { label: `Test name, row ${i + 1}`, ph: 'test name' }),
      ...js.map(j => cell(S, ['labs', 'rows', i, j + 1], { label: `${rows[i][0] || 'Value'}, ${cols[j] || `column ${j + 1}`}` })),
    ]),
    widths: [js.length ? first : 100, ...js.map(() => (100 - first) / js.length)],
  };
}

function drugLine(S, key, i, editing) {
  const at = (k, ph, pre = '', post = '') => ({ ...cell(S, [key, i, k], { ph, label: `${ph}, medicine ${i + 1}` }), pre, post });
  const common = [at('form', 'form'), at('drug', 'medicine name'), at('dose', 'dose'), at('route', 'route'), at('freq', 'how often')];
  const segs = key === 'treatment' ? [...common, at('dates', 'dates', '(', ')')] : [...common, at('duration', 'how many days', 'x '), at('note', 'note', '- ')];
  const used = segs.filter(s => filled(s.text));
  return editing || used.length ? { type: 'line', id: key, index: i, join: ' ', segs: editing ? segs : used } : null;
}

/** editing: also gives the empty parts, hints and buttons that only the screen shows. */
export function layout(S, C, { editing = false } = {}) {
  const out = [], add = b => b && out.push(b);
  if (C.hospital || C.address || C.phone || C.logoL || C.logoR) {
    add({ type: 'letterhead', lines: [C.hospital, C.address, C.phone].map(safeText), logoL: C.logoL, logoR: C.logoR });
  }
  add({ type: 'title', text: 'DISCHARGE SUMMARY' });
  const fields = PATIENT_FIELDS.map(([k, label]) => ({ label: `${label}:`, cell: cell(S, ['patient', k], { label, ph: 'type here' }) }));
  add({ type: 'patient', rows: Array.from({ length: fields.length / 2 }, (_, i) => fields.slice(i * 2, i * 2 + 2)) });

  for (const s of C.sections) {
    if (!s.on) continue;
    const title = safeText(s.title), heading = extra => (title ? { type: 'heading', id: s.id, text: title, underline: s.kind !== 'dx', ...extra } : editing ? { type: 'hint', text: s.label } : null);
    const empty = () => add({ type: 'text', id: s.id, cell: fixed(BLANK) });
    const tools = () => editing && add({ type: 'tools', id: s.id, kind: s.kind });

    if (s.kind === 'text') {
      const c = cell(S, ['text', s.id], { multi: true, label: s.label, ph: PLACEHOLDER[s.id] ?? 'Click to type' });
      if (!editing && s.opt && !filled(c.text)) continue;
      if (s.id === 'diagnosis') add(heading({ text: `${title}:`, cell: cell(S, ['allergy'], { label: 'Allergy', fallback: NO_ALLERGY }) }));
      else add(heading());
      if (!editing && !filled(c.text)) empty(); else add({ type: 'text', id: s.id, cell: c });
    } else if (s.kind === 'head') add(heading());
    else if (s.kind === 'dx') {
      const keep = S.dx.map((_, i) => i).filter(i => editing || filled(S.dx[i].code) || filled(S.dx[i].name));
      if (!keep.length && !editing) continue;
      add(heading());
      if (keep.length) add({
        type: 'table', id: 'dx', whole: true, index: keep, head: ['S No', 'Diagnosis Code', 'Diagnosis Name'].map(fixed), widths: [7, 18, 75],
        rows: keep.map((i, n) => [fixed(n + 1), cell(S, ['dx', i, 'code'], { label: `Diagnosis code ${n + 1}` }), cell(S, ['dx', i, 'name'], { label: `Diagnosis name ${n + 1}` })]),
      });
      tools();
    } else if (s.kind === 'labs') {
      const table = labTable(S, editing);
      add(heading());
      if (table && (table.rows.length || table.head.length > 1)) add(table); else if (!editing) empty();
      tools();
    } else if (s.kind === 'urine') {
      const keep = S.urine.rows.map((_, i) => i).filter(i => editing || filled(S.urine.rows[i][1]));
      if (!keep.length && !editing) continue;
      add(heading());
      if (keep.length) add({
        type: 'table', id: 'urine', whole: true, gap: true, index: keep, widths: [50, 50],
        head: [fixed('COMPLETE URINE'), cell(S, ['urine', 'date'], { label: 'Urine test date', fallback: NO_DATE })],
        rows: keep.map(i => [cell(S, ['urine', 'rows', i, 0], { label: `Urine test name ${i + 1}`, ph: 'test name' }), cell(S, ['urine', 'rows', i, 1], { label: `Urine result ${S.urine.rows[i][0] || i + 1}` })]),
      });
      tools();
    } else if (s.kind === 'given' || s.kind === 'home') {
      const key = s.kind === 'given' ? 'treatment' : 'discharge';
      add(heading());
      const lines = S[key].map((_, i) => drugLine(S, key, i, editing)).filter(Boolean);
      lines.forEach(add);
      if (!lines.length && !editing) empty();
      tools();
      if (s.kind === 'home') add({
        type: 'line', id: 'review', join: '', segs: [
          fixed('REVIEW IN '), { ...cell(S, ['review', 'opd'], { label: 'Review in which OPD', ph: 'which' }), blank: BLANK },
          fixed(' OPD ON '), { ...cell(S, ['review', 'date'], { label: 'Review date', ph: 'date' }), blank: BLANK }, fixed(' / SOS.'),
        ],
      });
    } else if (s.kind === 'end') {
      const signs = cell(S, ['text', s.id], { label: 'Emergency warning signs', ph: 'warning signs', list: true });
      add({ type: 'line', id: 'typedBy', strong: true, first: true, join: '', segs: [fixed('SUMMARY TYPED BY - '), cell(S, ['typedBy'], { label: 'Typed by', ph: 'name' })] });
      add({ type: 'line', id: 'understood', strong: true, join: '', segs: [fixed('I HAVE CLEARLY UNDERSTOOD THE SUMMARY AS EXPLAINED TO ME ______________________')] });
      const segs = [fixed('IN CASE OF EMERGENCIES'), { ...signs, pre: ' (', post: ')' }, fixed(` CONTACT, ${C.contact || BLANK}`)];
      add({ type: 'line', id: 'emergency', strong: true, join: '', segs: editing || filled(signs.text) ? segs : [segs[0], segs[2]] });
    }
  }
  add({ type: 'remarks', text: 'Remarks:' });
  add({ type: 'signatures', left: 'Signature of Unit Chief', right: 'Signature of Treating Doctor' });
  if (C.footer) add({ type: 'footer', text: safeText(C.footer) });
  return out;
}

/* ---------- reading the blocks ---------- */

export const segText = s => (filled(s.text) ? (s.pre ?? '') + oneLineKeep(s) + (s.post ?? '') : s.blank ?? '');
// Fixed words keep their outer spaces, because they join on to the typed words.
const oneLineKeep = s => (s.bind ? splitLines(s.text).join(s.list ? ', ' : ' ') : s.text);
export const lineText = b => b.segs.map(segText).filter(Boolean).join(b.join);

export function cellsOf(block) {
  if (block.type === 'patient') return block.rows.flat().map(f => f.cell);
  if (block.type === 'heading') return [fixed(block.text), ...(block.cell ? [block.cell] : [])];
  if (block.type === 'text') return [block.cell];
  if (block.type === 'line') return block.segs;
  if (block.type === 'table') return [...block.head, ...block.rows.flat()];
  if (block.type === 'letterhead') return block.lines.map(fixed);
  if (block.type === 'footer') return [fixed(block.text)];
  return [];
}
/** How many yellow items the finished file would hold. */
export const countYellow = (S, C) => layout(S, C).flatMap(cellsOf).reduce((n, c) => n + tokens(c.text).filter(t => t.yellow).length, 0);

/** About how wide a text is in the files, as a multiple of the letter size. A little too wide rather than too narrow. */
export const textWidth = t => [...t].reduce((w, c) => w + (/[,.:;'|!()[\]il ]/.test(c) ? 0.36 : /[\d/_-]/.test(c) ? 0.57 : /[a-z]/.test(c) ? 0.56 : /[MW@%]/.test(c) || c > '\u02ff' ? 0.92 : 0.69), 0);

/** True when a table with its heading should fit on one A4 page, so it may be kept in one piece. Errs on the side of "no". */
export function fitsOnePage(table) {
  const size = tableSize(table);
  const lines = row => Math.max(...row.map((c, j) => Math.ceil((textWidth(oneLine(c.text)) * size * 1.1 + 1) / Math.max(10, (523 * table.widths[j]) / 100 - 9))));
  return [table.head, ...table.rows].reduce((h, r) => h + lines(r) * size * 1.25 + 2, 30) < 700;
}
/** Many dates need smaller figures, so that one value never breaks over two lines. */
export const tableSize = table => (table.head.length > 10 ? 7 : table.head.length > 7 ? 8 : 9);

export function fileName(S) {
  const name = withoutBrackets(S.patient.name).trim()
    .replace(/^((mrs|mr|ms|miss|master|dr)(\.\s*|\s+))+/i, '').replace(/['’`]/g, '')
    .replace(/[^\p{L}\p{M}\p{N}]+/gu, '_').replace(/^_+|_+$/g, '').slice(0, 80);
  return `Discharge_Summary_${name || 'Patient'}`;
}
