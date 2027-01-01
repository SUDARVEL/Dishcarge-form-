// Shows the pages: small pictures on the Upload screen, large ones beside the form.
import { $, h } from '../dom.js';

export function createPhotos(pages) {
  const big = new Set();
  const turn = p => h('button', { class: 'small', 'aria-label': `Turn page ${pages.list.indexOf(p) + 1}`, onclick: () => pages.turn(p.id) }, 'Turn');
  function draw() {
    const n = pages.list.length, focus = document.activeElement?.getAttribute('aria-label');
    $('page-count').textContent = n ? `${n} ${n === 1 ? 'page' : 'pages'} ready` : 'No pages yet';
    $('clear-pages').hidden = !n;
    $('start').textContent = n ? 'Next: fill the form' : 'Start without photos';
    $('thumbs').replaceChildren(...pages.list.map((p, i) => h('li', {},
      h('img', { src: p.url, alt: `Page ${i + 1}: ${p.name}` }), h('b', {}, `Page ${i + 1}`),
      h('div', { class: 'row' }, turn(p), h('button', { class: 'small', 'aria-label': `Remove page ${i + 1}`, onclick: () => pages.remove(p.id) }, 'Remove')))));
    $('photo-list').replaceChildren(...(n ? pages.list.map((p, i) => {
      const view = h('button', { class: `photo ${big.has(p.id) ? 'big' : ''}`, 'aria-label': `Page ${i + 1}, make larger or smaller`, onclick: () => { big.has(p.id) ? big.delete(p.id) : big.add(p.id); view.classList.toggle('big'); } }, h('img', { src: p.url, alt: `Page ${i + 1}` }));
      return h('div', { class: 'photo-item' }, h('div', { class: 'row' }, h('b', {}, `Page ${i + 1}`), turn(p)), view);
    }) : [h('p', { class: 'dim' }, 'No photos yet. Add them here and they will show beside the form.')]));
    if (focus) document.querySelector(`[aria-label="${CSS.escape(focus)}"]`)?.focus();
  }
  pages.on(draw); draw();
}
