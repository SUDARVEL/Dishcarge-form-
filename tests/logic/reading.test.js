import { describe, expect, test } from 'vitest';
import { headingOf } from '../../src/headings.js';
import { readDate, oldestFirst } from '../../src/dates.js';
import { toRows, sureText, judge } from '../../src/ocr/lines.js';
import { vote, readRows } from '../../src/ocr/check-twice.js';
import { readDrug } from '../../src/ocr/find-text.js';
import { buildDraft, sourceOf } from '../../src/ocr/build-draft.js';
import { readHeadings, useHeadings } from '../../src/export/letterhead.js';
import { SECTIONS } from '../../src/layout.js';
import { newRecord } from '../../src/state.js';

/** Made-up words as the reader gives them. Cells are split with "|", and each cell starts at a fixed place. */
const page = (...lines) => toRows(lines.flatMap((line, y) => line.split('|').flatMap((cell, c) => {
  let x = c * 420;
  return cell.trim().split(/\s+/).filter(Boolean).map(t => { const sure = t.endsWith('~') ? 20 : 95, text = t.replace(/~$/, ''), box = [x, y * 50, x + text.length * 12, y * 50 + 22]; x = box[2] + 8; return { text, sure, box }; });
})));
const draft = (pages, record = newRecord()) => ({ record, ...buildDraft(record, pages.map((rows, i) => ({ number: i + 1, id: i + 1, read: readRows(rows) }))) });
const row = (r, name) => r.labs.rows.find(x => x[0] === name).slice(1);
const DAY = d => `Patient Name : | TEST SAMPLE | Collected On : | ${d}`, HEAD = 'Test | Result | Unit | Reference Range';

describe('dates', () => {
  test('reads clear dates only', () => { expect(readDate('28/12/26')).toBe(readDate('[28-Dec-2026]')); expect(readDate('31/02/26')).toBeNull(); expect(readDate('12/35')).toBeNull(); });
  test('oldest first', () => { expect(oldestFirst(['30/12/26', '28/12/26', ''])).toEqual([1, 0, 2]); expect(oldestFirst(['28/12/26', 'soon'])).toBeNull(); });
});

describe('agreement between readings', () => {
  test('two that agree are used', () => expect(vote(['1.4', '1.4', '7.4'])).toBe('1.4'));
  test('a lost decimal point is never used', () => { expect(vote(['14', '14', '1.4'])).toBe('unclear'); expect(vote(['14', '1.4'])).toBe('unclear'); });
  test('one reading alone is not enough', () => expect(vote(['9.8', 'unclear', ''])).toBe('unclear'));
});

describe('words', () => {
  test('a doubtful word becomes unclear', () => expect(sureText(page('Fever for~ 5~ days')[0].words)).toBe('Fever unclear days'));
  test('a page of doubtful words is handwritten', () => { expect(judge(page('ab~ cd~ ef~ gh~ ij~ kl~ mn~ op~ qr~')[0].words).kind).toBe('handwritten'); expect(judge(page('one two three four five six seven eight nine')[0].words).kind).toBe('printed'); });
});

describe('patient details', () => {
  test('finds labels in two columns and leaves the husband out', () => {
    const { record: r } = draft([page('Patient Name | : Mrs. TEST SAMPLE | Age / Sex | : 54 Y / F', 'IP No | : IP26012345 | UHID | : 900012', 'Husband Name | : OTHER PERSON | Ward | : Female Medical Ward', 'Admission Date | : 28/12/2026 10:45 | Unit | : ')]);
    expect(r.patient).toMatchObject({ name: '[Mrs. TEST SAMPLE]', ip: '[IP26012345]', uhid: '[900012]', sexAge: '[54 Y / F]', ward: '[Female Medical Ward]', admit: '[28/12/2026 10:45]', unit: '', discharge: '' });
  });
  test('1P is not offered as an IP number', () => expect(draft([page('IP No | : 1P26012345')]).record.patient.ip).toBe('[unclear]'));
  test('two patients: a warning, and no choice between them', () => {
    const { record: r, notes } = draft([page('Patient Name | : TEST ONE', 'IP No | : IP1111'), page('Patient Name | : TEST TWO', 'IP No | : IP2222')]);
    expect(notes.filter(n => n.alert)).toHaveLength(2); expect(r.patient.name).toBe('[unclear]'); expect(r.patient.ip).toBe('[unclear]'); expect(r.patient.abha).toBe('');
  });
  test('typed details are never changed', () => { const r = newRecord(); r.patient.name = 'TYPED'; draft([page('Patient Name | : TEST ONE')], r); expect(r.patient.name).toBe('TYPED'); });
});

