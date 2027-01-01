import { test, expect, photo, pdf, zip, file, at, type, save, readWord, readPdf } from './helpers.js';

const DRAFT = 'DRAFT - NOT VALID UNTIL CHECKED AND SIGNED BY THE TREATING DOCTOR';
async function fillMadeUpPatient(page) {
  for (const [k, v] of Object.entries({ ip: 'IP-TEST-01', uhid: 'U-TEST-01', name: "Mrs. Test D'Sample", sexAge: 'F / 45', department: 'GENERAL MEDICINE', doctor: 'DR. EXAMPLE', admit: '28-Dec-2026', discharge: '01-Jan-2027', ward: 'W1', unit: 'U1', mlc: 'NO' })) await type(page, `patient.${k}`, v);
  for (const [k, v] of Object.entries({ diagnosis: 'MADE-UP FEVER', complaints: 'C/O FEVER x 3 DAYS\nNO H/O COUGH', general: 'CONSCIOUS, ORIENTED', systemic: 'CVS: S1 S2 +\nRS: CLEAR', other: 'CHEST X-RAY: NORMAL', course: 'ADMITTED WITH FEVER.\n[condition at discharge?]', selfcare: 'DRINK FLUIDS', emergency: 'FEVER, BLEEDING' })) await type(page, `text.${k}`, v);
  const press = name => page.getByRole('button', { name, exact: true }).click();
  await press('Add diagnosis'); await type(page, 'dx.0.code', 'A00.0'); await type(page, 'dx.0.name', 'MADE-UP FEVER');
  await press('Add test'); await type(page, 'labs.rows.0.0', 'HB/PCV'); await type(page, 'labs.cols.0', '28/12/26'); await type(page, 'labs.rows.0.1', '12.3/35');
  await press('Add date'); await type(page, 'labs.cols.1', '30/12/26'); await type(page, 'labs.rows.0.2', '[11.2/33 - overwritten]');
  await press('Add urine test'); await type(page, 'urine.date', '28/12/26'); await type(page, 'urine.rows.0.0', 'PROTEIN'); await type(page, 'urine.rows.0.1', 'NIL');
  await press('Add medicine given in hospital'); await type(page, 'treatment.0.drug', 'SAMPLEMOL'); await type(page, 'treatment.0.dose', '1 G');
  await press('Add medicine to take at home'); await type(page, 'discharge.0.drug', 'EXAMPLIDE'); await type(page, 'discharge.0.freq', '1-0-1');
}

