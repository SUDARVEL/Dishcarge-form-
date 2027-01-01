// Finds characters that the PDF font cannot print. Without this, "HB ↓" would silently lose its arrow.

/** Reads the character table (cmap format 4 or 12) of a TrueType font. Returns a test for one code point. */
export function fontCovers(bytes) {
  const v = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength), u16 = o => v.getUint16(o), u32 = o => v.getUint32(o);
  let cmap = 0;
  for (let i = 0; i < u16(4); i++) if (u32(12 + i * 16) === 0x636d6170) cmap = u32(12 + i * 16 + 8);
  const ranges = [];
  for (let i = 0; i < u16(cmap + 2); i++) {
    const t = cmap + u32(cmap + 4 + i * 8 + 4), format = u16(t);
    if (format === 12) for (let g = 0; g < u32(t + 12); g++) ranges.push([u32(t + 16 + g * 12), u32(t + 20 + g * 12)]);
    if (format === 4) {
      const n = u16(t + 6), ends = t + 14, starts = ends + n + 2, deltas = starts + n, offsets = deltas + n;
      for (let s = 0; s < n; s += 2) {
        const a = u16(starts + s), b = u16(ends + s), ro = u16(offsets + s);
        for (let c = a; c <= b && c < 0xffff; c++) {
          const g = ro ? u16(offsets + s + ro + (c - a) * 2) : (c + u16(deltas + s)) & 0xffff;
          if (g) ranges.push([c, c]);
        }
      }
    }
  }
  const all = new Set();
  for (const [a, b] of ranges) for (let c = a; c <= b; c++) all.add(c);
  return c => all.has(c);
}
export const missingCharacters = (text, covers) => [...new Set([...text].filter(c => !/\s/.test(c) && !covers(c.codePointAt(0))))];
