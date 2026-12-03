// Scale Driller: pick a key, a scale and where on the neck (one CAGED shape, two joined, three notes per string or
// the whole neck), then a kind of practice. The neck shows the scale (intervals, notes, dots, roots only or nothing);
// a metronome, a drone, and a guide that plays the drill and lights each note. Game mode deals random scale, key,
// position and drill (any of them can be locked). Numbers mode holds a line of degree numbers (up to 13ths) while you
// flick through scales.
import * as T from '../theory.js';
import * as F from '../fretboard.js';
import * as A from '../audio.js';
import { esc } from '../fundamentals/core.js';
import { GROUPS, ORDER, BY, TIPS, RATING, stars, nameOf, ivsOf, ivForNumber, semi, sizeOf, groupOf } from './data.js';
import { AREAS, AREA_NAME, positions, positionsIvs, spell, placePitch, NECK_TOP } from './areas.js';
import { PR, CATS, practicesFor, drillStars, drillRating, isBest, pattern, example, hiddenPents, TWISTS, SUITS, suitsFor, CS_VOICINGS, scaleChords } from './practice.js';
import { chordOf } from './data.js';
import { CHORD_LIST, CHORD_NAME, chordIvs, WK, workoutsFor, chordExample, progName } from './chords.js';
import { spellRoot } from '../fundamentals/core.js';
import { neck } from './neck.js';
import { FIT, gripsFor, gripSVG } from './fit.js';
import { BUILD } from './build.js';
import * as CT from './continuous.js';
import * as MD from './modal.js';
import * as CR from './callresp.js';
import { anchorsFor, WHY as A_WHY } from './anchor.js';

// ---------- state ----------
const KEY = 'driller.v1';
let saved = {};
try { saved = JSON.parse(localStorage.getItem(KEY) || '{}'); } catch (e) { saved = {}; }
const S = Object.assign({ tanSpeed: 2, fifth: true, tanpura: false, mode: 'drill', key: 7, scale: 'dorian', area: 'caged', pos: {}, prac: 'updown', labels: 'iv', zoom: false, bpm: 80, sub: 2, guide: true, click: true, drone: false }, saved);
S.sec = saved.sec || {};
S.cs = Object.assign({ mode: 'pos', tri: '321', sev: 'd2b' }, saved.cs || {});
S.game = Object.assign({ groups: [0, 1, 2, 3, 4, 5], areas: ['caged', 'pair', 'nps3'], keys: [0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11], cats: ['runs', 'seq', 'arp', 'voc', 'two', 'climb', 'chscale'], every: 0, twist: true, locks: {}, done: 0 }, saved.game || {});
S.num = Object.assign({ len: 6, top: 9, style: 'melodic', line: null, hint: true, pool: 'all' }, saved.num || {});
S.pos = Object.assign({ caged: 0, pair: 0, nps3: 0, neck: 0 }, S.pos);
S.ch = Object.assign({ q: 'maj7', w: 'arp', area: 'caged', pos: { caged: 0, pair: 0, neck: 0 }, step: 0 }, saved.ch || {});
S.cont = Object.assign({ auto: true, cr: 'off', lvl: 1, gap: 1, set: 'r3', speed: 2, area: 'neck', pos: { caged: 0, pair: 0, neck: 0 }, cur: null, prev: null, next: null }, saved.cont || {});
if (!CT.SET_NAME[S.cont.set]) S.cont.set = 'r3';
S.cont.speed = Math.max(0, Math.min(CT.SPEEDS.length - 1, S.cont.speed));
S.cont.lvl = Math.max(1, Math.min(5, S.cont.lvl || 1));
if (!['caged', 'pair', 'neck'].includes(S.cont.area)) S.cont.area = 'neck';
if (!S.cont.cur || !BY[S.cont.cur]) CT.restart(S.cont, S.cont.set);
if (!CHORD_NAME[S.ch.q]) S.ch.q = 'maj7';
if (!BY[S.scale] || !ORDER.includes(S.scale)) S.scale = 'dorian';
if (!AREA_NAME[S.area]) S.area = 'caged';
const save = () => { try { localStorage.setItem(KEY, JSON.stringify(S)); } catch (e) { /* private mode */ } };

// tanpura speed: seconds per round of the four strings, slow to fast
const TAN_CYCLE = [7, 5.5, 4.5, 3.6, 2.8, 2.2];
const tanCycle = () => TAN_CYCLE[Math.max(0, Math.min(TAN_CYCLE.length - 1, S.tanSpeed))];
const tanRow = () => (S.drone && S.tanpura ? `<label class="speed tanspeed"><span>Tanpura speed</span><div class="sl"><i>Slow</i><input type="range" id="dTanSp" min="0" max="${TAN_CYCLE.length - 1}" step="1" value="${S.tanSpeed}"><i>Fast</i></div><b id="dTanL">One round every ${tanCycle()} s</b></label>` : '');
const SUBS = { 1: 'Beats', 2: '8ths', 3: 'Triplets', 4: '16ths' };
const LABELS = [['iv', 'Intervals'], ['note', 'Notes'], ['dot', 'Dots'], ['root', 'Roots only'], ['none', 'Hidden']];
const LABEL = Object.fromEntries(LABELS);
const pick = (list) => list[Math.floor(Math.random() * list.length)];
const pickNot = (list, cur) => { const l = list.length > 1 ? list.filter((x) => x !== cur) : list; return pick(l); };

// ---------- what's on the neck ----------
let data = null, area = null, pat = null, seed = Math.random(), lit = null, peek = false, twist = null, showAll = false;
const isCh = () => S.mode === 'chords';
const isCont = () => S.mode === 'cont';
// the scale on screen: Modal Mode keeps its own, so the Scales tab's choice survives
// modal mode can show a quick switch for a moment (tmp: { id, r }, r semitones above the key) and come back
let tmp = null;
const scId = () => (isCont() ? (tmp ? tmp.id : S.cont.cur) : S.scale);
const keyNow = () => (isCont() && tmp ? (S.key + tmp.r) % 12 : S.key);
const drillCat = () => (!isCh() && !isCont() && S.mode !== 'numbers' ? PR[S.prac]?.cat : null);
const isClimb = () => drillCat() === 'climb';
const isChScale = () => drillCat() === 'chscale';
// drills over the whole neck: the climbs, and the chord scale played ascending
const isWide = () => isClimb() || (isChScale() && S.cs.mode === 'asc');
const curArea = () => (isCh() ? S.ch.area : isCont() ? S.cont.area : S.area);
const posMap = () => (isCh() ? S.ch.pos : isCont() ? S.cont.pos : S.pos);
const curIvs = () => (isCh() ? (WK[S.ch.w]?.scaleArea ? ivsOf('ionian') : chordIvs(S.ch.q)) : ivsOf(scId()));
let steps = null; // a voicing workout's grips
function loadChord() {
  const q = S.ch.q, ivs = chordIvs(q), root = spellRoot(S.key, q);
  if (!['caged', 'pair', 'neck'].includes(S.ch.area)) S.ch.area = 'caged';
  data = positionsIvs(ivs, S.key, S.ch.area, root);
  S.ch.pos[S.ch.area] = Math.min(S.ch.pos[S.ch.area] || 0, data.list.length - 1);
  area = data.list[S.ch.pos[S.ch.area]];
  const list = workoutsFor(q);
  if (!list.some((w) => w.id === S.ch.w)) S.ch.w = list[0].id;
  const w = WK[S.ch.w];
  if (w.scaleArea) {
    // arpeggios over the changes: the key's major scale on the neck, the chords' notes lit as they go
    data = positionsIvs(ivsOf('ionian'), S.key, S.ch.area, spell(S.key, 'ionian'));
    area = data.list[S.ch.pos[S.ch.area]] || data.list[0];
    pat = { groups: w.gen({ P: area.path, key: S.key }).filter((g) => g.some(Boolean)) };
    steps = null;
  } else if (w.kind === 'arp') {
    const ext = [...ivs, '9'].filter((x, i, a) => a.findIndex((y) => semi(y) === semi(x)) === i);
    const extArea = positionsIvs(ext, S.key, S.ch.area, root).list[S.ch.pos[S.ch.area]];
    pat = { groups: w.gen({ P: area.path, Pext: extArea.path, ivs, q, pc: S.key }).filter((g) => g.some(Boolean)) };
    steps = null;
  } else {
    steps = w.steps({ root, q, area, key: S.key });
    S.ch.step = Math.max(0, Math.min(S.ch.step || 0, steps.length - 1));
    pat = { groups: [] };
  }
  cachedSeq = null;
}
function load() {
  showAll = false;
  if (isCh()) return loadChord();
  if (isCont()) {
    data = positions(scId(), keyNow(), S.cont.area);
    S.cont.pos[S.cont.area] = Math.min(S.cont.pos[S.cont.area] || 0, data.list.length - 1);
    area = data.list[S.cont.pos[S.cont.area]];
    pat = { groups: [] };
    cachedSeq = null;
    return;
  }
  data = positions(S.scale, S.key, S.area);
  S.pos[S.area] = Math.min(S.pos[S.area] || 0, data.list.length - 1);
  area = data.list[S.pos[S.area]];
  const list = practicesFor(S.scale);
  if (!list.some((p) => p.id === S.prac)) S.prac = list[0].id;
  // a climb runs over the whole neck, whatever area is picked
  if (!isClimb() && !isChScale() && S.mode !== 'numbers') S.lastDrill = S.prac;
  if (isWide()) area = positions(S.scale, S.key, 'whole').list[0];
  pat = pattern(S.prac, S.scale, S.key, area, seed, S.cs);
  // a drill in parts (each inversion, string pair, string): play and show one part, or all of them
  if (PR[S.prac]?.sections) {
    const parts = [];
    for (const g of pat.groups) { if (g.label || !parts.length) parts.push({ name: g.label || '', groups: [] }); parts[parts.length - 1].groups.push(g); }
    pat.parts = parts.map((x) => x.name);
    const i = S.sec[S.prac] ?? 0;
    if (i !== 'all' && parts[i]) pat.groups = parts[i].groups;
    else if (i !== 'all') S.sec[S.prac] = 0;
  }
  cachedSeq = null;
}
const rootName = () => T.noteName(data.root, true);
const titleOf = () => (isCh() ? T.pretty(T.chordSymbol(data.root, S.ch.q)) : `${rootName()} ${nameOf(scId())}`);
// note names; a double sharp or flat (C𝄪 in B altered) is shown as the note players call it (D)
const noteOf = (iv) => { const n = T.transpose(data.root, F.simpleIv(iv)); return T.noteName(Math.abs(n.acc) > 1 ? T.enharmonic(n) : n, true); };
function role(iv) {
  const s = semi(iv), colour = !isCh() && (TIPS[scId()]?.colour || []).some((c) => semi(c) === s);
  if (s === 0) return 'r';
  if (colour) return 'c';
  const d = F.simpleIv(iv).replace(/[^0-9]/g, '');
  if (d === '3') return 't';
  if (d === '5') return 'f';
  if (d === '7') return 's';
  return 'x';
}
const upright = () => window.innerHeight > window.innerWidth && window.innerWidth < 760;

// numbers mode: the line placed on the neck in this area: [{ n, iv, note } | { n, iv: null }]
function placedLine() {
  const line = S.num.line || [];
  const roots = area.notes.filter((n) => semi(n.iv) === 0).map((n) => n.midi);
  const cands = [...new Set(roots.length ? roots : [area.path[0].midi])].sort((a, b) => a - b);
  let best = null, bc = Infinity;
  for (const r0 of cands) {
    let prev = null, cost = 0;
    const out = line.map((n) => {
      const iv = ivForNumber(S.scale, n);
      if (!iv) return { n, iv: null };
      const midi = r0 + semi(iv) + (n >= 8 ? 12 : 0);
      const at = placePitch(midi, area, prev);
      if (!at) { cost += 50; return { n, iv: null }; }
      const inside = area.notes.some((x) => x.string === at.string && x.fret === at.fret);
      cost += (inside ? 0 : 10) + (prev ? Math.abs(at.fret - prev.fret) * 0.2 : 0);
      prev = at;
      return { n, iv, note: { ...at, iv } };
    });
    if (cost < bc) { bc = cost; best = out; }
  }
  return best || [];
}