test('upload, fill, confirm, undo and download both files', async ({ app }) => {
  await expect(app.getByText('Handwriting cannot be read')).toBeVisible();
  await expect(app.locator('#hosted')).toBeHidden();
  await app.locator('#files').setInputFiles([
    file('page1.jpg', await photo(app)), file('lab.pdf', await pdf(2)),
    file('chat.zip', await zip({ 'IMG-10.png': await photo(app, { type: 'image/png' }), 'IMG-2.jpg': await photo(app), '_chat.txt': 'hello', '__MACOSX/IMG-2.jpg': 'x' })),
  ]);
  await expect(app.locator('#page-count')).toHaveText('5 pages ready');
  expect(await app.locator('#thumbs img').evaluateAll(x => x.map(i => i.alt))).toEqual(['Page 1: page1.jpg', 'Page 2: lab.pdf, page 1', 'Page 3: lab.pdf, page 2', 'Page 4: IMG-2.jpg', 'Page 5: IMG-10.png']);
  // The PDF page is really drawn, not blank.
  const dark = await app.locator('#thumbs img').nth(1).evaluate(async i => { await i.decode(); const c = document.createElement('canvas'); c.width = i.naturalWidth; c.height = i.naturalHeight; const g = c.getContext('2d'); g.drawImage(i, 0, 0); return g.getImageData(0, 0, c.width, c.height).data.filter((v, k) => k % 4 === 0 && v < 100).length; });
  expect(dark).toBeGreaterThan(100);

  await app.getByRole('button', { name: 'Fill the form by hand' }).click();
  await expect(app.locator('#steps [aria-current]')).toContainText('Fill and check');
  await expect(app.locator('#page-now')).toHaveText('Page 1 of 5');
  await app.locator('#page-after').click(); await expect(app.locator('#page-now')).toHaveText('Page 2 of 5');
  await fillMadeUpPatient(app);
  await expect(app.locator('#left')).toHaveText('3 to confirm'); // allergy, lab value, condition

  const word = await readWord((await save(app, 'Download Word')).data);
  expect(word.header).toBe(DRAFT);
  expect(word.yellow).toEqual(['[ALLERGY NOT RECORDED - confirm]', '[11.2/33 - overwritten]', '[condition at discharge?]']);
  const order = ['DISCHARGE SUMMARY', 'IP No:', 'Discharge Description:', 'DIAGNOSIS: ', 'PRESENTING COMPLAINTS', 'PAST HISTORY', 'PERSONAL HISTORY', 'FAMILY HISTORY', 'GENERAL EXAMINATION', 'S/E:', 'INVESTIGATIONS:', 'COMPLETE URINE', 'CHEST X-RAY', 'COURSE IN THE HOSPITAL', 'TREATMENT GIVEN', 'SAMPLEMOL', 'ADVICE ON DISCHARGE', 'SELF CARE ADVICE', 'MEDICATION ADVICE', 'EXAMPLIDE', 'REVIEW IN', 'SUMMARY TYPED BY', 'I HAVE CLEARLY UNDERSTOOD', 'IN CASE OF EMERGENCIES', 'Remarks:', 'Signature of Unit Chief'].map(t => word.text.indexOf(t));
  expect(order).not.toContain(-1); expect(order).toEqual([...order].sort((a, b) => a - b));
  const blood = word.tables.filter(t => t[0][0] === 'TESTS'), urine = word.tables.filter(t => t[0][0] === 'COMPLETE URINE');
  expect(blood).toEqual([[['TESTS', '28/12/26', '30/12/26'], ['HB/PCV', '12.3/35', '[11.2/33 - overwritten]']]]);
  expect(urine).toEqual([[['COMPLETE URINE', '28/12/26'], ['PROTEIN', 'NIL']]]);

  const draftPdf = await readPdf((await save(app, 'Download PDF')).data);
  for (const p of draftPdf) expect(p).toContain(DRAFT);

  // Confirm with the keyboard only.
  await app.getByRole('button', { name: 'Next yellow item' }).click();
  await expect(app.locator('#confirm-text')).toBeFocused();
  await app.locator('#confirm-text').fill('');
  await app.keyboard.press('Enter'); await expect(app.locator('#confirm-note')).toBeVisible();
  await app.keyboard.type('NO KNOWN DRUG ALLERGY'); await app.keyboard.press('Enter');
  await expect(app.locator('#left')).toHaveText('2 to confirm');
  await expect(app.locator('#confirm-item')).toHaveText('HB/PCV, 30/12/26: 11.2/33 - overwritten');
  await expect(app.locator('#confirm-text')).toHaveValue('11.2/33'); await app.keyboard.press('Enter');
  await expect(app.locator('#left')).toHaveText('1 to confirm');
  await app.locator('#confirm-remove').click();
  await expect(app.locator('#left')).toHaveText('Nothing to confirm');
  await app.getByRole('button', { name: 'Undo' }).click();
  await expect(app.locator('#left')).toHaveText('1 to confirm');
  await at(app, 'text.course').locator('mark').click();
  await app.locator('#confirm-text').fill('STABLE AT DISCHARGE.'); await app.locator('#confirm-save').click();

  await app.locator('#steps').getByRole('button', { name: 'Download' }).click();
  await expect(app.locator('#ready')).toContainText('No yellow items are left');
  const last = await save(app, 'Word file You can still change it in Microsoft Word. Download Word');
  expect(last.name).toBe('Discharge_Summary_Test_DSample.docx');
  const clean = await readWord(last.data);
  expect(clean.header).toBe(''); expect(clean.yellow).toEqual([]); expect(clean.text).toContain('STABLE AT DISCHARGE.'); expect(clean.text).toContain("Mrs. Test D'Sample");
  const done = await save(app, 'Download PDF'); expect(done.name).toBe('Discharge_Summary_Test_DSample.pdf');
  const text = (await readPdf(done.data)).join('');
  expect(text).not.toContain('DRAFT'); expect(text).toContain('DIAGNOSIS: NO KNOWN DRUG ALLERGY');
});

