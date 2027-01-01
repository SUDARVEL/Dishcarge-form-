// One piece of text that can be edited on the page. Text in [square brackets] is drawn yellow.
import { h } from '../dom.js';
import { tokens } from '../layout.js';
import { safeText } from '../state.js';

const MODE = (() => { const d = document.createElement('div'); d.setAttribute('contenteditable', 'plaintext-only'); return d.contentEditable === 'plaintext-only' ? 'plaintext-only' : 'true'; })();

export function nextField(from, step = 1) {
  const all = [...document.querySelectorAll('#paper [contenteditable]')];
  all[all.indexOf(from) + step]?.focus();
}

/** cell comes from layout(): { text, bind, label, ph, multi, fallback } */
export function field(cell, store, onYellow, tag = 'div') {
  const el = h(tag, { contenteditable: MODE, role: 'textbox', 'aria-label': cell.label, 'aria-multiline': cell.multi ? 'true' : null, 'data-ph': cell.ph ?? '', 'data-path': cell.bind.join('.'), spellcheck: 'false', class: 'field' });
  let text = cell.text, fresh = true;
  const paint = () => el.replaceChildren(...tokens(text).map(t => (t.yellow ? h('mark', { title: 'Click to check this' }, t.text) : t.text)));
  const read = () => { const t = safeText(el.innerText).replace(/\n$/, ''); return cell.multi ? t : t.replace(/\n/g, ' '); };
  paint();
  el.addEventListener('focus', () => { fresh = true; });
  el.addEventListener('input', () => {
    if (fresh) { store.remember(); fresh = false; }
    text = read();
    store.type(cell.bind, text === cell.fallback ? '' : text);
  });
  el.addEventListener('blur', () => { if (!text.trim() && cell.fallback) text = cell.fallback; paint(); });
  el.addEventListener('keydown', e => {
    if (e.key === 'Enter' && !e.isComposing && !cell.multi) { e.preventDefault(); nextField(el, e.shiftKey ? -1 : 1); }
  });
  if (MODE === 'true') el.addEventListener('paste', e => { e.preventDefault(); document.execCommand('insertText', false, e.clipboardData.getData('text/plain')); });
  el.addEventListener('click', e => { const m = e.target.closest('mark'); if (m) onYellow(m); });
  return el;
}
