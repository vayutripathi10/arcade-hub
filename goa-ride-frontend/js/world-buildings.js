import * as THREE from 'three';
import { PALETTE } from './config.js?v=18';

/**
 * Goa Rides V18 — Complete Stylized-Realistic Coastal Goa 3D Architecture,
 * Tropical Vegetation, Beach Shops, Resorts, Heritage Residences & Street Furniture.
 * Zero external CDN assets; shares cached PBR geometries & materials for 60 FPS!
 */

const _geoCache = new Map();

function cachedGeo(key, factory) {
  if (!_geoCache.has(key)) _geoCache.set(key, factory());
  return _geoCache.get(key);
}

/**
 * Smooth arched multi-segment palm frond BufferGeometry (drooping gracefully from base to tip).
 */
export function getArchedPalmFrondGeometry() {
  return cachedGeo('arched-palm-frond', () => {
    const segs = 6;
    const len = 4.2;
    const halfW = 1.05;
    const pos = [];
    const uvs = [];
    const idx = [];
    for (let i = 0; i <= segs; i++) {
      const t = i / segs;
      const z = t * len;
      // Graceful upward arch then tropical gravity droop at tip
      const y = Math.sin(t * Math.PI * 0.85) * 0.52 - t * t * 1.18;
      const vDrop = 0.08 + t * 0.14; // slight V-fold across leaflet width
      pos.push(-halfW, y - vDrop, z);
      pos.push(0, y, z);
      pos.push(halfW, y - vDrop, z);
      uvs.push(0, t, 0.5, t, 1, t);
      if (i < segs) {
        const b = i * 3;
        idx.push(b, b + 3, b + 1, b + 1, b + 3, b + 4);
        idx.push(b + 1, b + 4, b + 2, b + 2, b + 4, b + 5);
      }
    }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    geo.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
    geo.setIndex(idx);
    geo.computeVertexNormals();
    return geo;
  });
}

/**
 * Stage 2A: Realistic Multi-Tier Coconut Palm Tree
 * - Curved tapered ringed-bark trunk with flared root base
 * - 12–14 arched feathered alpha-cutout palm fronds in varied tropical greens
 * - Hanging green/golden coconut cluster under crown
 */
export function createRealisticCoconutPalm(rng, mats) {
  const root = new THREE.Group();
  const totalH = 7.4 + rng() * 4.8;
  const leanX = (0.9 + rng() * 1.8) * (rng() > 0.5 ? 1 : -1);
  const leanZ = (rng() - 0.5) * 1.4;

  const curve = new THREE.CatmullRomCurve3([
    new THREE.Vector3(0, 0, 0),
    new THREE.Vector3(leanX * 0.22, totalH * 0.34, leanZ * 0.22),
    new THREE.Vector3(leanX * 0.65, totalH * 0.70, leanZ * 0.65),
    new THREE.Vector3(leanX, totalH, leanZ)
  ]);

  const trunkGeo = new THREE.TubeGeometry(curve, 10, 0.21 + rng() * 0.05, 8, false);
  const trunk = new THREE.Mesh(trunkGeo, mats.palmBarkMat);
  trunk.castShadow = true;
  root.add(trunk);

  // Flared root collar grounding the palm cleanly in sand/grass
  const rootBase = new THREE.Mesh(
    cachedGeo('palm-root-base', () => new THREE.CylinderGeometry(0.24, 0.42, 0.85, 8)),
    mats.palmBarkMat
  );
  rootBase.position.y = 0.38;
  root.add(rootBase);

  const crown = new THREE.Group();
  crown.position.set(leanX, totalH, leanZ);

  // Hanging coconut cluster (4-5 coconuts)
  const nutGeo = cachedGeo('coconut-sphere', () => new THREE.SphereGeometry(0.20, 7, 6));
  const nutCount = 4 + Math.floor(rng() * 2);
  for (let c = 0; c < nutCount; c++) {
    const a = (c / nutCount) * Math.PI * 2 + rng() * 0.3;
    const nut = new THREE.Mesh(nutGeo, c % 2 === 0 ? mats.coconutGreenMat : mats.coconutGoldMat);
    nut.position.set(Math.cos(a) * 0.27, -0.26 - (c % 2) * 0.08, Math.sin(a) * 0.27);
    crown.add(nut);
  }

  const frondGeo = getArchedPalmFrondGeometry();
  const scaleBase = 0.82 + rng() * 0.34;
  // Lower drooping lush tier (7 fronds)
  for (let f = 0; f < 7; f++) {
    const fr = new THREE.Mesh(frondGeo, mats.palmFrondRichMat);
    fr.rotation.y = (f / 7) * Math.PI * 2 + rng() * 0.24;
    fr.rotation.x = 0.16 + rng() * 0.14;
    fr.scale.setScalar(scaleBase * (0.94 + rng() * 0.14));
    crown.add(fr);
  }
  // Upper sunlit crown tier (5-6 fronds)
  const topCount = 5 + (rng() > 0.5 ? 1 : 0);
  for (let f = 0; f < topCount; f++) {
    const fr = new THREE.Mesh(frondGeo, mats.palmFrondSunMat);
    fr.rotation.y = (f / topCount) * Math.PI * 2 + 0.38 + rng() * 0.2;
    fr.rotation.x = -0.34 + rng() * 0.16;
    fr.position.y = 0.18;
    fr.scale.setScalar(scaleBase * (0.76 + rng() * 0.14));
    crown.add(fr);
  }

  root.add(crown);
  return { root, crown };
}

/**
 * Stage 2B: Dense Tropical Canopy Tree (Banyan / Coastal Almond / Flowering Gulmohar)
 * - Branching dark-bark trunk with 3–4 spreading boughs and layered multi-tone foliage clouds
 */
