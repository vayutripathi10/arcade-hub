/**
 * Goa Ride — Central Configuration, Goa Tropical/Golden Palette,
 * 4 Playable Characters (Ananya, Maya, Rohan, Kabir),
 * 4 Vehicles (Royal Enfield Classic 350, Midnight 911 GT, Classic Vespa, Beach Jeep),
 * Quality Presets & Safe Storage.
 */

export const STORAGE_KEY = 'goa_ride_state_v1';

export const PALETTE = {
  // Bright Tropical Golden-Hour Goa Sky
  skyZenith: 0x1d78b5,
  skyMid: 0xf08c5c,
  skyHorizon: 0xffd282,
  sunCore: 0xfff8d6,
  sunGlow: 0xffb357,
  fogColor: 0xf7b980,

  // Arabian Sea & Beaches
  oceanShallow: 0x1cb2b5,
  oceanDeep: 0x0e6b82,
  sandWarm: 0xf3d096,
  sandWet: 0xcfa36b,
  laterite: 0x8e4232,
  grassLush: 0x4b8c44,

  // Portuguese-Goan Heritage Architecture
  villaWalls: [
    0xf2c144, // Mustard Yellow
    0xd95d43, // Terracotta Red
    0x2f6cb0, // Cobalt Blue
    0xf8f1e3, // Colonial Whitewash
    0x4bb39a, // Coastal Mint
    0xeb8d4c  // Warm Goan Ochre
  ],
  mangaloreTile: 0xb6452c,
  bougainvillea: [0xe3267a, 0xf54e98, 0xc71a68],
  palmTrunk: 0x7c5338,
  palmLeaf: 0x2f7d3e,
  palmLeafBright: 0x58a64c,
  windowGlow: 0xffe096,

  // AI & Rival Colors
  scooterColors: [0xe85a4f, 0xf4b942, 0x24b8b5, 0x7b68d6, 0x52b788, 0xf28d4b, 0xf5ebd6],
  helmetColors: [0xe63946, 0xffbe0b, 0x00b4d8, 0x8338ec, 0x2ec4b6, 0xff6b35, 0xf72585, 0xfaf3e0],
  skinTones: [0xe0a77c, 0xc98a5b, 0xebba94, 0xb57548, 0xd89b6e],
  rivalColors: [0xff4d6d, 0xffbe0b, 0x3a86ff, 0x8338ec]
};

export const CHARACTER_ROSTER = {
  ananya: {
    id: 'ananya',
    name: 'Ananya',
    role: 'Modern Casual',
    portrait: 'assets/char-ananya.png',
    avatar: 'assets/avatar-ananya.png',
    face: 'assets/face-ananya.png',
    skin: 0xdca785,
    top: 0xd6cab8,       // Beige linen button-up shirt
    inner: 0xd6cab8,
    pants: 0x3b638f,     // Classic blue denim jeans
    shoes: 0xf2f0eb,
    shoeAccent: 0xb68a5c,
    hair: 0x412c20,
    hairStyle: 'bob',
    helmet: 0xf4b942,
    sleeve: 'rolled',
    build: 'slim'
  },
  maya: {
    id: 'maya',
    name: 'Maya',
    role: 'Sporty Athleisure',
    portrait: 'assets/char-maya.png',
    avatar: 'assets/avatar-maya.png',
    face: 'assets/face-maya.png',
    skin: 0xdba988,
    top: 0x354866,       // Heather navy zip-up track jacket
    inner: 0x243148,
    pants: 0x3f434a,     // Charcoal athleisure leggings
    shoes: 0xcbd0d4,
    shoeAccent: 0x2da6a4,
    hair: 0x231a16,
    hairStyle: 'ponytail',
    helmet: 0x24c8c4,
    sleeve: 'long',
    build: 'slim'
  },
  rohan: {
    id: 'rohan',
    name: 'Rohan',
    role: 'Modern Casual',
    portrait: 'assets/char-rohan.png',
    avatar: 'assets/avatar-rohan.png',
    face: 'assets/face-rohan.png',
    skin: 0xdba684,
    top: 0x5c684c,       // Olive heathered t-shirt
    inner: 0x5c684c,
    pants: 0x8f7553,     // Khaki chinos
    shoes: 0xdad4c8,
    shoeAccent: 0x7b583d,
    hair: 0x3a281d,
    hairStyle: 'short',
    helmet: 0x16422c,
    sleeve: 'short',
    build: 'athletic'
  },
  kabir: {
    id: 'kabir',
    name: 'Kabir',
    role: 'Streetwear GT',
    portrait: 'assets/char-kabir.png',
    avatar: 'assets/avatar-kabir.png',
    face: 'assets/face-kabir.png',
    skin: 0xab7858,
    top: 0x202327,       // Matte black bomber jacket
    inner: 0x4b5142,     // Olive hoodie underneath
    pants: 0x3c3e42,     // Charcoal cargo joggers
    shoes: 0xc2c3be,
    shoeAccent: 0x36393d,
    hair: 0x1a1513,
    hairStyle: 'fade',
    helmet: 0x181a20,
    sleeve: 'bomber',
    build: 'athletic'
  }
};

