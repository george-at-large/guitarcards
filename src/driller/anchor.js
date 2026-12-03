// Anchor: the chords you'd actually play each scale over, put in a key and a progression you'd meet them in, the way
// a teacher would say it: "Dorian? The ii chord: Am7 in Am7 D7 Gmaj7." Spelled from the scale on screen.
//
// Each entry: [chord quality, from, where, key, progression]
//   from: the scale's root as an interval above the chord's root ('1' = same root; '5' = start on the chord's 5th)
//   where: a few words; {key} becomes the key's name ("G major")
//   key: the scale the progression's key is named after (ionian → "G major", aeolian/harm-min/mel-min → "A minor",
//        blues → "A blues", any other id → "A Dorian"); '' for a one-chord sound with no progression
//   progression: degree:quality tokens in that key; * marks the chord this scale goes over
import * as T from '../theory.js';
import { nameOf, semi, ivsOf } from './data.js';

export const ANCHOR = {
  ionian: [
    ['maj7', '1', 'I in {key}', 'ionian', '1:maj7* 6:m7 2:m7 5:7'],
    ['6', '1', 'I of a swing tune in {key}', 'ionian', '1:6* 6:7 2:m7 5:7'],
    ['maj', '1', 'I of a pop song in {key}', 'ionian', '1:maj* 5:maj 6:min 4:maj'],
  ],
  dorian: [
    ['m7', '1', 'ii in {key}', 'ionian', '2:m7* 5:7 1:maj7'],
    ['m7', '1', 'i of a minor vamp (So What, Oye Como Va)', 'dorian', '1:m7* 4:7'],
    ['7sus4', '5', 'V in {key} as a sus chord', 'ionian', '5:7sus4* 1:maj7'],
  ],
  phrygian: [
    ['min', '1', 'i of a Phrygian vamp (Spanish, metal)', 'phrygian', '1:min* b2:maj b3:maj b2:maj'],
    ['m7', '1', 'iii in {key}, in passing', 'ionian', '3:m7* 6:m7 2:m7 5:7'],
    ['7sus4', '1', 'a sus♭9 chord in modal jazz (a 7sus4 with the ♭9 on top)', '', ''],
  ],
  lydian: [
    ['maj7', '1', 'IV in {key}', 'ionian', '1:maj7 4:maj7* 3:m7 6:m7'],
    ['maj7', '1', '♭VI in {key}', 'aeolian', '1:min b6:maj7* b7:maj 1:min'],
    ['maj7#11', '1', 'a one-chord Lydian vamp (film music, Satriani)', '', ''],
  ],
  mixolydian: [
    ['7', '1', 'V in {key}', 'ionian', '2:m7 5:7* 1:maj7'],
    ['7', '1', 'I7 of a rock or funk tune', 'mixolydian', '1:7* b7:maj 4:maj 1:7'],
    ['9', '1', 'a one-chord funk vamp', '', ''],
    ['7sus4', '1', 'V in {key} as a sus chord', 'ionian', '5:7sus4* 1:maj'],
  ],
  aeolian: [
    ['min', '1', 'i in {key}', 'aeolian', '1:min* b6:maj b7:maj 1:min'],
    ['min', '1', 'vi in {key}', 'ionian', '1:maj 5:maj 6:min* 4:maj'],
  ],
  locrian: [
    ['m7b5', '1', 'iiø in {key}', 'aeolian', '2:m7b5* 5:7 1:min'],
    ['m7b5', '1', 'viiø in {key}, heading to vi', 'ionian', '7:m7b5* 3:7 6:m7'],
  ],
  'min-pent': [
    ['min', '1', 'i in {key}: rock, blues and pop', 'aeolian', '1:min* b7:maj b6:maj b7:maj'],
    ['7', '1', 'every chord of a blues in {key}', 'blues', '1:7* 4:7 1:7 5:7'],
    ['m7', '5', 'ii in {key}', 'ionian', '2:m7* 5:7 1:maj7'],
    ['m7', '2', 'ii in {key} (the Dorian sound)', 'ionian', '2:m7* 5:7 1:maj7'],
    ['maj7', '3', 'I in {key}', 'ionian', '1:maj7* 6:m7 2:m7 5:7'],
    ['7alt', 'b3', 'V in {key}, going home', 'harm-min', '2:m7b5 5:7alt* 1:min'],
  ],
  'maj-pent': [
    ['maj', '1', 'I in {key}: pop, country and rock', 'ionian', '1:maj* 4:maj 5:maj 1:maj'],
    ['maj7', '5', 'I in {key}', 'ionian', '1:maj7* 6:m7 2:m7 5:7'],
    ['maj7', '2', 'IV in {key} (the Lydian sound)', 'ionian', '1:maj7 4:maj7*'],
    ['7', '1', 'I7 of a country or soul blues in {key}', 'blues', '1:7* 4:7 1:7 5:7'],
  ],
  blues: [
    ['7', '1', 'I7, IV7 and V7 of a blues in {key}', 'blues', '1:7* 4:7 1:7 5:7 4:7 1:7'],
    ['m7', '1', 'i of a minor blues in {key}', 'aeolian', '1:m7* 4:m7 1:m7 b6:7 5:7 1:m7'],
  ],
  'maj-blues': [
    ['7', '1', 'I7 of a blues in {key} (on the IV7, switch to the minor blues)', 'blues', '1:7* 4:7 1:7 5:7'],
    ['6', '1', 'I6 of a swing or jump blues in {key}', 'ionian', '1:6* 4:7 1:6 5:7'],
  ],
  'dom-pent': [
    ['7', '1', 'V in {key}', 'ionian', '2:m7 5:7* 1:maj7'],
    ['9', '1', 'a one-chord funk vamp', '', ''],
  ],
  'm6-pent': [
    ['m6', '1', 'i of a minor vamp', 'dorian', '1:m6* 4:7'],
    ['m7', '1', 'ii in {key}', 'ionian', '2:m7* 5:7 1:maj7'],
  ],
  'mel-min': [
    ['mMaj7', '1', 'i in {key}, often the last chord of a minor tune', 'mel-min', '2:m7b5 5:7alt 1:mMaj7*'],
    ['7alt', 'b2', 'V in {key} (this is the altered scale)', 'harm-min', '2:m7b5 5:7alt* 1:min'],
    ['7#11', '5', 'II7 in {key}, as in “Take the A Train” (this is Lydian dominant)', 'ionian', '1:maj7 2:7#11* 2:m7 5:7'],
    ['m7b5', 'b3', 'iiø in {key} (this is Locrian ♮2)', 'aeolian', '2:m7b5* 5:7 1:min'],
  ],
  'dorian-b2': [
    ['7sus4', '1', 'V in {key} as a sus♭9 chord', 'harm-min', '5:7sus4* 1:min'],
    ['7sus4', '1', 'a one-chord sus♭9 vamp in modal jazz', '', ''],
  ],
  'lyd-aug': [
    ['maj7#5', '1', '♭III+ in {key}', 'mel-min', '1:mMaj7 b3:maj7#5* 4:7 1:mMaj7'],
  ],
  'lyd-dom': [
    ['7', '1', '♭VII7 in {key}', 'ionian', '1:maj 4:maj b7:7* 1:maj'],
    ['7', '1', 'the tritone sub for V in {key}', 'ionian', '2:m7 b2:7* 1:maj7'],
    ['7#11', '1', 'II7 in {key}, as in “Take the A Train”', 'ionian', '1:maj7 2:7#11* 2:m7 5:7'],
    ['7', '1', 'IV7 of a blues in {key}', 'blues', '1:7 4:7* 1:7 5:7'],
  ],
  'mixo-b6': [
    ['7b13', '1', 'V in {key}, keeping the 9 natural', 'aeolian', '2:m7b5 5:7b13* 1:min'],
  ],
  'locrian-n2': [
    ['m7b5', '1', 'iiø in {key}', 'aeolian', '2:m7b5* 5:7b9 1:m6'],
    ['m7b5', '1', '♯ivø in {key}', 'ionian', '#4:m7b5* 7:7 3:m7'],
  ],
  altered: [
    ['7alt', '1', 'V in {key}', 'aeolian', '2:m7b5 5:7alt* 1:m6'],
    ['7alt', '1', 'V in {key}, for tension before it resolves', 'ionian', '2:m7 5:7alt* 1:maj7'],
  ],
  'harm-min': [
    ['mMaj7', '1', 'i in {key}', 'harm-min', '1:mMaj7* 4:m7 5:7b9 1:mMaj7'],
    ['min', '1', 'i in {key} (classical, Spanish)', 'harm-min', '1:min* 4:min 5:7 1:min'],
    ['7b9', '4', 'V in {key} (this is Phrygian dominant)', 'harm-min', '2:m7b5 5:7b9* 1:min'],
  ],
  'phryg-dom': [
    ['7b9', '1', 'V in {key}', 'harm-min', '2:m7b5 5:7b9* 1:min'],
    ['maj', '1', 'the last chord of the Andalusian cadence in {key} (flamenco)', 'harm-min', '1:min b7:maj b6:maj 5:maj*'],
  ],
  'harm-maj': [
    ['maj7', '1', 'I in {key}, with the minor iv nearby', 'ionian', '1:maj7* 4:m6 1:maj7'],
    ['m6', '5', 'the minor iv in {key}', 'ionian', '1:maj7 4:m6* 1:maj7'],
  ],
  'dim-hw': [
    ['13b9', '1', 'V in {key}', 'ionian', '2:m7 5:13b9* 1:maj7'],
    ['7b9', '1', 'VI7 in {key}, in I–VI–ii–V', 'ionian', '1:maj7 6:7b9* 2:m7 5:7'],
  ],
  'dim-wh': [
    ['dim7', '1', '♯I°7 in {key}, passing from I to ii', 'ionian', '1:maj7 #1:dim7* 2:m7 5:7'],
    ['dim7', '1', 'vii°7 in {key}', 'harm-min', '7:dim7* 1:min'],
  ],
  'whole-tone': [
    ['7#5', '1', 'V in {key}', 'ionian', '2:m7 5:7#5* 1:maj7'],
    ['aug', '1', 'the passing I+ in {key}', 'ionian', '1:maj 1:aug* 4:maj'],
  ],
  'bebop-dom': [
    ['7', '1', 'V in {key}', 'ionian', '2:m7 5:7* 1:maj7'],
    ['m7', '4', 'ii in {key}: bebop players treat ii–V as one long V7', 'ionian', '2:m7* 5:7 1:maj7'],
  ],
  'bebop-maj': [
    ['6', '1', 'I in {key}', 'ionian', '1:6* 6:7 2:m7 5:7'],
    ['maj7', '1', 'I in {key}', 'ionian', '2:m7 5:7 1:maj7*'],
  ],
  'bebop-dor': [
    ['m7', '1', 'ii in {key}', 'ionian', '2:m7* 5:7 1:maj7'],
    ['m7', '1', 'i of a minor vamp', 'dorian', '1:m7* 4:7'],
  ],
};

