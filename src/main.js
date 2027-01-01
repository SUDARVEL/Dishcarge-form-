// Start-up and moving between the three screens.
import { $, h, filePicker, toast, ask } from './dom.js';
import { createStore, newRecord } from './state.js';
import { countYellow, fileName } from './layout.js';
import { loadSettings } from './store/settings.js';
import { createPages } from './files/pages.js';
import { openFiles } from './files/open-files.js';
import { createPhotos } from './files/photos-panel.js';
import { createPaper } from './editor/paper.js';
import { createConfirmBox } from './editor/confirm-box.js';
import { createCustomise } from './editor/customise.js';
import { makeWord } from './export/word.js';
import { makePdf, CannotPrint } from './export/pdf.js';
import { download } from './export/download.js';

const SCREENS = ['upload', 'fill', 'download'], ACCEPT = 'image/*,.heic,.heif,.pdf,.zip';
const store = createStore(), pages = createPages(), holder = { settings: loadSettings() };
let screen = 'upload', started = false, busy = 0;

const confirmBox = createConfirmBox(store, () => paper.draw());
const paper = createPaper({ store, settings: () => holder.settings, onYellow: m => confirmBox.open(m) });
createPhotos(pages);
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
async function addFiles(files) {
  const places = [['busy', 'problems'], ['busy-side', 'problems-side']];
  const say = text => places.forEach(([b]) => { $(b).textContent = text; $(b).hidden = !text; });
  places.forEach(([, p]) => $(p).replaceChildren());
  busy++; say('Opening files…');
  const problems = await openFiles(files, pages, name => say(`Opening ${name}…`));
  if (!--busy) say('');
  if (problems.length) places.forEach(([, p]) => $(p).append(h('ul', { class: 'problems' }, problems.map(x => h('li', {}, h('b', {}, x.name), ' ', x.text)))));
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
  pages.clear();
  ['problems', 'problems-side'].forEach(p => $(p).replaceChildren());
  store.replace(newRecord());
  started = false; showTab('photos'); show('upload');
}

/* ---------- wiring ---------- */
store.on(kind => { if (kind === 'redraw') paper.draw(); status(); });
$('pick-main').replaceWith(filePicker('Choose files', addFiles, { accept: ACCEPT, multiple: true, main: true, id: 'files' }));
$('pick-more').replaceWith(filePicker('Add more pages', addFiles, { accept: ACCEPT, multiple: true, id: 'files-more' }));
$('pick-letterhead').replaceWith(filePicker('Copy from my Word file', customise.copyFrom, { accept: '.docx', id: 'letterhead-file' }));
$('open-customise').onclick = () => { show('fill'); showTab('customise'); $('set-hospital').focus(); };
$('steps').onclick = e => { const b = e.target.closest('button'); if (b) show(b.dataset.screen); };
$('start').onclick = () => { show('fill'); document.querySelector('#paper .field')?.focus({ preventScroll: true }); };
$('back-to-fill').onclick = () => show('fill');
$('clear-pages').onclick = async () => { if (await ask('Remove all pages?', 'The photos are removed. What you typed stays.', 'Remove all pages')) pages.clear(); };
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
