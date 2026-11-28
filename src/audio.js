import { swingFrac, slotOffsets } from './rhythm.js';
export { swingFrac };
// Web Audio engine: Karplus-Strong guitar, soft keys, metronome, drone, event player.
let ctx = null;
let master = null;     // every voice goes in here
let guitarBus = null;  // plucked strings go through a guitar-body EQ first
let irBuf = null;
let hallIn = null;    // a long, dark hall for the ambient pad and bells (a send)
let hallBuf = null;
const pluckCache = new Map();

// small-room reverb impulse: decaying stereo noise, generated once
function roomIR(c) {
  if (irBuf) return irBuf;
  const len = Math.floor(c.sampleRate * 1.6);
  irBuf = c.createBuffer(2, len, c.sampleRate);
  for (let ch = 0; ch < 2; ch++) {
    const d = irBuf.getChannelData(ch);
    let lp = 0;
    for (let i = 0; i < len; i++) {
      const t = i / c.sampleRate;
      lp = lp * 0.6 + (Math.random() * 2 - 1) * 0.4;           // darker tail
      d[i] = lp * Math.pow(1 - i / len, 2.2) * Math.exp(-t * 2.2) * (i < 80 ? i / 80 : 1);
    }
  }
  return irBuf;
}
// a long hall: 5 s of decorrelated noise, darkening and fading slowly, a short pre-delay
function hallIR(c) {
  if (hallBuf) return hallBuf;
  const len = Math.floor(c.sampleRate * 5), pre = Math.floor(c.sampleRate * 0.025);
  hallBuf = c.createBuffer(2, len, c.sampleRate);
  for (let ch = 0; ch < 2; ch++) {
    const d = hallBuf.getChannelData(ch);
    let lp = 0;
    for (let i = pre; i < len; i++) {
      const t = (i - pre) / c.sampleRate;
      const k = 0.35 + 0.6 * Math.min(1, t / 2.5); // the tail gets darker
      lp = lp * k + (Math.random() * 2 - 1) * (1 - k);
      d[i] = lp * Math.exp(-t * 1.35) * (i - pre < 400 ? (i - pre) / 400 : 1) * 2.2;
    }
  }
  return hallBuf;
}
function buildBus() {
  const c = ctx;
  master = c.createGain(); master.gain.value = 0.85;
  const comp = c.createDynamicsCompressor(); comp.threshold.value = -16; comp.knee.value = 12; comp.ratio.value = 3; comp.attack.value = 0.004; comp.release.value = 0.2;
  const dry = c.createGain(); dry.gain.value = 1;
  const verb = c.createConvolver(); verb.buffer = roomIR(c);
  const wet = c.createGain(); wet.gain.value = 0.16;
  master.connect(dry).connect(comp);
  master.connect(verb).connect(wet).connect(comp);
  hallIn = c.createGain(); hallIn.gain.value = 1;
  const hall = c.createConvolver(); hall.buffer = hallIR(c);
  const hallWet = c.createGain(); hallWet.gain.value = 0.55;
  hallIn.connect(hall).connect(hallWet).connect(comp);
  comp.connect(c.destination);
  // guitar body: a little low-mid warmth, tame the harsh upper mids and fizz
  guitarBus = c.createGain(); guitarBus.gain.value = 1;
  const body = c.createBiquadFilter(); body.type = 'peaking'; body.frequency.value = 120; body.Q.value = 0.9; body.gain.value = 3.5;
  const mid = c.createBiquadFilter(); mid.type = 'peaking'; mid.frequency.value = 2400; mid.Q.value = 1.2; mid.gain.value = -3;
  const air = c.createBiquadFilter(); air.type = 'highshelf'; air.frequency.value = 6500; air.gain.value = -7;
  guitarBus.connect(body).connect(mid).connect(air).connect(master);
}
export function audioCtx() {
  if (!ctx) {
    const AC = window.AudioContext || window.webkitAudioContext;
    ctx = new AC({ latencyHint: 'interactive' });
    buildBus();
  }
  return ctx;
}
// iOS home-screen apps: a looping silent <audio> element puts the page in the "media playback" audio session,
// so Web Audio isn't muted by the ring/silent switch and keeps working when the app is reopened offline.
let keepAlive = null;
function silentWavUrl() {
  const sr = 8000, n = sr; // 1 s of silence, 8-bit mono
  const buf = new ArrayBuffer(44 + n), v = new DataView(buf);
  const w = (o, str) => [...str].forEach((ch, i) => v.setUint8(o + i, ch.charCodeAt(0)));
  w(0, 'RIFF'); v.setUint32(4, 36 + n, true); w(8, 'WAVE'); w(12, 'fmt '); v.setUint32(16, 16, true); v.setUint16(20, 1, true); v.setUint16(22, 1, true);
  v.setUint32(24, sr, true); v.setUint32(28, sr, true); v.setUint16(32, 1, true); v.setUint16(34, 8, true); w(36, 'data'); v.setUint32(40, n, true);
  for (let i = 0; i < n; i++) v.setUint8(44 + i, 128);
  return URL.createObjectURL(new Blob([buf], { type: 'audio/wav' }));
}
// call from a user gesture (iOS)
export async function unlockAudio() {
  try { if (navigator.audioSession) navigator.audioSession.type = 'playback'; } catch (e) { /* */ }
  try {
    if (!keepAlive) { keepAlive = new Audio(silentWavUrl()); keepAlive.loop = true; keepAlive.setAttribute('playsinline', ''); keepAlive.volume = 0.01; }
    if (keepAlive.paused) keepAlive.play().catch(() => {});
  } catch (e) { /* */ }
  const c = audioCtx();
  if (c.state !== 'running') { try { await c.resume(); } catch (e) { /* */ } }
  const b = c.createBuffer(1, 1, 22050);
  const s = c.createBufferSource(); s.buffer = b; s.connect(c.destination); s.start(0);
}
const hz = (m) => 440 * Math.pow(2, (m - 69) / 12);