export function createTropicalCanopyTree(rng, mats, flowering = false) {
  const g = new THREE.Group();
  const h = 4.2 + rng() * 2.4;
  const trunk = new THREE.Mesh(
    cachedGeo('canopy-trunk', () => new THREE.CylinderGeometry(0.24, 0.42, 3.8, 8)),
    mats.darkWoodMat
  );
  trunk.scale.y = h / 3.8;
  trunk.position.y = h * 0.48;
  trunk.castShadow = true;
  g.add(trunk);

  const puffGeo = cachedGeo('foliage-puff', () => new THREE.DodecahedronGeometry(1.0, 1));
  const mainMat = flowering ? mats.gulmoharMat : (rng() > 0.45 ? mats.canopyLushMat : mats.canopyDeepMat);
  const hiMat = flowering ? mats.bougPinkMat : mats.canopySunMat;

  // 4 spreading boughs + overlapping organic foliage clouds
  for (let i = 0; i < 4; i++) {
    const ang = (i / 4) * Math.PI * 2 + rng() * 0.5;
    const dist = 1.15 + rng() * 0.65;
    const bx = Math.cos(ang) * dist;
    const bz = Math.sin(ang) * dist;
    const by = h * 0.85 + rng() * 0.7;

    const branch = new THREE.Mesh(
      cachedGeo('canopy-branch', () => new THREE.CylinderGeometry(0.10, 0.17, 1.8, 6)),
      mats.darkWoodMat
    );
    branch.position.set(bx * 0.5, h * 0.68, bz * 0.5);
    branch.rotation.z = -Math.cos(ang) * 0.62;
    branch.rotation.x = Math.sin(ang) * 0.62;
    g.add(branch);

    const cloud = new THREE.Mesh(puffGeo, i % 2 === 0 ? mainMat : hiMat);
    cloud.position.set(bx, by, bz);
    cloud.scale.set(1.45 + rng() * 0.5, 1.05 + rng() * 0.35, 1.45 + rng() * 0.5);
    cloud.castShadow = true;
    g.add(cloud);
  }
  const topCrown = new THREE.Mesh(puffGeo, hiMat);
  topCrown.position.set(0, h + 0.55, 0);
  topCrown.scale.set(1.85 + rng() * 0.4, 1.25 + rng() * 0.3, 1.85 + rng() * 0.4);
  topCrown.castShadow = true;
  g.add(topCrown);

  return g;
}

/**
 * Stage 2C: Beach Umbrella + Twin Sun Loungers + Side Table Cluster
 */
export function createBeachUmbrellaSet(accentHex, mats) {
  const g = new THREE.Group();
  const fabricMat = new THREE.MeshStandardMaterial({ color: accentHex, roughness: 0.75 });
  const cushionMat = new THREE.MeshStandardMaterial({ color: 0xfaf3e3, roughness: 0.82 });

  const pole = new THREE.Mesh(
    cachedGeo('umb-pole', () => new THREE.CylinderGeometry(0.045, 0.055, 2.55, 8)),
    mats.woodMat
  );
  pole.position.y = 1.27;
  const canopy = new THREE.Mesh(
    cachedGeo('umb-canopy', () => new THREE.ConeGeometry(1.75, 0.62, 10)),
    fabricMat
  );
  canopy.position.y = 2.48;
  canopy.castShadow = true;
  const trimRing = new THREE.Mesh(
    cachedGeo('umb-trim', () => new THREE.CylinderGeometry(1.76, 1.78, 0.12, 10, 1, true)),
    mats.whiteTrimMat
  );
  trimRing.position.y = 2.15;
  g.add(pole, canopy, trimRing);

  // Two angled wooden beach sun loungers with white cushions
  for (const sx of [-1.12, 1.12]) {
    const bed = new THREE.Group();
    bed.position.set(sx, 0, 0.25);
    const frame = new THREE.Mesh(new THREE.BoxGeometry(0.76, 0.12, 1.92), mats.woodMat);
    frame.position.y = 0.28;
    const pad = new THREE.Mesh(new THREE.BoxGeometry(0.68, 0.08, 1.32), cushionMat);
    pad.position.set(0, 0.36, 0.24);
    const backrest = new THREE.Mesh(new THREE.BoxGeometry(0.68, 0.08, 0.66), cushionMat);
    backrest.position.set(0, 0.56, -0.62);
    backrest.rotation.x = 0.58;
    bed.add(frame, pad, backrest);
    g.add(bed);
  }
  const sideTbl = new THREE.Mesh(new THREE.CylinderGeometry(0.28, 0.24, 0.44, 10), mats.woodMat);
  sideTbl.position.set(0, 0.22, 0.45);
  g.add(sideTbl);

  return g;
}

/**
 * Stage 3A: Beach Shack Restaurant (Matching Reference 1 "Beach restaurants")
 * - Raised stilt timber deck + wooden steps + pastel bamboo picket railings
 * - Overhanging shaggy palm-thatch pitched roof + exposed rafters
 * - Bar counter, warm hanging string bulbs, outdoor dining tables/chairs & surfboards!
 */
