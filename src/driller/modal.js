// Modal Mode's guide: chords to strike in the mode on screen (a two-chord vamp, triads over the root pedal, quartal
// voicings) with grips, and how to play over a drone the way John McLaughlin does.
import * as T from '../theory.js';
import * as F from '../fretboard.js';
import { ivsOf, semi, chordOf, TIPS, nameOf } from './data.js';
import { gripsFor } from './fit.js';

const pcsOf = (id) => [...new Set(ivsOf(id).map(semi))].sort((a, b) => a - b);
const TRI = [['', [0, 4, 7]], ['m', [0, 3, 7]], ['°', [0, 3, 6]], ['+', [0, 4, 8]]];

// every triad whose notes are all in the scale: [{ r (semis above the mode root), suf, pcs, colour }]
export function triadsIn(id) {
  const pcs = pcsOf(id), col = (TIPS[id]?.colour || []).map(semi);
  const out = [];
  for (const r of pcs) for (const [suf, sh] of TRI) {
    const tp = sh.map((x) => (r + x) % 12);
    if (tp.every((x) => pcs.includes(x))) out.push({ r, suf, pcs: tp, colour: tp.some((x) => col.includes(x) && x !== 0), hasRoot: tp.includes(0) });
  }
  return out;
}

// the vamp partner: a major or minor triad (not the tonic's) that holds the colour note. Rootless ones first: over
// the pedal they add the most colour (D/C in C Lydian), then the IV-type ones that keep the root (C/G in G Dorian).
export function vampTriad(id) {
  const t = triadsIn(id).filter((x) => x.r !== 0 && x.colour);
  const col = (TIPS[id]?.colour || []).map(semi);
  const nCol = (x) => x.pcs.filter((p) => col.includes(p) && p !== 0).length;
  const rank = (x) => (x.suf === '' ? 0 : x.suf === 'm' ? 1 : 3) + (x.hasRoot ? 0.5 : 0) - nCol(x) * 0.3;
  return t.sort((a, b) => rank(a) - rank(b) || a.r - b.r)[0] || null;
}

// the "So What" voicing: three 4ths and a major 3rd on top (0 5 10 15 19), on every degree where it stays in the scale;
// else plain stacked 4ths
export function quartals(id) {
  const pcs = pcsOf(id);
  const fits = (sh) => pcs.filter((r) => sh.every((x) => pcs.includes((r + x) % 12)));
  const sw = fits([0, 5, 10, 15, 19]);
  if (sw.length) return { kind: 'sowhat', shape: [0, 5, 10, 15, 19], roots: sw };
  const q4 = fits([0, 5, 10, 15]);
  if (q4.length) return { kind: 'four', shape: [0, 5, 10, 15], roots: q4 };
  return { kind: 'three', shape: [0, 5, 10], roots: fits([0, 5, 10]) };
}

// a note's interval name in this mode (E in G Dorian is 6)
const ivName = (id, s) => ivsOf(id).find((iv) => semi(iv) === s) || ['1', 'b2', '2', 'b3', '3', '4', 'b5', '5', 'b6', '6', 'b7', '7'][s];

