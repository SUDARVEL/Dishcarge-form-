import { describe, it, expect, vi } from 'vitest';
import { readFileSync } from 'node:fs';
vi.mock('pdfmake/build/pdfmake.js', () => ({ default: {} }));
import { pdfDefinition, breakLongWords } from '../../src/export/pdf.js';
import { fontCovers, missingCharacters } from '../../src/export/font-check.js';
import { readLines, readContact } from '../../src/export/letterhead.js';
import { kindOf } from '../../src/files/open-files.js';
import { DRAFT } from '../../src/layout.js';
import { patient, settings } from '../made-up-patient.js';

describe('PDF', () => {
  it('says DRAFT only while a yellow item remains', () => {
    const S = patient(); expect(pdfDefinition(S, settings()).header.text).toBe(DRAFT);
    S.labs.rows[0][2] = '11.2/33'; expect(pdfDefinition(S, settings()).header).toBeUndefined();
  });
  it('marks yellow text', () => expect(JSON.stringify(pdfDefinition(patient(), settings()))).toContain('{"text":"[11.2/33]","background":"#ffff00"}'));
  it('breaks a very long word but loses nothing', () => {
    const t = `short ${'x'.repeat(300)} 14900/32.1`; expect(breakLongWords(t, 100, 9).replace(/\n/g, '')).toBe(t); expect(breakLongWords('12.3/35', 50, 9)).toBe('12.3/35');
  });
  it('finds characters that the font cannot print', () => {
    const file = readFileSync('node_modules/pdfmake/build/vfs_fonts.js', 'utf8'), font = file.match(/"Roboto-Regular\.ttf": "([^"]+)"/)[1];
    expect(missingCharacters('HB ↓ 5 µg ≥ 37°C é', fontCovers(new Uint8Array(Buffer.from(font, 'base64'))))).toEqual(['↓']);
  });
});

describe('letterhead lines', () => {
  it('reads hospital, address, phone, contact and footer', () => {
    const t = ['', 'SAMPLE HOSPITAL', '1 EXAMPLE ROAD', 'PHONE: 000', 'DISCHARGE SUMMARY', 'Patient Name: X', 'IN CASE OF EMERGENCIES (FEVER) CONTACT, AMBULANCE: 1, CASUALTY: 2', '(FOR EMERGENCY CALL 3)'];
    expect(readLines(t)).toEqual({ hospital: 'SAMPLE HOSPITAL', address: '1 EXAMPLE ROAD', phone: 'PHONE: 000' });
    expect(readContact(t)).toEqual({ contact: 'AMBULANCE: 1, CASUALTY: 2', footer: '(FOR EMERGENCY CALL 3)' });
  });
  it('never takes a patient line', () => { expect(readLines(['SAMPLE HOSPITAL', 'Patient Name: X', 'IP No: 5'])).toEqual({ hospital: 'SAMPLE HOSPITAL', address: '', phone: '' }); expect(readLines(['Name: X'])).toEqual({}); });
});

it('knows a file by its first bytes, not its name', () => {
  const b = s => new Uint8Array(Buffer.from(s, 'latin1'));
  expect(kindOf(b('\0\0\0\x18ftypheic'), 'a.jpg')).toBe('heic');
  expect(kindOf(b('%PDF-1.4'), 'a')).toBe('pdf'); expect(kindOf(b('PK\x03\x04'), 'a.zip')).toBe('zip'); expect(kindOf(b('PK\x03\x04'), 'a.docx')).toBe('word');
  expect(kindOf(b('\xff\xd8\xff'), 'a.png')).toBe('photo'); expect(kindOf(b(''), 'a.jpg')).toBe('broken'); expect(kindOf(b('hello'), 'a.txt')).toBe('other');
});
