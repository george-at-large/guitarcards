// The chords of a key, exactly as on the Key Map (chordmap.html), with where each one tends to go next.
// Every chord is spelled from the tonic by letter steps (d) and semitones (s), so any key comes out right; a slash
// chord's bass is a scale degree (bd, bs), as the numerals say it (IV/5 = IV over the 5th of the key).
// In reasons, {d,s} is a note of the key: {4,7} is G in C major, {1,1} is D♭.
//
// fields: num (shown), q (theory.js quality), cat (dia, mi, sec, sub, dim, sl), lv (1 simple map, 2 full map only),
// fn (T tonic, PD predominant, D dominant, S applied: tension toward a chord that isn't home), home (the tonic),
// next [[id, weight, why]] where it goes, like (a borrowed chord enters where this diatonic one would),
// approach (it is reached by setting up its target: its weight in is inherited from its target's),
// from (a passing chord: only after these), notFrom, whyIn (why you'd go to it), what (what it is).

const c = (id, num, d, s, q, cat, lv, fn, more = {}) => ({ id, num, d, s, q, cat, lv, fn, ...more });

export const CATS = {
  dia: { name: 'Diatonic', short: 'in the key', col: 'var(--dia)' },
  mi: { name: 'Borrowed', short: 'borrowed', col: 'var(--mi)' },
  sec: { name: 'Secondary', short: 'secondary', col: 'var(--sec)' },
  sub: { name: 'Tritone sub', short: 'tritone sub', col: 'var(--sub)' },
  dim: { name: 'Diminished', short: 'diminished', col: 'var(--dimc)' },
  sl: { name: 'Slash', short: 'slash chord', col: 'var(--sl)' },
};