describe('lab results', () => {
  test('value, pairs, scale and date', () => {
    const { record: r } = draft([page(DAY('28/12/2026 11:20'), HEAD, 'Haemoglobin | 9.8 | g/dL | 12.0 - 15.0', 'PCV | 29.4 | % | 36 - 46', 'Platelet Count | 1.5 | lakhs/cumm | 1.5 - 4.1', 'HbA1c | 8.1 | % | 4.0 - 5.6', 'Bilirubin Indirect | 0.7 | mg/dL | 0.2 - 0.9')]);
    expect(r.labs.cols).toEqual(['[28/12/2026]']); expect(row(r, 'HB/PCV')).toEqual(['[9.8/29.4]']); expect(row(r, 'PLATELETS')).toEqual(['[1.5 LAKHS]']); expect(row(r, 'HBA1C')).toEqual(['[8.1]']); expect(row(r, 'BILIRUBIN TOTAL / DIRECT')).toEqual(['']);
  });
  test('the range is never taken as the result', () => {
    expect(row(draft([page(DAY('28/12/2026'), 'Test | Reference Range | Result | Unit', 'Urea | 15 - 40 | 46 | mg/dL')]).record, 'UREA / BUN')).toEqual(['[46/-]']);
    expect(row(draft([page(DAY('28/12/2026'), HEAD, 'Monocytes | | % | 2 - 10')]).record, 'MONOCYTE')).toEqual(['[unclear]']);
  });
  test('a result without its decimal point is unclear', () => expect(row(draft([page(DAY('28/12/2026'), HEAD, 'Creatinine | 14 | mg/dL | 0.6 - 1.2')]).record, 'CREATININE')).toEqual(['[unclear]']));
  test('pages of one day share a column, a second value gets its own, oldest first', () => {
    const r = draft([page(DAY('30/12/2026 06:00'), HEAD, 'Urea | 40 | mg/dL | 15 - 40'), page(DAY('28/12/2026 06:00'), HEAD, 'Urea | 46 | mg/dL | 15 - 40'), page(DAY('28/12/2026 18:00'), HEAD, 'Urea | 50 | mg/dL | 15 - 40'), page(DAY('28/12/2026 06:00'), HEAD, 'Sodium | 134 | mmol/L | 136 - 145')]).record;
    expect(r.labs.cols).toEqual(['[28/12/2026]', '[28/12/2026 18:00]', '[30/12/2026]']); expect(row(r, 'UREA / BUN')).toEqual(['[46/-]', '[50/-]', '[40/-]']); expect(row(r, 'SODIUM / POTASSIUM')[0]).toBe('[134/-]');
  });
  test('the report date is not used when the collection date is there, and no date is made up', () => {
    expect(draft([page('Sample | : Serum | Reported On | : 31/12/2026', 'Name | : TEST SAMPLE | Collected On | : 30/12/2026', HEAD, 'Urea | 40 | mg/dL | 15 - 40')]).record.labs.cols).toEqual(['[30/12/2026]']);
    const d = draft([page(HEAD, 'Urea | 40 | mg/dL | 15 - 40')]); expect(d.record.labs.cols).toEqual(['']); expect(d.notes[0].text).toContain('not clear');
  });
  test('NON REACTIVE keeps its NON, and urine stays out of the blood table', () => {
    expect(draft([page(DAY('28/12/2026'), HEAD, 'HBsAg | NON REACTIVE | |')]).record.text.other).toBe('[HBSAG: NON REACTIVE (28/12/2026)]');
    const r = draft([page(DAY('28/12/2026'), 'URINE ROUTINE EXAMINATION', HEAD, 'Protein | TRACE | | Nil', 'Pus Cells | 4-6 | | 0 - 5')]).record;
    expect(r.labs.rows).toEqual([]); expect(r.urine.rows.filter(x => x[1])).toEqual([['PROTEIN', '[TRACE]'], ['WBC', '[4-6]']]);
  });
});

