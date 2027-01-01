// Opens photos, PDF and zip files and adds their pages. Every problem gets a message that says what to do next.
import JSZip from 'jszip';
import * as pdfjs from 'pdfjs-dist/build/pdf.js';
import * as pdfjsWorker from 'pdfjs-dist/build/pdf.worker.js';
import { PAGE_LIMIT } from './pages.js';

// Normal web workers are blocked when the page is opened as a file. With this set, pdf.js works without one.
globalThis.pdfjsWorker = pdfjsWorker.WorkerMessageHandler ? pdfjsWorker : pdfjsWorker.default;
const { getDocument } = pdfjs.getDocument ? pdfjs : pdfjs.default;

class Problem extends Error {}
const SAY = {
  heic: 'This is an iPhone HEIC photo, which this app cannot open. Save it as JPG first. On the iPhone: Settings, Camera, Formats, Most Compatible.',
  pdfPassword: 'This PDF has a password. Open it with the password, print it to a new PDF, then add the new one.',
  zipPassword: 'This zip has a password. Unzip it on your computer, then add the photos.',
  emptyZip: 'There are no photos or PDF files in this zip.',
  word: 'This is a Word file, not a case sheet page. To copy your hospital name and logos from it, use "Copy from my Word file".',
  broken: 'This file could not be opened. It may be damaged. Try taking the photo again.',
  other: 'This kind of file cannot be used. Add a photo (JPG or PNG), a PDF or a zip.',
  full: `Only ${PAGE_LIMIT} pages fit. Some pages were left out.`,
};

const ascii = (b, from, to) => String.fromCharCode(...b.slice(from, to));
/** Looks at the first bytes, because file names are often wrong. Exported for the tests. */
export function kindOf(head, name = '') {
  const n = name.toLowerCase();
  if (ascii(head, 4, 8) === 'ftyp' && /hei[cmsx]|hev[cx]|mif1|msf1/.test(ascii(head, 8, 12))) return 'heic';
  if (ascii(head, 0, 1024).includes('%PDF-')) return 'pdf';
  if (ascii(head, 0, 2) === 'PK') return /\.docx?$/.test(n) ? 'word' : 'zip';
  if (head[0] === 0xff && head[1] === 0xd8) return 'photo';
  if (ascii(head, 1, 4) === 'PNG' || ascii(head, 0, 3) === 'GIF' || ascii(head, 0, 2) === 'BM' || (ascii(head, 0, 4) === 'RIFF' && ascii(head, 8, 12) === 'WEBP') || ascii(head, 4, 12) === 'ftypavif') return 'photo';
  if (/\.(heic|heif)$/.test(n)) return 'heic';
  if (/\.(jpe?g|png|webp|pdf|zip)$/.test(n)) return 'broken';
  return 'other';
}

async function openPdf(file, name, pages, batch, progress) {
  const task = getDocument({ data: new Uint8Array(await file.arrayBuffer()), isEvalSupported: false, verbosity: 0 });
  let doc;
  try { doc = await task.promise; } catch (e) { throw new Problem(e?.name === 'PasswordException' ? SAY.pdfPassword : SAY.broken); }
  try {
    for (let i = 1; i <= doc.numPages; i++) {
      if (pages.batch !== batch) return;
      if (pages.full) throw new Problem(SAY.full);
      progress(`${name}: page ${i} of ${doc.numPages}`);
      const page = await doc.getPage(i), one = page.getViewport({ scale: 1 });
      const viewport = page.getViewport({ scale: Math.min(4, 2200 / Math.max(one.width, one.height)) }), c = document.createElement('canvas');
      c.width = Math.ceil(viewport.width); c.height = Math.ceil(viewport.height);
      await page.render({ canvasContext: c.getContext('2d'), viewport, background: '#fff' }).promise;
      await pages.add(`${name}, page ${i}`, await new Promise(ok => c.toBlob(ok, 'image/png')), batch);
      page.cleanup();
    }
  } finally { doc.destroy(); }
}

async function openZip(file, pages, batch, progress, report) {
  let zip;
  try { zip = await JSZip.loadAsync(file); } catch (e) { throw new Problem(/encrypted/i.test(e?.message) ? SAY.zipPassword : SAY.broken); }
  const inside = Object.values(zip.files).filter(f => !f.dir && /\.(jpe?g|png|webp|gif|bmp|heic|heif|pdf)$/i.test(f.name) && !/(^|\/)(__MACOSX|\.)/.test(f.name))
    .sort((a, b) => a.name.localeCompare(b.name, undefined, { numeric: true }));
  if (!inside.length) throw new Problem(SAY.emptyZip);
  for (const f of inside) {
    if (pages.batch !== batch) return;
    await openOne(await f.async('blob').catch(() => new Blob()), f.name.split('/').pop(), pages, batch, progress, report);
  }
}

async function openOne(file, name, pages, batch, progress, report) {
  try {
    if (pages.full) throw new Problem(SAY.full);
    progress(name);
    const kind = kindOf(new Uint8Array(await file.slice(0, 1024).arrayBuffer()), name);
    if (SAY[kind]) throw new Problem(SAY[kind]);
    if (kind === 'pdf') await openPdf(file, name, pages, batch, progress);
    else if (kind === 'zip') await openZip(file, pages, batch, progress, report);
    else await pages.add(name, file, batch);
  } catch (e) { report({ name, text: e instanceof Problem ? e.message : SAY.broken }); }
}

let queue = Promise.resolve();
/** Opens files one after another, also when more are added meanwhile. Gives back a list of { name, text } problems. */
export function openFiles(files, pages, progress = () => {}) {
  const problems = [], batch = pages.batch, list = [...files];
  const report = p => { if (p.text !== SAY.full || !problems.some(x => x.text === SAY.full)) problems.push(p); };
  queue = queue.then(async () => { for (const f of list) if (pages.batch === batch) await openOne(f, f.name, pages, batch, progress, report); });
  return queue.then(() => (pages.batch === batch ? problems : []));
}