const MAJOR = [
  c('I', 'I', 0, 0, 'maj7', 'dia', 1, 'T', { home: true, what: 'Home: the most stable chord in the key.',
    next: [['IV', 28, 'Up a fourth to IV: the first step away from home.'], ['vi', 20, 'Down a third to vi, the relative minor: two notes stay.'],
      ['V7', 16, 'Straight to V: tension right away.'], ['ii', 13, 'Up a step to ii, a predominant: it starts the ii–V.'],
      ['iii', 5, 'Up to iii: soft, two notes stay.'], ['V/7', 5, 'V over its 3rd: the bass steps down {0,0} → {6,11}.'],
      ['bVII', 5, 'Down a step to ♭VII: borrowed, the Mixolydian rock sound.'], ['bVI', 4, 'Down to ♭VI: borrowed from minor, a dark lift.'],
      ['bIII', 3, 'Up to ♭III: borrowed, the rock climb begins.']] }),
  c('I7', 'I7', 0, 0, '7', 'sec', 1, 'S', { approach: true, what: 'V7 of IV: home with a ♭7 that pulls to IV.', whyIn: 'I7 turns home into the V of IV: the {6,10} pulls down to IV.',
    next: [['IV', 45, 'I7 is V7 of IV: its {6,10} falls to {5,9}, the 3rd of IV.'], ['IV7', 12, 'Into IV7: the blues.'], ['iv', 6, 'Into the minor iv: gospel and blues.']] }),
  c('bII7', '♭II7', 1, 1, '7', 'sub', 2, 'D', { like: 'V7', likeK: 0.3, what: 'Tritone sub of V7: same 3rd and 7th, root a half step above home.', whyIn: '♭II7 stands in for V7: same tritone, and the bass will slide down a half step home.',
    next: [['I', 50, 'Tritone sub: the bass slides down a half step home, {1,1} → {0,0}.']] }),
  c('#io7', '♯i°7', 0, 1, 'dim7', 'dim', 1, 'S', { from: ['I', 'I/3'], pw: 9, what: 'Passing diminished between I and ii.', whyIn: 'Passing dim: fills the half step between I and ii.',
    next: [['ii', 50, 'Passing dim: the bass climbs {0,0}, {0,1}, {1,2} into ii.']] }),
  c('ii', 'ii', 1, 2, 'm7', 'dia', 1, 'PD', { what: 'The predominant of jazz: it sets up V.',
    next: [['V7', 45, 'Down a fifth to V: the ii–V, the strongest move in jazz.'], ['I/5', 7, 'Into the cadential 6-4, then V.'],
      ['iii', 6, 'Up a step to iii: a walking line, I – ii – iii – IV.'], ['IV', 5, 'Up to IV: still predominant, a little brighter.'],
      ['viih7', 3, 'To viiø7: a softer dominant.'], ['I', 3, 'ii straight home: a gentle, modal close.']] }),
  c('iih7', 'iiø7', 1, 2, 'm7b5', 'mi', 2, 'PD', { like: 'ii', what: 'ii borrowed from minor: the {5,8} darkens it.', whyIn: 'iiø7: ii borrowed from minor, its {5,8} darkens it and will fall to {4,7}.',
    next: [['V7', 40, 'The minor ii–V: the {5,8} falls to {4,7}.'], ['V7b9', 18, 'Into V7♭9: the {5,8} stays as the ♭9.']] }),
  c('II7', 'II7', 1, 2, '7', 'sec', 1, 'S', { approach: true, what: 'V7 of V: the brightest secondary dominant.', whyIn: 'II7 is V of V: its {3,6} will rise to {4,7}.',
    next: [['V7', 45, 'V7 of V: {3,6} rises to {4,7}.'], ['V7sus4', 8, 'Into V7sus4: let V float first.'], ['ii', 5, 'II7 to ii: the 3rd sighs down a half step before the ii–V.']] }),
  c('bIII', '♭III', 2, 3, 'maj', 'mi', 1, 'T', { what: 'Borrowed from minor: a major chord on the ♭3.', whyIn: '♭III: borrowed from minor, a bold major chord on the {2,3}.',
    next: [['IV', 22, '♭III – IV – I: the rock climb.'], ['bVI', 14, 'Down a fifth to ♭VI: stays in the borrowed colour.'],
      ['bVII', 12, 'Up a step to ♭VII.'], ['ii', 8, 'Back into the key through ii.'], ['I', 8, 'Straight home: a minor-to-major lift.']] }),
  c('bIII7', '♭III7', 2, 3, '7', 'sub', 2, 'S', { approach: true, what: 'Tritone sub of VI7: slides down a half step into ii.', whyIn: '♭III7 stands in for VI7 (V of ii): it will slide down a half step into ii.',
    next: [['ii', 50, 'Tritone sub of VI7: the bass slides {2,3} → {1,2} into ii.']] }),
  c('#iio7', '♯ii°7', 1, 3, 'dim7', 'dim', 2, 'S', { from: ['ii'], pw: 9, what: 'Passing diminished between ii and iii.', whyIn: 'Passing dim: fills the half step between ii and iii.',
    next: [['iii', 45, 'Passing dim: the bass climbs {1,2}, {1,3}, {2,4} into iii.'], ['I/3', 15, 'Up into I over its 3rd: the same bass climb, landing on home.']] }),
  c('iii', 'iii', 2, 4, 'm7', 'dia', 1, 'T', { what: 'A soft tonic stand-in: shares two notes with I.',
    next: [['vi', 35, 'Down a fifth to vi: the circle of fifths.'], ['IV', 25, 'Up a step to IV.'], ['ii', 10, 'Down a step to ii: a falling line.'], ['I', 4, 'Back home.']] }),
  c('iiih7', 'iiiø7', 2, 4, 'm7b5', 'sec', 2, 'S', { approach: true, what: 'The ii of ii: iiiø7 – VI7 – ii.', whyIn: 'iiiø7 is the ii of ii: it starts a little ii–V into ii.',
    next: [['VI7', 50, 'A ii–V into ii: iiiø7 – VI7 – ii.']] }),
  c('III7', 'III7', 2, 4, '7', 'sec', 1, 'S', { approach: true, what: 'V7 of vi.', whyIn: 'III7 is V of vi: its {4,8} will rise to {5,9}.',
    next: [['vi', 50, 'V7 of vi: its {4,8} rises to {5,9}.'], ['VI7', 10, 'III7 – VI7: the ragtime chain of dominants.'], ['IV', 6, 'A deceptive turn: {4,8} rises to {5,9}, the 3rd of IV.']] }),
  c('I/3', 'I/3', 0, 0, 'maj', 'sl', 2, 'T', { bd: 2, bs: 4, from: ['I', 'ii', '#iio7'], pw: 8, what: 'Home over its 3rd: a passing bass note.', whyIn: 'I over its 3rd: the bass walks while the harmony stays home.',
    next: [['IV', 30, 'The bass steps {2,4} → {3,5} into IV.'], ['ii', 10, 'Back down to ii: the bass steps {2,4} → {1,2}.']] }),
  c('IV', 'IV', 3, 5, 'maj7', 'dia', 1, 'PD', { what: 'The predominant: away from home, not yet tense.',
    next: [['V7', 30, 'Up a step to V: predominant to dominant.'], ['I', 20, 'Plagal: IV home, the amen.'], ['iv', 10, 'IV turns minor: the {5,9} falls to {5,8}, then home.'],
      ['ii', 8, 'Down a third to ii: still predominant.'], ['I/5', 8, 'Into the cadential 6-4: IV – I/5 – V – I.'], ['vi', 5, 'Down to vi.'],
      ['iii', 4, 'Down a step: IV – iii – ii – I.'], ['bVII', 4, 'IV – ♭VII: borrowed, the rock move.']] }),
  c('iv', 'iv', 3, 5, 'min', 'mi', 1, 'PD', { like: 'IV', what: 'IV borrowed from minor: the {5,8} wants to fall to {4,7}.', whyIn: 'iv: IV borrowed from minor, its {5,8} will fall to {4,7}.',
    next: [['I', 35, 'Minor plagal: the {5,8} falls to {4,7} home. The saddest way home.'], ['V7', 15, 'iv to V: a dark predominant.'],
      ['bVII7', 12, 'iv – ♭VII7 – I: the backdoor ii–V.'], ['bVI', 6, 'Stays in the minor colour.']] }),
  c('IV7', 'IV7', 3, 5, '7', 'mi', 2, 'PD', { like: 'IV', likeK: 0.25, what: 'IV with a ♭7: the blues IV.', whyIn: 'IV7: the blues IV, its {2,3} a blue note against the key.',
    next: [['I', 30, 'Blues: IV7 back home.'], ['I7', 18, 'Back to I7: the 12-bar.'], ['V7', 8, 'On to V.'], ['#ivo7', 6, 'Up through the passing dim.']] }),
  c('#ivo7', '♯iv°7', 3, 6, 'dim7', 'dim', 2, 'S', { from: ['IV', 'iv', 'IV7'], pw: 10, what: 'Passing diminished between IV and V.', whyIn: 'Passing dim: fills the half step between IV and V.',
    next: [['V7', 25, 'Passing dim: the bass climbs {3,5}, {3,6}, {4,7} into V.'], ['I/5', 25, '♯iv°7 into the cadential 6-4: the classic gospel and classical move.']] }),
  c('#ivh7', '♯ivø7', 3, 6, 'm7b5', 'sec', 2, 'S', { approach: true, what: 'The ii of iii: ♯ivø7 – VII7 – iii.', whyIn: '♯ivø7 is the ii of iii: it starts a ii–V into iii.',
    next: [['VII7', 45, 'A ii–V into iii: ♯ivø7 – VII7 – iii.'], ['IV', 10, 'The bass falls a half step, {3,6} → {3,5}: a descending line.']] }),
  c('V7', 'V7', 4, 7, '7', 'dia', 1, 'D', { what: 'The dominant: its {6,11} wants home, its tritone wants to close.',
    next: [['I', 55, 'Authentic cadence: {6,11} rises to {0,0}, {3,5} falls to {2,4}.'], ['vi', 12, 'Deceptive cadence: V promises home and goes to vi.'],
      ['IV', 4, 'V back to IV: the rock retrogression.'], ['bVI', 4, 'Deceptive to ♭VI: borrowed, a dramatic turn.']] }),
  c('V7sus4', 'V7sus4', 4, 7, '7sus4', 'dia', 2, 'D', { like: 'V7', likeK: 0.35, what: 'V with the 4th for the 3rd: it hangs before resolving.', whyIn: 'V7sus4: V hanging on the {0,0} before it resolves.',
    next: [['I', 35, 'Straight home, never resolved: the modern sound.'], ['V7', 25, 'The sus resolves: {0,0} falls to {6,11}.']] }),
  c('V7b9', 'V7♭9', 4, 7, '7b9', 'dia', 2, 'D', { like: 'V7', likeK: 0.3, what: 'V with a ♭9 borrowed from minor.', whyIn: 'V7♭9: the {5,8} on top, borrowed from minor, will fall to {4,7}.',
    next: [['I', 55, 'V7♭9 home: the {5,8} falls to {4,7}.'], ['vi', 12, 'Deceptive: into vi.']] }),
  c('V7alt', 'V7alt', 4, 7, '7alt', 'dia', 2, 'D', { like: 'V7', likeK: 0.25, what: 'V with every tension altered: maximum pull.', whyIn: 'V7alt: every tension altered, each a half step from a note of I.',
    next: [['I', 60, 'Altered V home: every altered note resolves by a half step.']] }),
  c('vm7', 'vm7', 4, 7, 'm7', 'sec', 2, 'S', { approach: true, what: 'The ii of IV: vm7 – I7 – IV.', whyIn: 'vm7 is the ii of IV: it starts a ii–V into IV.',
    next: [['I7', 50, 'A ii–V into IV: vm7 – I7 – IV.']] }),
  c('IV/5', 'IV/5', 3, 5, 'maj', 'sl', 2, 'D', { bd: 4, bs: 7, like: 'V7', likeK: 0.35, what: 'IV over the 5th: a soft dominant.', whyIn: 'IV over the {4,7} bass: a soft dominant, gospel and pop.',
    next: [['I', 40, 'A soft dominant home: IV over the {4,7} bass resolves to I.'], ['V7', 12, 'Into V proper.']] }),
  c('bVI', '♭VI', 5, 8, 'maj7', 'mi', 1, 'PD', { like: 'vi', likeK: 0.35, what: 'Borrowed from minor: big and dark.', whyIn: '♭VI: borrowed from minor, a dark, cinematic major chord.',
    next: [['bVII', 30, '♭VI – ♭VII – I: the epic cadence.'], ['V7', 14, '♭VI to V: the {5,8} falls to {4,7}.'], ['I', 14, '♭VI straight home: two notes slide.'],
      ['iv', 10, 'Stays in the minor colour.']] }),
  c('bVI7', '♭VI7', 5, 8, '7', 'sub', 2, 'S', { approach: true, what: 'Tritone sub of II7, and a backdoor to I.', whyIn: '♭VI7 stands in for II7 (V of V): it will slide down a half step into V.',
    next: [['V7', 25, 'Tritone sub of II7: the bass slides {5,8} → {4,7} into V.'], ['I', 20, 'The backdoor: ♭VI7 straight home.']] }),
  c('#vo7', '♯v°7', 4, 8, 'dim7', 'dim', 2, 'S', { from: ['V7', 'V7b9', 'V/7'], pw: 8, what: 'Passing diminished between V and vi.', whyIn: 'Passing dim: fills the half step between V and vi.',
    next: [['vi', 45, 'Passing dim: the bass climbs {4,7}, {4,8}, {5,9} into vi.']] }),
  c('vi', 'vi', 5, 9, 'm7', 'dia', 1, 'T', { what: 'The relative minor: a tonic stand-in.',
    next: [['IV', 28, 'Down a third to IV.'], ['ii', 25, 'Down a fifth to ii: the circle.'], ['V7', 10, 'Up a step to V.'], ['iii', 8, 'Down a fourth to iii: the Canon move.'], ['I', 5, 'Back home.']] }),
  c('VI7', 'VI7', 5, 9, '7', 'sec', 1, 'S', { approach: true, what: 'V7 of ii.', whyIn: 'VI7 is V of ii: its {0,1} will rise to {1,2}.',
    next: [['ii', 50, 'V7 of ii: its {0,1} rises to {1,2}.'], ['II7', 10, 'VI7 – II7: a chain of dominants.']] }),
  c('bVII', '♭VII', 6, 10, 'maj', 'mi', 1, 'PD', { what: 'Borrowed from Mixolydian: the rock chord.', whyIn: '♭VII: borrowed, a whole step below home.',
    next: [['I', 35, 'The Mixolydian cadence: ♭VII up a step home.'], ['IV', 25, '♭VII – IV – I: the double plagal.'], ['bVI', 8, 'Down to ♭VI.']] }),
  c('bVII7', '♭VII7', 6, 10, '7', 'mi', 2, 'D', { like: 'V7', likeK: 0.2, what: 'The backdoor dominant.', whyIn: '♭VII7: the backdoor dominant, home from a whole step below.',
    next: [['I', 50, 'Backdoor dominant: ♭VII7 up a whole step home.']] }),
  c('viih7', 'viiø7', 6, 11, 'm7b5', 'dia', 1, 'D', { like: 'V7', likeK: 0.2, what: 'A soft dominant built on the leading tone.', whyIn: 'viiø7: a soft dominant on the leading tone.',
    next: [['I', 30, 'The leading tone {6,11} rises home.'], ['iii', 15, 'Down a fifth to iii.'], ['III7', 8, 'Into III7: a ii–V into vi.']] }),
  c('viio7', 'vii°7', 6, 11, 'dim7', 'dim', 2, 'D', { like: 'V7', likeK: 0.15, what: 'The leading-tone diminished: V7♭9 without its root.', whyIn: 'vii°7: V7♭9 without its root, pulling hard to I.',
    next: [['I', 55, 'Leading-tone dim: {6,11} rises home, {5,8} falls to {4,7}.']] }),
  c('VII7', 'VII7', 6, 11, '7', 'sec', 2, 'S', { approach: true, what: 'V7 of iii.', whyIn: 'VII7 is V of iii: its {1,3} will rise to {2,4}.',
    next: [['iii', 50, 'V7 of iii: its {1,3} rises to {2,4}.'], ['III7', 10, 'VII7 – III7: a chain of dominants.']] }),
  c('V/7', 'V/7', 4, 7, 'maj', 'sl', 2, 'D', { bd: 6, bs: 11, what: 'V over its 3rd: the leading tone in the bass.', whyIn: 'V over the {6,11} bass: the bass is a half step from home.',
    next: [['I', 35, 'The bass {6,11} rises home.'], ['vi', 25, 'The bass walks down {0,0}, {6,11}, {5,9}: I – V/7 – vi.']] }),
  c('bII', '♭II', 1, 1, 'maj7', 'mi', 2, 'PD', { like: 'ii', likeK: 0.25, what: 'The Neapolitan: a major chord a half step above home.', whyIn: 'The Neapolitan: a major chord on the {1,1}, borrowed from Phrygian.',
    next: [['V7', 30, 'The Neapolitan: {1,1} falls to {6,11} under V.'], ['I/5', 25, '♭II – I/5 – V: the classical Neapolitan cadence.'], ['I', 12, 'Straight home: the Phrygian slide, {1,1} → {0,0}.']] }),
  c('I/5', 'I/5', 0, 0, 'maj', 'sl', 2, 'D', { bd: 4, bs: 7, approach: true, notFrom: ['I', 'I/3', 'V7'], what: 'The cadential 6-4: I over its 5th, really V with two notes leaning.', whyIn: 'The cadential 6-4: I over the {4,7}, about to become V.',
    next: [['V7', 60, 'Cadential 6-4: {0,0} and {2,4} fall to {6,11} and {1,2} over the same bass.']] }),
];