// long: a sustained note (Sing's Sustain), ringing about twice as long as a normal pluck
function ksBuffer(midi, muted = false, long = false) {
  const key = midi + (muted ? 'm' : '') + (long ? 'L' : '');
  if (pluckCache.has(key)) return pluckCache.get(key);
  const c = audioCtx();
  const sr = c.sampleRate;
  const f = hz(midi);
  // low strings ring longer than high ones
  const t60 = muted ? 0.09 : long ? Math.max(4, 8 - (midi - 40) * 0.08) : Math.max(1.1, 4.2 - (midi - 40) * 0.075);
  const len = Math.floor(sr * Math.min(long ? 7 : 3.2, muted ? 0.16 : t60 * 0.85));
  const buf = c.createBuffer(1, len, sr);
  const y = buf.getChannelData(0);
  const D = sr / f - 0.5;                 // loop delay incl. the averaging filter's half-sample
  const Di = Math.floor(D), fr = D - Di;
  const rho = Math.pow(10, -3 / (sr * t60));
  // excitation: soft-picked noise burst, then a pick-position comb (removes harmonics like a real pluck point)
  const N = Math.ceil(D);
  const exc = new Float32Array(N + 1);
  let lp = 0;
  const bright = muted ? 0.25 : Math.min(0.75, 0.45 + (80 - midi) * 0.004);
  for (let i = 0; i < N; i++) { lp += bright * ((Math.random() * 2 - 1) - lp); exc[i] = lp; }
  const P = Math.max(1, Math.round(N * 0.14));
  for (let i = N - 1; i >= P; i--) exc[i] -= exc[i - P] * 0.9;
  const at = (n) => (n >= 0 ? y[n] : 0);
  for (let n = 0; n < len; n++) {
    const a1 = (1 - fr) * at(n - Di) + fr * at(n - Di - 1);
    const a2 = (1 - fr) * at(n - Di - 1) + fr * at(n - Di - 2);
    y[n] = (n < N ? exc[n] : 0) + rho * 0.5 * (a1 + a2);
  }
  // normalise and fade the tail
  let peak = 0; for (let n = 0; n < Math.min(len, N * 4); n++) peak = Math.max(peak, Math.abs(y[n]));
  const k = peak ? 0.9 / peak : 1;
  const fade = Math.min(len, Math.floor(sr * 0.08));
  for (let n = 0; n < len; n++) y[n] *= k * (n > len - fade ? (len - n) / fade : 1);
  pluckCache.set(key, buf);
  return buf;
}

export function pluck(midi, t, { vel = 0.8, muted = false, dur = null, dest = null, long = false } = {}) {
  const c = audioCtx();
  const s = c.createBufferSource();
  s.buffer = ksBuffer(midi, muted, long);
  const g = c.createGain();
  const v = vel * 0.42;
  g.gain.value = v;
  // softer touch = darker tone
  const lp = c.createBiquadFilter();
  lp.type = 'lowpass'; lp.frequency.value = muted ? 1400 : 2200 + vel * 4200; lp.Q.value = 0.5;
  s.connect(lp).connect(g).connect(dest || guitarBus);
  s.start(t);
  if (dur) { g.gain.setValueAtTime(v, t + dur); g.gain.exponentialRampToValueAtTime(0.0005, t + dur + 0.12); s.stop(t + dur + 0.15); }
  return s;
}

export function keys(midi, t, dur = 1, vel = 0.6) {
  const c = audioCtx();
  const f = hz(midi);
  const hold = Math.max(0.35, dur);
  const end = t + hold + 0.6;
  const out = c.createGain();
  out.gain.setValueAtTime(0.0001, t);
  out.gain.exponentialRampToValueAtTime(vel * 0.2, t + 0.006);
  out.gain.exponentialRampToValueAtTime(vel * 0.11, t + 0.4);
  out.gain.setTargetAtTime(vel * 0.06, t + 0.4, 1.2);
  out.gain.setTargetAtTime(0.0001, t + hold, 0.18);
  const lp = c.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.value = Math.min(9000, 1800 + 5 * f); lp.Q.value = 0.4;
  out.connect(lp).connect(master);
  // tine: carrier + modulator at 1:1, bright at the attack then mellowing (Rhodes-like)
  const car = c.createOscillator(); car.type = 'sine'; car.frequency.value = f;
  const mod = c.createOscillator(); mod.type = 'sine'; mod.frequency.value = f;
  const mi = c.createGain();
  mi.gain.setValueAtTime(f * 1.6 * vel, t);
  mi.gain.exponentialRampToValueAtTime(f * 0.25, t + 0.5);
  mod.connect(mi).connect(car.frequency);
  // bell partial for the "ding"
  const bell = c.createOscillator(); bell.type = 'sine'; bell.frequency.value = f * 4.01;
  const bg = c.createGain(); bg.gain.setValueAtTime(0.06 * vel, t); bg.gain.exponentialRampToValueAtTime(0.0001, t + 0.35);
  // body: soft sine an octave below for warmth on higher notes
  const sub = c.createOscillator(); sub.type = 'sine'; sub.frequency.value = f / 2;
  const sg = c.createGain(); sg.gain.value = midi > 60 ? 0.12 : 0.05;
  car.connect(out); bell.connect(bg).connect(out); sub.connect(sg).connect(out);
  for (const o of [car, mod, bell, sub]) { o.start(t); o.stop(end); }
}

