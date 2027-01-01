// Made-up case sheet pages for the tests. No real patient, hospital or doctor.
const page = (body, css = '') => `<!DOCTYPE html><meta charset="utf-8"><style>body{margin:0;width:1000px;padding:44px 50px;box-sizing:border-box;background:#fff;color:#111;font:17px/1.55 Arial,Helvetica,sans-serif}h1,h2{text-align:center;margin:4px 0;font-size:24px}h2{font-size:19px;text-decoration:underline}table{width:100%;border-collapse:collapse;margin-top:12px}td,th{text-align:left;padding:5px 6px}.lines td,.lines th{border:1px solid #444}.pair td{width:25%}p{margin:6px 0}${css}</style>${body}`;
const table = (head, rows, cls = '') => `<table class="${cls}"><tr>${head.map(x => `<th>${x}</th>`).join('')}</tr>${rows.map(r => `<tr>${r.map(x => `<td>${x}</td>`).join('')}</tr>`).join('')}</table>`;
const HOSPITAL = '<h1>MADE-UP GENERAL HOSPITAL</h1><p style="text-align:center">12 Sample Road, Test Town</p>';
const patient = date => `<table class="pair"><tr><td>Patient Name</td><td>: Mrs. TEST SAMPLE</td><td>Age / Sex</td><td>: 54 Y / F</td></tr><tr><td>IP No</td><td>: IP26012345</td><td>UHID</td><td>: 900012345</td></tr><tr><td>Ref. By</td><td>: Dr. Example Doctor</td><td>Collected On</td><td>: ${date}</td></tr><tr><td>Sample</td><td>: EDTA / Serum</td><td>Reported On</td><td>: 31/12/2026 18:40</td></tr></table>`;

export const admission = page(`${HOSPITAL}<h2>ADMISSION RECORD</h2><table class="pair">
<tr><td>Patient Name</td><td>: Mrs. TEST SAMPLE</td><td>Age / Sex</td><td>: 54 Y / F</td></tr>
<tr><td>IP No</td><td>: IP26012345</td><td>UHID No</td><td>: 900012345</td></tr>
<tr><td>Husband Name</td><td>: Mr. OTHER PERSON</td><td>Phone</td><td>: 90000 00000</td></tr>
<tr><td>Admission Date</td><td>: 28/12/2026 10:45 AM</td><td>Department</td><td>: General Medicine</td></tr>
<tr><td>Ward</td><td>: Female Medical Ward</td><td>Unit</td><td>: Unit III</td></tr>
<tr><td>Consultant</td><td>: Dr. Example Doctor</td><td>MLC</td><td>: No</td></tr></table>`);

export const blood = page(`${HOSPITAL}${patient('28/12/2026 11:20')}<h2>HAEMATOLOGY</h2>${table(['Test Name', 'Result', 'Unit', 'Reference Range'], [
  ['Haemoglobin', '9.8', 'g/dL', '12.0 - 15.0'], ['PCV', '29.4', '%', '36 - 46'], ['RBC Count', '3.42', 'million/cumm', '3.8 - 4.8'], ['Total WBC Count', '11,200', 'cells/cumm', '4000 - 11000'],
  ['Platelet Count', '86,000', 'cells/cumm', '150000 - 410000'], ['MCV', '86.0', 'fL', '83 - 101'], ['MCH', '28.7', 'pg', '27 - 32'], ['MCHC', '33.3', 'g/dL', '31.5 - 34.5'], ['RDW-CV', '14.1', '%', '11.6 - 14.0'],
  ['Neutrophils', '72', '%', '40 - 80'], ['Lymphocytes', '20', '%', '20 - 40'], ['Eosinophils', '2', '%', '1 - 6'], ['Monocytes', '6', '%', '2 - 10'], ['Basophils', '0', '%', '0 - 2'], ['ESR', '38', 'mm/hr', '0 - 20']])}`);

export const chemistry = page(`${HOSPITAL}${patient('30/12/2026 06:15')}<h2>BIOCHEMISTRY</h2>${table(['Investigation', 'Reference Range', 'Result', 'Units'], [
  ['Random Blood Sugar', '70 - 140', '212', 'mg/dL'], ['Urea', '15 - 40', '46', 'mg/dL'], ['Creatinine', '0.6 - 1.2', '1.4', 'mg/dL'], ['Sodium', '136 - 145', '134', 'mmol/L'], ['Potassium', '3.5 - 5.1', '4.2', 'mmol/L'],
  ['Bilirubin Total', '0.3 - 1.2', '1.1', 'mg/dL'], ['Bilirubin Direct', '0.0 - 0.3', '0.4', 'mg/dL'], ['Bilirubin Indirect', '0.2 - 0.9', '0.7', 'mg/dL'], ['SGOT (AST)', '5 - 40', '88', 'U/L'], ['SGPT (ALT)', '5 - 40', '64', 'U/L'], ['Alkaline Phosphatase', '30 - 120', '110', 'U/L'],
  ['Total Protein', '6.0 - 8.3', '6.9', 'g/dL'], ['Albumin', '3.5 - 5.2', '3.6', 'g/dL'], ['Globulin', '2.0 - 3.5', '3.3', 'g/dL'], ['HbA1c', '4.0 - 5.6', '8.1', '%'], ['C-Reactive Protein', '0 - 6', '24', 'mg/L']], 'lines')}`);

