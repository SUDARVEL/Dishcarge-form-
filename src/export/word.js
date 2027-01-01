// Makes the Word file from layout().
import * as D from 'docx';
import JSZip from 'jszip';
import { layout, tokens, splitLines, oneLine, lineText, countYellow, fitsOnePage, tableSize, DRAFT } from '../layout.js';
import { imageSize, fitInside, dataUrlBytes } from './images.js';

const WIDTH = 10466; // A4 less 0.5 inch margins, in twentieths of a point
const SERIF = 'Times New Roman';
const NONE = { style: D.BorderStyle.NONE, size: 0, color: 'FFFFFF' }, THIN = { style: D.BorderStyle.SINGLE, size: 4, color: '000000' };
const allSides = b => ({ top: b, left: b, bottom: b, right: b, insideHorizontal: b, insideVertical: b });

const runs = (text, o = {}) => tokens(text).map(t => new D.TextRun({ text: t.text, ...o, ...(t.yellow ? { highlight: 'yellow' } : {}) }));
const para = (text, o = {}, r = {}) => new D.Paragraph({ spacing: { after: 30 }, ...o, children: runs(text, r) });
const rule = () => new D.Paragraph({ border: { bottom: { style: D.BorderStyle.SINGLE, size: 6, color: '000000', space: 1 } }, children: [] });
const cell = (children, width, open) => new D.TableCell({
  width: { size: width, type: D.WidthType.DXA }, margins: { left: 60, right: 60 }, children,
  ...(open ? { borders: { top: NONE, left: NONE, bottom: NONE, right: NONE } } : {}),
});
const table = (rows, widths, border, repeatHead) => new D.Table({
  width: { size: WIDTH, type: D.WidthType.DXA }, columnWidths: widths, borders: allSides(border), layout: D.TableLayoutType.FIXED,
  rows: rows.map((children, i) => new D.TableRow({ cantSplit: true, tableHeader: !!repeatHead && i === 0, children })),
});

async function logo(src) {
  const size = src && await imageSize(src);
  const children = size ? [new D.ImageRun({ type: src.startsWith('data:image/jpeg') ? 'jpg' : 'png', data: dataUrlBytes(src), transformation: fitInside(size, 68, 70) })] : [];
  return new D.Paragraph({ alignment: 'center', children });
}

async function draw(b, next) {
  switch (b.type) {
    case 'letterhead': {
      const middle = b.lines.map((t, i) => [t, [23, 20, 20][i]]).filter(x => x[0]).map(([t, size]) => para(t, { alignment: 'center', spacing: { after: 0 } }, { bold: true, font: SERIF, size }));
      const w = [1500, 7466, 1500];
      return [table([[cell([await logo(b.logoL)], w[0], true), cell(middle.length ? middle : [new D.Paragraph('')], w[1], true), cell([await logo(b.logoR)], w[2], true)]], w, NONE), rule()];
    }
    case 'title': return [para(b.text, { alignment: 'center', spacing: { after: 0, before: 40 } }, { bold: true, font: SERIF, size: 22 }), rule()];
    case 'patient': {
      const w = [1500, 3900, 2000, 3066];
      const rows = b.rows.map(r => r.flatMap((f, j) => [
        cell([para(f.label, { spacing: { after: 0 } }, { bold: true })], w[j * 2], true),
        cell([para(oneLine(f.cell.text), { spacing: { after: 0 } })], w[j * 2 + 1], true),
      ]));
      return [table(rows, w, NONE), rule()];
    }
    case 'heading': return [para(b.cell ? `${b.text} ${oneLine(b.cell.text)}` : b.text, { keepNext: !!next, spacing: { before: 80, after: 30 } }, { bold: true, ...(b.underline ? { underline: {} } : {}) })];
    case 'text': return splitLines(b.cell.text).map(t => para(t));
    case 'line': return [para(lineText(b), { spacing: { after: 30, before: b.first ? 80 : 0 } }, b.strong ? { bold: true, italics: true } : {})];
    case 'table': {
      const widths = b.widths.map(x => Math.round((x * WIDTH) / 100)), all = [b.head, ...b.rows], keep = b.whole && fitsOnePage(b), size = tableSize(b) * 2;
      widths[0] += WIDTH - widths.reduce((a, x) => a + x, 0);
      const rows = all.map((r, i) => r.map((c, j) => cell([para(oneLine(c.text), { spacing: { after: 0 }, keepNext: keep && i < all.length - 1 }, { bold: i === 0, size })], widths[j])));
      return [...(b.gap ? [new D.Paragraph({ spacing: { after: 0, line: 120 }, children: [] })] : []), table(rows, widths, THIN, true), new D.Paragraph({ spacing: { after: 0, line: 80 }, children: [] })];
    }
    case 'remarks': return [para(b.text, { spacing: { before: 200, after: 700 }, keepNext: true }, { bold: true })];
    case 'signatures': return [table([[cell([para(b.left, {}, { bold: true })], 5233, true), cell([para(b.right, { alignment: 'right' }, { bold: true })], 5233, true)]], [5233, 5233], NONE)];
    case 'footer': return [para(b.text, { alignment: 'center' }, { bold: true })];
    default: return [];
  }
}

// docx 9.0.3 writes two small things that strict Word checkers reject. Clean them.
async function tidy(blob) {
  const from = await JSZip.loadAsync(blob), to = new JSZip(), names = Object.values(from.files).filter(f => !f.dir).map(f => f.name), types = '[Content_Types].xml';
  for (const n of names.sort((a, b) => (b === types) - (a === types))) {
    if (!/\.(xml|rels)$/.test(n)) { to.file(n, await from.file(n).async('uint8array'), { createFolders: false }); continue; }
    let x = (await from.file(n).async('string')).replace(/<w:highlightCs [^>]*\/>/g, '');
    if (n === 'word/_rels/document.xml.rels' && names.includes('word/fontTable.xml') && !x.includes('fontTable.xml')) x = x.replace('</Relationships>', '<Relationship Id="rIdFonts" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/fontTable" Target="fontTable.xml"/></Relationships>');
    to.file(n, x, { createFolders: false });
  }
  return to.generateAsync({ type: 'blob', compression: 'DEFLATE', mimeType: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document' });
}

export async function makeWord(S, C) {
  const blocks = layout(S, C), children = [];
  for (const [i, b] of blocks.entries()) children.push(...await draw(b, blocks[i + 1]));
  const draft = countYellow(S, C) > 0 && { headers: { default: new D.Header({ children: [para(DRAFT, { alignment: 'center', spacing: { after: 0 } }, { bold: true, size: 16 })] }) } };
  const doc = new D.Document({
    title: 'Discharge summary', creator: '', lastModifiedBy: '',
    styles: { default: { document: { run: { font: 'Arial', size: 18 } } } },
    sections: [{ properties: { page: { size: { width: 11906, height: 16838 }, margin: { top: 720, right: 720, bottom: 720, left: 720, header: 300, footer: 300 } } }, ...(draft || {}), children }],
  });
  return tidy(await D.Packer.toBlob(doc));
}