export function noiseHit(t, { dur = 0.05, freq = 2500, vel = 0.5 } = {}) {
  const c = audioCtx();
  const len = Math.floor(c.sampleRate * dur);
  const b = c.createBuffer(1, len, c.sampleRate);
  const d = b.getChannelData(0);
  for (let i = 0; i < len; i++) d[i] = (Math.random() * 2 - 1) * (1 - i / len) ** 2;
  const s = c.createBufferSource(); s.buffer = b;
  const bp = c.createBiquadFilter(); bp.type = 'bandpass'; bp.frequency.value = freq; bp.Q.value = 0.8;
  const g = c.createGain(); g.gain.value = vel;
  s.connect(bp).connect(g).connect(master);
  s.start(t);
}

let clickBuf = null;
export function click(t, level = 1) {
  // level 2 = bar accent, 1 = beat, 0 = subdivision: a woodblock knock, a pitched body under a short burst of noise,
  // loud enough to cut through a phone speaker
  const c = audioCtx();
  if (!clickBuf) { const n = Math.floor(c.sampleRate * 0.02); clickBuf = c.createBuffer(1, n, c.sampleRate); const d = clickBuf.getChannelData(0); for (let i = 0; i < n; i++) d[i] = (Math.random() * 2 - 1) * Math.exp(-i / (n * 0.15)); }
  const f = level === 2 ? 1760 : level === 1 ? 1320 : 990;
  const v = level === 2 ? 1 : level === 1 ? 0.72 : 0.38;
  const s = c.createBufferSource(); s.buffer = clickBuf;
  const bp = c.createBiquadFilter(); bp.type = 'bandpass'; bp.frequency.value = f * 1.5; bp.Q.value = 2;
  const g = c.createGain(); g.gain.value = v * 0.9;
  s.connect(bp).connect(g).connect(master); s.start(t);
  for (const [mul, amp, dec] of [[1, 0.9, 0.045], [2.76, 0.3, 0.02]]) {
    const o = c.createOscillator(); o.type = 'sine'; o.frequency.value = f * mul;
    const og = c.createGain(); og.gain.setValueAtTime(0.0001, t); og.gain.exponentialRampToValueAtTime(v * amp, t + 0.002); og.gain.exponentialRampToValueAtTime(0.0001, t + dec);
    o.connect(og).connect(master); o.start(t); o.stop(t + dec + 0.01);
  }
}

// strum: midis low->high; dir 'D' plays low->high, 'U' high->low
export function strum(midis, t, { dir = 'D', spread = 0.012, vel = 0.8, muted = false, dur = null, sound = 'guitar', long = false } = {}) {
  const ord = dir === 'U' ? [...midis].reverse() : midis;
  ord.forEach((m, i) => {
    if (sound === 'keys') keys(m, t, dur || 1, vel * 0.8);
    else pluck(m, t + i * spread, { vel: vel * (dir === 'U' ? 0.8 : 1), muted, dur, long });
  });
}

// ---------- pad: a soft, warm synth chord ----------
// Each note: a sawtooth and a triangle a few cents apart, through one gentle low-pass that opens slightly on the
// attack; slow attack, long release, a touch of the room. Quiet enough to solo over.
export function pad(midis, t, dur, { vel = 0.5 } = {}) {
  const c = audioCtx();
  const out = c.createGain();
  const peak = (vel * 0.22) / Math.sqrt(Math.max(1, midis.length));
  const atk = 0.09, rel = 0.55, end = t + Math.max(0.2, dur);
  out.gain.setValueAtTime(0.0001, t);
  out.gain.exponentialRampToValueAtTime(peak, t + atk);
  out.gain.setValueAtTime(peak, end);
  out.gain.exponentialRampToValueAtTime(0.0001, end + rel);
  const lp = c.createBiquadFilter(); lp.type = 'lowpass'; lp.Q.value = 0.4;
  lp.frequency.setValueAtTime(900, t);
  lp.frequency.linearRampToValueAtTime(1700, t + 0.25);
  lp.frequency.exponentialRampToValueAtTime(1100, end + rel);
  out.connect(lp).connect(master);
  for (const m of midis) {
    for (const [type, det, amp] of [['sawtooth', -6, 0.35], ['triangle', 5, 0.65]]) {
      const o = c.createOscillator(); o.type = type; o.frequency.value = hz(m); o.detune.value = det;
      const g = c.createGain(); g.gain.value = amp;
      o.connect(g).connect(out);
      o.start(t); o.stop(end + rel + 0.05);
    }
  }
}

