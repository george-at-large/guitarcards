// What the radio says about a chord, as groups of short phrases (each a recorded clip of Theo, joined on the audio
// clock by caged/voice.js): the numeral ("flat six major seven"), its job ("borrowed from the parallel minor", "five of two"),
// and, when it lands one, the cadence. Every phrase is listed by allPhrases() so tools/listenvoice/build.mjs records it.
import { romanWord, degWord } from '../caged/voice.js';
import { VOCAB, BY } from './vocab.js';
import { cadenceOf } from './brain.js';

const QSAY = { maj: '', maj7: 'major seven', min: 'minor', m7: 'minor seven', 7: 'seven', m7b5: 'half diminished', dim7: 'diminished seven', m6: 'minor six',
  '7sus4': 'seven sus four', '7b9': 'seven flat nine', '7alt': 'altered', mMaj7: 'minor major seven', aug: 'augmented' };
const rn = (id) => { const m = /^(b|#|n)?([ivIV]+)/.exec(id); return romanWord((m[1] === 'n' ? '' : m[1] || '') + m[2]); };

export function numWords(ch) {
  const g = [rn(ch.id)];
  if (QSAY[ch.q]) g.push(QSAY[ch.q]);
  const sl = /\/(b?\d)$/.exec(ch.id);
  if (sl) g.push(`over ${degWord(sl[1])}`);
  return g;
}
export function roleWords(mode, ch) {
  if (ch.home && ch.cat === 'dia') return ['home'];
  if (ch.cat === 'sec') {
    const t = BY[mode][ch.next[0][0]];
    if (/^(7|9)$/.test(ch.q)) return ['five', `of ${rn(t.id)}`];
    const tt = BY[mode][t.next[0][0]];
    return ['two', `of ${rn(tt.id)}`];
  }
  if (ch.cat === 'sub') return ['tritone sub'];
  if (ch.cat === 'dim') return [ch.from ? 'passing diminished' : 'leading tone'];
  if (ch.id === 'bII') return ['neapolitan'];
  if (ch.cat === 'mi') return [mode === 'major' ? 'borrowed from the parallel minor' : /^(im6|iim7|IV)$/.test(ch.id) ? 'dorian' : 'borrowed'];
  if (/^i?\/5$|^I\/5$/.test(ch.id)) return ['cadential six-four'];
  return [];
}
// the groups to say when ch arrives after prev
export function chordSay(mode, ch, prev, { role = true } = {}) {
  const g = [numWords(ch)];
  const cad = prev ? cadenceOf(mode, prev, ch.id) : null;
  if (cad) g.push([cad.say]);
  else if (role) { const r = roleWords(mode, ch); if (r.length) g.push(r); }
  return g;
}

export function allPhrases() {
  const P = new Set();
  for (const mode of ['major', 'minor']) {
    for (const ch of VOCAB[mode]) {
      numWords(ch).forEach((p) => P.add(p));
      roleWords(mode, ch).forEach((p) => P.add(p));
      for (const a of VOCAB[mode]) { const c = cadenceOf(mode, a.id, ch.id); if (c) P.add(c.say); }
    }
  }
  return [...P];
}
