// Reads the pages one after another and keeps what each one says.
import { readPicture, stopReader, Stopped } from './engine.js';
import { toCanvas, rotated, shrunk, evenLight, lean, lineCutter } from './prepare.js';
import { toRows, judge } from './lines.js';
import { readRows, rowsToCheck, agree } from './check-twice.js';

const breathe = () => new Promise(ok => setTimeout(ok)); // lets the page answer clicks between heavy steps

/** Turns the picture upright and straight, and reads it. Gives { found, kind, canvas }. */
async function readUpright(blob, asked) {
  const c = await toCanvas(blob);
  await breathe(); evenLight(c); await breathe();
  const { angle, sideways } = lean(c);
  const tilt = Math.abs(angle) < 0.15 ? 0 : -angle, straight = d => (tilt + d ? rotated(c, tilt + d) : c);
  const ways = sideways ? [90, 270] : [0, 180], tried = [];
  for (const d of ways) {
    await breathe();
    const words = await readPicture(shrunk(straight(d), 1700));
    tried.push({ d, ...judge(words) });
    if (tried.at(-1).kind === 'printed') break;
  }
  const best = tried.reduce((a, b) => (b.score > a.score ? b : a));
  if (best.kind === 'handwritten' && !asked) return { kind: 'handwritten', canvas: null };
  const canvas = straight(best.d); await breathe();
  const words = await readPicture(canvas), { kind } = judge(words);
  const rows = toRows(words), readings = [rows, [...rows], [...rows]], band = lineCutter(canvas);
  // Numbers, names and medicines are read two more times, each line on its own and larger.
  for (const n of rowsToCheck(rows)) for (const [k, size] of [[1, 44], [2, 64]]) {
    const { picture, back } = band(rows[n], size), again = toRows((await readPicture(picture, { oneLine: true })).map(w => ({ ...w, box: back(w.box) })));
    readings[k][n] = again.length ? again.reduce((a, b) => (b.words.length > a.words.length ? b : a)) : rows[n];
  }
  return { found: agree(readings.map(readRows)), kind, canvas };
}

export function createReader(pages) {
  let on = false, stopped = false;
  return {
    get on() { return on; },
    stop() { stopped = true; stopReader(); },
    /** Reads the pages that are not read yet. Returns 'done' or 'stopped'. tell(number, of) runs before each page. */
    async run(tell) {
      on = true; stopped = false;
      const batch = pages.batch, todo = pages.list.filter(p => !p.read);
      try {
        for (const [i, p] of todo.entries()) {
          if (stopped || pages.batch !== batch) return 'stopped';
          tell(i + 1, todo.length);
          const turn = p.turn;
          if (p.kind === 'handwritten') p.read = { kind: 'handwritten' };
          else try {
            const r = await readUpright(p.ready, p.kind), kind = p.kind || r.kind;
            if (p.turn !== turn) continue; // turned while it was being read
            p.read = r.canvas ? { kind, found: r.found, picture: await new Promise(ok => r.canvas.toBlob(ok, 'image/jpeg', 0.8)) } : { kind };
          } catch (e) {
            if (e instanceof Stopped || stopped) return 'stopped';
            console.error(e); p.read = { kind: 'failed' };
          }
          pages.changed();
        }
        return pages.batch === batch ? 'done' : 'stopped';
      } finally { on = false; }
    },
  };
}
