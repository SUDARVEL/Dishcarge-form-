// A made-up patient. No real person, hospital or result.
import { cleanRecord } from '../src/state.js';
import { newSettings } from '../src/store/settings.js';

export const settings = (more = {}) => ({ ...newSettings(), hospital: 'SAMPLE GENERAL HOSPITAL', address: '1 EXAMPLE ROAD, TEST TOWN', phone: 'PHONE: 000-000000', contact: 'AMBULANCE: 000-111, CASUALTY: 000-222', footer: '(FOR EMERGENCY CALL 000-333)', ...more });

export const patient = (more = {}) => cleanRecord({
  patient: { ip: 'IP-TEST-01', uhid: 'U-TEST-01', name: "Mrs. Test D'Sample", sexAge: 'F / 45', department: 'GENERAL MEDICINE', doctor: 'DR. EXAMPLE', admit: '28-Dec-2026 10:00', discharge: '01-Jan-2027', ward: 'W1', unit: 'U1', abha: '', mlc: 'NO' },
  allergy: 'NO KNOWN DRUG ALLERGY',
  dx: [{ code: 'A00.0', name: 'MADE-UP FEVER' }],
  text: {
    diagnosis: 'MADE-UP FEVER', complaints: 'C/O FEVER x 3 DAYS\nNO H/O COUGH', past: 'K/C/O T2DM', personal: 'MIXED DIET', family: 'NIL', general: 'PATIENT IS CONSCIOUS, ORIENTED',
    systemic: 'CVS: S1 S2 +\nRS: B/L AE +\nP/A: SOFT\nCNS: NFND', local: '', other: 'CHEST X-RAY: NORMAL', course: 'ADMITTED WITH FEVER. TREATED. IMPROVED.', selfcare: 'DRINK PLENTY OF FLUIDS', emergency: 'FEVER, BLEEDING',
  },
  labs: { cols: ['28/12/26', '30/12/26'], rows: [['HB/PCV', '12.3/35', '[11.2/33]'], ['PLATELETS', '90,000', '1,40,000'], ['CREATININE', '', '']] },
  urine: { date: '28/12/26', rows: [['PROTEIN', 'NIL'], ['GLUCOSE', '']] },
  treatment: [{ form: 'INJ.', drug: 'SAMPLEMOL', dose: '1 G', route: 'IV', freq: '1-0-1', dates: '28/12 - 30/12' }],
  discharge: [{ form: 'TAB.', drug: 'EXAMPLIDE', dose: '500 MG', route: 'ORAL', freq: '1-0-1', duration: '30 DAYS', note: 'AFTER FOOD' }],
  review: { opd: 'MEDICINE', date: '08/01/27' }, typedBy: 'TEST USER', ...more,
});
