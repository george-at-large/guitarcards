// The harmony brain: given every chord so far, the reasonable next chords, each with a weight and the reasons for it.
// Not a plain Markov chain: the last chord gives the basic moves, and then the longer view adjusts them —
//   the phrase (four or eight bars, a cadence due at the end), a debt left open (a deceptive cadence still owes home),
//   a known progression in progress (the longest run of recent chords that matches one), a colour you're already in
//   (borrowed chords come in groups), and freshness (no ping-pong, no wearing one chord out).
// Every adjustment is a sentence, so a branch can always say why it's there. Radio samples from these; Explore shows them.
import { VOCAB, BY, PATTERNS } from './vocab.js';

export const PHRASE = 8;
const DOMS = ['V7', 'V7sus4', 'V7b9', 'V7alt', 'V/7', 'IV/5'];

// ---------- cadences ----------
export function cadenceOf(mode, a, b) {
  const A = BY[mode][a], B = BY[mode][b];
  if (!A || !B) return null;
  if (B.home && !A.home) {
    if (DOMS.includes(a)) return { name: 'Authentic cadence', say: 'authentic cadence' };
    if (a === 'bII7') return { name: 'Tritone-sub cadence', say: 'tritone sub' };
    if (a === 'bVII7' || a === 'bVI7') return { name: 'Backdoor cadence', say: 'backdoor cadence' };
    if (a === 'viio7' || a === 'viih7') return { name: 'Leading-tone cadence', say: 'authentic cadence' };
    if (a === 'bVII') return mode === 'major' ? { name: 'Mixolydian cadence', say: 'mixolydian cadence' } : { name: 'Aeolian cadence', say: 'aeolian cadence' };
    if (a === 'iv' && mode === 'major') return { name: 'Minor plagal cadence', say: 'minor plagal' };
    if (['IV', 'IV7', 'iv'].includes(a)) return { name: 'Plagal cadence', say: 'plagal cadence' };
    if (a === 'bII') return { name: 'Phrygian cadence', say: 'phrygian cadence' };
    if (a === 'v') return { name: 'Modal cadence', say: 'modal cadence' };
    if (a === 'bVI') return { name: 'Borrowed plagal cadence', say: 'plagal cadence' };
    return null;
  }
  if (A.fn === 'D' && (mode === 'major' ? ['vi', 'bVI'] : ['bVI']).includes(b) && (DOMS.includes(a) || a === 'viio7')) return { name: 'Deceptive cadence', say: 'a deceptive cadence', deceptive: true };
  return null;
}

// ---------- the long view: walk the trail ----------
export function analyse(mode, trail) {
  let bar = 0, phrase = 0, owed = false, since = 0;
  const marks = [];
  trail.forEach((id, i) => {
    bar++;
    const ch = BY[mode][id];
    const cad = i ? cadenceOf(mode, trail[i - 1], id) : null;
    since = ch.home ? 0 : since + 1;
    if (cad?.deceptive) owed = true;
    else if (cad) owed = false;
    const end = !!(cad && !cad.deceptive && bar >= 4);
    marks.push({ bar, phrase, cad, end });
    if (end) { phrase++; bar = 0; }
  });
  return { marks, bar, phrase, owed, since, nextBar: bar + 1 };
}

// ---------- known progressions ----------
// the best run of the trail (and then cand) that matches a known progression: { name, k (chords matched before cand), seq, len }
function matches(mode, trail, cand) {
  let best = null;
  for (const [name, seq, loop] of PATTERNS[mode]) {
    const S = loop ? seq.concat(seq) : seq;
    for (let j = 1; j < S.length; j++) {
      if (cand != null && S[j] !== cand) continue;
      let k = 0;
      while (k < j && k < trail.length && S[j - 1 - k] === trail[trail.length - 1 - k]) k++;
      if (k < (cand != null ? 2 : 2)) continue;
      if (!best || k > best.k) best = { name, k, seq: S.slice(j - k, j + 1), next: S[j], len: seq.length, loop: !!loop };
    }
  }
  return best;
}
export const patternNow = (mode, trail) => matches(mode, trail, null);

// ---------- the branches ----------
const catFactor = (cat, adv) => ({ dia: 1, mi: 0.15 + 1.3 * adv, sec: 0.2 + 1.2 * adv, sub: 0.06 + 0.9 * adv, dim: 0.1 + 0.9 * adv, sl: 0.25 + 0.8 * adv }[cat]);
const outOf = (mode, ch) => ch.next || (ch.outLike ? BY[mode][ch.outLike].next : []) || [];

