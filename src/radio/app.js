// Chord Radio: where chords go, by ear. Two modes on one harmony brain (brain.js):
//   Radio — endless phrases in one key, every change named (or asked first), with the reason it happened.
//   Explore — left to right: the chord you're on, every reasonable next chord fanned out, weighted, each with its why.
import * as B from './brain.js';
import * as P from './play.js';
import { VOCAB, BY, CATS, TONICS, keyOf, chordName, fill } from './vocab.js';
import { chordSay } from './words.js';
import * as E from '../earium/engine.js';

const $ = (s, r = document) => r.querySelector(s);
const app = $('#radio');
const esc = (s) => String(s ?? '').replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
const SHOW = { C: 'C', Db: 'D♭', D: 'D', Eb: 'E♭', E: 'E', F: 'F', 'F#': 'F♯', G: 'G', Ab: 'A♭', A: 'A', Bb: 'B♭', B: 'B', 'C#': 'C♯', 'G#': 'G♯' };

const DEF = { mode: 'major', pc: 0, lv: 2, adv: 0.35, inst: 'guitar', space: 0.55, vvol: 0.7, voice: 'theo', ear: 'tell', secs: 5, lush: true };
let S;
try { S = { ...DEF, ...(JSON.parse(localStorage.getItem('chordradio') || 'null') || {}) }; } catch (e) { S = { ...DEF }; }
const save = () => { try { localStorage.setItem('chordradio', JSON.stringify(S)); } catch (e) { /* */ } };
const KEY = () => keyOf(S.pc, S.mode);
const keyLabel = () => `${SHOW[TONICS[S.mode][S.pc]]} ${S.mode}`;
const HOME = () => (S.mode === 'major' ? 'I' : 'i');
const opts = () => ({ lv: S.lv, adv: S.adv });
const ch = (id) => BY[S.mode][id];
const nm = (id) => chordName(KEY(), ch(id));
const col = (id) => CATS[ch(id).cat].col;

let view = 'home', lock = null;
async function wake(on) { try { if (on && navigator.wakeLock && !lock) lock = await navigator.wakeLock.request('screen'); if (!on && lock) { lock.release(); lock = null; } } catch (e) { /* */ } }

// ---------- small pieces ----------
const seg = (k, list, cur) => `<div class="seg">${list.map(([v, l]) => `<button data-set="${k}" data-v="${v}" class="${String(cur) === String(v) ? 'on' : ''}">${l}</button>`).join('')}</div>`;
const row = (label, body, note = '') => `<div class="row"><label>${label}</label>${body}${note ? `<p class="hint">${note}</p>` : ''}</div>`;
const advWord = (a) => (a < 0.2 ? 'plain' : a < 0.45 ? 'some colour' : a < 0.7 ? 'colourful' : 'adventurous');
const slider = (k, min, max, step, val, show) => `<div class="slide"><input type="range" data-set="${k}" min="${min}" max="${max}" step="${step}" value="${val}"><output>${show}</output></div>`;
const keySel = () => `<select class="key" data-set="pc">${TONICS[S.mode].map((n, i) => `<option value="${i}" ${i === S.pc ? 'selected' : ''}>${SHOW[n]}</option>`).join('')}</select>`;

function settings(full = true) {
  return `<section class="card">
    <h3>Key &amp; chords</h3>
    ${row('Key', `<div class="keyrow">${keySel()}${seg('mode', [['major', 'Major'], ['minor', 'Minor']], S.mode)}</div>`)}
    ${row('Chords', seg('lv', [[1, 'Simple map'], [2, 'Full map']], S.lv), S.lv === 1 ? 'The core chords of the key, the main borrowed chords and secondary dominants.' : `Every chord on the Key Map’s full ${S.mode} map: ${VOCAB[S.mode].length} chords, with slash chords, tritone subs and passing diminished chords.`)}
    ${row('Adventurousness', slider('adv', 0, 1, 0.05, S.adv, advWord(S.adv)), 'Low: the common moves. High: borrowed chords, subs and diminished chords get more of a chance.')}
  </section>
  ${full ? `<section class="card">
    <h3>Sound</h3>
    ${row('Instrument', `<div class="seg wrap">${E.INSTRUMENTS.map((i) => `<button data-set="inst" data-v="${i.id}" class="${S.inst === i.id ? 'on' : ''}">${i.name}</button>`).join('')}</div>`)}
    ${row('Richer chords', seg('lush', [[true, 'Ninths'], [false, 'As written']], S.lush), 'Ninths: sevenths sound with their 9th on top, the Key Map’s chords coloured as a player would.')}
    ${row('Space', slider('space', 0, 1, 0.05, S.space, S.space < 0.3 ? 'close' : S.space < 0.7 ? 'hall' : 'cathedral'))}
    ${row('Voice', seg('voice', [['theo', 'Theo'], ['device', 'Device'], ['off', 'Off']], S.voice))}
    ${row('Voice volume', slider('vvol', 0.1, 1, 0.05, S.vvol, Math.round(S.vvol * 100) + '%'))}
  </section>` : ''}`;
}

