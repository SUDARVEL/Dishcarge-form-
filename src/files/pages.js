// The photos of the case sheet. They are held only while this page is open.

export const PAGE_LIMIT = 60;
const LONG_SIDE = 2400;

const toBlob = c => new Promise((ok, no) => c.toBlob(b => (b ? ok(b) : no(new Error('picture'))), 'image/jpeg', 0.9));

async function turned(blob, turn) {
  const bm = await createImageBitmap(blob, { imageOrientation: 'from-image' });
  const k = Math.min(1, LONG_SIDE / Math.max(bm.width, bm.height)), w = bm.width * k, h = bm.height * k, side = turn % 180;
  const c = document.createElement('canvas');
  c.width = Math.max(1, Math.round(side ? h : w)); c.height = Math.max(1, Math.round(side ? w : h));
  const g = c.getContext('2d');
  g.fillStyle = '#fff'; g.fillRect(0, 0, c.width, c.height);
  g.translate(c.width / 2, c.height / 2); g.rotate((turn * Math.PI) / 180); g.drawImage(bm, -w / 2, -h / 2, w, h);
  bm.close();
  return toBlob(c);
}

export function createPages() {
  let list = [], nextId = 1, batch = 0;
  const listeners = new Set(), tell = () => listeners.forEach(f => f());
  return {
    get list() { return list; },
    get full() { return list.length >= PAGE_LIMIT; },
    /** Changes when all pages are cleared, so late files of the last patient are not added to the next one. */
    get batch() { return batch; },
    on(f) { listeners.add(f); },
    /** picture is a photo file or a drawn canvas. */
    async add(name, picture, forBatch) {
      const ready = await turned(picture, 0);
      if (forBatch !== batch) return false;
      list = [...list, { id: nextId++, name, original: ready, ready, turn: 0, kind: '', read: null, url: URL.createObjectURL(ready) }];
      tell();
      return true;
    },
    async turn(id) {
      const p = list.find(x => x.id === id);
      if (!p) return;
      const want = p.turn = (p.turn + 90) % 360, next = await turned(p.original, want), url = URL.createObjectURL(next);
      if (p.turn !== want || !list.includes(p)) { URL.revokeObjectURL(url); return; }
      URL.revokeObjectURL(p.url); p.url = url; p.ready = next;
      p.read = null; // turned pages are read again
      tell();
    },
    /** kind: '' lets the app decide, or 'printed', 'mixed', 'handwritten'. */
    mark(id, kind) { const p = list.find(x => x.id === id); if (!p) return; p.kind = kind; p.read = null; tell(); },
    changed: tell,
    remove(id) { const p = list.find(x => x.id === id); if (!p) return; URL.revokeObjectURL(p.url); list = list.filter(x => x !== p); tell(); },
    clear() { list.forEach(p => URL.revokeObjectURL(p.url)); list = []; batch++; tell(); },
  };
}
