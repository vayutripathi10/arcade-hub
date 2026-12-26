/**
 * Goa Ride — Central Configuration, Goa Tropical/Golden Palette,
 * Vehicle Specs (Vespa Scooter & Open-Top Beach Jeep), Quality Presets & Safe Storage.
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

export const VEHICLE_SPECS = {
  vespa: {
    id: 'vespa',
    name: 'Goan Classic Vespa',
    icon: '🛵',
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
    bodyColor: 0x1fb6b8,
    trimColor: 0xfaf0dc
  },
  jeep: {
    id: 'jeep',
    name: 'Open-Top Beach Jeep',
    icon: '🚙',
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
    bodyColor: 0xf05d43,
    trimColor: 0xffd166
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

export const DEFAULT_STATE = {
  quality: 'high',
  vehicle: 'vespa',
  mode: 'free', // 'free' | 'task' | 'race'
  volume: 0.35,
  muted: false,
  coins: 0,
  tasksCompleted: 0,
  racesWon: 0,
  viewpointsFound: []
};

export function loadState() {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return { ...DEFAULT_STATE, viewpointsFound: [] };
    const p = JSON.parse(raw);
    return {
      quality: p.quality === 'low' ? 'low' : 'high',
      vehicle: p.vehicle === 'jeep' ? 'jeep' : 'vespa',
      mode: ['free', 'task', 'race'].includes(p.mode) ? p.mode : 'free',
      volume: typeof p.volume === 'number' ? Math.max(0, Math.min(1, p.volume)) : 0.35,
      muted: Boolean(p.muted),
      coins: typeof p.coins === 'number' ? Math.max(0, Math.floor(p.coins)) : 0,
      tasksCompleted: typeof p.tasksCompleted === 'number' ? Math.max(0, Math.floor(p.tasksCompleted)) : 0,
      racesWon: typeof p.racesWon === 'number' ? Math.max(0, Math.floor(p.racesWon)) : 0,
      viewpointsFound: Array.isArray(p.viewpointsFound) ? p.viewpointsFound : []
    };
  } catch {
    return { ...DEFAULT_STATE, viewpointsFound: [] };
  }
}

export function saveState(state) {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
  } catch {
    // Ignore storage errors in private browsing
  }
}
