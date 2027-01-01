// Reads made-up pages with the real text reader, from the disk and with the network off.
import { test as base, expect, file, at, save, readWord } from './helpers.js';
import * as MADE_UP from '../made-up-pages.js';
import { Document, Packer, Paragraph } from 'docx';

const test = base.extend({
  /** Gives a picture of a made-up page. lean: like a phone photo. turn: sideways or upside down. */
  shoot: async ({ browser }, use) => {
    const p = await browser.newPage({ viewport: { width: 1000, height: 1300 }, deviceScaleFactor: 2 }), flat = await browser.newPage({ viewport: { width: 1000, height: 1300 } });
    await use(async (name, { lean, turn } = {}) => {
      await p.setContent(MADE_UP[name]);
      let jpg = await p.screenshot({ type: 'jpeg', quality: 85, fullPage: true });
      if (lean) { await flat.setContent(MADE_UP.asPhoto(`data:image/jpeg;base64,${jpg.toString('base64')}`, { lean })); jpg = await flat.screenshot({ type: 'jpeg', quality: 78, fullPage: true }); }
      if (turn) jpg = Buffer.from(await flat.evaluate(async ([b, t]) => { const i = new Image(); i.src = `data:image/jpeg;base64,${b}`; await i.decode(); const c = document.createElement('canvas'), s = t % 180; c.width = s ? i.height : i.width; c.height = s ? i.width : i.height; const g = c.getContext('2d'); g.translate(c.width / 2, c.height / 2); g.rotate(t * Math.PI / 180); g.drawImage(i, -i.width / 2, -i.height / 2); return c.toDataURL('image/jpeg', 0.9).split(',')[1]; }, [jpg.toString('base64'), turn]), 'base64');
      return file(`${name}.jpg`, jpg, 'image/jpeg');
    });
    await p.close(); await flat.close();
  },
});
test.setTimeout(360_000);

async function make(app, files) {
  await app.locator('#files').setInputFiles(files);
  await expect(app.locator('#page-count')).toHaveText(`${files.length} ${files.length === 1 ? 'page' : 'pages'} ready`);
  await app.locator('#make').click();
  await expect(app.locator('#report')).toBeVisible({ timeout: 300_000 });
}
/** Test name -> values, as shown on the screen. */
const labs = app => app.evaluate(() => Object.fromEntries([...document.querySelectorAll('#paper [data-path^="labs.rows."][data-path$=".0"]')].map(e => [e.textContent, [...e.closest('tr').querySelectorAll('td .field')].slice(1).map(x => x.textContent)])));
/** A wrong number is never acceptable. "unclear" is, because a person then types it. */
function right(got, want) { for (const [name, v] of Object.entries(want)) got[name].forEach((g, i) => { if (!g.includes('unclear')) expect(g, name).toBe(v[i]); }); }

test('phone photos and a template become a yellow draft', async ({ app, shoot }) => {
  const P = t => new Paragraph(t);
  const template = await Packer.toBuffer(new Document({ sections: [{ children: ['SAMPLE GENERAL HOSPITAL', '1 EXAMPLE ROAD', 'PHONE: 000-000', 'DISCHARGE SUMMARY', 'Patient Name: SECRET PERSON', 'FINAL DIAGNOSIS: SECRET ILLNESS', 'HOSPITAL COURSE:', 'SECRET COURSE', 'CHIEF COMPLAINTS:', 'INVESTIGATIONS:', 'TREATMENT GIVEN:', 'DISCHARGE MEDICATIONS:', 'TAB SECRETMOL'].map(P) }] }));
  await app.locator('#letterhead-file').setInputFiles(file('old.docx', template));
  await expect(app.locator('#letterhead-state')).toHaveText('Using the format of: SAMPLE GENERAL HOSPITAL');
  await make(app, [await shoot('admission', { lean: 2.3 }), await shoot('blood', { lean: -1.7 }), await shoot('notes'), await shoot('handwritten')]);

  await expect(app.locator('#report')).toContainText('3 of 4 pages were read'); await expect(app.locator('#report')).toContainText('Page 4: handwritten'); await expect(app.locator('#report')).toContainText('take at home');
  await expect(at(app, 'patient.name')).toHaveText('[Mrs. TEST SAMPLE]'); await expect(at(app, 'patient.uhid')).toHaveText('[900012345]');
  const got = await labs(app);
  right(got, { 'HB/PCV': ['[9.8/29.4]'], WBC: ['[11,200]'], PLATELETS: ['[86,000]'], 'MCV / MCH / MCHC': ['[86.0/28.7/33.3]'], LYMPHOCYTE: ['[20]'], 'EOSINOPHIL / BASOPHIL': ['[2/0]'] });
  expect(Object.values(got).flat().filter(x => x && !x.includes('unclear')).length).toBeGreaterThan(6);
  await expect(at(app, 'treatment.0.drug')).toHaveText('[PANTOPRAZOLE]');
  await expect(app.locator('#paper .drug.discharge')).toHaveCount(0);
  const text = await app.locator('#paper').innerText();
  expect(text).not.toMatch(/SECRET|METFORMIN/i); expect(text.indexOf('HOSPITAL COURSE:')).toBeLessThan(text.indexOf('CHIEF COMPLAINTS:')); expect(text).toContain('DISCHARGE MEDICATIONS:');
  // Nothing that was read is plain: every filled value is in yellow.
  const plain = await app.evaluate(() => [...document.querySelectorAll('#paper [data-path]')].filter(e => !/^(labs|urine)\.rows\.\d+\.0$/.test(e.dataset.path)).map(e => { const c = e.cloneNode(true); c.querySelectorAll('mark').forEach(m => m.remove()); return c.textContent.trim(); }).filter(Boolean));
  expect(plain).toEqual([]);

  // A yellow item shows the part of the photo, and can be confirmed.
  await at(app, 'patient.name').locator('mark').click();
  await expect(app.locator('#confirm-photo canvas')).toBeVisible(); await expect(app.locator('#confirm-photo')).toContainText('Show page');
  await app.locator('#confirm-save').click(); await expect(at(app, 'patient.name')).toHaveText('Mrs. TEST SAMPLE');
  const word = await readWord((await save(app, 'Download Word')).data);
  expect(word.header).toContain('DRAFT'); expect(word.text).not.toMatch(/SECRET|METFORMIN/i); expect(word.yellow.join()).toContain('PANTOPRAZOLE');
});