// ---------- home ----------
function home() {
  view = 'home'; stopAll();
  app.innerHTML = `
  <header class="hero"><h1>Chord Radio</h1><p>Hear where chords go, and why.</p></header>
  <button class="mode" data-go="radio"><span class="glyph">◉</span><span><b>Radio</b><small>Endless phrases in ${esc(keyLabel())}. A voice names every change and the reason for it, or asks you to hear it first.</small></span></button>
  <button class="mode" data-go="explore"><span class="glyph">⟿</span><span><b>Explore</b><small>Pick a chord and see every reasonable next chord, weighted by how likely it is, each with its why. Build a progression left to right.</small></span></button>
  ${settings(true)}
  <p class="foot">The chords are the Key Map’s. The weights are a teacher’s rules of thumb, not a song corpus: read them as “roughly how likely”.</p>`;
}

// ---------- the trail: chips, cadences, tension ----------
const W = 74;
function trailHTML(trail, { active = -1, tap = false, max = 99 } = {}) {
  const A = B.analyse(S.mode, trail);
  const from = Math.max(0, trail.length - max);
  const ids = trail.slice(from);
  const pts = ids.map((id, i) => `${i * W + W / 2},${(32 - B.tension(ch(id)) * 26).toFixed(1)}`).join(' ');
  return `<div class="trail" data-trail>
    <div class="strip" style="width:${ids.length * W}px">
      ${ids.map((id, i) => {
        const k = from + i, m = A.marks[k];
        return `<button class="chip ${k === active ? 'on' : ''} ${m.end ? 'end' : ''}" style="--c:${col(id)}" ${tap ? `data-rewind="${k}"` : ''}>
          <small class="cb">${m.bar === 1 ? `phrase ${m.phrase + 1}` : `bar ${m.bar}`}</small>
          <b>${esc(ch(id).num)}</b><span>${esc(nm(id))}</span>
          ${m.cad ? `<em class="${m.cad.deceptive ? 'dec' : ''}">${esc(m.cad.name.replace(' cadence', ''))}</em>` : ''}
        </button>`;
      }).join('')}
      <svg class="tension" width="${ids.length * W}" height="40" aria-hidden="true"><polyline points="${pts}" /></svg>
    </div>
  </div>`;
}
function scrollTrail() { const t = $('[data-trail]'); if (t) t.scrollLeft = t.scrollWidth; }
function contextHTML(trail) {
  const A = B.analyse(S.mode, trail);
  const pat = B.patternNow(S.mode, trail);
  const chips = [`<span class="ctx">Bar ${A.nextBar > B.PHRASE ? `${A.nextBar} — cadence overdue` : `${A.nextBar} of ${B.PHRASE} next`}</span>`];
  if (pat) chips.push(`<span class="ctx pat">${esc(pat.name)}: ${pat.seq.slice(0, -1).map((x) => esc(ch(x).num)).join(' – ')} → <b>${esc(ch(pat.next).num)}</b></span>`);
  if (A.owed) chips.push('<span class="ctx owe">Home still owed (deceptive cadence)</span>');
  if (trail.slice(-3).some((id) => ch(id).cat === 'mi')) chips.push('<span class="ctx mi">In the borrowed colour</span>');
  return `<div class="context">${chips.join('')}</div>`;
}