export function createBeachShackRestaurant(textures, mats, signIdx, accentHex) {
  const g = new THREE.Group();
  const bambooMat = new THREE.MeshStandardMaterial({ color: 0xd8be82, roughness: 0.82 });
  const pastelRailMat = new THREE.MeshStandardMaterial({ color: 0xf4ecd6, roughness: 0.78 });
  const accentMat = new THREE.MeshStandardMaterial({ color: accentHex, roughness: 0.65 });

  // Raised timber stilt deck + front entry steps
  const deck = new THREE.Mesh(new THREE.BoxGeometry(9.6, 0.34, 6.8), mats.woodMat);
  deck.position.y = 0.52;
  deck.receiveShadow = true;
  deck.castShadow = true;
  g.add(deck);
  for (let i = 0; i < 3; i++) {
    const step = new THREE.Mesh(new THREE.BoxGeometry(2.1, 0.14, 0.42), mats.woodMat);
    step.position.set(0, 0.12 + i * 0.16, 3.65 - i * 0.34);
    g.add(step);
  }
  // Support stilts & corner bamboo posts
  for (const px of [-4.4, -1.6, 1.6, 4.4]) {
    for (const pz of [-3.0, 3.0]) {
      const post = new THREE.Mesh(new THREE.CylinderGeometry(0.10, 0.12, 3.8, 7), mats.darkWoodMat);
      post.position.set(px, 1.9, pz);
      post.castShadow = true;
      g.add(post);
    }
  }
  // Iconic pastel vertical wooden picket railing along front & sides (leaving center stairs open!)
  for (const sideX of [-3.0, 3.0]) {
    const railTop = new THREE.Mesh(new THREE.BoxGeometry(3.2, 0.08, 0.08), bambooMat);
    railTop.position.set(sideX, 1.48, 3.25);
    g.add(railTop);
    for (let k = -1.4; k <= 1.4; k += 0.35) {
      const picket = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.85, 0.04), k % 0.7 === 0 ? pastelRailMat : accentMat);
      picket.position.set(sideX + k, 1.08, 3.25);
      g.add(picket);
    }
  }

  // Shaggy overhanging pitched palm-thatch roof (two sloped planes + gable ends!)
  const roofL = new THREE.Mesh(new THREE.BoxGeometry(10.8, 0.24, 4.6), mats.thatchMat);
  roofL.position.set(0, 4.18, -1.85);
  roofL.rotation.x = -0.34;
  roofL.castShadow = true;
  const roofR = new THREE.Mesh(new THREE.BoxGeometry(10.8, 0.24, 4.6), mats.thatchMat);
  roofR.position.set(0, 4.18, 1.85);
  roofR.rotation.x = 0.34;
  roofR.castShadow = true;
  const ridgeBeam = new THREE.Mesh(new THREE.CylinderGeometry(0.14, 0.14, 11.0, 8), mats.darkWoodMat);
  ridgeBeam.rotation.z = Math.PI / 2;
  ridgeBeam.position.set(0, 4.92, 0);
  g.add(roofL, roofR, ridgeBeam);

  // Back serving bar & kitchen wall with warm glowing interior counter
  const barWall = new THREE.Mesh(new THREE.BoxGeometry(7.2, 2.8, 0.22), mats.woodMat);
  barWall.position.set(0, 2.05, -2.85);
  const barCounter = new THREE.Mesh(new THREE.BoxGeometry(6.2, 1.05, 0.95), bambooMat);
  barCounter.position.set(0, 1.22, -1.75);
  const barTop = new THREE.Mesh(new THREE.BoxGeometry(6.4, 0.09, 1.12), mats.darkWoodMat);
  barTop.position.set(0, 1.78, -1.75);
  g.add(barWall, barCounter, barTop);

  // Outdoor dining tables & yellow/white beach chairs on the deck!
  const chairMat = new THREE.MeshStandardMaterial({ color: 0xf4c842, roughness: 0.65 });
  for (const tx of [-2.8, 2.8]) {
    const tbl = new THREE.Mesh(new THREE.BoxGeometry(1.5, 0.08, 1.05), pastelRailMat);
    tbl.position.set(tx, 1.42, 1.25);
    const leg = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.10, 0.72, 6), mats.darkWoodMat);
    leg.position.set(tx, 1.04, 1.25);
    g.add(tbl, leg);
    for (const cz of [0.45, 2.05]) {
      const seat = new THREE.Mesh(new THREE.BoxGeometry(0.48, 0.46, 0.46), chairMat);
      seat.position.set(tx, 0.92, cz);
      g.add(seat);
    }
  }

  // Colorful surfboards leaning proudly out front (matching Reference 1!)
  const boardColors = [0xe83b8a, 0x26b5c4, 0xf7b733, 0x3b82f6];
  boardColors.forEach((col, i) => {
    const sb = new THREE.Mesh(
      new THREE.CapsuleGeometry(0.24, 1.45, 5, 10),
      new THREE.MeshPhysicalMaterial({ color: col, roughness: 0.2, clearcoat: 1.0 })
    );
    sb.scale.set(1.0, 1.0, 0.24);
    sb.position.set(2.2 + i * 0.62, 1.02, 3.45);
    sb.rotation.x = -0.18;
    g.add(sb);
  });

  // Colorful beach shack signboard + warm festoon string bulbs
  const boardTex = textures.getSignTexture(
    signIdx % 2 === 0 ? 'BAGA SUNSET SHACK' : 'FENI & SEAFOOD GRILL',
    'FRESH CATCH · COLD DRINKS · LIVE MUSIC',
    signIdx % 2 === 0 ? '#116979' : '#9c2d22',
    '#ffe082',
    'BEACHFRONT RESTAURANT'
  );
  const signBoard = new THREE.Mesh(new THREE.BoxGeometry(4.4, 1.15, 0.14), new THREE.MeshBasicMaterial({ map: boardTex }));
  signBoard.position.set(0, 3.62, 3.85);
  g.add(signBoard);

  for (let bx = -4.2; bx <= 4.2; bx += 1.05) {
    const bulb = new THREE.Mesh(cachedGeo('string-bulb', () => new THREE.SphereGeometry(0.11, 6, 6)), mats.lampMat);
    bulb.position.set(bx, 3.38 - Math.abs(Math.sin(bx * 0.7)) * 0.14, 3.55);
    g.add(bulb);
  }

  return g;
}

/**
 * Stage 3B: Tropical Juice & Shake Shop (Matching Reference 2 "Mai Loo Natural Juices")
 * - Open-air timber pavilion with green posts & shaggy hipped palm-thatch roof
 * - Iconic green-and-white striped serving bar counter, fruit baskets, counter blenders,
 *   bar stools & freestanding tropical signboard!
 */
