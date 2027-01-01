// The photo pane: one page at a time with zoom, drag, turn and next / previous. Each page remembers its own zoom and place.
import { $, h } from '../dom.js';

const MIN = 0.25, MAX = 8, STEP = 1.25;

export function createViewer(pages) {
  const views = new Map(); // page id -> { zoom, x, y }. zoom 1 is as wide as the pane. x, y: the picture point at the middle of the pane, 0 to 1.
  const stage = $('stage'), img = h('img', { alt: '', draggable: 'false' }), fingers = new Map();
  let current = null, size = [1, 1];
  stage.append(img);

  const page = () => pages.list.find(p => p.id === current);
  const pane = () => [stage.clientWidth || 1, stage.clientHeight || 1];
  const startView = () => { const [w, H] = pane(), tall = (w * size[1]) / size[0]; return { zoom: 1, x: 0.5, y: tall > H ? H / 2 / tall : 0.5 }; };
  const view = () => { if (!views.has(current)) views.set(current, startView()); return views.get(current); };

  function place() {
    if (!page() || !stage.clientWidth) return;
    const v = view(), [W, H] = pane(), w = W * v.zoom, t = (w * size[1]) / size[0];
    // Keep the picture in sight: it cannot be dragged out of the pane.
    const hold = (p, len, room) => (len <= room ? 0.5 : Math.min(1 - room / 2 / len, Math.max(room / 2 / len, p)));
    v.x = hold(v.x, w, W); v.y = hold(v.y, t, H);
    img.style.width = `${w}px`; img.style.height = `${t}px`;
    img.style.transform = `translate(${W / 2 - v.x * w}px, ${H / 2 - v.y * t}px)`;
    $('zoom-level').textContent = `${Math.round(v.zoom * 100)}%`;
  }
  /** Zooms while the point under the mouse or fingers stays where it is. */
  function zoomTo(zoom, px, py) {
    if (!page()) return;
    const v = view(), [W, H] = pane(), z = Math.min(MAX, Math.max(MIN, zoom)), dx = (px ?? W / 2) - W / 2, dy = (py ?? H / 2) - H / 2;
    const w0 = W * v.zoom, w1 = W * z, r = size[1] / size[0];
    v.x += dx / w0 - dx / w1; v.y += dy / (w0 * r) - dy / (w1 * r); v.zoom = z;
    place();
  }
  const pan = (dx, dy) => { if (!page()) return; const v = view(), w = pane()[0] * v.zoom; v.x -= dx / w; v.y -= dy / ((w * size[1]) / size[0]); place(); };

  async function show(id) {
    current = id;
    const p = page(), i = pages.list.indexOf(p), n = pages.list.length;
    $('viewer').hidden = !p; $('no-photos').hidden = !!p;
    if (!p) return;
    $('page-now').textContent = `Page ${i + 1} of ${n}`;
    $('page-before').disabled = i === 0; $('page-after').disabled = i === n - 1;
    if (img.dataset.url === p.url) { place(); return; }
    img.dataset.url = p.url; img.alt = `Page ${i + 1}: ${p.name}`; img.src = p.url;
    try { await img.decode(); } catch { /* a newer page was chosen meanwhile */ }
    if (current !== id || img.dataset.url !== p.url) return;
    size = [img.naturalWidth || 1, img.naturalHeight || 1];
    place();
  }
  const go = d => { const i = pages.list.indexOf(page()) + d; if (pages.list[i]) show(pages.list[i].id); };
  async function turn() { const id = current; if (id == null) return; views.delete(id); await pages.turn(id); }

  $('page-before').onclick = () => go(-1);
  $('page-after').onclick = () => go(1);
  $('zoom-in').onclick = () => zoomTo(view().zoom * STEP);
  $('zoom-out').onclick = () => zoomTo(view().zoom / STEP);
  $('zoom-fit').onclick = () => { views.delete(current); place(); };
  $('page-turn').onclick = turn;

  const spot = e => { const r = stage.getBoundingClientRect(); return [e.clientX - r.left, e.clientY - r.top]; };
  stage.addEventListener('wheel', e => { e.preventDefault(); zoomTo(view().zoom * Math.exp(-Math.max(-100, Math.min(100, e.deltaY)) * 0.002), ...spot(e)); }, { passive: false });
  stage.addEventListener('pointerdown', e => { if (e.button) return; stage.setPointerCapture(e.pointerId); fingers.set(e.pointerId, spot(e)); stage.classList.add('held'); });
  stage.addEventListener('pointermove', e => {
    const old = fingers.get(e.pointerId);
    if (!old) return;
    const now = spot(e), other = [...fingers].find(([k]) => k !== e.pointerId)?.[1];
    if (other) { const gap = p => Math.hypot(p[0] - other[0], p[1] - other[1]) || 1; zoomTo((view().zoom * gap(now)) / gap(old), (now[0] + other[0]) / 2, (now[1] + other[1]) / 2); }
    else pan(now[0] - old[0], now[1] - old[1]);
    fingers.set(e.pointerId, now);
  });
  for (const t of ['pointerup', 'pointercancel']) stage.addEventListener(t, e => { fingers.delete(e.pointerId); if (!fingers.size) stage.classList.remove('held'); });
  stage.addEventListener('keydown', e => {
    const move = { ArrowLeft: [60, 0], ArrowRight: [-60, 0], ArrowUp: [0, 60], ArrowDown: [0, -60] }[e.key];
    if (e.altKey || e.ctrlKey || e.metaKey) return;
    if (move) pan(...move); else if (e.key === '+' || e.key === '=') $('zoom-in').click(); else if (e.key === '-') $('zoom-out').click();
    else if (e.key === 'PageDown') go(1); else if (e.key === 'PageUp') go(-1); else return;
    e.preventDefault();
  });
  // These work while typing in the form, so the hands stay on the keyboard.
  addEventListener('keydown', e => {
    if (!e.altKey || e.ctrlKey || e.metaKey || $('fill').hidden) return;
    const f = { PageDown: () => go(1), PageUp: () => go(-1), '=': () => $('zoom-in').click(), '+': () => $('zoom-in').click(), '-': () => $('zoom-out').click() }[e.key];
    if (f) { e.preventDefault(); f(); }
  });
  new ResizeObserver(place).observe(stage);
  pages.on(() => {
    const ids = new Set(pages.list.map(p => p.id));
    for (const id of views.keys()) if (!ids.has(id)) views.delete(id);
    show(ids.has(current) ? current : pages.list[0]?.id ?? null);
  });
  show(null);
  return { show };
}
