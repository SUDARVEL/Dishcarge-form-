// Start-up and moving between the three screens.
import { $, h, filePicker, toast, ask } from './dom.js';
import { createStore, newRecord } from './state.js';
import { countYellow, fileName } from './layout.js';
import { loadSettings } from './store/settings.js';
import { createPages } from './files/pages.js';
import { openFiles } from './files/open-files.js';
import { createThumbs } from './files/thumbs.js';
import { createViewer } from './files/viewer.js';
import { createReader } from './ocr/reader.js';
import { buildDraft, sourceOf } from './ocr/build-draft.js';
import { createPaper } from './editor/paper.js';
import { createConfirmBox } from './editor/confirm-box.js';
import { createCustomise } from './editor/customise.js';
import { makeWord } from './export/word.js';
import { makePdf, CannotPrint } from './export/pdf.js';
import { download } from './export/download.js';

const SCREENS = ['upload', 'fill', 'download'], ACCEPT = 'image/*,.heic,.heif,.pdf,.zip';
const store = createStore(), pages = createPages(), holder = { settings: loadSettings() };
let screen = 'upload', started = false, busy = 0, sources = [];

const confirmBox = createConfirmBox(store, () => paper.draw(), {
  seen: (path, text) => sourceOf(sources, store.record, path, text),
  follow: id => { if (pages.list.some(p => p.id === id)) viewer.show(id); }, // the photo beside the form moves along
  openPage: id => { if (!pages.list.some(p => p.id === id)) { toast('That page was removed.'); return; } showTab('photos'); viewer.show(id); $('stage').scrollIntoView({ block: 'nearest' }); },
});
const paper = createPaper({ store, settings: () => holder.settings, onYellow: m => confirmBox.open(m) });
createThumbs(pages);
const viewer = createViewer(pages), reader = createReader(pages);
const customise = createCustomise(holder, () => { confirmBox.close(); paper.draw(); status(); });

/* ---------- screens ---------- */
function show(name) {
  if (name !== 'upload') started = true;
  screen = name;
  if (name !== 'fill') confirmBox.close();
  for (const s of SCREENS) $(s).hidden = s !== name;
  for (const b of $('steps').querySelectorAll('button')) b.dataset.screen === name ? b.setAttribute('aria-current', 'step') : b.removeAttribute('aria-current');
  $('tools').hidden = !started;
  status();
  scrollTo(0, 0);
}
function showTab(name) {
  for (const t of ['photos', 'customise']) { $(`tab-${t}`).setAttribute('aria-selected', t === name); $(`tab-${t}`).tabIndex = t === name ? 0 : -1; $(`panel-${t}`).hidden = t !== name; }
}
function status() {
  const n = countYellow(store.record, holder.settings);
  $('left').textContent = n ? `${n} to confirm` : 'Nothing to confirm';
  $('left').className = n ? 'some' : '';
  $('next').disabled = !n;
  $('undo').disabled = !store.canUndo;
  $('file-name').textContent = `File name: ${fileName(store.record)}`;
  if (screen !== 'download') return;
  $('ready').replaceChildren(...(n
    ? [h('h2', {}, `${n} yellow ${n === 1 ? 'item is' : 'items are'} not checked yet`), h('p', {}, 'You can download now, but every page will say DRAFT.'), h('button', { onclick: nextYellow }, 'Check them now')]
    : [h('h2', {}, 'No yellow items are left'), h('p', {}, 'The file will not say DRAFT. Empty parts are printed as a blank line.')]));
  $('ready').classList.toggle('yellow', n > 0);
}
function nextYellow() { if (screen !== 'fill') show('fill'); if (!confirmBox.next()) toast('All yellow items are done.'); }

/* ---------- files ---------- */
async function addFiles(all) {
  // A Word file is the reference template, wherever it was dropped.
  const word = all.find(f => /\.docx$/i.test(f.name)), files = all.filter(f => !/\.docx$/i.test(f.name));
  if (word) await customise.copyFrom([word]);
  if (!files.length) return;
  const say = text => { $('busy').textContent = text; $('busy').hidden = !text; };
  $('problems').replaceChildren();
  busy++; say('Opening files…');
  const problems = await openFiles(files, pages, name => say(`Opening ${name}…`));
  if (!--busy) say('');
  if (problems.length) $('problems').append(h('ul', { class: 'problems' }, problems.map(x => h('li', {}, h('b', {}, x.name), ' ', x.text))));
}

