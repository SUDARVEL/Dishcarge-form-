// Pastes a block of cells from Excel into the blood or urine table.
import { readDate } from '../dates.js';
import { safeText } from '../state.js';

/** Excel copies cells with tabs between them. Cells with line breaks inside are in quotes. */
export function readCells(text) {
  const t = String(text ?? '').replace(/\r\n?/g, '\n').replace(/\n$/, ''), rows = [[]];
  let cell = '', quoted = false;
  for (let i = 0; i < t.length; i++) {
    const c = t[i];
    if (quoted) { if (c === '"' && t[i + 1] === '"') { cell += '"'; i++; } else if (c === '"') quoted = false; else cell += c; }
    else if (c === '"' && !cell) quoted = true;
    else if (c === '\t' || c === '\n') { rows.at(-1).push(cell); cell = ''; if (c === '\n') rows.push([]); }
    else cell += c;
  }
  rows.at(-1).push(cell);
  return rows.map(r => r.map(x => safeText(x).replace(/\s+/g, ' ').trim()));
}
const same = s => s.toUpperCase().replace(/[^A-Z0-9]/g, '');

/**
 * Puts cells into record[id] ('labs' or 'urine'). row -1 is the date row, col 0 is the test name.
 * Pasted with test names, each result goes to the row with that name, so the order in Excel does not matter.
 * Gives back { values, left }: how many were placed, and how many did not fit.
 */
export function pasteCells(record, id, row, col, cells) {
  const urine = id === 'urine', grid = urine ? { cols: [record.urine.date], rows: record.urine.rows } : record.labs, out = { values: 0, left: 0 };
  const addCol = () => { grid.cols.push(''); grid.rows.forEach(r => r.push('')); return grid.cols.length - 1; };
  const addRow = name => { grid.rows.push([name, ...grid.cols.map(() => '')]); return grid.rows.length - 1; };
  const colAt = j => { if (urine) return j === 0 ? 0 : -1; while (grid.cols.length <= j) addCol(); return j; };
  const put = (i, j, v) => { if (!v) return; if (j < 0) { out.left++; return; } grid.rows[i][j + 1] = v; out.values++; };
  const isEmptyCol = j => !grid.cols[j].trim() && grid.rows.every(r => !r[j + 1].trim());

  if (col === 0) {
    const heads = cells[0].slice(1), withDates = heads.some(Boolean) && heads.every(x => !x || readDate(x) !== null) && (!cells[0][0] || /^(tests?|investigations?|date|parameters?|name|complete urine)\b/i.test(cells[0][0]));
    const target = [];
    if (withDates) heads.forEach((d, k) => {
      if (!d) { target[k] = -1; return; }
      if (urine) { target[k] = k === 0 ? 0 : -1; if (k === 0) grid.cols[0] = d; return; }
      let j = grid.cols.findIndex(c => c.trim() && readDate(c) === readDate(d) && same(c) === same(d));
      if (j < 0) { j = grid.cols.findIndex((_, x) => isEmptyCol(x)); if (j < 0) j = addCol(); grid.cols[j] = d; }
      target[k] = j;
    });
    for (const r of withDates ? cells.slice(1) : cells) {
      if (!r.some(Boolean)) continue;
      let i = r[0] ? grid.rows.findIndex(x => same(x[0]) === same(r[0])) : -1;
      if (i < 0) i = addRow(r[0]);
      r.slice(1).forEach((v, k) => { if (v) put(i, withDates ? target[k] ?? -1 : colAt(k), v); });
    }
  } else {
    cells.forEach((r, k) => r.forEach((v, m) => {
      const i = row + k;
      if (!v) return;
      const j = colAt(col - 1 + m);
      if (i === -1) { if (j < 0) out.left++; else { grid.cols[j] = v; out.values++; } return; }
      while (grid.rows.length <= i) addRow('');
      put(i, j, v);
    }));
  }
  if (urine) record.urine.date = grid.cols[0];
  return out;
}
