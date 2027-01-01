// Draws the summary on screen from layout(), ready to edit.
import { $, h } from '../dom.js';
import { layout } from '../layout.js';
import { newGiven, newHome } from '../state.js';
import { field } from './field.js';

export function createPaper({ store, settings, onYellow }) {
  const paper = $('paper'), edit = (cell, tag) => (cell.bind ? field(cell, store, onYellow, tag) : cell.text);

  /** Changes the shape of the record, draws again and puts the cursor where the user will type next. */
  function act(change, focusPath) {
    store.change(change);
    if (focusPath) paper.querySelector(`[data-path="${focusPath()}"]`)?.focus();
  }
  const button = (text, change, focusPath) => h('button', { class: 'small', onclick: () => act(change, focusPath) }, text);
  const remove = (label, change) => h('button', { class: 'remove', title: label, 'aria-label': label, onclick: () => act(change) }, '×');

  const TOOLS = {
    dx: () => [button('Add diagnosis', r => r.dx.push({ code: '', name: '' }), () => `dx.${store.record.dx.length - 1}.code`)],
    labs: () => {
      const { cols } = store.record.labs;
      return [
        button('Add test', r => { if (!r.labs.cols.length) r.labs.cols.push(''); r.labs.rows.push(['', ...r.labs.cols.map(() => '')]); }, () => `labs.rows.${store.record.labs.rows.length - 1}.0`),
        button('Add date', r => { r.labs.cols.push(''); r.labs.rows.forEach(x => x.push('')); }, () => `labs.cols.${store.record.labs.cols.length - 1}`),
        cols.length ? button('Remove last date', r => { r.labs.cols.pop(); r.labs.rows.forEach(x => x.pop()); if (!r.labs.cols.length) r.labs.rows = []; }) : null,
      ];
    },
    urine: () => [button('Add urine test', r => r.urine.rows.push(['', '']), () => `urine.rows.${store.record.urine.rows.length - 1}.0`)],
    given: () => [button('Add medicine given in hospital', r => r.treatment.push(newGiven()), () => `treatment.${store.record.treatment.length - 1}.form`)],
    home: () => [button('Add medicine to take at home', r => r.discharge.push(newHome()), () => `discharge.${store.record.discharge.length - 1}.form`)],
  };
  const ROWS = { dx: r => r.dx, labs: r => r.labs.rows, urine: r => r.urine.rows };

  const DRAW = {
    letterhead: b => h('div', { class: 'letterhead' },
      b.logoL ? h('img', { src: b.logoL, alt: 'Left logo' }) : h('span'), h('div', {}, b.lines.filter(Boolean).map(t => h('div', {}, t))), b.logoR ? h('img', { src: b.logoR, alt: 'Right logo' }) : h('span')),
    title: b => h('div', { class: 'title' }, b.text),
    patient: b => h('div', { class: 'patient' }, b.rows.flat().map(f => [h('b', {}, f.label), edit(f.cell)])),
    hint: b => h('div', { class: 'hint' }, b.text),
    heading: b => h('h3', { class: b.underline ? 'underline' : '' }, b.text, b.cell ? [' ', edit(b.cell, 'span')] : null),
    text: b => edit(b.cell),
    line: b => {
      const drug = b.id === 'treatment' || b.id === 'discharge';
      const kids = b.segs.map(s => [s.pre ? h('span', { class: 'glue' }, s.pre) : null, edit(s, 'span'), s.post ? h('span', { class: 'glue' }, s.post) : null, b.join]);
      return h('div', { class: `line ${b.strong ? 'strong' : ''} ${drug ? `drug ${b.id}` : ''}` }, h('div', {}, kids), drug ? remove(`Remove medicine ${b.index + 1}`, r => r[b.id].splice(b.index, 1)) : null);
    },
    table: b => h('div', { class: 'scroll' }, h('table', {},
      h('thead', {}, h('tr', {}, b.head.map(c => h('th', { scope: 'col' }, edit(c))), h('td', { class: 'tool' }))),
      h('tbody', {}, b.rows.map((r, i) => h('tr', {}, r.map(c => h('td', {}, edit(c))), h('td', { class: 'tool' }, remove(`Remove row ${i + 1}`, x => ROWS[b.id](x).splice(b.index[i], 1)))))))),
    tools: b => h('div', { class: 'tools' }, TOOLS[b.kind]()),
    remarks: b => h('div', { class: 'remarks' }, b.text),
    signatures: b => h('div', { class: 'signatures' }, h('span', {}, b.left), h('span', {}, b.right)),
    footer: b => h('div', { class: 'footer' }, b.text),
  };
  return { draw() { paper.replaceChildren(...layout(store.record, settings(), { editing: true }).map(b => DRAW[b.type](b))); } };
}
