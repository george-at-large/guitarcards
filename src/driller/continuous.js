// Continuous: one key, a drone, and the mode keeps changing on its own every few bars. The next mode comes either at
// random from a set (every scale, the three-star ones…) or by walking the brightness ladder one rung at a time, so
// each switch changes exactly one note. The extended ladder adds the melodic minor, harmonic minor and harmonic major
// modes; it branches, so a walk sometimes has to turn back the way it came.
import * as T from '../theory.js';
import { ORDER, RATING, nameOf, ivsOf, semi, sizeOf } from './data.js';

export const SETS = [
  ['all', 'Random: every scale'],
  ['r3', 'Random: ★★★ and up'],
  ['r4', 'Random: ★★★★ and up'],
  ['modes', 'Random: the 7 major modes'],
  ['lad', 'Ladder, straight through'],
  ['ladr', 'Ladder, random steps'],
  ['xlad', 'Extended ladder, straight through'],
  ['xladr', 'Extended ladder, random steps'],
];
export const SET_NAME = Object.fromEntries(SETS);
// bars between switches, slow to fast
export const SPEEDS = [64, 48, 32, 24, 16, 12, 8, 6, 4, 2, 1];

// brightest to darkest: each rung lowers one note a half step
export const LADDER = ['lydian', 'ionian', 'mixolydian', 'dorian', 'aeolian', 'phrygian', 'locrian'];
// the 7-note modes of the four parent scales the app has (major, melodic minor, harmonic minor, harmonic major)
// the extended ladder as one route, bright to dark, every step one note, every mode once (it climbs back up in
// places: Mixolydian → Ionian, harmonic minor → harmonic major, Phrygian → Dorian ♭2 → Dorian)
export const XROUTE = ['lyd-aug', 'lydian', 'lyd-dom', 'mixolydian', 'ionian', 'mel-min', 'harm-min', 'harm-maj', 'mixo-b6', 'phryg-dom', 'phrygian', 'dorian-b2', 'dorian', 'aeolian', 'locrian-n2', 'locrian', 'altered'];
const XL = ['lyd-aug', 'lydian', 'lyd-dom', 'ionian', 'mixolydian', 'mel-min', 'harm-maj', 'dorian', 'mixo-b6', 'harm-min', 'aeolian', 'dorian-b2', 'phryg-dom', 'phrygian', 'locrian-n2', 'locrian', 'altered'];

const pcs = (id) => [...new Set(ivsOf(id).map(semi))].sort((a, b) => a - b);
// brightness: higher degrees, brighter sound (Lydian 39, Locrian 33)
const bright = (id) => pcs(id).reduce((s, x) => s + x, 0);

export function poolOf(set) {
  if (set === 'all') return [...ORDER];
  if (set === 'r3') return ORDER.filter((id) => (RATING[id]?.[0] || 0) >= 3);
  if (set === 'r4') return ORDER.filter((id) => (RATING[id]?.[0] || 0) >= 4);
  if (set === 'modes') return [...LADDER];
  if (set === 'lad' || set === 'ladr') return [...LADDER];
  if (set === 'xlad' || set === 'xladr') return [...XROUTE];
  return [...ORDER];
}
export const isLadder = (set) => ['lad', 'ladr', 'xlad', 'xladr'].includes(set);
export const isStraight = (set) => set === 'lad' || set === 'xlad';

// how scale b differs from scale a, by pitch: [{ from, to }] (from/to are interval names, or null for an added or
// dropped note). Same-size scales pair the notes that moved; otherwise a note is added or dropped.
export function diff(a, b) {
  const A = pcs(a), B = pcs(b);
  const ivA = (x) => ivsOf(a).find((iv) => semi(iv) === x), ivB = (x) => ivsOf(b).find((iv) => semi(iv) === x);
  const gone = A.filter((x) => !B.includes(x)), come = B.filter((x) => !A.includes(x));
  const out = [];
  const pairs = Math.min(gone.length, come.length);
  // pair each lost note with the nearest new one
  const g = [...gone], c = [...come];
  for (let i = 0; i < pairs; i++) {
    let best = null;
    for (const x of g) for (const y of c) { const d = Math.abs(x - y); if (!best || d < best.d) best = { x, y, d }; }
    out.push({ from: ivA(best.x), to: ivB(best.y), up: best.y > best.x });
    g.splice(g.indexOf(best.x), 1); c.splice(c.indexOf(best.y), 1);
  }
  for (const x of g) out.push({ from: ivA(x), to: null });
  for (const y of c) out.push({ from: null, to: ivB(y) });
  return out;
}
const P = (iv) => T.prettyIv(iv);
// "lower the 6 to ♭6", "add the ♭5", "drop the 6"
export function changeText(ch, note = (iv) => '') {
  const n = (iv) => (note(iv) ? ` (${note(iv)})` : '');
  if (!ch.from) return `add the ${P(ch.to)}${n(ch.to)}`;
  if (!ch.to) return `drop the ${P(ch.from)}`;
  return `${ch.up ? 'raise' : 'lower'} the ${P(ch.from)} to ${P(ch.to)}${n(ch.to)}`;
}