export function createJuiceAndShakeShop(textures, mats, variantIdx = 0) {
  const g = new THREE.Group();
  const greenPostMat = new THREE.MeshStandardMaterial({ color: variantIdx % 2 === 0 ? 0x1e6b3a : 0x1a7478, roughness: 0.74 });
  const limeStripeMat = new THREE.MeshStandardMaterial({ color: 0x62a832, roughness: 0.68 });
  const creamMat = new THREE.MeshStandardMaterial({ color: 0xf7f2e4, roughness: 0.72 });

  // Warm wooden floor deck + 4 corner green timber posts
  const deck = new THREE.Mesh(new THREE.BoxGeometry(6.8, 0.24, 5.4), mats.woodMat);
  deck.position.y = 0.12;
  deck.receiveShadow = true;
  g.add(deck);
  for (const px of [-2.9, 2.9]) {
    for (const pz of [-2.2, 2.2]) {
      const post = new THREE.Mesh(new THREE.BoxGeometry(0.22, 2.95, 0.22), greenPostMat);
      post.position.set(px, 1.62, pz);
      post.castShadow = true;
      g.add(post);
    }
  }
  // Upper fascia beams
  const beamF = new THREE.Mesh(new THREE.BoxGeometry(6.1, 0.24, 0.22), greenPostMat);
  beamF.position.set(0, 3.04, 2.2);
  const beamB = new THREE.Mesh(new THREE.BoxGeometry(6.1, 0.24, 0.22), greenPostMat);
  beamB.position.set(0, 3.04, -2.2);
  g.add(beamF, beamB);

  // Overhanging shaggy hipped palm-thatch roof
  const thatchRoof = new THREE.Mesh(new THREE.ConeGeometry(5.3, 2.15, 4), mats.thatchMat);
  thatchRoof.position.set(0, 4.02, 0);
  thatchRoof.rotation.y = Math.PI * 0.25;
  thatchRoof.scale.set(1.14, 1.0, 0.94);
  thatchRoof.castShadow = true;
  g.add(thatchRoof);

  // Green-and-white horizontally striped serving bar counter!
  const counterBase = new THREE.Mesh(new THREE.BoxGeometry(3.8, 1.02, 1.15), creamMat);
  counterBase.position.set(0, 0.74, 0.45);
  g.add(counterBase);
  for (let sy = 0; sy < 4; sy++) {
    const stripe = new THREE.Mesh(new THREE.BoxGeometry(3.84, 0.13, 1.18), sy % 2 === 0 ? limeStripeMat : creamMat);
    stripe.position.set(0, 0.42 + sy * 0.24, 0.45);
    g.add(stripe);
  }
  const counterTop = new THREE.Mesh(new THREE.BoxGeometry(4.05, 0.09, 1.36), limeStripeMat);
  counterTop.position.set(0, 1.29, 0.45);
  g.add(counterTop);

  // Colorful 3D tropical fruit display baskets (mangoes, pineapples, oranges, watermelon) + blenders!
  const fruitColors = [0xffb703, 0xfb8500, 0xe63946, 0x52b788];
  for (let b = 0; b < 4; b++) {
    const bx = -1.35 + b * 0.65;
    const basket = new THREE.Mesh(new THREE.CylinderGeometry(0.24, 0.18, 0.16, 8), mats.woodMat);
    basket.position.set(bx, 1.42, 0.52);
    g.add(basket);
    const fMat = new THREE.MeshStandardMaterial({ color: fruitColors[b], roughness: 0.48 });
    for (let f = 0; f < 3; f++) {
      const fruit = new THREE.Mesh(new THREE.SphereGeometry(0.095, 7, 6), fMat);
      fruit.position.set(bx + (f - 1) * 0.08, 1.54, 0.50 + (f % 2) * 0.06);
      g.add(fruit);
    }
  }
  // 2 glass-jar smoothie blenders on counter
  for (const bx of [1.15, 1.55]) {
    const bBase = new THREE.Mesh(new THREE.CylinderGeometry(0.09, 0.11, 0.16, 8), mats.ironMat);
    bBase.position.set(bx, 1.42, 0.32);
    const bJar = new THREE.Mesh(
      new THREE.CylinderGeometry(0.095, 0.075, 0.26, 8),
      new THREE.MeshPhysicalMaterial({ color: 0xffc34d, transparent: true, opacity: 0.78, roughness: 0.1 })
    );
    bJar.position.set(bx, 1.62, 0.32);
    g.add(bBase, bJar);
  }

  // 3 Wooden bar stools in front of counter
  for (const sx of [-1.15, 0, 1.15]) {
    const stoolTop = new THREE.Mesh(new THREE.CylinderGeometry(0.22, 0.22, 0.07, 10), mats.woodMat);
    stoolTop.position.set(sx, 0.82, 1.58);
    const stoolLeg = new THREE.Mesh(new THREE.CylinderGeometry(0.045, 0.06, 0.72, 6), greenPostMat);
    stoolLeg.position.set(sx, 0.46, 1.58);
    g.add(stoolTop, stoolLeg);
  }

  // Freestanding tropical Juice signboard out front (matching "Mai Loo Natural Juices"!)
  const signTex = textures.getSignTexture(
    variantIdx % 2 === 0 ? 'GOA FRESH JUICES' : 'TROPICAL SHAKES',
    'MANGO · PINEAPPLE · KOKUM · SMOOTHIES',
    '#156638',
    '#ffe169',
    '100% NATURAL'
  );
  const stand = new THREE.Group();
  stand.position.set(2.55, 0, 2.95);
  stand.rotation.y = -0.22;
  for (const px of [-0.85, 0.85]) {
    const p = new THREE.Mesh(new THREE.BoxGeometry(0.10, 1.65, 0.10), greenPostMat);
    p.position.set(px, 0.82, 0);
    stand.add(p);
  }
  const sBoard = new THREE.Mesh(new THREE.BoxGeometry(2.2, 0.95, 0.10), new THREE.MeshBasicMaterial({ map: signTex }));
  sBoard.position.set(0, 1.25, 0);
  stand.add(sBoard);
  g.add(stand);

  // Warm hanging counter pendant bulbs
  for (const lx of [-1.2, 0, 1.2]) {
    const bulb = new THREE.Mesh(cachedGeo('string-bulb', () => new THREE.SphereGeometry(0.11, 6, 6)), mats.lampMat);
    bulb.position.set(lx, 2.75, 0.55);
    g.add(bulb);
  }

  return g;
}

/**
 * Stage 3C: Rustic Coconut Water Roadside Stall
 * - Bamboo frame, sloped palm canopy, stacked green coconut pyramid, stools & signboard
 */
export function createCoconutWaterStall(textures, mats) {
  const g = new THREE.Group();
  const bambooMat = new THREE.MeshStandardMaterial({ color: 0xc9a86a, roughness: 0.84 });

  const base = new THREE.Mesh(new THREE.BoxGeometry(4.2, 0.18, 3.0), mats.woodMat);
  base.position.y = 0.09;
  g.add(base);
  for (const px of [-1.85, 1.85]) {
    for (const pz of [-1.2, 1.2]) {
      const h = pz > 0 ? 2.75 : 2.25;
      const post = new THREE.Mesh(new THREE.CylinderGeometry(0.07, 0.08, h, 7), bambooMat);
      post.position.set(px, h * 0.5, pz);
      post.castShadow = true;
      g.add(post);
    }
  }
  const canopy = new THREE.Mesh(new THREE.BoxGeometry(4.6, 0.18, 3.3), mats.thatchMat);
  canopy.position.set(0, 2.55, 0);
  canopy.rotation.x = -0.18;
  canopy.castShadow = true;
  g.add(canopy);

  // Rustic serving counter + chopping block
  const counter = new THREE.Mesh(new THREE.BoxGeometry(3.4, 0.92, 0.85), mats.woodMat);
  counter.position.set(0, 0.62, 0.55);
  const chopBlock = new THREE.Mesh(new THREE.CylinderGeometry(0.24, 0.26, 0.22, 10), bambooMat);
  chopBlock.position.set(0.95, 1.18, 0.55);
  g.add(counter, chopBlock);

  // Stacked 3D pyramid of green tender coconuts!
  const nutGeo = cachedGeo('coconut-sphere', () => new THREE.SphereGeometry(0.20, 7, 6));
  for (let row = 0; row < 3; row++) {
    const count = 4 - row;
    for (let c = 0; c < count; c++) {
      const nut = new THREE.Mesh(nutGeo, (row + c) % 2 === 0 ? mats.coconutGreenMat : mats.coconutGoldMat);
      nut.position.set(-0.95 + (c - (count - 1) * 0.5) * 0.34, 1.22 + row * 0.26, 0.52);
      g.add(nut);
    }
  }

  // 2 Bamboo stools
  for (const sx of [-0.75, 0.75]) {
    const st = new THREE.Mesh(new THREE.CylinderGeometry(0.22, 0.20, 0.52, 8), bambooMat);
    st.position.set(sx, 0.28, 1.55);
    g.add(st);
  }

  const signTex = textures.getSignTexture('TENDER COCONUT', 'CHILLED NARIYAL PANI · ₹50', '#1d6b44', '#e9ff70', 'FRESH CUT');
  const sign = new THREE.Mesh(new THREE.BoxGeometry(3.2, 0.78, 0.10), new THREE.MeshBasicMaterial({ map: signTex }));
  sign.position.set(0, 2.86, 1.48);
  const bulb = new THREE.Mesh(cachedGeo('string-bulb', () => new THREE.SphereGeometry(0.11, 6, 6)), mats.lampMat);
  bulb.position.set(0, 2.38, 0.85);
  g.add(sign, bulb);

  return g;
}

