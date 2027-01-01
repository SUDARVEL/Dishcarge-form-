// Small helpers for the letterhead logos.
export const imageSize = src => new Promise(ok => {
  const i = new Image();
  i.onload = () => ok([i.naturalWidth || 1, i.naturalHeight || 1]);
  i.onerror = () => ok(null);
  i.src = src;
});
export const fitInside = ([w, h], maxW, maxH) => { const k = Math.min(maxW / w, maxH / h); return { width: Math.round(w * k), height: Math.round(h * k) }; };
export const dataUrlBytes = src => Uint8Array.from(atob(src.split(',')[1]), c => c.charCodeAt(0));

/** Any picture the browser can open, as a small PNG data URL. */
export async function logoPng(blob) {
  const bm = await createImageBitmap(blob), k = Math.min(1, 260 / Math.max(bm.width, bm.height)), c = document.createElement('canvas');
  c.width = Math.max(1, Math.round(bm.width * k)); c.height = Math.max(1, Math.round(bm.height * k));
  c.getContext('2d').drawImage(bm, 0, 0, c.width, c.height);
  bm.close();
  return c.toDataURL('image/png');
}