const BEBOP = { 'bebop-dom': 'mixolydian', 'bebop-maj': 'ionian', 'bebop-dor': 'dorian' };
// the scales one note away: the same size with one note moved, or one note added or dropped
export function neighbours(id) {
  const out = [];
  for (const o of ORDER) {
    if (o === id) continue;
    const d = diff(id, o);
    if (d.length !== 1) continue;
    // a moved note goes a half or whole step (B♭ to B, not B♭ to F♯ across the scale)
    if (d[0].from && d[0].to) { const m = Math.abs(semi(d[0].to) - semi(d[0].from)); if (Math.min(m, 12 - m) > 2 || (BEBOP[o] && BEBOP[id])) continue; }
    // keep added/dropped notes to scales one note bigger or smaller (Mixolydian + 7 = bebop dominant)
    if (!d[0].from || !d[0].to) {
      if (Math.abs(sizeOf(o) - sizeOf(id)) !== 1) continue;
      // a bebop scale is its parent plus a passing note (bebop Dorian is Dorian + 3, not Mixolydian + ♭3)
      if ((BEBOP[o] && BEBOP[o] !== id) || (BEBOP[id] && BEBOP[id] !== o)) continue;
    }
    out.push({ id: o, ch: d[0] });
  }
  // moved notes first, then additions, then drops
  const rank = (x) => (x.ch.from && x.ch.to ? 0 : x.ch.to ? 1 : 2);
  return out.sort((a, b) => rank(a) - rank(b));
}

// the walk: { cur, prev, next, dir, bag, seen } kept in state; step() returns the following mode
export function stepFrom(st, set) {
  const pool = poolOf(set);
  if (!isLadder(set)) {
    // a shuffled bag: every scale in the set comes up once before any repeats, never the same twice running
    st.bag = (st.bag || []).filter((x) => pool.includes(x) && x !== st.cur);
    if (!st.bag.length) { st.bag = pool.filter((x) => x !== st.cur); for (let i = st.bag.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [st.bag[i], st.bag[j]] = [st.bag[j], st.bag[i]]; } }
    return st.bag.shift() || pool[0];
  }
  const cur = pool.includes(st.cur) ? st.cur : pool[0];
  const i = pool.indexOf(cur);
  // straight through: down the route to the end, then back up, and so on
  if (isStraight(set)) {
    let dir = st.dir || 1;
    if (!pool[i + dir]) dir = -dir;
    st.dir = dir;
    return pool[i + dir];
  }
  // random steps: one rung up or down at random (the extended ladder: any mode one note away on it)
  const nb = set === 'ladr'
    ? [pool[i - 1], pool[i + 1]].filter(Boolean)
    : pool.filter((o) => o !== cur && diff(cur, o).length === 1 && diff(cur, o)[0].from && diff(cur, o)[0].to);
  return nb[Math.floor(Math.random() * nb.length)];
}
// move along: the next one becomes current and a new next is chosen
export function advance(st, set) {
  if (!st.next || !poolOf(set).includes(st.next)) st.next = stepFrom(st, set);
  st.prev = st.cur;
  st.cur = st.next;
  st.seen = [...(st.seen || []), st.cur].slice(-24);
  st.next = stepFrom(st, set);
}
// start (or restart after the set changes) somewhere in the set
export function restart(st, set) {
  const pool = poolOf(set);
  st.bag = []; st.dir = 0; st.prev = null; st.seen = [];
  if (isStraight(set)) { st.cur = pool[0]; st.dir = 1; }
  else if (!pool.includes(st.cur)) st.cur = pool[Math.floor(Math.random() * pool.length)];
  st.seen = [st.cur];
  st.next = stepFrom(st, set);
}
export { nameOf, bright };