test('problem files get a clear message and good files still open', async ({ app }) => {
  const heic = Buffer.from('\0\0\0\x18ftypheic\0\0\0\0mif1heic', 'latin1');
  await app.locator('#files').setInputFiles([
    file('iphone.heic', heic), file('renamed.jpg', heic), file('locked.pdf', await pdf(1, { userPassword: 'made-up' })), file('broken.pdf', Buffer.from('%PDF-1.4 nothing')),
    file('broken.jpg', Buffer.from('\xff\xd8\xff\xe0 nothing', 'latin1')), file('notes.txt', Buffer.from('hello')), file('empty.jpg', Buffer.alloc(0)), file('nothing.zip', await zip({ 'a.txt': 'b' })),
    file('mixed.zip', await zip({ 'x.heic': heic, 'ok.jpg': await photo(app) })), file('good.jpg', await photo(app)),
  ]);
  await expect(app.locator('#page-count')).toHaveText('2 pages ready');
  const problems = app.locator('#problems li');
  await expect(problems).toHaveCount(9);
  for (const [name, text] of [['iphone.heic', 'HEIC'], ['renamed.jpg', 'HEIC'], ['locked.pdf', 'password'], ['broken.pdf', 'could not be opened'], ['broken.jpg', 'could not be opened'], ['notes.txt', 'cannot be used'], ['empty.jpg', 'could not be opened'], ['nothing.zip', 'no photos'], ['x.heic', 'HEIC']]) await expect(problems.filter({ hasText: name })).toContainText(text);
});

test('20 pages, a sideways photo, the 60 page limit and remove all', async ({ app }) => {
  await app.locator('#files').setInputFiles(await Promise.all(Array.from({ length: 20 }, async (_, i) => file(`p${i + 1}.jpg`, await photo(app, { width: 1200, height: 800 })))));
  await expect(app.locator('#page-count')).toHaveText('20 pages ready', { timeout: 30_000 });
  const size = () => app.locator('#thumbs img').first().evaluate(async i => { await i.decode(); return [i.naturalWidth, i.naturalHeight]; });
  expect(await size()).toEqual([1200, 800]);
  await app.getByRole('button', { name: 'Turn page 1', exact: true }).first().click();
  await expect.poll(size).toEqual([800, 1200]);
  await app.getByRole('button', { name: 'Remove page 20' }).click();
  await expect(app.locator('#page-count')).toHaveText('19 pages ready');
  await app.locator('#files').setInputFiles(file('long.pdf', await pdf(45)));
  await expect(app.locator('#page-count')).toHaveText('60 pages ready', { timeout: 40_000 });
  await expect(app.locator('#problems')).toContainText('Only 60 pages fit');
  await app.locator('#clear-pages').click(); await app.getByRole('dialog').getByRole('button', { name: 'Remove all pages' }).click();
  await expect(app.locator('#page-count')).toHaveText('No pages yet');
});

test('an empty patient, seven lab dates, a very long course and odd characters', async ({ app }) => {
  await app.getByRole('button', { name: 'Fill the form by hand' }).click();
  const empty = await save(app, 'Download Word'); expect(empty.name).toBe('Discharge_Summary_Patient.docx');
  expect((await readWord(empty.data)).header).toBe(DRAFT);
  expect((await readPdf((await save(app, 'Download PDF')).data))[0]).toContain(DRAFT);

  await app.getByRole('button', { name: 'Add test', exact: true }).click();
  for (let i = 0; i < 6; i++) await app.getByRole('button', { name: 'Add date', exact: true }).click();
  for (let i = 0; i < 29; i++) await app.getByRole('button', { name: 'Add test', exact: true }).click();
  await app.evaluate(() => { // fast typing into 30 rows
    const put = (p, v) => { const e = document.querySelector(`#paper [data-path="${p}"]`); e.focus(); e.textContent = v; e.dispatchEvent(new Event('input')); };
    for (let j = 0; j < 7; j++) put(`labs.cols.${j}`, `2${j}/12/26`);
    for (let i = 0; i < 30; i++) { put(`labs.rows.${i}.0`, `TEST ${i + 1}`); for (let j = 1; j < 8; j++) put(`labs.rows.${i}.${j}`, '11,200/33.5'); }
  });
  await type(app, 'text.course', 'ADMITTED WITH A MADE-UP ILLNESS AND TREATED. '.repeat(400));
  await type(app, 'text.general', 'SPO2 ≥ 95 % <b>&"quotes"\u0007 37.5°C');
  const word = await readWord((await save(app, 'Download Word')).data), blood = word.tables.filter(t => t[0][0] === 'TESTS');
  expect(blood).toHaveLength(1); expect(blood[0]).toHaveLength(31); expect(blood[0][0]).toHaveLength(8);
  expect(word.xml).toContain('<w:tblHeader/>'); expect(word.text).toContain('SPO2 ≥ 95 % <b>&"quotes" 37.5°C');
  const pages = await readPdf((await save(app, 'Download PDF')).data);
  expect(pages.length).toBeGreaterThanOrEqual(4); for (const p of pages) expect(p).toContain(DRAFT);
  expect(pages.join('\n').match(/11,200\/33\.5/g)).toHaveLength(210);
  expect(pages.filter(p => p.includes('11,200/33.5'))).toHaveLength(1); // the table stays on one page
  expect(pages.join(' ').match(/MADE-UP ILLNESS/g)).toHaveLength(400);

  await type(app, 'text.general', 'HB ↓');
  await app.getByRole('button', { name: 'Download PDF', exact: true }).click();
  await expect(app.locator('#toast')).toContainText('The PDF cannot print: ↓');
  await expect(app.locator('#pdf')).toBeEnabled();
});

