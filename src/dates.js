// Reads the date styles used on case sheets: 28/12/26, 28-12-2026, 28.12.26, 28-Dec-2026, with an optional time or note after it.
const MONTHS = ['jan', 'feb', 'mar', 'apr', 'may', 'jun', 'jul', 'aug', 'sep', 'oct', 'nov', 'dec'];

/** A number that can be compared, or null when the text is not one clear date. */
export function readDate(text) {
  const m = String(text ?? '').match(/^\s*\[?\s*(\d{1,2})\s*[/.\- ]\s*(\d{1,2}|[a-z]{3,9})\s*[/.\- ]\s*(\d{4}|\d{2})(?!\d)(.*)$/is);
  if (!m) return null;
  const day = +m[1], month = /\d/.test(m[2]) ? +m[2] - 1 : MONTHS.indexOf(m[2].slice(0, 3).toLowerCase()), year = m[3].length === 2 ? 2000 + +m[3] : +m[3];
  const d = new Date(Date.UTC(year, month, day));
  if (month < 0 || d.getUTCMonth() !== month || d.getUTCDate() !== day) return null;
  const t = m[4].match(/(\d{1,2})[:.](\d{2})\s*(am|pm)?/i);
  const hour = t ? (+t[1] % (t[3] ? 12 : 24)) + (/pm/i.test(t[3] ?? '') ? 12 : 0) : 0;
  return d.getTime() + (t ? (hour * 60 + +t[2]) * 60000 : 0);
}

/** New order of the lab columns, oldest first, or null when they are in order or a date cannot be read. Empty dates stay last. */
export function oldestFirst(cols) {
  const keys = cols.map(c => (c.trim() ? readDate(c) : Infinity));
  if (keys.includes(null)) return null;
  const order = cols.map((_, i) => i).sort((a, b) => (keys[a] === keys[b] ? a - b : keys[a] - keys[b]));
  return order.every((v, i) => v === i) ? null : order;
}
export function reorderLabs(labs, order) {
  labs.cols = order.map(i => labs.cols[i]);
  labs.rows = labs.rows.map(r => [r[0], ...order.map(i => r[i + 1])]);
}