export function branches(mode, trail, { lv = 2, adv = 0.5, max = 8, min = 0.015 } = {}) {
  const X = BY[mode][trail[trail.length - 1]];
  const pool = VOCAB[mode].filter((ch) => ch.lv <= lv);
  const ok = new Set(pool.map((c) => c.id));
  const C = new Map();
  const put = (id, w, why) => {
    const ch = BY[mode][id];
    if (!ch || !ok.has(id) || id === X.id || !(w > 0) || C.has(id)) return;
    if (ch.notFrom?.includes(X.id) || (ch.from && !ch.from.includes(X.id))) return;
    C.set(id, { w, why });
  };
  // 1 where this chord goes
  for (const [id, w, why] of outOf(mode, X)) put(id, w, why);
  // 2 borrowed chords enter where their diatonic twin would
  for (const Y of pool) if (Y.like && C.has(Y.like)) put(Y.id, C.get(Y.like).w * (Y.likeK ?? 0.3), Y.whyIn);
  // 3 chords that set something up enter where their target would (twice: a ii of a secondary dominant comes second)
  for (let pass = 0; pass < 2; pass++) {
    for (const Y of pool) {
      if (!Y.approach || C.has(Y.id)) continue;
      const w = (Y.next || []).reduce((s, [z, wz]) => s + (C.get(z)?.w || 0) * (wz / 50), 0) * 0.5;
      if (w > 0) put(Y.id, w, Y.whyIn);
    }
  }
  // 4 passing chords, only between their neighbours
  for (const Y of pool) if (Y.from?.includes(X.id)) put(Y.id, Y.pw ?? 8, Y.whyIn);

  // the long view
  const A = analyse(mode, trail);
  const nb = A.nextBar;
  const last3 = trail.slice(-3), last6 = trail.slice(-6);
  const inColour = last3.some((id) => BY[mode][id].cat === 'mi');
  // colour gets a share of the whole that grows with adventurousness: many small colourful options mustn't drown the
  // common moves just by being many
  for (const [id, b] of C) b.w *= catFactor(BY[mode][id].cat, adv);
  const share = 0.15 + 0.5 * adv;
  let wd = 0, wc = 0;
  const plain = (id) => BY[mode][id].cat === 'dia' && !BY[mode][id].like;
  for (const [id, b] of C) { if (plain(id)) wd += b.w; else wc += b.w; }
  const cap = wd > 0 && wc > (share / (1 - share)) * wd ? ((share / (1 - share)) * wd) / wc : 1;
  if (cap < 1) for (const [id, b] of C) if (!plain(id)) b.w *= cap;
  const out = [];
  for (const [id, { w, why }] of C) {
    const ch = BY[mode][id];
    let f = 1;
    const mods = [];
    const m = (x, text) => { f *= x; if (text) mods.push(text); };
    if (nb >= 6 && ch.fn === 'D') m(1.5, `Bar ${nb} of ${PHRASE}: the phrase is heading for its cadence.`);
    if (nb >= 7 && X.fn === 'D' && ch.home) m(2.2, 'The end of the phrase: time to land home.');
    if (nb >= PHRASE + 1 && ch.home) m(1.5, 'The phrase has run long: home is overdue.');
    if (nb <= 3 && ch.home) m(0.4);
    if (nb >= 3 && nb <= 5 && X.fn === 'D' && ch.home) m(0.75);
    if (A.owed && ch.fn === 'D') m(1.4, 'After the deceptive cadence, home is still owed.');
    if (A.owed && X.fn === 'D' && ch.home) m(1.6, 'After the deceptive cadence, home is still owed.');
    if (A.since >= 6 && ch.home) m(1.5, 'It’s been a while since home.');
    const pat = matches(mode, trail, id);
    if (pat) m(pat.k >= 4 ? 3 : pat.k === 3 ? 2.2 : 1.5, `${pat.seq.slice(0, -1).map((x) => BY[mode][x].num).join(' – ')}: the ${pat.name} goes on to ${ch.num}.`);
    if (inColour && ch.cat === 'mi' && !last3.includes(id)) m(1.5, 'You’re already in the borrowed colour: borrowed chords come in groups.');
    if (trail.length >= 2 && id === trail[trail.length - 2] && !pat) m(0.5);
    if (last6.filter((x) => x === id).length >= 2) m(0.6);
    out.push({ id, ch, w: w * f, why, mods, pat });
  }
  const tot = out.reduce((s, b) => s + b.w, 0) || 1;
  out.forEach((b) => { b.p = b.w / tot; });
  out.sort((a, b) => b.p - a.p);
  const shown = out.filter((b, i) => i < 2 || b.p >= min).slice(0, max);
  const rest = out.slice(shown.length);
  shown.rest = { n: rest.length, p: rest.reduce((s, b) => s + b.p, 0), ids: rest.map((b) => b.id) };
  return shown;
}

// a weighted random pick
export function pick(list, rnd = Math.random) {
  let r = rnd() * list.reduce((s, b) => s + b.p, 0);
  for (const b of list) { r -= b.p; if (r <= 0) return b; }
  return list[0];
}

// the most likely way home from here (for the ghost path)
export function ghost(mode, trail, opts, steps = 6) {
  const t = [...trail], path = [];
  for (let i = 0; i < steps; i++) {
    const b = branches(mode, t, opts)[0];
    if (!b) break;
    path.push(b.id); t.push(b.id);
    if (b.ch.home) break;
  }
  return path;
}

// how far from rest a chord is, 0..1
export function tension(ch) {
  if (ch.home) return 0;
  return Math.min(1, ({ T: 0.18, PD: 0.45, D: 0.85, S: 0.7 }[ch.fn] || 0.5) + ({ dim: 0.08, sub: 0.08, mi: 0.04 }[ch.cat] || 0));
}