test('a sideways page, an upside down page and a chart with many dates', async ({ app, shoot }) => {
  await make(app, [await shoot('chemistry', { turn: 90 }), await shoot('urine', { turn: 180 }), await shoot('chart')]);
  await expect(app.locator('#report')).toContainText('3 of 3 pages were read');
  const cols = await app.locator('#paper [data-path^="labs.cols."]').allTextContents();
  expect(cols).toEqual(['[29/12/26]', '[30/12/2026]', '[31/12/26]']);
  const got = await labs(app);
  right(got, { 'HB/PCV': ['[9.6/29.0]', '[9.9/30.1]', '[10.2/31.0]'], PLATELETS: ['[64,000]', '[92,000]', '[1,40,000]'], CREATININE: ['[1.5]', '[1.4]', '[1.2]'], 'SODIUM / POTASSIUM': ['', '[134/4.2]', ''], 'BILIRUBIN TOTAL / DIRECT': ['', '[1.1/0.4]', ''] });
  expect(Object.values(got).flat().filter(x => x && !x.includes('unclear')).length).toBeGreaterThan(12);
  await expect(at(app, 'urine.rows.0.1')).toHaveText('[TRACE]');
});

test('two patients give a warning, and Undo takes it all back', async ({ app, shoot }) => {
  await make(app, [await shoot('admission'), await shoot('otherPatient'), await shoot('oldSummary')]);
  await expect(app.locator('#report .alert').first()).toContainText('not the same on every page'); await expect(app.locator('#report')).toContainText('Page 3 is a discharge summary');
  await expect(at(app, 'patient.name')).toHaveText('[unclear]');
  await app.locator('#undo').click(); await expect(at(app, 'patient.name')).toHaveText(''); await expect(app.locator('#left')).toHaveText('1 to confirm');
  await app.locator('#steps').getByRole('button', { name: 'Upload' }).click();
  await app.getByRole('button', { name: 'Remove page 2' }).click(); await app.locator('#make').click();
  await expect(at(app, 'patient.name')).toHaveText('[Mrs. TEST SAMPLE]');
});

test('reading can be stopped and started again', async ({ app, shoot }) => {
  await app.locator('#files').setInputFiles([await shoot('blood'), await shoot('chemistry')]); await expect(app.locator('#page-count')).toHaveText('2 pages ready');
  await app.locator('#make').click(); await expect(app.locator('#reading-text')).toContainText('Reading page 1 of 2');
  await app.locator('#stop').click(); await expect(app.locator('#report')).toContainText('0 of 2 pages were read'); await expect(app.locator('#report')).toContainText('you pressed Stop');
  await app.locator('#steps').getByRole('button', { name: 'Upload' }).click(); await app.locator('#make').click();
  await expect(app.locator('#report')).toContainText('2 of 2 pages were read', { timeout: 300_000 });
});