/**
 * Stage 3D: Coastal Ice Cream & Gelato Shop
 * - Vibrant pastel storefront, scalloped striped fabric awning, glass gelato display cabinet,
 *   3D giant ice cream cone prop & outdoor café umbrella table!
 */
export function createIceCreamShop(textures, mats) {
  const g = new THREE.Group();
  const mintWall = new THREE.MeshStandardMaterial({ color: 0x7fd8c8, roughness: 0.72 });
  const berryPink = new THREE.MeshStandardMaterial({ color: 0xf06595, roughness: 0.55 });
  const creamMat = new THREE.MeshStandardMaterial({ color: 0xfff8eb, roughness: 0.65 });
  const waffleMat = new THREE.MeshStandardMaterial({ color: 0xd4964c, roughness: 0.78 });

  const body = new THREE.Mesh(new THREE.BoxGeometry(6.2, 3.8, 4.6), mintWall);
  body.position.y = 1.9;
  body.castShadow = true;
  body.receiveShadow = true;
  const cornice = new THREE.Mesh(new THREE.BoxGeometry(6.5, 0.26, 4.9), creamMat);
  cornice.position.y = 3.86;
  const roof = new THREE.Mesh(new THREE.BoxGeometry(6.4, 0.24, 4.8), berryPink);
  roof.position.y = 4.08;
  g.add(body, cornice, roof);

  // Scalloped pink-and-white striped storefront awning!
  for (let i = 0; i < 8; i++) {
    const seg = new THREE.Mesh(new THREE.BoxGeometry(0.76, 0.14, 1.85), i % 2 === 0 ? berryPink : creamMat);
    seg.position.set(-2.66 + i * 0.76, 2.72, 3.05);
    seg.rotation.x = 0.28;
    seg.castShadow = true;
    g.add(seg);
  }

  // Recessed glass gelato display cabinet with 6 colorful ice-cream tubs!
  const caseFrame = new THREE.Mesh(new THREE.BoxGeometry(2.8, 1.15, 0.72), creamMat);
  caseFrame.position.set(-0.85, 0.62, 2.48);
  const caseGlass = new THREE.Mesh(
    new THREE.BoxGeometry(2.65, 0.62, 0.64),
    new THREE.MeshPhysicalMaterial({ color: 0xdff6ff, transparent: true, opacity: 0.42, roughness: 0.08, clearcoat: 1.0 })
  );
  caseGlass.position.set(-0.85, 1.48, 2.48);
  g.add(caseFrame, caseGlass);

  const tubCols = [0xff6b9d, 0xffe066, 0x74c69d, 0x9c6644, 0xa8dadc, 0xff9f1c];
  for (let t = 0; t < 6; t++) {
    const tub = new THREE.Mesh(
      new THREE.BoxGeometry(0.36, 0.22, 0.38),
      new THREE.MeshStandardMaterial({ color: tubCols[t], roughness: 0.42 })
    );
    tub.position.set(-1.88 + t * 0.41, 1.30, 2.48);
    g.add(tub);
  }

  // Warm illuminated doorway + giant decorative 3D ice-cream cone stand!
  const door = new THREE.Mesh(new THREE.BoxGeometry(1.25, 2.3, 0.14), mats.windowMat);
  door.position.set(1.75, 1.15, 2.32);
  const coneStand = new THREE.Group();
  coneStand.position.set(2.85, 0, 3.05);
  const cone = new THREE.Mesh(new THREE.ConeGeometry(0.28, 0.85, 12), waffleMat);
  cone.rotation.x = Math.PI;
  cone.position.y = 0.62;
  const scoop1 = new THREE.Mesh(new THREE.SphereGeometry(0.27, 12, 10), berryPink);
  scoop1.position.y = 1.12;
  const scoop2 = new THREE.Mesh(new THREE.SphereGeometry(0.22, 12, 10), creamMat);
  scoop2.position.y = 1.42;
  coneStand.add(cone, scoop1, scoop2);
  g.add(door, coneStand);

  const signTex = textures.getSignTexture('GOA GELATO BAR', 'ARTISAN ICE CREAM · WAFFLES · SUNDAES', '#c92a6d', '#fff3bf', 'CHILLED TREATS');
  const sign = new THREE.Mesh(new THREE.BoxGeometry(4.4, 1.0, 0.14), new THREE.MeshBasicMaterial({ map: signTex }));
  sign.position.set(0, 3.45, 2.45);
  g.add(sign);

  return g;
}

/**
 * Stage 4: Portuguese-Goan Boutique Beach Hotels & Resorts (Matching Reference 2 "Beach hotels")
 * - 2-to-3 storey multi-wing stepped architecture with pitched Mangalore roofs,
 *   projecting balconies, grand arched reception portico, sparkling turquoise swimming pool,
 *   poolside loungers, tropical garden planters & illuminated evening facade!
 */