const MINOR = [
  c('i', 'i', 0, 0, 'm7', 'dia', 1, 'T', { home: true, what: 'Home in minor.',
    next: [['iv', 22, 'Up a fourth to iv.'], ['bVI', 18, 'Down a third to ♭VI.'], ['bVII', 15, 'Down a step to ♭VII: the Aeolian sound.'],
      ['V7', 10, 'Straight to V: tension right away.'], ['bIII', 10, 'Up to ♭III, the relative major.'], ['iih7', 8, 'Up a step to iiø7.'],
      ['IV', 6, 'Up to the major IV: the Dorian lift.'], ['v', 5, 'To the minor v: modal.'], ['i/b7', 5, 'The bass steps down {0,0} → {6,10}: a walk-down begins.']] }),
  c('im6', 'im6', 0, 0, 'm6', 'mi', 2, 'T', { home: true, like: 'i', likeK: 0.3, outLike: 'i', what: 'Home with a major 6th: the Dorian colour.', whyIn: 'im6: home with the {5,9}, the Dorian colour.' }),
  c('I7', 'I7', 0, 0, '7', 'sec', 2, 'S', { approach: true, what: 'V7 of iv: home turns major and pulls to iv.', whyIn: 'I7 is V of iv: its {2,4} will rise to {3,5}.',
    next: [['iv', 50, 'V7 of iv: its {2,4} rises to {3,5}.']] }),
  c('bII', '♭II', 1, 1, 'maj7', 'mi', 2, 'PD', { like: 'iih7', likeK: 0.4, what: 'The Neapolitan: a major chord a half step above home.', whyIn: 'The Neapolitan: a major chord on the {1,1}, from Phrygian.',
    next: [['V7', 30, 'The Neapolitan: {1,1} falls to {6,11} under V.'], ['i/5', 25, '♭II – i/5 – V: the Neapolitan cadence.'], ['i', 12, 'Straight home: the Phrygian slide, {1,1} → {0,0}.']] }),
  c('bII7', '♭II7', 1, 1, '7', 'sub', 2, 'D', { like: 'V7', likeK: 0.3, what: 'Tritone sub of V7.', whyIn: '♭II7 stands in for V7: the bass will slide down a half step home.',
    next: [['i', 50, 'Tritone sub: the bass slides down a half step home.']] }),
  c('iih7', 'iiø7', 1, 2, 'm7b5', 'dia', 1, 'PD', { what: 'The minor ii: sets up V.',
    next: [['V7', 55, 'The minor ii–V: the {5,8} falls to {4,7}.'], ['i/5', 10, 'Into the cadential 6-4.'], ['V7alt', 8, 'Into an altered V.']] }),
  c('iim7', 'iim7', 1, 2, 'm7', 'mi', 2, 'PD', { like: 'iih7', likeK: 0.3, what: 'ii from Dorian: a brighter minor ii.', whyIn: 'iim7: the ii from Dorian, with the {5,9}.',
    next: [['V7', 30, 'Dorian ii to V.'], ['bIII', 10, 'Up a step to ♭III.'], ['i', 8, 'ii back home: modal.']] }),
  c('II7', 'II7', 1, 2, '7', 'sec', 2, 'S', { approach: true, what: 'V7 of V.', whyIn: 'II7 is V of V: its {3,6} will rise to {4,7}.',
    next: [['V7', 45, 'V7 of V: {3,6} rises to {4,7}.']] }),
  c('bIII', '♭III', 2, 3, 'maj7', 'dia', 1, 'T', { what: 'The relative major.',
    next: [['bVI', 22, 'Down a fifth to ♭VI: the circle.'], ['iv', 15, 'Up a step to iv.'], ['bVII', 15, 'Down a step to ♭VII.'], ['i', 8, 'Back home.'], ['iih7', 6, 'Into iiø7.']] }),
  c('bIII7', '♭III7', 2, 3, '7', 'sec', 2, 'S', { approach: true, what: 'V7 of ♭VI.', whyIn: '♭III7 is V of ♭VI: its {4,7} will rise to {5,8}.',
    next: [['bVI', 45, 'V7 of ♭VI: its {4,7} rises to {5,8}.']] }),
  c('niiio7', '♮iii°7', 2, 4, 'dim7', 'dim', 2, 'S', { from: ['bIII'], pw: 9, what: 'Passing diminished between ♭III and iv.', whyIn: 'Passing dim: fills the half step between ♭III and iv.',
    next: [['iv', 45, 'Passing dim: the bass climbs {2,3}, {2,4}, {3,5} into iv.']] }),
  c('iv', 'iv', 3, 5, 'm7', 'dia', 1, 'PD', { what: 'The minor predominant.',
    next: [['V7', 30, 'iv to V: predominant to dominant.'], ['i', 18, 'Minor plagal: iv home.'], ['bVII', 15, 'iv – ♭VII: the folk-rock move.'],
      ['iih7', 8, 'Down a third to iiø7.'], ['i/5', 8, 'Into the cadential 6-4.'], ['bVI', 6, 'Down to ♭VI.'], ['bII', 5, 'iv – ♭II: into the Neapolitan.']] }),
  c('IV', 'IV', 3, 5, 'maj', 'mi', 1, 'PD', { like: 'iv', likeK: 0.4, what: 'IV from Dorian: a major chord in a minor key.', whyIn: 'IV: from Dorian, its {5,9} brightens the minor key.',
    next: [['i', 30, 'The Dorian vamp: back home.'], ['V7', 10, 'IV to V: a bright predominant.'], ['bVII', 10, 'IV – ♭VII.']] }),
  c('#ivo7', '♯iv°7', 3, 6, 'dim7', 'dim', 2, 'S', { from: ['iv', 'IV'], pw: 10, what: 'Passing diminished between iv and V.', whyIn: 'Passing dim: fills the half step between iv and V.',
    next: [['V7', 30, 'Passing dim: the bass climbs {3,5}, {3,6}, {4,7} into V.'], ['i/5', 25, '♯iv°7 into the cadential 6-4.']] }),
  c('V7', 'V7', 4, 7, '7', 'dia', 1, 'D', { what: 'The dominant, from harmonic minor: the raised {6,11} wants home.',
    next: [['i', 60, 'Authentic cadence: {6,11} rises home, {3,5} falls to {2,3}.'], ['bVI', 18, 'Deceptive cadence: V promises home and goes to ♭VI.']] }),
  c('v', 'v', 4, 7, 'm7', 'dia', 1, 'D', { what: 'The natural-minor v: no leading tone, a softer pull.',
    next: [['bVI', 22, 'Up a half step to ♭VI.'], ['iv', 20, 'v – iv: the modal step back.'], ['i', 18, 'v home: no leading tone, the modal close.'], ['bVII', 10, 'Up to ♭VII.']] }),
  c('V7alt', 'V7alt', 4, 7, '7alt', 'dia', 2, 'D', { like: 'V7', likeK: 0.3, what: 'V with every tension altered.', whyIn: 'V7alt: every tension altered, each a half step from a note of i.',
    next: [['i', 60, 'Altered V home: every altered note resolves by a half step.']] }),
  c('bVI', '♭VI', 5, 8, 'maj7', 'dia', 1, 'PD', { what: 'Big and warm: the {5,8} wants to fall to {4,7}.',
    next: [['bVII', 28, '♭VI – ♭VII – i: the epic cadence.'], ['V7', 25, '♭VI to V: the {5,8} falls a half step to {4,7}.'], ['iv', 12, 'Down a third to iv.'],
      ['iih7', 10, 'To iiø7, then V.'], ['bIII', 8, 'Up a fifth to ♭III.'], ['i', 8, 'Straight home.']] }),
  c('bVI7', '♭VI7', 5, 8, '7', 'sub', 2, 'S', { approach: true, what: 'The augmented sixth: squeezes out to V.', whyIn: '♭VI7, the augmented sixth: its {5,8} and {3,6} squeeze out to {4,7}.',
    next: [['V7', 35, 'Augmented sixth: {5,8} falls and {3,6} rises, both to {4,7}.'], ['i/5', 15, 'Into the cadential 6-4.']] }),
  c('nvih7', '♮viø7', 5, 9, 'm7b5', 'mi', 2, 'PD', { from: ['i/b7', 'i', 'im6'], pw: 7, what: 'From melodic minor: the walk-down chord.', whyIn: '♮viø7: from melodic minor, the {5,9} in the bass on the way down.',
    next: [['bVI', 35, 'The bass keeps walking down, {5,9} → {5,8}.'], ['V7', 15, 'Into V.']] }),
  c('bVII', '♭VII', 6, 10, 'maj', 'dia', 1, 'D', { what: 'The subtonic: a whole step below home.',
    next: [['i', 30, 'Aeolian cadence: ♭VII up a step home, no leading tone.'], ['bIII', 22, 'V of the relative major: ♭VII to ♭III.'],
      ['bVI', 15, 'Back down: i – ♭VII – ♭VI, the Andalusian walk.'], ['iv', 8, 'Down to iv.']] }),
  c('i/b7', 'i/♭7', 0, 0, 'min', 'sl', 2, 'T', { bd: 6, bs: 10, from: ['i', 'im6'], pw: 9, what: 'Home over the ♭7: a walk-down in the bass.', whyIn: 'i over the {6,10}: the bass starts walking down.',
    next: [['bVI', 25, 'The bass walks down {0,0}, {6,10}, {5,8}.'], ['nvih7', 22, 'The walk-down to {5,9}: the Stairway line.'], ['iv', 10, 'Up to iv.']] }),
  c('viio7', 'vii°7', 6, 11, 'dim7', 'dim', 1, 'D', { like: 'V7', likeK: 0.25, what: 'The leading-tone diminished.', whyIn: 'vii°7: V7♭9 without its root, pulling hard home.',
    next: [['i', 55, 'Leading-tone dim: {6,11} rises home.']] }),
  c('V/7', 'V/7', 4, 7, 'maj', 'sl', 2, 'D', { bd: 6, bs: 11, like: 'V7', likeK: 0.2, what: 'V over the raised 7th: the leading tone in the bass.', whyIn: 'V over the {6,11} bass: a half step from home.',
    next: [['i', 55, 'The bass {6,11} rises home.']] }),
  c('i/5', 'i/5', 0, 0, 'min', 'sl', 2, 'D', { bd: 4, bs: 7, approach: true, notFrom: ['i', 'im6', 'i/b7', 'V7'], what: 'The cadential 6-4 in minor.', whyIn: 'The cadential 6-4: i over the {4,7}, about to become V.',
    next: [['V7', 60, 'Cadential 6-4: {0,0} and {2,3} fall to {6,11} and {1,2} over the same bass.']] }),
];

