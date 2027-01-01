// Copies the logos, hospital lines and emergency numbers out of an old summary in Word. Patient details are not copied.
import JSZip from 'jszip';
import { safeText } from '../state.js';
import { logoPng } from './images.js';
import { headingOf } from '../headings.js';

export class LetterheadError extends Error {}
const PATIENT_LINE = /\b(patient|name|ip\s*no|uhid|gender|age\s*[:/]|admit|diagnosis)\b/i;
const parse = s => new DOMParser().parseFromString(s, 'application/xml');
const all = (n, t) => [...n.getElementsByTagName(t)];

/** Picks hospital, address and phone from the lines above the title. Exported for the tests. */
export function readLines(lines) {
  const title = lines.findIndex(t => /DISCHARGE\s+SUMMARY/i.test(t)), patient = lines.findIndex(t => PATIENT_LINE.test(t));
  const stops = [title, patient, title < 0 ? 4 : -1].filter(i => i >= 0);
  const top = [...new Set(lines.slice(0, Math.min(...stops, lines.length)).filter(Boolean))], out = {};
  if (!top.length) return out;
  out.hospital = top[0];
  const ph = top.findIndex((t, i) => i && /phone|\bph\b|tel|mob|extn/i.test(t));
  out.phone = ph > 0 ? top[ph] : '';
  out.address = top.filter((_, i) => i && i !== ph).join(', ');
  return out;
}
export function readContact(lines) {
  const out = {}, contact = lines.map(t => t.match(/EMERGENC.*?CONTACT\s*[,:-]?\s*(.+)$/i)).find(Boolean);
  if (contact) out.contact = contact[1].trim();
  const footer = [...lines].reverse().find(t => /^\(?\s*(FOR|IN CASE OF)\s+(ANY\s+)?EMERGENCY/i.test(t));
  if (footer) out.footer = footer;
  return out;
}

/** The headings of an old summary in their order: [{ id, title }]. Only the heading words are copied, never the text after them. */
export function readHeadings(lines) {
  const out = [];
  for (const line of lines) {
    const h = headingOf(line);
    if (!h || (h.rest && !h.all.includes(':'))) continue;
    const id = h.id === 'home' ? (/^advice/i.test(h.title) ? 'advice' : 'medication') : h.id;
    if (['stop', 'allergy'].includes(id) || out.some(x => x.id === id)) continue;
    out.push({ id, title: h.title + (h.all.includes(':') && id !== 'diagnosis' ? ':' : '') });
  }
  return out.length < 3 ? [] : out; // fewer than three is not a summary
}
/** Puts the sections in the order and with the headings of the template. Sections it does not have stay behind their old neighbour. */
export function useHeadings(sections, found) {
  const known = found.filter(f => sections.some(s => s.id === f.id));
  if (!known.length) return sections;
  const out = known.map(f => ({ ...sections.find(s => s.id === f.id), title: f.title, on: true }));
  sections.forEach((s, i) => { if (!out.some(x => x.id === s.id)) out.splice(i ? out.findIndex(x => x.id === sections[i - 1].id) + 1 : 0, 0, s); });
  return out;
}

async function readPart(zip, name) {
  const xml = await zip.file(name)?.async('string');
  if (!xml) return null;
  const doc = parse(xml), rels = {}, relFile = zip.file(name.replace(/([^/]+)$/, '_rels/$1.rels'));
  all(doc, 'mc:Fallback').forEach(n => n.remove()); // an older copy of the same text box
  if (relFile) for (const r of all(parse(await relFile.async('string')), 'Relationship')) rels[r.getAttribute('Id')] = r.getAttribute('Target');
  const paragraphs = all(doc, 'w:p').filter(p => !all(p, 'w:p').length);
  const lines = paragraphs.map(p => safeText(all(p, 'w:t').map(t => t.textContent).join('')).trim());
  const title = paragraphs.find(p => /DISCHARGE\s+SUMMARY/i.test(p.textContent));
  const before = n => !title || !!(title.compareDocumentPosition(n) & Node.DOCUMENT_POSITION_PRECEDING);
  const pictures = [...all(doc, 'a:blip').map(n => [n, 'r:embed']), ...all(doc, 'v:imagedata').map(n => [n, 'r:id'])]
    .filter(([n]) => before(n)).map(([n, a]) => rels[n.getAttribute(a)]).filter(Boolean).map(t => (t.startsWith('/') ? t.slice(1) : `word/${t.replace(/^\.\//, '')}`));
  return { lines, pictures };
}

/** Gives { found: {...settings}, headings, notes: [what could not be copied] } */
export async function readLetterhead(file) {
  let zip;
  try { zip = await JSZip.loadAsync(file); } catch { throw new LetterheadError('This is not a Word .docx file. In Word, open it, choose Save As, and pick "Word Document (.docx)".'); }
  const body = await readPart(zip, 'word/document.xml');
  if (!body) throw new LetterheadError('This is not a Word .docx file. In Word, open it, choose Save As, and pick "Word Document (.docx)".');
  const headers = [];
  for (const n of Object.keys(zip.files).filter(n => /^word\/header\d*\.xml$/.test(n)).sort()) headers.push(await readPart(zip, n));
  let top = readLines(body.lines);
  if (!top.hospital) top = headers.map(h => readLines(h.lines.filter(t => !/^DRAFT\b/.test(t)))).find(t => t.hospital) ?? {};
  const found = { ...top, ...readContact(body.lines) }, notes = [], logos = [];
  // The same picture can rightly stand on both sides, so repeats are kept.
  for (const path of [...body.pictures, ...headers.flatMap(h => h.pictures)].slice(0, 4)) {
    const f = zip.file(path);
    if (!f || logos.length === 2) continue;
    try { logos.push(await logoPng(await f.async('blob'))); } catch { notes.push('One logo could not be copied. Add it by hand in Customise.'); }
  }
  if (!found.hospital && !logos.length) throw new LetterheadError('No hospital name was found at the top of that file. Type it in Customise instead.');
  if (logos.length) { found.logoL = logos[0]; found.logoR = logos[1] ?? ''; }
  if (!found.contact) notes.push('No emergency numbers were found. Add them in Customise.');
  return { found, headings: readHeadings(body.lines), notes: [...new Set(notes)] };
}
