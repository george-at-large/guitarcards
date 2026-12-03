// Kinds of practice. Each one turns the area's playing path (the scale low to high in that position) into groups of
// notes: the pattern you play, shown as degrees and played by the guide. A null in a group is a rest (a held note).
// fits() says which scales it suits: 3rds and diatonic 7ths need a seven-note scale, cells in minor 3rds belong to
// the diminished scales, and so on.
import * as T from '../theory.js';
import * as F from '../fretboard.js';
import { TIPS, ORDER, sizeOf, pcsOf, ivsOf, chordOf, semi } from './data.js';
import { positions } from './areas.js';

export const CATS = [
  ['runs', 'Runs'],
  ['seq', 'Sequences'],
  ['arp', 'Arpeggios'],
  ['voc', 'Vocabulary'],
  ['two', 'Two at once'],
  ['climb', 'Climbing the neck'],
  ['chscale', 'Chord scale'],
];
const CHROM = ['1', '♭2', '2', '♭3', '3', '4', '♯4', '5', '♭6', '6', '♭7', '7'];
// a group can carry a label (Strings 6 & 4, into ♭3) and a direction (up or down), shown with the pattern
const tag = (g, label, dir) => Object.assign(g, label ? { label } : {}, dir ? { dir } : {});
const mirror = (groups) => [...groups].reverse().map((g) => tag([...g].reverse(), g.label, 'down'));
const updown = (groups) => groups.map((g) => tag(g, g.label, 'up')).concat(mirror(groups));
const slide = (P, offs, step = 1) => { const out = []; const span = Math.max(...offs); for (let i = 0; i + span < P.length; i += step) out.push(offs.map((o) => P[i + o])); return out; };
const chunk = (list, k = 8, dir = null) => { const out = []; for (let i = 0; i < list.length; i += k) out.push(tag(list.slice(i, i + k), null, dir)); return out; };
const upThenDown = (a) => chunk(a, 8, 'up').concat(chunk([...a].reverse().slice(1), 8, 'down'));
const isRoot = (n) => semi(n.iv) === 0;
const rootIdx = (P) => P.map((n, i) => (isRoot(n) ? i : -1)).filter((i) => i >= 0);

// the major pentatonics a scale holds, as offsets from its root
export function hiddenPents(id) {
  const pcs = pcsOf(ivsOf(id));
  const out = [];
  for (let x = 0; x < 12; x++) if ([0, 2, 4, 7, 9].every((o) => pcs.includes((x + o) % 12))) out.push(x);
  return out;
}
const isBebop = (id) => id.startsWith('bebop');
const isDim = (id) => id.startsWith('dim-');

// two notes played together (a double stop): { both: [low, high] } plus the low note's own fields, so code that reads
// one note still works. On the neck they need two different strings, the low note on the thicker one, within a
// stretch of four frets; the fingering is found near the area (gap: the string distance that's usual for this interval)
function dyad(a, b, win, gap) {
  if (!a || !b) return null;
  if (!win) return { ...a, both: [a, b] };
  const spots = (n) => { const o = []; for (let s = 6; s >= 1; s--) { const f = n.midi - F.OPEN[s]; if (f >= 0 && f <= 19 && f >= win.lo - 2 && f <= win.hi + 2) o.push({ ...n, string: s, fret: f }); } return o; };
  let best = null;
  for (const x of spots(a)) for (const y of spots(b)) {
    if (y.string >= x.string) continue;
    const fr = [x.fret, y.fret].filter((f) => f > 0), span = fr.length > 1 ? Math.abs(fr[0] - fr[1]) : 0;
    if (span > 3) continue;
    const out = Math.max(0, win.lo - Math.min(x.fret, y.fret)) + Math.max(0, Math.max(x.fret, y.fret) - win.hi);
    const cost = Math.abs(x.string - y.string - gap) * 2 + span + out * 1.5 + (x.string - y.string > 3 ? 5 : 0);
    if (!best || cost < best.cost) best = { cost, x, y };
  }
  return best ? { ...best.x, both: [best.x, best.y] } : null;
}
// a list of pairs as double stops, each held for two counts, up then back down
const together = (pairs, win, gap) => {
  const up = pairs.map(([a, b]) => dyad(a, b, win, gap)).filter(Boolean).map((d) => tag([d, null], null, 'up'));
  return up.concat([...up].reverse().slice(1).map((g) => tag([...g], null, 'down')));
};
// the lowest root with its octave in the area, and that octave
const octaveSpan = (P) => { for (const i of rootIdx(P)) { const j = P.findIndex((n) => n.midi === P[i].midi + 12); if (j > i) return [i, j]; } return null; };

// ---------- climbing the neck: whole-neck patterns, independent of the area ----------
// every note of the scale from the low E up, as { midi, iv }
const scaleMidis = (id, rel) => { const out = []; for (let m = 40; m <= 88; m++) { const iv = ivsOf(id).find((x) => semi(x) === rel({ midi: m })); if (iv) out.push({ midi: m, iv }); } return out; };
const lowRoot = (S) => S.findIndex((x) => semi(x.iv) === 0);
// pitches laid k to a string from the low E upwards (the diagonal); stops past fret 19
function perString(pitches, k) {
  const out = []; let s = 6, j = 0;
  for (const x of pitches) {
    if (j === k) { s--; j = 0; }
    if (s < 1) break;
    const f = x.midi - F.OPEN[s];
    if (f < 0 || f > 19) break;
    out.push({ ...x, string: s, fret: f }); j++;
  }
  return out;
}
const byString = (notes, dir) => { const out = []; let cur = null; for (const n of notes) { if (!cur || cur.s !== n.string) { cur = { s: n.string, g: tag([], null, dir) }; out.push(cur.g); } cur.g.push(n); } return out; };
const climbUpDown = (notes) => [...byString(notes, 'up'), ...byString([...notes].reverse().slice(1), 'down')];
// two octaves from the root: the plain version used for the examples
const twoOct = (P) => { const r = rootIdx(P)[0] ?? 0; const e = P.findIndex((n) => n.midi === P[r].midi + 24); return P.slice(r, e > r ? e + 1 : undefined); };
// a chord of scale notes on given strings (low string first), with the frets close together
function grip(xs, strings) {
  const notes = xs.map((x, i) => ({ ...x, string: strings[i], fret: x.midi - F.OPEN[strings[i]] }));
  if (notes.some((n) => n.fret < 0 || n.fret > 19)) return null;
  const fr = notes.map((n) => n.fret).filter((f) => f > 0);
  if (fr.length > 1 && Math.max(...fr) - Math.min(...fr) > 4) return null;
  return { ...notes[0], both: notes };
}
// shapes up a string set: from each scale note (as the lowest voice, on the lowest string), the voices `steps` scale
// steps above it, one per string, held for two counts; up the neck to fret 15, then back
function ladder(S, steps, strings) {
  const up = [];
  for (let i = 0; i < S.length; i++) {
    const xs = steps.map((k) => S[i + k]);
    if (xs.some((x) => !x)) break;
    const g = grip(xs, strings);
    if (!g) continue;
    if (Math.max(...g.both.map((n) => n.fret)) > 15) break;
    up.push(tag([g, null], null, 'up'));
  }
  return up.concat([...up].reverse().slice(1).map((g) => tag([...g], null, 'down')));
}