export function createGoaBeachResort(textures, mats, styleIdx = 0) {
  const g = new THREE.Group();
  const wallMat = styleIdx === 0 ? mats.lateriteMat : mats.plasterMats[(styleIdx * 2) % mats.plasterMats.length];
  const accentWall = styleIdx === 0 ? mats.plasterMats[3] : mats.whiteTrimMat;
  const poolWaterMat = new THREE.MeshPhysicalMaterial({
    color: 0x1ac7d4,
    roughness: 0.08,
    metalness: 0.1,
    clearcoat: 1.0,
    envMapIntensity: 1.5
  });

  const floors = styleIdx === 1 ? 3 : 2;
  const mainH = floors * 3.2;

  // Main multi-storey resort wing
  const mainWing = new THREE.Mesh(new THREE.BoxGeometry(13.5, mainH, 7.2), wallMat);
  mainWing.position.set(0, mainH * 0.5, -2.6);
  mainWing.castShadow = true;
  mainWing.receiveShadow = true;
  g.add(mainWing);

  // Side projecting L-wing for authentic 3D architectural depth (no single box!)
  const sideWing = new THREE.Mesh(new THREE.BoxGeometry(5.6, mainH * 0.78, 6.4), accentWall);
  sideWing.position.set(-4.8, mainH * 0.39, 3.2);
  sideWing.castShadow = true;
  sideWing.receiveShadow = true;
  g.add(sideWing);

  // Pitched Mangalore-tiled roofs with overhanging eaves
  const mainRoof = new THREE.Mesh(new THREE.ConeGeometry(10.8, 3.0, 4), mats.tileRoofMat);
  mainRoof.position.set(0, mainH + 1.45, -2.6);
  mainRoof.rotation.y = Math.PI * 0.25;
  mainRoof.scale.set(1.18, 1.0, 0.72);
  mainRoof.castShadow = true;

  const sideRoof = new THREE.Mesh(new THREE.ConeGeometry(5.0, 2.2, 4), mats.tileRoofMat);
  sideRoof.position.set(-4.8, mainH * 0.78 + 1.05, 3.2);
  sideRoof.rotation.y = Math.PI * 0.25;
  sideRoof.castShadow = true;
  g.add(mainRoof, sideRoof);

  // Grand arched ground-floor reception portico & colonnade verandah
  const porchFloor = new THREE.Mesh(new THREE.BoxGeometry(13.8, 0.38, 2.6), mats.whiteTrimMat);
  porchFloor.position.set(0, 0.19, 2.1);
  const porchRoof = new THREE.Mesh(new THREE.BoxGeometry(14.0, 0.24, 2.8), mats.tileRoofMat);
  porchRoof.position.set(0, 3.25, 2.1);
  porchRoof.rotation.x = 0.16;
  g.add(porchFloor, porchRoof);

  for (let cx = -5.6; cx <= 5.6; cx += 2.8) {
    const col = new THREE.Mesh(new THREE.CylinderGeometry(0.18, 0.22, 3.0, 10), mats.whiteTrimMat);
    col.position.set(cx, 1.72, 3.15);
    g.add(col);
  }

  // Upper floor recessed glowing windows + projecting balconies with balusters
  for (let f = 1; f < floors; f++) {
    const fy = f * 3.2;
    const balcDeck = new THREE.Mesh(new THREE.BoxGeometry(12.2, 0.18, 1.45), mats.whiteTrimMat);
    balcDeck.position.set(0.5, fy + 0.08, 1.55);
    const balcRail = new THREE.Mesh(new THREE.BoxGeometry(12.2, 0.08, 0.08), mats.ironMat);
    balcRail.position.set(0.5, fy + 1.02, 2.22);
    g.add(balcDeck, balcRail);
    for (let bx = -5.2; bx <= 6.2; bx += 0.95) {
      const post = new THREE.Mesh(new THREE.BoxGeometry(0.05, 0.90, 0.05), mats.ironMat);
      post.position.set(bx, fy + 0.56, 2.22);
      g.add(post);
    }
    for (let wx = -4.2; wx <= 4.8; wx += 3.0) {
      const fr = new THREE.Mesh(new THREE.BoxGeometry(1.75, 2.1, 0.16), mats.whiteTrimMat);
      fr.position.set(wx, fy + 1.45, 1.02);
      const wn = new THREE.Mesh(new THREE.PlaneGeometry(1.45, 1.85), mats.windowMat);
      wn.position.set(wx, fy + 1.45, 1.12);
      g.add(fr, wn);
    }
  }

  // Sparkling Turquoise Resort Swimming Pool + Tiled Deck + Poolside Sun Loungers!
  const poolDeck = new THREE.Mesh(new THREE.BoxGeometry(8.2, 0.22, 6.2), mats.whiteTrimMat);
  poolDeck.position.set(2.8, 0.11, 6.2);
  poolDeck.receiveShadow = true;
  const poolWater = new THREE.Mesh(new THREE.BoxGeometry(6.8, 0.18, 4.6), poolWaterMat);
  poolWater.position.set(2.8, 0.18, 6.2);
  g.add(poolDeck, poolWater);

  const umbSet = createBeachUmbrellaSet(styleIdx === 0 ? 0xf59e0b : 0x0ea5e9, mats);
  umbSet.position.set(3.2, 0.22, 9.6);
  umbSet.scale.setScalar(0.85);
  g.add(umbSet);

  // Illuminated Hotel Signboard + warm entrance lanterns
  const names = [
    ['CASA AGUADA RESORT', 'BEACHFRONT VILLAS · INFINITY POOL'],
    ['BAGA PALMS HOTEL', 'BOUTIQUE SUITES · SEA VIEW TERRACE'],
    ['SUNSET COVE RESORT', 'TROPICAL SPA · POOLSIDE DINING']
  ];
  const [title, sub] = names[styleIdx % names.length];
  const signTex = textures.getSignTexture(title, sub, '#1b3a57', '#ffd166', '★★★★★ GOA');
  const sign = new THREE.Mesh(new THREE.BoxGeometry(5.6, 1.25, 0.16), new THREE.MeshBasicMaterial({ map: signTex }));
  sign.position.set(1.2, 3.85, 3.45);
  g.add(sign);

  for (const lx of [-2.4, 2.4, 5.4]) {
    const lantern = new THREE.Mesh(cachedGeo('string-bulb', () => new THREE.SphereGeometry(0.16, 8, 6)), mats.lampMat);
    lantern.position.set(lx, 2.85, 3.25);
    g.add(lantern);
  }

  return g;
}

/**
 * Stage 5: Upgraded Portuguese-Goan Heritage Residence (Matching Reference 3 "Goa houses & shops")
 * - Multi-volume 1- and 2-storey Fontainhas houses (cobalt blue, terracotta, ochre, mint, cream)
 * - Sculpted 3D projecting red/white balconies with balusters, striped awnings, recessed shuttered
 *   windows, paneled wooden doors, laterite compound wall with gate pillars & potted plants!
 */
