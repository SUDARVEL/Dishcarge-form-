// Small helpers for building the page.
export const $ = id => document.getElementById(id);

export function h(tag, attrs = {}, ...kids) {
  const e = document.createElement(tag);
  for (const [k, v] of Object.entries(attrs)) {
    if (v == null || v === false) continue;
    if (k.startsWith('on')) e.addEventListener(k.slice(2), v);
    else if (k === 'class') e.className = v;
    else if (k === 'value' || k === 'checked' || k === 'multiple') e[k] = v;
    else e.setAttribute(k, v === true ? '' : v);
  }
  e.append(...kids.flat(Infinity).filter(x => x != null && x !== false));
  return e;
}
/** A button that opens the file picker. The real input stays reachable with the keyboard. */
export function filePicker(text, onfiles, { accept, multiple = false, main = false, id } = {}) {
  const input = h('input', { type: 'file', accept, multiple, id, onchange: () => { const f = [...input.files]; input.value = ''; if (f.length) onfiles(f); } });
  return h('label', { class: main ? 'pick main' : 'pick' }, text, input);
}
let timer;
export function toast(text, ms = 5000) {
  const t = $('toast');
  t.textContent = text; t.hidden = false;
  clearTimeout(timer); timer = setTimeout(() => { t.hidden = true; }, ms);
}
/** Asks before something that cannot be undone. Resolves to true or false. */
export function ask(title, text, yes) {
  return new Promise(ok => {
    const d = h('dialog', { 'aria-labelledby': 'ask-title', onclose: () => { ok(d.returnValue === 'yes'); d.remove(); } },
      h('h2', { id: 'ask-title' }, title), h('p', {}, text),
      h('div', { class: 'row' }, h('button', { onclick: () => d.close('no') }, 'Cancel'), h('button', { class: 'main', onclick: () => d.close('yes') }, yes)));
    document.body.append(d); d.showModal();
  });
}
