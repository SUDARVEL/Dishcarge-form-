// Makes the PDF file from layout(), with pdfmake's own font, so the text can be selected.
import pdfMake from 'pdfmake/build/pdfmake.js';
import fontFile from 'pdfmake/build/vfs_fonts.js?raw';
import { layout, tokens, splitLines, oneLine, lineText, cellsOf, countYellow, fitsOnePage, tableSize, textWidth, DRAFT } from '../layout.js';
import { dataUrlBytes } from './images.js';
import { fontCovers, missingCharacters } from './font-check.js';

const PAGE = 523;
const run = (text, o = {}) => ({ text: tokens(text).map(t => ({ text: t.text, ...(t.yellow ? { background: '#ffff00' } : {}) })), ...o });
const rule = () => ({ canvas: [{ type: 'line', x1: 0, y1: 0, x2: PAGE, y2: 0, lineWidth: 0.75 }], margin: [0, 3, 0, 3] });
const noLines = { hLineWidth: () => 0, vLineWidth: () => 0, paddingTop: () => 0.5, paddingBottom: () => 0.5 };
const thinLines = { hLineWidth: () => 0.5, vLineWidth: () => 0.5, paddingTop: () => 0.4, paddingBottom: () => 0.4 };

/** pdfmake lets a very long word run off its column. Break such words, after / or - where possible. */
export function breakLongWords(text, width, size) {
  const max = width / size;
  return text.replace(/\S+/g, word => {
    const out = [];
    while (textWidth(word) > max) {
      const chars = [...word];
      let n = 1, w = textWidth(chars[0]);
      while (n < chars.length && (w += textWidth(chars[n])) <= max) n++;
      const part = chars.slice(0, n).join(''), cut = Math.max(part.lastIndexOf('/'), part.lastIndexOf('-')) + 1 || part.length;
      out.push(word.slice(0, cut)); word = word.slice(cut);
      if (!word) break;
    }
    return [...out, word].filter(Boolean).join('\n');
  });
}

function draw(b) {
  const fill = (t, w = PAGE, size = 9, o) => run(breakLongWords(t, w, size), o);
  switch (b.type) {
    case 'letterhead': {
      const logo = src => (src ? { image: src, fit: [50, 52], alignment: 'center' } : { text: '' });
      const middle = b.lines.map((t, i) => run(t, { fontSize: [12, 10.5, 10.5][i], bold: true, alignment: 'center' })).filter(x => x.text.length);
      return [{ columns: [{ width: 70, ...logo(b.logoL) }, { width: '*', stack: middle }, { width: 70, ...logo(b.logoR) }] }, rule()];
    }
    case 'title': return [{ text: b.text, bold: true, fontSize: 11.5, alignment: 'center' }, rule()];
    case 'patient': return [{
      layout: noLines,
      table: { widths: [72, 185, 90, '*'], body: b.rows.map(r => r.flatMap((f, j) => [{ text: f.label, bold: true }, fill(oneLine(f.cell.text), [185, 140][j])])) },
    }, rule()];
    case 'heading': return [fill(b.cell ? `${b.text} ${oneLine(b.cell.text)}` : b.text, PAGE, 9, { bold: true, margin: [0, 4, 0, 1], headlineLevel: 1, ...(b.underline ? { decoration: 'underline' } : {}) })];
    case 'text': return splitLines(b.cell.text).map(t => fill(t, PAGE, 9, { margin: [0, 0.4, 0, 0.4] }));
    case 'line': return [fill(lineText(b), PAGE, 9, { margin: [0, b.first ? 4 : 0.6, 0, 0.6], ...(b.strong ? { bold: true, italics: true } : {}) })];
    case 'table': {
      const total = PAGE - b.widths.length * 8.5, widths = b.widths.map(x => (x * total) / 100), fontSize = tableSize(b);
      const body = [b.head, ...b.rows].map((r, i) => r.map((c, j) => fill(oneLine(c.text), widths[j], fontSize, { bold: i === 0 })));
      return [{ fontSize, table: { headerRows: 1, dontBreakRows: true, widths, body }, layout: thinLines, margin: [0, b.gap ? 4 : 0, 0, 4] }];
    }
    default: return [];
  }
}

export function pdfDefinition(S, C) {
  const blocks = layout(S, C), content = [], find = t => blocks.find(b => b.type === t);
  for (let i = 0; i < blocks.length; i++) {
    const b = blocks[i];
    if (b.type === 'heading' && blocks[i + 1]?.type === 'table') continue; // drawn together with its table
    if (b.type === 'table') {
      const title = blocks[i - 1]?.type === 'heading' ? draw(blocks[i - 1]) : [];
      if (b.whole && fitsOnePage(b)) content.push({ stack: [...title, ...draw(b)], unbreakable: true }); else content.push(...title, ...draw(b));
    } else content.push(...draw(b));
  }
  const sign = find('signatures'), footer = find('footer');
  content.push({
    unbreakable: true,
    stack: [
      { text: find('remarks').text, bold: true, margin: [0, 8, 0, 30] },
      { columns: [{ text: sign.left, bold: true }, { text: sign.right, bold: true, alignment: 'right' }] },
      ...(footer ? [{ ...run(footer.text), bold: true, alignment: 'center', margin: [0, 4, 0, 0] }] : []),
    ],
  });
  return {
    pageSize: 'A4', pageMargins: [36, 36, 36, 36], info: { title: 'Discharge summary' }, content,
    defaultStyle: { font: 'Roboto', fontSize: 9, lineHeight: 1 },
    // A heading never stays alone at the foot of a page.
    pageBreakBefore: (node, after) => node.headlineLevel === 1 && after.length === 0,
    ...(countYellow(S, C) > 0 ? { header: { text: DRAFT, alignment: 'center', bold: true, fontSize: 8, margin: [0, 14, 0, 0] } } : {}),
  };
}

let fonts, covers;
function loadFonts() {
  fonts ??= JSON.parse(fontFile.slice(fontFile.indexOf('{', fontFile.indexOf('vfs =')), fontFile.lastIndexOf('}') + 1));
  covers ??= fontCovers(dataUrlBytes(`,${fonts['Roboto-Regular.ttf']}`));
  return fonts;
}

export class CannotPrint extends Error {}

export function makePdf(S, C) {
  const vfs = loadFonts();
  const bad = missingCharacters(layout(S, C).flatMap(cellsOf).map(c => c.text).join(' '), covers);
  if (bad.length) throw new CannotPrint(`The PDF cannot print: ${bad.slice(0, 12).join('  ')}  Type a word instead (for example LOW or HIGH), or download the Word file.`);
  return new Promise((ok, no) => {
    // pdfmake can fail after it has returned. Without this, the button would wait for ever.
    const failed = e => { e.preventDefault(); done(no, e.reason); };
    const done = (f, v) => { removeEventListener('unhandledrejection', failed); f(v); };
    addEventListener('unhandledrejection', failed);
    try { pdfMake.createPdf(pdfDefinition(S, C), null, null, vfs).getBlob(blob => done(ok, blob)); } catch (e) { done(no, e); }
  });
}