export function createFontainhasResidence(rng, mats, tall = false) {
  const g = new THREE.Group();
  const w = 6.8 + rng() * 2.2;
  const d = 5.4 + rng() * 1.8;
  const h = (tall ? 6.6 : 4.8) + rng() * 1.4;

  const wallIdx = Math.floor(rng() * mats.plasterMats.length);
  const wallMat = mats.plasterMats[wallIdx];
  const balcAccentMat = new THREE.MeshStandardMaterial({
    color: wallIdx === 2 ? 0xc83e2b : 0xf8f1e3, // Classic red projecting balconies on cobalt blue houses!
    roughness: 0.72
  });

  // Main house volume + stepped side annex (multi-volume silhouette!)
  const body = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), wallMat);
  body.position.y = h * 0.5;
  body.castShadow = true;
  body.receiveShadow = true;
  g.add(body);

  const annexW = w * 0.42;
  const annexH = h * 0.68;
  const annex = new THREE.Mesh(new THREE.BoxGeometry(annexW, annexH, d * 0.76), wallMat);
  annex.position.set(w * 0.5 + annexW * 0.42, annexH * 0.5, -d * 0.08);
  annex.castShadow = true;
  g.add(annex);

  // Decorative white stucco cornice & corner pilasters
  const cornice = new THREE.Mesh(new THREE.BoxGeometry(w + 0.36, 0.28, d + 0.36), mats.whiteTrimMat);
  cornice.position.y = h - 0.12;
  g.add(cornice);
  for (const sx of [-1, 1]) {
    const pil = new THREE.Mesh(new THREE.BoxGeometry(0.32, h, 0.16), mats.whiteTrimMat);
    pil.position.set(sx * (w * 0.5 - 0.12), h * 0.5, d * 0.5 + 0.04);
    g.add(pil);
  }

  // Overhanging Mangalore clay-tile hipped roofs
  const roof = new THREE.Mesh(new THREE.ConeGeometry(Math.max(w, d) * 0.84, 2.5, 4), mats.tileRoofMat);
  roof.position.y = h + 1.22;
  roof.rotation.y = Math.PI * 0.25;
  roof.castShadow = true;
  const annexRoof = new THREE.Mesh(new THREE.ConeGeometry(Math.max(annexW, d * 0.76) * 0.85, 1.7, 4), mats.tileRoofMat);
  annexRoof.position.set(w * 0.5 + annexW * 0.42, annexH + 0.82, -d * 0.08);
  annexRoof.rotation.y = Math.PI * 0.25;
  g.add(roof, annexRoof);

  // Goan Balcão front porch + striped fabric awning + paneled wooden double door
  const pD = 1.75;
  const plinth = new THREE.Mesh(new THREE.BoxGeometry(w * 0.92, 0.44, pD), mats.whiteTrimMat);
  plinth.position.set(0, 0.22, d * 0.5 + pD * 0.5);
  const doorFrame = new THREE.Mesh(new THREE.BoxGeometry(1.72, 2.55, 0.18), mats.whiteTrimMat);
  doorFrame.position.set(0, 1.62, d * 0.5 + 0.06);
  const doorWood = new THREE.Mesh(new THREE.BoxGeometry(1.36, 2.32, 0.22), mats.darkWoodMat);
  doorWood.position.set(0, 1.52, d * 0.5 + 0.08);
  g.add(plinth, doorFrame, doorWood);

  // Striped Portuguese street awning over porch!
  const awningCol = [0xe64a45, 0x1e8fa3, 0xe85d88, 0xf2a922][wallIdx % 4];
  const awMat = new THREE.MeshStandardMaterial({ color: awningCol, roughness: 0.75 });
  for (let a = 0; a < 6; a++) {
    const seg = new THREE.Mesh(new THREE.BoxGeometry((w * 0.88) / 6, 0.10, pD + 0.35), a % 2 === 0 ? awMat : mats.whiteTrimMat);
    seg.position.set(-w * 0.44 + (a + 0.5) * ((w * 0.88) / 6), 3.12, d * 0.5 + pD * 0.52);
    seg.rotation.x = 0.24;
    g.add(seg);
  }

  // Sculpted 3D Projecting Upper Balconies with Baluster Railings (Reference 3 signature!)
  if (h > 5.4) {
    for (const bx of [-w * 0.25, w * 0.25]) {
      const bCorbel = new THREE.Mesh(new THREE.BoxGeometry(1.95, 0.26, 0.95), balcAccentMat);
      bCorbel.position.set(bx, 3.85, d * 0.5 + 0.45);
      const bRailTop = new THREE.Mesh(new THREE.BoxGeometry(2.05, 0.12, 0.14), balcAccentMat);
      bRailTop.position.set(bx, 4.72, d * 0.5 + 0.86);
      const bSideL = new THREE.Mesh(new THREE.BoxGeometry(0.12, 0.82, 0.92), balcAccentMat);
      bSideL.position.set(bx - 0.94, 4.32, d * 0.5 + 0.45);
      const bSideR = new THREE.Mesh(new THREE.BoxGeometry(0.12, 0.82, 0.92), balcAccentMat);
      bSideR.position.set(bx + 0.94, 4.32, d * 0.5 + 0.45);
      g.add(bCorbel, bRailTop, bSideL, bSideR);
      for (let k = -0.68; k <= 0.68; k += 0.34) {
        const bal = new THREE.Mesh(new THREE.CylinderGeometry(0.055, 0.07, 0.76, 6), balcAccentMat);
        bal.position.set(bx + k, 4.32, d * 0.5 + 0.86);
        g.add(bal);
      }
    }
  }

  // Glowing evening windows + white molded frames + louvered shutters
  const cols = w > 7.4 ? 3 : 2;
  const rows = h > 5.4 ? 2 : 1;
  for (let r = 0; r < rows; r++) {
    for (let c = 0; c < cols; c++) {
      const wx = ((c + 0.5) / cols - 0.5) * (w * 0.74);
      const wy = 1.88 + r * 2.75;
      if (r === 0 && Math.abs(wx) < 1.1) continue; // keep center doorway clear!
      if (wy < h - 0.85) {
        const fr = new THREE.Mesh(new THREE.BoxGeometry(1.24, 1.56, 0.14), mats.whiteTrimMat);
        fr.position.set(wx, wy, d * 0.5 + 0.03);
        const wn = new THREE.Mesh(new THREE.PlaneGeometry(0.95, 1.32), mats.windowMat);
        wn.position.set(wx, wy, d * 0.5 + 0.11);
        const shL = new THREE.Mesh(new THREE.BoxGeometry(0.28, 1.34, 0.09), mats.shutterMat);
        shL.position.set(wx - 0.64, wy, d * 0.5 + 0.10);
        const shR = new THREE.Mesh(new THREE.BoxGeometry(0.28, 1.34, 0.09), mats.shutterMat);
        shR.position.set(wx + 0.64, wy, d * 0.5 + 0.10);
        g.add(fr, wn, shL, shR);
      }
    }
  }

  // Small laterite front boundary wall with stone gate pillars + potted plants & warm lantern!
  const gateZ = d * 0.5 + 2.45;
  for (const s of [-1, 1]) {
    const lowWall = new THREE.Mesh(new THREE.BoxGeometry(w * 0.34, 0.95, 0.32), mats.lateriteMat);
    lowWall.position.set(s * (w * 0.34), 0.48, gateZ);
    const pillar = new THREE.Mesh(new THREE.BoxGeometry(0.46, 1.38, 0.46), mats.whiteTrimMat);
    pillar.position.set(s * 1.15, 0.68, gateZ);
    const pot = new THREE.Mesh(new THREE.CylinderGeometry(0.24, 0.16, 0.38, 8), mats.lateriteMat);
    pot.position.set(s * 1.65, 0.20, gateZ - 0.45);
    const plant = new THREE.Mesh(cachedGeo('foliage-puff', () => new THREE.DodecahedronGeometry(1.0, 1)), mats.canopyLushMat);
    plant.scale.setScalar(0.36);
    plant.position.set(s * 1.65, 0.58, gateZ - 0.45);
    g.add(lowWall, pillar, pot, plant);
  }
  const lantern = new THREE.Mesh(cachedGeo('string-bulb', () => new THREE.SphereGeometry(0.14, 7, 6)), mats.lampMat);
  lantern.position.set(1.15, 1.52, gateZ);
  g.add(lantern);

  return g;
}

