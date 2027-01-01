// Makes a photo easier to read: even light, more contrast, straight lines.

const LONG_SIDE = 2400;
const canvasOf = (w, h) => { const c = document.createElement('canvas'); c.width = Math.max(1, Math.round(w)); c.height = Math.max(1, Math.round(h)); return c; };
const pen = c => c.getContext('2d', { willReadFrequently: true });

export async function toCanvas(blob) {
  const bm = await createImageBitmap(blob), k = Math.min(3, LONG_SIDE / Math.max(bm.width, bm.height)), c = canvasOf(bm.width * k, bm.height * k), g = pen(c);
  g.imageSmoothingQuality = 'high';
  g.drawImage(bm, 0, 0, c.width, c.height); bm.close();
  return c;
}
export function rotated(c, degrees) {
  const a = (degrees * Math.PI) / 180, w = Math.abs(c.width * Math.cos(a)) + Math.abs(c.height * Math.sin(a)), h = Math.abs(c.width * Math.sin(a)) + Math.abs(c.height * Math.cos(a)), out = canvasOf(w, h), g = pen(out);
  g.fillStyle = '#fff'; g.fillRect(0, 0, out.width, out.height);
  g.translate(out.width / 2, out.height / 2); g.rotate(a); g.drawImage(c, -c.width / 2, -c.height / 2);
  return out;
}
export function shrunk(c, longSide) {
  const k = Math.min(1, longSide / Math.max(c.width, c.height)), out = canvasOf(c.width * k, c.height * k), g = pen(out);
  g.imageSmoothingQuality = 'high'; g.drawImage(c, 0, 0, out.width, out.height);
  return out;
}

/** Grey picture with the paper made white, so shadows and yellow light do not hide the words. */
export function evenLight(c) {
  const g = pen(c), img = g.getImageData(0, 0, c.width, c.height), d = img.data, W = c.width, H = c.height;
  const grey = new Uint8ClampedArray(W * H);
  for (let i = 0, j = 0; i < d.length; i += 4, j++) grey[j] = d[i] * 0.3 + d[i + 1] * 0.59 + d[i + 2] * 0.11;
  // How bright the paper is, in squares: the brightness that 9 of 10 points do not pass.
  const size = Math.max(16, Math.round(Math.max(W, H) / 48)), gw = Math.ceil(W / size), gh = Math.ceil(H / size), paper = new Float32Array(gw * gh), count = new Uint32Array(256);
  for (let y = 0; y < gh; y++) for (let x = 0; x < gw; x++) {
    count.fill(0); let n = 0;
    for (let v = y * size; v < Math.min(H, (y + 1) * size); v += 2) for (let u = x * size; u < Math.min(W, (x + 1) * size); u += 2) { count[grey[v * W + u]]++; n++; }
    let b = 255, seen = 0; while (b > 0 && (seen += count[b]) < n * 0.1) b--;
    paper[y * gw + x] = b;
  }
  const at = (x, y) => paper[Math.min(gh - 1, Math.max(0, y)) * gw + Math.min(gw - 1, Math.max(0, x))];
  for (let y = 0, j = 0; y < H; y++) {
    const fy = y / size - 0.5, y0 = Math.floor(fy), b = fy - y0;
    for (let x = 0; x < W; x++, j++) {
      const fx = x / size - 0.5, x0 = Math.floor(fx), a = fx - x0;
      const white = (at(x0, y0) * (1 - a) + at(x0 + 1, y0) * a) * (1 - b) + (at(x0, y0 + 1) * (1 - a) + at(x0 + 1, y0 + 1) * a) * b;
      const v = Math.max(0, Math.min(255, ((grey[j] / Math.max(40, white)) * 255 - 60) * 1.45));
      d[j * 4] = d[j * 4 + 1] = d[j * 4 + 2] = v; d[j * 4 + 3] = 255;
    }
  }
  g.putImageData(img, 0, 0);
  return c;
}