// ---------- Radio ----------
let R = null;
function radio() {
  view = 'radio';
  R = R && R.keyLabel === keyLabel() ? R : { trail: [], keyLabel: keyLabel(), playing: false, right: 0, total: 0, cur: null, prevV: null, timer: null, reveal: true, br: null, ask: null };
  drawRadio();
}
function drawRadio() {
  const cur = R.cur;
  const hidden = cur && !R.reveal;
  const c = cur ? ch(cur.id) : null;
  app.innerHTML = `
  <div class="bar"><button class="icon" data-go="home" aria-label="Back">‹</button><h2>Radio <small>${esc(keyLabel())}</small></h2><span></span></div>
  <section class="stage" style="--c:${c ? col(cur.id) : 'var(--gold)'}">
    ${!cur ? `<p class="idle">Press play. Phrases of up to ${B.PHRASE} bars in ${esc(keyLabel())}, each ending in a cadence.</p>`
      : hidden ? `<div class="num q">?</div><p class="name">${R.ask ? 'Which chord is this?' : 'Name it in your head…'}</p>`
      : `<div class="num">${esc(c.num)}</div><p class="name">${esc(nm(cur.id))} <span class="tag">${esc(CATS[c.cat].short)}</span></p>
         ${cur.cad ? `<p class="cad ${cur.cad.deceptive ? 'dec' : ''}">${esc(cur.cad.name)}</p>` : ''}
         <p class="why">${esc(fill(KEY(), cur.why || c.what))}</p>
         ${cur.mods?.length ? `<ul class="mods">${cur.mods.map((m) => `<li>${esc(fill(KEY(), m))}</li>`).join('')}</ul>` : ''}`}
    ${R.ask && hidden ? `<div class="answers">${R.ask.map((id) => `<button data-ans="${id}" style="--c:${col(id)}"><b>${esc(ch(id).num)}</b><span>${esc(nm(id))}</span></button>`).join('')}</div>` : ''}
    ${R.verdict && !hidden ? `<p class="verdict ${R.verdict.ok ? 'ok' : 'no'}">${R.verdict.ok ? 'Yes' : `You said ${esc(ch(R.verdict.said).num)}`}${R.total ? ` · ${R.right} of ${R.total}` : ''}</p>` : ''}
  </section>
  ${R.trail.length ? trailHTML(R.trail, { active: R.trail.length - 1, max: 16 }) : ''}
  ${R.trail.length ? contextHTML(R.trail) : ''}
  <div class="transport">
    <button class="big" data-r="toggle">${R.playing ? '❚❚' : '▶'}</button>
    <button class="icon" data-r="skip" aria-label="Next chord" ${R.playing ? '' : 'disabled'}>⏭</button>
  </div>
  <section class="card">
    ${row('Ear', seg('ear', [['tell', 'Tell me'], ['pause', 'Pause, then tell'], ['ask', 'Ask me']], S.ear), { tell: 'Each change is named as it lands, with why it happened.', pause: 'A few seconds to name it in your head, then the answer.', ask: 'Tap what you heard: the choices are the other places the music could have gone.' }[S.ear])}
    ${row('Each chord', slider('secs', 3, 12, 0.5, S.secs, S.secs + ' s'))}
  </section>
  ${settings(false)}`;
  scrollTrail();
}
function radioStep(first = false) {
  clearTimeout(R.timer);
  if (!R.playing || view !== 'radio') return;
  let id, why = '', mods = [], br = null;
  if (first || !R.trail.length) { id = HOME(); why = ch(id).what; }
  else {
    br = B.branches(S.mode, R.trail, { ...opts(), max: 30, min: 0 });
    const b = B.pick(br); id = b.id; why = b.why; mods = b.mods;
  }
  const prev = R.trail[R.trail.length - 1];
  R.trail.push(id); if (R.trail.length > 64) R.trail = R.trail.slice(-64);
  const A = B.analyse(S.mode, R.trail);
  const mk = A.marks[A.marks.length - 1];
  R.cur = { id, why, mods, cad: mk.cad };
  const v = P.voiceNext(R.prevV, P.specOf(KEY(), ch(id), S.lush)); R.prevV = v;
  const t = P.now() + 0.05;
  P.sound(v, t);
  const groups = chordSay(S.mode, ch(id), prev);
  P.prefetch(groups);
  const hold = S.secs * (mk.end ? 1.7 : 1);
  R.verdict = null;
  const next = (from, spoke) => { const wait = Math.max(hold - (P.now() - t), (spoke ? spoke - P.now() : 0) + 0.8); R.timer = setTimeout(() => radioStep(), wait * 1000); };
  if (S.ear === 'tell' || first || !br) {
    R.reveal = true; R.ask = null; drawRadio();
    P.say(S, groups, t + 0.5).then((end) => next(t, end));
  } else if (S.ear === 'pause') {
    R.reveal = false; R.ask = null; drawRadio();
    const gap = Math.min(3, S.secs * 0.55);
    R.timer = setTimeout(() => { R.reveal = true; drawRadio(); P.say(S, groups, P.now() + 0.05).then((end) => next(t, end)); }, gap * 1000);
  } else {
    R.reveal = false;
    const others = br.filter((b) => b.id !== id).slice(0, 3).map((b) => b.id);
    const pool = VOCAB[S.mode].filter((c) => c.lv <= S.lv && c.id !== id && !others.includes(c.id) && c.id !== prev);
    while (others.length < 3 && pool.length) others.push(pool.splice(Math.floor(Math.random() * pool.length), 1)[0].id);
    R.ask = [id, ...others].sort(() => Math.random() - 0.5);
    R.answer = (said) => {
      R.total++; const ok = said === id; if (ok) R.right++;
      R.verdict = { ok, said }; R.reveal = true; R.ask = null; drawRadio();
      P.say(S, groups, P.now() + 0.05).then((end) => { const wait = Math.max(2.5, (end ? end - P.now() : 0) + 1.2); R.timer = setTimeout(() => radioStep(), wait * 1000); });
    };
    drawRadio();
  }
}
async function radioToggle() {
  if (R.playing) { R.playing = false; clearTimeout(R.timer); P.stop(); wake(false); drawRadio(); return; }
  await P.start(S); R.playing = true; wake(true);
  if (R.ask && R.cur) { P.sound(R.prevV, P.now() + 0.05); drawRadio(); return; }
  radioStep(!R.trail.length);
}

