// Call and response: a short riff in the mode on screen, on the metronome's grid, then the same length of silence for
// you to play it back. Riffs are built like a player would: a little motif of scale steps, repeated and moved along
// the scale (a sequence), with the colour note in it and a landing on a chord tone. Rhythms come from templates in
// 16ths; the hard level is longer and denser, with 16th runs and odd groupings (3+3+2, fives) over the beat.
import { semi, chordOf, TIPS } from './data.js';

// bars of call (the reply gets the same) per level
export const CALL_BARS = { 1: 1, 2: 1, 3: 2, 4: 2, 5: 2 };
export const LEVEL_NAME = { 1: 'Very easy', 2: 'Easy', 3: 'Medium', 4: 'Hard', 5: 'Very hard' };
export const LEVELS = [1, 2, 3, 4, 5];

// [start, length] in 16ths
const RHYTHMS = {
  // very easy: one bar, quarters and halves, a few 8ths
  1: [
    [[0, 4], [4, 4], [8, 8]],
    [[0, 4], [4, 2], [6, 2], [8, 8]],
    [[0, 2], [2, 2], [4, 4], [8, 8]],
    [[2, 2], [4, 4], [8, 8]],
    [[0, 6], [6, 2], [8, 8]],
    [[0, 4], [4, 4], [8, 4], [12, 4]],
    [[0, 2], [2, 2], [4, 2], [6, 2], [8, 8]],
  ],
  // easy: one bar, 8ths
  2: [
    [[0, 2], [2, 2], [4, 4], [8, 2], [10, 2], [12, 4]],
    [[0, 4], [4, 2], [6, 2], [8, 2], [10, 6]],
    [[0, 2], [2, 2], [4, 2], [6, 2], [8, 8]],
    [[0, 3], [3, 3], [6, 2], [8, 8]],
    [[2, 2], [4, 2], [6, 2], [8, 4], [12, 4]],
    [[0, 2], [2, 4], [6, 2], [8, 8]],
  ],
  // medium: two bars, mostly on the beat
  3: [
    [[0, 4], [4, 4], [8, 8], [16, 4], [20, 4], [24, 8]],
    [[0, 4], [4, 2], [6, 2], [8, 8], [16, 2], [18, 2], [20, 4], [24, 8]],
    [[0, 6], [6, 2], [8, 8], [16, 4], [20, 4], [24, 8]],
    [[0, 2], [2, 2], [4, 4], [8, 8], [16, 4], [20, 2], [22, 2], [24, 8]],
    [[2, 2], [4, 4], [8, 8], [18, 2], [20, 4], [24, 8]],
    [[0, 4], [6, 2], [8, 2], [10, 6], [16, 2], [18, 2], [20, 4], [24, 8]],
    [[0, 3], [3, 3], [6, 2], [8, 8], [16, 3], [19, 3], [22, 2], [24, 8]],
  ],
  // hard: two bars of syncopated 8ths with a few 16th pairs
  4: [
    [[0, 2], [2, 1], [3, 1], [4, 4], [10, 2], [12, 2], [14, 2], [16, 4], [20, 1], [21, 1], [22, 2], [24, 8]],
    [[0, 4], [6, 1], [7, 1], [8, 2], [10, 6], [16, 2], [18, 1], [19, 1], [20, 4], [24, 8]],
    [[2, 2], [4, 1], [5, 1], [6, 4], [12, 4], [16, 2], [18, 2], [20, 1], [21, 1], [22, 2], [24, 8]],
    [[0, 3], [3, 3], [6, 2], [8, 2], [10, 2], [12, 4], [16, 3], [19, 3], [22, 1], [23, 1], [24, 8]],
    [[0, 2], [2, 2], [4, 1], [5, 1], [6, 2], [8, 4], [14, 2], [16, 2], [18, 1], [19, 1], [20, 4], [24, 8]],
  ],
  // very hard: 16th runs and odd groupings
  5: [
    // 16th runs that settle
    [[0, 1], [1, 1], [2, 1], [3, 1], [4, 2], [6, 2], [8, 1], [9, 1], [10, 1], [11, 1], [12, 4], [16, 1], [17, 1], [18, 2], [20, 1], [21, 1], [22, 2], [24, 8]],
    [[0, 2], [2, 1], [3, 1], [4, 2], [6, 2], [8, 1], [9, 1], [10, 1], [11, 1], [12, 2], [14, 2], [16, 2], [18, 1], [19, 1], [20, 2], [22, 2], [24, 8]],
    // 3+3+2 in 16ths, twice, then a run in
    [[0, 1], [1, 1], [2, 1], [3, 1], [4, 1], [5, 1], [6, 1], [7, 1], [8, 1], [9, 1], [10, 1], [11, 1], [12, 1], [13, 1], [14, 2], [16, 3], [19, 3], [22, 2], [24, 8]],
    // three groups of five 16ths across the beat, then home
    [...Array.from({ length: 15 }, (_, i) => [i, 1]), [15, 1], [16, 2], [18, 2], [20, 4], [24, 8]],
    [[0, 1], [1, 1], [2, 2], [4, 1], [5, 1], [6, 2], [8, 1], [9, 1], [10, 1], [11, 1], [12, 1], [13, 1], [14, 1], [15, 1], [16, 4], [20, 1], [21, 1], [22, 1], [23, 1], [24, 8]],
  ],
};
// accents: the notes that start a group (5s, 3+3+2) or fall on a beat
const accentAt = (r, i) => (r[i][0] % 4 === 0 ? 1 : 0);