// ---------- ambient: a slow, warm pad and soft bells, half dry and half in the hall ----------
// the pad: each note a pair of detuned saws and a triangle, low-passed and breathing slowly, spread across the
// stereo field; it swells in and fades long after the next chord has started, so changes overlap
export function softPad(midis, t, dur, { vel = 0.5, attack = 1.4, release = 3 } = {}) {
  const c = audioCtx();
  const atk = Math.min(attack, Math.max(0.2, dur * 0.4)), end = t + Math.max(0.4, dur);
  const peak = (vel * 0.2) / Math.sqrt(Math.max(1, midis.length));
  const out = c.createGain();
  out.gain.setValueAtTime(0.0001, t);
  out.gain.exponentialRampToValueAtTime(peak, t + atk);
  out.gain.setValueAtTime(peak, end);
  out.gain.exponentialRampToValueAtTime(0.0001, end + release);
  const lp = c.createBiquadFilter(); lp.type = 'lowpass'; lp.Q.value = 0.5;
  lp.frequency.setValueAtTime(500, t);
  lp.frequency.linearRampToValueAtTime(1500, t + atk);
  lp.frequency.exponentialRampToValueAtTime(700, end + release);
  const lfo = c.createOscillator(); lfo.frequency.value = 0.13 + Math.random() * 0.08;
  const lfoG = c.createGain(); lfoG.gain.value = 220;
  lfo.connect(lfoG).connect(lp.frequency);
  lfo.start(t); lfo.stop(end + release + 0.1);
  const dry = c.createGain(); dry.gain.value = 0.6;
  const send = c.createGain(); send.gain.value = 0.9;
  out.connect(lp);
  lp.connect(dry).connect(master);
  lp.connect(send).connect(hallIn);
  const sorted = [...midis].sort((a, b) => a - b);
  sorted.forEach((m, i) => {
    const pan = c.createStereoPanner ? c.createStereoPanner() : null;
    if (pan) pan.pan.value = sorted.length > 1 ? -0.45 + (0.9 * i) / (sorted.length - 1) : 0;
    const bus = c.createGain(); bus.gain.value = m < 48 ? 0.8 : 1;
    if (pan) bus.connect(pan).connect(out); else bus.connect(out);
    for (const [type, det, amp] of [['sawtooth', -7, 0.16], ['sawtooth', 7, 0.16], ['triangle', 0, 0.6]]) {
      const o = c.createOscillator(); o.type = type; o.frequency.value = hz(m); o.detune.value = det + (Math.random() - 0.5) * 3;
      const g = c.createGain(); g.gain.value = amp;
      o.connect(g).connect(bus);
      o.start(t); o.stop(end + release + 0.1);
    }
  });
}
// a continuous pad: each note is its own voice, held for as long as it stays in the chord, so a change of chord only
// moves the notes that move (common tones never retrigger) and the moving ones crossfade, legato, with no gap. One
// filter and one slow LFO run under the whole line, so nothing swells and dies with each chord.
export function padLine({ vel = 0.55 } = {}) {
  const c = audioCtx();
  const t0 = c.currentTime;
  const out = c.createGain(); out.gain.value = 1;
  const lp = c.createBiquadFilter(); lp.type = 'lowpass'; lp.Q.value = 0.5; lp.frequency.value = 1100;
  const lfo = c.createOscillator(); lfo.frequency.value = 0.09 + Math.random() * 0.05;
  const lfoG = c.createGain(); lfoG.gain.value = 180;
  lfo.connect(lfoG).connect(lp.frequency); lfo.start(t0);
  const dry = c.createGain(); dry.gain.value = 0.6;
  const send = c.createGain(); send.gain.value = 0.9;
  out.connect(lp);
  lp.connect(dry).connect(master);
  lp.connect(send).connect(hallIn);
  const held = new Map(); // midi → { g, oscs }
  const level = (n) => (vel * 0.2) / Math.sqrt(Math.max(1, n));
  function voice(m, t) {
    const g = c.createGain(); g.gain.setValueAtTime(0, t);
    const pan = c.createStereoPanner ? c.createStereoPanner() : null;
    if (pan) { pan.pan.value = Math.max(-0.55, Math.min(0.55, (m - 60) / 26)); g.connect(pan).connect(out); } else g.connect(out);
    const oscs = [['sawtooth', -7, 0.16], ['sawtooth', 7, 0.16], ['triangle', 0, 0.6]].map(([type, det, amp]) => {
      const o = c.createOscillator(); o.type = type; o.frequency.value = hz(m); o.detune.value = det + (Math.random() - 0.5) * 3;
      const a = c.createGain(); a.gain.value = amp;
      o.connect(a).connect(g); o.start(t);
      return o;
    });
    return { g, oscs };
  }
  return {
    // move to these notes at t; inT/outT are the fade-in and fade-out time constants (seconds)
    chord(midis, t, { inT = 0.35, outT = 0.6 } = {}) {
      const want = new Set(midis), lv = level(want.size);
      for (const [m, v] of held) {
        if (want.has(m)) continue;
        v.g.gain.setTargetAtTime(0, t, outT);
        v.oscs.forEach((o) => o.stop(t + outT * 9 + 0.2));
        held.delete(m);
      }
      for (const m of want) {
        const amp = lv * (m < 48 ? 0.8 : 1), v = held.get(m);
        if (v) v.g.gain.setTargetAtTime(amp, t, 0.5);
        else { const nv = voice(m, t); nv.g.gain.setTargetAtTime(amp, t, inT); held.set(m, nv); }
      }
      // the faintest brightening as the harmony moves, settling back
      lp.frequency.setTargetAtTime(1350, t, 0.4);
      lp.frequency.setTargetAtTime(1050, t + 1, 2);
    },
    // let everything ring away
    release(t, outT = 1) {
      for (const v of held.values()) { v.g.gain.setTargetAtTime(0, t, outT); v.oscs.forEach((o) => o.stop(t + outT * 9 + 0.2)); }
      held.clear();
      lfo.stop(t + outT * 9 + 0.3);
    },
  };
}
// the spoken voice: straight to the speakers past the compressor (so the music never dips while it talks), with a
// touch of the hall so it sits in the same room
let voiceLimiter = null;
export function voiceBus(vol = 0.4) {
  const c = audioCtx();
  const g = c.createGain(); g.gain.value = vol;
  // a limiter, so a loud voice setting can't clip (it only acts on peaks)
  if (!voiceLimiter) {
    voiceLimiter = c.createDynamicsCompressor();
    voiceLimiter.threshold.value = -8; voiceLimiter.knee.value = 3; voiceLimiter.ratio.value = 14; voiceLimiter.attack.value = 0.002; voiceLimiter.release.value = 0.15;
    voiceLimiter.connect(c.destination);
  }
  g.connect(voiceLimiter);
  const send = c.createGain(); send.gain.value = 0.1;
  g.connect(send).connect(hallIn);
  return g;
}
// a soft bell: a sine and a few quiet partials, struck and left to ring into the hall
export function bell(midi, t, { vel = 0.4, decay = 2.6 } = {}) {
  const c = audioCtx();
  const out = c.createGain();
  const peak = vel * 0.16;
  out.gain.setValueAtTime(0.0001, t);
  out.gain.exponentialRampToValueAtTime(peak, t + 0.012);
  out.gain.exponentialRampToValueAtTime(0.0001, t + decay);
  const dry = c.createGain(); dry.gain.value = 0.55;
  const send = c.createGain(); send.gain.value = 1;
  out.connect(dry).connect(master);
  out.connect(send).connect(hallIn);
  for (const [ratio, amp, dk] of [[1, 1, 1], [2, 0.22, 0.45], [3.01, 0.08, 0.3], [4.2, 0.03, 0.2]]) {
    const o = c.createOscillator(); o.type = 'sine'; o.frequency.value = hz(midi) * ratio;
    const g = c.createGain();
    g.gain.setValueAtTime(amp, t);
    g.gain.exponentialRampToValueAtTime(Math.max(0.0001, amp * 0.001), t + decay * dk);
    o.connect(g).connect(out);
    o.start(t); o.stop(t + decay + 0.05);
  }
}