function drawNeck() {
  const box = document.querySelector('.neckbox');
  if (!box) return;
  const v = upright();
  const labels = peek ? 'iv' : S.labels;
  const numHint = S.mode === 'numbers' && S.num.hint;
  const line = S.mode === 'numbers' ? placedLine() : [];
  const tags = new Map();
  const crTags = isCont() && crShow;
  if (crTags) crShow.forEach((x, i) => { const k = x.string + ':' + x.fret; tags.set(k, tags.has(k) ? tags.get(k) + ',' + (i + 1) : String(i + 1)); });
  if (numHint) line.forEach((x, i) => { if (x.note) { const k = x.note.string + ':' + x.note.fret; tags.set(k, tags.has(k) ? tags.get(k) + ',' + (i + 1) : String(i + 1)); } });
  const isLit = (n) => !!lit && lit.some((l) => l.string === n.string && l.fret === n.fret);
  const stepNotes = isCh() && steps ? (steps[S.ch.step]?.notes || []) : null;
  // the drill's own notes: a climb shows only those (the rest of the scale stays faint); a drill in one area dims the
  // area's notes it doesn't use and adds any it plays outside the area (a double stop's other string). Notes struck
  // together are joined (the rungs of a ladder).
  const D = S.neckDrill === false ? null : drillNotes();
  let base = stepNotes || area.notes;
  if (D && !stepNotes) {
    const extra = [...D.notes.values()].filter((n) => !area.notes.some((a) => a.string === n.string && a.fret === n.fret));
    base = isWide() || isChScale() ? [...D.notes.values()] : area.notes.concat(extra);
  }
  const unused = (k) => !!D && !stepNotes && !isWide() && !isChScale() && D.notes.size < area.notes.length && !D.notes.has(k);
  let dots = base.map((n) => {
    const k = n.string + ':' + n.fret;
    return { string: n.string, fret: n.fret, cls: role(n.iv), ring: semi(n.iv) === 0, lit: isLit(n), tag: tags.get(k), dim: ((numHint || crTags) && !tags.has(k)) || unused(k),
      label: labels === 'iv' || labels === 'root' ? T.prettyIv(n.iv) : labels === 'note' ? noteOf(n.iv) : '', root: semi(n.iv) === 0 };
  });
  // continuous: the note that just changed is marked, and where it came from shows as a hollow ring
  const was = [];
  // against the mode you were in (or, during a quick switch, your home mode), by absolute pitch class
  const fromId = isCont() ? (tmp ? S.cont.cur : S.cont.prev) : null;
  if (fromId && BY[fromId]) {
    const abs = (ivs, k) => new Set(ivs.map((iv) => (semi(iv) + k) % 12));
    const old = abs(ivsOf(fromId), S.key), now = abs(curIvs(), keyNow());
    const pc = (s, f) => (F.OPEN[s] + f) % 12;
    dots.forEach((d) => { if (!old.has(pc(d.string, d.fret))) d.cls += ' chg'; });
    if (labels !== 'none' && [...old].some((x) => !now.has(x))) for (let s = 1; s <= 6; s++) for (let f = Math.max(0, area.win.lo - (area.whole ? 0 : 1)); f <= Math.min(19, area.whole ? NECK_TOP : area.win.hi + 1); f++) { const p = pc(s, f); if (old.has(p) && !now.has(p)) was.push({ string: s, fret: f, cls: 'was' }); }
  }
  if (labels === 'root') dots = dots.filter((d) => d.root || d.lit || d.tag);
  if (labels === 'none') dots = dots.filter((d) => d.lit || d.tag).map((d) => ({ ...d, label: '' }));
  for (const l of lit || []) if (!dots.some((d) => d.string === l.string && d.fret === l.fret)) dots.push({ string: l.string, fret: l.fret, cls: l.chrom ? 'chrom' : role(l.iv), lit: true, label: labels === 'none' ? '' : l.chrom || T.prettyIv(l.iv) });
  // numbers mode: line notes that fall outside the area still show
  for (const x of crShow && isCont() ? crShow : []) if (!dots.some((d) => d.string === x.string && d.fret === x.fret)) dots.push({ string: x.string, fret: x.fret, cls: role(x.iv), tag: tags.get(x.string + ':' + x.fret), label: labels === 'none' ? '' : T.prettyIv(x.iv) });
  for (const x of line) if (numHint && x.note && !dots.some((d) => d.string === x.note.string && d.fret === x.note.fret)) dots.push({ string: x.note.string, fret: x.note.fret, cls: role(x.iv), tag: tags.get(x.note.string + ':' + x.note.fret), label: labels === 'none' ? '' : T.prettyIv(x.iv) });
  const top = Math.min(19, Math.max(NECK_TOP, area.top + 1, ...dots.map((d) => d.fret + 1)));
  let from = 0, to = top;
  if (S.zoom && !area.whole && !stepNotes) {
    const fr = dots.map((d) => d.fret).concat([area.win.lo, area.win.hi]);
    from = Math.max(0, Math.min(...fr) - 1); to = Math.max(...fr) + 1;
    if (from <= 1) from = 0;
    if (to - from < 5) to = from + 5;
  }
  // the rest of the scale, faint, all over the neck
  const ghosts = [];
  ghosts.push(...was);
  if ((!area.whole || stepNotes || isWide()) && labels !== 'none') {
    const pcs = new Set(curIvs().map(semi));
    for (let s = 1; s <= 6; s++) for (let f = 0; f <= to; f++) { const r = ((F.OPEN[s] + f - keyNow()) % 12 + 12) % 12; if (pcs.has(r) && (labels !== 'root' || r === 0)) ghosts.push({ string: s, fret: f, cls: r === 0 ? 'r' : 'x' }); }
  }
  const showWin = !area.whole && (!stepNotes || WK[S.ch.w].usesArea);
  box.innerHTML = neck({ dir: v ? 'v' : 'h', from, to, win: showWin && !isWide() ? area.win : null, ghosts, dots, links: D && !stepNotes ? D.links : [], thin: !isWide(), hot: lit && lit.length > 1 ? lit : null });
}
// every note the drill plays (by string:fret) and the groups struck together
function drillNotes() {
  if (isCh() || isCont() || S.mode === 'numbers' || !pat?.groups?.length) return null;
  const notes = new Map(), links = [], seen = new Set();
  for (const n of pat.groups.flat()) {
    if (!n) continue;
    for (const x of n.both || [n]) if (x.iv) notes.set(x.string + ':' + x.fret, x);
    if (n.both) { const k = n.both.map((x) => x.string + ':' + x.fret).join('|'); if (!seen.has(k)) { seen.add(k); links.push(n.both); } }
  }
  return notes.size ? { notes, links } : null;
}

// ---------- sound: metronome, guide, drone ----------
let run = null, cachedSeq = null, droneAt = null, wake = null;
// the notes of one pass, one per subdivision, padded with rests to whole bars so every pass starts on beat 1
function seqNow() {
  if (cachedSeq) return cachedSeq;
  const bar = S.sub * 4;
  // a voicing workout: one grip per bar
  const base = isCh() && steps ? steps.flatMap((st, i) => [{ chord: st.notes, step: i }, ...Array(bar - 1).fill(null)])
    : S.mode === 'numbers' ? placedLine().map((x) => x.note || null) : pat.groups.flat();
  const rest = isCh() && steps ? 0 : S.mode === 'numbers' ? S.sub * 2 : S.sub;
  const len = Math.ceil((base.length + rest) / bar) * bar;
  cachedSeq = base.concat(Array(len - base.length).fill(null));
  return cachedSeq;
}
function startRun() {
  stopRun();
  A.unlockAudio();
  const c = A.audioCtx();
  const m = { next: c.currentTime + 0.12, slot: -S.sub * 4, idx: 0, wait: false, timers: [], timer: null };
  const tick = () => {
    while (m.next < c.currentTime + 0.12) {
      const sub = S.sub, k = ((m.slot % sub) + sub) % sub, beat = Math.floor(m.slot / sub), t = m.next;
      if (k === 0 && (S.click || m.slot < 0)) A.click(t, ((beat % 4) + 4) % 4 === 0 ? 2 : 1);
      if (m.slot >= 0) {
        const down = k === 0 && ((beat % 4) + 4) % 4 === 0, at = Math.max(0, (t - c.currentTime) * 1000);
        // game: a new deal every N bars, dealt as this downbeat is scheduled so its first note lands on it
        const every = S.game.every;
        if (S.mode === 'game' && every && m.slot > 0 && m.slot % (sub * 4 * every) === 0) {
          deal();
          m.timers.push(setTimeout(() => { if (run === m) render(); }, at));
        }
        // modal mode: count the bars, switch mode on the bar line, and (call and response) start a call every
        // other phrase-length; the switch happens as the downbeat is scheduled so a call there is in the new mode
        if (S.mode === 'cont' && down) {
          let switched = false;
          if (m.slot === 0 || m.cbar == null) { m.cbar = 0; m.cr = 0; }
          else if (++m.cbar >= contBars() && S.cont.auto) { m.cbar = 0; m.cr = 0; contSwitch(); switched = true; }
          else m.cr = (m.cr ?? -1) + 1;
          if (S.cont.cr !== 'off' && m.cr % crCycle() === 0) scheduleCall(m, t, at);
          m.timers.push(setTimeout(() => { if (run === m) { if (switched) render(); else contCount(); } }, at));
        }
        // after a change the pattern waits for the next bar line and starts from its first note
        if (down && m.wait) { m.idx = 0; m.wait = false; }
        if (!m.wait) {
          const seq = seqNow(), n = seq[m.idx % seq.length];
          if (n && n.chord) {
            // a grip: strum it on the downbeat (if Play notes is on) and show it for the bar
            if (S.guide) A.strum(n.chord.map((x) => x.midi).sort((a, b) => a - b), t, { vel: 0.7, dur: (60 / S.bpm) * 3.6 });
            m.timers.push(setTimeout(() => { if (run === m) { S.ch.step = n.step; lit = S.guide ? n.chord : null; render(); } }, at));
          } else if (n && n.both && S.guide) {
            // a chord of the chord scale is strummed and rings for two beats; a double stop is struck and held a count
            if (n.strum) A.strum(n.both.map((x) => x.midi).sort((a, b) => a - b), t, { vel: 0.7, dur: (60 / S.bpm) * 2 });
            else for (const x of n.both) A.pluck(x.midi, t, { vel: 0.6, dur: Math.min(1.2, (60 / S.bpm / sub) * 2.4) });
            m.timers.push(setTimeout(() => { if (run === m) { lit = n.both; drawNeck(); } }, at));
          } else if (n && S.guide) {
            A.pluck(n.midi, t, { vel: 0.7, dur: Math.min(0.6, (60 / S.bpm / sub) * 1.5) });
            m.timers.push(setTimeout(() => { if (run === m) { lit = [n]; drawNeck(); } }, at));
          }
          m.idx++;
        }
        if (m.timers.length > 64) m.timers.splice(0, 32);
      }
      m.next += 60 / S.bpm / sub; m.slot++;
    }
  };
  m.timer = setInterval(tick, 25); tick();
  run = m;
  try { navigator.wakeLock?.request('screen').then((w) => { wake = w; }).catch(() => {}); } catch (e) { /* */ }
}
function stopRun() {
  crPhase = null; crShow = null;
  if (run) { clearInterval(run.timer); run.timers.forEach(clearTimeout); run = null; }
  if (wake) { wake.release().catch(() => {}); wake = null; }
  lit = null;
}
// restart the guide from the top of the pattern after a change
function changed() { cachedSeq = null; lit = null; if (run) run.wait = true; }
function syncDrone() {
  const want = S.drone ? 40 + ((S.key - 4 + 12) % 12) : null;
  const pcs = (isCont() ? ivsOf(S.cont.cur) : curIvs()).map(semi);
  if (want != null && S.tanpura) {
    // the tanpura's first string: with the 5th on, Pa (the 5th) if the scale has one, else Ma (the 4th); else Sa
    const first = !S.fifth ? 0 : pcs.includes(7) ? 7 : pcs.includes(5) ? 5 : 0;
    if (droneAt === want + 't') { A.setTanpuraFirst(first); return; }
    if (droneAt != null) { A.stopDrone(); A.stopTanpura(); }
    droneAt = want + 't';
    A.unlockAudio(); A.startTanpura(want, first, tanCycle());
    return;
  }
  // the pad: the root, with its 5th if that's on and the scale has one (it fades in and out as the modes change)
  const fifth = S.fifth && pcs.includes(7);
  if (want != null && droneAt === want) { A.setDroneFifth(fifth); return; }
  if (droneAt != null) { A.stopDrone(); A.stopTanpura(); }
  droneAt = want;
  if (want != null) { A.unlockAudio(); A.startDrone(want, fifth); }
}


// ---------- random: scales and keys in proportion to how often they come up ----------
// a scale's weight from its stars (a five-star scale comes up about fourteen times as often as a one-star one)
const SCALE_W = [0, 0.5, 1, 2.5, 4.5, 7];
// how common each key is on the guitar, by the scale's root (C = 0): major-type scales favour the open-string keys
// G, C, D, A, E; minor-type scales A, E, D, B, G
const KEY_W = {
  major: [9, 1, 9, 3, 7, 5, 1, 10, 2, 8, 4, 2],
  minor: [5, 2, 8, 1, 10, 3, 4, 6, 1, 10, 2, 6],
};
function randomScaleKey() {
  const pick = (items, w) => { let t = Math.random() * w.reduce((a, b) => a + b, 0); for (let i = 0; i < items.length; i++) { t -= w[i]; if (t <= 0) return items[i]; } return items[items.length - 1]; };
  // never the same scale and key twice running
  for (let tries = 0; tries < 20; tries++) {
    const scale = pick(ORDER, ORDER.map((id) => SCALE_W[RATING[id]?.[0] || 1]));
    const minor = ivsOf(scale).some((iv) => iv === 'b3' || iv === '#9') && !ivsOf(scale).includes('3');
    const key = pick([...Array(12).keys()], KEY_W[minor ? 'minor' : 'major']);
    if (scale !== S.scale || key !== S.key) return { scale, key };
  }
  return { scale: S.scale, key: (S.key + 7) % 12 };
}

// ---------- game ----------
function deal() {
  const g = S.game, L = g.locks;
  if (!L.scale) { const pool = ORDER.filter((id) => g.groups.includes(groupOf(id))); if (pool.length) S.scale = pickNot(pool, S.scale); }
  if (!L.key && g.keys.length) S.key = pickNot(g.keys, S.key);
  if (!L.area && g.areas.length) {
    S.area = pick(g.areas);
    const n = positions(S.scale, S.key, S.area).list.length;
    S.pos[S.area] = Math.floor(Math.random() * n);
  }
  const fits = practicesFor(S.scale).filter((p) => g.cats.includes(p.cat));
  if (!L.prac || !practicesFor(S.scale).some((p) => p.id === S.prac)) S.prac = (fits.length ? pickNot(fits.map((p) => p.id), S.prac) : practicesFor(S.scale)[0].id);
  twist = g.twist ? pickNot(TWISTS, twist) : null;
  seed = Math.random();
  g.done++;
  save(); load(); changed(); syncDrone();
}

// ---------- continuous ----------
function contSwitch() {
  CT.advance(S.cont, S.cont.set);
  tmp = null;
  save(); load(); lit = null; syncDrone();
}
// call and response: the call's bars, the reply's (the call's times the space setting), and the whole cycle
const callBars = () => CR.CALL_BARS[S.cont.lvl];
const replyBars = () => callBars() * S.cont.gap;
const crCycle = () => callBars() + replyBars();
// bars between switches; with call and response on, a switch waits for a call and its reply to finish
function contBars() {
  const n = CT.SPEEDS[S.cont.speed];
  if (S.cont.cr === 'off') return n;
  const L = crCycle();
  return Math.ceil(n / L) * L;
}
const speedLabel = () => { const n = CT.SPEEDS[S.cont.speed], e = contBars(); return `Every ${e} bar${e > 1 ? 's' : ''} · ${Math.round((e * 4 * 60) / S.bpm)} s${e !== n ? ' (waits for your reply)' : ''}`; };
// call and response: play a riff from this downbeat, light it (by eye), then leave the same time for the reply
let crPhase = null, crShow = null;
function scheduleCall(m, t, at) {
  const call = CR.makeCall(scId(), area.path, S.cont.lvl);
  if (!call.length) return;
  const six = 60 / S.bpm / 4, eye = S.cont.cr === 'eye', c = A.audioCtx();
  m.timers.push(setTimeout(() => { if (run === m) { crPhase = 'listen'; crShow = null; lit = null; drawNeck(); contCount(); } }, at));
  for (const x of call) {
    const tt = t + x.start * six;
    A.pluck(x.note.midi, tt, { vel: x.acc ? 0.85 : 0.62, dur: Math.min(1.2, x.len * six * 1.1) });
    if (eye) m.timers.push(setTimeout(() => { if (run === m) { lit = [x.note]; drawNeck(); } }, Math.max(0, (tt - c.currentTime) * 1000)));
  }
  const reply = t + CR.CALL_BARS[S.cont.lvl] * 16 * six;
  m.timers.push(setTimeout(() => { if (run === m) { crPhase = 'reply'; lit = null; crShow = eye ? call.map((x) => x.note) : null; drawNeck(); contCount(); } }, Math.max(0, (reply - c.currentTime) * 1000)));
}
// the bar counter and, in the last bar before a switch, what's coming
function contCount() {
  const el = document.getElementById('cCount');
  if (el) el.innerHTML = countHTML(run ? run.cbar ?? null : null, contBars());
}
const mmss = (sec) => `${Math.floor(sec / 60)}:${String(Math.round(sec % 60)).padStart(2, '0')}`;
const countHTML = (b, n) => !S.cont.auto ? `<span>Switching off: ${esc(nameOf(S.cont.cur))} stays until you tap Next ▶</span>${crPhase ? `<b class="crp ${crPhase}">${crPhase === 'listen' ? 'Listen' : 'Your turn'}</b>` : ''}`
  : `${n <= 16 ? `<span class="bars">${Array.from({ length: n }, (_, i) => `<i class="${b != null && i <= b ? 'on' : ''}"></i>`).join('')}</span>` : `<span class="prog"><i style="width:${b == null ? 0 : ((b + 1) / n) * 100}%"></i></span>`}<span>${b == null ? `Switches every ${n} bar${n > 1 ? 's' : ''}` : `Bar ${b + 1} of ${n} · switch in ${mmss(((n - b) * 4 * 60) / S.bpm)}`}</span>${crPhase ? `<b class="crp ${crPhase}">${crPhase === 'listen' ? 'Listen' : 'Your turn'}</b>` : ''}${b != null && b >= n - 1 && S.cont.next ? `<b class="nx">Next: ${esc(nameOf(S.cont.next))}</b>` : ''}`;