// motifs as scale steps between notes
const MOTIFS = {
  1: [[1, 1], [-1, -1], [1, -1], [-1, 1]],
  2: [[1, 1], [-1, -1], [1, -1], [2, -1], [-1, 2], [1, 1, -1]],
  3: [[1, 1, -2], [2, -1, 1], [1, -1, 2], [-1, -1, 2], [0, 1, -1]],
  4: [[1, 1, -2], [2, -1, 2], [-1, -1, 3], [1, -2, 1], [2, 2, -1], [-2, 1, 1], [0, 1, -1]],
  5: [[1, 1, 1, -3], [2, -1, 2, -1], [-1, -1, -1, 4], [3, -1, -1, -1], [1, 2, -1, -2], [2, 2, -3, 1], [-2, 1, 2, -2]],
};

const rnd = (n) => Math.floor(Math.random() * n);
const pick = (a) => a[rnd(a.length)];

// path: the area's notes low to high, one per pitch ({ midi, string, fret, iv }); returns [{ note, start, len, acc }]
// with start/len in 16ths
export function makeCall(id, path, level) {
  if (!path || path.length < 4) return [];
  const rhythm = pick(RHYTHMS[level]);
  const n = rhythm.length;
  const colour = (TIPS[id]?.colour || []).map(semi);
  const chordT = chordOf(id).map(semi);
  const sm = (i) => semi(path[i].iv);
  // a home root somewhere in the lower middle, with room either side
  const roots = path.map((x, i) => (sm(i) === 0 ? i : -1)).filter((i) => i >= 0);
  const span = [0, 4, 6, 7, 8, 11][level];
  const fits = roots.filter((i) => i - 3 >= 0 && i + 4 < path.length);
  const home = fits.length ? pick(fits) : (roots[0] ?? Math.floor(path.length / 2));
  const lo = Math.max(0, home - Math.floor(span / 2)), hi = Math.min(path.length - 1, lo + span);
  // start on a chord tone near home
  const starts = [];
  for (let i = lo; i <= hi; i++) if (chordT.includes(sm(i))) starts.push(i);
  let at = starts.length ? pick(starts.filter((i) => Math.abs(i - home) <= 3).concat(home)) : home;
  // motif, repeated; each repeat starts a step up or down from the last (a sequence)
  const motif = pick(MOTIFS[level]);
  let drift = pick([1, -1, 1, -1, 2]), sign = 1;
  const idx = [at];
  let k = 0, base = at;
  while (idx.length < n) {
    let nx;
    if (k === motif.length) { k = 0; base += drift; nx = base; } else { nx = at + motif[k] * sign; k++; }
    // hitting the edge of the range turns the contour round (the motif mirrors, the sequence heads back)
    if (nx < lo || nx > hi) { sign = -sign; drift = -drift; nx = nx < lo ? lo + (lo - nx) : hi - (nx - hi); base = Math.max(lo, Math.min(hi, base)); }
    nx = Math.max(lo, Math.min(hi, nx));
    // never the same note three times running
    if (idx.length >= 2 && nx === idx[idx.length - 1] && nx === idx[idx.length - 2]) nx += nx < hi ? 1 : -1;
    at = nx;
    idx.push(at);
  }
  // land on a chord tone (the root at the easy level) near where the line ended, not the note before it
  const last = idx[n - 1], before = idx[n - 2];
  const land = [];
  for (let i = lo; i <= hi; i++) if ((level === 1 ? sm(i) === 0 : chordT.includes(sm(i))) && i !== before) land.push(i);
  if (land.length) idx[n - 1] = land.sort((a, b) => Math.abs(a - last) - Math.abs(b - last))[0];
  // the colour note should be heard at least once (medium and up)
  if (level > 2 && colour.length && !idx.some((i) => colour.includes(sm(i)))) {
    const j = 1 + rnd(Math.max(1, n - 2));
    const near = [];
    for (let i = lo; i <= hi; i++) if (colour.includes(sm(i))) near.push(i);
    if (near.length) idx[j] = near.sort((a, b) => Math.abs(a - idx[j]) - Math.abs(b - idx[j]))[0];
  }
  return rhythm.map(([start, len], i) => ({ note: path[idx[i]], start, len, acc: accentAt(rhythm, i) }));
}