export const VOCAB = { major: MAJOR, minor: MINOR };
export const BY = { major: Object.fromEntries(MAJOR.map((x) => [x.id, x])), minor: Object.fromEntries(MINOR.map((x) => [x.id, x])) };

// known progressions: a run of the last few chords that matches one predicts what comes next (loop: it repeats)
export const PATTERNS = {
  major: [
    ['Pop four-chord', ['I', 'V7', 'vi', 'IV'], true], ['’50s progression', ['I', 'vi', 'IV', 'V7'], true], ['’50s with ii', ['I', 'vi', 'ii', 'V7'], true],
    ['ii–V–I', ['ii', 'V7', 'I']], ['Jazz turnaround', ['I', 'VI7', 'ii', 'V7'], true], ['Circle of fifths', ['iii', 'vi', 'ii', 'V7', 'I']],
    ['Ragtime chain', ['III7', 'VI7', 'II7', 'V7', 'I']], ['Mixolydian rock', ['I', 'bVII', 'IV', 'I']], ['Borrowed iv', ['I', 'IV', 'iv', 'I']],
    ['Passing dims', ['I', '#io7', 'ii', '#iio7', 'iii']], ['Tritone turnaround', ['I', 'bIII7', 'ii', 'bII7', 'I']], ['Canon', ['I', 'V/7', 'vi', 'iii', 'IV', 'I', 'IV', 'V7']],
    ['Descending bass', ['I', 'V/7', 'vi', 'IV']], ['Epic cadence', ['I', 'bVI', 'bVII', 'I']], ['Backdoor ii–V', ['iv', 'bVII7', 'I']],
    ['Neapolitan cadence', ['bII', 'I/5', 'V7', 'I']], ['Cadential 6-4', ['IV', 'I/5', 'V7', 'I']], ['ii, 6-4, V', ['ii', 'I/5', 'V7', 'I']],
    ['ii–V into IV', ['vm7', 'I7', 'IV']], ['ii–V into ii', ['iiih7', 'VI7', 'ii']], ['ii–V into iii', ['#ivh7', 'VII7', 'iii']],
    ['Rock climb', ['bIII', 'IV', 'I']], ['Gospel climb', ['IV', '#ivo7', 'I/5', 'V7', 'I']], ['Minor ii–V in major', ['iih7', 'V7', 'I']],
    ['Plagal vamp', ['I', 'IV'], true], ['Doo-wop to iii', ['I', 'iii', 'IV', 'V7'], true],
  ],
  minor: [
    ['Minor ii–V–i', ['iih7', 'V7', 'i']], ['Andalusian cadence', ['i', 'bVII', 'bVI', 'V7']], ['Epic minor', ['i', 'bVI', 'bIII', 'bVII'], true],
    ['Aeolian rock', ['i', 'bVII', 'bVI', 'bVII'], true], ['Aeolian vamp', ['i', 'bVI', 'bVII', 'i']], ['Classical minor', ['i', 'iv', 'V7', 'i']],
    ['Cadential 6-4', ['iv', 'i/5', 'V7', 'i']], ['Dorian vamp', ['i', 'IV'], true], ['Descending line', ['i', 'i/b7', 'nvih7', 'bVI']],
    ['Circle in minor', ['iv', 'bVII', 'bIII', 'bVI', 'iih7', 'V7', 'i']], ['Neapolitan cadence', ['i', 'bII', 'V7', 'i']], ['Neapolitan, 6-4', ['bII', 'i/5', 'V7', 'i']],
    ['Folk minor', ['i', 'bIII', 'bVII', 'iv'], true], ['Minor blues turn', ['bVI', 'V7', 'i']], ['Passing dim to iv', ['bIII', 'niiio7', 'iv']],
  ],
};

