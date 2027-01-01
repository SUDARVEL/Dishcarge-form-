// Puts words found on a picture into rows, and splits rows into cells where there is a wide gap.
import { withoutBrackets } from '../layout.js';

export const UNCLEAR = 'unclear';
const SURE = 70;
const mid = b => (b[1] + b[3]) / 2, tall = b => b[3] - b[1];
export const around = words => words.reduce((a, w) => [Math.min(a[0], w.box[0]), Math.min(a[1], w.box[1]), Math.max(a[2], w.box[2]), Math.max(a[3], w.box[3])], [Infinity, Infinity, -Infinity, -Infinity]);
const clean = t => withoutBrackets(t).replace(/^[|¦_~—=]+|[|¦_~—=]+$/g, '').trim();

/** One cell or row: { words, text, box } */
export const join = words => ({ words, text: words.map(w => w.text).join(' '), box: around(words) });

export function toRows(found) {
  const words = found.map(w => ({ ...w, text: clean(w.text) })).filter(w => w.text && /[\p{L}\p{N}+\-:/]/u.test(w.text) && tall(w.box) > 4);
  if (!words.length) return [];
  const heights = words.map(w => tall(w.box)).sort((a, b) => a - b), usual = heights[heights.length >> 1], rows = [];
  for (const w of words.filter(x => tall(x.box) < usual * 4).sort((a, b) => mid(a.box) - mid(b.box))) {
    const row = rows.findLast(r => Math.abs(r.mid - mid(w.box)) < usual * 0.55);
    if (row) { row.words.push(w); row.mid += (mid(w.box) - row.mid) / row.words.length; } else rows.push({ mid: mid(w.box), words: [w] });
  }
  return rows.sort((a, b) => a.mid - b.mid).map(r => {
    const ws = r.words.sort((a, b) => a.box[0] - b.box[0]), cells = [[ws[0]]];
    for (let i = 1; i < ws.length; i++) ws[i].box[0] - ws[i - 1].box[2] > usual * 1.3 ? cells.push([ws[i]]) : cells.at(-1).push(ws[i]);
    return { ...join(ws), cells: cells.map(join) };
  });
}

/** Text that is safe to offer. A word the reader was not sure about becomes "unclear", never a best guess. */
export function sureText(words, least = SURE) {
  return words.map(w => (w.sure >= least || /^[:;,.\-/()&+]+$/.test(w.text) ? w.text : UNCLEAR)).join(' ').replace(/unclear( unclear)+/g, UNCLEAR).replace(/^[\s:;,.\-]+|[\s:;,\-]+$/g, '');
}

/** What kind of page this looks like: 'printed', 'mixed' or 'handwritten'. Also how good the reading is, for choosing which way is up. */
export function judge(words) {
  const real = words.filter(w => /[\p{L}\p{N}]{2,}/u.test(w.text)), good = real.filter(w => w.sure >= 80 && /^[(]?[\p{L}\p{N}][\p{L}\p{N}.,:;/%()'&+\-]*$/u.test(w.text)), share = real.length ? good.length / real.length : 0;
  return { score: good.reduce((n, w) => n + w.text.length, 0) * share, kind: good.length < 8 || share < 0.4 ? 'handwritten' : share < 0.7 ? 'mixed' : 'printed' };
}
