import { describe, it, expect } from 'vitest';
import { layout, tokens, splitLines, countYellow, fileName, lineText, cellsOf, fitsOnePage } from '../../src/layout.js';
import { cleanRecord, newRecord } from '../../src/state.js';
import { newSettings } from '../../src/store/settings.js';
import { patient, settings } from '../made-up-patient.js';

const headings = (S, C = settings()) => layout(S, C).filter(b => b.type === 'heading').map(b => b.text);

describe('yellow text', () => {
  const yellow = t => tokens(t).filter(x => x.yellow).map(x => x.text);
  it.each([
    ['a [b] c [d]', ['[b]', '[d]']], ['[a [b] c] d', ['[a [b] c]']], ['a [b', ['[b']], ['a [b\nc', ['[b']], ['a ] b', []], ['', []],
  ])('%j', (t, want) => { expect(yellow(t)).toEqual(want); expect(tokens(t).map(x => x.text).join('')).toBe(t); });
  it('keeps a note yellow on every line it covers', () => expect(splitLines('A [B\nC] D')).toEqual(['A [B]', '[C] D']));
});

describe('layout order', () => {
  it('follows the document format', () => {
    expect(headings(patient())).toEqual(['Discharge Description:', 'DIAGNOSIS:', 'PRESENTING COMPLAINTS', 'PAST HISTORY', 'PERSONAL HISTORY', 'FAMILY HISTORY', 'GENERAL EXAMINATION', 'S/E:', 'INVESTIGATIONS:', 'COURSE IN THE HOSPITAL:', 'TREATMENT GIVEN:', 'ADVICE ON DISCHARGE', 'SELF CARE ADVICE', 'MEDICATION ADVICE']);
    const types = layout(patient(), settings()).map(b => b.type);
    expect(types.slice(0, 3)).toEqual(['letterhead', 'title', 'patient']);
    expect(types.slice(-3)).toEqual(['remarks', 'signatures', 'footer']);
  });
  it('shows L/E only when filled', () => {
    expect(headings(patient())).not.toContain('L/E:');
    const S = patient(); S.text.local = 'SWELLING'; expect(headings(S)).toContain('L/E:');
  });
  it('has one blood table and a separate urine table, without empty rows or columns', () => {
    const S = patient(); S.labs.cols.push('31/12/26'); S.labs.rows.forEach(r => r.push(''));
    const t = layout(S, settings()).filter(b => b.type === 'table');
    expect(t.map(x => x.id)).toEqual(['dx', 'labs', 'urine']);
    expect(t[1].head.map(c => c.text)).toEqual(['TESTS', '28/12/26', '30/12/26']);
    expect(t[1].rows.map(r => r[0].text)).toEqual(['HB/PCV', 'PLATELETS']);
    expect(t[2].rows).toHaveLength(1);
  });
  it('marks a result without a date in yellow', () => {
    const S = cleanRecord({ allergy: 'NIL', labs: { cols: [''], rows: [['HB', '12']] } });
    expect(countYellow(S, newSettings())).toBe(1);
  });
  it('the screen holds everything that the files hold', () => {
    const S = patient(), C = settings(), all = o => layout(S, C, o).flatMap(cellsOf).filter(c => c.bind).map(c => `${c.bind.join('.')}=${c.text}`);
    const screen = new Set(all({ editing: true }));
    for (const x of all()) expect(screen.has(x)).toBe(true);
  });
  it('writes medicine, review and emergency lines', () => {
    const lines = S => layout(S, settings()).filter(b => b.type === 'line').map(lineText);
    expect(lines(patient())).toEqual(['INJ. SAMPLEMOL 1 G IV 1-0-1 (28/12 - 30/12)', 'TAB. EXAMPLIDE 500 MG ORAL 1-0-1 x 30 DAYS - AFTER FOOD', 'REVIEW IN MEDICINE OPD ON 08/01/27 / SOS.', 'SUMMARY TYPED BY - TEST USER', expect.stringContaining('UNDERSTOOD'), 'IN CASE OF EMERGENCIES (FEVER, BLEEDING) CONTACT, AMBULANCE: 000-111, CASUALTY: 000-222']);
    expect(lines(newRecord())[0]).toBe('REVIEW IN ______ OPD ON ______ / SOS.');
  });
  it('never shows a hospital medicine as a home medicine', () => {
    const S = patient({ discharge: [] }), blocks = layout(S, settings()), from = blocks.findIndex(b => b.text === 'MEDICATION ADVICE');
    expect(JSON.stringify(blocks.slice(from))).not.toContain('SAMPLEMOL');
    expect(blocks[from + 1].cell.text).toBe('______');
  });
  it('leaves out a section that is switched off', () => { const C = settings(); C.sections.find(s => s.id === 'family').on = false; expect(headings(patient(), C)).not.toContain('FAMILY HISTORY'); });
});

describe('yellow count', () => {
  it('counts the made-up patient', () => expect(countYellow(patient(), settings())).toBe(1));
  it('an empty patient still needs the allergy confirmed', () => expect(countYellow(newRecord(), newSettings())).toBe(1));
  it('counts a note over two lines once, and an unclosed bracket too', () => { const S = patient(); S.text.course = '[A\nB] C\nD [E'; expect(countYellow(S, settings())).toBe(3); });
});

describe('file name', () => {
  it.each([["Mrs. Test D'Sample", 'Test_DSample'], ['Mr. A. B. Test', 'A_B_Test'], ['[Test?]', 'Test'], ['', 'Patient'], ['///', 'Patient'], ['Mrinal Test', 'Mrinal_Test'], ['சோதனை', 'சோதனை'], ['x'.repeat(300), 'x'.repeat(80)]])('%j', (name, want) => {
    const S = newRecord(); S.patient.name = name; expect(fileName(S)).toBe(`Discharge_Summary_${want}`);
  });
});

it('a normal blood table fits one page and a huge one does not', () => {
  const t = n => layout(cleanRecord({ labs: { cols: ['1', '2'], rows: Array.from({ length: n }, (_, i) => [`T${i}`, '1', '2']) } }), newSettings()).find(b => b.type === 'table');
  expect(fitsOnePage(t(28))).toBe(true); expect(fitsOnePage(t(90))).toBe(false);
});
