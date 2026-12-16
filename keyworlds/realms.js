// keyworlds/realms.js — Personalized 6-Realm Video Game Typing Decks & Lighting Palettes
// Crafted specifically around Brandon's favorite worlds: Zelda, FF7, NieR, Mario, GTA VI & Destiny.

export const REALMS = [
  {
    id: 'ZELDA',
    label: 'ZELDA',
    subtitle: 'HYRULE SANCTUARY',
    accentHex: '#d98a1e',
    accentGlow: '#ffcf5c',
    secondaryHex: '#2f9e66',
    bounceColor: 0xffc44d,
    cycloramaTint: 0xf0e9db,
    audioSrc: './assets/audio/temple-of-time.mp3',
    palName: 'HERO OF TIME',
    cheerWord: 'HYAA!',
    comboWord: 'TRIFORCE!',
    missWord: 'HEY!',
    speedBase: 0.72,
    // 10-word escalating level deck (single iconic terms -> legendary phrases)
    words: [
      'HYRULE',
      'EPONA',
      'TRIFORCE',
      'KOKIRI',
      'DARUNIA',
      'NABOORU',
      'OCARINA',
      'SHEIKAH',
      'DEKU TREE',
      'MASTER SWORD',
      'SONG OF TIME',
      'TEMPLE OF TIME',
      'MAJORA MASK',
      'GERUDO VALLEY',
      'BREATH OF WILD',
      'TEARS KINGDOM',
      'LOST WOODS',
      'LON LON RANCH'
    ]
  },
  {
    id: 'FF7',
    label: 'FF7',
    subtitle: 'MIDGAR SECTOR 7',
    accentHex: '#18a88c',
    accentGlow: '#48ffd8',
    secondaryHex: '#e87d35',
    bounceColor: 0x3ef0c8,
    cycloramaTint: 0xe6ece9,
    audioSrc: './assets/audio/overlook.mp3',
    palName: 'EX-SOLDIER',
    cheerWord: 'LIMIT!',
    comboWord: 'OMNISLASH!',
    missWord: 'MISS!',
    speedBase: 0.78,
    words: [
      'MAKO',
      'CLOUD',
      'TIFA',
      'AERITH',
      'MIDGAR',
      'SHINRA',
      'MATERIA',
      'CHOCOBO',
      'BARRET',
      'SEPHIROTH',
      'BUSTER SWORD',
      'LIMIT BREAK',
      'GOLD SAUCER',
      'SECTOR SEVEN',
      'BOMBING MISSION',
      'HIGHWIND',
      'OMNISLASH',
      'ONE WINGED ANGEL'
    ]
  },
  {
    id: 'NIER',
    label: 'NIER',
    subtitle: 'YORHA BUNKER',
    accentHex: '#c84b36',
    accentGlow: '#ff7b61',
    secondaryHex: '#4f4a40',
    bounceColor: 0xff7054,
    cycloramaTint: 0xebe6d9,
    audioSrc: './assets/audio/komorebi.mp3',
    palName: 'YORHA 2B',
    cheerWord: 'GLORY!',
    comboWord: 'POD FIRE!',
    missWord: 'ALERT!',
    speedBase: 0.80,
    words: [
      'YORHA',
      'BUNKER',
      'PASCAL',
      'EMIL',
      'POD 042',
      'ANDROID',
      'BLACK BOX',
      'CITY RUINS',
      'COPIED CITY',
      'MACHINE LIFE',
      'AMUSEMENT PARK',
      'VIRTUOUS CONTRACT',
      'GLORY TO MANKIND',
      'WEIGHT OF WORLD',
      'RESISTANCE CAMP',
      'TOWER CORE'
    ]
  },
  {
    id: 'MARIO',
    label: 'MARIO',
    subtitle: 'MUSHROOM KINGDOM',
    accentHex: '#de3b33',
    accentGlow: '#ffcf38',
    secondaryHex: '#2f6fe8',
    bounceColor: 0xff5a45,
    cycloramaTint: 0xf2ece0,
    audioSrc: './assets/audio/whitepine.mp3',
    palName: 'SUPER PLUMBER',
    cheerWord: 'WAHOO!',
    comboWord: '1-UP STAR!',
    missWord: 'MAMA MIA!',
    speedBase: 0.74,
    words: [
      'MARIO',
      'LUIGI',
      'YOSHI',
      'BOWSER',
      'GOOMBA',
      'CAPPY',
      'KOOPA',
      'WARP PIPE',
      'SUPER STAR',
      'BLUE SHELL',
      'FIRE FLOWER',
      'BOB OMB',
      'STAR BIT',
      'RAINBOW ROAD',
      'PEACH CASTLE',
      'MUSHROOM KINGDOM',
      'POWER MOON'
    ]
  },
  {
    id: 'GTA',
    label: 'GTA',
    subtitle: 'VICE CITY LEONIDA',
    accentHex: '#e33b8d',
    accentGlow: '#ff70b8',
    secondaryHex: '#25cfc2',
    bounceColor: 0xff54a8,
    cycloramaTint: 0xefe7ea,
    audioSrc: './assets/audio/redline-underground.mp3',
    palName: 'VICE RUNNER',
    cheerWord: '5 STARS!',
    comboWord: 'PASSED!',
    missWord: 'BUSTED!',
    speedBase: 0.82,
    words: [
      'VICE',
      'LUCIA',
      'JASON',
      'HEIST',
      'LEONIDA',
      'BANSHEE',
      'CHEETAH',
      'BAYSIDE',
      'FIVE STARS',
      'NEON PALMS',
      'OCEAN BEACH',
      'STARFISH ISLAND',
      'MISSION PASSED',
      'VICE BEACH',
      'SUNSET STRIP',
      'GETAWAY CAR'
    ]
  },
  {
    id: 'DESTINY',
    label: 'DESTINY',
    subtitle: 'THE LAST CITY',
    accentHex: '#4f7bff',
    accentGlow: '#6ef2ff',
    secondaryHex: '#f0a63a',
    bounceColor: 0x62d9ff,
    cycloramaTint: 0xe9ecf2,
    audioSrc: './assets/audio/cosmodrome.mp3',
    palName: 'GUARDIAN',
    cheerWord: 'LIGHT!',
    comboWord: 'EXOTIC!',
    missWord: 'DARKNESS!',
    speedBase: 0.84,
    words: [
      'GHOST',
      'ORYX',
      'LIGHT',
      'EXOTIC',
      'TRAVELER',
      'SAVATHUN',
      'RASPUTIN',
      'LAST CITY',
      'IRON BANNER',
      'DREADNAUGHT',
      'SWORD LOGIC',
      'VAULT OF GLASS',
      'BOOKS OF SORROW',
      'GJALLARHORN',
      'EYES UP GUARDIAN',
      'TAKEN KING'
    ]
  }
];

export const REALM_MAP = Object.fromEntries(REALMS.map((r) => [r.id, r]));

export function pickRoundWords(realm, count = 10) {
  // Progressive difficulty: sort by length with mild shuffle within bands
  const pool = [...realm.words];
  const short = pool.filter((w) => w.length <= 6);
  const mid = pool.filter((w) => w.length > 6 && w.length <= 11);
  const long = pool.filter((w) => w.length > 11);
  const shuffle = (arr) => {
    for (let i = arr.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1));
      [arr[i], arr[j]] = [arr[j], arr[i]];
    }
    return arr;
  };
  const ordered = [...shuffle(short), ...shuffle(mid), ...shuffle(long)];
  const out = [];
  while (out.length < count) {
    out.push(ordered[out.length % ordered.length]);
  }
  return out.slice(0, count);
}