// ---------- numbers ----------
function newLine() {
  const { len, top, style } = S.num;
  const nums = top === 13 ? [1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 13] : Array.from({ length: top }, (_, i) => i + 1);
  const out = [];
  for (let i = 0; i < len; i++) {
    const prev = out[i - 1];
    let pool = nums.filter((n) => n !== prev);
    if (style === 'melodic' && prev) pool = pool.filter((n) => Math.abs(n - prev) <= 3);
    if (style === 'chord') pool = pool.flatMap((n) => (n % 2 ? [n, n, n] : [n]));
    out.push(pick(pool));
  }
  S.num.line = out; save();
}

// ---------- the screen ----------
const $app = document.getElementById('driller');
const opt = (v, l, cur) => `<option value="${esc(v)}" ${String(cur) === String(v) ? 'selected' : ''}>${esc(l)}</option>`;
const keyOpts = () => Array.from({ length: 12 }, (_, i) => opt(i, T.noteName(isCh() ? spellRoot(i, S.ch.q) : spell(i, scId()), true), S.key)).join('');
const scaleOpts = () => GROUPS.map(([g, ids]) => `<optgroup label="${esc(g)}">${ids.map((id) => opt(id, `${stars(id)}  ${nameOf(id)}`, S.scale)).join('')}</optgroup>`).join('');
const areaOpts = () => AREAS.filter(([id]) => !(isCh() || isCont()) || id !== 'nps3').map(([id, l]) => opt(id, l, curArea())).join('');
const formula = () => `<div class="form">${curIvs().map((iv) => `<span class="${role(iv)}"><b>${esc(T.prettyIv(iv))}</b><small>${esc(noteOf(iv))}</small></span>`).join('')}</div>`;
// the notes a description refers to, named in this key
const nameSemis = (x) => { const n = T.transposeSemis(data.root, x); return T.noteName(Math.abs(n.acc) > 1 ? T.enharmonic(n) : n, true); };
const STR = { 6: 'low E', 5: 'A', 4: 'D', 3: 'G', 2: 'B', 1: 'high E' };
// a drill in words: what to do, an example in this key (degrees, then the notes), the notes it refers to, and why
// which scales this drill suits, the one on screen highlighted, and why
function suitsHTML(pid) {
  const l = suitsFor(pid), why = SUITS[pid]?.[1] || '';
  if (l !== 'all' && !l.length) return '';
  const nm = (id) => nameOf(id).replace(/ \(.*\)$/, '');
  const names = l === 'all' ? '' : l.map((id) => (id === scId() ? `<b class="here">${esc(nm(id))}</b>` : esc(nm(id)))).join(', ');
  return `<p class="suits"><b>Best for:</b> ${names ? `${names}. ` : ''}${esc(why)}</p>`;
}
function drillText(p, why = true) {
  const ex = example(p.id, scId()), info = infoFor(p.id);
  const more = (g) => (ex.length > 1 || g.length >= 5 ? ' …' : '');
  const exHTML = ex ? `<p class="ex"><span>Example in ${esc(titleOf())}, from the root</span><b>${esc(ex.map((g) => g.map((n) => n.lab).join(' ')).join(' · '))}${more(ex[0])}</b><i>${esc(ex.map((g) => g.map((n) => (n.ivs ? n.ivs.map(noteOf).join('+') : n.iv ? noteOf(n.iv) : nameSemis(n.semis))).join(' ')).join(' · '))}${more(ex[0])}</i></p>` : '';
  if (p.id === 'pents') return `<p class="desc">${esc(p.how)}</p>${pentsBlock()}${why && p.why ? `<p class="why"><b>Why:</b> ${esc(p.why)}</p>` : ''}${suitsHTML(p.id)}`;
  return `<p class="desc">${esc(p.how)}</p>${exHTML}${info ? `<p class="info">${esc(info)}</p>` : ''}${why && p.why ? `<p class="why"><b>Why:</b> ${esc(p.why)}</p>` : ''}${suitsHTML(p.id)}`;
}
// the pentatonics hidden in a scale, the way jazz players use them over its chord (pentatonic superimposition):
// what each one adds over the chord (in chord terms: 9, 11, 13, ♯11, ♭9 …), the rule of thumb for the chord, and
// how to use them
const PENT_RULE = {
  dorian: 'Over a minor 7th chord: minor pentatonics on the root, the 2nd and the 5th (“1, 2, 5”).',
  aeolian: 'Over a minor chord in a minor key: minor pentatonics on the 1, 4 and 5. The one on the 4 brings in the ♭6.',
  phrygian: 'Over a Phrygian minor chord: minor pentatonics on the 1, 4 and ♭7. The ♭2 isn’t in any of them, so add it yourself for the Spanish sound.',
  ionian: 'Over a maj7: the major pentatonic on the root or the 5th (the same notes as the minor pentatonic on the 6th or the 3rd). Skip the one on the 4th: it has the 4th, which clashes with the major 3rd.',
  lydian: 'Over a maj7 (or maj7♯11): major pentatonics on the 1, 2 and 5. The one on the 2nd (D major over Cmaj7) carries the ♯11: the Lydian sound.',
  mixolydian: 'Over a dominant 7th: the major pentatonic on the root for the inside sound. Minor pentatonics on the 5th or the 2nd give a sus sound, because they hold the 11.',
  altered: 'Over an altered dominant: the minor pentatonic a minor 3rd above the root (B♭ minor over G7alt). It’s the same as the major pentatonic of the tritone sub (D♭ major). Add the chord’s 3rd and you have the whole altered scale.',
  locrian: 'Over m7♭5: the minor pentatonic on the ♭3 (B♭ minor over Gø), the same notes as the major pentatonic on the ♭5.',
  'mel-min': 'Over m(maj7) or m6: the minor pentatonic on the 2nd (D minor over Cm6), which gives 9 11 5 13: the melodic minor sound without the 7.',
};
function pentsBlock() {
  const ivs = ivsOf(scId());
  const ct = chordOf(scId()), cts = ct.map(semi);
  const q = T.recogniseChord(ct.map(F.simpleIv));
  const chordName = q ? T.pretty(T.chordSymbol(data.root, q)) : `${rootName()} ${nameOf(scId())}`;
  const major3 = cts.includes(4), minor3 = cts.includes(3);
  const colour = (TIPS[scId()]?.colour || []).map(semi);
  // a note over the chord, named as an extension
  const ext = (d) => ({ 0: '1', 1: '♭9', 2: '9', 3: major3 ? '♯9' : '♭3', 4: major3 || !minor3 ? '3' : '♭11', 5: '11', 6: cts.includes(6) ? '♭5' : '♯11', 7: '5', 8: cts.includes(8) ? '♯5' : '♭13', 9: cts.includes(9) ? '6' : '13', 10: '♭7', 11: '7' }[d]);
  const MINOR = ['C', 'C#', 'D', 'Eb', 'E', 'F', 'F#', 'G', 'G#', 'A', 'Bb', 'B'];
  const pName = (m) => T.noteName(T.parseNote(MINOR[(S.key + m) % 12]), true);
  const pMajor = (m) => T.noteName(T.transpose(T.parseNote(MINOR[(S.key + m) % 12]), 'b3'), true);
  const list = hiddenPents(scId()).map((x) => {
    const m = (x + 9) % 12, degs = [0, 3, 5, 7, 10].map((o) => (m + o) % 12);
    const third = cts.find((d) => d === 3 || d === 4 || d === 5 && !major3 && !minor3), sev = cts.find((d) => d >= 9);
    return { m, x, degs, has3: degs.includes(third), has7: degs.includes(sev), root: degs.includes(0), cols: degs.filter((d) => colour.includes(d)),
      alt: major3 && cts.includes(10) ? degs.filter((d) => [1, 3, 8].includes(d)).length : 0, eleven: major3 && degs.includes(5) };
  });
  // the notes that make the chord what it is: its 3rd and 7th, and a ♭5 or ♯5 if it has one; the scale's colour
  // notes that aren't chord tones
  const defining = cts.filter((d) => d !== 0 && d !== 7);
  const distinct = colour.filter((d) => !cts.includes(d));
  const dominant = major3 && cts.includes(10);
  for (const p of list) {
    p.states = defining.every((d) => p.degs.includes(d));
    p.missing = defining.filter((d) => !p.degs.includes(d));
    p.dcols = p.degs.filter((d) => distinct.includes(d));
    const no5 = p.missing.some((d) => d === 6 || d === 8);
    p.score = p.alt >= 2 ? 3 : p.root && p.has3 && !p.dcols.length && !no5 ? 0 : p.dcols.length && !no5 ? 1 : 2;
  }
  list.sort((a, b) => a.score - b.score);
  const and = (l) => (l.length > 1 ? `${l.slice(0, -1).join(', ')} and ${l[l.length - 1]}` : l[0] || '');
  let firstInside = true;
  const what = (p) => {
    const bits = [];
    bits.push(p.has3 && p.has7 ? 'Has the 3rd and 7th' : p.has3 ? 'Has the 3rd, not the 7th' : p.has7 ? 'Has the 7th, not the 3rd' : 'No 3rd or 7th');
    bits.push(p.root ? 'has the root' : 'no root');
    if (p.missing.length && (p.has3 || p.has7) && defining.some((d) => d === 6 || d === 8)) bits.push(`no ${and(p.missing.filter((d) => d === 6 || d === 8).map(ext))}, so it doesn’t spell out ${chordName}`);
    if (p.dcols.length && p.alt < 2) bits.push(`brings in the ${and(p.dcols.map(ext))}, the ${nameOf(scId())} colour`);
    if (p.alt >= 2) bits.push(`carries the altered notes ${and(p.degs.filter((d) => [1, 3, 8, 6].includes(d)).map(ext))}`);
    if (p.eleven) bits.push('holds the 11, which rubs against the major 3rd, so pass through it rather than holding it');
    const use = p.alt >= 2 ? 'Use it for tension just before the chord resolves, and land on the next chord’s 3rd.'
      : p.score === 0 ? (firstInside ? (firstInside = false, `The inside choice: it states the chord${minor3 ? ' (and sounds bluesy)' : ''}. Start here.`) : 'Also inside: it states the chord.')
      : p.score === 1 ? `The one that brings out the ${nameOf(scId())} sound${p.states ? ', and it spells out the whole chord' : ''}.`
      : p.missing.some((d) => d === 6 || d === 8) ? 'Usable, but weaker than the ones that have it.'
      : p.has3 && p.has7 ? 'States the chord without leaning on the root: a more modern sound.'
      : 'An open, floating sound over the chord: good for a lift once the chord is established.';
    return `${bits.join('; ')}. ${use}`;
  };
  const item = (p) => `<li><b>${esc(pName(p.m))} minor pentatonic</b> <span class="muted">(= ${esc(pMajor(p.m))} major) · on the ${esc(T.prettyIv(ivs.find((iv) => semi(iv) === p.m) || ext(p.m)))}</span><br>Over ${esc(chordName)}: <b class="amb">${esc(p.degs.map(ext).join(' '))}</b>. ${esc(what(p))}</li>`;
  const rule = PENT_RULE[scId()] || `In ${nameOf(scId())}: minor pentatonic${list.length > 1 ? 's' : ''} on the ${list.map((p) => T.prettyIv(ivs.find((iv) => semi(iv) === p.m) || ext(p.m))).join(', ')}.`;
  // on a ii–V–I the key's major pentatonic fits all three chords
  return `
    <div class="pents">
      <b class="ph">Pentatonics over ${esc(chordName)}</b>
      <p class="rule"><b>Rule to remember:</b> ${esc(rule)}</p>
      <ul>${list.map(item).join('')}</ul>
      <b class="ph">How players use them</b>
      <ol>
        <li><b>Choose by sound, don’t just pick any.</b> Start a solo with the inside one to state the chord, move to the colour one for the ${esc(nameOf(scId()))} sound or for lift, then come back. Inside, outside, home again: that’s tension and release inside a single chord.</li>
        <li><b>End phrases on strong notes.</b> Finish on a chord tone or on the 9 or 13${major3 ? ', not on the 11' : ''}. The pentatonic gets you there; the last note is what the ear judges.</li>
        <li><b>Play them as intervals, not as blues boxes.</b> Groups of 4, 1‑2‑3‑5 cells and 4ths across the strings are what make pentatonics sound like jazz (the McCoy Tyner and Coltrane sound) rather than rock licks.</li>
        <li><b>One shape for a whole ii–V–I.</b> The major pentatonic of the key’s I fits all three chords: G major pentatonic over Am7–D7–Gmaj7. Good for learning to play through changes before you switch shapes per chord.</li>
        <li><b>For outside tension,</b> shift the pentatonic up a half step for a beat or two, then step back into the right one.</li>
      </ol>
    </div>`;
}
function infoFor(pid) {
  if (pid === 'cs3' || pid === 'cs7') return `The chords: ${scaleChords(scId(), pid === 'cs3' ? 3 : 4).map((c) => `${T.prettyRoman(c.roman)} ${noteOf(c.ivs[0])}${T.getChord(c.q).sym}`).join(' · ')}.`;
  const tones = () => chordOf(scId()).map((iv) => `${T.prettyIv(iv)} (${noteOf(iv)})`).join(', ');
  if (['home', 'inv', 'into', 'enclose'].includes(pid)) return `Chord tones: ${tones()}.`;
  if (pid === 'bebopdown') return `Chord tones: ${tones()}.`;
  if (pid === 'pents') return `Hidden inside: ${hiddenPents(scId()).map((x) => `${nameSemis((x + 9) % 12)} minor pentatonic`).join(', ')}.`;
  if (pid === 'dimtriads') { const pcs = new Set(ivsOf(scId()).map(semi)); const r = []; for (let x = 0; x < 12; x++) if (pcs.has(x) && pcs.has((x + 4) % 12) && pcs.has((x + 7) % 12)) r.push(nameSemis(x)); return `The triads: ${r.join(', ')} major.`; }
  if (pid === 'anywhere') { const P = area.path, n = P[Math.floor(seed * (P.length - 2)) + 1]; return `Start on: ${noteOf(n.iv)} (the ${T.prettyIv(n.iv)}) on the ${STR[n.string]} string, fret ${n.fret}.`; }
  return '';
}