// ---------- drone ----------
let drone = null;
export function startDrone(midi, fifth = true) {
  stopDrone();
  const c = audioCtx();
  const out = c.createGain();
  out.gain.setValueAtTime(0.0001, c.currentTime);
  out.gain.exponentialRampToValueAtTime(0.14, c.currentTime + 1.2);
  const lp = c.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.value = 1100; lp.Q.value = 0.7;
  // slow filter sweep so it breathes
  const lfo = c.createOscillator(); lfo.frequency.value = 0.09; const lfoG = c.createGain(); lfoG.gain.value = 350;
  lfo.connect(lfoG).connect(lp.frequency);
  out.connect(lp).connect(master);
  // the 5th's voices are always there, silent when it's off, so setDroneFifth can bring it in and out smoothly
  const voices = [[midi, 'triangle', 0.5], [midi, 'sine', 0.35], [midi + 12, 'sine', 0.22], [midi + 24, 'sine', 0.06], [midi + 7, 'sine', 0.2, 1], [midi + 19, 'sine', 0.06, 1]];
  const oscs = [lfo], fifths = [];
  voices.forEach(([m, type, amp, isFifth], i) => {
    const o = c.createOscillator(); o.type = type; o.frequency.value = hz(m); o.detune.value = (i % 2 ? 3 : -3);
    const g = c.createGain(); g.gain.value = isFifth && !fifth ? 0 : amp;
    if (isFifth) fifths.push([g, amp]);
    o.connect(g).connect(out); o.start(); oscs.push(o);
  });
  lfo.start();
  drone = { out, oscs, midi, fifth, fifths };
}
export function stopDrone() {
  if (!drone) return;
  const c = audioCtx();
  const d = drone; drone = null;
  d.out.gain.cancelScheduledValues(c.currentTime);
  d.out.gain.setValueAtTime(d.out.gain.value, c.currentTime);
  d.out.gain.exponentialRampToValueAtTime(0.0001, c.currentTime + 0.4);
  d.oscs.forEach((o) => o.stop(c.currentTime + 0.45));
}
export const droneOn = () => !!drone;
export function setDroneFifth(on) {
  if (!drone || drone.fifth === on) return;
  const c = audioCtx();
  drone.fifth = on;
  for (const [g, amp] of drone.fifths) { g.gain.cancelScheduledValues(c.currentTime); g.gain.setValueAtTime(g.gain.value, c.currentTime); g.gain.linearRampToValueAtTime(on ? amp : 0, c.currentTime + 0.8); }
}