export const urine = page(`${HOSPITAL}${patient('28/12/2026 12:05')}<h2>URINE ROUTINE EXAMINATION</h2>${table(['Test', 'Result', 'Reference'], [['Protein', 'TRACE', 'Nil'], ['Glucose', 'NIL', 'Nil'], ['Ketone Bodies', 'NEGATIVE', 'Negative'], ['RBC', '2-3', '0 - 2 /hpf'], ['Pus Cells', '4-6', '0 - 5 /hpf'], ['Epithelial Cells', '3-4', '0 - 5 /hpf'], ['Specific Gravity', '1.015', '1.005 - 1.030'], ['pH', '6.0', '4.5 - 8.0']])}`);

export const chart = page(`${HOSPITAL}<p>Patient Name : Mrs. TEST SAMPLE</p><h2>INVESTIGATION CHART</h2>${table(['Test', '29/12/26', '30/12/26', '31/12/26'], [['Hb', '9.6', '9.9', '10.2'], ['PCV', '29.0', '30.1', '31.0'], ['Platelets', '64,000', '92,000', '1,40,000'], ['WBC', '9,800', '8,400', '7,900'], ['Creatinine', '1.5', '', '1.2']], 'lines')}`);

export const scan = page(`${HOSPITAL}<h2>USG ABDOMEN REPORT</h2><p>Patient Name : Mrs. TEST SAMPLE</p><p>Date : 29/12/2026</p><p>LIVER: Normal in size and echotexture.</p><p>SPLEEN: Mildly enlarged, 13.2 cm.</p><p>IMPRESSION:</p><p>Mild splenomegaly.</p><p>Minimal right pleural effusion.</p><p>Dr. Example Radiologist</p>`);

export const notes = page(`${HOSPITAL}<h2>CASE NOTES</h2><p>PROVISIONAL DIAGNOSIS: Dengue fever with warning signs</p><p>ALLERGY: Not known</p><p>CHIEF COMPLAINTS:</p><p>Fever for 5 days</p><p>Body pain for 3 days</p><p>PAST HISTORY: Type 2 diabetes for 8 years</p><p>GENERAL EXAMINATION:</p><p>Conscious, oriented, BP 110/70 mmHg, PR 96/min</p>
<p>TREATMENT GIVEN:</p><p>INJ PANTOPRAZOLE 40 MG IV OD</p><p>IVF NORMAL SALINE 500 ML IV BD</p><p>TAB PARACETAMOL 650 MG PO SOS</p><p>MEDICINES TO TAKE AT HOME:</p><p>TAB METFORMIN 500 MG PO BD</p>`);

/** Lines that look like handwriting, drawn with loops. The same every time. */
export const handwritten = (() => {
  let seed = 7; const r = () => (seed = (seed * 16807) % 2147483647) / 2147483647, lines = [];
  for (let y = 120; y < 1150; y += 62) { let d = `M60 ${y}`, x = 60; while (x < 880) { const n = 3 + Math.floor(r() * 6); for (let i = 0; i < n; i++) { const w = 9 + r() * 13, up = 8 + r() * 30; d += ` q${w * 0.2} ${-up} ${w * 0.7} ${-up * r()} t${w * 0.5} ${up * 0.5 * r()}`; x += w; } x += 24; d += ` M${x} ${y + r() * 10 - 5}`; } lines.push(`<path d="${d}"/>`); }
  return page(`<svg width="920" height="1200" fill="none" stroke="#1c2f7a" stroke-width="2.4">${lines.join('')}</svg>`);
})();

export const otherPatient = page(`${HOSPITAL}${patient('29/12/2026 09:00').replace('IP26012345', 'IP26099999').replace('TEST SAMPLE', 'SECOND PERSON')}<h2>BIOCHEMISTRY</h2>${table(['Test', 'Result', 'Unit', 'Range'], [['Creatinine', '0.9', 'mg/dL', '0.6 - 1.2']])}`);
export const oldSummary = page(`${HOSPITAL}<h2>DISCHARGE SUMMARY</h2><p>IP No : IP25000001</p><p>DIAGNOSIS: Old illness</p><p>TAB OLDMEDICINE 5 MG OD</p>`);

/** How a phone photo looks: a little turned, a shadow over one side, soft and grainy. */
export const asPhoto = (src, { lean = 0, turn = 0 } = {}) => `<!DOCTYPE html><style>body{margin:0;background:#6b5a48;display:inline-block}div{position:relative;margin:60px;transform:rotate(${lean}deg);filter:blur(.5px) contrast(.82) sepia(.18)}img{display:block;width:1500px}i{position:absolute;inset:0;background:linear-gradient(105deg,#0000 30%,#0007)}</style><div><img src="${src}"><i></i></div>`;
