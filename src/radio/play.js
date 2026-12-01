// Sounding the chords: each chord voiced in four voices (bass, tenor, alto, soprano), every voice moving as little as
// it can from the chord before, through Earium's synth engine (sustaining, in a generated hall).
import * as A from '../audio.js';
import * as E from '../earium/engine.js';
import * as V from '../caged/voice.js';
import { candidates, parallel } from '../earium/vlead.js';
import { bassIv } from './vocab.js';

// a little richer than the written chord: sevenths become ninths (the 9 sits on top, the voicing stays four notes)
const LUSH = { maj7: 'maj9', m7: 'm9', 7: '9' };
export function specOf(key, ch, lush = true) {
  return { rootPc: (key.pc + ch.s) % 12, q: lush && ch.bd == null ? LUSH[ch.q] || ch.q : ch.q, bass: bassIv(ch) };
}
// the voicing closest to the last one (or a centred one to begin)
export function voiceNext(prev, spec) {
  const C = candidates(spec, 4, false);
  if (!C.length) return null;
  let best = null, bc = Infinity;
  for (const v of C) {
    let cost = v.pen;
    if (prev) { for (let i = 0; i < 4; i++) cost += Math.abs(v.midis[i] - prev.midis[i]) * (i === 0 ? 0.6 : 1); cost += parallel(prev.midis, v.midis) * 3; }
    else cost += Math.abs(v.midis[3] - 69) * 0.15 + Math.abs(v.midis[0] - 45) * 0.1;
    // keep the line in a comfortable middle
    cost += Math.max(0, v.midis[3] - 76) * 0.8 + Math.max(0, 57 - v.midis[3]) * 0.8;
    if (cost < bc) { bc = cost; best = v; }
  }
  return best;
}
// a whole run of chords, voiced in order
export function voiceAll(key, chords, lush) {
  let prev = null;
  return chords.map((ch) => (prev = voiceNext(prev, specOf(key, ch, lush)) || prev));
}

let voices = null, inst = null;
export async function start(S) {
  await A.unlockAudio(); await A.ensureRunning();
  E.setSpace(S.space);
  if (!voices || inst !== S.inst) { if (voices) voices.releaseAll(A.audioCtx().currentTime, 0.5); voices = E.voices(S.inst); inst = S.inst; }
  if (S.voice === 'device') V.wakeSpeech();
  return voices;
}
export const now = () => A.audioCtx().currentTime;
export function sound(v, t, { stagger = 0.35 } = {}) { if (voices && v) voices.set(v.midis, t, { stagger }); }
export function stop(rel = 1.2) { if (voices) voices.releaseAll(now(), rel); V.hush(); }
export function say(S, groups, t) {
  if (S.voice === 'off' || !groups.length) return Promise.resolve(null);
  return V.say(groups, t, { vol: S.vvol * 0.5, voice: S.voice === 'device' ? 'auto' : '' }).catch(() => null);
}
export const prefetch = (groups) => V.prefetch(groups).catch(() => {});