/** How far the lines lean, in degrees, and whether the text runs along the page (upright) or up and down it (sideways). */
export function lean(c) {
  const s = shrunk(c, 900), { data, width: W, height: H } = pen(s).getImageData(0, 0, s.width, s.height), xs = [], ys = [];
  for (let y = 2; y < H - 2; y++) for (let x = 2; x < W - 2; x++) if (data[(y * W + x) * 4] < 110) { xs.push(x - W / 2); ys.push(y - H / 2); }
  if (xs.length < 200) return { angle: 0, sideways: false };
  const step = Math.max(1, Math.floor(xs.length / 40000)), R = Math.ceil(Math.hypot(W, H) / 2) + 2, bins = new Float64Array(R * 2);
  // Straight text gives full rows and empty gaps. The sharpest change from row to row marks the right angle.
  const sharp = (deg, us, vs) => {
    const a = (deg * Math.PI) / 180, sin = Math.sin(a), cos = Math.cos(a);
    bins.fill(0);
    for (let i = 0; i < us.length; i += step) bins[Math.round(vs[i] * cos - us[i] * sin) + R]++;
    let t = 0; for (let i = 1; i < bins.length; i++) t += (bins[i] - bins[i - 1]) ** 2;
    return t;
  };
  const best = (us, vs) => {
    let top = [0, -1];
    for (let d = -10; d <= 10; d += 0.5) { const v = sharp(d, us, vs); if (v > top[1]) top = [d, v]; }
    for (let d = top[0] - 0.4, end = top[0] + 0.4; d <= end; d += 0.1) { const v = sharp(d, us, vs); if (v > top[1]) top = [d, v]; }
    return top;
  };
  const along = best(xs, ys), down = best(ys, xs);
  return down[1] > along[1] * 1.25 ? { angle: -down[0], sideways: true } : { angle: along[0], sideways: false };
}

/** Cuts single lines out of a page, makes them larger and wipes table borders, which are easily read as "1" or "|". */
export function lineCutter(page) {
  return (row, size) => {
    const heights = row.words.map(w => w.box[3] - w.box[1]).sort((a, b) => a - b), tall = heights[heights.length >> 1], pad = tall * 0.35;
    const x = Math.max(0, row.box[0] - tall), y = Math.max(0, row.box[1] - pad), w = Math.min(page.width, row.box[2] + tall) - x, h = Math.min(page.height, row.box[3] + pad) - y;
    const k = Math.min(3, size / tall), edge = 12, c = canvasOf(w * k + edge * 2, h * k + edge * 2), g = pen(c);
    g.fillStyle = '#fff'; g.fillRect(0, 0, c.width, c.height); g.imageSmoothingQuality = 'high';
    g.drawImage(page, x, y, w, h, edge, edge, w * k, h * k);
    const img = g.getImageData(0, 0, c.width, c.height), d = img.data, W = c.width, H = c.height, dark = (u, v) => d[(v * W + u) * 4] < 170, wipe = (u, v) => { const i = (v * W + u) * 4; d[i] = d[i + 1] = d[i + 2] = 255; };
    const cols = [], lines = [];
    for (let u = 0; u < W; u++) { let n = 0; for (let v = edge; v < H - edge; v++) n += dark(u, v); if (n > (H - edge * 2) * 0.93) cols.push(u); }
    for (let v = 0; v < H; v++) { let n = 0; for (let u = 0; u < W; u++) n += dark(u, v); if (n > W * 0.6) lines.push(v); }
    for (const u of cols) for (let a = Math.max(0, u - 2); a <= Math.min(W - 1, u + 2); a++) for (let v = 0; v < H; v++) wipe(a, v);
    for (const v of lines) for (let a = Math.max(0, v - 2); a <= Math.min(H - 1, v + 2); a++) for (let u = 0; u < W; u++) wipe(u, a);
    g.putImageData(img, 0, 0);
    return { picture: c, back: b => [(b[0] - edge) / k + x, (b[1] - edge) / k + y, (b[2] - edge) / k + x, (b[3] - edge) / k + y] };
  };
}