// ---------- tanpura ----------
// A synthesised tanpura: four strings plucked in turn, over and over (Pa or Ma, Sa, Sa, low Sa), each a bright
// sawtooth-like tone whose jawari "buzz" is a narrow band of upper harmonics that blooms and sweeps up after the
// pluck. first: semitones above the low Sa for the first string (7 = Pa, 5 = Ma, 0 = Sa).
let tanpura = null;
let tanWave = null;
function tanpuraWave(c) {
  if (tanWave) return tanWave;
  const N = 48, re = new Float32Array(N + 1), im = new Float32Array(N + 1);
  for (let n = 1; n <= N; n++) im[n] = Math.pow(n, -0.75) * (n % 7 === 0 ? 0.6 : 1);
  tanWave = c.createPeriodicWave(re, im);
  return tanWave;
}
function tanpuraPluck(midi, t, out) {
  const c = audioCtx(), f = hz(midi), dur = 7.5;
  const env = c.createGain();
  env.gain.setValueAtTime(0.0001, t);
  env.gain.exponentialRampToValueAtTime(1, t + 0.012);
  env.gain.exponentialRampToValueAtTime(0.35, t + 1.2);
  env.gain.exponentialRampToValueAtTime(0.0008, t + dur);
  env.connect(out);
  const src = c.createGain(); src.gain.value = 0.5;
  [-4, 3].forEach((cents) => {
    const o = c.createOscillator(); o.setPeriodicWave(tanpuraWave(c)); o.frequency.value = f; o.detune.value = cents;
    o.connect(src); o.start(t); o.stop(t + dur + 0.1);
  });
  // the string's body: warm, the top rolled off
  const body = c.createBiquadFilter(); body.type = 'lowpass'; body.Q.value = 0.5;
  body.frequency.setValueAtTime(Math.min(9000, f * 9), t); body.frequency.exponentialRampToValueAtTime(Math.min(6000, f * 3), t + dur);
  const bodyG = c.createGain(); bodyG.gain.value = 0.55;
  src.connect(body).connect(bodyG).connect(env);
  // the jawari: two narrow bands of harmonics that sweep up and swell after the attack
  [[5, 16, 0.9], [9, 26, 0.5]].forEach(([a, b, amp]) => {
    const bp = c.createBiquadFilter(); bp.type = 'bandpass'; bp.Q.value = 7;
    bp.frequency.setValueAtTime(Math.min(10000, f * a), t);
    bp.frequency.exponentialRampToValueAtTime(Math.min(12000, f * b), t + 2.6);
    bp.frequency.exponentialRampToValueAtTime(Math.min(12000, f * (a + b) / 2), t + dur);
    const g = c.createGain();
    g.gain.setValueAtTime(amp * 0.25, t);
    g.gain.linearRampToValueAtTime(amp * 1.6, t + 0.7);
    g.gain.linearRampToValueAtTime(amp * 0.8, t + dur);
    src.connect(bp).connect(g).connect(env);
  });
}
export function startTanpura(midi, first = 7, cycle = 4) {
  stopTanpura();
  const c = audioCtx();
  const out = c.createGain(); out.gain.value = 0.11;
  out.connect(master);
  if (hallIn) { const send = c.createGain(); send.gain.value = 0.35; out.connect(send).connect(hallIn); }
  const tp = { out, midi, first, cycle, next: c.currentTime + 0.1, i: 0, timer: null };
  // one round: the first string, Sa, Sa, then the low Sa, and a breath before it starts again (as fractions of the
  // round, so the speed can change while it plays)
  const OFF = [0, 0.2375, 0.4375, 0.6375];
  const tick = () => {
    while (tp.next < c.currentTime + 0.3) {
      const k = tp.i % 4, m = [tp.midi + tp.first, tp.midi + 12, tp.midi + 12, tp.midi][k];
      tanpuraPluck(m, tp.next + (Math.random() - 0.5) * 0.02, out);
      tp.i++;
      tp.next += (k === 3 ? 1 - OFF[3] : OFF[k + 1] - OFF[k]) * tp.cycle;
    }
  };
  tp.timer = setInterval(tick, 60); tick();
  tanpura = tp;
}
export function setTanpuraFirst(first) { if (tanpura) tanpura.first = first; }
// seconds for one round of the four strings
export function setTanpuraCycle(sec) { if (tanpura) tanpura.cycle = sec; }
export function stopTanpura() {
  if (!tanpura) return;
  const c = audioCtx(), tp = tanpura; tanpura = null;
  clearInterval(tp.timer);
  tp.out.gain.setValueAtTime(tp.out.gain.value, c.currentTime);
  tp.out.gain.exponentialRampToValueAtTime(0.0001, c.currentTime + 1.2);
  setTimeout(() => tp.out.disconnect(), 1500);
}
export const tanpuraOn = () => !!tanpura;