const where = () => (isWide() ? `<div class="sub">${isClimb() ? 'Climbs run' : 'The ascending chord scale runs'} over the whole neck, so Where doesn’t apply.${isClimb() ? ' Set Climbing the neck to Off to go back to your drill.' : ' Pick In position to play it in one area, or set Chord scale to Off.'}</div>` : `
  <label><span>Where</span><select id="dArea">${areaOpts()}</select></label>
  ${data.list.length > 1 ? `<div class="chips pos">${data.list.map((p, i) => `<button data-pos="${i}" class="${i === posMap()[curArea()] ? 'on' : ''}">${esc(p.short)}</button>`).join('')}</div>` : ''}
  <div class="sub">${esc(area.title)} · ${esc(isCont() ? area.sub.split(';')[0] : area.sub)}</div>`);

// the chord scale's options: in one position or climbing the neck, and the voicing
function csOpts(pid) {
  const n = pid === 'cs3' ? 3 : 4, k = n === 3 ? 'tri' : 'sev';
  return `<div class="chips secs">${[['pos', 'In position'], ['asc', 'Ascending']].map(([v, l]) => `<button data-csmode="${v}" class="${S.cs.mode === v ? 'on' : ''}">${l}</button>`).join('')}</div>
    <label class="climbsel"><span>Voicing</span><select id="dCsV" data-k="${k}">${CS_VOICINGS[n].map(([v, l]) => opt(v, l, S.cs[k])).join('')}</select></label>`;
}
function practiceBlock() {
  const list = practicesFor(S.scale), p = PR[S.prac], climbs = list.filter((x) => x.cat === 'climb'), chs = list.filter((x) => x.cat === 'chscale');
  return `
    <div class="prac">
      <b class="pname">${esc(p.name)} <span class="dstars">${drillStars(S.scale, p.id)}</span></b>
      <div class="flick"><button id="dPrPrev" aria-label="Previous drill">◀</button>
        <select id="dPrac">${isClimb() || isChScale() ? '<option value="" selected>Drills in one area…</option>' : ''}${CATS.filter(([c]) => c !== 'climb' && c !== 'chscale').map(([c, cl]) => { const ps = list.filter((x) => x.cat === c); return ps.length ? `<optgroup label="${cl}">${ps.map((x) => opt(x.id, `${drillStars(S.scale, x.id)}  ${x.name}`, S.prac)).join('')}</optgroup>` : ''; }).join('')}</select>
        <button id="dPrNext" aria-label="Next drill">▶</button></div>
      <div class="row tg"><button id="dNeckView" class="sm ${S.neckDrill !== false ? 'on' : ''}">${S.neckDrill !== false ? 'Neck: showing the drill' : 'Neck: showing the scale'}</button></div>
${isChScale() ? csOpts(p.id) : ''}
      ${pat.parts?.length > 1 ? `<div class="chips secs">${pat.parts.map((nm, i) => `<button data-sec="${i}" class="${(S.sec[p.id] ?? 0) === i ? 'on' : ''}">${esc(nm[0].toUpperCase() + nm.slice(1))}</button>`).join('')}<button data-sec="all" class="${S.sec[p.id] === 'all' ? 'on' : ''}">All</button></div>` : ''}
      ${drillText(p)}
      <p class="star"><span class="dstars">${drillStars(S.scale, p.id)}</span> ${esc(['', 'Not much use for this scale.', 'Worth a go once the main drills are solid.', 'A useful drill for this scale.', 'One of the main drills for this scale.', 'One of the best drills for this scale: start here.'][drillRating(S.scale, p.id)])}</p>
      <div class="more">
      ${climbs.length ? `<label class="climbsel"><span>Climbing the neck</span><select id="dClimb"><option value="" ${isClimb() ? '' : 'selected'}>${isClimb() ? 'Off: back to the drill' : 'Off'}</option>${climbs.map((x) => opt(x.id, `${drillStars(S.scale, x.id)}  ${x.name}`, S.prac)).join('')}</select></label>` : ''}
      ${chs.length ? `<label class="climbsel"><span>Chord scale</span><select id="dChs"><option value="" ${isChScale() ? '' : 'selected'}>${isChScale() ? 'Off: back to the drill' : 'Off'}</option>${chs.map((x) => opt(x.id, `${drillStars(S.scale, x.id)}  ${x.name}`, S.prac)).join('')}</select></label>` : ''}
      </div>
    </div>`;
}
function transport(label = 'Start') {
  return `
    <div class="row"><button id="dGo" class="go ${run ? 'on' : ''}">${run ? '■ Stop' : `▶ ${label}`}</button></div>
    <div class="row"><button class="sq" id="dDown">−</button><span class="bpm" id="dBpm">${S.bpm} bpm</span><button class="sq" id="dUp">+</button><button id="dSub" class="sm">${SUBS[S.sub]}</button></div>
    <div class="row tg">
      <button id="dGuide" class="${S.guide ? 'on' : ''}">Play notes</button>
      <button id="dClick" class="${S.click ? 'on' : ''}">Click</button>
      <button id="dDrone" class="${S.drone ? 'on' : ''}">Drone ${esc(rootName())}</button><button id="dFifth" class="${S.fifth ? 'on' : ''}">+5th</button><button id="dTan" class="${S.drone && S.tanpura ? 'on' : ''}">Tanpura</button>
    </div>
    ${tanRow()}
    <div class="row tg">
      <button id="dLab">Show: ${LABEL[S.labels]}</button>
      ${S.labels === 'none' || S.labels === 'dot' || S.labels === 'root' ? '<button id="dPeek">Peek</button>' : ''}
      <button id="dZoom" class="${S.zoom ? 'on' : ''}" ${area.whole ? 'disabled' : ''}>Zoom</button>
    </div>`;
}

// the anchor box: the chords you'd actually play this scale over, each in a key and a progression
function anchorBlock(id = scId()) {
  const l = anchorsFor(id, data.root);
  if (!l.length) return '';
  return `<div class="anchor"><b>Anchor</b><span class="asub">Where you’d play ${esc(titleOf())}</span><ul>${l.map((a) => `<li><span class="ach">${esc(a.chord)}</span><span class="aw">${esc(a.where)}${a.from ? `<i> · start the scale on ${esc(a.from)}</i>` : ''}</span>${a.prog.length ? `<span class="apr">${a.prog.map((c) => (c.on ? `<b>${esc(c.name)}</b>` : esc(c.name))).join(' ')}</span>` : ''}</li>`).join('')}</ul>${A_WHY[id] ? `<p class="awhy"><b>Why this one</b> ${esc(A_WHY[id])}</p>` : ''}</div>`;
}

function drillPanel() {
  return `
    <div class="cap"><b>${esc(titleOf())}</b><span class="capb"><button id="dFit" class="tipsb fitb">Play it over</button><button id="dTips" class="tipsb">Tips</button></span></div>
    ${RATING[S.scale] ? `<div class="rate"><span>${stars(S.scale)}</span> ${esc(RATING[S.scale][1])}</div>` : ''}
    ${formula()}
    ${anchorBlock()}
    <div class="menus">
      <label class="k"><span>Key</span><select id="dKey">${keyOpts()}</select></label>
      <label><span>Scale</span><select id="dScale">${scaleOpts()}</select></label>
    </div>
    <div class="row"><button id="dRand" class="sm rand">Random scale and key</button><span class="small randnote">Common scales and keys come up more often.</span></div>
    ${where()}
    ${practiceBlock()}
    ${transport()}`;
}
// ---------- chords ----------
function chordText(w) {
  const ex = chordExample(w.id, S.ch.q);
  const exHTML = ex ? `<p class="ex"><span>Example in ${esc(titleOf())}, from the root</span><b>${esc(ex.map((g) => g.map((n) => n.lab).join(' ')).join(' · '))} …</b><i>${esc(ex.map((g) => g.map((n) => noteOf(n.iv)).join(' ')).join(' · '))} …</i></p>` : '';
  const prog = w.move ? `<p class="info">${w.id === 'cycle' ? `${esc(titleOf())} round the cycle: ${esc(Array.from({ length: 12 }, (_, i) => T.noteName(spellRoot((S.key + 5 * i) % 12, S.ch.q), true)).join(' '))}` : w.id === 'scale7' ? `The key of ${esc(rootName())} major` : `In ${esc(rootName())}: ${esc(progName(S.key, w.id === 'minor251'))}`}</p>` : '';
  return `<p class="desc">${esc(w.how)}</p>${w.priority ? `<p class="prio"><b>What to prioritise:</b> ${esc(w.priority)}</p>` : ''}${prog}${exHTML}<p class="why"><b>Why:</b> ${esc(w.why)}</p>`;
}
function chordsPanel() {
  const q = S.ch.q, list = workoutsFor(q), w = WK[S.ch.w];
  const one = workoutsFor(q, false), mov = workoutsFor(q, true);
  const ranked = one.filter((x) => x.rank(q)), extras = one.filter((x) => !x.rank(q));
  const mRanked = mov.filter((x) => x.rank(q)), mExtras = mov.filter((x) => !x.rank(q));
  const rk = w.rank(q), ofN = w.move ? mRanked.length : ranked.length;
  const item = (x) => `<li><button data-wk="${x.id}" class="${x.id === w.id ? 'on' : ''}">${esc(x.name)}${x.id === 'arpinv' ? ' <i>(3rd and 7th starts first)</i>' : ''}</button></li>`;
  const chips = (l) => `<div class="chips">${l.map((x) => `<button data-wk="${x.id}" class="${x.id === w.id ? 'on' : ''}">${esc(x.name)}</button>`).join('')}</div>`;
  const st = steps ? steps[S.ch.step] : null;
  return `
    <div class="cap"><b>${esc(titleOf())}</b><span class="cname">${esc(CHORD_NAME[q])}</span></div>
    ${formula()}
    <div class="menus">
      <label class="k"><span>Key</span><select id="dKey">${keyOpts()}</select></label>
      <label><span>Chord</span><select id="cQ">${CHORD_LIST.map(([g, l]) => `<optgroup label="${esc(g)}">${l.map(([id, nm]) => opt(id, nm, q)).join('')}</optgroup>`).join('')}</select></label>
    </div>
    <div class="order">
      <b>Practise in this order</b>
      <span>The usual advice from teachers: arpeggios first, then ${q.length && chordIvs(q).length === 3 ? 'triad inversions, then the CAGED forms' : 'shell voicings, then drop 2, then drop 3'}.</span>
      <ol>${ranked.map(item).join('')}</ol>
      ${extras.length ? `<span>Extras, once those are solid:</span>${chips(extras)}` : ''}
    </div>
    <div class="order">
      <b>Then: moving between chords</b>
      <span>Most chord practice is chords in motion, above all the ii–V–I. In ${esc(rootName())}: ${esc(progName(S.key))}; minor ${esc(progName(S.key, true))}. The usual order: guide tones, shells, drop 2, the minor ii–V–i.</span>
      <ol>${mRanked.map(item).join('')}</ol>
      ${mExtras.length ? `<span>Extras:</span>${chips(mExtras)}` : ''}
    </div>
    <div class="prac">
      <div class="pname">${esc(w.name)} <span class="rk">${rk ? `${w.move ? 'Moving between chords · ' : ''}Step ${rk} of ${ofN}` : 'Extra'}</span></div>
      <div class="flick"><button id="cPrev" aria-label="Previous workout">◀</button>
        <select id="cW"><optgroup label="One chord">${one.map((x) => opt(x.id, (x.rank(q) ? x.rank(q) + '. ' : 'Extra: ') + x.name, w.id)).join('')}</optgroup><optgroup label="Moving between chords">${mov.map((x) => opt(x.id, (x.rank(q) ? x.rank(q) + '. ' : 'Extra: ') + x.name, w.id)).join('')}</optgroup></select>
        <button id="cNext" aria-label="Next workout">▶</button></div>
      ${chordText(w)}
      ${st ? `<div class="stepnav"><button id="sPrev" aria-label="Previous grip">◀</button><div><b>Grip ${S.ch.step + 1} of ${steps.length}</b><span>${esc(st.text)}</span></div><button id="sNext" aria-label="Next grip">▶</button></div>` : ''}
    </div>
    ${w.kind === 'arp' || w.usesArea ? where() : `<p class="sub">${w.move ? 'This workout picks its own shapes on the neck' : 'This workout runs up the whole neck'}, so Where isn’t used.</p>`}
    ${transport(steps ? 'Start (a grip per bar)' : 'Start')}`;
}
function gamePanel() {
  const L = S.game.locks, p = PR[S.prac];
  const lock = (k) => `<button class="lock ${L[k] ? 'on' : ''}" data-lock="${k}" aria-label="Lock">${L[k] ? 'Held' : 'Hold'}</button>`;
  return `
    <div class="deal">
      <div class="dl"><div><i>Scale</i><b class="big">${esc(titleOf())}</b></div>${lock('scale')}</div>
      <div class="dl"><div><i>Key</i><b>${esc(rootName())}</b></div>${lock('key')}</div>
      <div class="dl"><div><i>Where</i><b>${esc(area.title)}</b><span>${esc(area.sub)}</span></div>${lock('area')}</div>
      <div class="dl"><div><i>Drill</i><b>${esc(p.name)} <span class="dstars">${drillStars(S.scale, p.id)}</span></b></div>${lock('prac')}</div>
      ${twist ? `<div class="twist">${esc(twist)}</div>` : ''}
    </div>
    <div class="row"><button id="gDeal" class="go deal-b">Deal ⟳</button></div>
    <div class="row"><label class="inl"><span>New deal</span><select id="gEvery">${[[0, 'when I tap Deal'], [2, 'every 2 bars'], [4, 'every 4 bars'], [8, 'every 8 bars'], [16, 'every 16 bars'], [32, 'every 32 bars']].map(([v, l]) => opt(v, l, S.game.every)).join('')}</select></label></div>
    <div class="row tg"><button id="gSet">Game settings</button><button id="dTips">Tips</button></div>
    <div class="howto">${drillText(p, false)}</div>
    ${formula()}
    ${anchorBlock()}
    ${transport()}
    <div class="count">${S.game.done} dealt</div>`;
}
// a number from 8 up names its note an octave higher: 2 → 9, ♭6 → ♭13
const above = (iv, n) => { if (n < 8) return iv; const d = Number(iv.replace(/[^0-9]/g, '')); return d >= 8 ? iv : iv.replace(/[0-9]+/, String(d + 7)); };
function numbersPanel() {
  if (!S.num.line) newLine();
  const line = placedLine();
  const pool = S.num.pool === 'group' ? GROUPS[groupOf(S.scale)][1] : S.num.pool === '7' ? ORDER.filter((id) => sizeOf(id) === 7) : ORDER;
  return `
    <div class="line">${line.map((x) => `<span class="nb ${x.iv ? '' : 'miss'}"><b>${x.n}</b><i>${x.iv ? esc(T.prettyIv(above(x.iv, x.n))) : '—'}</i></span>`).join('')}</div>
    <p class="howto">Play the numbers in order: degrees of the scale, 8 and up an octave higher. A dash means this scale has no such note: skip it.</p>
    <div class="row"><button id="nNew" class="go">New line</button></div>
    <div class="row"><button class="sq" id="nLess">−</button><span class="bpm">${S.num.len} notes</span><button class="sq" id="nMore">+</button></div>
    <div class="menus">
      <label><span>Numbers</span><select id="nTop">${[[7, '1 to 7'], [8, '1 to 8'], [9, 'Up to 9'], [13, 'Up to 13']].map(([v, l]) => opt(v, l, S.num.top)).join('')}</select></label>
      <label><span>Shape</span><select id="nStyle">${[['melodic', 'Mostly steps'], ['random', 'Any leaps'], ['chord', 'Chord tones']].map(([v, l]) => opt(v, l, S.num.style)).join('')}</select></label>
    </div>
    <div class="flick scl"><button id="nPrev" aria-label="Previous scale">◀</button><div class="sname"><b>${esc(titleOf())}</b><span>${pool.indexOf(S.scale) + 1} / ${pool.length}</span></div><button id="nNext" aria-label="Next scale">▶</button></div>
    ${formula()}
    ${anchorBlock()}
    <div class="menus">
      <label class="k"><span>Key</span><select id="dKey">${keyOpts()}</select></label>
      <label><span>Flick through</span><select id="nPool">${[['all', 'All scales'], ['group', 'This family'], ['7', '7-note scales']].map(([v, l]) => opt(v, l, S.num.pool)).join('')}</select></label>
    </div>
    ${where()}
    <div class="row tg"><button id="nHint" class="${S.num.hint ? 'on' : ''}">Show the line</button><button id="dTips">Tips</button></div>
    ${transport('Play the line')}`;
}

