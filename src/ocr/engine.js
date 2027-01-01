// Runs the text reader (Tesseract) in a worker that is packed inside this page. Nothing is loaded from disk or network.
import { createWorker, OEM, PSM } from 'tesseract.js';
import { worker as packedWorker, english } from 'virtual:reader';

const unzip = b64 => new Response(new Blob([Uint8Array.from(atob(b64), c => c.charCodeAt(0))]).stream().pipeThrough(new DecompressionStream('gzip'))).blob();

async function start() {
  // The worker asks for its English data with fetch(). This gives it the packed copy, and nothing else can be fetched.
  const data = `self.fetch = async () => new Response(Uint8Array.from(atob("${english}"), c => c.charCodeAt(0)));\n`;
  const url = URL.createObjectURL(new Blob([data, await unzip(packedWorker)], { type: 'text/javascript' }));
  try {
    const w = await createWorker('eng', OEM.LSTM_ONLY, { workerPath: url, workerBlobURL: false, langPath: 'packed', cacheMethod: 'none', errorHandler: () => {} });
    await w.setParameters({ user_defined_dpi: '200' });
    return w;
  } finally { URL.revokeObjectURL(url); }
}

let engine = null, stopNow = null;
export class Stopped extends Error {}

// Case sheets are tables and forms. SPARSE_TEXT finds every piece of text, and lines.js puts the pieces into rows.
/** Words on a picture: [{ text, sure (0 to 100), box: [x0, y0, x1, y1] in pixels }] */
export async function readPicture(canvas, { oneLine = false } = {}) {
  const stopped = new Promise((_, no) => { stopNow = () => no(new Stopped()); });
  stopped.catch(() => {});
  engine ??= start();
  const mine = engine;
  try {
    const { data } = await Promise.race([mine.then(async w => { await w.setParameters({ tessedit_pageseg_mode: oneLine ? PSM.SINGLE_LINE : PSM.SPARSE_TEXT }); return w.recognize(canvas, {}, { blocks: true, text: false }); }), stopped]);
    const words = (data.blocks ?? []).flatMap(b => b.paragraphs).flatMap(p => p.lines).flatMap(l => l.words);
    return words.map(x => ({ text: x.text.trim(), sure: x.confidence, box: [x.bbox.x0, x.bbox.y0, x.bbox.x1, x.bbox.y1] })).filter(x => x.text);
  } catch (e) { if (engine === mine) engine = null; throw e; }
}
/** Stops at once, even in the middle of a page. The next page starts a new reader. */
export function stopReader() {
  const old = engine;
  engine = null; stopNow?.();
  old?.then(w => w.terminate()).catch(() => {});
}