describe('notes and medicines', () => {
  test('hospital medicines are read, home medicines never are', () => {
    const { record: r, notes } = draft([page('TREATMENT GIVEN:', 'INJ PANTOPRAZOLE 40 MG IV OD', 'MEDICINES TO TAKE AT HOME:', 'TAB METFORMIN 500 MG PO BD')]);
    expect(r.treatment).toHaveLength(1); expect(r.treatment[0]).toMatchObject({ drug: '[PANTOPRAZOLE]', dose: '[40 MG]', route: '[IV]', freq: '[OD]' });
    expect(r.discharge).toEqual([]); expect(JSON.stringify(r)).not.toContain('METFORMIN'); expect(notes[0].text).toContain('take at home');
  });
  test.each(['DISCHARGE MEDICATIONS:', 'MEDICATION ADVICE', 'ADVICE ON DISCHARGE:', 'TREATMENT ON DISCHARGE:', 'Rx'])('%s is a home list', t => expect(draft([page(t, 'TAB METFORMIN 500 MG PO BD')]).record.treatment).toEqual([]));
  test('an old discharge summary is not used', () => { const d = draft([page('DISCHARGE SUMMARY', 'IP No | : IP1111', 'DIAGNOSIS: OLD ILLNESS')]); expect(d.record.patient.ip).toBe(''); expect(d.record.text.diagnosis).toBe(''); expect(d.notes[0].text).toContain('earlier stay'); });
  test('a provisional diagnosis says so', () => expect(draft([page('PROVISIONAL DIAGNOSIS: Made-up fever')]).record.text.diagnosis).toBe('[Made-up fever (PROVISIONAL DIAGNOSIS)]'));
  test('a dose is never made up', () => expect(readDrug('TAB PARACETAMOL SOS')).toMatchObject({ drug: 'PARACETAMOL', dose: '', freq: 'SOS' }));
  test('a yellow item knows its place, and is silent when unsure', () => {
    const { record: r, sources } = draft([page(DAY('28/12/2026'), HEAD, 'Urea | 46 | mg/dL | 15 - 40')]), i = r.labs.rows.findIndex(x => x[0] === 'UREA / BUN');
    expect(sourceOf(sources, r, ['labs', 'rows', String(i), '1'], '[46/-]').page).toBe(1); expect(sourceOf(sources, r, ['labs', 'rows', String(i), '1'], '[99]')).toBeNull();
  });
});

describe('reference template', () => {
  const old = ['SAMPLE HOSPITAL', 'DISCHARGE SUMMARY', 'FINAL DIAGNOSIS: SECRET ILLNESS', 'HOSPITAL COURSE:', 'Secret words', 'CHIEF COMPLAINTS:', 'TREATMENT GIVEN:', 'DISCHARGE MEDICATIONS:'];
  test('copies heading words and order, not the patient', () => {
    const h = readHeadings(old); expect(h.map(x => x.id)).toEqual(['diagnosis', 'course', 'complaints', 'treatment', 'medication']); expect(JSON.stringify(h)).not.toMatch(/secret/i);
    const s = useHeadings(SECTIONS, h), ids = s.map(x => x.id);
    expect(ids).toHaveLength(SECTIONS.length); expect(new Set(ids).size).toBe(SECTIONS.length); expect(ids.indexOf('course')).toBeLessThan(ids.indexOf('complaints')); expect(s.find(x => x.id === 'course').title).toBe('HOSPITAL COURSE:');
  });
  test('a file without headings changes nothing', () => expect(useHeadings(SECTIONS, readHeadings(['hello', 'DIAGNOSIS:']))).toBe(SECTIONS));
  test('a sentence is not a heading', () => expect(headingOf('Treatment was started on the first day')).toBeNull());
});