/**
 * Stage 6A: Colonial Curved Coastal Streetlight
 */
export function createColonialStreetlight(mats) {
  const g = new THREE.Group();
  const base = new THREE.Mesh(cachedGeo('lamp-base', () => new THREE.CylinderGeometry(0.14, 0.22, 0.65, 8)), mats.ironMat);
  base.position.y = 0.32;
  const pole = new THREE.Mesh(cachedGeo('lamp-pole', () => new THREE.CylinderGeometry(0.065, 0.10, 5.2, 8)), mats.ironMat);
  pole.position.y = 2.9;
  pole.castShadow = true;
  const arm = new THREE.Mesh(cachedGeo('lamp-arm', () => new THREE.CylinderGeometry(0.045, 0.055, 1.35, 6)), mats.ironMat);
  arm.rotation.z = Math.PI * 0.42;
  arm.position.set(0.58, 5.45, 0);
  const hood = new THREE.Mesh(cachedGeo('lamp-hood', () => new THREE.ConeGeometry(0.28, 0.24, 8)), mats.ironMat);
  hood.position.set(1.18, 5.48, 0);
  const bulb = new THREE.Mesh(cachedGeo('lamp-bulb', () => new THREE.SphereGeometry(0.18, 8, 6)), mats.lampMat);
  bulb.position.set(1.18, 5.26, 0);
  g.add(base, pole, arm, hood, bulb);
  return g;
}

/**
 * Stage 6B: Covered Goa Public Bus Stop Shelter (with Bench & Route Timetable Board)
 */
export function createGoaBusStop(textures, mats) {
  const g = new THREE.Group();
  const tealSteel = new THREE.MeshStandardMaterial({ color: 0x0b6c86, metalness: 0.45, roughness: 0.35 });
  const glassMat = new THREE.MeshPhysicalMaterial({
    color: 0xcbeeff,
    transparent: true,
    opacity: 0.38,
    roughness: 0.08,
    clearcoat: 1.0,
    side: THREE.DoubleSide
  });

  const pad = new THREE.Mesh(new THREE.BoxGeometry(4.4, 0.14, 2.0), mats.whiteTrimMat);
  pad.position.y = 0.07;
  g.add(pad);
  for (const px of [-1.95, 1.95]) {
    const pBack = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.06, 2.65, 8), tealSteel);
    pBack.position.set(px, 1.4, -0.78);
    const pFront = new THREE.Mesh(new THREE.CylinderGeometry(0.055, 0.055, 2.8, 8), tealSteel);
    pFront.position.set(px, 1.46, 0.65);
    g.add(pBack, pFront);
  }
  const roof = new THREE.Mesh(new THREE.BoxGeometry(4.6, 0.14, 2.2), tealSteel);
  roof.position.set(0, 2.82, -0.05);
  roof.rotation.x = -0.10;
  roof.castShadow = true;
  const backGlass = new THREE.Mesh(new THREE.PlaneGeometry(3.8, 1.9), glassMat);
  backGlass.position.set(0, 1.48, -0.78);
  const benchSeat = new THREE.Mesh(new THREE.BoxGeometry(2.8, 0.08, 0.52), mats.woodMat);
  benchSeat.position.set(-0.35, 0.58, -0.32);
  const benchBack = new THREE.Mesh(new THREE.BoxGeometry(2.8, 0.42, 0.07), mats.woodMat);
  benchBack.position.set(-0.35, 0.88, -0.56);

  const signTex = textures.getSignTexture('BUS STOP · 105', 'PANAJI · BAGA · CALANGUTE', '#0b5c73', '#ffd166', 'GOA TRANSIT');
  const sign = new THREE.Mesh(new THREE.BoxGeometry(3.6, 0.58, 0.12), new THREE.MeshBasicMaterial({ map: signTex }));
  sign.position.set(0, 3.06, 0.85);
  g.add(roof, backGlass, benchSeat, benchBack, sign);
  return g;
}

/**
 * Stage 6C: Roadside Timber Bench & Green Coastal Dustbin
 */
export function createRoadsideBenchAndBin(mats) {
  const g = new THREE.Group();
  const seat = new THREE.Mesh(new THREE.BoxGeometry(1.85, 0.08, 0.48), mats.woodMat);
  seat.position.set(0, 0.48, 0);
  const back = new THREE.Mesh(new THREE.BoxGeometry(1.85, 0.42, 0.07), mats.woodMat);
  back.position.set(0, 0.78, -0.22);
  back.rotation.x = -0.14;
  for (const lx of [-0.74, 0.74]) {
    const leg = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.48, 0.44), mats.ironMat);
    leg.position.set(lx, 0.24, 0);
    g.add(leg);
  }
  const binMat = new THREE.MeshStandardMaterial({ color: 0x1e7a4c, roughness: 0.55, metalness: 0.2 });
  const bin = new THREE.Mesh(new THREE.CylinderGeometry(0.22, 0.19, 0.74, 10), binMat);
  bin.position.set(1.38, 0.37, 0);
  const lid = new THREE.Mesh(new THREE.CylinderGeometry(0.24, 0.24, 0.08, 10), mats.ironMat);
  lid.position.set(1.38, 0.76, 0);
  g.add(seat, back, bin, lid);
  return g;
}