const KEY_WORD = { ionian: 'major', aeolian: 'minor', 'harm-min': 'minor', 'mel-min': 'minor', blues: '' };
// a degree above a note, with ♯1 (C to C♯) as well as the usual intervals
const up = (n, deg) => (deg === '#1' ? { letter: n.letter, acc: n.acc + 1 } : T.transpose(n, deg));
// no double sharps or flats on a chord root: B𝄫7 is written A7
const plain = (n) => (Math.abs(n.acc) > 1 ? T.enharmonic(n) : n);
const sym = (root, q) => T.pretty(T.chordSymbol(plain(root), q));
const SHARP = ['C', 'C#', 'D', 'D#', 'E', 'F', 'F#', 'G', 'G#', 'A', 'A#', 'B'];
const FLAT = ['C', 'Db', 'D', 'Eb', 'E', 'F', 'Gb', 'G', 'Ab', 'A', 'Bb', 'B'];
// the key's tonic spelled so the key's own scale has the fewest accidentals (C♯ Phrygian, not D♭ Phrygian)
function tonicOf(pc, key) {
  let best = null;
  // minor keys are spelled by their key signature (G♯ minor, not A♭ minor)
  const ks = { 'harm-min': 'aeolian', 'mel-min': 'aeolian' }[key] || key;
  for (const nm of new Set([SHARP[pc], FLAT[pc]])) {
    const r = T.parseNote(nm);
    const c = ivsOf(ks).reduce((s, iv) => { const n = T.transpose(r, iv.replace(/^(b?#?)(9|11|13)$/, (m, a, d) => a + { 9: 2, 11: 4, 13: 6 }[d])); return s + Math.abs(n.acc) * (Math.abs(n.acc) > 1 ? 4 : 1); }, 0) + (nm.length > 1 ? 0.5 : 0);
    if (!best || c < best.c) best = { c, r };
  }
  return best.r;
}
const FROM = { '2': 'the chord’s 2nd', b3: 'the chord’s ♭3', '3': 'the chord’s 3rd', '4': 'the chord’s 4th', '5': 'the chord’s 5th', b2: 'a half step above the chord’s root' };

// the anchors for scale id with its root spelled as `root`: [{ chord, where, from, prog: [{ name, on }] }]
export function anchorsFor(id, root) {
  return (ANCHOR[id] || []).map(([q, from, where, key, prog]) => {
    // the chord's root: the scale's root lies `from` above it
    const cPc = ((T.notePc(root) - semi(from)) % 12 + 12) % 12;
    if (!key) return { chord: sym(T.transposeSemis(root, -semi(from)), q), where, from: FROM[from] || '', prog: [] };
    const toks = prog.split(' ').map((t) => { const [d, rest] = t.split(':'); return { d, q: rest.replace('*', ''), on: rest.endsWith('*') }; });
    const at = toks.find((t) => t.on);
    const tonic = tonicOf(((cPc - (at.d === '#1' ? 1 : semi(at.d))) % 12 + 12) % 12, key);
    const keyName = `${T.noteName(tonic, true)}${KEY_WORD[key] === '' ? '' : ` ${KEY_WORD[key] || nameOf(key)}`}`;
    const list = toks.map((t) => ({ name: sym(up(tonic, t.d), t.q), on: t.on }));
    return { chord: list.find((x) => x.on).name, where: where.replace('{key}', keyName), from: FROM[from] || '', prog: list };
  });
}

// why this scale and not the others you could play over the same chords, and how each sounds
export const WHY = {
  ionian: 'Over a maj7 the other choices are Lydian and the major pentatonic. Ionian is the plain, settled “home” sound, but its 4 rubs against the chord’s 3rd, so pass through it. Lydian raises that 4 to ♯4: brighter and more floating, with no clash. The major pentatonic leaves out the 4 and 7: the sweetest, safest version.',
  dorian: 'Over a minor chord the other choices are Aeolian, Phrygian and melodic minor. Dorian’s natural 6 makes it the brightest of them: the hip, funky, hopeful minor (Santana, Miles, Daft Punk). Aeolian’s ♭6 is sadder and darker, Phrygian’s ♭2 darker still and exotic, and melodic minor (with a major 7) sounds finished and sophisticated, a minor tonic. On a ii chord in jazz, Dorian is the default: its notes are the key’s.',
  phrygian: 'The other minor choices, Dorian and Aeolian, are brighter. Phrygian’s ♭2 is the darkest common minor sound: Spanish, metal, menacing. Use it when the music leans on a ♭II chord or a pedal. Over an ordinary m7 it sounds wrong. Phrygian dominant (with a major 3rd) is the flamenco, major-chord version.',
  lydian: 'Over a maj7 the other choice is Ionian, one note different. Ionian’s 4 clashes with the 3rd and wants to resolve. Lydian’s ♯4 removes the clash: bright, dreamy, unresolved, the film-score sound. On a IV chord it’s simply the key’s notes. If the chord is a 7th, use Lydian dominant.',
  mixolydian: 'Over a dominant 7th, from least tension to most: Mixolydian (plain, bluesy major), Lydian dominant (♯11: brighter, floating), Phrygian dominant (♭9 ♭13: dark, heading to minor), half-whole diminished (♭9 ♯9 ♯11 with a natural 13: tense but bright), altered (every tension at once). Mixolydian adds no tension: it tells you the chord is home, so it’s right for vamps, blues and rock, and for a V7 going to a major chord.',
  aeolian: 'The other minor choices are Dorian and harmonic minor. Dorian differs by one note: its natural 6 is brighter and funkier, while Aeolian’s ♭6 is sadder, the rock-ballad minor. Aeolian fits when the song has a ♭VI chord (Am F G). Harmonic minor raises the 7 to give a strong V7 and a more dramatic, classical sound. The minor pentatonic is the safe subset.',
  locrian: 'Over m7♭5 the other choice is Locrian ♮2. Locrian’s ♭2 is a ♭9 against the chord’s root: dark and rough. Locrian ♮2 swaps it for a natural 9: smoother, the usual modern jazz choice. Locrian is right when you want exactly the key’s notes (vii of a major key, ii of a natural minor one).',
  'min-pent': 'Against the full minor modes (Dorian, Aeolian): five notes, no half steps, so nothing clashes over a minor chord, and it sounds bluesy and vocal, not like a scale. The modes add the 2 and the 6 or ♭6 for more colour and to say which minor it is. The blues scale adds the ♭5 for grit. Moving it to another root (the chord’s 5th, 2nd, 3rd or ♭3) gives extensions and even altered sounds from shapes you already know.',
  'maj-pent': 'Against Ionian and Mixolydian: no 4 and no 7, so nothing clashes over a major or dominant chord. It’s sweet and open: country, soul, pop. Ionian and Mixolydian add the 4 and 7 when you want to spell the chord out more. The major blues scale adds the ♭3 to slide from.',
  blues: 'Against the minor pentatonic: the same notes plus the ♭5 blue note, for more grit and tension. Against the major pentatonic and major blues scales: over a major blues the minor blues scale is the tough rock sound, and the major ones are sweeter (country, B.B. King). Most blues players mix both.',
  'maj-blues': 'Against the blues scale: brighter and sweeter, because its ♭3 slides up into the 3 rather than sitting against it. B.B. King, country, gospel. Mixolydian is the full-mode version, and the minor blues scale is the tougher one.',
  'dom-pent': 'Against Mixolydian: it drops the 4 (the avoid note) and the 6, so every note works over the chord: punchy, modern, funk. Against the major pentatonic: it has the ♭7, so it sounds dominant rather than sweet.',
  'm6-pent': 'Against Dorian: Dorian’s colour (the 6) without the 2: cleaner and more modern. Against the minor pentatonic: it swaps the ♭7 for the 6, for a hip, jazz-minor sound.',
  'mel-min': 'On a minor tonic the other choices are Dorian, Aeolian and harmonic minor. Melodic minor’s natural 6 and 7 give a bittersweet, sophisticated minor that sounds like an ending; Dorian (♭7) is more modal and funky, harmonic minor (♭6 and 7) darker and more classical. Its modes are what jazz players use over other chords: altered, Lydian dominant, Locrian ♮2.',
  'dorian-b2': 'Over a sus♭9 chord the other choice is Phrygian. Both have the ♭9; Dorian ♭2 has a natural 6, so it’s a little brighter and more modern. Over a plain sus chord with no ♭9, use Mixolydian or Dorian from the 5th instead.',
  'lyd-aug': 'Against Lydian: it raises the 5 as well as the 4, so it’s dreamier and less settled. Use it only when the chord has a ♯5; otherwise Lydian.',
  'lyd-dom': 'Over a 7th chord the main other choice is Mixolydian, one note different: the ♯11 instead of the 4. There’s no avoid note, and it sounds bright, floating, a little outside. It’s right for dominants that don’t resolve down a 5th. Against altered: Lydian dominant keeps the 9 and 13 natural, so it’s much less tense. Altered is for V7s that resolve.',
  'mixo-b6': 'Against Mixolydian: the ♭13 adds a darker pull towards minor. Against Phrygian dominant: a natural 9 instead of ♭9, so softer. Against altered: much less tension; it still sounds like a plain 7th chord.',
  'locrian-n2': 'Over m7♭5 the other choice is Locrian. Locrian’s ♭2 rubs as a ♭9 against the root; Locrian ♮2’s natural 9 is smoother and more open, the modern jazz default. Use Locrian when you want the key’s notes exactly.',
  altered: 'Over a dominant 7th, the other choices, from least tension to most: Mixolydian (no added tension, plain and bluesy), Lydian dominant (♯11: bright and floating, for chords that don’t resolve), Phrygian dominant (♭9 and ♭13 but a natural 5: dark, classical, Spanish), half-whole diminished (♭9 ♯9 ♯11 with a natural 5 and 13: tense but bright). Altered has every tension at once (♭9 ♯9 ♯11 ♭13), with no natural 5 or 9. It’s the most tense and the darkest, with the strongest pull to the next chord: the modern jazz sound. Use it when the V7 resolves and you want a big release, above all into minor. On a vamp that doesn’t resolve, the tension never releases, so it just sounds wrong.',
  'harm-min': 'Against Aeolian: the raised 7 gives a leading tone and a real V7: dramatic, classical, Middle-Eastern; Aeolian has no strong pull home. Against melodic minor: harmonic minor keeps the ♭6, and the gap from ♭6 up to 7 gives its exotic sound.',
  'phryg-dom': 'On a V7 going to minor the other choices are altered and half-whole diminished. Phrygian dominant keeps a natural 5 and 11, so it’s dark (♭9, ♭13) but classical and Spanish rather than jazzy. Altered is denser and more modern; diminished is brighter (natural 13). Against Mixolydian: the ♭9 and ♭13 point to a minor chord, not a major one.',
  'harm-maj': 'Against Ionian: the ♭6 borrows from the minor iv chord, so it’s a major sound with a shadow: bittersweet, a little Beatles. Ionian is plain and bright.',
  'dim-hw': 'Against altered: both have ♭9, ♯9 and ♯11, but diminished keeps a natural 5 and 13, so it’s tense but brighter. It’s symmetrical too: every lick repeats a minor 3rd up. It suits a 13♭9 and a V7 going to a major chord. Altered (♭13) is darker and pulls harder into minor. Against Phrygian dominant: a natural 13 instead of ♭13.',
  'dim-wh': 'Over a °7 chord the other choice is the harmonic minor that the chord comes from. Whole-half adds a note a whole step above each chord tone: symmetrical, smooth, tense. Harmonic minor sounds more classical and points to the key.',
  'whole-tone': 'Against altered: whole tone has the ♯5 and ♯11 but a natural 9 and no ♭9 or ♯9: dreamy, floating, unsettled (Debussy, Monk) rather than gritty. Altered is denser and darker. Use it on 7♯5 and augmented chords.',
  'bebop-dom': 'Against Mixolydian: one added passing note (the 7), so a run of 8ths starting on a chord tone keeps chord tones on the beats: the swing and bebop line sound. Use it for lines; for modal vamps, Mixolydian.',
  'bebop-maj': 'Against Ionian: an added passing ♯5, so 8th-note runs land chord tones on the beats (Barry Harris’s 6th-diminished sound). Use it for lines; Ionian or Lydian for anything slower.',
  'bebop-dor': 'Against Dorian: an added passing 3 between the ♭3 and 4, so 8th-note runs land chord tones on the beats. Use it for bebop lines; Dorian for modal playing.',
};