export const CHARACTER_IDS = Object.keys(CHARACTER_ROSTER);

export const VEHICLE_SPECS = {
  enfield: {
    id: 'enfield',
    name: 'Royal Enfield 350',
    icon: '🏍️',
    thumb: 'assets/vehicle-royal-enfield.png',
    glbPath: 'assets/models/royal-enfield.glb',
    targetLength: 2.25,
    maxSpeed: 37,
    nitroBonus: 13,
    maxReverse: 7.5,
    accel: 24,
    brakeDecel: 37,
    coastDrag: 4.8,
    offroadDrag: 10.2,
    steerSpeed: 2.45,
    maxLean: 0.44,
    radius: 1.0,
    isMoto: true,
    bodyColor: 0x113826,
    trimColor: 0xd7b36a
  },
  gt911: {
    id: 'gt911',
    name: 'Midnight 911 GT',
    icon: '🏎️',
    thumb: 'assets/vehicle-midnight-911.png',
    glbPath: 'assets/models/midnight-911.glb',
    targetLength: 4.45,
    maxSpeed: 43,
    nitroBonus: 15,
    maxReverse: 10.5,
    accel: 27,
    brakeDecel: 42,
    coastDrag: 4.4,
    offroadDrag: 11.8,
    steerSpeed: 2.35,
    maxLean: 0.08,
    radius: 1.48,
    isMoto: false,
    bodyColor: 0x0b0d12,
    trimColor: 0xf0c419
  },
  vespa: {
    id: 'vespa',
    name: 'Classic Vespa',
    icon: '🛵',
    thumb: 'assets/vehicle-vespa.png',
    glbPath: 'assets/models/vespa.glb',
    targetLength: 1.9,
    maxSpeed: 31,
    nitroBonus: 11,
    maxReverse: 7.5,
    accel: 21,
    brakeDecel: 34,
    coastDrag: 5.0,
    offroadDrag: 12.5,
    steerSpeed: 2.55,
    maxLean: 0.42,
    radius: 0.95,
    isMoto: true,
    bodyColor: 0x89b9d1,
    trimColor: 0xfaf0dc
  },
  jeep: {
    id: 'jeep',
    name: 'Beach Jeep',
    icon: '🚙',
    thumb: 'assets/vehicle-beach-jeep.png',
    glbPath: 'assets/models/beach-jeep.glb',
    targetLength: 3.5,
    maxSpeed: 33.5,
    nitroBonus: 12.5,
    maxReverse: 9.0,
    accel: 19.5,
    brakeDecel: 36,
    coastDrag: 4.8,
    offroadDrag: 7.4, // Great on Goa beach sand!
    steerSpeed: 2.15,
    maxLean: 0.14,
    radius: 1.45,
    isMoto: false,
    bodyColor: 0xc95742,
    trimColor: 0xb89668
  }
};

