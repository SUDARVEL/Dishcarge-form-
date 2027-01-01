// Opens the built file straight from the disk, with the network blocked, and makes the made-up files.
import { test as base, expect } from '@playwright/test';
import { createRequire } from 'node:module';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { readFile } from 'node:fs/promises';
import JSZip from 'jszip';
const require = createRequire(import.meta.url), PdfPrinter = require('pdfmake');
export const APP = pathToFileURL(fileURLToPath(new URL('../../dist/index.html', import.meta.url))).href;

export const test = base.extend({
  app: async ({ page, context }, use) => {
    const requests = [], errors = [];
    // Only our page: Edge loads its own edge:// download pop-up in the same window.
    page.on('request', r => { if (!/^(blob|data):/.test(r.url()) && r.url() !== APP) requests.push(r.url()); });
    page.on('websocket', w => requests.push(w.url()));
    page.on('pageerror', e => errors.push(String(e)));
    page.on('console', m => { if (m.type() === 'error') errors.push(m.text()); });
    await context.setOffline(true);
    await page.goto(APP);
    await use(page);
    expect(requests, 'the page must not ask for anything from the network').toEqual([]);
    expect(errors, 'no errors in the page').toEqual([]);
  },
});
export { expect };

/** A made-up page as a picture. */
export const photo = (page, { text = 'MADE-UP CASE SHEET', width = 900, height = 1200, type = 'image/jpeg' } = {}) => page.evaluate(([t, w, h, k]) => {
  const c = document.createElement('canvas'); c.width = w; c.height = h;
  const g = c.getContext('2d'); g.fillStyle = '#fff'; g.fillRect(0, 0, w, h); g.fillStyle = '#123'; g.font = '48px Arial'; g.fillText(t, 60, 120); g.fillRect(60, 160, 300, 20);
  return c.toDataURL(k).split(',')[1];
}, [text, width, height, type]).then(x => Buffer.from(x, 'base64'));

export const pdf = (pages = 2, options = {}) => new Promise((ok, no) => {
  const doc = new PdfPrinter({ Helvetica: { normal: 'Helvetica' } }).createPdfKitDocument({
    ...options, defaultStyle: { font: 'Helvetica' }, content: Array.from({ length: pages }, (_, i) => ({ text: `MADE-UP PDF PAGE ${i + 1}`, pageBreak: i ? 'before' : undefined })),
  }), parts = [];
  doc.on('data', d => parts.push(d)); doc.on('end', () => ok(Buffer.concat(parts))); doc.on('error', no); doc.end();
});
export async function zip(files) { const z = new JSZip(); for (const [n, d] of Object.entries(files)) z.file(n, d); return z.generateAsync({ type: 'nodebuffer' }); }
export const file = (name, buffer, mimeType = 'application/octet-stream') => ({ name, mimeType, buffer });

export const at = (page, path) => page.locator(`#paper [data-path="${path}"]`);
export async function type(page, path, value) { await at(page, path).fill(value); }

export async function save(page, button) {
  const [d] = await Promise.all([page.waitForEvent('download'), page.getByRole('button', { name: button, exact: true }).first().click()]);
  return { name: d.suggestedFilename(), data: await readFile(await d.path()) };
}
export async function readWord(data) {
  const z = await JSZip.loadAsync(data), xml = await z.file('word/document.xml').async('string');
  const text = x => [...x.matchAll(/<w:t(?: [^>]*)?>([^<]*)<\/w:t>/g)].map(m => m[1]).join('').replace(/&apos;/g, "'").replace(/&quot;/g, '"').replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&amp;/g, '&');
  return {
    zip: z, xml, text: text(xml), paragraphs: [...xml.matchAll(/<w:p[ >].*?<\/w:p>/gs)].map(m => text(m[0])),
    tables: [...xml.matchAll(/<w:tbl>.*?<\/w:tbl>/gs)].map(t => [...t[0].matchAll(/<w:tr[ >].*?<\/w:tr>/gs)].map(r => [...r[0].matchAll(/<w:tc>.*?<\/w:tc>/gs)].map(c => text(c[0])))),
    yellow: [...xml.matchAll(/<w:r>(?:(?!<\/w:r>).)*<w:highlight w:val="yellow"\/>.*?<\/w:r>/gs)].map(m => text(m[0])),
    header: (await Promise.all(Object.keys(z.files).filter(n => /header\d*\.xml$/.test(n)).map(n => z.file(n).async('string')))).map(text).join(''),
  };
}
export async function readPdf(data) {
  const { getDocument } = require('pdfjs-dist/legacy/build/pdf.js');
  const doc = await getDocument({ data: new Uint8Array(data), verbosity: 0, isEvalSupported: false }).promise, pages = [];
  for (let i = 1; i <= doc.numPages; i++) pages.push((await (await doc.getPage(i)).getTextContent()).items.map(x => x.str + (x.hasEOL ? '\n' : '')).join(''));
  return pages;
}