test('the letterhead is copied from a Word file, remembered, and holds no patient details', async ({ app }) => {
  // Make the old summary with the app itself, then copy from it into a fresh format.
  await app.locator('#open-customise').click();
  for (const [k, v] of Object.entries({ hospital: 'SAMPLE GENERAL HOSPITAL', address: '1 EXAMPLE ROAD', phone: 'PHONE: 000-000', contact: 'AMBULANCE: 1, CASUALTY: 2', footer: '(FOR EMERGENCY CALL 3)' })) await app.locator(`#set-${k}`).fill(v);
  const logo = file('logo.png', await photo(app, { width: 300, height: 200, type: 'image/png' }), 'image/png');
  await app.getByLabel('Add left logo').setInputFiles(logo); await app.getByLabel('Add right logo').setInputFiles(logo);
  await type(app, 'patient.name', 'SECRET MADEUP NAME');
  const old = await save(app, 'Download Word');
  await app.getByRole('button', { name: 'Go back to the first format' }).click(); await app.getByRole('button', { name: 'Yes, go back' }).click();
  await expect(app.locator('.letterhead')).toHaveCount(0);
  await app.locator('#steps').getByRole('button', { name: 'Upload' }).click();
  await app.locator('#letterhead-file').setInputFiles(file('old.docx', old.data));
  await expect(app.locator('#letterhead-state')).toHaveText('Using the format of: SAMPLE GENERAL HOSPITAL');
  const kept = await app.evaluate(() => JSON.stringify({ ...localStorage }) + JSON.stringify({ ...sessionStorage }));
  expect(kept).toContain('AMBULANCE: 1, CASUALTY: 2'); expect(kept).not.toContain('MADEUP');
  app.on('dialog', d => d.accept()); await app.reload();
  await expect(app.locator('#letterhead-state')).toHaveText('Using the format of: SAMPLE GENERAL HOSPITAL');
  await app.getByRole('button', { name: 'Fill the form by hand' }).click();
  await expect(app.locator('.letterhead img')).toHaveCount(2); await expect(app.locator('.footer')).toHaveText('(FOR EMERGENCY CALL 3)');
  await expect(at(app, 'patient.name')).toHaveText('');
  await app.locator('#tab-customise').click(); await app.locator('#panel-customise input[accept=".docx"]').setInputFiles(file('bad.docx', Buffer.from('nope')));
  await expect(app.locator('#toast')).toContainText('not a Word .docx file');
});

test('keyboard typing, new patient and the warning before closing', async ({ app }) => {
  await app.getByRole('button', { name: 'Fill the form by hand' }).click();
  await expect(at(app, 'patient.ip')).toBeFocused();
  await app.keyboard.type('IP-1'); await app.keyboard.press('Enter'); await app.keyboard.type('U-1'); await app.keyboard.press('Tab'); await app.keyboard.type('TEST [ONE');
  await expect(at(app, 'patient.uhid')).toHaveText('U-1');
  await expect(app.locator('#left')).toHaveText('2 to confirm'); // an open bracket counts as yellow
  await app.keyboard.press('Shift+Enter'); await expect(at(app, 'patient.uhid')).toBeFocused();
  let asked = 0; app.on('dialog', d => { asked++; d.dismiss(); });
  await app.close({ runBeforeUnload: true }); await expect.poll(() => asked).toBe(1);
  await app.locator('#new').click(); await app.getByRole('button', { name: 'Cancel' }).click(); await expect(at(app, 'patient.ip')).toHaveText('IP-1');
  await app.locator('#new').click(); await app.getByRole('button', { name: 'Yes, clear it' }).click();
  await expect(app.locator('#upload')).toBeVisible(); await expect(app.locator('#tools')).toBeHidden();
  await app.getByRole('button', { name: 'Fill the form by hand' }).click(); await expect(at(app, 'patient.ip')).toHaveText(''); await expect(app.locator('#undo')).toBeDisabled();
});
