// The small pictures on the Upload screen.
import { $, h } from '../dom.js';

const KINDS = [['', 'Type: app decides'], ['printed', 'Printed'], ['mixed', 'Mixed'], ['handwritten', 'Handwritten']];

export function createThumbs(pages) {
  function draw() {
    const n = pages.list.length, focus = document.activeElement?.getAttribute('aria-label');
    $('page-count').textContent = n ? `${n} ${n === 1 ? 'page' : 'pages'} ready` : 'No pages yet';
    $('clear-pages').hidden = !n;
    $('make').disabled = !n;
    $('thumbs').replaceChildren(...pages.list.map((p, i) => h('li', {},
      h('img', { src: p.url, alt: `Page ${i + 1}: ${p.name}` }), h('b', {}, `Page ${i + 1}`),
      h('select', { 'aria-label': `Kind of page ${i + 1}`, onchange: e => pages.mark(p.id, e.target.value) }, KINDS.map(([v, t]) => h('option', { value: v, selected: p.kind === v }, t))),
      p.read ? h('span', { class: 'dim' }, { handwritten: 'Handwritten: not read', failed: 'Could not be read' }[p.read.kind] ?? 'Read') : null,
      h('div', { class: 'row' },
        h('button', { class: 'small', 'aria-label': `Turn page ${i + 1}`, onclick: () => pages.turn(p.id) }, 'Turn'),
        h('button', { class: 'small', 'aria-label': `Remove page ${i + 1}`, onclick: () => pages.remove(p.id) }, 'Remove')))));
    if (focus) document.querySelector(`#upload [aria-label="${CSS.escape(focus)}"]`)?.focus();
  }
  pages.on(draw); draw();
}