export const QUALITY_PRESETS = {
  high: {
    label: 'High',
    maxDpr: 1.75,
    shadows: true,
    shadowMapSize: 1024,
    fogNear: 88,
    fogFar: 380
  },
  low: {
    label: 'Low',
    maxDpr: 1.0,
    shadows: false,
    shadowMapSize: 512,
    fogNear: 68,
    fogFar: 270
  }
};

export const MAP_CONFIGS = {
  coastal: {
    id: 'coastal',
    name: 'Baga Coastal Loop',
    shortName: 'Baga Coast',
    icon: '🏖️',
    desc: 'Classic beach ring & shacks'
  },
  ghats: {
    id: 'ghats',
    name: 'Ghats Hairpin Circuit',
    shortName: 'Ghats S-Circuit',
    icon: '⛰️',
    desc: 'S-bends, hairpins & harbor'
  }
};

export const CAMERA_MODES = {
  chase: { id: 'chase', label: 'Close Zoom', icon: '🎥' },
  hood: { id: 'hood', label: 'Hood Action', icon: '🏎️' },
  wide: { id: 'wide', label: 'Wide View', icon: '🔭' }
};

export const DEFAULT_STATE = {
  quality: 'high',
  vehicle: 'enfield',
  character: 'kabir',
  mode: 'free', // 'free' | 'task' | 'race' | 'accident'
  mapId: 'coastal', // 'coastal' | 'ghats'
  timeOfDay: 'golden', // 'day' | 'golden' | 'night'
  cameraMode: 'chase', // 'chase' | 'hood' | 'wide'
  volume: 0.35,
  muted: false,
  coins: 0,
  tasksCompleted: 0,
  racesWon: 0,
  takedowns: 0,
  viewpointsFound: []
};

export function loadState() {
  const isMobileDefault =
    typeof navigator !== 'undefined' &&
    (/Android|iPhone|iPad|iPod|Mobile/i.test(navigator.userAgent || '') || (navigator.maxTouchPoints || 0) > 1);
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) {
      return {
        ...DEFAULT_STATE,
        quality: isMobileDefault ? 'low' : 'high',
        viewpointsFound: []
      };
    }
    const p = JSON.parse(raw);
    return {
      quality: p.quality === 'low' ? 'low' : 'high',
      vehicle: VEHICLE_SPECS[p.vehicle] ? p.vehicle : 'enfield',
      character: CHARACTER_ROSTER[p.character] ? p.character : 'kabir',
      mode: ['free', 'task', 'race', 'accident'].includes(p.mode) ? p.mode : 'free',
      mapId: MAP_CONFIGS[p.mapId] ? p.mapId : 'coastal',
      timeOfDay: ['day', 'golden', 'night'].includes(p.timeOfDay) ? p.timeOfDay : 'golden',
      cameraMode: CAMERA_MODES[p.cameraMode] ? p.cameraMode : 'chase',
      volume: typeof p.volume === 'number' ? Math.max(0, Math.min(1, p.volume)) : 0.35,
      muted: Boolean(p.muted),
      coins: typeof p.coins === 'number' ? Math.max(0, Math.floor(p.coins)) : 0,
      tasksCompleted: typeof p.tasksCompleted === 'number' ? Math.max(0, Math.floor(p.tasksCompleted)) : 0,
      racesWon: typeof p.racesWon === 'number' ? Math.max(0, Math.floor(p.racesWon)) : 0,
      takedowns: typeof p.takedowns === 'number' ? Math.max(0, Math.floor(p.takedowns)) : 0,
      viewpointsFound: Array.isArray(p.viewpointsFound) ? p.viewpointsFound : []
    };
  } catch {
    return {
      ...DEFAULT_STATE,
      quality: isMobileDefault ? 'low' : 'high',
      viewpointsFound: []
    };
  }
}

export function saveState(state) {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
  } catch {
    // Ignore storage errors in private browsing
  }
}