// ---------- metronome ----------
let metro = null;
export function startMetronome(opts) {
  stopMetronome();
  const c = audioCtx();
  const m = { ...opts, next: c.currentTime + 0.08, slot: 0, timer: null, listeners: opts.onBeat ? [opts.onBeat] : [] };
  const { beats } = meter(m.meter);
  const sub = m.subdivision || 1;
  const step = () => {
    const spb = 60 / m.bpm;
    while (m.next < c.currentTime + 0.12) {
      const perBar = beats * sub;
      const bar = Math.floor(m.slot / perBar);
      const inBar = m.slot % perBar;
      const beat = Math.floor(inBar / sub);
      const k = inBar % sub;
      const gap = m.gap ? (bar % (m.gap.play + m.gap.mute)) >= m.gap.play : false;
      let level = k === 0 ? (m.accentBeats ? (m.accentBeats.includes(beat) ? 2 : 1) : (beat === 0 && m.accent !== false ? 2 : 1)) : 0;
      let play = !gap;
      if (m.clickOn === '2&4') play = play && k === 0 && beat % 2 === 1;
      if (m.clickOn === '1') play = play && k === 0 && beat === 0;
      if (m.clickOn === '2&4') level = 1;
      // a swung metronome with subdivision 1 still lets you hear the swing: a soft click on the triplet 'let'
      if (play && sub === 1 && m.swing >= 0.5 && m.swingHint !== false) click(m.next + (60 / m.bpm) * swingFrac(m.swing), 0);
      if (play) click(m.next, level);
      const tt = m.next;
      if (k === 0) m.listeners.forEach((fn) => setTimeout(() => fn({ bar, beat, gap }), Math.max(0, (tt - c.currentTime) * 1000)));
      // swing applies to 8th subdivisions: long-short
      let dur = spb / sub;
      if (m.swing && (sub === 2 || sub === 4)) { const offs = slotOffsets(sub, m.swing); dur = spb * ((offs[k + 1] ?? 1) - offs[k]); }
      m.next += dur;
      m.slot++;
    }
  };
  m.timer = setInterval(step, 25);
  step();
  metro = m;
  return m;
}
export function setMetronomeBpm(bpm) { if (metro) metro.bpm = bpm; }
export function stopMetronome() { if (metro) { clearInterval(metro.timer); metro = null; } }
export const metronomeOn = () => !!metro;
export function meter(mtr = '4/4') { const [n, d] = String(mtr).split('/').map(Number); return { beats: n || 4, unit: d || 4 }; }

// ---------- event player ----------
// events: [{beat, dur, notes:[midi], kind:'note'|'strum'|'mute'|'chuck'|'keys'|'click', dir, vel, onStart}]
let player = null;
export function playEvents(events, { bpm = 80, loops = 1, countIn = 0, sound = 'guitar', onEvent, onDone, onCount, clickTrack = false, beatsPerBar = 4, clickAccents = [0], silentPasses = null } = {}) {
  stopPlayer();
  const c = audioCtx();
  const spb = 60 / bpm;
  const total = Math.max(...events.map((e) => e.beat + (e.dur || 1)), 1);
  const length = Math.ceil(total);
  const timers = [];
  let t0 = c.currentTime + 0.12;
  for (let i = 0; i < countIn; i++) {
    click(t0 + i * spb, i === 0 ? 2 : 1);
    if (onCount) { const n = i; timers.push(setTimeout(() => onCount(n + 1, countIn), Math.max(0, (t0 + i * spb - c.currentTime) * 1000))); }
  }
  t0 += countIn * spb;
  const accSet = new Set(clickAccents);
  const p = { timers, stopped: false };
  const schedulePass = (pass, start) => {
    const silent = silentPasses && silentPasses(pass);
    for (const e0 of events) {
      const e = silent ? { ...e0, kind: 'rest', silent: true } : e0;
      const t = start + e.beat * spb;
      const dur = (e.dur || 1) * spb;
      const snd = e.sound || sound;
      if (e.kind === 'strum') strum(e.notes, t, { dir: e.dir || 'D', vel: e.vel ?? 0.8, dur: e.hold ? dur : null, sound: snd });
      else if (e.kind === 'mute') strum(e.notes.length ? e.notes : [52, 57, 62, 67], t, { dir: e.dir || 'D', vel: 0.6, muted: true, spread: 0.006 });
      else if (e.kind === 'chuck') { noiseHit(t, { dur: 0.06, freq: 1800, vel: (e.vel ?? 0.7) * 0.9 }); pluck(45, t, { vel: 0.25, muted: true }); }
      else if (e.kind === 'click') click(t, e.level ?? 1);
      else if (e.kind === 'rest') { /* visual only */ }
      else for (const m of e.notes || []) snd === 'keys' ? keys(m, t, dur * 0.95, e.vel ?? 0.6) : pluck(m, t, { vel: e.vel ?? 0.8, dur: e.legato ? null : Math.max(dur * 1.6, 0.25) });
      if (onEvent) timers.push(setTimeout(() => !p.stopped && onEvent(e, pass), Math.max(0, (t - c.currentTime) * 1000)));
    }
    if (clickTrack || silent) for (let b = 0; b < length; b++) click(start + b * spb, accSet.has(b % beatsPerBar) ? 2 : 1);
  };
  for (let pass = 0; pass < loops; pass++) {
    const start = t0 + pass * length * spb;
    // schedule passes lazily to keep node counts low
    const lead = Math.max(0, (start - c.currentTime - 0.3) * 1000);
    timers.push(setTimeout(() => !p.stopped && schedulePass(pass, start), pass === 0 ? 0 : lead));
  }
  const endT = t0 + loops * length * spb;
  timers.push(setTimeout(() => { if (!p.stopped) { player = null; onDone && onDone(); } }, (endT - c.currentTime) * 1000 + 150));
  player = p;
  return p;
}
// timers that belong to the current screen (ear-quiz playback, silent animations…)
const pending = new Set();
export function later(fn, ms) { const id = setTimeout(() => { pending.delete(id); fn(); }, ms); pending.add(id); return id; }
// stop EVERYTHING: player, metronome, drone, pending timers, and any notes already scheduled
export function hush() {
  stopMetronome();
  if (player) { player.stopped = true; player.timers.forEach(clearTimeout); player = null; }
  pending.forEach(clearTimeout); pending.clear();
  drone = null;
  cutMaster(false);
}
export function stopPlayer() {
  if (!player) return;
  player.stopped = true;
  player.timers.forEach(clearTimeout);
  player = null;
  cutMaster(true);
}
function cutMaster(keepDrone) {
  // silence anything already scheduled by swapping the master bus
  if (master && ctx) {
    const t = ctx.currentTime;
    master.gain.cancelScheduledValues(t);
    master.gain.setValueAtTime(0.0001, t);
    // rebuild master so scheduled sources are cut off
    const old = master, oldG = guitarBus, oldH = hallIn;
    oldH.gain.cancelScheduledValues(t); oldH.gain.setValueAtTime(0.0001, t);
    buildBus();
    setTimeout(() => { try { old.disconnect(); oldG.disconnect(); oldH.disconnect(); } catch (e) { /* */ } }, 50);
    if (keepDrone && drone) { const d = drone; drone = null; startDrone(d.midi, d.fifth); }
  }
}
export const playing = () => !!player;
// make sure the audio clock is actually running before scheduling (iOS can leave it 'suspended' or 'interrupted')
export async function ensureRunning() {
  const c = audioCtx();
  if (c.state !== 'running') { try { await c.resume(); } catch (e) { /* */ } }
  if (c.state !== 'running') await new Promise((r) => setTimeout(r, 120));
  return c.state === 'running';
}
if (typeof document !== 'undefined') {
  const wake = () => { if (ctx && ctx.state !== 'running' && document.visibilityState === 'visible') ctx.resume().catch(() => {}); };
  document.addEventListener('visibilitychange', wake);
  window.addEventListener('pageshow', wake);
  window.addEventListener('focus', wake);
}