// ---------- continuous ----------
function contPanel() {
  const id = scId(), t = TIPS[id] || {}, n = CT.SPEEDS[S.cont.speed];
  const secs = Math.round((n * 4 * 60) / S.bpm);
  const ch = S.cont.prev && !tmp ? CT.diff(S.cont.prev, id) : [];
  // one note moved: say how; a bigger jump: the new notes and the ones that went
  const nw = ch.filter((c) => c.to).map((c) => `${T.prettyIv(c.to)} (${noteOf(c.to)})`), gone = ch.filter((c) => c.from).map((c) => T.prettyIv(c.from));
  const sw = tmp ? switchList(S.cont.cur).find((x) => x.sc === tmp.id && x.r === tmp.r) : null;
  const changedHTML = tmp ? `<p class="chgd"><span>Switched from ${esc(T.noteName(homeRoot(), true))} ${esc(nameOf(S.cont.cur))} to ${esc(swRoot(tmp.r))} ${esc(nameOf(tmp.id))}${sw?.ch ? ` (${esc(sw.ch)})` : ''}.</span> ${sw ? esc(sw.why) : ''} The changed notes are outlined in white on the neck. Tap ↩ to go back.</p>` : !S.cont.prev ? '' : ch.length === 1
    ? `<p class="chgd"><span>From ${esc(nameOf(S.cont.prev))}:</span> ${esc(CT.changeText(ch[0], noteOf))}.</p>`
    : `<p class="chgd"><span>From ${esc(nameOf(S.cont.prev))}:</span> ${nw.length ? `new ${esc(nw.join(', '))}` : ''}${nw.length && gone.length ? '; ' : ''}${gone.length ? `gone ${esc(gone.join(', '))}` : ''}${ch.length ? '' : 'same notes'}.</p>`;
  const colour = (t.colour || []).map((c) => `${T.prettyIv(c)} (${noteOf(c)})`);
  const tones = chordOf(id).map((iv) => T.prettyIv(iv)).join(' ');
  const nb = CT.neighbours(id);
  const list = practicesFor(id);
  return `
    <div class="cap"><b>${esc(titleOf())}</b><span class="capb"><button id="dFit" class="tipsb fitb">Play it over</button><button id="dTips" class="tipsb">Tips</button></span></div>
    ${RATING[id] ? `<div class="rate"><span>${stars(id)}</span> ${esc(BY[id].feel)}</div>` : ''}
    <div class="row"><button id="dGo" class="go ${run ? 'on' : ''}">${run ? '■ Stop' : '▶ Start'}</button><button id="ctNext" class="sm nextb">Next ▶</button></div>
    <label class="jump"><span>Mode</span><select id="cJump">${GROUPS.map(([g, ids]) => `<optgroup label="${esc(g)}">${ids.map((x) => opt(x, `${stars(x)}  ${nameOf(x)}`, S.cont.cur)).join('')}</optgroup>`).join('')}</select></label>
    <div class="row tg"><button id="cAuto" class="${S.cont.auto ? 'on' : ''}">${S.cont.auto ? 'Switching on' : 'Switching off'}</button></div>
    <div class="ccount" id="cCount">${countHTML(run ? run.cbar ?? null : null, contBars())}</div>
    ${formula()}
    ${changedHTML}
    ${anchorBlock(id)}
    <div class="ctips">
      ${colour.length ? `<p><b>Target</b> ${esc(colour.join(', '))}: the ${esc(nameOf(id))} sound. Land phrases on the chord tones ${esc(tones)}.</p>` : `<p><b>Target</b> the chord tones ${esc(tones)}.</p>`}
      ${runBlock(id)}
      ${switchBlock(id)}
      ${nb.length ? `<p><b>One note away</b></p><ul class="nb1">${nb.map((x) => `<li>${esc(CT.changeText(x.ch, noteOf))} <span>→ ${esc(nameOf(x.id))}</span></li>`).join('')}</ul>` : ''}
    </div>
    <div class="things"><b>Things to play</b><ul>${list.map((p) => `<li><button data-what="${p.id}" class="${drillRating(id, p.id) >= 4 ? 'best' : ''}">${esc(p.name)} <span class="dstars">${drillStars(id, p.id)}</span></button></li>`).join('')}</ul></div>
    <div class="menus">
      <label class="k"><span>Key</span><select id="dKey">${keyOpts()}</select></label>
      <label><span>Modes</span><select id="cSet">${CT.SETS.map(([v, l]) => opt(v, l, S.cont.set)).join('')}</select></label>
    </div>
    <p class="small">${esc({
      lad: 'Lydian down to Locrian one rung at a time (one note changes each switch), then back up, and so on.',
      ladr: 'One rung up or down at random each switch: one note changes.',
      xlad: 'Seventeen modes from the major, melodic minor, harmonic minor and harmonic major families, one note apart, bright to dark and back. The route climbs back up in places to reach them all.',
      xladr: 'The same seventeen modes: each switch moves at random to a mode one note away.',
    }[S.cont.set] || `${CT.poolOf(S.cont.set).length} scales, in random order; each comes up once before any repeats.`)}</p>
    <label class="speed"><span>Switch speed</span><div class="sl"><i>Slow</i><input type="range" id="cSpeed" min="0" max="${CT.SPEEDS.length - 1}" step="1" value="${S.cont.speed}"><i>Fast</i></div><b id="cSpeedL">${esc(speedLabel())}</b></label>
    <div class="crbox"><label><span>Call and response</span><select id="cCr">${[['off', 'Off'], ['eye', 'By eye: copy what lights up'], ['ear', 'By ear: copy what you hear']].map(([v, l]) => opt(v, l, S.cont.cr)).join('')}</select></label>
      ${S.cont.cr !== 'off' ? `<div class="chips">${CR.LEVELS.map((l) => `<button data-lvl="${l}" class="${S.cont.lvl === l ? 'on' : ''}">${CR.LEVEL_NAME[l]}</button>`).join('')}</div>
      <label class="inl"><span>Space to reply</span><select id="cGap">${[[1, 'Same as the call'], [2, 'Twice as long'], [3, '3 times as long'], [4, '4 times as long']].map(([v, l]) => opt(v, l, S.cont.gap)).join('')}</select></label>
      <p class="small">A ${callBars()}-bar riff in the mode, on the click, then ${replyBars()} bar${replyBars() > 1 ? 's' : ''} of space to play it back.${S.cont.cr === 'eye' ? ' The notes light up as they play and stay numbered while it’s your turn.' : ' Nothing lights up: find it by ear.'} Press Start.</p>` : ''}</div>
    ${where()}
    <div class="row"><button class="sq" id="dDown">−</button><span class="bpm" id="dBpm">${S.bpm} bpm</span><button class="sq" id="dUp">+</button></div>
    <div class="row tg">
      <button id="dClick" class="${S.click ? 'on' : ''}">Metronome</button>
      <button id="dDrone" class="${S.drone ? 'on' : ''}">Drone ${esc(rootName())}</button><button id="dFifth" class="${S.fifth ? 'on' : ''}">+5th</button><button id="dTan" class="${S.drone && S.tanpura ? 'on' : ''}">Tanpura</button>
      <button id="dLab">Show: ${LABEL[S.labels]}</button>
      ${S.labels === 'none' || S.labels === 'dot' || S.labels === 'root' ? '<button id="dPeek">Peek</button>' : ''}
    </div>
    ${tanRow()}
    ${strikeBlock()}
    ${mclBlock()}`;
}
// what to run over the drone: its arpeggio, the extended arpeggio (the mode in 3rds), 7th-chord arpeggios from the
// 3rd and 5th (the chord without its root), and the triads and 1-2-3-5 cells that hold the colour note
const SEMI_IV = ['1', 'b2', '2', 'b3', '3', '4', 'b5', '5', '#5', '6', 'b7', '7'];
// over the root, upper notes read as tensions: 2 → 9, 4 → 11, 6 → 13
const ext = (iv) => T.prettyIv(String(iv).replace(/^([b#]?)2$/, '$19').replace(/^([b#]?)4$/, '$111').replace(/^([b#]?)6$/, '$113'));
function runBlock(id) {
  const src = MD.CHORD_SRC[id] || id, ivs = ivsOf(src), r0 = rootName();
  const col = (TIPS[src]?.colour || []).map(semi);
  const items = [];
  // a note by semitones above the root, spelled from the mode (altered as players read it: A B♭ C C♯ E♭ F G)
  const ALT = ['1', 'b2', '2', 'b3', '3', '4', 'b5', '5', 'b6', '6', 'b7', '7'];
  const ivOf = (x) => (src === 'altered' ? ALT[x] : MD.ivName(src, x));
  const nm = (x) => noteOf(ivOf(x));
  const chordAt = (degs) => {
    // a chord on scale degrees (indexes into the scale), named from its lowest note
    const ss = degs.map((d) => semi(ivs[d % ivs.length]));
    const rel = ss.map((x) => SEMI_IV[(x - ss[0] + 12) % 12]);
    const q = T.recogniseChord(rel);
    const root = T.transpose(data.root, F.simpleIv(ivOf(ss[0])));
    const rootN = Math.abs(root.acc) > 1 ? T.enharmonic(root) : root;
    return { name: q ? T.pretty(T.chordSymbol(rootN, q)) : nm(ss[0]), notes: ss.map(nm).join(' '), over: ss.map((x) => (x === 0 ? '1' : ext(MD.ivName(src, x)))).join(' '), colour: ss.some((x) => col.includes(x)) };
  };
  const ct = chordOf(src);
  items.push(`<li><b>Its arpeggio:</b> ${esc(MD.tonicQ(src) ? T.pretty(T.chordSymbol(data.root, MD.tonicQ(src))) : r0)} (${esc(ct.map((iv) => nm(semi(iv))).join(' '))}). Land on these.</li>`);
  if (ivs.length === 7) {
    const all = [0, 2, 4, 6, 8, 10, 12].map((d) => ivs[d % 7]);
    // it is two arpeggios stacked: the mode's 7th chord, with the triad on the 2nd (9 11 13) on top
    const top = chordAt([1, 3, 5]);
    const low = chordAt([0, 2, 4, 6]);
    items.push(`<li><b>Extended arpeggio:</b> ${esc(all.map((iv, i) => (i < 4 ? T.prettyIv(iv) : ext(iv))).join(' '))} (${esc(all.map((iv) => nm(semi(iv))).join(' '))}). It’s just one arpeggio stacked on another: ${esc(low.name)} (${esc(low.notes)}), then a ${esc(top.name)} triad on top (${esc(top.notes)}), the ${esc(top.over.split(' ').join(', ').replace(/, ([^,]*)$/, ' and $1'))}. Run it up two octaves and back.</li>`);
    for (const [d, label] of [[2, 'From the 3rd'], [4, 'From the 5th']]) {
      const c = chordAt([d, d + 2, d + 4, d + 6]);
      items.push(`<li><b>${label}:</b> ${esc(c.name)} (${esc(c.notes)}) = ${esc(c.over)} over ${esc(r0)}. The chord without its root: it floats over the drone.</li>`);
    }
  }
  const tri = MD.triadsIn(src).filter((t) => t.r !== 0 && !t.hasRoot && t.colour && (t.suf === '' || t.suf === 'm')).slice(0, 2);
  if (tri.length) items.push(`<li><b>Triads with the colour note:</b> ${tri.map((t) => `${esc(nm(t.r) + t.suf)} (${esc(t.pcs.map(nm).join(' '))}) = ${esc(t.pcs.map((x) => ext(MD.ivName(src, x))).join(' '))}`).join('; ')}. Arpeggiate them over the drone.</li>`);
  const pcs = MD.pcsOf(src), cells = [];
  for (const r of pcs) for (const [kind, sh] of [['major', [0, 2, 4, 7]], ['minor', [0, 2, 3, 7]]]) { const ps = sh.map((x) => (r + x) % 12); if (ps.every((x) => pcs.includes(x)) && ps.some((x) => col.includes(x))) cells.push({ r, kind, ps }); }
  if (cells.length) items.push(`<li><b>1‑2‑3‑5 cells with the colour note:</b> ${cells.slice(0, 3).map((c) => `${esc(nm(c.r))} ${c.kind} (${esc(c.ps.map(nm).join(' '))})`).join(', ')}. Four notes at a time, one cell per beat.</li>`);
  return `<p><b>What to run</b></p><ul class="nb1">${items.join('')}</ul>`;
}
// quick switches: scales to flip into for a beat or a bar and come back from. [scale, semitones above this root, why]
const SW_KIND = {
  dom: ['mixolydian', 'lyd-dom', 'phryg-dom', 'mixo-b6', 'altered', 'dim-hw', 'bebop-dom', 'dom-pent', 'whole-tone', 'maj-blues'],
  min: ['dorian', 'aeolian', 'mel-min', 'harm-min', 'min-pent', 'm6-pent', 'blues', 'bebop-dor'],
  maj: ['ionian', 'lydian', 'lyd-aug', 'maj-pent', 'bebop-maj', 'harm-maj'],
  phr: ['phrygian', 'dorian-b2'],
  hd: ['locrian', 'locrian-n2'],
  dim: ['dim-wh'],
};
const SW = {
  dom: [
    ['mixolydian', 0, 'Home base for a dominant. Dropping back here after a tense scale makes the tension sound deliberate.'],
    ['altered', 0, 'Every tension at once (♭9 ♯9 ♯11 ♭13). A bar of it pulls hard back to the plain dominant: the jazz player’s favourite move before a resolution.'],
    ['dim-hw', 0, 'Symmetrical tension (♭9 ♯9 ♯11 with a natural 13). Its shapes repeat every three frets, so lines move easily, and it slides straight back.'],
    ['whole-tone', 0, 'Floating and unresolved (♯11 and ♯5): it suspends the harmony for a moment, so coming back feels like landing.'],
    ['lyd-dom', 0, 'The ♯11 brightens the dominant and removes its one clash (the 4 against the 3): subtle, modern, still a dominant.'],
    ['phryg-dom', 0, 'The ♭9 and ♭13 give a darker, exotic edge. Flipping between it and Mixolydian is a classic way to colour a long dominant vamp.'],
    ['min-pent', 0, 'The blues move: the ♭3 rubbing against the chord’s 3 is the sound of blues and rock over dominant chords.'],
  ],
  min: [
    ['dorian', 0, 'The natural 6 brightens the minor: the cool, hopeful side of minor, and the most common colour to move into in minor-key playing.'],
    ['aeolian', 0, 'Plain natural minor, with the ♭6 and ♭7: the sad side of minor and a neutral place to come back to.'],
    ['mel-min', 0, 'Its natural 7 is a leading note that pulls up to the root, and the natural 6 brightens it: a bittersweet, jazzy lift.'],
    ['harm-min', 0, 'The ♭6 and the leading-note 7 make the wide augmented 2nd between them: the dramatic classical and Middle-Eastern sound, best in a flash.'],
    ['phrygian', 0, 'The ♭2 sits a half step above the root and pulls down to it: dark and Spanish, a strong colour to use briefly.'],
    ['blues', 0, 'Adds the ♭5 blue note: grit and attitude in the middle of a modal line.'],
    ['min-pent', 0, 'Strip back to five notes with no half steps: phrases turn rhythmic and vocal, a good contrast to running the scale.'],
  ],
  maj: [
    ['ionian', 0, 'Plain major, home: its 4 grounds the sound after the brighter or bluesier colours.'],
    ['lydian', 0, 'The ♯4 removes the major scale’s one clash (the 4 against the 3), so it floats and shimmers: the classic film-music lift.'],
    ['lyd-aug', 0, 'A ♯5 on top of Lydian’s ♯4: brighter and more unstable still, so coming back feels resolved.'],
    ['maj-pent', 2, 'Major pentatonic from the 2nd gives 9 3 ♯11 13 7 over the root: the Lydian sound in five notes, and easy shapes.'],
    ['harm-maj', 0, 'The ♭6 borrowed from minor: the bittersweet sigh of a minor iv chord inside major.'],
    ['mixolydian', 0, 'The ♭7 turns it bluesy and rocky; a quick dip makes the major 7 sound brighter when you come back.'],
  ],
  phr: [
    ['phrygian', 0, 'The dark Spanish minor: the same ♭2 with a minor 3rd.'],
    ['phryg-dom', 0, 'The flamenco flip: switching the 3rd between major and minor over the same ♭2 is the heart of flamenco harmony.'],
    ['dorian-b2', 0, 'The ♭2 with a natural 6: dark at the bottom, brighter at the top.'],
    ['aeolian', 0, 'Plain natural minor with no ♭2: a release from the Phrygian tension.'],
    ['locrian', 0, 'The ♭5 means there’s no stable 5th at all: darker still, then back to solid ground.'],
  ],
  hd: [
    ['locrian', 0, 'The half-diminished sound with its ♭9: dark and unstable.'],
    ['locrian-n2', 0, 'The natural 9 smooths it out; many jazz players prefer this over half-diminished chords.'],
    ['phrygian', 0, 'Its natural 5th gives a moment of stability, then back to the uneasy ♭5.'],
    ['altered', 0, 'The altered sound (its ♭4 is heard as a major 3rd): the bridge from half-diminished into dominant tension.'],
  ],
  dim: [
    ['dim-wh', 0, 'The diminished chord’s own scale.'],
    ['dim-hw', 0, 'The other half of the symmetry: from the root it sounds like a dominant ♭9.'],
    ['whole-tone', 0, 'Another symmetrical scale, all whole steps: a strong contrast that resolves straight back.'],
  ],
};
// the quick switches for a mode, named from the home key: [{ sc, r, why, ch }]
function switchList(id) {
  const kinds = Object.keys(SW_KIND).filter((k) => SW_KIND[k].includes(id));
  if (id === 'phryg-dom') kinds.unshift('phr');
  const out = [], seen = new Set([id + ':0']);
  const pcs = MD.pcsOf(id).join();
  for (const par of ['ionian', 'mel-min', 'harm-min', 'harm-maj', 'maj-pent', 'min-pent']) for (let r = 1; r < 12; r++) {
    if (MD.pcsOf(par).map((x) => (x + r) % 12).sort((a, b) => a - b).join() !== pcs || seen.has(par + ':' + r)) continue;
    seen.add(par + ':' + r);
    out.push({ sc: par, r, why: 'The same notes from another home: the sound against the drone doesn’t change, but thinking in its shapes gives you fresh fingerings and lines.', ch: '', same: true });
  }
  for (const k of kinds) for (const [sc, r, why] of SW[k]) {
    if (seen.has(sc + ':' + r) || !BY[sc] || out.length >= 7) continue;
    seen.add(sc + ':' + r);
    const d = r === 0 ? CT.diff(id, sc) : [];
    // one note: say how it moves; more: the new notes and the ones that go
    const bySemi = (a, b) => semi(a) - semi(b);
    const nw = d.filter((c) => c.to).map((c) => c.to).sort(bySemi).map(T.prettyIv), gone = d.filter((c) => c.from).map((c) => c.from).sort(bySemi).map(T.prettyIv);
    const ch = d.length === 1 ? CT.changeText(d[0]) : d.length ? [nw.length ? `new ${nw.join(', ')}` : '', gone.length ? `gone ${gone.join(', ')}` : ''].filter(Boolean).join('; ') : '';
    out.push({ sc, r, why, ch });
  }
  out.push({ sc: id, r: 1, why: 'The same scale a half step up: side-slipping. Every note clashes with the drone, so a beat of it creates tension that resolves when you slide back down. It sounds deliberate if the phrase is strong.', ch: '', slip: true });
  return out;
}
const homeRoot = () => spell(S.key, S.cont.cur);
const swRoot = (r) => { const n = T.transposeSemis(homeRoot(), r); return T.noteName(Math.abs(n.acc) > 1 ? T.enharmonic(n) : n, true); };
const shortName = (sc) => nameOf(sc).replace(/ \(.*\)$/, '');
function switchBlock(id) {
  const items = switchList(id).map((x) => `<li><b>${esc(swRoot(x.r))} ${esc(nameOf(x.sc))}</b>${x.ch ? ` <span class="muted">(${esc(x.ch)})</span>` : ''}: ${esc(x.why)}</li>`);
  return `<p><b>Quick switches</b> <span class="muted">flip in for a beat or a bar, then come back (or tap them by the neck)</span></p><ul class="nb1">${items.join('')}</ul>`;
}
// the quick-switch buttons by the neck: tap one to show it, tap again (or ↩) to come back
function quickBar() {
  const list = switchList(S.cont.cur);
  const on = (x) => tmp && tmp.id === x.sc && tmp.r === x.r;
  return `<div class="qsw">${tmp ? `<button class="back" data-qback="1">↩ ${esc(T.noteName(homeRoot(), true))} ${esc(shortName(S.cont.cur))}</button>` : `<span class="ql">Quick switch</span>`}${list.map((x) => `<button data-qs="${x.sc}:${x.r}" class="${on(x) ? 'on' : ''}">${esc(swRoot(x.r))} ${esc(shortName(x.sc))}</button>`).join('')}</div>`;
}
// chords to strike in the mode on screen: the vamp, triads over the root pedal, quartal voicings, with grips
function strikeBlock() {
  const id = scId(), src = MD.CHORD_SRC[id] || id;
  const col = (TIPS[src]?.colour || []).map(semi);
  const r0 = rootName(), fig = (notes, cap) => (notes ? `<figure>${gripSVG(notes, null)}<figcaption>${esc(cap)}</figcaption></figure>` : '');
  const triName = (t) => `${T.pretty(nameSemis(t.r))}${t.suf}`;
  const q = MD.tonicQ(id), tonic = q ? T.pretty(T.chordSymbol(data.root, q)) : `${r0}`;
  const v = MD.vampTriad(src);
  const colNames = (t) => t.pcs.filter((p) => col.includes(p) && p !== 0).map((p) => `${nameSemis(p)}, the ${T.prettyIv(MD.ivName(src, p))}`);
  const tris = MD.triadsIn(src).filter((t) => t.r !== 0);
  const qu = MD.quartals(src);
  const qr = qu.roots.includes(0) ? 0 : qu.roots[0];
  const qgs = qu.roots.slice(0, 6).map((r) => fig(MD.quartalGrip(src, S.key, r, qu.shape, col), `4ths from ${nameSemis(r)}`)).filter(Boolean);
  // the tonic chord's 3rd and 7th (or 6th) with each colour note: shell voicings that say the mode
  const ct = chordOf(src).map(semi).filter((x) => x !== 0 && x !== 7);
  const colGrips = col.filter((c) => !ct.includes(c) && c !== 0).flatMap((c) => {
    const ups = [...ct.slice(0, 2), c];
    return [fig(MD.voiceOver(src, S.key, ups, col), `${tonic} + ${T.prettyIv(MD.ivName(src, c))}`), fig(MD.voiceOver(src, S.key, [...ct, c].slice(0, 4), col), `${tonic} + ${T.prettyIv(MD.ivName(src, c))}, fuller`)];
  }).filter(Boolean).filter((x, i, a) => a.indexOf(x) === i);
  // root + 5th (or the scale's ♭5/♯5) + octave or colour on top
  const pcs5 = MD.pcsOf(src), five = pcs5.includes(7) ? 7 : pcs5.includes(6) ? 6 : pcs5.includes(8) ? 8 : null;
  const tops = [...new Set([...col, ...MD.pcsOf(src).filter((x) => ![0, five].includes(x))])].filter((x) => x !== 0 && x !== five).slice(0, 5);
  const powGrips = five == null ? [] : tops.map((x) => fig(MD.voiceOver(src, S.key, [five, 0, x], col), `1 ${T.prettyIv(MD.ivName(src, five))} + ${T.prettyIv(MD.ivName(src, x))}`)).filter(Boolean);
  const quName = { sowhat: 'The “So What” voicing (three 4ths with a 3rd on top)', four: 'Four notes stacked in 4ths', three: 'Three notes stacked in 4ths' }[qu.kind];
  const open = MD.OPEN_NAME[S.key];
  return `<section class="strike">
    <b class="hd">Chords to strike in ${esc(titleOf())}</b>
    <p>Keep ${esc(r0)} in the bass, or let the drone hold it. Hit a chord on a strong beat, play a phrase, hit another: the chords are punctuation that keep restating the mode, so your lines can wander further.</p>
    ${v ? `<h4>The vamp</h4><p><b>${esc(tonic)} ↔ ${esc(triName(v))}/${esc(r0)}</b>. The ${esc(triName(v))} triad holds ${esc(colNames(v).join(' and '))}: the ${esc(nameOf(src))} sound. Rock between the two.</p>
      <div class="mgrips">${fig(MD.tonicGrip(data.root, q, col), tonic)}${fig(MD.pedalGrip(src, S.key, v.pcs, col), `${triName(v)}/${r0}`)}</div>` : ''}
    ${colGrips.length ? `<h4>Its own chord, coloured</h4><p>The ${esc(nameOf(src))} chord with its colour note in the voicing: strike it and the mode is stated in one go.</p>
      <div class="mgrips">${colGrips.join('')}</div>` : ''}
    ${tris.length ? `<h4>Triads over the ${esc(r0)} pedal</h4><p>Every triad in the mode, with ${esc(r0)} underneath. Each one is a different tension without leaving the mode; green notes are colour notes.</p>
      <div class="mgrips">${tris.map((t) => fig(MD.voiceOver(src, S.key, t.pcs, col), `${triName(t)}/${r0}`)).join('')}</div>` : ''}
    ${powGrips.length ? `<h4>Root, 5th and a colour</h4><p>Open, ringing chords: the root and 5th (or the scale’s own 5th) with one note on top. Hold the shape and let the top note move.</p>
      <div class="mgrips">${powGrips.join('')}</div>` : ''}
    ${qgs.length ? `<h4>Quartal: stacked 4ths</h4><p>${esc(quName)} fits on ${esc(qu.roots.map((r) => nameSemis(r)).join(', '))}. Slide it between them, as in “So What” and McCoy Tyner’s comping. It doesn’t pull toward any key, so the mode stays put.</p>
      <div class="mgrips">${qgs.join('')}</div>` : ''}
    ${open ? `<p>Your open ${esc(open)} string is the root: let it ring under fretted lines, a built-in tanpura.</p>` : ''}
  </section>`;
}
// the 1-2-3-5 cell: which ones live in this mode, what each says over the root, and how to practise them
function cellBlock() {
  const id = scId(), src = MD.CHORD_SRC[id] || id, pcs = MD.pcsOf(src), r0 = rootName();
  const col = (TIPS[src]?.colour || []).map(semi);
  const cells = [];
  for (const r of pcs) for (const [kind, sh] of [['major', [0, 2, 4, 7]], ['minor', [0, 2, 3, 7]]]) {
    const ps = sh.map((x) => (r + x) % 12);
    if (ps.every((x) => pcs.includes(x))) cells.push({ r, kind, ps, colour: ps.some((x) => col.includes(x)) });
  }
  const over = (c) => c.ps.map((x) => T.prettyIv(MD.ivName(src, x))).join(' ');
  const notes = (c) => c.ps.map((x) => nameSemis(x)).join(' ');
  const best = cells.filter((c) => c.r !== 0 && c.colour)[0];
  return `<h4>The 1‑2‑3‑5 cell</h4>
    <p>Four notes: a triad’s root, 2nd, 3rd and 5th (1‑2‑3‑5, or 1‑2‑♭3‑5 on a minor triad). It is the pattern Coltrane ran through “Giant Steps”, and McLaughlin builds lines out of it the same way: a small, singable unit you can move anywhere, instead of running the whole scale.</p>
    ${cells.length ? `<p>In ${esc(titleOf())} you can play one on ${esc(cells.length)} note${cells.length > 1 ? 's' : ''}. Each one, heard over the ${esc(r0)} drone, is a different set of colours:</p>
      <ul class="cells">${cells.map((c) => `<li class="${c.colour ? 'c' : ''}"><b>${esc(nameSemis(c.r))} ${c.kind}</b> <span>${esc(notes(c))}</span> <i>= ${esc(over(c))} over ${esc(r0)}</i></li>`).join('')}</ul>` : `<p>This scale has no 1‑2‑3‑5 cell inside it; use its triads as cells instead.</p>`}
    <p><b>How to practise it</b></p>
    <ol>
      <li>Play the cell from every note that has one, up through the position, one cell per beat in 16ths. The “1‑2‑3‑5 cells” drill in Things to play runs this through the scale.</li>
      <li>Alternate directions: one cell up (1‑2‑3‑5), the next down (5‑3‑2‑1). Then try the other orders: 3‑2‑1‑5, 1‑2‑5‑3, 5‑1‑2‑3. Each cell has 24.</li>
      <li>Play the four-note cells as triplets: the pattern now starts on a different part of the beat each time, the kind of rhythmic overlap McLaughlin uses.</li>
      <li>Superimpose: over the drone, play a cell that isn’t on the root.${best ? ` Here the ${esc(nameSemis(best.r))} ${esc(best.kind)} cell (${esc(notes(best))}) gives ${esc(over(best))}: it holds the colour note, so it says ${esc(nameOf(src))} without touching the root.` : ''} Then leave the mode with a cell from outside it (a half step up) and resolve back into one that’s inside.</li>
      <li>Take one cell and develop it for a few minutes: change the order, the rhythm and the accents before moving on.</li>
    </ol>`;
}
// how McLaughlin approaches a mode over a drone, with this mode's notes filled in
function mclBlock() {
  const id = scId(), src = MD.CHORD_SRC[id] || id, r0 = rootName();
  const t = TIPS[src] || {}, col = (t.colour || [])[0];
  const colTxt = col ? `${noteOf(col)} (the ${T.prettyIv(col)})` : null;
  const par = MD.PARENT[src];
  const parName = par != null ? T.noteName(spell((S.key - par + 12) % 12, 'ionian'), true) : null;
  const vName = par != null ? T.noteName(spell((S.key - par + 7 + 12) % 12, 'ionian'), true) : null;
  const pents = hiddenPents(src).map((x) => (x + 9) % 12);
  const inside = pents.includes(0) ? 0 : pents[0];
  const pentNames = pents.map((x) => nameSemis(x));
  return `<details class="mcl" ${S.cont.mclShut ? '' : 'open'} id="cMcl"><summary>Playing it like McLaughlin</summary>
    <ol>
      <li><b>Hear colours, not a scale.</b> Over the drone, sing the root, then each degree against it.${colTxt ? ` In ${esc(titleOf())} the colour note is ${esc(colTxt)}: lean on it, let it hang, then resolve it into a chord tone.` : ''}</li>
      ${par === 0 ? `<li><b>Keep it modal.</b> Ionian is the parent key itself, so a V7 → I only confirms it; what makes it sound modal rather than a pop tune is the pedal and the colour note. Keep coming back to ${esc(r0)} and end phrases on 1, 3, 5 or the colour note.</li>` : `<li><b>Don’t slip into the parent key.</b> ${parName ? `${esc(titleOf())} has the notes of ${esc(parName)} major, and anything that sounds like ${esc(vName)}7 → ${esc(parName)} pulls the ear to ${esc(parName)}: the mode vanishes.` : 'Anything that sounds like a V7 → I in another key recentres the ear there.'} Keep coming back to ${esc(r0)} and end phrases on 1, 3, 5 or the colour note.</li>`}
      <li><b>Let the chords set the mode; the line can be simple.</b> In Shakti, every chord he adds is chosen for how it colours the tanpura’s drone. In Mahavishnu he often ran pentatonic lines over modal chord riffs. ${pentNames.length ? `Here, the minor pentatonic${pentNames.length > 1 ? 's' : ''} on ${esc(pentNames.join(', '))} sit${pentNames.length > 1 ? '' : 's'} inside the mode: strike the vamp, then play ${pentNames.length > 1 ? 'those' : 'that'}.` : 'No pentatonic sits wholly inside this one, so use the triads above as your lines.'}</li>
      <li><b>Think in small cells.</b> Break the mode into four-note cells such as 1‑2‑3‑5. Take one and develop it rhythmically for minutes before changing it.</li>
      <li><b>Leave and come back on purpose.</b> A static vamp needs tension from you.${inside != null ? ` Slip the pentatonic up a half step for a beat or a bar (${esc(nameSemis((inside + 1) % 12))} minor pentatonic) and resolve back into ${esc(nameSemis(inside))} minor pentatonic.` : ' Side-slip a phrase up a half step and bring it back.'}</li>
      <li><b>Let rhythm tell the story.</b> Group notes in 5s and 7s across 4/4, displace the accents, and run long cycles that resolve on beat 1. He counts these in konnakol, the South Indian spoken rhythm (ta‑ka‑di‑mi for 4, ta‑ka‑ta‑ki‑ta for 5).</li>
    </ol>
    <h4>A daily routine</h4>
    <ol>
      <li>Drone only, no chords, slowly: land on the colour note and resolve it.</li>
      <li>Add the vamp (a looper, or strike it yourself): mix chord stabs with lines.</li>
      <li>Take one 3–4 note motif and develop it rhythmically for a few minutes before changing it.</li>
      <li>One superimposition: leave the mode and come back on purpose.</li>
    </ol>
    ${cellBlock()}
    <p class="small">Listen and transcribe: “Meeting of the Spirits” (Mahavishnu Orchestra, The Inner Mounting Flame) and anything by Shakti. His DVD This Is the Way I Do It covers his improvising and rhythm.</p>
  </details>`;
}

function render() {
  const v = upright();
  $app.className = v ? 'v' : 'h';
  const panel = S.mode === 'game' ? gamePanel() : S.mode === 'numbers' ? numbersPanel() : isCh() ? chordsPanel() : isCont() ? contPanel() : drillPanel();
  const keepScroll = $app.querySelector('.panel')?.scrollTop || 0;
  $app.innerHTML = `
    <header><h1>Scale Driller <button id="dHelp" class="help" aria-label="What everything does">?</button></h1>
      <div class="seg">${[['drill', 'Scales'], ['chords', 'Chords'], ['game', 'Game'], ['numbers', 'Numbers'], ['cont', 'Modal Mode']].map(([m, l]) => `<button data-mode="${m}" class="${S.mode === m ? 'on' : ''}">${l}</button>`).join('')}</div>
    </header>
    <div class="neckbox"></div>
    ${isCont() ? quickBar() : ''}
    <div class="panel">${panel}</div>`;
  $app.querySelector('.panel').scrollTop = keepScroll;
  drawNeck();
  bind();
}

function bind() {
  const $ = (id) => $app.querySelector('#' + id);
  const on = (id, ev, fn) => { const el = $(id); if (el) el[ev] = fn; };
  const redo = () => { save(); load(); changed(); syncDrone(); render(); };
  $app.querySelectorAll('[data-mode]').forEach((b) => (b.onclick = () => {
    if (S.mode === b.dataset.mode) return;
    S.mode = b.dataset.mode;
    if (S.mode === 'game' && !S.game.done) deal();
    redo();
  }));
  on('dKey', 'onchange', (e) => { S.key = Number(e.target.value); redo(); });
  on('dScale', 'onchange', (e) => { S.scale = e.target.value; redo(); });
  on('dNeckView', 'onclick', () => { S.neckDrill = S.neckDrill === false; save(); render(); });
  on('dRand', 'onclick', () => { const r = randomScaleKey(); S.scale = r.scale; S.key = r.key; seed = Math.random(); redo(); });
  on('dArea', 'onchange', (e) => { if (isCh()) S.ch.area = e.target.value; else if (isCont()) S.cont.area = e.target.value; else S.area = e.target.value; redo(); });
  // continuous
  const mcl = $('cMcl');
  if (mcl) mcl.ontoggle = () => { S.cont.mclShut = !mcl.open; save(); };
  $app.querySelectorAll('[data-what]').forEach((b) => (b.onclick = () => { const p = PR[b.dataset.what]; sheet(`${p.name} ${drillStars(scId(), p.id)}`, `<div class="howto">${drillText(p)}</div>`); }));
  on('cCr', 'onchange', (e) => { S.cont.cr = e.target.value; crShow = null; crPhase = null; lit = null; if (run) run.cr = null; save(); render(); });
  on('cJump', 'onchange', (e) => {
    if (e.target.value === S.cont.cur) return;
    S.cont.prev = S.cont.cur; S.cont.cur = e.target.value; S.cont.next = CT.stepFrom(S.cont, S.cont.set);
    tmp = null; if (run) run.cbar = 0;
    save(); load(); lit = null; syncDrone(); render();
  });
  $app.querySelectorAll('[data-qs]').forEach((b) => (b.onclick = () => {
    const [id, r] = b.dataset.qs.split(':');
    tmp = tmp && tmp.id === id && tmp.r === Number(r) ? null : { id, r: Number(r) };
    load(); lit = null; render();
  }));
  $app.querySelectorAll('[data-qback]').forEach((b) => (b.onclick = () => { tmp = null; load(); lit = null; render(); }));
  on('cAuto', 'onclick', () => { S.cont.auto = !S.cont.auto; if (run) run.cbar = 0; save(); render(); });
  on('cGap', 'onchange', (e) => { S.cont.gap = Number(e.target.value); if (run) run.cr = null; save(); render(); });
  $app.querySelectorAll('[data-lvl]').forEach((b) => (b.onclick = () => { S.cont.lvl = Number(b.dataset.lvl); if (run) run.cr = null; save(); render(); }));
  on('cSet', 'onchange', (e) => { S.cont.set = e.target.value; CT.restart(S.cont, S.cont.set); if (run) run.cbar = 0; redo(); });
  on('ctNext', 'onclick', () => { contSwitch(); if (run) run.cbar = 0; render(); });
  on('cSpeed', 'oninput', (e) => {
    S.cont.speed = Number(e.target.value); save();
    const n = CT.SPEEDS[S.cont.speed];
    $('cSpeedL').textContent = speedLabel();
    contCount();
  });
  // chords
  on('cQ', 'onchange', (e) => { S.ch.q = e.target.value; S.ch.step = 0; redo(); });
  const setWk = (id) => { S.ch.w = id; S.ch.step = 0; redo(); };
  $app.querySelectorAll('[data-wk]').forEach((b) => (b.onclick = () => setWk(b.dataset.wk)));
  on('cW', 'onchange', (e) => setWk(e.target.value));
  const flickWk = (d) => { const l = workoutsFor(S.ch.q); setWk(l[(l.findIndex((x) => x.id === S.ch.w) + d + l.length) % l.length].id); };
  on('cPrev', 'onclick', () => flickWk(-1));
  on('cNext', 'onclick', () => flickWk(1));
  const stepBy = (d) => { if (!steps) return; S.ch.step = (S.ch.step + d + steps.length) % steps.length; lit = null; save(); render(); };
  on('sPrev', 'onclick', () => stepBy(-1));
  on('sNext', 'onclick', () => stepBy(1));
  $app.querySelectorAll('[data-pos]').forEach((b) => (b.onclick = () => { posMap()[curArea()] = Number(b.dataset.pos); redo(); }));
  const flickPrac = (d) => { const l = practicesFor(S.scale); S.prac = l[(l.findIndex((p) => p.id === S.prac) + d + l.length) % l.length].id; seed = Math.random(); redo(); };
  on('dPrPrev', 'onclick', () => flickPrac(-1));
  on('dPrNext', 'onclick', () => flickPrac(1));
  on('dPrac', 'onchange', (e) => { if (!e.target.value) return; S.prac = e.target.value; seed = Math.random(); redo(); });
  $app.querySelectorAll('[data-sec]').forEach((b) => (b.onclick = () => { S.sec[S.prac] = b.dataset.sec === 'all' ? 'all' : Number(b.dataset.sec); redo(); }));
  // off: back to the last drill in one area
  const offExtra = () => { const l = practicesFor(S.scale).filter((x) => x.cat !== 'climb' && x.cat !== 'chscale'); S.prac = l.some((x) => x.id === S.lastDrill) ? S.lastDrill : l[0].id; seed = Math.random(); redo(); };
  on('dChs', 'onchange', (e) => { if (!e.target.value) return offExtra(); S.prac = e.target.value; seed = Math.random(); redo(); });
  on('dCsV', 'onchange', (e) => { S.cs[e.target.dataset.k] = e.target.value; redo(); });
  $app.querySelectorAll('[data-csmode]').forEach((b) => (b.onclick = () => { S.cs.mode = b.dataset.csmode; redo(); }));
  on('dClimb', 'onchange', (e) => { if (!e.target.value) return offExtra(); S.prac = e.target.value; seed = Math.random(); redo(); });
  // transport
  on('dGo', 'onclick', () => { if (run) stopRun(); else { changed(); startRun(); } render(); });
  const bpm = (d) => { S.bpm = Math.max(30, Math.min(260, S.bpm + d)); save(); $('dBpm').textContent = `${S.bpm} bpm`; if ($('cSpeedL')) { $('cSpeedL').textContent = speedLabel(); contCount(); } };
  on('dDown', 'onclick', () => bpm(-5));
  on('dUp', 'onclick', () => bpm(5));
  on('dSub', 'onclick', (e) => { S.sub = { 1: 2, 2: 3, 3: 4, 4: 1 }[S.sub]; save(); changed(); e.currentTarget.textContent = SUBS[S.sub]; if (run) startRun(); }); // a new subdivision starts again from a count-in, so the bar lines stay true
  on('dGuide', 'onclick', () => { S.guide = !S.guide; lit = null; save(); render(); });
  on('dClick', 'onclick', () => { S.click = !S.click; save(); render(); });
  on('dDrone', 'onclick', () => { S.drone = !S.drone; save(); syncDrone(); render(); });
  // the tanpura is the drone's other sound: tapping it turns the drone on as a tanpura, or back to the plain drone
  on('dFifth', 'onclick', () => { S.fifth = !S.fifth; save(); syncDrone(); render(); });
  on('dTanSp', 'oninput', (e) => { S.tanSpeed = Number(e.target.value); save(); A.setTanpuraCycle(tanCycle()); $('dTanL').textContent = `One round every ${tanCycle()} s`; });
  on('dTan', 'onclick', () => { if (!S.drone) { S.drone = true; S.tanpura = true; } else S.tanpura = !S.tanpura; save(); syncDrone(); render(); });
  on('dLab', 'onclick', () => { const i = LABELS.findIndex(([k]) => k === S.labels); S.labels = LABELS[(i + 1) % LABELS.length][0]; save(); render(); });
  const pk = $('dPeek');
  if (pk) {
    const down = (e) => { e.preventDefault(); peek = true; drawNeck(); };
    const up = () => { if (peek) { peek = false; drawNeck(); } };
    pk.onpointerdown = down; pk.onpointerup = up; pk.onpointerleave = up; pk.onpointercancel = up;
    pk.oncontextmenu = (e) => e.preventDefault();
  }
  on('dZoom', 'onclick', () => { S.zoom = !S.zoom; save(); render(); });
  on('dTips', 'onclick', openTips);
  on('dFit', 'onclick', openFit);
  on('dHelp', 'onclick', openHelp);
  // game
  on('gDeal', 'onclick', () => { deal(); render(); });
  on('gEvery', 'onchange', (e) => { S.game.every = Number(e.target.value); save(); });
  on('gSet', 'onclick', openGameSettings);
  $app.querySelectorAll('[data-lock]').forEach((b) => (b.onclick = () => { const k = b.dataset.lock; S.game.locks[k] = !S.game.locks[k]; save(); render(); }));
  // numbers
  on('nNew', 'onclick', () => { newLine(); changed(); render(); });
  on('nLess', 'onclick', () => { S.num.len = Math.max(2, S.num.len - 1); newLine(); changed(); render(); });
  on('nMore', 'onclick', () => { S.num.len = Math.min(16, S.num.len + 1); newLine(); changed(); render(); });
  on('nTop', 'onchange', (e) => { S.num.top = Number(e.target.value); newLine(); changed(); render(); });
  on('nStyle', 'onchange', (e) => { S.num.style = e.target.value; newLine(); changed(); render(); });
  on('nPool', 'onchange', (e) => { S.num.pool = e.target.value; save(); render(); });
  const flickScale = (d) => {
    const pool = S.num.pool === 'group' ? GROUPS[groupOf(S.scale)][1] : S.num.pool === '7' ? ORDER.filter((id) => sizeOf(id) === 7) : ORDER;
    const i = pool.indexOf(S.scale);
    S.scale = pool[i < 0 ? 0 : (i + d + pool.length) % pool.length];
    redo();
  };
  on('nPrev', 'onclick', () => flickScale(-1));
  on('nNext', 'onclick', () => flickScale(1));
  on('nHint', 'onclick', () => { S.num.hint = !S.num.hint; save(); render(); });
}

// ---------- sheets: tips and game settings ----------
function sheet(title, html, onBind) {
  const el = document.createElement('div');
  el.className = 'sheet';
  el.innerHTML = `<div class="sheetin"><div class="sh"><b>${esc(title)}</b><button class="x" aria-label="Close">✕</button></div><div class="sb">${html}</div></div>`;
  document.body.appendChild(el);
  const close = () => { el.remove(); render(); };
  el.querySelector('.x').onclick = close;
  el.onclick = (e) => { if (e.target === el) close(); };
  if (onBind) onBind(el, close);
}
function openTips() {
  const t = TIPS[scId()] || {}, sc = BY[scId()];
  const list = practicesFor(scId()).filter((p) => isBest(scId(), p.id));
  sheet(titleOf(), `
    ${formula()}
    <p class="feel">${esc(sc.feel)}</p>
    ${RATING[scId()] ? `<p class="rate"><span>${stars(scId())}</span> ${esc(RATING[scId()][1])}</p>` : ''}
    ${t.over ? `<h3>Play it over</h3><p>${esc(t.over)}</p>` : ''}
    ${t.colour ? `<h3>Its colour notes</h3><p>${t.colour.map((c) => `<span class="cn">${esc(T.prettyIv(c))}</span> ${esc(noteOf(c))}`).join(' &nbsp; ')}. Lean on them: they’re what makes it this scale. Green on the neck.</p>` : ''}
    ${t.think ? `<h3>Find it</h3><p>${esc(t.think)}</p>` : ''}
    ${t.tips ? `<h3>How to practise it</h3><ul>${t.tips.map((x) => `<li>${esc(x)}</li>`).join('')}</ul>` : ''}
    ${list.length ? `<h3>Best drills for it</h3><div class="chips">${list.map((p) => `<button data-go="${p.id}">★ ${esc(p.name)}</button>`).join('')}</div>` : ''}
  `, (el, close) => el.querySelectorAll('[data-go]').forEach((b) => (b.onclick = () => { S.prac = b.dataset.go; seed = Math.random(); save(); load(); changed(); close(); })));
}
// the chords this scale sounds good over: which chord tone the scale starts on, when it works, and grips for each
const FROM_NAME = { '1': 'root', b2: '♭9 (a half step above the root)', '2': '2nd (the 9th)', b3: '♭3', '3': '3rd', '4': '4th (the 11th)', '5': '5th', '6': '6th', b7: '♭7', '7': '7th' };
function openFit() {
  const list = FIT[scId()] || [];
  const body = list.map(([q, from, ctx]) => {
    const pc = ((S.key - semi(from)) % 12 + 12) % 12, root = spellRoot(pc, q);
    const sym = T.pretty(T.chordSymbol(root, q));
    const grips = gripsFor(root, q);
    return `<section class="fit">
      <h3 class="fith"><b>${esc(sym)}</b> <span>${from === '1' ? `${esc(titleOf())} from the chord’s root` : `${esc(titleOf())} starts on the chord’s ${esc(FROM_NAME[from] || T.prettyIv(from))}`}</span></h3>
      <p>${esc(ctx)}</p>
      <div class="chordtones">${T.getChord(q).ivs.map((iv) => `<span>${esc(T.prettyIv(iv))} <i>${esc(T.noteName(T.transpose(root, F.simpleIv(iv)), true))}</i></span>`).join('')}</div>
      <div class="grips">${grips.map((g) => `<figure>${gripSVG(g.notes, q)}<figcaption>${esc(g.label)}</figcaption></figure>`).join('')}</div>
    </section>`;
  }).join('');
  sheet(`Play ${titleOf()} over`, `<p class="small">The chords this scale suits, which note of each chord it starts on, and when it works. The grips show every note as an interval of the chord.</p>${body}`);
}
function openHelp() {
  const row = (t, d) => `<h3>${esc(t)}</h3><p>${d}</p>`;
  sheet('What everything does', `
    ${row('The neck', 'The scale in the area you picked. Big dots are the notes to play; the faint dots are the same scale elsewhere on the neck. Ringed dots are the roots. Colours: <b style="color:var(--amber)">root</b>, <b style="color:var(--cyan)">3rd</b>, <b style="color:var(--bone)">5th</b>, <b style="color:var(--rose)">7th</b>, <b style="color:var(--green)">the scale’s colour notes</b>, <b style="color:var(--violet)">the rest</b>.')}
    ${row('The row of coloured boxes', 'The scale’s formula: each degree (big) with its note in this key (small). G Dorian is 1 2 ♭3 4 5 6 ♭7, which is G A B♭ C D E F.')}
    ${row('Where', 'One CAGED shape: the five-fret area round one of the five chord shapes, so the CAGED letter just tells you where the roots sit. Two shapes joined: two neighbouring areas as one. 3 notes per string: seven long diagonal patterns, one from each note. Whole neck: everything. Zoom fills the screen with the area.')}
    ${row('The drill', 'A way of playing through the scale in that area: what to do, an example starting from the root (degrees, with the notes in this key under them; · separates one group from the next), and why it’s worth doing. ★ marks the drills that suit this scale best. ◀ ▶ step through every drill for the scale. The Two at once drills play two or three notes together (double stops): strike them at the same time and let them ring. Best for lists the scales a drill suits, the one on screen in amber.')}
    ${row('Climbing the neck', 'A second menu under the drills: exercises that travel the whole neck rather than staying in one area: diagonals (three notes a string), three octaves with a shift at each root, snaking through the five shapes, along one string, along two strings, and 3rds, 6ths and triads up the neck on the top strings. While one is picked the neck shows everything and Where doesn’t apply.')}
    ${row('Chord scale', 'A third menu: the triads or 7th chords built on every note of the scale (I, ii, iii … up to the octave and back), strummed one every two beats. In position keeps every chord in the area you picked, each in the inversion nearest the one before. Ascending plays them all in root position on the same strings, climbing the neck. Pick the voicing: close triads on any three neighbouring strings, or for 7ths drop 2, drop 3 or shells. The neck shows just the chord scale, with each chord’s notes joined.')}
    ${row('Start', 'Starts the metronome (after one bar of count-in). With Play notes on, the app also plays the drill in time and lights each note on the neck, so you can hear and see it before you play along. Turn Play notes off to play it yourself to the click.')}
    ${row('8ths / Triplets / 16ths', 'How many notes per click: one note per subdivision.')}
    ${row('Drone', 'A low held note on the key’s root (and its 5th if the scale has one), so you hear every note against home. Tanpura swaps it for a tanpura: four strings plucked round and round (the 5th, the root, the root, the low root), the way Indian music holds its tonic. If the scale has no 5th, the first string goes to the 4th, or to the root.')}
    ${row('Show', 'What the dots say: intervals, note names, plain dots, roots only, or nothing (test yourself). Hold Peek to look.')}
    ${row('Chords', 'One chord in one key, practised in the usual order of priority: the arpeggio through the shape, the arpeggio from every chord tone (3rd and 7th starts first), then shell voicings, drop 2 and drop 3 (for a triad: triad inversions on each string set, then the CAGED forms). Extras come after. Voicing workouts show one grip at a time: step through them with ◀ ▶, or press Start for one grip per bar.')}
    ${row('Game', 'Deals a random scale, key, area and drill. Hold keeps one of them the same on the next deal. New deal can come every few bars while the metronome runs. Game settings choose what gets dealt.')}
    ${row('Numbers', 'A line of scale degrees to play in order, e.g. 1 3 5 9 7 4. 8 and above are an octave up (9 is the 2nd an octave higher). The line stays put while ◀ ▶ change the scale, so the same shape of melody comes out in each scale. A crossed-out number isn’t in that scale: skip it. Show the line numbers its notes on the neck in order.')}
    ${row('Modal Mode', 'Pick a key and the mode changes by itself every few bars over a root drone, on the bar line. Modes: random from a set (every scale, three stars and up, four stars and up, the seven major modes), or the ladder: the seven modes from brightest (Lydian) to darkest (Locrian), one rung per switch so only one note changes. Straight through walks it down and back up; random steps go up or down a rung at random. The extended ladder adds the melodic minor, harmonic minor and harmonic major modes (seventeen in all). +5th adds the 5th to the drone (and tunes the tanpura’s first string to it). The note that just changed has a white outline on the neck; a hollow ring shows where it was. In the last bar before a switch, Next shows what is coming. Next ▶ switches straight away. Call and response plays a short riff in the mode, on the click, then leaves the same number of bars for you to play it back: by eye (the notes light up, then stay numbered while it’s your turn) or by ear (nothing lights). Five levels: Very easy is one bar of a few stepwise notes ending on the root; Easy one bar with 8ths and small skips; Medium two bars, mostly on the beat; Hard two bars of syncopated 8ths; Very hard two bars with 16th runs and odd groupings. Switches wait until a call and its reply are done. Below: chords to strike in the mode (a vamp, triads over the root, quartal voicings, with grips) and a guide to playing it like John McLaughlin.')}
    ${row('Anchor', 'The chords you’d actually play this scale over, in this key: the chord, where you’d meet it (ii in G major, a one-chord vamp…) and a progression with that chord in bold. When the scale doesn’t start on the chord’s root (A minor pentatonic over Dm7), it says which note of the chord to start the scale on. Play it over has grips for these chords.')}
    ${row('Tips', 'For this scale: what to play it over, its colour notes, how to find it, how to practise it, and its best drills.')}
  `);
}
function openGameSettings() {
  const g = S.game;
  const keyName = (i) => T.noteName(spell(i, 'ionian'), true);
  const chips = (name, items, sel) => `<div class="chips">${items.map(([v, l]) => `<button data-set="${name}" data-v="${v}" class="${sel.includes(v) ? 'on' : ''}">${esc(l)}</button>`).join('')}</div>`;
  const body = () => `
    <h3>Scales</h3>${chips('groups', GROUPS.map(([gname], i) => [i, gname]), g.groups)}
    <h3>Where on the neck</h3>${chips('areas', AREAS, g.areas)}
    <h3>Keys</h3>${chips('keys', Array.from({ length: 12 }, (_, i) => [i, keyName(i)]), g.keys)}
    <div class="chips"><button data-keys="all">All 12</button><button data-keys="common">Common (C G D A E F B♭ E♭)</button><button data-keys="flat">Flat keys</button></div>
    <h3>Kinds of practice</h3>${chips('cats', CATS, g.cats)}
    <p class="small">Runs: up and down, root to root, start anywhere, string skipping. Sequences: groups of 3 and 4, 3rds, 4ths, 6ths, 1‑2‑3‑5, pedal. Arpeggios: its chord, triads and 7ths on every note, extended, °7s. Vocabulary: run into chord tones, enclosures, hidden pentatonics, diminished cells, bebop descents. Two at once: 3rds, 4ths and 6ths as double stops, octaves, each note against the root, contrary motion together. Climbing the neck: diagonals, three octaves with shifts, shape to shape, one string, two strings, 3rds, 6ths and triads up the neck.</p>
    <h3>Twists</h3><div class="chips"><button data-twist="1" class="${g.twist ? 'on' : ''}">Add a twist to each deal (triplets, legato, say the degrees…)</button></div>`;
  sheet('Game settings', body(), (el) => {
    const rebind = () => {
      el.querySelectorAll('[data-set]').forEach((b) => (b.onclick = () => {
        const k = b.dataset.set, v = k === 'areas' || k === 'cats' ? b.dataset.v : Number(b.dataset.v);
        const arr = g[k];
        if (arr.includes(v)) { if (arr.length > 1) arr.splice(arr.indexOf(v), 1); } else arr.push(v);
        save(); el.querySelector('.sb').innerHTML = body(); rebind();
      }));
      el.querySelectorAll('[data-keys]').forEach((b) => (b.onclick = () => {
        g.keys = { all: [0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11], common: [0, 7, 2, 9, 4, 5, 10, 3], flat: [5, 10, 3, 8, 1] }[b.dataset.keys];
        save(); el.querySelector('.sb').innerHTML = body(); rebind();
      }));
      el.querySelector('[data-twist]').onclick = () => { g.twist = !g.twist; if (!g.twist) twist = null; save(); el.querySelector('.sb').innerHTML = body(); rebind(); };
    };
    rebind();
  });
}

// ---------- start ----------
load();
if (S.mode === 'game' && S.game.twist) twist = pick(TWISTS);
render();
let lastV = upright();
window.addEventListener('resize', () => { if (upright() !== lastV) { lastV = upright(); render(); } });
document.addEventListener('visibilitychange', () => {
  if (document.hidden) { stopRun(); if (droneAt != null) { A.stopDrone(); A.stopTanpura(); droneAt = null; } render(); }
});
// the drone needs a tap to start on iOS: pick it up again on the first touch after reopening
document.addEventListener('pointerdown', () => { if (S.drone && droneAt == null) syncDrone(); }, { capture: true });

if ('serviceWorker' in navigator) navigator.serviceWorker.register('sw.js').catch(() => {});
// stay current: if the site has a newer build than this one, drop the offline copy and reload (once per build)
async function checkUpdate() {
  try {
    const r = await fetch(`driller-version.json?t=${Date.now()}`, { cache: 'no-store' });
    const { v } = await r.json();
    if (!v || v === BUILD || sessionStorage.getItem('driller.reloaded') === v) return;
    sessionStorage.setItem('driller.reloaded', v);
    if (window.caches) for (const k of await caches.keys()) await caches.delete(k);
    const regs = (await navigator.serviceWorker?.getRegistrations?.()) || [];
    for (const reg of regs) await reg.update().catch(() => {});
    location.reload();
  } catch (e) { /* offline: carry on with this build */ }
}
checkUpdate();
document.addEventListener('visibilitychange', () => { if (!document.hidden) checkUpdate(); });
