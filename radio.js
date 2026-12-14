// radio.js — Architectural ambient soundscape presets for bevelez.ai
// Four original, warm procedural compositions crafted for the Moonlit Overlook,
// the Obsidian Courtyard and the wet-stone Speakeasy Alleyway.

// Optional Lyria 3.5 orchestral bed for 'Moonlit Valley'.
// generate_overlook_lyria.py flips this flag to `true` automatically after it
// has rendered ./assets/overlook-lyria-orchestral.mp3. While it is `false` the
// engine never requests the file (so a missing MP3 can never produce a 404 in
// the console) and the procedural orchestra plays instead.
export const LYRIA_OVERLOOK_READY = false;
export const LYRIA_OVERLOOK_TRACK = './assets/overlook-lyria-orchestral.mp3';

export const SOUNDSCAPES = [
  {
    id: 'moonlit_valley',
    name: 'Moonlit Valley',
    subtitle: 'Hushed orchestral cello, low brass \u0026 soft rain',
    bpm: 54,
    // D minor, 8-bar arc: Dm(add9) -> Bbmaj7 -> Gm9 -> A7sus4 -> Dm7 -> F/C -> Bbmaj7(#11) -> A
    // chord[0] = contrabass root, chord[1..3] = divisi string bed, chord[3..5] = harp colours
    chords: [
      [38, 50, 57, 62, 64, 65],
      [34, 46, 53, 57, 62, 65],
      [43, 50, 55, 58, 62, 69],
      [45, 52, 57, 62, 64, 67],
      [38, 50, 57, 60, 62, 65],
      [36, 48, 53, 57, 60, 65],
      [34, 46, 53, 57, 62, 64],
      [45, 52, 57, 61, 64, 69]
    ],
    // Solo cello line: [bar, step, midi, beats, velocity]
    melody: [
      [0, 4, 57, 2.6, 0.80],
      [0, 13, 60, 1.0, 0.62],
      [1, 0, 62, 3.0, 0.86],
      [1, 12, 60, 1.0, 0.60],
      [2, 0, 58, 2.0, 0.78],
      [2, 8, 57, 1.5, 0.66],
      [2, 14, 55, 1.6, 0.62],
      [3, 4, 57, 3.4, 0.74],
      [4, 2, 62, 2.0, 0.82],
      [4, 10, 64, 1.5, 0.70],
      [5, 0, 65, 3.0, 0.90],
      [5, 12, 64, 1.0, 0.64],
      [6, 0, 62, 2.5, 0.80],
      [6, 10, 65, 1.5, 0.66],
      [7, 0, 64, 2.0, 0.76],
      [7, 8, 61, 3.2, 0.70]
    ],
    // Distant French horn open-fifth swells: [bar, step, [midis], beats, velocity]
    horns: [
      [0, 0, [50, 57], 6.0, 0.80],
      [2, 8, [43, 50], 6.0, 0.70],
      [4, 0, [50, 57], 6.0, 0.90],
      [5, 8, [48, 55], 4.0, 0.66],
      [6, 8, [46, 53], 4.0, 0.70],
      [7, 0, [45, 52], 5.0, 0.86]
    ],
    voice: 'orchestral',
    padLevel: 0.05,
    rainLevel: 0.074,
    airLevel: 0.03,
    reverbMix: 0.62,
    filterCutoff: 900,
    lyriaTrack: LYRIA_OVERLOOK_READY ? LYRIA_OVERLOOK_TRACK : null,
    lyriaLevel: 0.46
  },
  {
    id: 'courtyard',
    name: 'Twilight Courtyard',
    subtitle: 'Felt piano & warm twilight air',
    bpm: 64,
    // Dmaj9 -> Bm9 -> Gmaj7(#11) -> A6/9
    chords: [
      [50, 57, 61, 64, 66, 69],
      [47, 54, 57, 61, 62, 66],
      [43, 50, 54, 59, 61, 66],
      [45, 52, 57, 59, 61, 64]
    ],
    melody: [
      [0, 0, 73, 3.2, 0.42],
      [0, 5, 76, 2.8, 0.36],
      [0, 10, 74, 3.4, 0.32],
      [1, 2, 69, 3.6, 0.38],
      [1, 9, 73, 2.6, 0.34],
      [1, 13, 71, 3.0, 0.30],
      [2, 0, 74, 3.8, 0.40],
      [2, 6, 78, 3.2, 0.34],
      [2, 12, 73, 3.4, 0.30],
      [3, 1, 71, 3.5, 0.35],
      [3, 8, 69, 4.2, 0.38],
      [3, 13, 64, 3.0, 0.28]
    ],
    voice: 'felt',
    padLevel: 0.14,
    rainLevel: 0.088,
    airLevel: 0.036,
    reverbMix: 0.48,
    filterCutoff: 1450
  },
  {
    id: 'alley',
    name: 'Rain in the Alley',
    subtitle: 'Wet basalt rain & muted late-night Rhodes',
    bpm: 58,
    // F#m9 -> Dmaj9 -> Bm11 -> C#m9
    chords: [
      [42, 49, 52, 56, 57, 61],
      [50, 54, 57, 61, 64, 66],
      [47, 54, 57, 61, 62, 64],
      [49, 56, 59, 63, 64, 68]
    ],
    melody: [
      [0, 1, 68, 3.5, 0.36],
      [0, 7, 69, 2.8, 0.32],
      [0, 12, 64, 3.6, 0.30],
      [1, 0, 66, 3.8, 0.38],
      [1, 6, 73, 3.0, 0.30],
      [1, 11, 71, 3.2, 0.28],
      [2, 2, 69, 3.4, 0.35],
      [2, 8, 66, 3.2, 0.32],
      [2, 13, 64, 3.0, 0.26],
      [3, 0, 68, 4.0, 0.34],
      [3, 7, 71, 3.2, 0.30],
      [3, 12, 68, 3.6, 0.25]
    ],
    voice: 'rhodes',
    padLevel: 0.13,
    rainLevel: 0.165,
    airLevel: 0.04,
    reverbMix: 0.52,
    filterCutoff: 1180
  },
  {
    id: 'atelier',
    name: 'Atelier Stillness',
    subtitle: 'Resonant harmonic chimes & warm sub-drone',
    bpm: 52,
    // Amaj9 -> Eadd9 -> F#m11 -> Dmaj9
    chords: [
      [45, 52, 56, 59, 61, 64],
      [40, 47, 52, 54, 56, 59],
      [42, 49, 52, 56, 57, 59],
      [50, 57, 61, 64, 66, 69]
    ],
    melody: [
      [0, 0, 76, 4.2, 0.34],
      [0, 6, 80, 3.6, 0.26],
      [0, 11, 73, 4.0, 0.30],
      [1, 2, 71, 4.0, 0.32],
      [1, 9, 76, 3.8, 0.28],
      [2, 0, 73, 4.4, 0.34],
      [2, 7, 71, 3.6, 0.28],
      [2, 12, 68, 4.0, 0.25],
      [3, 1, 73, 4.2, 0.32],
      [3, 8, 76, 4.5, 0.30],
      [3, 13, 78, 3.6, 0.24]
    ],
    voice: 'chime',
    padLevel: 0.16,
    rainLevel: 0.025,
    airLevel: 0.045,
    reverbMix: 0.60,
    filterCutoff: 1680
  }
];

export const DEFAULT_SOUNDSCAPE = 0;

// Compatibility aliases
export const STATIONS = SOUNDSCAPES;
export const DEFAULT_STATION = DEFAULT_SOUNDSCAPE;