// a grip for some notes over the mode's root in the bass: the root on the low E or A string (open if it's there), the
// notes (semitones above the root, 0 allowed for the octave) one per string on the strings above it, close to the bass
export function voiceOver(id, keyPc, ups, col) {
  const k = ups.length;
  const basses = [];
  for (const s of [6, 5]) { const f = ((keyPc - F.OPEN[s]) % 12 + 12) % 12; basses.push({ s, f }); if (f + 12 <= 12) basses.push({ s, f: f + 12 }); }
  // string sets: k strings above the bass, consecutive, or skipping the one next to the bass
  const sets = [];
  for (const b of basses) for (let top = b.s - 1; top >= 1; top--) {
    const run = Array.from({ length: k }, (_, i) => top - i);
    if (run[k - 1] < 1) continue;
    if (top === b.s - 1 || top === b.s - 2) sets.push({ b, run });
  }
  let best = null;
  const perms = (a) => (a.length <= 1 ? [a] : a.flatMap((x, i) => perms([...a.slice(0, i), ...a.slice(i + 1)]).map((r) => [x, ...r])));
  for (const { b, run } of sets) for (const order of perms(ups)) {
    const notes = [];
    let ok = true;
    for (let i = 0; i < k && ok; i++) {
      const s = run[i], want = order[i];
      // the fret on this string nearest the bass that gives this note
      let f = ((keyPc + want - F.OPEN[s]) % 12 + 12) % 12;
      while (f < b.f - 4) f += 12;
      if (f > b.f + 5 && f - 12 >= 0) f -= 12;
      if (f > 15) ok = false; else notes.push({ string: s, fret: f, p: want % 12 });
    }
    if (!ok) continue;
    // low to high in pitch, so the voicing reads as written (no note below the bass)
    const fr = notes.map((n) => n.fret).filter((x) => x > 0).concat(b.f > 0 ? [b.f] : []);
    const span = fr.length ? Math.max(...fr) - Math.min(...fr) : 0;
    if (span > 3) continue;
    const cost = span + Math.abs(notes.reduce((t, n) => t + n.fret, 0) / k - b.f) * 0.7 + b.f * 0.35 + (b.s === 5 ? 0.5 : 0) + (run[0] !== b.s - 1 ? 0.6 : 0);
    if (!best || cost < best.cost) best = { cost, notes: [{ string: b.s, fret: b.f, iv: '1' }, ...notes.map((n) => ({ string: n.string, fret: n.fret, iv: ivName(id, n.p), c: col.includes(n.p) && n.p !== 0 }))] };
  }
  return best ? best.notes : null;
}
export const pedalGrip = (id, keyPc, triPcs, col) => voiceOver(id, keyPc, triPcs, col);

// a quartal grip on adjacent strings from the low E or A, lowest position that fits within four frets
export function quartalGrip(id, keyPc, r, shape, col) {
  let best = null;
  for (const s0 of [6, 5]) {
    if (s0 - shape.length + 1 < 1) continue;
    for (let f0 = 0; f0 <= 12; f0++) {
      const m0 = F.OPEN[s0] + f0;
      if (((m0 - keyPc) % 12 + 12) % 12 !== r) continue;
      const notes = shape.map((x, i) => { const s = s0 - i, m = m0 + x; return { string: s, fret: m - F.OPEN[s], p: ((m - keyPc) % 12 + 12) % 12 }; });
      if (notes.some((n) => n.fret < 0 || n.fret > 15)) continue;
      const fr = notes.map((n) => n.fret);
      if (Math.max(...fr) - Math.min(...fr) > 3) continue;
      const cost = f0 + (s0 === 5 ? 1 : 0);
      if (!best || cost < best.cost) best = { cost, notes: notes.map((n) => ({ string: n.string, fret: n.fret, iv: ivName(id, n.p), c: col.includes(n.p) })) };
    }
  }
  return best ? best.notes : null;
}

// the tonic chord's grip from the shared grip finder, marked for colour notes
export function tonicGrip(root, q, col) {
  const g = q ? gripsFor(root, q)[0] : null;
  return g ? g.notes.map((n) => ({ ...n, c: col.includes(semi(n.iv)) })) : null;
}

// the major key a major-scale mode comes from, as semitones below the mode's root
export const PARENT = { ionian: 0, dorian: 2, phrygian: 4, lydian: 5, mixolydian: 7, aeolian: 9, locrian: 11 };
export const OPEN_NAME = { 4: 'low E', 9: 'A', 2: 'D' };
export { pcsOf, ivName };
export const tonicQ = (id) => (id === 'altered' ? '7alt' : T.recogniseChord(chordOf(id)));
// the scales whose chords come from a simpler relative: the blues scales from their pentatonics, bebop from its mode
export const CHORD_SRC = { blues: 'min-pent', 'maj-blues': 'maj-pent', 'bebop-dom': 'mixolydian', 'bebop-maj': 'ionian', 'bebop-dor': 'dorian' };
export { nameOf };