/* ---------- reading the pages ---------- */
async function makeSummary() {
  if (reader.on) return;
  if (busy) { toast('Your files are still opening. Press the button again in a moment.'); return; }
  const batch = pages.batch;
  $('make').hidden = true; $('reading').hidden = false;
  const end = await reader.run((n, of) => { $('reading-text').textContent = `Reading page ${n} of ${of}. This can take a few seconds for each page.`; $('reading-bar').max = of; $('reading-bar').value = n - 1; });
  $('make').hidden = false; $('reading').hidden = true;
  if (pages.batch !== batch) return;
  const at = pages.list.map((p, i) => ({ number: i + 1, p })), unused = at.filter(x => x.p.read && !x.p.read.used);
  const fresh = unused.length ? unused : at.filter(x => x.p.read); // pressed again, for example after Undo
  const good = fresh.filter(x => x.p.read.found).map(x => ({ number: x.number, id: x.p.id, picture: x.p.read.picture, read: x.p.read.found }));
  let notes = [];
  if (good.length) store.change(r => { const d = buildDraft(r, good); sources.push(...d.sources); notes = d.notes; });
  fresh.forEach(x => { x.p.read.used = true; });
  const numbers = f => at.filter(f).map(x => x.number).join(', '), hand = numbers(x => x.p.read?.kind === 'handwritten'), failed = numbers(x => x.p.read?.kind === 'failed'), left = numbers(x => !x.p.read), mixed = numbers(x => x.p.read?.kind === 'mixed');
  if (hand) notes.push({ text: `Page ${hand}: handwritten or not clear enough, so not read. Look at the photo and type it.` });
  if (mixed) notes.push({ text: `Page ${mixed}: only partly clear. Compare it with the photo carefully.` });
  if (failed) notes.push({ text: `Page ${failed}: could not be read. Type it from the photo.` });
  if (left) notes.push({ text: `Page ${left}: not read${end === 'stopped' ? ', because you pressed Stop' : ''}. Go to Upload and press "Make the summary" to go on.` });
  notes.push({ text: 'The app can miss things. Compare the summary with every page, also the parts that are empty.' });
  const n = at.filter(x => x.p.read?.found).length;
  $('report').replaceChildren(h('h2', {}, `${n} of ${at.length} ${at.length === 1 ? 'page was' : 'pages were'} read`), h('ul', {}, notes.sort((a, b) => !!b.alert - !!a.alert).map(x => h('li', { class: x.alert ? 'alert' : null }, x.text))), h('button', { class: 'small', onclick: () => { $('report').hidden = true; } }, 'Hide this'));
  $('report').hidden = false;
  show('fill');
}

async function save(kind) {
  const buttons = [$(kind), $(`${kind}-big`)];
  if (buttons[0].disabled) return;
  document.activeElement?.blur?.();
  buttons.forEach(b => { b.disabled = true; });
  toast('Preparing the file…', 60_000);
  await new Promise(ok => setTimeout(ok, 30)); // lets the message show before the heavy work
  try {
    const name = `${fileName(store.record)}.${kind === 'word' ? 'docx' : 'pdf'}`;
    const blob = await (kind === 'word' ? makeWord : makePdf)(store.record, holder.settings);
    download(blob, name);
    store.markSaved();
    toast(`${name} is in your Downloads folder. The treating doctor must check and sign it.`, 8000);
  } catch (e) {
    if (!(e instanceof CannotPrint)) console.error(e);
    toast(e instanceof CannotPrint ? e.message : `The ${kind === 'word' ? 'Word' : 'PDF'} file could not be made. Try again, or download the other kind of file.`, 12000);
  }
  buttons.forEach(b => { b.disabled = false; });
}

async function newPatient() {
  if (!await ask('Start a new patient?', 'This clears the form and the photos. It cannot be undone. Download the file first if you need it.', 'Yes, clear it')) return;
  reader.stop(); pages.clear(); sources = [];
  $('problems').replaceChildren(); $('report').hidden = true;
  store.replace(newRecord());
  started = false; showTab('photos'); show('upload');
}

/* ---------- wiring ---------- */
store.on(kind => { if (kind === 'redraw') paper.draw(); status(); });
$('pick-main').replaceWith(filePicker('Choose files', addFiles, { accept: ACCEPT, multiple: true, main: true, id: 'files' }));
$('pick-letterhead').replaceWith(filePicker('Add a reference template', customise.copyFrom, { accept: '.docx', id: 'letterhead-file' }));
$('open-customise').onclick = () => { show('fill'); showTab('customise'); $('set-hospital').focus(); };
$('steps').onclick = e => { const b = e.target.closest('button'); if (b) show(b.dataset.screen); };
$('start').onclick = () => { show('fill'); document.querySelector('#paper .field')?.focus({ preventScroll: true }); };
$('make').onclick = makeSummary;
$('stop').onclick = () => reader.stop();
$('back-to-fill').onclick = () => show('fill');
$('clear-pages').onclick = async () => { if (await ask('Remove all pages?', 'The photos are removed. What is in the form stays.', 'Remove all pages')) { reader.stop(); pages.clear(); } };
$('undo').onclick = () => { confirmBox.close(); store.undo(); };
$('next').onclick = nextYellow;
$('new').onclick = newPatient;
for (const k of ['word', 'pdf']) { $(k).onclick = () => save(k); $(`${k}-big`).onclick = () => save(k); }
for (const t of ['photos', 'customise']) {
  $(`tab-${t}`).onclick = () => showTab(t);
  $(`tab-${t}`).onkeydown = e => { if (/^Arrow(Left|Right)$/.test(e.key)) { const o = t === 'photos' ? 'customise' : 'photos'; showTab(o); $(`tab-${o}`).focus(); } };
}
for (const t of ['dragover', 'dragleave', 'drop']) addEventListener(t, e => {
  if (!e.dataTransfer?.types.includes('Files')) return;
  e.preventDefault();
  $('drop').classList.toggle('over', t === 'dragover');
  if (t === 'drop') addFiles([...e.dataTransfer.files]);
});
addEventListener('beforeunload', e => { if (store.unsaved) e.preventDefault(); });
$('hosted').hidden = !location.protocol.startsWith('http') || /^(localhost|127\.0\.0\.1)$/.test(location.hostname);

paper.draw(); showTab('photos'); show('upload');
