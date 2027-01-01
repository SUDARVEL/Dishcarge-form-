// The Customise panel: letterhead and sections.
import { $, h, filePicker, toast, ask } from '../dom.js';
import { logoPng } from '../export/images.js';
import { newSettings, saveSettings } from '../store/settings.js';
import { readLetterhead, useHeadings, LetterheadError } from '../export/letterhead.js';
import { safeText } from '../state.js';

/** holder.settings is the live settings object. onchange runs after each change. */
export function createCustomise(holder, onchange) {
  const C = () => holder.settings;
  function changed(redraw) {
    if (!saveSettings(C())) toast('This browser did not let us keep the letterhead. It will work until you close the page.');
    onchange();
    if (redraw) draw();
  }
  async function copyFrom([file]) {
    try {
      const { found, headings, notes } = await readLetterhead(file);
      Object.assign(C(), found);
      C().sections = useHeadings(C().sections, headings);
      changed(true);
      toast([`Template added: ${headings.length ? `letterhead and ${headings.length} headings` : 'letterhead only. Its headings were not found, so the usual ones are used'}. Patient details were not copied.`, ...notes].join(' '), 9000);
    } catch (e) {
      if (!(e instanceof LetterheadError)) console.error(e);
      toast(e instanceof LetterheadError ? e.message : 'That file could not be opened. Open it in Word, save it again as .docx, then try again.', 9000);
    }
  }
  const input = (key, label) => h('label', { class: 'stack' }, label, h('input', { type: 'text', id: `set-${key}`, value: C()[key], oninput: e => { C()[key] = safeText(e.target.value); changed(); } }));
  const logo = (key, label) => h('div', { class: 'row' },
    C()[key] ? h('img', { class: 'logo', src: C()[key], alt: label }) : null,
    filePicker(`${C()[key] ? 'Change' : 'Add'} ${label}`, async ([f]) => { try { C()[key] = await logoPng(f); changed(true); } catch { toast('That picture could not be opened. Use a JPG or PNG file.'); } }, { accept: 'image/png,image/jpeg' }),
    C()[key] ? h('button', { class: 'link', onclick: () => { C()[key] = ''; changed(true); } }, 'Remove') : null);

  function sectionRow(s, i) {
    const list = C().sections;
    const move = (d, e) => { const j = i + d; if (j < 0 || j >= list.length) return; [list[i], list[j]] = [list[j], list[i]]; const label = e.currentTarget.getAttribute('aria-label'); changed(true); $('panel-customise').querySelector(`[aria-label="${CSS.escape(label)}"]`)?.focus(); };
    return h('div', { class: 'section-row' },
      h('input', { type: 'checkbox', 'aria-label': `Show ${s.label}`, checked: s.on, onchange: e => { s.on = e.target.checked; changed(); } }),
      h('input', { type: 'text', 'aria-label': `Heading for ${s.label}`, placeholder: `${s.label} (no heading)`, value: s.title, oninput: e => { s.title = safeText(e.target.value); if (s.own) s.label = s.title || 'Extra section'; changed(); } }),
      h('button', { class: 'icon', 'aria-label': `Move up ${s.label}`, onclick: e => move(-1, e) }, '↑'), h('button', { class: 'icon', 'aria-label': `Move down ${s.label}`, onclick: e => move(1, e) }, '↓'),
      s.own ? h('button', { class: 'icon', 'aria-label': `Delete ${s.label}`, onclick: () => { list.splice(i, 1); changed(true); } }, '×') : null);
  }
  function addSection() {
    const list = C().sections, end = list.findIndex(s => s.kind === 'end');
    list.splice(end < 0 ? list.length : end, 0, { id: `x${Date.now().toString(36)}`, label: 'NEW SECTION', title: 'NEW SECTION', kind: 'text', opt: false, on: true, own: true });
    changed(true);
  }
  async function reset() {
    if (!await ask('Go back to the first format?', 'This removes your letterhead, logos and section changes. The patient details stay.', 'Yes, go back')) return;
    holder.settings = newSettings(); changed(true);
  }
  function draw() {
    const where = C().hospital ? `Using the format of: ${C().hospital}` : 'Pick one old discharge summary in Word. The app copies its letterhead, headings and their order. It does not copy the patient. You do this once.';
    $('letterhead-state').textContent = where;
    $('panel-customise').replaceChildren(
      h('h2', {}, 'Letterhead'), filePicker('Add a reference template', copyFrom, { accept: '.docx' }),
      input('hospital', 'Hospital name'), input('address', 'Address'), input('phone', 'Phone line'), logo('logoL', 'left logo'), logo('logoR', 'right logo'),
      input('contact', 'Emergency contact numbers'), input('footer', 'Last line of the page'),
      h('h2', {}, 'Sections'), h('p', { class: 'dim' }, 'Tick to show. Type to rename. Use the arrows to move.'), C().sections.map(sectionRow).reduce((a, x) => (a.append(x), a), h('div')),
      h('div', { class: 'row' }, h('button', { onclick: addSection }, 'Add a section'), h('button', { class: 'link', onclick: reset }, 'Go back to the first format')));
  }
  draw();
  return { draw, copyFrom };
}
