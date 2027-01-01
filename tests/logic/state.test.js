import { describe, it, expect } from 'vitest';
import { cleanRecord, createStore, newRecord, safeText } from '../../src/state.js';
import { cleanSettings, newSettings } from '../../src/store/settings.js';

describe('record clean-up', () => {
  it.each([null, undefined, 'x', 5, [], {}])('turns %j into a complete empty record', bad => {
    const r = cleanRecord(bad), n = newRecord();
    expect(Object.keys(r).sort()).toEqual(Object.keys(n).sort());
    expect(r.labs).toEqual({ cols: [], rows: [] });
    expect(Object.values(r.patient).every(v => v === '')).toBe(true);
  });
  it('makes every lab row as wide as the dates and never invents a value', () => {
    const r = cleanRecord({ labs: { cols: ['a', 'b'], rows: [['HB', 12], ['WBC', '1', '2', '3'], 'bad', null] } });
    expect(r.labs.rows).toEqual([['HB', '12', ''], ['WBC', '1', '2']]);
  });
  it('keeps hospital and home medicines apart', () => {
    const r = cleanRecord({ treatment: [{ drug: 'A' }] });
    expect(r.treatment[0].drug).toBe('A');
    expect(r.discharge).toEqual([]);
  });
  it('removes characters that break a Word file, and keeps medical signs', () => {
    expect(safeText('a\u0000b\u0007\ud800c')).toBe('abc');
    expect(safeText('≥ 5 µg\t37°C ↓ 😀')).toBe('≥ 5 µg 37°C ↓ 😀');
    expect(safeText('a\r\nb\u000bc')).toBe('a\nb\nc');
  });
});

describe('undo', () => {
  it('takes back one run of typing, then a row, and keeps nothing after a new patient', () => {
    const s = createStore();
    s.remember(); s.type(['allergy'], 'P'); s.type(['allergy'], 'PE');
    s.change(r => r.dx.push({ code: '1', name: 'X' }));
    expect(s.undo()).toBe(true); expect(s.record.dx).toEqual([]); expect(s.record.allergy).toBe('PE');
    s.undo(); expect(s.record.allergy).toBe(''); expect(s.undo()).toBe(false);
    s.change(r => { r.allergy = 'Q'; }); s.replace(newRecord()); expect(s.canUndo).toBe(false);
  });
});

describe('saved format', () => {
  it('survives damaged data and always has every section once', () => {
    const ids = newSettings().sections.map(s => s.id);
    for (const bad of [null, 'x', { sections: 'x' }, { sections: [null, { id: 'nope' }, { id: 'labs', kind: 'text' }, { id: 'labs' }] }]) {
      const C = cleanSettings(bad);
      expect(C.sections.map(s => s.id).sort()).toEqual([...ids].sort());
      expect(C.sections.find(s => s.id === 'labs').kind).toBe('labs');
    }
    expect(cleanSettings({ logoL: 'https://x.test/a.png' }).logoL).toBe('');
  });
});
