// The small box for checking one yellow item.
import { $, h, toast } from '../dom.js';
import { tokens, withoutBrackets } from '../layout.js';
import { getAt, setAt, safeText } from '../state.js';

const marks = () => [...document.querySelectorAll('#paper mark')];
// "[14,900 - overwritten]" is offered as "14,900". The reason is dropped, the value is never changed.
const offer = t => withoutBrackets(t).replace(/(^|\s*[-–;,]\s*|\s+)(please )?(confirm|verify|overwritten|unclear|recheck|to confirm)\b.*$/is, '').trim();

/** seen(path, text) gives where the text was read on a photo, or null. */
export function createConfirmBox(store, redraw, { seen = () => null, openPage = () => {}, follow = () => {} } = {}) {
  const box = $('confirm'), text = $('confirm-text'), note = $('confirm-note');
  let at = null; // { path, index, place }

  async function showPhoto(spot) {
    const pane = $('confirm-photo'), mine = at;
    pane.hidden = !spot; pane.replaceChildren();
    if (!spot) return;
    follow(spot.page);
    const [x0, y0, x1, y1] = spot.box, tall = y1 - y0, pad = Math.min(tall, 40) * 0.7, bm = await createImageBitmap(spot.picture);
    if (at !== mine) { bm.close(); return; }
    const x = Math.max(0, x0 - pad), y = Math.max(0, y0 - pad), w = Math.min(bm.width, x1 + pad) - x, H = Math.min(bm.height, y1 + pad) - y, c = h('canvas', { role: 'img', 'aria-label': `This part of page ${spot.number}` });
    c.width = w; c.height = H; c.getContext('2d').drawImage(bm, x, y, w, H, 0, 0, w, H); bm.close();
    c.style.width = `${Math.max(w * 0.5, Math.min(w, pane.clientWidth - 4))}px`;
    pane.append(h('div', { class: 'cut', tabindex: '0' }, c), h('button', { class: 'link', onclick: () => openPage(spot.page) }, `Show page ${spot.number}`));
  }

  function close() { at = null; box.hidden = true; marks().forEach(m => m.classList.remove('on')); }
  function openAt(place) {
    redraw(); // the names beside each value may have changed since the last drawing
    const all = marks();
    if (!all.length) { close(); return false; }
    const n = ((place % all.length) + all.length) % all.length, el = all[n].closest('.field');
    if (!el) return false;
    const index = [...el.querySelectorAll('mark')].indexOf(all[n]);
    at = { path: el.dataset.path.split('.'), index, place: n, full: el.textContent };
    text.value = offer(all[n].textContent);
    showPhoto(seen(at.path, all[n].textContent));
    $('confirm-item').textContent = withoutBrackets(`${el.getAttribute('aria-label')}: ${all[n].textContent}`);
    note.hidden = true; box.hidden = false;
    text.focus(); text.select(); // leaving a field redraws it, so find the mark again
    const m = marks()[n];
    marks().forEach(x => x.classList.toggle('on', x === m));
    m?.scrollIntoView({ block: 'center', behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth' });
    return true;
  }
  function settle(value) {
    if (!at) return;
    const { path, index, place } = at, old = getAt(store.record, path);
    let n = -1;
    // An empty field shows its own yellow reminder, which is not stored in the record.
    const next = (old?.trim() ? tokens(old) : [{ yellow: true, text: '' }]).map(t => (t.yellow && ++n === index ? value : t.text)).join('');
    store.change(r => setAt(r, path, value ? next : next.replace(/ {2,}/g, ' ').replace(/\n\s*\n/g, '\n').trim()));
    if (!openAt(place)) toast('All yellow items are done.');
  }
  function save() {
    const value = withoutBrackets(safeText(text.value)).trim();
    if (!value) { note.textContent = 'Type the correct words first. If nothing should be here, press Remove.'; note.hidden = false; text.focus(); return; }
    settle(value);
  }

  $('confirm-save').onclick = save;
  $('confirm-remove').onclick = () => settle('');
  $('confirm-next').onclick = () => openAt((at?.place ?? -1) + 1);
  $('confirm-close').onclick = close;
  text.addEventListener('keydown', e => { if (e.key === 'Enter' && !e.shiftKey && !e.isComposing) { e.preventDefault(); save(); } });
  box.addEventListener('keydown', e => { if (e.key === 'Escape') { const p = at?.path.join('.'); close(); document.querySelector(`#paper [data-path="${p}"]`)?.focus(); } });
  return { close, open: mark => openAt(marks().indexOf(mark)), next: () => openAt(at ? at.place + 1 : 0) };
}