// ---------- Explore ----------
let X = null;
function explore() {
  view = 'explore';
  if (!X || X.keyLabel !== keyLabel()) X = { trail: [], keyLabel: keyLabel(), open: null, undo: [] };
  drawExplore();
}
function startPicker() {
  const groups = Object.keys(CATS).map((cat) => [cat, VOCAB[S.mode].filter((c) => c.cat === cat && c.lv <= S.lv)]).filter(([, l]) => l.length);
  return `<p class="lead">Start on any chord. Home is the usual place to begin.</p>
  ${groups.map(([cat, list]) => `<h3 class="cathead" style="--c:${CATS[cat].col}">${CATS[cat].name}</h3>
    <div class="pick">${list.map((c) => `<button data-startx="${c.id}" style="--c:${CATS[c.cat].col}" class="${c.home ? 'home' : ''}"><b>${esc(c.num)}</b><span>${esc(nm(c.id))}</span></button>`).join('')}</div>`).join('')}`;
}
function drawExplore() {
  const T = X.trail;
  if (!T.length) {
    app.innerHTML = `<div class="bar"><button class="icon" data-go="home" aria-label="Back">‹</button><h2>Explore <small>${esc(keyLabel())}</small></h2><span></span></div>${startPicker()}`;
    return;
  }
  const curId = T[T.length - 1], c = ch(curId);
  const br = B.branches(S.mode, T, opts());
  const ghost = B.ghost(S.mode, T, opts());
  X.br = br;
  app.innerHTML = `
  <div class="bar"><button class="icon" data-go="home" aria-label="Back">‹</button><h2>Explore <small>${esc(keyLabel())}</small></h2><span></span></div>
  ${trailHTML(T, { active: T.length - 1, tap: true })}
  <p class="tiny">Tap a chord above to step back to it. The line under the chords is the tension.</p>
  ${contextHTML(T)}
  <section class="tree" data-tree>
    <svg class="links" data-links aria-hidden="true"></svg>
    <div class="node" data-node style="--c:${col(curId)}"><b>${esc(c.num)}</b><span>${esc(nm(curId))}</span><small>${esc(CATS[c.cat].short)}</small></div>
    <div class="branches">
      ${br.map((b) => `<div class="br ${X.open === b.id ? 'open' : ''}" data-br="${b.id}" style="--c:${col(b.id)}">
        <button class="brhead" data-tapbr="${b.id}">
          <span class="bn"><b>${esc(b.ch.num)}</b><span>${esc(nm(b.id))}</span></span>
          <span class="pct">${Math.round(b.p * 100)}%</span>
          <span class="meter"><i style="width:${Math.max(3, Math.round(b.p * 100 / br[0].p))}%"></i></span>
          <span class="bwhy">${esc(fill(KEY(), b.why))}</span>
        </button>
        ${X.open === b.id ? `<div class="more">
          ${b.mods.length ? `<ul class="mods">${b.mods.map((m) => `<li>${esc(fill(KEY(), m))}</li>`).join('')}</ul>` : ''}
          <p class="what"><span class="tag">${esc(CATS[b.ch.cat].name)}</span> ${esc(fill(KEY(), b.ch.what))}</p>
          <div class="acts"><button class="go" data-add="${b.id}">Add ${esc(b.ch.num)} ›</button><button data-hear="${b.id}">Hear the change again</button></div>
        </div>` : ''}
      </div>`).join('')}
      ${br.rest.n ? `<p class="rest">${br.rest.n} rarer move${br.rest.n > 1 ? 's' : ''}, ${Math.round(br.rest.p * 100)}% together: ${br.rest.ids.map((id) => esc(ch(id).num)).join(' · ')}</p>` : ''}
    </div>
  </section>
  ${ghost.length ? `<button class="ghost" data-ghost>Most likely way ${ch(ghost[ghost.length - 1]).home ? 'home' : 'on'}: ${ghost.map((id) => `<b>${esc(ch(id).num)}</b>`).join(' → ')} <span>▶</span></button>` : ''}
  <div class="transport">
    <button class="big" data-x="play" aria-label="Play the progression">▶</button>
    <button class="icon" data-x="undo" aria-label="Undo" ${X.undo.length ? '' : 'disabled'}>↶</button>
    <button class="icon" data-x="clear" aria-label="Start again">✕</button>
  </div>
  <section class="card">${row('Adventurousness', slider('adv', 0, 1, 0.05, S.adv, advWord(S.adv)), 'Changes the weights live: try it with the branches in view.')}</section>`;
  scrollTrail();
  requestAnimationFrame(drawLinks);
}
function drawLinks() {
  const tree = $('[data-tree]'), svg = $('[data-links]'), node = $('[data-node]');
  if (!tree || !svg || !node) return;
  const T = tree.getBoundingClientRect(), N = node.getBoundingClientRect();
  svg.setAttribute('width', T.width); svg.setAttribute('height', T.height);
  const x1 = N.right - T.left, y1 = N.top + N.height / 2 - T.top;
  const top = X.br[0]?.p || 1;
  svg.innerHTML = X.br.map((b) => {
    const el = $(`[data-br="${b.id}"] .brhead`); if (!el) return '';
    const R = el.getBoundingClientRect();
    const x2 = R.left - T.left, y2 = R.top + Math.min(R.height / 2, 24) - T.top;
    const w = 1.2 + 9 * (b.p / top);
    return `<path d="M${x1},${y1} C${x1 + (x2 - x1) * 0.55},${y1} ${x2 - (x2 - x1) * 0.55},${y2} ${x2},${y2}" stroke="${col(b.id)}" stroke-width="${w.toFixed(1)}" stroke-opacity="${(0.35 + 0.6 * (b.p / top)).toFixed(2)}" fill="none" stroke-linecap="round"/>`;
  }).join('');
}
// hear the move from the chord you're on to id (and the chord before, for context)
async function hearMove(id) {
  await P.start(S);
  const seq = [...X.trail.slice(-2), id].map(ch);
  const vs = P.voiceAll(KEY(), [...X.trail.slice(-6).slice(0, -2).map(ch), ...seq], S.lush).slice(-seq.length);
  P.stop(0.3);
  let t = P.now() + 0.12;
  vs.forEach((v, i) => { P.sound(v, t, { stagger: 0.18 }); t += i === vs.length - 1 ? 0 : 1.25; });
  clearTimeout(X.rel); X.rel = setTimeout(() => P.stop(2), (t - P.now() + 3.2) * 1000);
}
async function playSeq(ids, onStep) {
  await P.start(S);
  P.stop(0.3);
  const vs = P.voiceAll(KEY(), ids.map(ch), S.lush);
  let t = P.now() + 0.12;
  clearTimeout(X.rel); (X.steps || []).forEach(clearTimeout); X.steps = [];
  vs.forEach((v, i) => { P.sound(v, t, { stagger: 0.2 }); const at = (t - P.now()) * 1000; X.steps.push(setTimeout(() => onStep && onStep(i), at)); t += 1.6; });
  X.rel = setTimeout(() => P.stop(2.5), (t - P.now() + 1.5) * 1000);
}
function addChord(id) {
  X.undo.push([...X.trail]);
  const prev = X.trail[X.trail.length - 1];
  X.trail.push(id); X.open = null;
  drawExplore();
  P.start(S).then(() => {
    const vs = P.voiceAll(KEY(), X.trail.slice(-6).map(ch), S.lush);
    P.sound(vs[vs.length - 1], P.now() + 0.05);
    clearTimeout(X.rel); X.rel = setTimeout(() => P.stop(2), 4500);
    P.say(S, chordSay(S.mode, ch(id), prev), P.now() + 0.5);
  });
}