// ---------- spelling ----------
export const TONICS = { major: ['C', 'Db', 'D', 'Eb', 'E', 'F', 'F#', 'G', 'Ab', 'A', 'Bb', 'B'], minor: ['C', 'C#', 'D', 'Eb', 'E', 'F', 'F#', 'G', 'G#', 'A', 'Bb', 'B'] };
const LPC = [0, 2, 4, 5, 7, 9, 11];
const L = 'CDEFGAB';
export function keyOf(pc, mode) {
  const name = TONICS[mode][pc];
  return { mode, pc, name, l: L.indexOf(name[0]), acc: name.length > 1 ? (name[1] === 'b' ? -1 : 1) : 0 };
}
const ACC = { '-2': '𝄫', '-1': '♭', 0: '', 1: '♯', 2: '𝄪' };
// a note of the key: d letter steps and s semitones above the tonic; three accidentals never, two collapse
export function noteOf(key, d, s) {
  let l = (key.l + d) % 7;
  const pc = (key.pc + s) % 12;
  let a = pc - LPC[l]; while (a > 6) a -= 12; while (a < -6) a += 12;
  if (Math.abs(a) > 1) { l = (l + (a > 0 ? 1 : 6)) % 7; a = pc - LPC[l]; while (a > 6) a -= 12; while (a < -6) a += 12; }
  return { name: L[l] + ACC[a], pc, l, a };
}
export const fill = (key, s) => String(s).replace(/\{(\d),(\d+)\}/g, (m, d, x) => noteOf(key, +d, +x).name);
export function chordName(key, ch) {
  const r = noteOf(key, ch.d, ch.s).name;
  const SYM = { maj: '', min: 'm', maj7: 'maj7', m7: 'm7', 7: '7', m7b5: 'm7♭5', dim7: '°7', m6: 'm6', '7sus4': '7sus4', '7b9': '7♭9', '7alt': '7alt', mMaj7: 'm(maj7)', aug: '+' };
  return r + (SYM[ch.q] ?? ch.q) + (ch.bd != null ? '/' + noteOf(key, ch.bd, ch.bs).name : '');
}
// the bass as an interval above the chord's root (for the voice-leading solver)
const IVS = { '1,0': '1', '2,1': 'b2', '2,2': '2', '3,3': 'b3', '3,4': '3', '4,5': '4', '4,6': '#4', '5,6': 'b5', '5,7': '5', '5,8': '#5', '6,8': 'b6', '6,9': '6', '7,9': 'bb7', '7,10': 'b7', '7,11': '7' };
export function bassIv(ch) {
  if (ch.bd == null) return null;
  return IVS[`${((ch.bd - ch.d + 7) % 7) + 1},${(ch.bs - ch.s + 12) % 12}`] || null;
}