// ---------- chord scale: the scale's own chords (triads or 7ths) on every degree, as grips ----------
// voicings: strings low to high, and the chord members (0 root, 1 3rd, 2 5th, 3 7th) low to high for each inversion
export const CS_VOICINGS = {
  3: [
    ['321', 'Strings 3‑2‑1', [{ strings: [3, 2, 1], orders: [[0, 1, 2], [1, 2, 0], [2, 0, 1]] }]],
    ['432', 'Strings 4‑3‑2', [{ strings: [4, 3, 2], orders: [[0, 1, 2], [1, 2, 0], [2, 0, 1]] }]],
    ['543', 'Strings 5‑4‑3', [{ strings: [5, 4, 3], orders: [[0, 1, 2], [1, 2, 0], [2, 0, 1]] }]],
    ['654', 'Strings 6‑5‑4', [{ strings: [6, 5, 4], orders: [[0, 1, 2], [1, 2, 0], [2, 0, 1]] }]],
  ],
  4: [
    ['d2b', 'Drop 2, strings 5‑4‑3‑2', [{ strings: [5, 4, 3, 2], orders: [[0, 2, 3, 1], [1, 3, 0, 2], [2, 0, 1, 3], [3, 1, 2, 0]] }]],
    ['d2a', 'Drop 2, strings 4‑3‑2‑1', [{ strings: [4, 3, 2, 1], orders: [[0, 2, 3, 1], [1, 3, 0, 2], [2, 0, 1, 3], [3, 1, 2, 0]] }]],
    ['d3a', 'Drop 3, root on the low E', [{ strings: [6, 4, 3, 2], orders: [[0, 3, 1, 2], [1, 0, 2, 3], [2, 1, 3, 0], [3, 2, 0, 1]] }]],
    ['d3b', 'Drop 3, root on the A', [{ strings: [5, 3, 2, 1], orders: [[0, 3, 1, 2], [1, 0, 2, 3], [2, 1, 3, 0], [3, 2, 0, 1]] }]],
    ['shell', 'Shells (1‑7‑3 and 1‑3‑7)', [{ strings: [6, 4, 3], orders: [[0, 3, 1]] }, { strings: [5, 4, 3], orders: [[0, 1, 3]] }]],
  ],
};
const QUAL = { '4 7': 'maj', '3 7': 'min', '3 6': 'dim', '4 8': 'aug', '4 7 11': 'maj7', '4 7 10': '7', '3 7 10': 'm7', '3 6 10': 'm7b5', '3 6 9': 'dim7', '3 7 11': 'mMaj7', '4 8 11': 'maj7#5', '4 8 10': '7#5', '4 6 10': '7b5', '4 6 11': 'maj7b5' };
const ROMAN = ['I', 'II', 'III', 'IV', 'V', 'VI', 'VII'];
// the chord on each degree: { deg, ivs (scale intervals of its members), q (chord quality id), roman }
export function scaleChords(id, n) {
  const ivs = [...ivsOf(id)].sort((a, b) => semi(a) - semi(b));
  return ivs.map((_, d) => {
    const m = Array.from({ length: n }, (_, k) => ivs[(d + 2 * k) % 7]);
    const rel = m.slice(1).map((iv) => ((semi(iv) - semi(m[0])) % 12 + 12) % 12).join(' ');
    const q = QUAL[rel] || (n === 3 ? 'maj' : '7');
    const minor = /^(min|dim|m7|m7b5|dim7|mMaj7)$/.test(q);
    const r = minor ? ROMAN[d].toLowerCase() : ROMAN[d];
    const acc = (m[0].match(/^[b#]+/) || [''])[0];
    const roman = acc + r + (q === 'dim' || q === 'dim7' ? '°' : q === 'm7b5' ? 'ø' : q === 'aug' || q === 'maj7#5' ? '+' : '');
    return { deg: d, ivs: m, q, roman };
  });
}
// every way to voice one chord on a voicing: [{ notes, inv, bass }] (notes low to high, within a four-fret stretch)
function voicingsOf(ch, pc, sets) {
  const out = [];
  for (const { strings, orders } of sets) orders.forEach((ord, inv) => {
    const mem = ord.map((k) => ch.ivs[k]);
    const pcs = mem.map((iv) => (pc + semi(iv)) % 12);
    for (let fb = 0; fb <= 19; fb++) {
      if ((F.OPEN[strings[0]] + fb) % 12 !== pcs[0]) continue;
      const notes = []; let prev = -1, ok = true;
      for (let i = 0; i < mem.length && ok; i++) {
        const s = strings[i];
        let m = i === 0 ? F.OPEN[s] + fb : prev + 1;
        while (m % 12 !== pcs[i]) m++;
        const f = m - F.OPEN[s];
        if (f < 0 || f > 19) ok = false; else { notes.push({ string: s, fret: f, midi: m, iv: mem[i] }); prev = m; }
      }
      if (!ok) continue;
      const fr = notes.map((x) => x.fret).filter((f) => f > 0);
      if (fr.length > 1 && Math.max(...fr) - Math.min(...fr) > 4) continue;
      out.push({ notes, inv, bass: fb, lo: Math.min(...notes.map((x) => x.fret)), hi: Math.max(...notes.map((x) => x.fret)) });
    }
  });
  return out;
}
// the chord scale: I to vii and the octave I, then back down, each chord held for two beats (four counts)
function chordScale(id, pc, n, opts, win) {
  const mode = opts?.mode || 'pos', vkey = opts?.[n === 3 ? 'tri' : 'sev'];
  const V = CS_VOICINGS[n].find((v) => v[0] === vkey) || CS_VOICINGS[n][0];
  const chords = scaleChords(id, n), seq = [...chords, chords[0]];
  let picks = [];
  if (mode === 'asc') {
    // root position up the neck: each chord the lowest grip at or above the last one's bass, from I; if I sits too
    // high for a whole octave to fit, start on the degree whose grip is lowest on the neck
    const rp = (ch) => voicingsOf(ch, pc, V[2].slice(0, 1)).filter((x) => x.inv === 0).sort((a, b) => a.bass - b.bass);
    const climbFrom = (d0) => { const out = []; let last = -1; for (let k = 0; k <= 7; k++) { const ch = chords[(d0 + k) % 7]; const c = rp(ch).find((x) => x.bass >= last); if (!c) break; out.push({ ch, v: c }); last = c.bass + 1; } return out; };
    picks = climbFrom(0);
    if (picks.length < 8) { const low = chords.map((ch) => rp(ch)[0]?.bass ?? 99); picks = climbFrom(low.indexOf(Math.min(...low))); }
  } else {
    // in position: every chord inside the area (any inversion), each one moving as little as possible from the last
    const lo = win && !win.whole ? win.lo : 2, hi = win && !win.whole ? win.hi : 7;
    let prev = null;
    for (const ch of seq) {
      const cs = voicingsOf(ch, pc, V[2]);
      const out = (x) => Math.max(0, lo - x.lo) + Math.max(0, x.hi - hi);
      const move = (x) => (prev ? x.notes.reduce((t, nn, i) => t + Math.abs(nn.fret - (prev.notes[i]?.fret ?? nn.fret)), 0) * 0.3 : Math.abs((x.lo + x.hi) / 2 - (lo + hi) / 2) * 0.2);
      const c = cs.sort((a, b) => out(a) * 3 + move(a) - (out(b) * 3 + move(b)))[0];
      if (!c) continue;
      picks.push({ ch, v: c }); prev = c;
    }
  }
  const grp = (p, dir) => tag([{ ...p.v.notes[0], both: p.v.notes, strum: true }, null, null, null], null, dir);
  const up = picks.map((p) => grp(p, 'up'));
  return up.concat(picks.slice(0, -1).reverse().map((p) => grp(p, 'down')));
}

export const PRACTICES = [
  { id: 'updown', cat: 'runs', name: 'Up and down', how: 'Start on the lowest note in the shape and play every note up to the highest one. Then turn round and play them all back down to the lowest note.', why: 'It teaches you the shape and the sound of the scale. Every other drill builds on it.',
    fits: () => true, gen: ({ P }) => upThenDown(P) },
  { id: 'rootroot', cat: 'runs', name: 'Root to root', how: 'Find the lowest root in the shape (a ringed dot). Play up the scale until you reach the highest root, then come back down to the lowest root. Leave out any notes below the first root or above the last.', why: 'You hear the scale come home at each end, so it sounds like a key and not just a pattern.',
    fits: () => true, gen: ({ P }) => { const r = rootIdx(P); if (r.length < 2) return upThenDown(P); return upThenDown(P.slice(r[0], r[r.length - 1] + 1)); } },
  { id: 'anywhere', cat: 'runs', name: 'Start anywhere', how: 'Begin on the start note shown below, not on the root. Play up to the highest note in the shape, then all the way down to the lowest note, then up again until you’re back on the start note. A new start note is picked each time you choose this drill.', why: 'It stops you relying on the root to find your place. Real lines start anywhere.',
    fits: () => true, gen: ({ P, seed }) => { const s = Math.floor(seed * (P.length - 2)) + 1; return [...chunk(P.slice(s), 8, 'up'), ...chunk([...P].reverse().slice(1), 8, 'down'), ...chunk(P.slice(1, s + 1), 8, 'up')]; } },
  { id: 'skip', cat: 'runs', name: 'String skipping', how: 'Play the scale two strings at a time, jumping over the string in between. Take the low E and D strings: play all the shape’s notes on the low E, low to high, then all its notes on the D string (skipping the A). Then the A and G strings, then D and B, then G and high E. Then come back down through the same pairs.', why: 'The jumps stop the scale sounding like a scale, and train your picking hand to cross strings cleanly.',
    fits: () => true, gen: ({ notes }) => { const on = (s) => notes.filter((n) => n.string === s).sort((a, b) => a.fret - b.fret); const up = [[6, 4], [5, 3], [4, 2], [3, 1]].map(([a, b]) => tag([...on(a), ...on(b)], `strings ${a} & ${b}`)).filter((g) => g.length); return updown(up); } },
  { id: 'g3', cat: 'seq', name: 'Groups of 3', how: 'Play three notes going up the scale. Then start again from the second of those notes and play three more. Keep moving the start up one note at a time until you reach the top of the shape. Coming down, do the mirror image: three notes down, start one note lower, three more.', why: 'It’s the classic sequence: it breaks up the straight run and builds control. In 8ths the groups cross the beat, which is good timing practice too.',
    fits: () => true, gen: ({ P }) => updown(slide(P, [0, 1, 2])) },
  { id: 'g4', cat: 'seq', name: 'Groups of 4', how: 'Play four notes going up the scale. Then start again from the second of those notes and play four more. Keep moving the start up one note at a time until you reach the top of the shape. Coming down, do the mirror image: four notes down, start one note lower, four more.', why: 'A staple of rock and fusion lines. In 16ths each group fills one beat.',
    fits: () => true, gen: ({ P }) => updown(slide(P, [0, 1, 2, 3])) },
  { id: 'thirds', cat: 'seq', name: 'In 3rds', how: 'Play a note, skip the next note of the scale, and play the one after it: that pair is a 3rd. Then move up one note and play the next pair. Carry on to the top of the shape, then come back down with each pair going downwards.', why: '3rds are what chords and most melodies are made of. This is the single most useful scale sequence.',
    fits: (id) => !isBebop(id), gen: ({ P }) => updown(slide(P, [0, 2])) },
  { id: 'thirdsAlt', cat: 'seq', name: '3rds, one up, one back', how: 'Play the scale in 3rds (a note, then the note two steps above it), but turn every second pair round so it goes down instead of up. The line zigzags: up a 3rd, down a 3rd, up a 3rd, down a 3rd, while it climbs one note at a time. Go to the top of the shape, then come back down the same way.', why: 'It sounds like a melody rather than an exercise, and trains you to change direction smoothly.',
    fits: (id) => sizeOf(id) >= 6 && !isBebop(id), gen: ({ P }) => updown(slide(P, [0, 2]).map((g, i) => (i % 2 ? [g[1], g[0]] : g))) },
  { id: 'fourths', cat: 'seq', name: 'In 4ths', how: 'Play a note, then the note three scale steps above it (skip two notes). Move up one note and play the next pair. Carry on to the top of the shape, then come back down with the pairs going downwards. Many 4ths are on the same fret on neighbouring strings: roll one finger across them.', why: '4ths give an open, modern sound (jazz, fusion), and train the finger roll.',
    fits: (id) => sizeOf(id) === 7, gen: ({ P }) => updown(slide(P, [0, 3])) },
  { id: 'sixths', cat: 'seq', name: 'In 6ths', how: 'Play a note, then the note five scale steps above it, usually a string or two over. Move up one note and play the next pair. Carry on to the top of the shape, then come back down with the pairs going downwards.', why: 'Wide, singing intervals: great for melodies, and for string-skipping technique.',
    fits: (id) => sizeOf(id) === 7, gen: ({ P }) => updown(slide(P, [0, 5])) },
  { id: 'cells', cat: 'seq', name: '1‑2‑3‑5 cells', how: 'A cell is four notes: a start note, the next two scale notes up, then skip one and play the next (in the scale’s numbers: 1 2 3 5). Play that cell from the lowest note of the shape. Then play the same cell starting one scale note higher (2 3 4 6), then higher again (3 4 5 7), and so on to the top of the shape. Then come back down, playing each cell downwards.', why: 'John Coltrane’s building block. It sounds melodic over almost any chord.',
    fits: (id) => sizeOf(id) === 7, gen: ({ P }) => updown(slide(P, [0, 1, 2, 4])) },
  { id: 'pedal', cat: 'seq', name: 'Pedal on the root', how: 'Keep coming back to the root. Play the root, then the next note up, then the root, then the note after that, and so on until you reach the top of the shape. Then come back down the same way.', why: 'Every note is heard against the root, so you hear exactly what each degree sounds like. It’s the quickest way to hear a mode’s character. Try it with the drone on.',
    fits: () => true, gen: ({ P }) => { const r = rootIdx(P)[0] ?? 0; const up = P.slice(r + 1).map((n) => tag([P[r], n], null, 'up')); return up.concat([...up].reverse().slice(1).map((g) => tag([...g], null, 'down'))); } },
  { id: 'home', cat: 'arp', name: 'Arpeggio of its chord', how: 'Play only the notes of the scale’s own chord (listed below) and leave the other notes out: just the 1, 3, 5 and 7 (or whatever its chord is). Go from the lowest chord tone in the shape to the highest, then back down. The neck dims the notes you skip.', why: 'These are the strongest, safest notes over the chord: the ones to land on when you improvise.',
    fits: () => true, gen: ({ P, chord }) => { return upThenDown(P.filter((n) => chord.includes(semi(n.iv)))); } },
  { id: 'inv', cat: 'arp', name: 'Its chord from every chord tone', how: 'Play the scale’s chord as an arpeggio (just its chord tones, listed below), but start it from a different chord tone each time. First from the root: 1 3 5 7 and on up to the next root, then back down. Then start from the 3rd: 3 5 7 1 up to the next 3rd, and back down. Then from the 5th, then from the 7th. Use the lowest one of each in the shape. If time is short, do the 3rd and 7th starts first: they’re the notes that define the chord.',
    why: 'Real lines rarely start on the root. Each starting note gives a different shape (the chord’s inversions), and the 3rd and 7th matter most: they are the notes that define the chord.',
    fits: () => true, gen: ({ P, chord }) => {
      const A = P.filter((n) => chord.includes(semi(n.iv))), k = new Set(A.map((n) => semi(n.iv))).size, out = [];
      for (const c of chord) {
        const i = A.findIndex((n) => semi(n.iv) === c);
        if (i < 0 || A.length - i < k) continue; // room for the inversion; the octave on top if the shape has it
        const up = A.slice(i, i + k + 1);
        out.push(tag(up, `from the ${T.prettyIv(A[i].iv)}`, 'up'), tag([...up].reverse().slice(1), null, 'down'));
      }
      return out;
    } },
  { id: 'triads', cat: 'arp', name: 'Triads on every note', how: 'Build a three-note chord on each note of the scale and play it one note at a time: the note, the note two steps above it, and the note two steps above that. Then do the same from the next note of the scale. Go to the top of the shape, then play the triads downwards.', why: 'It shows you every chord inside the scale, and joins scales to arpeggios.',
    fits: (id) => sizeOf(id) === 7 || id === 'whole-tone', gen: ({ P }) => updown(slide(P, [0, 2, 4])) },
  { id: 'triadsAlt', cat: 'arp', name: 'Triads, up one, down the next', how: 'The same triads, built on each note of the scale, but every second one is played downwards: the first triad from the bottom up, the next from its top note down, the next up again, and so on to the top of the shape and back.', why: 'The line keeps turning, so it sounds musical, and you practise changing direction.',
    fits: (id) => sizeOf(id) === 7 || id === 'whole-tone', gen: ({ P }) => updown(slide(P, [0, 2, 4]).map((g, i) => (i % 2 ? [...g].reverse() : g))) },
  { id: 'sevenths', cat: 'arp', name: '7th arpeggios on every note', how: 'Build a four-note chord on each note of the scale (every other note, four of them) and play it as an arpeggio. Then do the same from the next note of the scale. Go to the top of the shape, then play them downwards.', why: 'These are the 7th chords the scale contains. It’s the essential jazz drill.',
    fits: (id) => sizeOf(id) === 7, gen: ({ P }) => updown(slide(P, [0, 2, 4, 6])) },
  { id: 'ext', cat: 'arp', name: 'Extended arpeggio', how: 'Start on the lowest root and play every other note of the scale, climbing as high as the shape goes. Then come back down the same notes.', why: 'Stacking 3rds past the octave gives the 9, 11 and 13, so you hear the whole chord the scale implies.',
    fits: (id) => sizeOf(id) === 7, gen: ({ P }) => { const r = rootIdx(P)[0] ?? 0; const a = P.filter((_, i) => i >= r && (i - r) % 2 === 0); return [tag(a, null, 'up'), tag([...a].reverse().slice(1), null, 'down')]; } },
  { id: 'dimarps', cat: 'arp', name: '°7 arpeggios', how: 'In a diminished scale, every other note makes a diminished 7th chord. From each note, play every other note, four notes in all. Then do the same from the next note up. Go to the top of the shape, then come back down.', why: 'The diminished scale is two diminished 7th chords interlocked. This shows you both.',
    fits: isDim, gen: ({ P }) => updown(slide(P, [0, 2, 4, 6])) },
  { id: 'dimtriads', cat: 'arp', name: 'Its four major triads', how: 'Four major triads sit inside this scale, a minor 3rd (three frets) apart: listed below. As you climb the shape, whenever you reach one of their roots, play that triad as an arpeggio: root, 3rd, 5th. Then come back down.', why: 'Major triads are how players make the diminished scale sound like a melody rather than an exercise.',
    fits: isDim, gen: ({ P, rel }) => {
      const pcs = new Set(P.map(rel));
      const up = [];
      P.forEach((n, i) => {
        const x = rel(n);
        if (!pcs.has((x + 4) % 12) || !pcs.has((x + 7) % 12)) return;
        const a = P.slice(i + 1).find((m) => rel(m) === (x + 4) % 12 && m.midi - n.midi === 4);
        const b = P.slice(i + 1).find((m) => rel(m) === (x + 7) % 12 && m.midi - n.midi === 7);
        if (a && b) up.push([n, a, b]);
      });
      return updown(up);
    } },
  { id: 'into', cat: 'voc', name: 'Run into chord tones', how: 'Pick a chord tone to aim at and arrive on it on the beat. Say the target is the 5th: play the three scale notes just below it (2, 3, 4) as a run-up, then land on the 5 and hold it. Then aim at the next chord tone up, the 7th: play 4, 5, 6 and land on the 7. Carry on up through every chord tone in the shape. Coming back down, run into each chord tone from the three scale notes above it instead: 8, 7, 6 down into the 5, then 6, 5, 4 down into the 3, and so on. The chord tones are listed below. The rhythm (in 8ths): a rest on beat 1, the three run-up notes on the “and” of 1, beat 2 and the “and” of 2, and the chord tone on beat 3.', why: 'It teaches you to aim lines at chord tones so they land on strong beats: the core of soloing over changes.',
    fits: (id) => sizeOf(id) >= 6, gen: ({ P, chord }) => {
      const ct = (n) => chord.includes(semi(n.iv));
      const up = [], down = [];
      P.forEach((n, j) => { if (ct(n) && j >= 3) up.push(tag([null, P[j - 3], P[j - 2], P[j - 1], n, null, null, null], `into ${T.prettyIv(n.iv)}`, 'up')); });
      for (let j = P.length - 4; j >= 0; j--) if (ct(P[j])) down.push(tag([null, P[j + 3], P[j + 2], P[j + 1], P[j], null, null, null], `into ${T.prettyIv(P[j].iv)}`, 'down'));
      return up.concat(down);
    } },
  { id: 'enclose', cat: 'voc', name: 'Enclosures', how: 'Surround a chord tone before you land on it. Say the target is the 3rd: play the scale note just above it (the 4), then the note one fret below the 3rd (even if that note isn’t in the scale), then the 3rd itself. Above, below, land. Then do the same for the 5th (6, the fret below the 5, then 5), and the 7th, and every chord tone up the shape. Play it in 8ths so the chord tone falls on the beat.', why: 'It’s the bebop way of targeting a note: surrounding it makes the arrival sound deliberate.',
    fits: (id) => sizeOf(id) >= 7, gen: ({ P, chord, pc }) => {
      const out = [];
      P.forEach((n, j) => {
        if (!chord.includes(semi(n.iv)) || j === 0 || j === P.length - 1) return;
        const below = n.fret > 0 ? { string: n.string, fret: n.fret - 1, midi: n.midi - 1 } : null;
        if (!below) return;
        below.iv = null; below.chrom = CHROM[((below.midi - pc) % 12 + 12) % 12];
        out.push(tag([P[j + 1], below, n, null], `around ${T.prettyIv(n.iv)}`));
      });
      return out;
    } },
  { id: 'pents', cat: 'voc', name: 'Pentatonics inside it', how: 'This scale contains whole pentatonic scales (listed below): five of its notes that make a pentatonic on their own. Take the first one and play just its five notes up and down the shape, leaving the other notes out. Then do the same with the next one.', why: 'Pentatonic shapes are easy and melodic. Finding them inside a mode gives you instant vocabulary for it.',
    fits: (id) => sizeOf(id) === 7 && hiddenPents(id).length > 0, gen: ({ P, rel, id }) => {
      const out = [];
      for (const x of hiddenPents(id)) {
        const set = [0, 2, 4, 7, 9].map((o) => (x + o) % 12);
        const a = P.filter((n) => set.includes(rel(n)));
        const g = upThenDown(a); g[0].label = `minor pent. from the ${CHROM[(x + 9) % 12]}`; out.push(...g, [null, null]);
      }
      return out;
    } },
  { id: 'm3cells', cat: 'voc', name: 'Cells up in minor 3rds', how: 'Play four notes straight up the scale. Then move your starting note up two scale notes (three frets, a minor 3rd) and play the same four-note shape again. Keep moving up three frets at a time to the top of the shape, then come back down the same way. The shape never changes, because the scale repeats every three frets.', why: 'The diminished scale repeats every minor 3rd, so one small shape moved up and down covers all of it.',
    fits: isDim, gen: ({ P }) => updown(slide(P, [0, 1, 2, 3], 2)) },
  { id: 'bebopdown', cat: 'voc', name: 'Bebop descent', how: 'Start on a chord tone, on the beat, and play eight notes straight down the scale in 8ths, passing note included. Because the scale has eight notes, the chord tones keep landing on the beats as you go down. Do this from each chord tone in the shape, starting from the highest one and working down.', why: 'The extra passing note makes the chord tones land on the beats as you come down: the sound of bebop lines.',
    fits: isBebop, gen: ({ P, chord }) => {
      const out = [];
      for (let j = P.length - 1; j >= 0; j--) {
        if (!chord.includes(semi(P[j].iv))) continue;
        const run = []; for (let k = j; k >= 0 && run.length < 8; k--) run.push(P[k]);
        if (run.length === 8) out.push(tag(run, `from ${T.prettyIv(P[j].iv)}`, 'down'));
      }
      return out;
    } },
  { id: 'outin', cat: 'seq', name: 'Outside in (contrary motion)', how: 'Two lines moving towards each other. Play the lowest root in the shape, then the root an octave up, then the next note up from the bottom, then the next note down from the top, and so on: low, high, low, high, closing in until the two lines meet in the middle. Then go back out the same way until you’re on the two roots again.', why: 'Contrary motion: one line climbs while the other falls. It breaks the habit of running up and down, and trains big, controlled leaps across the strings.',
    fits: (id) => sizeOf(id) >= 5, gen: ({ P }) => {
      const sp = octaveSpan(P); if (!sp) return [];
      let [i, j] = sp; const seq = [];
      while (i < j) { seq.push(P[i], P[j]); i++; j--; }
      if (i === j) seq.push(P[i]);
      return [...chunk(seq, 8, 'in'), ...chunk([...seq].reverse(), 8, 'out')];
    } },
  { id: 'inout', cat: 'seq', name: 'Inside out (contrary motion)', how: 'Start on a root in the middle of the shape. Play the note above it, then the note below it, then two above, then two below, fanning out further each time, until you reach the top and bottom of the shape. Then fan back in to the root.', why: 'The same contrary motion from the other end: the line spreads out from home, so every note is heard against where you started.',
    fits: () => true, gen: ({ P }) => {
      const r = rootIdx(P); if (!r.length) return [];
      const mid = r.sort((a, b) => Math.abs(a - P.length / 2) - Math.abs(b - P.length / 2))[0];
      const seq = [P[mid]];
      for (let k = 1; mid + k < P.length || mid - k >= 0; k++) { if (P[mid + k]) seq.push(P[mid + k]); if (P[mid - k]) seq.push(P[mid - k]); }
      return [...chunk(seq, 8, 'out'), ...chunk([...seq].reverse(), 8, 'in')];
    } },
  { id: 'pedaltop', cat: 'seq', name: 'Pedal on top', how: 'The pedal drill turned upside down. Keep coming back to the highest root in the shape: play it, then the note below it, then the root again, then the next note down, and so on down to the bottom of the shape. Then climb back up the same way.', why: 'It’s the Bach and neoclassical sound (Malmsteen, Van Halen): the top note holds still while the line moves underneath it. Great for picking across strings.',
    fits: () => true, gen: ({ P }) => {
      const r = rootIdx(P); const t = r.length ? r[r.length - 1] : P.length - 1;
      const down = P.slice(0, t).reverse().map((n) => tag([P[t], n], null, 'down'));
      return down.concat([...down].reverse().slice(1).map((g) => tag([...g], null, 'up')));
    } },
  { id: 'onestring', cat: 'climb', sections: true, name: 'Along one string', how: 'Play the scale on a single string. Start on the lowest note of the shape on the low E string and climb the scale up that string for an octave, sliding or shifting your hand, then come back down. Do the same on each string in turn.', why: 'Shapes keep you in one place; one string shows you the scale as a line of steps along the neck, the way a sitar or a singer thinks of it (McLaughlin practises this way). It joins up the positions.',
    fits: () => true, gen: ({ P, notes, rel, id, win }) => {
      const ivOf = (m) => ivsOf(id).find((iv) => semi(iv) === rel({ midi: m }));
      if (!win) { const sp = octaveSpan(P); if (!sp) return upThenDown(P); return upThenDown(P.slice(sp[0], sp[1] + 1)); }
      const out = [];
      for (let s = 6; s >= 1; s--) {
        const here = notes.filter((n) => n.string === s).sort((a, b) => a.fret - b.fret);
        if (!here.length) continue;
        // an octave up the string from the shape's lowest note on it; high on the neck, an octave down to its highest
        const along = (f0, d) => { const run = []; for (let f = f0; f >= 0 && f <= 19 && run.length <= sizeOf(id); f += d) { const m = F.OPEN[s] + f; if (ivOf(m)) run.push({ string: s, fret: f, midi: m, iv: ivOf(m) }); } return run.length > sizeOf(id) ? run : null; };
        let run = null;
        for (const n of here) { run = along(n.fret, 1); if (run) break; }
        if (!run) for (const n of [...here].reverse()) { const d = along(n.fret, -1); if (d) { run = d.reverse(); break; } }
        if (!run) continue;
        out.push(tag(run, `string ${s}`, 'up'), tag([...run].reverse().slice(1), null, 'down'));
      }
      return out;
    } },
  { id: 'dbl3', cat: 'two', name: '3rds together', how: 'Play each 3rd of the scale as a two-note chord: a note and the note two steps above it, struck together, usually on neighbouring strings. Move up one note and play the next 3rd. Go to the top of the shape and back down. Let each pair ring.', why: 'Harmonised 3rds are the sweetest double stops: the sound of R&B and soul rhythm fills (Hendrix, Curtis Mayfield), and the start of chord-melody playing.',
    fits: (id) => sizeOf(id) === 7, gen: ({ P, win }) => together(slide(P, [0, 2]), win, 1) },
  { id: 'dbl6', cat: 'two', name: '6ths together', how: 'Play each 6th of the scale as a two-note chord: a note and the note five steps above it, struck together with one string between them (pick the low note and pluck the high one with a finger, or mute the middle string). Move up one note and play the next 6th. Go to the top of the shape and back down.', why: 'The classic soul, country and Motown double stop (Steve Cropper, Curtis Mayfield, Jimi on “Little Wing”). 6ths sound full and sweet, and slide easily from one to the next.',
    fits: (id) => sizeOf(id) === 7, gen: ({ P, win }) => together(slide(P, [0, 5]), win, 2) },
  { id: 'dbl4', cat: 'two', name: '4ths together', how: 'Play each 4th of the scale as a two-note chord on neighbouring strings, struck together: a note and the note three steps above it. Most are one finger barring two strings at the same fret. Move up one note and play the next. Go to the top of the shape and back down.', why: 'Open, modern and modal: the quartal sound of McCoy Tyner and modal jazz, and of a lot of rock riffs. One finger across two strings makes them quick to move.',
    fits: (id) => sizeOf(id) === 7, gen: ({ P, win }) => together(slide(P, [0, 3]), win, 1) },
  { id: 'oct', cat: 'two', name: 'Octaves', how: 'Play each note of the scale with its octave above it, struck together, with one string between them: first finger on the low note, third or fourth on the high one, the middle string muted by the first finger. Climb the scale in octaves to the top of the shape and back down.', why: 'Wes Montgomery’s octaves: a fat, singing melody sound, and the quickest way to see the same note in two places on the neck.',
    fits: () => true, gen: ({ P, win }) => together(P.map((n) => [n, P.find((m) => m.midi === n.midi + 12)]).filter(([, b]) => b), win, 2) },
  { id: 'droned', cat: 'two', name: 'Each note against the root', how: 'Hold the root on a low string and keep it ringing. With it, strike each scale note above it on a higher string, both together: root and 2, root and 3, root and 4, and so on up to the octave. Listen to each pair before moving on. Then come back down.', why: 'Every interval heard as a sound against home: the 2 rubs, the 3 is sweet, the colour note jumps out. It’s how Indian and Celtic players (and McLaughlin) hear a mode, and the start of playing over an open-string drone.',
    fits: () => true, gen: ({ P, win }) => { const sp = octaveSpan(P); if (!sp) return []; const [i, j] = sp; return together(P.slice(i + 1, j + 1).map((n) => [P[i], n]), win, 1); } },
  { id: 'wedge', cat: 'two', name: 'Contrary motion together', how: 'Two voices that move in opposite directions, struck together. Start with the root and the root an octave above it. Then move the low voice up one scale note and the high voice down one: 2 with 7. Then 3 with 6, then 4 with 5, until they’re a step apart. Then open back out to the octave.', why: 'The two-voice wedge: the basis of counterpoint and of Bach on the guitar. You hear every interval in the scale shrink from an octave to a step, and your hand learns to move two fingers in opposite directions.',
    fits: (id) => sizeOf(id) >= 5, gen: ({ P, win }) => { const sp = octaveSpan(P); if (!sp) return []; let [i, j] = sp; const pairs = []; while (i < j) { pairs.push([P[i], P[j]]); i++; j--; } return together(pairs, win, 2); } },
  { id: 'c3nps', cat: 'climb', name: 'Diagonal: 3 notes per string', how: 'Start on the lowest root on the low E string. Play three notes of the scale on each string (four for an eight-note scale), then move to the next string up and carry on from the next note. Each string starts a little higher up the neck, so the scale climbs diagonally for two or three octaves. At the top, come back down the same way.', why: 'The standard way to cover the neck in one sweep: even picking (three notes a string), long fast runs, and it ties the positions together. Shred, fusion and Paul Gilbert’s whole style.',
    fits: (id) => sizeOf(id) >= 5, gen: ({ P, id, rel, win }) => { if (!win) return upThenDown(twoOct(P)); const S = scaleMidis(id, rel); return climbUpDown(perString(S.slice(lowRoot(S)), sizeOf(id) >= 8 ? 4 : 3)); } },
  { id: 'coct', cat: 'climb', name: 'Three octaves, shifting each octave', how: 'Play the first octave from the root on the low E string in one position. At the octave, shift up so the next root sits on the D string and play the second octave there. Shift again so the third root sits on the B string, and finish the third octave. Come back down the same way, shifting back at each root.', why: 'The classical way (Segovia’s scales): you change position at a fixed, musical place, the root, instead of wherever you run out of fingers. You learn exactly where each octave lives.',
    fits: (id) => sizeOf(id) >= 5, gen: ({ P, id, rel, win }) => {
      if (!win) return upThenDown(twoOct(P));
      const S = scaleMidis(id, rel), r = lowRoot(S), out = [];
      for (let k = 0; k < 3; k++) {
        const s0 = [6, 4, 2][k], root = S[r] && S[r].midi + 12 * k, a = root - F.OPEN[s0];
        const seg = S.filter((x) => x.midi >= root && x.midi < root + 12 + (k === 2 ? 1 : 0));
        let cs = s0;
        for (const x of seg) { while (cs > 1 && x.midi - F.OPEN[cs] > a + 4) cs--; const f = x.midi - F.OPEN[cs]; if (f >= 0 && f <= 19) out.push({ ...x, string: cs, fret: f }); }
      }
      return [...chunk(out, 8, 'up'), ...chunk([...out].reverse().slice(1), 8, 'down')];
    } },
  { id: 'cboxes', cat: 'climb', name: 'Shape to shape, snaking up', how: 'Play the scale up the lowest CAGED shape on the neck, then shift up into the next shape and play it down, then the next one up, and so on: up, down, up, down, through all five shapes to the top of the neck. Then snake back down the same way.', why: 'It joins the five shapes into one neck. Most players know the shapes as separate boxes; this is the drill that stops you getting stuck in one.',
    fits: () => true, gen: ({ P, id, pc, win }) => {
      if (!win) return upThenDown(P.slice(0, 15));
      const L = positions(id, pc, 'caged').list;
      const up = L.flatMap((a, i) => { const g = chunk(i % 2 ? [...a.path].reverse() : a.path, 8, i % 2 ? 'down' : 'up'); g[0].label = a.title; return g; });
      const down = [...L].reverse().flatMap((a, i) => { const g = chunk(i % 2 ? a.path : [...a.path].reverse(), 8, i % 2 ? 'up' : 'down'); g[0].label = a.title; return g; });
      return up.concat(down);
    } },
  { id: 'carp', cat: 'climb', name: 'Arpeggio diagonal', how: 'The scale’s own chord (its arpeggio), two notes on each string, from the lowest root on the low E string. Each string starts a little higher, so the arpeggio climbs the neck diagonally. At the top, come back down the same way.', why: 'Arpeggios across the neck rather than in one box: the sound of fusion and neoclassical sweeps, and the chord tones you’ll aim for anywhere on the neck.',
    fits: () => true, gen: ({ P, id, rel, chord, win }) => { if (!win) return upThenDown(twoOct(P).filter((n) => chord.includes(semi(n.iv)))); const S = scaleMidis(id, rel).filter((x) => chord.includes(semi(x.iv))); return climbUpDown(perString(S.slice(lowRoot(S)), 2)); } },
  { id: 'cpair', cat: 'climb', sections: true, name: 'Two strings, up the neck', how: 'Use just two neighbouring strings. From the lowest root on the lower string, play three notes of the scale on it and the next three on the higher string. Then start again one scale note higher (a little further up the neck) and play the next six the same way, and so on, climbing the neck one note at a time. Come back down the same way. Then do it on the next pair of strings.', why: 'Horizontal playing: you travel along the neck instead of across it. It’s how blues and rock players move between positions (Hendrix, Gilmour), and it shows the scale as one long line rather than a box.',
    fits: (id) => sizeOf(id) >= 5, gen: ({ P, id, rel, win }) => {
      if (!win) return slide(twoOct(P), [0, 1, 2, 3, 4, 5]).slice(0, 2);
      const S = scaleMidis(id, rel), out = [];
      for (const [a, b] of [[6, 5], [4, 3], [2, 1]]) {
        const start = S.findIndex((x) => semi(x.iv) === 0 && x.midi - F.OPEN[a] >= 0 && x.midi - F.OPEN[a] <= 7);
        if (start < 0) continue;
        const up = [];
        for (let i = start; i + 5 < S.length; i++) {
          const g = S.slice(i, i + 6).map((x, k) => { const s = k < 3 ? a : b; return { ...x, string: s, fret: x.midi - F.OPEN[s] }; });
          if (g.some((n) => n.fret < 0)) continue;
          if (Math.max(...g.map((n) => n.fret)) > 17) break;
          up.push(tag(g, null, 'up'));
        }
        if (!up.length) continue;
        up[0].label = `strings ${a} & ${b}`;
        out.push(...up, ...[...up].reverse().map((g) => tag([...g].reverse(), null, 'down')));
      }
      return out;
    } },
  { id: 'cdbl3', cat: 'climb', name: '3rds up the neck (strings 2 & 1)', how: 'On the top two strings only, play each 3rd of the scale as a two-note chord (struck together), starting near the nut and moving up one scale note at a time, all the way up the neck. Then come back down.', why: 'The soul and R&B fill (Curtis Mayfield, Hendrix’s “Little Wing”), and the clearest way to see how the scale’s 3rds move along the neck.',
    fits: (id) => sizeOf(id) === 7, gen: ({ P, id, rel, win }) => (win ? ladder(scaleMidis(id, rel), [0, 2], [2, 1]) : together(slide(P, [0, 2]), null, 1)) },
  { id: 'cdbl6', cat: 'climb', name: '6ths up the neck (strings 3 & 1)', how: 'On the G and high E strings, play each 6th of the scale as a two-note chord, struck together with the B string muted (or pick the low note and pluck the high one with a finger). Start near the nut and move up one scale note at a time to the top of the neck, then back.', why: 'The Motown, soul and country sound (Steve Cropper on “Soul Man”): 6ths sliding up and down one string pair. It’s one of the most used double-stop moves there is.',
    fits: (id) => sizeOf(id) === 7, gen: ({ P, id, rel, win }) => (win ? ladder(scaleMidis(id, rel), [0, 5], [3, 1]) : together(slide(P, [0, 5]), null, 2)) },
  { id: 'ctri', cat: 'climb', sections: true, name: 'Triads up the neck (strings 3‑2‑1)', how: 'On the top three strings, play the triad on each note of the scale as a chord, moving up the neck one scale note at a time: first with the root on the G string, then again with the 3rd on the bottom (1st inversion), then with the 5th on the bottom (2nd inversion). Each pass goes up the neck and back.', why: 'The harmonised scale on the top strings: the core of rhythm-guitar vocabulary (funk, reggae, indie) and of chord melody. You see every chord in the key in every inversion along the neck.',
    fits: (id) => sizeOf(id) === 7, gen: ({ P, id, rel, win }) => {
      if (!win) return slide(P, [0, 2, 4]).slice(0, 4).map((xs) => tag([{ ...xs[0], both: xs }, null], null, 'up'));
      const S = scaleMidis(id, rel), out = [];
      [[0, 2, 4, 'root position'], [2, 4, 7, '1st inversion'], [4, 7, 9, '2nd inversion']].forEach(([a, b, c, nm]) => { const g = ladder(S, [a, b, c], [3, 2, 1]); if (g[0]) g[0].label = nm; out.push(...g, [null, null]); });
      return out;
    } },
  { id: 'cs3', cat: 'chscale', name: 'Triads of the scale', how: 'Play the triad built on each note of the scale as a chord, in order: I, ii, iii, IV and so on up to the I an octave higher, then back down. Each chord is held for two beats. In position: every chord in the area you picked, in whichever inversion is nearest, so your hand barely moves. Ascending: every chord in root position on the same strings, climbing the neck.', why: 'The chord scale is the map of the key: every chord a song in this key can use, in order. Players learn it to know where each chord is, to hear the quality of each degree (major, minor, diminished), and as the source of every diatonic progression.',
    fits: (id) => sizeOf(id) === 7, gen: ({ P, id, pc, opts, win }) => (win ? chordScale(id, pc, 3, opts, win) : slide(P, [0, 2, 4]).slice(0, 4).map((xs) => tag([{ ...xs[0], both: xs }, null], null, 'up'))) },
  { id: 'cs7', cat: 'chscale', name: '7th chords of the scale', how: 'Play the 7th chord built on each note of the scale, in order, up to the octave and back: in a major key Imaj7, iim7, iiim7, IVmaj7, V7, vim7, viiø. Each is held for two beats. In position: every chord in the area, in the inversion nearest the last chord (good voice leading). Ascending: every chord in root position on the same strings, climbing the neck.', why: 'The jazz version of the chord scale: drop 2, drop 3 and shell voicings of every 7th chord in the key are the basic vocabulary of comping, and playing them in order teaches you both the grips and the sound of each degree.',
    fits: (id) => sizeOf(id) === 7, gen: ({ P, id, pc, opts, win }) => (win ? chordScale(id, pc, 4, opts, win) : slide(P, [0, 2, 4, 6]).slice(0, 4).map((xs) => tag([{ ...xs[0], both: xs }, null], null, 'up'))) },
];
export const PR = Object.fromEntries(PRACTICES.map((p) => [p.id, p]));

// how much each drill is worth in general, 1 to 5: what teachers put first (3rds, sequences, arpeggios of the chord,
// chord tones) above the niche ones (contrary motion, pedal on top)
const BASE = {
  updown: 4, rootroot: 3, anywhere: 3, skip: 3, onestring: 2,
  g3: 4, g4: 4, thirds: 5, thirdsAlt: 2, fourths: 3, sixths: 3, cells: 3, pedal: 3, outin: 2, inout: 2, pedaltop: 2,
  home: 4, inv: 4, triads: 4, triadsAlt: 3, sevenths: 4, ext: 3, dimarps: 3, dimtriads: 3,
  into: 4, enclose: 3, pents: 3, m3cells: 3, bebopdown: 3,
  dbl3: 2, dbl6: 2, dbl4: 2, oct: 2, droned: 2, wedge: 1,
  c3nps: 3, coct: 2, cboxes: 3, carp: 3, cpair: 2, cdbl3: 3, cdbl6: 3, ctri: 3, cs3: 3, cs7: 3,
};
// where received wisdom puts a drill higher or lower for one scale than the general rule would
const OVERRIDE = {
  ionian: { cs3: 5, cs7: 5, ctri: 4, cdbl6: 4, cdbl3: 4, c3nps: 4 },
  aeolian: { cs3: 4, cs7: 4, ctri: 4 },
  'harm-min': { cs7: 4, cs3: 4, pedaltop: 4, c3nps: 4 },
  'mel-min': { cs7: 4 },
  mixolydian: { cdbl6: 4, dbl6: 3, cdbl3: 4 },
  'min-pent': { cboxes: 5, skip: 4, cpair: 4, oct: 3 },
  'maj-pent': { cboxes: 5, cdbl6: 3 },
  blues: { cboxes: 5, cpair: 4 },
  dorian: { droned: 3, c3nps: 4 },
  phrygian: { droned: 3, pedaltop: 3 },
  lydian: { droned: 3 },
};
// a drill's stars for one scale: the scale's own best drills 4 or 5 (its first two get 5), drills that suit it one
// more than usual (up to 4), drills that don't particularly suit it one less, then the exceptions above
export function drillRating(id, pid) {
  if (OVERRIDE[id]?.[pid]) return OVERRIDE[id][pid];
  const base = BASE[pid] || 3, best = TIPS[id]?.best || [];
  const bi = best.indexOf(pid);
  if (bi >= 0) return bi < 2 ? 5 : Math.max(4, base);
  const su = suitsFor(pid);
  if (su === 'all') return base;
  if (su.includes(id)) return Math.max(base, Math.min(4, base + 1));
  return Math.max(1, base - 1);
}
export const drillStars = (id, pid) => { const r = drillRating(id, pid); return '★'.repeat(r) + '☆'.repeat(5 - r); };

// the drills for a scale, the highest rated first (in the menu order within a rating)
export function practicesFor(id) {
  return PRACTICES.filter((p) => p.fits(id)).map((p, i) => ({ p, r: drillRating(id, p.id), i })).sort((a, b) => b.r - a.r || a.i - b.i).map((x) => x.p);
}
export const isBest = (id, pid) => (TIPS[id]?.best || []).includes(pid);

// a pattern over an area: { groups, info }
export function pattern(pid, id, pc, area, seed = 0.5, opts = {}) {
  const P = area.path, rel = (n) => ((n.midi - pc) % 12 + 12) % 12;
  const chord = chordOf(id).map(semi);
  const groups = (PR[pid] || PR.updown).gen({ P, notes: area.notes, chord, rel, pc, id, seed, win: area.whole ? { ...area.win, whole: true } : area.win, opts }).filter((g) => g.some(Boolean));
  let info = '';
  if (pid === 'home') info = `Chord tones: ${chordOf(id).map(T.prettyIv).join(' ')}`;
  if (pid === 'pents') info = hiddenPents(id).map((x) => `minor pentatonic from the ${CHROM[(x + 9) % 12]} (= major from the ${CHROM[x]})`).join('; ');
  return { groups, info };
}
// a short example in this scale's degrees, counted up from the root (the {ex} in a description)
// a short example: the first groups of the drill played up from the root, as [{ lab, semis }] (null for a group gap).
// Above the octave, 2 4 6 read 9 11 13 and the root reads 8.
const EXN = { cs3: [4, 1], cs7: [4, 1], c3nps: [1, 9], coct: [1, 8], cboxes: [1, 8], carp: [1, 7], cpair: [1, 8], cdbl3: [4, 1], cdbl6: [4, 1], ctri: [4, 1], outin: [1, 8], inout: [1, 8], pedaltop: [3, 2], onestring: [1, 9], dbl3: [4, 1], dbl6: [4, 1], dbl4: [4, 1], oct: [4, 1], droned: [4, 1], wedge: [4, 1], inv: [4, 5], updown: [1, 9], rootroot: [1, 9], home: [1, 5], ext: [1, 7], bebopdown: [1, 8], pents: [1, 6], into: [2, 8], enclose: [3, 4], dimtriads: [2, 3] };
export function example(pid, id) {
  if (pid === 'skip' || pid === 'anywhere') return null;
  const ivs = ivsOf(id), P = [];
  for (let o = 0; o < 3; o++) for (const iv of ivs) P.push({ iv, midi: 60 + semi(iv) + 12 * o, string: 1, fret: 5 });
  const lab = (n) => {
    if (n.chrom) return n.chrom;
    if (n.midi < 72) return T.prettyIv(n.iv);
    const d = Number(n.iv.replace(/[^0-9]/g, ''));
    if (d >= 8) return T.prettyIv(n.iv);
    return T.prettyIv([1, 2, 4, 6].includes(d) ? n.iv.replace(/[0-9]+/, String(d + 7)) : n.iv);
  };
  let groups = PR[pid].gen({ P, notes: [], chord: chordOf(id).map(semi), rel: (n) => semi(n.iv), pc: 0, id, seed: 0 }).filter((g) => g.some(Boolean));
  // the bebop descent from the root an octave up, named plainly (8 7 ♭7 6 …)
  if (pid === 'bebopdown') return [groups.find((g) => g[0].midi === 72).map((n) => ({ lab: n.midi === 72 ? '8' : T.prettyIv(F.simpleIv(n.iv)), semis: (n.midi - 60) % 12, iv: n.iv }))];
  const [ng, nn] = EXN[pid] || [3, 8];
  return groups.slice(0, ng).map((g) => g.filter(Boolean).slice(0, nn).map((n) => (n.both ? { lab: n.both.map((x, i) => (i && x.midi - n.both[0].midi >= 12 && x.midi < 84 && !/^(8|9|1[0-4])$/.test(x.iv.replace(/[b#]/g, '')) ? T.prettyIv(x.iv).replace(/\d+/, (d) => String(Number(d) + 7)) : lab(x))).join('+'), semis: (((n.midi - 60) % 12) + 12) % 12, iv: n.iv, ivs: n.both.map((x) => x.iv) } : { lab: lab(n), semis: (((n.midi - 60) % 12) + 12) % 12, iv: n.chrom ? n.chrom.replace('♭', 'b').replace('♯', '#') : n.iv })));
}
// the degrees of the first few groups, as text
export function preview(groups, n = 4) {
  const lab = (x) => (x ? (x.both ? x.both.map((y) => T.prettyIv(y.iv)).join('+') : x.chrom ? `(${x.chrom})` : T.prettyIv(x.iv)) : '–');
  return groups.slice(0, n).map((g) => g.map(lab).join(' ').replace(/^– | –( –)*$/g, '')).join(' · ') + (groups.length > n ? ' …' : '');
}

// game mode's extra twists: a constraint on how to play the drill
export const TWISTS = [
  'Say each degree out loud as you play it.',
  'Play it in triplets.',
  'Play it in 16ths, then half time.',
  'Start from the top: descend first.',
  'Legato: pick only the first note on each string.',
  'Accent every third note.',
  'Don’t look at the neck.',
  'Play it twice: once loud, once as quietly as you can.',
  'Swing the 8ths.',
  'Leave a beat of rest after every group.',
  'Sing each note before you play it.',
  'Economy picking: sweep across each string change.',
];

// which scales each drill suits, as a teacher would say it: extra scales on top of the ones whose best drills list it
// (TIPS[id].best), and why. 'all' means any scale.
export const SUITS = {
  updown: ['all', 'Any scale: it’s the first thing to do with a new scale or shape.'],
  rootroot: ['all', 'Any scale you’re still learning: starting and ending on the root keeps home in your ear.'],
  anywhere: ['all', 'Any scale once the shape is under your fingers: it stops you always starting on the root.'],
  skip: [[], 'Pentatonics above all: with two notes per string, skipping strings comes naturally and sounds wide and open.'],
  g3: [[], 'Seven-note scales and pentatonics. It’s the classic rock and metal sequence, so it suits the darker minors: Phrygian, harmonic minor, Phrygian dominant.'],
  g4: [[], 'The standard sequence for Ionian (the major scale), Mixolydian and the pentatonics. In the diminished scales it outlines their repeating shape.'],
  thirds: [['mixolydian', 'lydian', 'lyd-dom'], 'Any seven-note scale: 3rds are how its chords are built, so this is where the harmony lives. In a pentatonic the “3rds” are wider and more open.'],
  thirdsAlt: [['ionian', 'dorian', 'mixolydian', 'aeolian', 'mel-min', 'harm-min'], 'The same scales as plain 3rds: the seven modes of the major scale (Ionian, Dorian, Mixolydian…), melodic minor and harmonic minor. The zigzag sounds more like a melody.'],
  fourths: [['min-pent', 'maj-pent', 'dorian', 'mixolydian', 'lydian', 'dom-pent'], 'Modal scales and pentatonics: 4ths give the open, modern quartal sound of modal jazz (McCoy Tyner), and they sit across the strings at the same fret.'],
  sixths: [['ionian', 'mixolydian', 'maj-pent', 'dorian', 'aeolian', 'harm-min'], 'Above all Ionian (the major scale), Mixolydian and the major pentatonic: in those, 6ths are the sweet two-note double stops of soul, country and Motown (Steve Cropper, Curtis Mayfield). In Dorian and Aeolian they work the same way over minor chords, and in harmonic minor they sound classical. In the altered and diminished scales the 6ths come out uneven and less tuneful.'],
  cells: [['dorian', 'lyd-dom'], 'The jazz scales, melodic minor and its modes most of all: 1‑2‑3‑5 cells from each degree are the Coltrane sound, and in the altered scale they spell out the tensions.'],
  pedal: [[], 'The modes with one special note (Dorian’s 6, Lydian’s ♯4, Phrygian’s ♭2): against the held root you hear exactly what that note does.'],
  home: [[], 'Scales whose own chord is unusual (7♯5, maj7♯5, m6, 9): learn the chord inside the scale before running it.'],
  inv: [[], 'Scales you play over one chord, above all the ii–V–I scales: knowing the chord from every tone is how you land on chord tones.'],
  triads: [[], 'Seven-note scales whose triads are the sound: Phrygian (i and ♭II), harmonic minor, whole tone (augmented triads), melodic minor.'],
  triadsAlt: [[], 'The Lydian family: the triads on 1 and 2 (C and D in C Lydian) are the triad pair that spells the whole mode.'],
  sevenths: [[], 'Seven-note scales in jazz: they give every chord of the key, so you learn the harmony with the scale.'],
  ext: [[], 'Lydian and the melodic minor modes: the extended arpeggio runs up through the 9, ♯11 and 13 that make their sound.'],
  dimarps: [[], 'The two diminished scales: each is two °7 arpeggios a step apart.'],
  dimtriads: [[], 'The diminished scales: four major triads a minor 3rd apart, the bright way into a symmetrical scale.'],
  into: [[], 'Bebop, dominant and minor ii–V scales: approaching chord tones from a step away is how jazz lines land.'],
  enclose: [[], 'Bebop and dominant scales: enclosures surround a chord tone from above and below, the core bebop move.'],
  pents: [[], 'Dorian, Lydian, Aeolian and altered: each hides two or three pentatonics, which sound more modern than the scale run straight.'],
  m3cells: [[], 'The diminished scales: they repeat every minor 3rd, so one cell moved up three frets stays in the scale.'],
  outin: [['ionian', 'dorian', 'mixolydian', 'aeolian', 'min-pent', 'maj-pent', 'harm-min', 'mel-min'], 'Any scale you know well, the everyday ones first: the major modes, the pentatonics, harmonic and melodic minor. Pentatonics make the leaps bigger and harder.'],
  inout: [['ionian', 'dorian', 'mixolydian', 'aeolian', 'min-pent', 'maj-pent', 'blues'], 'The everyday scales: hearing each note step away from home matters most in the ones you use most.'],
  pedaltop: [['aeolian', 'harm-min', 'phryg-dom', 'phrygian', 'ionian'], 'Harmonic minor and natural minor above all: the neoclassical sound (Bach, Malmsteen). Phrygian dominant for the darker metal version.'],
  onestring: [['ionian', 'dorian', 'mixolydian', 'aeolian', 'phrygian', 'lydian', 'min-pent', 'maj-pent'], 'The major modes and the pentatonics first: on one string you see each mode’s pattern of whole and half steps, which is what makes it that mode.'],
  dbl3: [['ionian', 'mixolydian', 'dorian', 'aeolian', 'harm-min'], 'Ionian (the major scale) and Mixolydian above all: harmonised 3rds there are soul and R&B. Dorian and Aeolian for minor tunes, harmonic minor for a classical sound.'],
  dbl6: [['ionian', 'mixolydian', 'dorian', 'aeolian', 'harm-min'], 'Ionian (the major scale) and Mixolydian above all: soul, country and Motown. Dorian and Aeolian in minor keys, harmonic minor for a classical, Spanish sound.'],
  dbl4: [['dorian', 'mixolydian', 'aeolian', 'lydian', 'ionian'], 'Dorian and Mixolydian first: stacked 4ths are the modal-jazz and funk sound. Lydian gives one bright ♯4 in the mix.'],
  oct: [['ionian', 'dorian', 'mixolydian', 'min-pent', 'maj-pent', 'blues'], 'The scales you play melodies in: major, Dorian, Mixolydian and the pentatonics. Octaves on a pentatonic or blues scale are pure Wes Montgomery.'],
  droned: [['dorian', 'phrygian', 'lydian', 'mixolydian', 'aeolian', 'phryg-dom', 'harm-min'], 'The modes, above all the ones with one special note (Dorian’s 6, Lydian’s ♯4, Phrygian’s ♭2): against the root you hear exactly what makes each mode itself.'],
  wedge: [['ionian', 'aeolian', 'harm-min', 'dorian'], 'Ionian (the major scale), natural and harmonic minor: the scales Bach and classical counterpoint use.'],
  c3nps: [['ionian', 'dorian', 'mixolydian', 'aeolian', 'phrygian', 'lydian', 'harm-min', 'mel-min', 'min-pent', 'dim-hw'], 'Seven-note scales above all (that’s where three a string is the norm); on a pentatonic it’s the wide Eric Johnson diagonal, and on the diminished scales four a string makes a neat repeating pattern.'],
  coct: [['ionian', 'aeolian', 'harm-min', 'mel-min', 'dorian', 'mixolydian'], 'The major and minor scales first: three-octave scales with shifts are the classical technique, and they’re practised on the major and minor keys.'],
  cboxes: [['min-pent', 'maj-pent', 'blues', 'ionian', 'dorian', 'mixolydian', 'aeolian'], 'The minor and major pentatonics above all (the five boxes everyone learns), then the major modes.'],
  carp: [['ionian', 'dorian', 'mixolydian', 'aeolian', 'harm-min', 'mel-min', 'lydian', 'altered'], 'The scales whose chord you’ll meet most: maj7, m7, 7, and the minor key’s chord in harmonic and melodic minor.'],
  cpair: [['min-pent', 'blues', 'maj-pent', 'ionian', 'dorian', 'mixolydian', 'aeolian'], 'The pentatonics and blues scale above all: two-string runs up the neck are blues and rock vocabulary. Then the major modes.'],
  cdbl3: [['ionian', 'mixolydian', 'dorian', 'aeolian'], 'Ionian (the major scale) and Mixolydian above all, Dorian and Aeolian for minor keys: the soul and R&B sound.'],
  cdbl6: [['ionian', 'mixolydian', 'dorian', 'aeolian', 'harm-min'], 'Ionian (the major scale) and Mixolydian above all, Dorian and Aeolian in minor keys, harmonic minor for a Spanish sound.'],
  ctri: [['ionian', 'dorian', 'mixolydian', 'aeolian', 'harm-min', 'mel-min'], 'Ionian (the major scale) first: the diatonic triads up the neck are the basic map of a key. Then the minor scales.'],
  cs3: [['ionian', 'aeolian', 'harm-min', 'mel-min', 'dorian', 'mixolydian'], 'Ionian (the major scale) first, then natural, harmonic and melodic minor: these are the keys songs are written in. A mode’s chord scale is its parent key’s chords from another starting point.'],
  cs7: [['ionian', 'aeolian', 'harm-min', 'mel-min', 'dorian'], 'Ionian (the major scale) above all: Imaj7 iim7 iiim7 IVmaj7 V7 vim7 viiø is the jazz map of a key. Then harmonic and melodic minor, where the minor-key ii–V–i chords come from.'],
  bebopdown: [[], 'The three bebop scales: descending from a chord tone on the beat, the chord tones keep landing on the beat.'],
};
// the scales a drill suits, in menu order (or 'all')
export function suitsFor(pid) {
  const s = SUITS[pid];
  if (s && s[0] === 'all') return 'all';
  const ids = new Set([...(s ? s[0] : []), ...ORDER.filter((id) => isBest(id, pid))]);
  return ORDER.filter((id) => ids.has(id));
}