function stopAll() {
  if (R) { R.playing = false; clearTimeout(R.timer); }
  if (X) { clearTimeout(X.rel); (X.steps || []).forEach(clearTimeout); }
  P.stop(0.8); wake(false);
}

// ---------- events ----------
app.addEventListener('click', async (e) => {
  const b = e.target.closest('button'); if (!b) return;
  const d = b.dataset;
  if (d.go) { if (d.go === 'home') home(); else { stopAll(); d.go === 'radio' ? radio() : explore(); } window.scrollTo(0, 0); return; }
  if (d.set && d.v !== undefined) {
    const k = d.set, v = d.v;
    S[k] = typeof DEF[k] === 'number' ? Number(v) : typeof DEF[k] === 'boolean' ? v === 'true' : v;
    save();
    if (k === 'inst' || k === 'space') { if ((R && R.playing) || view === 'home') await P.start(S); }
    redraw(); return;
  }
  if (d.r === 'toggle') return radioToggle();
  if (d.r === 'skip') { if (R.ask) return; P.stop(0.4); radioStep(); return; }
  if (d.ans) { R.answer && R.answer(d.ans); return; }
  if (d.startx) { X.trail = [d.startx]; X.undo = []; drawExplore(); await P.start(S); const v = P.voiceNext(null, P.specOf(KEY(), ch(d.startx), S.lush)); P.sound(v, P.now() + 0.05); clearTimeout(X.rel); X.rel = setTimeout(() => P.stop(2), 4000); return; }
  if (d.tapbr) { const was = X.open === d.tapbr; X.open = was ? null : d.tapbr; drawExplore(); if (!was) hearMove(d.tapbr); return; }
  if (d.add) return addChord(d.add);
  if (d.hear) return hearMove(d.hear);
  if (d.rewind !== undefined) { const k = Number(d.rewind); if (k === X.trail.length - 1) return; X.undo.push([...X.trail]); X.trail = X.trail.slice(0, k + 1); X.open = null; drawExplore(); return; }
  if (b.hasAttribute('data-ghost')) { const g = B.ghost(S.mode, X.trail, opts()); playSeq([X.trail[X.trail.length - 1], ...g]); return; }
  if (d.x === 'play') {
    playSeq(X.trail, (i) => { document.querySelectorAll('.trail .chip').forEach((el, j) => el.classList.toggle('on', j === i)); const el = document.querySelectorAll('.trail .chip')[i]; el && el.scrollIntoView({ block: 'nearest', inline: 'center', behavior: 'smooth' }); });
    return;
  }
  if (d.x === 'undo') { if (X.undo.length) { X.trail = X.undo.pop(); X.open = null; drawExplore(); } return; }
  if (d.x === 'clear') { X.undo.push([...X.trail]); X.trail = []; X.open = null; P.stop(0.8); drawExplore(); return; }
});
app.addEventListener('input', (e) => {
  const el = e.target; if (!el.dataset.set) return;
  const k = el.dataset.set;
  if (el.type === 'range') {
    S[k] = Number(el.value); save();
    const out = el.parentElement.querySelector('output');
    if (out) out.textContent = k === 'adv' ? advWord(S.adv) : k === 'secs' ? S.secs + ' s' : k === 'vvol' ? Math.round(S.vvol * 100) + '%' : S.space < 0.3 ? 'close' : S.space < 0.7 ? 'hall' : 'cathedral';
    if (k === 'space') E.setSpace(S.space);
    if (k === 'adv' && view === 'explore' && X.trail.length) { clearTimeout(X.redraw); X.redraw = setTimeout(drawExplore, 120); }
  }
});
app.addEventListener('change', (e) => {
  const el = e.target;
  if (el.dataset.set === 'pc') { S.pc = Number(el.value); save(); redraw(); }
});
function redraw() {
  if (view === 'home') home();
  else if (view === 'radio') { if (R.keyLabel !== keyLabel()) { stopAll(); R = null; radio(); } else drawRadio(); }
  else explore();
}
window.addEventListener('resize', () => { if (view === 'explore') requestAnimationFrame(drawLinks); });
document.addEventListener('visibilitychange', async () => { if (!document.hidden && R && R.playing) { try { await P.start(S); wake(true); } catch (e) { /* */ } } });
if ('serviceWorker' in navigator && location.protocol !== 'file:') navigator.serviceWorker.register('sw.js').catch(() => {});

home();