// ---------- a small drum kit, synthesised: kick, snare, closed and open hi-hat, side-stick, shaker ----------
let noiseBuf = null;
function noise(c) {
  if (!noiseBuf) { const n = c.sampleRate; noiseBuf = c.createBuffer(1, n, c.sampleRate); const d = noiseBuf.getChannelData(0); for (let i = 0; i < n; i++) d[i] = Math.random() * 2 - 1; }
  const s = c.createBufferSource(); s.buffer = noiseBuf; return s;
}
export function drum(kind, t, vel = 0.8) {
  const c = audioCtx();
  const env = (g, peak, decay) => { g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(peak, t + 0.002); g.gain.exponentialRampToValueAtTime(0.0001, t + decay); };
  if (kind === 'k') { // kick: a falling sine and a soft click
    const o = c.createOscillator(); o.type = 'sine';
    o.frequency.setValueAtTime(140, t); o.frequency.exponentialRampToValueAtTime(48, t + 0.12);
    const g = c.createGain(); env(g, 1.1 * vel, 0.32);
    o.connect(g).connect(master); o.start(t); o.stop(t + 0.35);
    return;
  }
  if (kind === 's') { // snare: a tone and a burst of filtered noise
    const n = noise(c); const hp = c.createBiquadFilter(); hp.type = 'highpass'; hp.frequency.value = 1400;
    const g = c.createGain(); env(g, 0.55 * vel, 0.18); n.connect(hp).connect(g).connect(master); n.start(t); n.stop(t + 0.2);
    const o = c.createOscillator(); o.type = 'triangle'; o.frequency.setValueAtTime(220, t); o.frequency.exponentialRampToValueAtTime(160, t + 0.08);
    const og = c.createGain(); env(og, 0.45 * vel, 0.1); o.connect(og).connect(master); o.start(t); o.stop(t + 0.12);
    return;
  }
  if (kind === 'h' || kind === 'o' || kind === 'm') { // hi-hat closed / open, shaker (m)
    const n = noise(c); const hp = c.createBiquadFilter(); hp.type = 'highpass'; hp.frequency.value = kind === 'm' ? 5000 : 7000;
    const g = c.createGain(); env(g, (kind === 'm' ? 0.18 : 0.28) * vel, kind === 'o' ? 0.35 : kind === 'm' ? 0.07 : 0.05);
    n.connect(hp).connect(g).connect(master); n.start(t); n.stop(t + 0.4);
    return;
  }
  if (kind === 'r') { // side-stick / rim: a short woody knock
    const o = c.createOscillator(); o.type = 'square'; o.frequency.value = 1750;
    const bp = c.createBiquadFilter(); bp.type = 'bandpass'; bp.frequency.value = 1900; bp.Q.value = 4;
    const g = c.createGain(); env(g, 0.35 * vel, 0.04); o.connect(bp).connect(g).connect(master); o.start(t); o.stop(t + 0.06);
  }
}
