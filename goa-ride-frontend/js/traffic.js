import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { PALETTE } from './config.js?v=18';
import {
  createLoftedShellGeometry,
  createCurvedPanelGeometry,
  createContouredBucketSeat,
  createModernSedanWheel,
  createCommercialBusWheel,
  getHoneycombGrilleTexture,
  getCommercialPlateTexture,
  getTaxiBeaconTexture,
  getTaxiCheckerStripeTexture,
  getBusDestinationBoardTexture,
  getModernIndianBusLiveryTexture
} from './procedural-parts.js?v=18';

/**
 * Goa Ride V9 Sculpted Ambient Traffic + GLTFLoader + Accident Mode Collapse Physics:
 * - Supports optional external 360° GLB traffic models (`goa-taxi.glb`, `tourist-bus.glb`)
 *   via `assets/models/manifest.json` (auto-centered via THREE.Box3, tire bottoms snapped to y=0,
 *   normalized scale, high-quality shadows, envMapIntensity=1.35, /wheel|tire|rim/i wheel binding).
 * - Classic Ambassador Yellow-and-Black Goa Taxis matching `vehicle-goa-taxi.png`
 * - Pearl-White Goan Coastal Tourist Buses (turquoise waves + palm livery + tri-axle wheels)
 *   matching `vehicle-tourist-bus.png`
 * - Pastel/Coastal Rental Scooters with 1/7.5 helmeted riders
 * - 💥 Accident Mode & Non-Graphic Crash Collapse Physics: when hit by the player at speed,
 *   the OTHER vehicle/rider collapses & crashes (scooters topple sideways with rider tumble;
 *   taxis/buses spin with HDR spark bursts, hood steam & flashing hazard lights) while the player
 *   stays upright and earns coins!
 */
export class GoaTraffic {
  constructor(scene, world, textures, highShadows = true, playerVehicle = null) {
    this.scene = scene;
    this.world = world;
    this.textures = textures;
    this.highShadows = highShadows;
    this.playerVehicle = playerVehicle;
    this.group = new THREE.Group();
    this.scene.add(this.group);

    this.accidentMode = false;
    this.vehicles = [];
    this.gltfLoader = new GLTFLoader();
    this.glbTemplates = {}; // 'taxi' | 'bus' -> { scene, length }

    const tirePBR = this.textures ? this.textures.getTireTreadPBR() : null;
    this.busLiveryTex = this.textures ? this.textures.getTouristBusLiveryTexture() : null;

    this.matChrome = new THREE.MeshStandardMaterial({
      color: 0xeef3f8,
      metalness: 0.92,
      roughness: 0.14,
      envMapIntensity: 1.35
    });
    this.matTire = new THREE.MeshStandardMaterial({
      map: tirePBR ? tirePBR.map : null,
      normalMap: tirePBR ? tirePBR.normalMap : null,
      normalScale: new THREE.Vector2(1.3, 1.3),
      color: tirePBR ? 0xffffff : 0x1e1c23,
      roughness: 0.85,
      metalness: 0.04
    });
    this.matGlass = new THREE.MeshPhysicalMaterial({
      color: 0x162230,
      transparent: true,
      opacity: 0.78,
      roughness: 0.06,
      metalness: 0.32,
      clearcoat: 1.0,
      clearcoatRoughness: 0.05,
      envMapIntensity: 1.25
    });
    this.matShadow = new THREE.MeshBasicMaterial({
      map: this.textures ? this.textures.getSoftShadowTexture() : null,
      color: 0xffffff,
      transparent: true,
      opacity: 0.85,
      depthWrite: false
    });

    this._initCrashParticles();
    this._spawnFleet();
    this._probeOptionalTrafficGlbs();
  }

  _initCrashParticles() {
    this.sparks = [];
    this.sparkIdx = 0;
    const sparkGeo = new THREE.BoxGeometry(0.11, 0.11, 0.28);
    const sparkMat = new THREE.MeshBasicMaterial({ color: new THREE.Color(3.0, 2.0, 0.45) });
    for (let i = 0; i < 42; i++) {
      const m = new THREE.Mesh(sparkGeo, sparkMat);
      m.visible = false;
      this.group.add(m);
      this.sparks.push({ mesh: m, vx: 0, vy: 0, vz: 0, life: 0 });
    }

    this.crashSmoke = [];
    this.crashSmokeIdx = 0;
    const smokeTex = this.textures ? this.textures.getSmokePuffTexture() : null;
    for (let i = 0; i < 24; i++) {
      const sp = new THREE.Sprite(
        new THREE.SpriteMaterial({
          map: smokeTex,
          color: 0xeae4dc,
          transparent: true,
          opacity: 0,
          depthWrite: false
        })
      );
      sp.visible = false;
      this.group.add(sp);
      this.crashSmoke.push({ sprite: sp, vx: 0, vy: 0, vz: 0, life: 0, maxLife: 1.1 });
    }
  }

  _burstCrashFX(x, y, z) {
    for (let k = 0; k < 14; k++) {
      const s = this.sparks[this.sparkIdx];
      this.sparkIdx = (this.sparkIdx + 1) % this.sparks.length;
      const ang = Math.random() * Math.PI * 2;
      const spd = 4 + Math.random() * 7;
      s.mesh.visible = true;
      s.mesh.position.set(x, y + 0.65, z);
      s.vx = Math.cos(ang) * spd;
      s.vy = 3.2 + Math.random() * 4.5;
      s.vz = Math.sin(ang) * spd;
      s.life = 0.55 + Math.random() * 0.35;
    }
    for (let k = 0; k < 6; k++) {
      const p = this.crashSmoke[this.crashSmokeIdx];
      this.crashSmokeIdx = (this.crashSmokeIdx + 1) % this.crashSmoke.length;
      p.sprite.visible = true;
      p.sprite.position.set(x + (Math.random() - 0.5) * 0.9, y + 0.7, z + (Math.random() - 0.5) * 0.9);
      p.sprite.scale.setScalar(0.9);
      p.sprite.material.opacity = 0.68;
      p.vx = (Math.random() - 0.5) * 2.2;
      p.vy = 1.6 + Math.random() * 1.4;
      p.vz = (Math.random() - 0.5) * 2.2;
      p.life = p.maxLife;
    }
  }

  async _probeOptionalTrafficGlbs() {
    try {
      const resp = await fetch('assets/models/manifest.json', { cache: 'no-cache' });
      if (!resp.ok) return;
      const manifest = await resp.json();
      if (!manifest || !manifest.traffic) return;

      for (const [type, path] of Object.entries(manifest.traffic)) {
        if ((type === 'taxi' || type === 'bus') && typeof path === 'string' && path.trim()) {
          this._loadTrafficGlb(type, path.trim());
        }
      }
    } catch {
      // Optional GLB manifest absent; upgraded procedural traffic stays active
    }
  }

  _loadTrafficGlb(type, url) {
    const targetLen = type === 'bus' ? 6.8 : 4.2;
    this.gltfLoader.load(
      url,
      (gltf) => {
        const template = gltf.scene;
        const rawBox = new THREE.Box3().setFromObject(template);
        const rawSize = new THREE.Vector3();
        rawBox.getSize(rawSize);
        const scale = targetLen / Math.max(rawSize.x, rawSize.z, 0.01);
        template.scale.setScalar(scale);
        template.updateMatrixWorld(true);
        const nb = new THREE.Box3().setFromObject(template);
        const center = new THREE.Vector3();
        nb.getCenter(center);
        template.position.x -= center.x;
        template.position.z -= center.z;
        template.position.y -= nb.min.y;

        this.vehicles.forEach((v) => {
          if (v.type !== type) return;
          const clone = template.clone(true);
          const wheels = [];
          const wheelRegex = /wheel|tire|rim/i;
          clone.traverse((n) => {
            if (n.isMesh) {
              n.castShadow = this.highShadows;
              n.receiveShadow = this.highShadows;
              const mats = Array.isArray(n.material) ? n.material : [n.material];
              for (const m of mats) {
                if (m && 'envMapIntensity' in m) {
                  m.envMapIntensity = 1.35;
                  m.needsUpdate = true;
                }
              }
            }
            if (n.name && wheelRegex.test(n.name)) wheels.push(n);
          });
          if (v.bodyGroup) v.bodyGroup.visible = false;
          v.crashPivot.add(clone);
          if (wheels.length > 0) v.wheels = wheels;
        });
      },
      undefined,
      () => {}
    );
  }

  setShadowQuality(highShadows) {
    this.highShadows = Boolean(highShadows);
    this.group.traverse((n) => {
      if (n.isMesh && n.material !== this.matShadow) {
        n.castShadow = this.highShadows;
      }
    });
  }

  _spawnFleet() {
    const configs = [
      { roadIdx: 0, t: 0.08, dir: 1, lane: 2.55, speed: 12.6, type: 'taxi' },
      { roadIdx: 0, t: 0.16, dir: -1, lane: -2.55, speed: 13.2, type: 'scooter', colorIdx: 0, helmetIdx: 1 },
      { roadIdx: 0, t: 0.28, dir: 1, lane: 2.55, speed: 10.8, type: 'bus' },
      { roadIdx: 0, t: 0.40, dir: -1, lane: -2.55, speed: 12.8, type: 'taxi' },
      { roadIdx: 0, t: 0.52, dir: 1, lane: 2.55, speed: 13.4, type: 'scooter', colorIdx: 2, helmetIdx: 5 },
      { roadIdx: 0, t: 0.65, dir: -1, lane: -2.55, speed: 10.8, type: 'bus' },
      { roadIdx: 0, t: 0.77, dir: 1, lane: 2.55, speed: 13.2, type: 'scooter', colorIdx: 4, helmetIdx: 6 },
      { roadIdx: 0, t: 0.89, dir: -1, lane: -2.55, speed: 12.5, type: 'taxi' },
      { roadIdx: 1, t: 0.25, dir: 1, lane: 1.95, speed: 11.4, type: 'scooter', colorIdx: 1, helmetIdx: 2 },
      { roadIdx: 1, t: 0.74, dir: -1, lane: -1.95, speed: 11.6, type: 'taxi' },
      // Extra high-density vehicles active during Accident Mode!
      { roadIdx: 0, t: 0.04, dir: 1, lane: -2.4, speed: 11.8, type: 'scooter', colorIdx: 3, helmetIdx: 0, accidentOnly: true },
      { roadIdx: 0, t: 0.22, dir: 1, lane: 2.4, speed: 12.2, type: 'scooter', colorIdx: 5, helmetIdx: 3, accidentOnly: true },
      { roadIdx: 0, t: 0.46, dir: 1, lane: 2.55, speed: 12.0, type: 'taxi', accidentOnly: true },
      { roadIdx: 0, t: 0.71, dir: -1, lane: -2.4, speed: 12.6, type: 'scooter', colorIdx: 6, helmetIdx: 4, accidentOnly: true }
    ];

    let taxiVar = 0;
    let busVar = 0;
    configs.forEach((cfg, idx) => {
      const road = this.world.roads[cfg.roadIdx];
      if (!road) return;

      let built;
      if (cfg.type === 'taxi') built = this._buildAmbassadorGoaTaxi(taxiVar++);
      else if (cfg.type === 'bus') built = this._buildPearlTouristBus(busVar++);
      else built = this._buildSculptedRentalScooter(cfg.colorIdx || 0, cfg.helmetIdx || 0);

      built.root.visible = !cfg.accidentOnly;
      this.group.add(built.root);

      const v = {
        id: `traffic-${idx}`,
        type: cfg.type,
        accidentOnly: Boolean(cfg.accidentOnly),
        name: cfg.type === 'taxi' ? 'Goa Taxi' : cfg.type === 'bus' ? 'Goa Transit Bus' : 'Classic Vespa',
        road,
        t: cfg.t,
        dir: cfg.dir,
        lane: cfg.lane,
        baseSpeed: cfg.speed,
        curSpeed: cfg.speed,
        radius: cfg.type === 'bus' ? 2.25 : cfg.type === 'taxi' ? 1.65 : 1.0,
        position: new THREE.Vector3(),
        yaw: 0,
        hornCooldown: 0,
        bumpTimer: 0,
        // Accident collapse state (other driver collapses — player stays upright!)
        crashed: false,
        crashTimer: 0,
        crashVx: 0,
        crashVz: 0,
        crashSpin: 0,
        crashRollDir: 1,
        ...built
      };
      this._placeOnRoad(v);
      this.vehicles.push(v);
    });
  }

  _makeShadowPlane(w, l) {
    const geo = new THREE.PlaneGeometry(w, l);
    geo.rotateX(-Math.PI / 2);
    const mesh = new THREE.Mesh(geo, this.matShadow);
    mesh.position.y = 0.03;
    return mesh;
  }

  _makeWheel(radius, width, dual = false, whitewall = false) {
    const wg = new THREE.Group();
    const halfW = width * 0.5;
    const innerR = radius * 0.60;
    const pts = [
      new THREE.Vector2(innerR, -halfW * 0.85),
      new THREE.Vector2(radius * 0.88, -halfW),
      new THREE.Vector2(radius, -halfW * 0.55),
      new THREE.Vector2(radius, halfW * 0.55),
      new THREE.Vector2(radius * 0.88, halfW),
      new THREE.Vector2(innerR, halfW * 0.85)
    ];
    const tireGeo = new THREE.LatheGeometry(pts, 18);
    tireGeo.rotateZ(Math.PI / 2);

    const buildSingle = (xOff) => {
      const t = new THREE.Mesh(tireGeo, this.matTire);
      t.position.x = xOff;
      t.castShadow = true;
      const rim = new THREE.Mesh(new THREE.CylinderGeometry(innerR, innerR, width * 0.86, 14), this.matChrome);
      rim.rotation.z = Math.PI / 2;
      rim.position.x = xOff;
      const hub = new THREE.Mesh(new THREE.CylinderGeometry(radius * 0.24, radius * 0.24, width + 0.025, 10), this.matChrome);
      hub.rotation.z = Math.PI / 2;
      hub.position.x = xOff;
      wg.add(t, rim, hub);
      if (whitewall) {
        const wwMat = new THREE.MeshStandardMaterial({ color: 0xf4eee0, roughness: 0.72 });
        for (const s of [-1, 1]) {
          const ww = new THREE.Mesh(new THREE.RingGeometry(innerR * 1.02, radius * 0.82, 16), wwMat);
          ww.position.set(xOff + s * (halfW + 0.004), 0, 0);
          ww.rotation.y = s > 0 ? Math.PI / 2 : -Math.PI / 2;
          wg.add(ww);
        }
      }
      const spGeo = new THREE.BoxGeometry(width * 0.92, innerR * 1.82, radius * 0.11);
      for (let s = 0; s < 5; s++) {
        const sp = new THREE.Mesh(spGeo, this.matChrome);
        sp.position.x = xOff;
        sp.rotation.x = (s / 5) * Math.PI;
        wg.add(sp);
      }
    };
    if (dual) {
      buildSingle(-width * 0.55);
      buildSingle(width * 0.55);
    } else {
      buildSingle(0);
    }
    return wg;
  }

  /**
   * Modern Indian City Commercial Sedan Taxi — Complete 3D Sculpted Redesign:
   * - 14-station 3D lofted curved sedan hull (sculpted bonnet with twin power creases,
   *   tumblehome doors, rounded wheel arches, integrated rear trunk lip)
   * - Hollow 3D greenhouse with real A/B/C pillars, arched yellow roof & transparent tinted glass
   * - Full visible 3D RHD cabin interior (sculpted dashboard, infotainment screen, steering wheel,
   *   contoured front bucket seats with headrests & sculpted rear bench)
   * - Swept multi-element LED headlights + clear glass covers, recessed honeycomb front grille,
   *   sculpted front/rear bumpers, door handles, aerodynamic side mirrors, wipers, roof TAXI beacon,
   *   wrap-around 3D LED tail lights & 5-split-spoke alloy wheels with rotating brake rotors!
   */
  _buildAmbassadorGoaTaxi(variantIdx = 0) {
    const root = new THREE.Group();
    root.add(this._makeShadowPlane(2.32, 4.65));
    const crashPivot = new THREE.Group();
    root.add(crashPivot);
    const bodyGroup = new THREE.Group();
    crashPivot.add(bodyGroup);
    const lodDetail = new THREE.Group();
    bodyGroup.add(lodDetail);

    // Authentic Indian Goa commercial taxi body paint variations (all keep iconic Golden-Yellow roof!)
    const taxiBodyColors = [0x13161e, 0xeef2f7, 0x8d99a8, 0x182e4a, 0x1e222a];
    const bodyHex = taxiBodyColors[variantIdx % taxiBodyColors.length];
    const blackPaint = new THREE.MeshPhysicalMaterial({
      color: bodyHex,
      metalness: bodyHex === 0xeef2f7 ? 0.18 : 0.50,
      roughness: 0.17,
      clearcoat: 1.0,
      clearcoatRoughness: 0.05,
      envMapIntensity: 1.42
    });
    const yellowPaint = new THREE.MeshPhysicalMaterial({
      color: 0xffc61a,
      metalness: 0.24,
      roughness: 0.20,
      clearcoat: 1.0,
      clearcoatRoughness: 0.07,
      envMapIntensity: 1.25
    });
    const trimMat = new THREE.MeshStandardMaterial({ color: 0x161920, roughness: 0.65, metalness: 0.12 });
    const darkIntMat = new THREE.MeshStandardMaterial({ color: 0x1c2028, roughness: 0.84, metalness: 0.05 });
    const seatLeather = new THREE.MeshStandardMaterial({ color: 0x3b3532, roughness: 0.72, metalness: 0.04 });
    const alloyMat = new THREE.MeshStandardMaterial({
      color: 0xdce4ee,
      metalness: 0.86,
      roughness: 0.20,
      envMapIntensity: 1.35
    });
    const darkAlloyMat = new THREE.MeshStandardMaterial({
      color: 0x262c36,
      metalness: 0.72,
      roughness: 0.34
    });
    const rotorMat = new THREE.MeshStandardMaterial({ color: 0x9aa4b2, metalness: 0.88, roughness: 0.28 });
    const caliperMat = new THREE.MeshStandardMaterial({ color: 0xc22b22, metalness: 0.45, roughness: 0.35 });
    const grilleMat = new THREE.MeshStandardMaterial({
      map: getHoneycombGrilleTexture(),
      color: 0xffffff,
      roughness: 0.55,
      metalness: 0.25
    });
    const clearGlass = new THREE.MeshPhysicalMaterial({
      color: 0x182a3a,
      transparent: true,
      opacity: 0.36,
      roughness: 0.04,
      metalness: 0.18,
      clearcoat: 1.0,
      clearcoatRoughness: 0.04,
      envMapIntensity: 1.55,
      side: THREE.DoubleSide,
      depthWrite: false
    });
    const lensGlass = new THREE.MeshPhysicalMaterial({
      color: 0xdff2ff,
      transparent: true,
      opacity: 0.32,
      roughness: 0.05,
      metalness: 0.1,
      clearcoat: 1.0,
      side: THREE.DoubleSide,
      depthWrite: false
    });

    // Helper: symmetric 10-point cross-section ring (CCW from +Z) for smooth 3D sculpted sedan hull
    // [z, halfWBot, yBot, halfWMid, yMid, halfWBelt, yBelt, yCrown, hoodCreaseDrop]
    const stations = [
      [ 2.08, 0.54, 0.27, 0.72, 0.45, 0.68, 0.63, 0.66, 0.00], // Front bumper nose (recessed cleanly behind grille!)
      [ 1.98, 0.70, 0.25, 0.84, 0.47, 0.82, 0.71, 0.76, 0.01], // Headlight / fender wrap
      [ 1.76, 0.80, 0.24, 0.88, 0.51, 0.86, 0.78, 0.83, 0.015], // Front bumper-fender blend
      [ 1.50, 0.74, 0.27, 0.78, 0.52, 0.88, 0.84, 0.88, 0.015], // Front wheel well leading
      [ 1.28, 0.68, 0.31, 0.70, 0.55, 0.89, 0.87, 0.91, 0.015], // Front axle center
      [ 1.02, 0.74, 0.27, 0.79, 0.52, 0.89, 0.89, 0.93, 0.01],  // Front wheel well trailing
      [ 0.76, 0.81, 0.24, 0.89, 0.55, 0.88, 0.91, 0.94, 0.00],  // Base of windshield / cowl
      [ 0.25, 0.82, 0.24, 0.90, 0.56, 0.88, 0.92, 0.92, 0.00],  // Front doors
      [-0.45, 0.82, 0.24, 0.90, 0.57, 0.88, 0.93, 0.93, 0.00],  // Rear doors
      [-0.92, 0.79, 0.26, 0.85, 0.55, 0.89, 0.95, 0.96, 0.00],  // Smooth blend into rear arch
      [-1.24, 0.68, 0.31, 0.70, 0.56, 0.89, 0.97, 0.99, 0.00],  // Rear axle center
      [-1.52, 0.74, 0.27, 0.79, 0.55, 0.87, 0.98, 1.01, 0.00],  // Rear wheel well trailing
      [-1.86, 0.76, 0.27, 0.86, 0.57, 0.83, 0.96, 1.00, 0.00],  // Sculpted trunk deck
      [-2.04, 0.62, 0.30, 0.78, 0.55, 0.74, 0.86, 0.90, 0.00]   // Rear bumper tail
    ];

    const lowerRings = stations.map(([z, wB, yB, wM, yM, wT, yT, yC, crease]) => {
      // Lower body stays closed at hood & trunk; dip center top between z=+0.74 and z=-0.94 for hollow cabin!
      const isCabin = z < 0.74 && z > -0.94;
      const topCenterY = isCabin ? 0.38 : yC;
      const topMidY = isCabin ? 0.42 : (yT + yC) * 0.5 - crease;
      const topMidX = isCabin ? wT * 0.82 : wT * 0.54;
      return [
        [0, yB - 0.02, z],
        [wB, yB, z],
        [wM, yM, z],
        [wT, yT, z],
        [topMidX, topMidY, z],
        [0, topCenterY, z],
        [-topMidX, topMidY, z],
        [-wT, yT, z],
        [-wM, yM, z],
        [-wB, yB, z]
      ];
    });
    const hullGeo = createLoftedShellGeometry(lowerRings);
    const hullMesh = new THREE.Mesh(hullGeo, blackPaint);
    hullMesh.castShadow = true;
    hullMesh.receiveShadow = true;
    bodyGroup.add(hullMesh);

    // Sculpted side rocker skirts + yellow/black Goa taxi checker accent belt + chrome trim
    const checkerMat = new THREE.MeshStandardMaterial({
      map: getTaxiCheckerStripeTexture(),
      roughness: 0.35,
      metalness: 0.1
    });
    for (const s of [-1, 1]) {
      // Sculpted lower rocker sill between wheel arches
      const skirt = new THREE.Mesh(new THREE.BoxGeometry(0.11, 0.11, 1.84), trimMat);
      skirt.position.set(s * 0.82, 0.25, 0.02);
      bodyGroup.add(skirt);

      // Crisp chrome belt-line weatherstrip along doors
      const belt = new THREE.Mesh(new THREE.BoxGeometry(0.024, 0.026, 2.04), this.matChrome);
      belt.position.set(s * 0.885, 0.92, -0.06);
      bodyGroup.add(belt);

      // Crisp Goa commercial taxi checker strip along lower doors
      const stripe = new THREE.Mesh(new THREE.PlaneGeometry(1.76, 0.082), checkerMat);
      stripe.position.set(s * 0.903, 0.58, 0.01);
      stripe.rotation.y = s > 0 ? Math.PI / 2 : -Math.PI / 2;
      bodyGroup.add(stripe);

      // Door shut-line vertical seams (front edge, B-pillar split, rear edge)
      for (const dz of [0.76, -0.05, -0.88]) {
        const seam = new THREE.Mesh(new THREE.BoxGeometry(0.012, 0.58, 0.010), trimMat);
        seam.position.set(s * 0.895, 0.62, dz);
        bodyGroup.add(seam);
      }

      // Sculpted 3D chrome pull-style door handles (front & rear doors)
      for (const hz of [0.16, -0.60]) {
        const hBase = new THREE.Mesh(new THREE.BoxGeometry(0.025, 0.038, 0.15), trimMat);
        hBase.position.set(s * 0.888, 0.82, hz);
        const hBar = new THREE.Mesh(new THREE.CapsuleGeometry(0.013, 0.11, 4, 8), this.matChrome);
        hBar.rotation.x = Math.PI / 2;
        hBar.position.set(s * 0.914, 0.82, hz);
        bodyGroup.add(hBase, hBar);
      }

      // Aerodynamic painted side mirror + stalk + reflective glass
      const stalk = new THREE.Mesh(new THREE.BoxGeometry(0.11, 0.045, 0.065), trimMat);
      stalk.position.set(s * 0.91, 0.95, 0.64);
      stalk.rotation.z = s * 0.24;
      const mHousing = new THREE.Mesh(new THREE.CapsuleGeometry(0.058, 0.075, 6, 10), yellowPaint);
      mHousing.rotation.z = Math.PI / 2;
      mHousing.scale.set(1.0, 1.0, 0.72);
      mHousing.position.set(s * 1.01, 0.99, 0.61);
      const mGlass = new THREE.Mesh(new THREE.PlaneGeometry(0.12, 0.08), this.matChrome);
      mGlass.position.set(s * 1.01, 0.99, 0.564);
      mGlass.rotation.y = Math.PI;
      bodyGroup.add(stalk, mHousing, mGlass);
    }

    // =========================================================================
    // FULL VISIBLE 3D INTERIOR (Dashboard, Steering Wheel, Front & Rear Seats!)
    // =========================================================================
    const cabinFloor = new THREE.Mesh(new THREE.BoxGeometry(1.56, 0.08, 1.72), darkIntMat);
    cabinFloor.position.set(0, 0.36, -0.08);
    bodyGroup.add(cabinFloor);

    // Sculpted wrap-around dashboard + central infotainment screen + instrument binnacle
    const dash = new THREE.Mesh(new THREE.BoxGeometry(1.52, 0.28, 0.42), darkIntMat);
    dash.position.set(0, 0.84, 0.66);
    const dashTop = new THREE.Mesh(new THREE.BoxGeometry(1.50, 0.06, 0.44), trimMat);
    dashTop.position.set(0, 0.97, 0.68);
    const binnacle = new THREE.Mesh(new THREE.BoxGeometry(0.38, 0.12, 0.24), trimMat);
    binnacle.position.set(-0.36, 1.01, 0.62); // Indian RHD (-X side)
    const screen = new THREE.Mesh(
      new THREE.PlaneGeometry(0.22, 0.13),
      new THREE.MeshBasicMaterial({ color: 0x2c82c9 })
    );
    screen.position.set(0, 0.93, 0.445);
    screen.rotation.y = Math.PI;
    const centerConsole = new THREE.Mesh(new THREE.BoxGeometry(0.22, 0.24, 1.05), darkIntMat);
    centerConsole.position.set(0, 0.54, 0.12);
    bodyGroup.add(dash, dashTop, binnacle, screen, centerConsole);

    // 3D Steering Wheel on right-hand drive side (-X)
    const steerGroup = new THREE.Group();
    steerGroup.position.set(-0.36, 0.94, 0.42);
    steerGroup.rotation.x = 0.36;
    const steerRim = new THREE.Mesh(new THREE.TorusGeometry(0.16, 0.018, 8, 22), trimMat);
    const steerHub = new THREE.Mesh(new THREE.CylinderGeometry(0.052, 0.052, 0.036, 12), trimMat);
    steerHub.rotation.x = Math.PI / 2;
    const steerCol = new THREE.Mesh(new THREE.CylinderGeometry(0.028, 0.032, 0.24, 8), darkIntMat);
    steerCol.rotation.x = Math.PI / 2;
    steerCol.position.z = 0.12;
    steerGroup.add(steerRim, steerHub, steerCol);
    for (const ang of [0, Math.PI, -Math.PI * 0.5]) {
      const sp = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.024, 0.018), alloyMat);
      sp.position.set(Math.cos(ang) * 0.075, Math.sin(ang) * 0.075, 0);
      sp.rotation.z = ang;
      steerGroup.add(sp);
    }
    bodyGroup.add(steerGroup);

    // Contoured Front Bucket Seats (Driver + Passenger) — placed in lodDetail for distance culling!
    for (const sx of [-0.37, 0.37]) {
      const seat = createContouredBucketSeat({ leatherMat: seatLeather, frameMat: this.matChrome });
      seat.scale.set(0.88, 0.88, 0.88);
      seat.position.set(sx, 0.42, 0.02);
      lodDetail.add(seat);
    }

    // Sculpted Rear Passenger Bench Seat + Twin Headrests + Rear Parcel Shelf
    const rearCushion = new THREE.Mesh(new THREE.BoxGeometry(1.36, 0.14, 0.48), seatLeather);
    rearCushion.position.set(0, 0.50, -0.58);
    const rearBack = new THREE.Mesh(new THREE.BoxGeometry(1.36, 0.50, 0.13), seatLeather);
    rearBack.position.set(0, 0.78, -0.80);
    rearBack.rotation.x = -0.18;
    const parcelShelf = new THREE.Mesh(new THREE.BoxGeometry(1.38, 0.06, 0.36), darkIntMat);
    parcelShelf.position.set(0, 0.96, -1.04);
    lodDetail.add(rearCushion, rearBack, parcelShelf);
    for (const hx of [-0.38, 0.38]) {
      const hr = new THREE.Mesh(new THREE.CapsuleGeometry(0.065, 0.11, 4, 10), seatLeather);
      hr.rotation.z = Math.PI / 2;
      hr.scale.set(0.85, 1.0, 0.70);
      hr.position.set(hx, 1.09, -0.84);
      lodDetail.add(hr);
    }

    // =========================================================================
    // SCULPTED YELLOW ROOF SHELL + SEAMLESS SHEET-METAL PILLARS + GLASS!
    // =========================================================================
    // Arched 3D Yellow Roof Panel (rows ordered -Z -> +Z, cols -X -> +X for +Y upward normals)
    const roofZ = [-0.94, -0.56, -0.12, 0.26, 0.45];
    const roofW = [0.60, 0.65, 0.66, 0.64, 0.59];
    const roofEdgeY = [1.41, 1.465, 1.485, 1.465, 1.425];
    const roofCrownY = [1.45, 1.515, 1.535, 1.515, 1.465];
    const roofRows = roofZ.map((z, i) => {
      const w = roofW[i], ye = roofEdgeY[i], yc = roofCrownY[i];
      return [
        [-w, ye, z],
        [-w * 0.52, ye + (yc - ye) * 0.76, z],
        [0, yc, z],
        [w * 0.52, ye + (yc - ye) * 0.76, z],
        [w, ye, z]
      ];
    });
    const roofGeo = createCurvedPanelGeometry(roofRows);
    const roofMat = yellowPaint.clone();
    roofMat.side = THREE.DoubleSide;
    const roofMesh = new THREE.Mesh(roofGeo, roofMat);
    roofMesh.castShadow = true;
    bodyGroup.add(roofMesh);

    // Helper: sculpted flat sheet-metal pillar ribbon between bottom edge [x0,y0,z0..z1] & top edge [x2,y2,z2..z3]
    const buildSculptedPillar = (s, botX, botY, zBotF, zBotR, topX, topY, zTopF, zTopR, thick, mat) => {
      const midX = (botX + topX) * 0.5 + s * 0.025;
      const midY = (botY + topY) * 0.5 + 0.015;
      const zMidF = (zBotF + zTopF) * 0.5;
      const zMidR = (zBotR + zTopR) * 0.5;
      const outerRows = [
        [[botX, botY, zBotF], [botX, botY, zBotR]],
        [[midX, midY, zMidF], [midX, midY, zMidR]],
        [[topX, topY, zTopF], [topX, topY, zTopR]]
      ];
      const innerRows = outerRows.map((row) =>
        row.map(([x, y, z]) => [x - s * thick, y - 0.01, z])
      );
      const pm = mat.clone();
      pm.side = THREE.DoubleSide;
      const outer = new THREE.Mesh(createCurvedPanelGeometry(outerRows), pm);
      const inner = new THREE.Mesh(createCurvedPanelGeometry(innerRows), pm);
      // Front & rear edge caps for crisp solid sheet-metal thickness!
      const frontCapRows = outerRows.map((row, idx) => [row[0], innerRows[idx][0]]);
      const rearCapRows = outerRows.map((row, idx) => [innerRows[idx][1], row[1]]);
      const fCap = new THREE.Mesh(createCurvedPanelGeometry(frontCapRows), pm);
      const rCap = new THREE.Mesh(createCurvedPanelGeometry(rearCapRows), pm);
      outer.castShadow = true;
      bodyGroup.add(outer, inner, fCap, rCap);
    };

    for (const s of [-1, 1]) {
      // Sleek tapered Yellow A-Pillar (flush with cowl & arched roof!)
      buildSculptedPillar(s, s * 0.81, 0.90, 0.91, 0.80, s * 0.59, 1.425, 0.47, 0.37, 0.045, yellowPaint);
      // Flush Gloss-Black B-Pillar divider between front & rear door windows
      buildSculptedPillar(s, s * 0.83, 0.91, 0.00, -0.10, s * 0.655, 1.475, -0.02, -0.12, 0.032, trimMat);
      // Wide Sculpted Solid Yellow C-Pillar Sail Panel (ZERO pipe gaps!)
      buildSculptedPillar(s, s * 0.82, 0.95, -1.04, -1.36, s * 0.60, 1.415, -0.76, -0.96, 0.055, yellowPaint);
      // Smooth Yellow Roof Cant Rail Strip seamlessly joining A, B, and C pillars to the arched roof!
      const railRows = [
        [[s * 0.59, 1.425, 0.45], [s * 0.64, 1.465, 0.24], [s * 0.66, 1.485, -0.12], [s * 0.65, 1.465, -0.56], [s * 0.60, 1.41, -0.94]],
        [[s * 0.61, 1.385, 0.46], [s * 0.66, 1.425, 0.24], [s * 0.68, 1.445, -0.12], [s * 0.67, 1.425, -0.56], [s * 0.62, 1.375, -0.94]]
      ];
      const railMat = yellowPaint.clone();
      railMat.side = THREE.DoubleSide;
      bodyGroup.add(new THREE.Mesh(createCurvedPanelGeometry(railRows), railMat));
    }
    // Smooth curved front & rear roof headers matching arched roof crown
    const fHeaderRows = [
      [[-0.59, 1.425, 0.45], [-0.31, 1.455, 0.48], [0, 1.465, 0.49], [0.31, 1.455, 0.48], [0.59, 1.425, 0.45]],
      [[-0.60, 1.385, 0.47], [-0.31, 1.415, 0.50], [0, 1.425, 0.51], [0.31, 1.415, 0.50], [0.60, 1.385, 0.47]]
    ];
    const rHeaderRows = [
      [[-0.60, 1.41, -0.94], [-0.31, 1.44, -0.97], [0, 1.45, -0.98], [0.31, 1.44, -0.97], [0.60, 1.41, -0.94]],
      [[-0.61, 1.37, -0.96], [-0.31, 1.40, -0.99], [0, 1.41, -1.00], [0.31, 1.40, -0.99], [0.61, 1.37, -0.96]]
    ];
    bodyGroup.add(
      new THREE.Mesh(createCurvedPanelGeometry(fHeaderRows), roofMat),
      new THREE.Mesh(createCurvedPanelGeometry(rHeaderRows), roofMat)
    );

    // Curved Transparent Front Windshield (flush inside sculpted A-pillars!)
    const fwRows = [
      [[0.77, 0.91, 0.86], [0.40, 0.92, 0.93], [0, 0.93, 0.95], [-0.40, 0.92, 0.93], [-0.77, 0.91, 0.86]],
      [[0.68, 1.18, 0.66], [0.36, 1.20, 0.72], [0, 1.21, 0.74], [-0.36, 1.20, 0.72], [-0.68, 1.18, 0.66]],
      [[0.58, 1.41, 0.46], [0.30, 1.43, 0.49], [0, 1.44, 0.50], [-0.30, 1.43, 0.49], [-0.58, 1.41, 0.46]]
    ];
    bodyGroup.add(new THREE.Mesh(createCurvedPanelGeometry(fwRows), clearGlass));

    // Curved Transparent Rear Windshield (flush inside sculpted C-pillars!)
    const rwRows = [
      [[-0.78, 0.97, -1.32], [-0.40, 0.99, -1.38], [0, 1.00, -1.40], [0.40, 0.99, -1.38], [0.78, 0.97, -1.32]],
      [[-0.69, 1.20, -1.14], [-0.36, 1.22, -1.19], [0, 1.23, -1.21], [0.36, 1.22, -1.19], [0.69, 1.20, -1.14]],
      [[-0.59, 1.40, -0.95], [-0.31, 1.42, -0.98], [0, 1.43, -0.99], [0.31, 1.42, -0.98], [0.59, 1.40, -0.95]]
    ];
    bodyGroup.add(new THREE.Mesh(createCurvedPanelGeometry(rwRows), clearGlass));

    // Curved Transparent Side Windows (Left & Right greenhouse panels)
    for (const s of [-1, 1]) {
      const swRows = [
        [[s * 0.815, 0.91, 0.80], [s * 0.825, 0.92, 0.16], [s * 0.825, 0.93, -0.50], [s * 0.81, 0.95, -1.04]],
        [[s * 0.715, 1.18, 0.61], [s * 0.745, 1.20, 0.12], [s * 0.745, 1.21, -0.44], [s * 0.71, 1.20, -0.92]],
        [[s * 0.60, 1.40, 0.42], [s * 0.65, 1.44, 0.10], [s * 0.65, 1.44, -0.40], [s * 0.605, 1.39, -0.78]]
      ];
      bodyGroup.add(new THREE.Mesh(createCurvedPanelGeometry(swRows), clearGlass));
    }

    // Twin Curved Front Windshield Wipers + Interior Rearview Mirror
    for (const wx of [-0.30, 0.24]) {
      const wiper = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.016, 0.018), trimMat);
      wiper.position.set(wx, 0.96, 0.90);
      wiper.rotation.z = 0.14;
      wiper.rotation.y = wx * -0.14;
      bodyGroup.add(wiper);
    }
    const rearMirror = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.055, 0.03), trimMat);
    rearMirror.position.set(0, 1.34, 0.44);
    bodyGroup.add(rearMirror);

    // =========================================================================
    // ROOF-MOUNTED ILLUMINATED "TAXI" SIGN (Aerodynamic Rounded Light-Box)
    // =========================================================================
    const taxiSignGroup = new THREE.Group();
    taxiSignGroup.position.set(0, 1.535, 0.04);
    const signBase = new THREE.Mesh(new THREE.BoxGeometry(0.56, 0.035, 0.22), trimMat);
    signBase.position.y = 0.015;
    const beaconTex = getTaxiBeaconTexture();
    const beaconFaceMat = new THREE.MeshStandardMaterial({
      map: beaconTex,
      emissive: new THREE.Color(0xffc824),
      emissiveMap: beaconTex,
      emissiveIntensity: 0.45,
      roughness: 0.22
    });
    const beaconBodyMat = new THREE.MeshStandardMaterial({
      color: 0xffcf33,
      emissive: 0xffb800,
      emissiveIntensity: 0.30,
      roughness: 0.25
    });
    const signBox = new THREE.Mesh(
      new THREE.BoxGeometry(0.52, 0.165, 0.17),
      [beaconBodyMat, beaconBodyMat, beaconBodyMat, beaconBodyMat, beaconFaceMat, beaconFaceMat]
    );
    signBox.position.y = 0.105;
    signBox.castShadow = true;
    taxiSignGroup.add(signBase, signBox);
    bodyGroup.add(taxiSignGroup);

    // =========================================================================
    // FRONT FASCIA: PROUD HONEYCOMB GRILLE, CHROME FRAME & SLEEK LED HEADLIGHTS
    // =========================================================================
    // Solid dark bezel + hexagonal honeycomb grille cleanly proud of curved nose cap (z=2.12)!
    const grilleBezel = new THREE.Mesh(new THREE.BoxGeometry(0.96, 0.26, 0.08), trimMat);
    grilleBezel.position.set(0, 0.56, 2.11);
    const grilleMain = new THREE.Mesh(new THREE.BoxGeometry(0.90, 0.22, 0.05), grilleMat);
    grilleMain.position.set(0, 0.56, 2.145);
    const grilleFrameTop = new THREE.Mesh(new THREE.BoxGeometry(0.98, 0.026, 0.07), this.matChrome);
    grilleFrameTop.position.set(0, 0.68, 2.14);
    const grilleFrameBot = new THREE.Mesh(new THREE.BoxGeometry(0.90, 0.024, 0.07), this.matChrome);
    grilleFrameBot.position.set(0, 0.44, 2.15);
    const grilleSlat1 = new THREE.Mesh(new THREE.BoxGeometry(0.88, 0.020, 0.05), this.matChrome);
    grilleSlat1.position.set(0, 0.60, 2.155);
    const grilleSlat2 = new THREE.Mesh(new THREE.BoxGeometry(0.86, 0.020, 0.05), this.matChrome);
    grilleSlat2.position.set(0, 0.52, 2.155);
    const emblem = new THREE.Mesh(new THREE.CylinderGeometry(0.050, 0.050, 0.025, 16), this.matChrome);
    emblem.rotation.x = Math.PI / 2;
    emblem.position.set(0, 0.56, 2.178);
    // Lower bumper honeycomb air dam + contoured front lip splitter
    const lowerIntake = new THREE.Mesh(new THREE.BoxGeometry(1.06, 0.13, 0.08), grilleMat);
    lowerIntake.position.set(0, 0.32, 2.14);
    const chinLip = new THREE.Mesh(new THREE.BoxGeometry(1.38, 0.036, 0.11), trimMat);
    chinLip.position.set(0, 0.25, 2.13);
    bodyGroup.add(grilleBezel, grilleMain, grilleFrameTop, grilleFrameBot, grilleSlat1, grilleSlat2, emblem, lowerIntake, chinLip);

    // Commercial yellow front & rear license plates ("GA 07 T 4829")
    const plateMat = new THREE.MeshStandardMaterial({
      map: getCommercialPlateTexture('GA 07 T 4829', '#f6c21c', '#111318'),
      roughness: 0.32,
      metalness: 0.1
    });
    const fPlate = new THREE.Mesh(new THREE.BoxGeometry(0.46, 0.105, 0.02), plateMat);
    fPlate.position.set(0, 0.37, 2.195);
    const rPlate = new THREE.Mesh(new THREE.BoxGeometry(0.46, 0.105, 0.02), plateMat);
    rPlate.position.set(0, 0.65, -2.095);
    rPlate.rotation.y = Math.PI;
    bodyGroup.add(fPlate, rPlate);

    // Sleek Flush Multi-Element LED Headlights + Rich Ruby-Red 3D Wrap-Around Tail Lights
    const brakeMat = new THREE.MeshBasicMaterial({ color: new THREE.Color(1.65, 0.08, 0.06) });
    const tailRubyMat = new THREE.MeshPhysicalMaterial({
      color: 0x990b12,
      emissive: 0x66060a,
      emissiveIntensity: 0.55,
      roughness: 0.12,
      metalness: 0.1,
      clearcoat: 1.0
    });
    const hazardMat = new THREE.MeshBasicMaterial({ color: new THREE.Color(1.85, 0.90, 0.08) });
    const hlMat = new THREE.MeshBasicMaterial({ color: new THREE.Color(2.5, 2.45, 2.2) });
    const drlMat = new THREE.MeshBasicMaterial({ color: new THREE.Color(2.2, 2.35, 2.6) });
    const revMat = new THREE.MeshBasicMaterial({ color: new THREE.Color(1.9, 1.95, 2.05) });

    for (const s of [-1, 1]) {
      // Contoured swept-back dark-bezel headlight pod (flush inside curved fender corners!)
      const hlGroup = new THREE.Group();
      hlGroup.position.set(s * 0.61, 0.64, 2.00);
      hlGroup.rotation.y = s * 0.42;
      hlGroup.rotation.x = -0.14;
      const hlHousing = new THREE.Mesh(new THREE.BoxGeometry(0.29, 0.115, 0.07), trimMat);
      const hlChromeBezel = new THREE.Mesh(new THREE.BoxGeometry(0.27, 0.095, 0.02), this.matChrome);
      hlChromeBezel.position.z = 0.028;
      const hlInner = new THREE.Mesh(new THREE.BoxGeometry(0.25, 0.082, 0.022), trimMat);
      hlInner.position.z = 0.032;
      const proj1 = new THREE.Mesh(new THREE.CylinderGeometry(0.036, 0.036, 0.035, 14), hlMat);
      proj1.rotation.x = Math.PI / 2;
      proj1.position.set(s * -0.048, 0.004, 0.042);
      const proj2 = new THREE.Mesh(new THREE.CylinderGeometry(0.028, 0.028, 0.035, 14), hlMat);
      proj2.rotation.x = Math.PI / 2;
      proj2.position.set(s * 0.046, 0.004, 0.042);
      const drlBar = new THREE.Mesh(new THREE.BoxGeometry(0.25, 0.015, 0.018), drlMat);
      drlBar.position.set(0, -0.042, 0.048);
      const hlTurn = new THREE.Mesh(new THREE.BoxGeometry(0.052, 0.022, 0.018), hazardMat);
      hlTurn.position.set(s * 0.095, 0.028, 0.046);
      hlGroup.add(hlHousing, hlChromeBezel, hlInner, proj1, proj2, drlBar, hlTurn);
      bodyGroup.add(hlGroup);

      // Recessed Bumper Fog Lamp Bezel + Chrome Ring + LED Fog Projector
      const fogPod = new THREE.Mesh(new THREE.BoxGeometry(0.22, 0.12, 0.06), trimMat);
      fogPod.position.set(s * 0.64, 0.36, 2.04);
      fogPod.rotation.y = s * 0.30;
      const fogRing = new THREE.Mesh(new THREE.TorusGeometry(0.040, 0.008, 6, 14), this.matChrome);
      fogRing.position.set(s * 0.65, 0.36, 2.075);
      fogRing.rotation.y = s * 0.30;
      const fogLamp = new THREE.Mesh(new THREE.CircleGeometry(0.034, 12), hlMat);
      fogLamp.position.set(s * 0.65, 0.36, 2.077);
      fogLamp.rotation.y = s * 0.30;
      bodyGroup.add(fogPod, fogRing, fogLamp);

      // Rich Ruby-Red 3D Wrap-Around Multi-Element LED Tail Light Cluster (ZERO cloudy box!)
      const tlGroup = new THREE.Group();
      tlGroup.position.set(s * 0.59, 0.80, -1.99);
      tlGroup.rotation.y = s * -0.26;
      const tlHousing = new THREE.Mesh(new THREE.BoxGeometry(0.37, 0.145, 0.075), trimMat);
      const tlRuby = new THREE.Mesh(new THREE.BoxGeometry(0.345, 0.125, 0.045), tailRubyMat);
      tlRuby.position.z = -0.024;
      const tlRedTop = new THREE.Mesh(new THREE.BoxGeometry(0.33, 0.038, 0.024), brakeMat);
      tlRedTop.position.set(0, 0.038, -0.044);
      const tlRedSide = new THREE.Mesh(new THREE.BoxGeometry(0.046, 0.115, 0.024), brakeMat);
      tlRedSide.position.set(s * 0.142, 0.0, -0.044);
      const tlAmber = new THREE.Mesh(new THREE.BoxGeometry(0.13, 0.028, 0.024), hazardMat);
      tlAmber.position.set(s * 0.03, -0.030, -0.044);
      const tlRev = new THREE.Mesh(new THREE.BoxGeometry(0.105, 0.028, 0.024), revMat);
      tlRev.position.set(s * -0.095, -0.030, -0.044);
      tlGroup.add(tlHousing, tlRuby, tlRedTop, tlRedSide, tlAmber, tlRev);
      bodyGroup.add(tlGroup);

      // Lower rear bumper red reflector
      const refl = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.030, 0.02), brakeMat);
      refl.position.set(s * 0.54, 0.40, -2.06);
      refl.rotation.y = s * -0.14;
      bodyGroup.add(refl);
    }

    // Recessed rear license cove + chrome trunk garnish strip + integrated lip spoiler + rear diffuser + exhaust
    const plateCove = new THREE.Mesh(new THREE.BoxGeometry(0.56, 0.15, 0.025), trimMat);
    plateCove.position.set(0, 0.65, -2.082);
    const trunkGarnish = new THREE.Mesh(new THREE.BoxGeometry(0.84, 0.028, 0.035), this.matChrome);
    trunkGarnish.position.set(0, 0.77, -2.06);
    const trunkLip = new THREE.Mesh(new THREE.BoxGeometry(1.34, 0.030, 0.095), blackPaint);
    trunkLip.position.set(0, 0.995, -1.92);
    trunkLip.rotation.x = 0.16;
    const rearDiff = new THREE.Mesh(new THREE.BoxGeometry(1.20, 0.11, 0.08), trimMat);
    rearDiff.position.set(0, 0.31, -2.04);
    const exhaustPipe = new THREE.Mesh(new THREE.CylinderGeometry(0.036, 0.040, 0.24, 12), this.matChrome);
    exhaustPipe.rotation.x = Math.PI / 2;
    exhaustPipe.position.set(-0.46, 0.28, -2.05);
    bodyGroup.add(plateCove, trunkGarnish, trunkLip, rearDiff, exhaustPipe);

    // =========================================================================
    // 4 SCULPTED WHEEL ARCHES + DETAILED 5-SPLIT-SPOKE ROTATING ALLOY WHEELS!
    // =========================================================================
    const wheels = [];
    const wheelR = 0.34;
    const wheelW = 0.22;
    const wheelCoords = [
      { x: -0.83, z: 1.28, side: -1 },
      { x:  0.83, z: 1.28, side:  1 },
      { x: -0.83, z: -1.24, side: -1 },
      { x:  0.83, z: -1.24, side:  1 }
    ];
    for (const wc of wheelCoords) {
      // Dark inner wheel well backing strictly BEHIND rotor so spokes stay 100% clear!
      const wellBack = new THREE.Mesh(
        new THREE.CylinderGeometry(wheelR + 0.06, wheelR + 0.06, 0.06, 18),
        trimMat
      );
      wellBack.rotation.z = Math.PI / 2;
      wellBack.position.set(wc.x - wc.side * (wheelW * 0.56), wheelR + 0.02, wc.z);
      bodyGroup.add(wellBack);

      // Sculpted rounded wheel-arch fender eyebrow
      const archLip = new THREE.Mesh(
        new THREE.TorusGeometry(wheelR + 0.055, 0.024, 8, 22, Math.PI * 1.06),
        blackPaint
      );
      archLip.rotation.y = Math.PI / 2;
      archLip.rotation.z = -0.03;
      archLip.position.set(wc.x + wc.side * 0.045, wheelR + 0.02, wc.z);
      bodyGroup.add(archLip);

      const { carrier, spinGroup } = createModernSedanWheel({
        radius: wheelR,
        width: wheelW,
        tireMat: this.matTire,
        alloyMat,
        darkAlloyMat,
        rotorMat,
        caliperMat,
        side: wc.side
      });
      carrier.position.set(wc.x, wheelR, wc.z);
      bodyGroup.add(carrier);
      wheels.push(spinGroup);
    }

    return { root, crashPivot, bodyGroup, lodDetail, wheels, brakeMat, hazardMat };
  }

  /**
   * Modern Indian City Public Transport Passenger Bus — Complete 3D Sculpted Redesign:
   * - True 3D sculpted aerodynamic low-floor coach body with rounded corners & smooth brow
   * - Real hollow greenhouse with curved panoramic front windshield, large transparent side
   *   passenger windows & rear windshield revealing FULL 3D INTERIOR:
   *   • Separate RHD Driver Cabin (dashboard, steering wheel, driver seat + safety partition)
   *   • Passenger Seating Area (6 rows of 2+2 contoured commuter seats, 5-seat rear bench,
   *     central aisle, yellow grab poles & overhead rails)
   * - Recessed curb-side glazed bi-fold passenger entry door cleanly ahead of front axle!
   * - Glowing amber LED destination display ("105 PANAJI ▸ BAGA BEACH"), bold dark front grille
   *   & contoured bumper, multi-element LED headlights/indicators/fog lamps, pantograph wipers & mirrors
   * - Detailed rear engine ventilation louver panels, ruby-red vertical multi-lens tail lights & twin exhaust
   * - Aerodynamic rooftop HVAC condenser pod, emergency escape hatch, roof markers & Goa Coastal Transit livery
   * - Rotating heavy-duty commercial steer front & dual-tire rear drive wheels (10-lug ventilated rims!)
   */
  _buildPearlTouristBus(variantIdx = 0) {
    const root = new THREE.Group();
    root.add(this._makeShadowPlane(3.10, 7.95));
    const crashPivot = new THREE.Group();
    root.add(crashPivot);
    const bodyGroup = new THREE.Group();
    crashPivot.add(bodyGroup);
    const lodDetail = new THREE.Group();
    bodyGroup.add(lodDetail);

    const busAccentColors = [0x0a6c86, 0x9f2830]; // Goa Coastal Teal Express / Goa Kadamba Crimson Express
    const accentHex = busAccentColors[variantIdx % busAccentColors.length];
    const pearlMat = new THREE.MeshPhysicalMaterial({
      color: 0xf4f7fb,
      metalness: 0.16,
      roughness: 0.20,
      clearcoat: 1.0,
      clearcoatRoughness: 0.07,
      envMapIntensity: 1.35
    });
    const tealAccentMat = new THREE.MeshPhysicalMaterial({
      color: accentHex,
      metalness: 0.25,
      roughness: 0.24,
      clearcoat: 0.9,
      envMapIntensity: 1.25
    });
    const saffronMat = new THREE.MeshStandardMaterial({ color: 0xf5841f, roughness: 0.35, metalness: 0.15 });
    const trimMat = new THREE.MeshStandardMaterial({ color: 0x171b22, roughness: 0.62, metalness: 0.16 });
    const darkIntMat = new THREE.MeshStandardMaterial({ color: 0x222730, roughness: 0.85 });
    const floorMat = new THREE.MeshStandardMaterial({ color: 0x323944, roughness: 0.90 });
    const seatBlueMat = new THREE.MeshStandardMaterial({ color: 0x185c8c, roughness: 0.78 });
    const seatBackMat = new THREE.MeshStandardMaterial({ color: 0x2a313c, roughness: 0.75 });
    const handRailMat = new THREE.MeshStandardMaterial({ color: 0xf5c424, metalness: 0.45, roughness: 0.28 });
    const rimMat = new THREE.MeshStandardMaterial({
      color: 0xd4dde8,
      metalness: 0.78,
      roughness: 0.26,
      envMapIntensity: 1.25
    });
    const hubMat = new THREE.MeshStandardMaterial({ color: 0x303742, metalness: 0.65, roughness: 0.38 });
    const grilleMat = new THREE.MeshStandardMaterial({
      map: getHoneycombGrilleTexture(),
      color: 0xffffff,
      roughness: 0.52,
      metalness: 0.22
    });
    const busGlass = new THREE.MeshPhysicalMaterial({
      color: 0x162b3b,
      transparent: true,
      opacity: 0.35,
      roughness: 0.04,
      metalness: 0.18,
      clearcoat: 1.0,
      clearcoatRoughness: 0.04,
      envMapIntensity: 1.55,
      side: THREE.DoubleSide,
      depthWrite: false
    });
    const frontGlass = new THREE.MeshPhysicalMaterial({
      color: 0x1a3040,
      transparent: true,
      opacity: 0.30,
      roughness: 0.04,
      metalness: 0.15,
      clearcoat: 1.0,
      envMapIntensity: 1.50,
      side: THREE.DoubleSide,
      depthWrite: false
    });
    const liverySideMat = new THREE.MeshPhysicalMaterial({
      map: getModernIndianBusLiveryTexture(),
      roughness: 0.26,
      metalness: 0.12,
      clearcoat: 0.85,
      clearcoatRoughness: 0.12
    });

    // =========================================================================
    // 1. SCULPTED LOWER BUS CHASSIS / SKIRT HULL (Front axle at z=+1.94 so entry door sits ahead!)
    // =========================================================================
    // [z, halfWBot, yBot, halfWMid, yMid, halfWSill, ySill]
    const lowerStations = [
      [ 3.64, 0.88, 0.42, 1.02, 0.72, 1.04, 1.20], // Recessed behind proud front grille & bumper!
      [ 3.52, 1.06, 0.38, 1.16, 0.72, 1.17, 1.24], // Rounded front corner wrap
      [ 2.66, 1.14, 0.36, 1.18, 0.74, 1.19, 1.26], // Behind entry door leading into front arch
      [ 2.34, 0.82, 0.48, 0.84, 0.86, 1.18, 1.26], // Front wheel well leading
      [ 1.94, 0.78, 0.56, 0.80, 0.92, 1.19, 1.26], // Front steer axle (deep open wheel well!)
      [ 1.54, 0.82, 0.48, 0.84, 0.86, 1.18, 1.26], // Front wheel well trailing
      [ 1.15, 1.15, 0.36, 1.19, 0.74, 1.19, 1.26], // Main lower luggage / passenger deck flank
      [-0.90, 1.15, 0.36, 1.19, 0.74, 1.19, 1.26], // Mid-rear flank
      [-1.38, 0.72, 0.52, 0.74, 0.88, 1.18, 1.26], // Rear dual wheel well leading
      [-1.78, 0.64, 0.58, 0.66, 0.94, 1.19, 1.26], // Rear dual drive axle (deep open wheel well!)
      [-2.18, 0.72, 0.52, 0.74, 0.88, 1.18, 1.26], // Rear dual wheel well trailing
      [-2.60, 1.14, 0.38, 1.18, 0.76, 1.19, 1.28], // Rear overhang engine bay
      [-3.48, 1.10, 0.42, 1.16, 0.80, 1.16, 1.32], // Rounded rear corner curve
      [-3.62, 0.90, 0.45, 1.04, 0.82, 1.04, 1.34]  // Recessed cleanly behind rear engine door!
    ];
    const lowerRings = lowerStations.map(([z, wB, yB, wM, yM, wS, yS]) => {
      const isInner = z < 3.45 && z > -3.45;
      const midTopY = isInner ? 0.58 : yS;
      return [
        [0, yB - 0.02, z],
        [wB, yB, z],
        [wM, yM, z],
        [wS, yS, z],
        [wS * 0.84, isInner ? 0.60 : yS + 0.02, z],
        [0, midTopY, z],
        [-wS * 0.84, isInner ? 0.60 : yS + 0.02, z],
        [-wS, yS, z],
        [-wM, yM, z],
        [-wB, yB, z]
      ];
    });
    const lowerBusMesh = new THREE.Mesh(createLoftedShellGeometry(lowerRings), pearlMat);
    lowerBusMesh.castShadow = true;
    lowerBusMesh.receiveShadow = true;
    bodyGroup.add(lowerBusMesh);

    // Sculpted Goa Coastal Transit Livery Side Panels (with centered typography between axles!)
    const addSideLiveryStrip = (s, zStart, zEnd, yBot, yTop) => {
      const len = zEnd - zStart;
      const h = yTop - yBot;
      const u0 = (zStart + 3.55) / 7.10;
      const u1 = (zEnd + 3.55) / 7.10;
      const geo = new THREE.PlaneGeometry(len, h);
      const uv = geo.attributes.uv;
      const ua = s > 0 ? (1 - u1) : u0;
      const ub = s > 0 ? (1 - u0) : u1;
      uv.setXY(0, ua, 1);
      uv.setXY(1, ub, 1);
      uv.setXY(2, ua, 0);
      uv.setXY(3, ub, 0);
      const panel = new THREE.Mesh(geo, liverySideMat);
      panel.position.set(s * 1.196, (yBot + yTop) * 0.5, (zStart + zEnd) * 0.5);
      panel.rotation.y = s > 0 ? Math.PI / 2 : -Math.PI / 2;
      bodyGroup.add(panel);
    };
    for (const s of [-1, 1]) {
      // Main center flank between front (z=1.94) & rear (z=-1.78) wheel arches
      addSideLiveryStrip(s, -1.20, 1.36, 0.40, 1.25);
      // Rear overhang engine-bay flank
      addSideLiveryStrip(s, -3.48, -2.36, 0.44, 1.28);
      // Upper fender brow strips cleanly above wheel arches
      addSideLiveryStrip(s, 1.36, 2.52, 1.06, 1.25);
      addSideLiveryStrip(s, -2.36, -1.20, 1.06, 1.26);
      // Front overhang cheek (driver side full; curb side skips recessed entry door!)
      if (s < 0) {
        addSideLiveryStrip(s, 2.52, 3.50, 0.42, 1.25);
      } else {
        addSideLiveryStrip(s, 3.36, 3.50, 0.42, 1.25);
      }
      // Subtle lower rub-rail
      const rubRail = new THREE.Mesh(new THREE.BoxGeometry(0.032, 0.045, 2.54), trimMat);
      rubRail.position.set(s * 1.198, 0.42, 0.08);
      bodyGroup.add(rubRail);
    }

    // =========================================================================
    // 2. FULL 3D INTERIOR: SEPARATE DRIVER CABIN + PASSENGER SEATING AREA!
    // =========================================================================
    const mainFloor = new THREE.Mesh(new THREE.BoxGeometry(2.14, 0.08, 6.90), floorMat);
    mainFloor.position.set(0, 0.62, 0.00);
    bodyGroup.add(mainFloor);

    // --- SEPARATE DRIVER CABIN (Indian RHD Front-Right: x < 0, z = +2.65..+3.50) ---
    const driverDash = new THREE.Mesh(new THREE.BoxGeometry(1.16, 0.36, 0.48), darkIntMat);
    driverDash.position.set(-0.46, 1.12, 3.26);
    const dashGaugeScreen = new THREE.Mesh(
      new THREE.PlaneGeometry(0.32, 0.14),
      new THREE.MeshBasicMaterial({ color: 0x38b6ff })
    );
    dashGaugeScreen.position.set(-0.56, 1.24, 3.01);
    dashGaugeScreen.rotation.y = Math.PI;
    // Large angled bus steering wheel & steering column
    const busSteer = new THREE.Group();
    busSteer.position.set(-0.56, 1.32, 2.96);
    busSteer.rotation.x = 0.68;
    const bRim = new THREE.Mesh(new THREE.TorusGeometry(0.22, 0.022, 8, 22), trimMat);
    const bHub = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.06, 0.04, 12), trimMat);
    bHub.rotation.x = Math.PI / 2;
    const bCol = new THREE.Mesh(new THREE.CylinderGeometry(0.036, 0.042, 0.44, 10), darkIntMat);
    bCol.rotation.x = Math.PI / 2;
    bCol.position.z = 0.22;
    busSteer.add(bRim, bHub, bCol);
    for (const a of [0, Math.PI, -Math.PI * 0.5]) {
      const sp = new THREE.Mesh(new THREE.BoxGeometry(0.19, 0.028, 0.02), trimMat);
      sp.position.set(Math.cos(a) * 0.095, Math.sin(a) * 0.095, 0);
      sp.rotation.z = a;
      busSteer.add(sp);
    }
    // Driver ergonomic seat
    const driverSeat = createContouredBucketSeat({ leatherMat: seatBackMat, frameMat: this.matChrome });
    driverSeat.scale.set(0.95, 0.98, 0.95);
    driverSeat.position.set(-0.56, 0.88, 2.62);
    const driverPedestal = new THREE.Mesh(new THREE.CylinderGeometry(0.12, 0.16, 0.26, 10), trimMat);
    driverPedestal.position.set(-0.56, 0.76, 2.62);
    // Driver Cabin Safety Partition Wall
    const partLower = new THREE.Mesh(new THREE.BoxGeometry(1.06, 0.82, 0.055), seatBackMat);
    partLower.position.set(-0.54, 1.06, 2.22);
    const partGlass = new THREE.Mesh(new THREE.BoxGeometry(1.02, 0.86, 0.025), frontGlass);
    partGlass.position.set(-0.54, 1.90, 2.22);
    const partSidePost = new THREE.Mesh(new THREE.CylinderGeometry(0.024, 0.024, 1.98, 8), handRailMat);
    partSidePost.position.set(-0.02, 1.62, 2.22);
    bodyGroup.add(driverDash, dashGaugeScreen, busSteer, driverSeat, driverPedestal, partLower, partGlass, partSidePost);

    // --- PASSENGER SEATING AREA (2+2 rows along central aisle + 5-seat rear bench!) ---
    const seatCushGeo = new THREE.BoxGeometry(0.76, 0.10, 0.42);
    const seatBackGeo = new THREE.BoxGeometry(0.76, 0.62, 0.08);
    const seatHeadGeo = new THREE.BoxGeometry(0.32, 0.16, 0.08);
    const seatLegGeo = new THREE.CylinderGeometry(0.022, 0.022, 0.44, 6);

    const rowZs = [1.72, 0.88, 0.04, -0.80, -1.64, -2.48];
    for (const rz of rowZs) {
      for (const sx of [-0.66, 0.66]) {
        if (sx > 0 && rz > 1.35) continue;
        const sg = new THREE.Group();
        sg.position.set(sx, 0.66, rz);
        const cush = new THREE.Mesh(seatCushGeo, seatBlueMat);
        cush.position.set(0, 0.42, 0);
        const back = new THREE.Mesh(seatBackGeo, seatBlueMat);
        back.position.set(0, 0.72, -0.18);
        back.rotation.x = -0.14;
        const backShell = new THREE.Mesh(new THREE.BoxGeometry(0.74, 0.58, 0.03), seatBackMat);
        backShell.position.set(0, 0.72, -0.22);
        backShell.rotation.x = -0.14;
        const leg1 = new THREE.Mesh(seatLegGeo, trimMat);
        leg1.position.set(-0.24, 0.21, 0);
        const leg2 = new THREE.Mesh(seatLegGeo, trimMat);
        leg2.position.set(0.24, 0.21, 0);
        const hr1 = new THREE.Mesh(seatHeadGeo, saffronMat);
        hr1.position.set(-0.19, 1.04, -0.22);
        const hr2 = new THREE.Mesh(seatHeadGeo, saffronMat);
        hr2.position.set(0.19, 1.04, -0.22);
        sg.add(cush, back, backShell, leg1, leg2, hr1, hr2);
        lodDetail.add(sg);
      }
    }
    // 5-Seat Rear Passenger Bench
    const rearBenchCush = new THREE.Mesh(new THREE.BoxGeometry(2.04, 0.14, 0.46), seatBlueMat);
    rearBenchCush.position.set(0, 1.12, -3.16);
    const rearBenchBack = new THREE.Mesh(new THREE.BoxGeometry(2.04, 0.66, 0.10), seatBlueMat);
    rearBenchBack.position.set(0, 1.48, -3.36);
    rearBenchBack.rotation.x = -0.12;
    lodDetail.add(rearBenchCush, rearBenchBack);

    // Yellow Overhead Passenger Grab Rails + Vertical Stanchion Poles
    for (const gx of [-0.36, 0.36]) {
      const topRail = new THREE.Mesh(new THREE.CylinderGeometry(0.018, 0.018, 5.1, 8), handRailMat);
      topRail.rotation.x = Math.PI / 2;
      topRail.position.set(gx, 2.38, -0.35);
      lodDetail.add(topRail);
      for (const pz of [1.42, -0.35, -2.15]) {
        const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.018, 0.018, 1.80, 8), handRailMat);
        pole.position.set(gx, 1.54, pz);
        lodDetail.add(pole);
      }
    }

    // =========================================================================
    // 3. RECESSED PASSENGER ENTRY DOOR (Curb Side +X, z = +2.62..+3.36 — AHEAD OF FRONT WHEEL!)
    // =========================================================================
    const doorStep1 = new THREE.Mesh(new THREE.BoxGeometry(0.46, 0.05, 0.72), rimMat);
    doorStep1.position.set(0.96, 0.44, 2.99);
    const doorStep2 = new THREE.Mesh(new THREE.BoxGeometry(0.46, 0.05, 0.72), rimMat);
    doorStep2.position.set(0.76, 0.56, 2.99);
    for (const dz of [2.80, 3.17]) {
      const dFrameTop = new THREE.Mesh(new THREE.BoxGeometry(0.05, 0.14, 0.34), trimMat);
      dFrameTop.position.set(1.165, 2.40, dz);
      const dFrameBot = new THREE.Mesh(new THREE.BoxGeometry(0.05, 0.44, 0.34), tealAccentMat);
      dFrameBot.position.set(1.165, 0.68, dz);
      const dFrameMid = new THREE.Mesh(new THREE.BoxGeometry(0.055, 0.07, 0.34), trimMat);
      dFrameMid.position.set(1.165, 1.24, dz);
      const dGlassUpper = new THREE.Mesh(new THREE.PlaneGeometry(0.28, 1.06), busGlass);
      dGlassUpper.position.set(1.17, 1.81, dz);
      dGlassUpper.rotation.y = Math.PI / 2;
      const dGlassLower = new THREE.Mesh(new THREE.PlaneGeometry(0.28, 0.32), busGlass);
      dGlassLower.position.set(1.17, 1.04, dz);
      dGlassLower.rotation.y = Math.PI / 2;
      bodyGroup.add(dFrameTop, dFrameBot, dFrameMid, dGlassUpper, dGlassLower);
    }
    const doorSeal = new THREE.Mesh(new THREE.BoxGeometry(0.055, 2.02, 0.036), trimMat);
    doorSeal.position.set(1.18, 1.46, 2.985);
    const doorGrab = new THREE.Mesh(new THREE.CylinderGeometry(0.018, 0.018, 1.15, 8), handRailMat);
    doorGrab.position.set(1.06, 1.32, 2.66);
    bodyGroup.add(doorStep1, doorStep2, doorSeal, doorGrab);

    // =========================================================================
    // 4. SCULPTED 3D ROOF CROWN, ROUNDED CORNER PILLARS & PANORAMIC GLASS!
    // =========================================================================
    const bRoofZ = [-3.64, -3.42, -2.20, 0.0, 2.20, 3.32, 3.56];
    const bRoofW = [1.00, 1.13, 1.16, 1.16, 1.16, 1.12, 0.98];
    const bRoofEdgeY = [2.60, 2.66, 2.68, 2.68, 2.68, 2.64, 2.54];
    const bRoofCrownY = [2.68, 2.80, 2.85, 2.86, 2.85, 2.78, 2.62];
    const busRoofRows = bRoofZ.map((z, i) => {
      const w = bRoofW[i], ye = bRoofEdgeY[i], yc = bRoofCrownY[i];
      return [
        [-w, ye, z],
        [-w * 0.62, ye + (yc - ye) * 0.72, z],
        [0, yc, z],
        [w * 0.62, ye + (yc - ye) * 0.72, z],
        [w, ye, z]
      ];
    });
    const busRoofMat = pearlMat.clone();
    busRoofMat.side = THREE.DoubleSide;
    const busRoof = new THREE.Mesh(createCurvedPanelGeometry(busRoofRows), busRoofMat);
    busRoof.castShadow = true;
    bodyGroup.add(busRoof);

    // Rounded aerodynamic front brow + LED destination display + rounded rear header
    const frontBrow = new THREE.Mesh(new THREE.BoxGeometry(2.04, 0.34, 0.24), pearlMat);
    frontBrow.position.set(0, 2.48, 3.46);
    frontBrow.rotation.x = -0.14;
    const destMask = new THREE.Mesh(new THREE.BoxGeometry(1.66, 0.26, 0.06), trimMat);
    destMask.position.set(0, 2.47, 3.57);
    destMask.rotation.x = -0.14;
    const destTex = getBusDestinationBoardTexture('105', 'PANAJI  ▸  BAGA BEACH');
    const destScreen = new THREE.Mesh(
      new THREE.PlaneGeometry(1.54, 0.22),
      new THREE.MeshBasicMaterial({ map: destTex })
    );
    destScreen.position.set(0, 2.47, 3.605);
    destScreen.rotation.x = -0.14;
    const rearHeader = new THREE.Mesh(new THREE.BoxGeometry(2.04, 0.24, 0.18), pearlMat);
    rearHeader.position.set(0, 2.54, -3.54);
    bodyGroup.add(frontBrow, destMask, destScreen, rearHeader);

    // Smooth Rounded Front & Rear Corner Columns (eliminating boxy corner edges!)
    const addBusPillar = (x, z, h, yMid, wX, wZ, mat, tiltX = 0) => {
      const m = new THREE.Mesh(new THREE.BoxGeometry(wX, h, wZ), mat);
      m.position.set(x, yMid, z);
      m.rotation.x = tiltX;
      m.castShadow = true;
      bodyGroup.add(m);
    };
    const sidePillarZs = [2.58, 1.44, 0.30, -0.84, -1.98, -3.12];
    for (const s of [-1, 1]) {
      // Smooth rounded vertical front A-pillar column (swept slightly back)
      const fCol = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.12, 1.44, 12), pearlMat);
      fCol.position.set(s * 1.07, 1.92, 3.49);
      fCol.rotation.x = -0.09;
      fCol.castShadow = true;
      // Smooth rounded vertical rear D-pillar column
      const rCol = new THREE.Mesh(new THREE.CylinderGeometry(0.12, 0.13, 1.46, 12), pearlMat);
      rCol.position.set(s * 1.07, 1.96, -3.52);
      rCol.rotation.x = 0.04;
      rCol.castShadow = true;
      // Rounded upper roof side cant rail (smooth Capsule/Cylinder edge!)
      const cantCyl = new THREE.Mesh(new THREE.CylinderGeometry(0.095, 0.095, 6.96, 10), pearlMat);
      cantCyl.rotation.x = Math.PI / 2;
      cantCyl.position.set(s * 1.09, 2.57, -0.03);
      bodyGroup.add(fCol, rCol, cantCyl);

      // Gloss-black side window upper & lower trim channels
      const winTopTrim = new THREE.Mesh(new THREE.BoxGeometry(0.05, 0.055, 6.62), trimMat);
      winTopTrim.position.set(s * 1.175, 2.44, -0.16);
      const winBotTrim = new THREE.Mesh(new THREE.BoxGeometry(0.05, 0.055, 5.96), trimMat);
      winBotTrim.position.set(s * 1.178, 1.26, -0.48);
      bodyGroup.add(winTopTrim, winBotTrim);

      for (const pz of sidePillarZs) {
        addBusPillar(s * 1.155, pz, 1.18, 1.86, 0.075, 0.10, trimMat);
      }

      // Large Transparent Side Passenger Windows
      const zFrontGlass = s > 0 ? 2.58 : 3.42;
      const sideWinLen = zFrontGlass - (-3.40);
      const sideWin = new THREE.Mesh(new THREE.PlaneGeometry(sideWinLen, 1.14), busGlass);
      sideWin.position.set(s * 1.172, 1.85, (zFrontGlass - 3.40) * 0.5);
      sideWin.rotation.y = s > 0 ? Math.PI / 2 : -Math.PI / 2;
      bodyGroup.add(sideWin);
    }

    // Curved Panoramic Transparent Front Windshield
    const bfwRows = [
      [[1.02, 1.24, 3.60], [0.54, 1.24, 3.69], [0, 1.24, 3.72], [-0.54, 1.24, 3.69], [-1.02, 1.24, 3.60]],
      [[1.01, 1.82, 3.54], [0.53, 1.82, 3.62], [0, 1.82, 3.65], [-0.53, 1.82, 3.62], [-1.01, 1.82, 3.54]],
      [[1.00, 2.38, 3.47], [0.52, 2.38, 3.54], [0, 2.38, 3.57], [-0.52, 2.38, 3.54], [-1.00, 2.38, 3.47]]
    ];
    bodyGroup.add(new THREE.Mesh(createCurvedPanelGeometry(bfwRows), frontGlass));

    // Framed Transparent Rear Windshield
    const rearWinCut = new THREE.Mesh(new THREE.PlaneGeometry(1.78, 0.78), busGlass);
    rearWinCut.position.set(0, 2.02, -3.62);
    rearWinCut.rotation.y = Math.PI;
    const rTopBar = new THREE.Mesh(new THREE.BoxGeometry(1.94, 0.08, 0.10), trimMat);
    rTopBar.position.set(0, 2.44, -3.58);
    const rBotBar = new THREE.Mesh(new THREE.BoxGeometry(1.94, 0.08, 0.10), trimMat);
    rBotBar.position.set(0, 1.56, -3.60);
    bodyGroup.add(rTopBar, rBotBar, rearWinCut);
    for (const s of [-1, 1]) {
      const rSideBar = new THREE.Mesh(new THREE.BoxGeometry(0.09, 0.92, 0.10), trimMat);
      rSideBar.position.set(s * 0.93, 2.00, -3.59);
      bodyGroup.add(rSideBar);
    }

    // =========================================================================
    // 5. PROUD DETAILED FRONT FASCIA (Teal Mask, Dark Grille, Bumper, Headlights, Mirrors)
    // =========================================================================
    // Positioned cleanly proud of hull cap (z=3.67) so ZERO white mesh pokes through!
    const frontTealMask = new THREE.Mesh(new THREE.BoxGeometry(1.94, 0.42, 0.10), tealAccentMat);
    frontTealMask.position.set(0, 0.96, 3.68);
    const frontGrilleBezel = new THREE.Mesh(new THREE.BoxGeometry(1.26, 0.29, 0.06), trimMat);
    frontGrilleBezel.position.set(0, 0.96, 3.72);
    const frontGrille = new THREE.Mesh(new THREE.BoxGeometry(1.18, 0.24, 0.04), grilleMat);
    frontGrille.position.set(0, 0.96, 3.74);
    for (const gy of [-0.075, 0, 0.075]) {
      const slat = new THREE.Mesh(new THREE.BoxGeometry(1.16, 0.022, 0.04), this.matChrome);
      slat.position.set(0, 0.96 + gy, 3.755);
      bodyGroup.add(slat);
    }
    const busEmblem = new THREE.Mesh(new THREE.CylinderGeometry(0.070, 0.070, 0.028, 18), this.matChrome);
    busEmblem.rotation.x = Math.PI / 2;
    busEmblem.position.set(0, 0.96, 3.775);

    // Sculpted wrap-around front bumper with dark corner guards & lower air dam
    const frontBumper = new THREE.Mesh(new THREE.BoxGeometry(2.14, 0.25, 0.18), pearlMat);
    frontBumper.position.set(0, 0.54, 3.69);
    const frontAirDam = new THREE.Mesh(new THREE.BoxGeometry(1.28, 0.15, 0.06), grilleMat);
    frontAirDam.position.set(0, 0.51, 3.765);
    const frontChromeLip = new THREE.Mesh(new THREE.BoxGeometry(2.06, 0.035, 0.08), this.matChrome);
    frontChromeLip.position.set(0, 0.68, 3.75);
    for (const s of [-1, 1]) {
      const fCorner = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.11, 0.25, 10), trimMat);
      fCorner.position.set(s * 1.07, 0.54, 3.67);
      bodyGroup.add(fCorner);
    }
    bodyGroup.add(frontTealMask, frontGrilleBezel, frontGrille, busEmblem, frontBumper, frontAirDam, frontChromeLip);

    // Commercial yellow front & rear bus plates ("GA 03 G 1961")
    const busPlateMat = new THREE.MeshStandardMaterial({
      map: getCommercialPlateTexture('GA 03 G 1961', '#f6c21c', '#111318'),
      roughness: 0.34
    });
    const bfPlate = new THREE.Mesh(new THREE.BoxGeometry(0.52, 0.12, 0.024), busPlateMat);
    bfPlate.position.set(0, 0.55, 3.805);
    const brPlate = new THREE.Mesh(new THREE.BoxGeometry(0.52, 0.12, 0.024), busPlateMat);
    brPlate.position.set(0, 0.72, -3.775);
    brPlate.rotation.y = Math.PI;
    bodyGroup.add(bfPlate, brPlate);

    // Dual Heavy-Duty Pantograph Front Windshield Wipers
    for (const wx of [-0.46, 0.42]) {
      const arm = new THREE.Mesh(new THREE.BoxGeometry(0.68, 0.022, 0.022), trimMat);
      arm.position.set(wx, 1.34, 3.72);
      arm.rotation.z = wx < 0 ? 0.14 : -0.14;
      const blade = new THREE.Mesh(new THREE.BoxGeometry(0.58, 0.014, 0.016), trimMat);
      blade.position.set(wx + (wx < 0 ? -0.08 : 0.08), 1.38, 3.73);
      blade.rotation.z = wx < 0 ? 0.14 : -0.14;
      bodyGroup.add(arm, blade);
    }

    // Swept-Forward Commercial Coach Side Mirrors (connected cleanly to A-pillar & mirror head!)
    for (const s of [-1, 1]) {
      const armCurve = new THREE.CatmullRomCurve3([
        new THREE.Vector3(s * 1.07, 2.34, 3.44),
        new THREE.Vector3(s * 1.24, 2.38, 3.66),
        new THREE.Vector3(s * 1.31, 2.24, 3.76)
      ]);
      const arm = new THREE.Mesh(new THREE.TubeGeometry(armCurve, 10, 0.024, 8, false), pearlMat);
      const braceCurve = new THREE.LineCurve3(
        new THREE.Vector3(s * 1.12, 2.02, 3.52),
        new THREE.Vector3(s * 1.29, 1.94, 3.74)
      );
      const brace = new THREE.Mesh(new THREE.TubeGeometry(braceCurve, 4, 0.015, 6, false), trimMat);
      const mHead = new THREE.Mesh(new THREE.BoxGeometry(0.11, 0.44, 0.16), trimMat);
      mHead.position.set(s * 1.31, 2.04, 3.76);
      const mFace = new THREE.Mesh(new THREE.PlaneGeometry(0.12, 0.38), this.matChrome);
      mFace.position.set(s * 1.31, 2.04, 3.675);
      mFace.rotation.y = Math.PI;
      bodyGroup.add(arm, brace, mHead, mFace);
    }

    // =========================================================================
    // 6. PROUD REAR ENGINE BAY VENTILATION LOUVERS, BUMPER & MULTI-LENS LIGHTS
    // =========================================================================
    const engineDoor = new THREE.Mesh(new THREE.BoxGeometry(1.76, 0.88, 0.10), tealAccentMat);
    engineDoor.position.set(0, 1.08, -3.66);
    bodyGroup.add(engineDoor);
    // Recessed dark ventilation grille + 6 crisp 3D horizontal louver slats (ZERO hull clip!)
    const rearVentBg = new THREE.Mesh(new THREE.BoxGeometry(1.46, 0.48, 0.06), grilleMat);
    rearVentBg.position.set(0, 1.16, -3.705);
    bodyGroup.add(rearVentBg);
    for (let i = 0; i < 6; i++) {
      const slat = new THREE.Mesh(new THREE.BoxGeometry(1.42, 0.026, 0.055), pearlMat);
      slat.position.set(0, 0.97 + i * 0.074, -3.735);
      slat.rotation.x = 0.35;
      bodyGroup.add(slat);
    }
    // Side rear engine intake louvers (on both rear flanks behind rear wheels)
    for (const s of [-1, 1]) {
      const sideVentBg = new THREE.Mesh(new THREE.BoxGeometry(0.04, 0.42, 0.72), grilleMat);
      sideVentBg.position.set(s * 1.185, 0.94, -2.96);
      bodyGroup.add(sideVentBg);
      for (let k = 0; k < 5; k++) {
        const sLouver = new THREE.Mesh(new THREE.BoxGeometry(0.045, 0.024, 0.68), pearlMat);
        sLouver.position.set(s * 1.196, 0.78 + k * 0.078, -2.96);
        bodyGroup.add(sLouver);
      }
    }
    // Sculpted rear bumper with dark corner guards + twin chrome exhaust pipes
    const rearBumper = new THREE.Mesh(new THREE.BoxGeometry(2.14, 0.24, 0.16), pearlMat);
    rearBumper.position.set(0, 0.56, -3.68);
    for (const s of [-1, 1]) {
      const rCorner = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.11, 0.24, 10), trimMat);
      rCorner.position.set(s * 1.07, 0.56, -3.66);
      bodyGroup.add(rCorner);
    }
    for (const ex of [-0.68, -0.54]) {
      const pipe = new THREE.Mesh(new THREE.CylinderGeometry(0.042, 0.046, 0.26, 10), this.matChrome);
      pipe.rotation.x = Math.PI / 2;
      pipe.position.set(ex, 0.40, -3.72);
      bodyGroup.add(pipe);
    }
    bodyGroup.add(rearBumper);

    // Bold Dark-Bezel LED Headlights + Rich Ruby-Red Multi-Lens Vertical Tail Lights!
    const brakeMat = new THREE.MeshBasicMaterial({ color: new THREE.Color(1.65, 0.08, 0.06) });
    const hazardMat = new THREE.MeshBasicMaterial({ color: new THREE.Color(1.85, 0.90, 0.08) });
    const hlMat = new THREE.MeshBasicMaterial({ color: new THREE.Color(2.5, 2.45, 2.15) });
    const drlMat = new THREE.MeshBasicMaterial({ color: new THREE.Color(2.2, 2.35, 2.6) });
    const revMat = new THREE.MeshBasicMaterial({ color: new THREE.Color(1.9, 1.95, 2.05) });

    for (const s of [-1, 1]) {
      // Bold Front Headlight + Indicator Cluster (proud of fascia!)
      const fhl = new THREE.Group();
      fhl.position.set(s * 0.84, 0.90, 3.71);
      fhl.rotation.y = s * 0.16;
      const fhBg = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.18, 0.08), trimMat);
      const fhProj1 = new THREE.Mesh(new THREE.CylinderGeometry(0.050, 0.050, 0.04, 14), hlMat);
      fhProj1.rotation.x = Math.PI / 2;
      fhProj1.position.set(s * -0.08, 0.01, 0.036);
      const fhProj2 = new THREE.Mesh(new THREE.CylinderGeometry(0.040, 0.040, 0.04, 14), hlMat);
      fhProj2.rotation.x = Math.PI / 2;
      fhProj2.position.set(s * 0.03, 0.01, 0.036);
      const fhInd = new THREE.Mesh(new THREE.BoxGeometry(0.075, 0.115, 0.032), hazardMat);
      fhInd.position.set(s * 0.145, 0.01, 0.038);
      const fhDrl = new THREE.Mesh(new THREE.BoxGeometry(0.37, 0.022, 0.022), drlMat);
      fhDrl.position.set(0, -0.064, 0.045);
      fhl.add(fhBg, fhProj1, fhProj2, fhInd, fhDrl);
      bodyGroup.add(fhl);

      // Lower bumper LED fog light in dark recess
      const bFogRing = new THREE.Mesh(new THREE.TorusGeometry(0.054, 0.010, 6, 14), trimMat);
      bFogRing.position.set(s * 0.84, 0.54, 3.782);
      const bFog = new THREE.Mesh(new THREE.CircleGeometry(0.048, 12), hlMat);
      bFog.position.set(s * 0.84, 0.54, 3.785);
      bodyGroup.add(bFogRing, bFog);

      // Vibrant Vertical Stacked Multi-Lens Tail Light Cluster (ZERO cloudy washout!)
      const rtl = new THREE.Group();
      rtl.position.set(s * 0.96, 1.08, -3.70);
      rtl.rotation.y = s * -0.12;
      const rtBg = new THREE.Mesh(new THREE.BoxGeometry(0.22, 0.54, 0.075), trimMat);
      const rtBrake = new THREE.Mesh(new THREE.BoxGeometry(0.165, 0.185, 0.035), brakeMat);
      rtBrake.position.set(0, 0.14, -0.036);
      const rtTurn = new THREE.Mesh(new THREE.BoxGeometry(0.165, 0.12, 0.035), hazardMat);
      rtTurn.position.set(0, -0.03, -0.036);
      const rtRev = new THREE.Mesh(new THREE.BoxGeometry(0.165, 0.10, 0.035), revMat);
      rtRev.position.set(0, -0.17, -0.036);
      rtl.add(rtBg, rtBrake, rtTurn, rtRev);
      bodyGroup.add(rtl);

      // Roof front amber & rear red clearance marker lamps
      const fMk = new THREE.Mesh(new THREE.SphereGeometry(0.046, 8, 6), hazardMat);
      fMk.position.set(s * 0.94, 2.66, 3.42);
      const rMk = new THREE.Mesh(new THREE.SphereGeometry(0.046, 8, 6), brakeMat);
      rMk.position.set(s * 0.96, 2.64, -3.54);
      bodyGroup.add(fMk, rMk);
    }
    // Rear high-mount central LED 3rd brake bar
    const hiBrake = new THREE.Mesh(new THREE.BoxGeometry(0.64, 0.052, 0.04), brakeMat);
    hiBrake.position.set(0, 2.55, -3.635);
    bodyGroup.add(hiBrake);

    // =========================================================================
    // 7. ROOF DETAILS (Sculpted HVAC Condenser Pod, Emergency Hatch & Antenna)
    // =========================================================================
    const hvacShape = new THREE.Shape();
    hvacShape.moveTo(-1.45, 0);
    hvacShape.lineTo(1.45, 0);
    hvacShape.quadraticCurveTo(1.62, 0.04, 1.38, 0.24);
    hvacShape.lineTo(-1.32, 0.24);
    hvacShape.quadraticCurveTo(-1.58, 0.16, -1.45, 0);
    const hvacGeo = new THREE.ExtrudeGeometry(hvacShape, {
      depth: 1.44,
      bevelEnabled: true,
      bevelThickness: 0.05,
      bevelSize: 0.04,
      bevelSegments: 3
    });
    hvacGeo.translate(0, 0, -0.72);
    hvacGeo.rotateY(-Math.PI / 2);
    const hvacPod = new THREE.Mesh(hvacGeo, pearlMat);
    hvacPod.position.set(0, 2.83, -0.20);
    hvacPod.castShadow = true;
    bodyGroup.add(hvacPod);
    for (const fz of [-0.95, -0.20, 0.55]) {
      const fanGrille = new THREE.Mesh(new THREE.CylinderGeometry(0.28, 0.28, 0.03, 18), grilleMat);
      fanGrille.position.set(0, 3.095, fz);
      bodyGroup.add(fanGrille);
    }
    for (const s of [-1, 1]) {
      const sideHvac = new THREE.Mesh(new THREE.BoxGeometry(0.05, 0.12, 2.24), tealAccentMat);
      sideHvac.position.set(s * 0.76, 2.95, -0.20);
      bodyGroup.add(sideHvac);
    }
    const roofHatch = new THREE.Mesh(new THREE.BoxGeometry(0.76, 0.06, 0.68), pearlMat);
    roofHatch.position.set(0, 2.88, 2.08);
    const antenna = new THREE.Mesh(new THREE.ConeGeometry(0.045, 0.16, 4), trimMat);
    antenna.position.set(0, 2.92, 2.92);
    antenna.rotation.x = -0.35;
    bodyGroup.add(roofHatch, antenna);

    // =========================================================================
    // 8. SCULPTED WHEEL ARCHES + HEAVY-DUTY ROTATING COMMERCIAL WHEELS!
    // =========================================================================
    const wheels = [];
    const wheelR = 0.48;
    const wheelConfigs = [
      { x: -1.03, z: 1.94, side: -1, dual: false, w: 0.29 },
      { x:  1.03, z: 1.94, side:  1, dual: false, w: 0.29 },
      { x: -0.90, z: -1.78, side: -1, dual: true,  w: 0.25 },
      { x:  0.90, z: -1.78, side:  1, dual: true,  w: 0.25 }
    ];
    for (const wc of wheelConfigs) {
      const wellBack = new THREE.Mesh(
        new THREE.CylinderGeometry(wheelR + 0.08, wheelR + 0.08, 0.08, 20),
        trimMat
      );
      wellBack.rotation.z = Math.PI / 2;
      wellBack.position.set(wc.x - wc.side * (wc.dual ? 0.34 : 0.18), wheelR + 0.04, wc.z);
      bodyGroup.add(wellBack);

      const archX = wc.side * 1.185;
      const arch = new THREE.Mesh(
        new THREE.TorusGeometry(wheelR + 0.075, 0.032, 8, 24, Math.PI * 1.04),
        trimMat
      );
      arch.rotation.y = Math.PI / 2;
      arch.rotation.z = -0.02;
      arch.position.set(archX, wheelR + 0.02, wc.z);
      bodyGroup.add(arch);

      const mudflap = new THREE.Mesh(new THREE.BoxGeometry(wc.dual ? 0.50 : 0.30, 0.34, 0.025), trimMat);
      mudflap.position.set(wc.side * (wc.dual ? 0.90 : 1.02), 0.26, wc.z - wheelR - 0.08);
      bodyGroup.add(mudflap);

      const { carrier, spinGroup } = createCommercialBusWheel({
        radius: wheelR,
        width: wc.w,
        dual: wc.dual,
        tireMat: this.matTire,
        rimMat,
        hubMat,
        lugMat: trimMat,
        side: wc.side
      });
      carrier.position.set(wc.x, wheelR, wc.z);
      bodyGroup.add(carrier);
      wheels.push(spinGroup);
    }

    return { root, crashPivot, bodyGroup, lodDetail, wheels, brakeMat, hazardMat };
  }

  /**
   * Standardized Classic Vintage Vespa Traffic Scooter (reuses the EXACT approved
   * player Classic Vintage Vespa 3D geometry with coastal paint variations + articulated
   * helmeted rider for Accident Mode collapse physics — ZERO old low-detail scooters!)
   */
  _buildSculptedRentalScooter(colorIdx, helmetIdx) {
    const root = new THREE.Group();
    const crashPivot = new THREE.Group();
    root.add(crashPivot);
    const bodyGroup = new THREE.Group();
    crashPivot.add(bodyGroup);

    const bodyHex = colorIdx === 0 ? 0x89b9d1 : PALETTE.scooterColors[colorIdx % PALETTE.scooterColors.length];
    const helmetHex = PALETTE.helmetColors[helmetIdx % PALETTE.helmetColors.length];
    const skinHex = PALETTE.skinTones[(colorIdx + helmetIdx) % PALETTE.skinTones.length];
    const shirtHex = PALETTE.scooterColors[(colorIdx + 3) % PALETTE.scooterColors.length];

    let wheels = [];
    let brakeMat = new THREE.MeshBasicMaterial({ color: new THREE.Color(0.9, 0.1, 0.08) });

    // Reuse the EXACT approved Classic Vintage Vespa model from GoaPlayerVehicle!
    const clonedVespa = this.playerVehicle
      ? this.playerVehicle.createStandardizedClone('vespa', { colorHex: bodyHex })
      : null;

    if (clonedVespa) {
      bodyGroup.add(clonedVespa.group);
      wheels = clonedVespa.wheels;
      brakeMat = clonedVespa.brakeMat;
    } else {
      // Safety fallback if instantiated standalone without playerVehicle
      root.add(this._makeShadowPlane(1.1, 2.2));
    }

    const helmetMat = new THREE.MeshPhysicalMaterial({ color: helmetHex, roughness: 0.26, metalness: 0.25, clearcoat: 1.0 });
    const visorMat = new THREE.MeshPhysicalMaterial({ color: 0x0d1522, roughness: 0.06, metalness: 0.65, clearcoat: 1.0 });

    // Separate articulated AI rider group seated naturally on the Vespa saddle (collapses on accident!)
    const riderGroup = new THREE.Group();
    const shirtMat = new THREE.MeshStandardMaterial({ color: shirtHex, roughness: 0.75 });
    const pantsMat = new THREE.MeshStandardMaterial({ color: 0x2c3442, roughness: 0.78 });
    const shoeMat = new THREE.MeshStandardMaterial({ color: 0xd6d2c8, roughness: 0.8 });
    const torso = new THREE.Mesh(new THREE.CylinderGeometry(0.145, 0.12, 0.46, 10), shirtMat);
    torso.scale.set(1.05, 1.0, 0.68);
    torso.position.set(0, 1.18, -0.26);
    torso.rotation.x = 0.16;
    for (const s of [-1, 1]) {
      const arm = new THREE.Mesh(new THREE.CapsuleGeometry(0.042, 0.46, 4, 8), shirtMat);
      arm.position.set(s * 0.22, 1.16, 0.09);
      arm.rotation.x = Math.PI * 0.44;
      arm.rotation.z = s * 0.16;
      const thigh = new THREE.Mesh(new THREE.CapsuleGeometry(0.058, 0.34, 4, 8), pantsMat);
      thigh.position.set(s * 0.14, 0.74, -0.06);
      thigh.rotation.x = Math.PI * 0.42;
      const shin = new THREE.Mesh(new THREE.CapsuleGeometry(0.046, 0.34, 4, 8), pantsMat);
      shin.position.set(s * 0.14, 0.48, 0.08);
      shin.rotation.x = -0.10;
      const shoe = new THREE.Mesh(new THREE.BoxGeometry(0.09, 0.06, 0.18), shoeMat);
      shoe.position.set(s * 0.14, 0.32, 0.12);
      riderGroup.add(arm, thigh, shin, shoe);
    }
    const face = new THREE.Mesh(
      new THREE.SphereGeometry(0.105, 10, 8),
      new THREE.MeshStandardMaterial({ color: skinHex, roughness: 0.6 })
    );
    face.scale.set(0.86, 1.06, 0.94);
    face.position.set(0, 1.56, -0.22);
    const helmet = new THREE.Mesh(
      new THREE.SphereGeometry(0.132, 12, 10, 0, Math.PI * 2, 0, Math.PI * 0.64),
      helmetMat
    );
    helmet.rotation.x = -0.32;
    helmet.position.set(0, 1.58, -0.23);
    const visor = new THREE.Mesh(
      new THREE.CylinderGeometry(0.135, 0.135, 0.068, 12, 1, true, -Math.PI * 0.34, Math.PI * 0.68),
      visorMat
    );
    visor.position.set(0, 1.585, -0.215);
    riderGroup.add(torso, face, helmet, visor);
    root.add(riderGroup);

    return { root, crashPivot, bodyGroup, riderGroup, wheels, brakeMat };
  }

  _placeOnRoad(v) {
    const tClamped = v.road.closed ? ((v.t % 1) + 1) % 1 : THREE.MathUtils.clamp(v.t, 0.02, 0.98);
    const pt = v.road.curve.getPointAt(tClamped);
    const tan = v.road.curve.getTangentAt(tClamped).normalize();
    const right = new THREE.Vector3(-tan.z, 0, tan.x).normalize();

    v.position.set(pt.x + right.x * v.lane, pt.y + 0.05, pt.z + right.z * v.lane);
    v.yaw = Math.atan2(tan.x * v.dir, tan.z * v.dir);
    v.root.position.copy(v.position);
    v.root.rotation.y = v.yaw;
  }

  setVisible(visible) {
    this.group.visible = visible;
  }

  setAccidentMode(enabled) {
    this.accidentMode = Boolean(enabled);
    for (const v of this.vehicles) {
      if (v.accidentOnly) v.root.visible = this.accidentMode;
      // Reset any prior crash state cleanly when starting a fresh mode
      v.crashed = false;
      v.crashTimer = 0;
      v.crashPivot.rotation.set(0, 0, 0);
      v.crashPivot.position.set(0, 0, 0);
      if (v.riderGroup) {
        v.riderGroup.position.set(0, 0, 0);
        v.riderGroup.rotation.set(0, 0, 0);
      }
      this._placeOnRoad(v);
    }
  }

  _updateParticles(dt) {
    for (let i = 0; i < this.sparks.length; i++) {
      const s = this.sparks[i];
      if (s.life > 0) {
        s.life -= dt;
        if (s.life <= 0) {
          s.mesh.visible = false;
        } else {
          s.vy -= 14 * dt;
          s.mesh.position.x += s.vx * dt;
          s.mesh.position.y = Math.max(0.1, s.mesh.position.y + s.vy * dt);
          s.mesh.position.z += s.vz * dt;
          s.mesh.rotation.x += 12 * dt;
          s.mesh.rotation.y += 9 * dt;
        }
      }
    }
    for (let i = 0; i < this.crashSmoke.length; i++) {
      const p = this.crashSmoke[i];
      if (p.life > 0) {
        p.life -= dt;
        if (p.life <= 0) {
          p.sprite.visible = false;
        } else {
          p.sprite.position.x += p.vx * dt;
          p.sprite.position.y += p.vy * dt;
          p.sprite.position.z += p.vz * dt;
          const k = 1 - p.life / p.maxLife;
          p.sprite.scale.setScalar(0.9 + k * 2.6);
          p.sprite.material.opacity = (1 - k) * 0.62;
        }
      }
    }
  }

  update(dt, playerPos, playerRadius, onTrafficHorn, playerSpeed = 0) {
    if (!this.group.visible) return null;
    this._updateParticles(dt);

    let collision = null;

    for (let i = 0; i < this.vehicles.length; i++) {
      const v = this.vehicles[i];
      if (!v.root.visible) continue;
      if (v.hornCooldown > 0) v.hornCooldown -= dt;
      if (v.bumpTimer > 0) v.bumpTimer -= dt;

      // Active Accident Collapse Animation (other vehicle/driver crashes & recovers cleanly after 4.2s!)
      if (v.crashed) {
        v.crashTimer -= dt;
        v.position.x += v.crashVx * dt;
        v.position.z += v.crashVz * dt;
        v.crashVx *= Math.exp(-3.2 * dt);
        v.crashVz *= Math.exp(-3.2 * dt);
        v.yaw += v.crashSpin * dt;
        v.crashSpin *= Math.exp(-2.8 * dt);

        v.root.position.copy(v.position);
        v.root.rotation.y = v.yaw;

        if (v.type === 'scooter') {
          // Scooter tips flat onto the road with spinning wheels; OTHER driver tumbles & collapses!
          const targetRoll = v.crashRollDir * 1.44;
          v.crashPivot.rotation.z = THREE.MathUtils.lerp(v.crashPivot.rotation.z, targetRoll, 1 - Math.exp(-9 * dt));
          v.crashPivot.position.y = THREE.MathUtils.lerp(v.crashPivot.position.y, 0.22, 1 - Math.exp(-9 * dt));
          for (const w of v.wheels) w.rotation.x += dt * 16 * Math.max(0.2, v.crashTimer / 4.2);

          if (v.riderGroup) {
            v.riderGroup.position.x = THREE.MathUtils.lerp(v.riderGroup.position.x, -v.crashRollDir * 1.35, 1 - Math.exp(-7 * dt));
            v.riderGroup.position.y = THREE.MathUtils.lerp(v.riderGroup.position.y, -0.78, 1 - Math.exp(-8 * dt));
            v.riderGroup.position.z = THREE.MathUtils.lerp(v.riderGroup.position.z, 0.45, 1 - Math.exp(-6 * dt));
            v.riderGroup.rotation.z = THREE.MathUtils.lerp(v.riderGroup.rotation.z, -v.crashRollDir * 1.52, 1 - Math.exp(-8 * dt));
            v.riderGroup.rotation.x = THREE.MathUtils.lerp(v.riderGroup.rotation.x, 0.65, 1 - Math.exp(-7 * dt));
          }
        } else {
          // Taxi/Bus rocks slightly, flashes amber hazard blinkers & vents hood steam!
          const wobble = Math.sin(v.crashTimer * 14) * 0.06 * Math.min(1, v.crashTimer * 0.5);
          v.crashPivot.rotation.z = wobble;
          v.brakeMat.color.setRGB(3.0, 0.2, 0.14);
          if (v.hazardMat) {
            const flash = Math.floor(v.crashTimer * 6) % 2 === 0;
            v.hazardMat.color.setRGB(flash ? 2.8 : 0.4, flash ? 1.5 : 0.2, 0.08);
          }
          if (Math.random() < dt * 4.5) {
            const p = this.crashSmoke[this.crashSmokeIdx];
            this.crashSmokeIdx = (this.crashSmokeIdx + 1) % this.crashSmoke.length;
            p.sprite.visible = true;
            p.sprite.position.set(v.position.x, v.position.y + 1.15, v.position.z);
            p.sprite.scale.setScalar(0.8);
            p.sprite.material.opacity = 0.52;
            p.vx = (Math.random() - 0.5) * 0.8;
            p.vy = 1.8;
            p.vz = (Math.random() - 0.5) * 0.8;
            p.life = p.maxLife;
          }
        }

        if (v.crashTimer <= 0) {
          v.crashed = false;
          v.curSpeed = 0;
          v.crashPivot.rotation.set(0, 0, 0);
          v.crashPivot.position.set(0, 0, 0);
          if (v.riderGroup) {
            v.riderGroup.position.set(0, 0, 0);
            v.riderGroup.rotation.set(0, 0, 0);
          }
          if (v.hazardMat) v.hazardMat.color.setRGB(1.4, 0.72, 0.08);
          this._placeOnRoad(v);
        }
        continue;
      }

      const toPlayerX = playerPos.x - v.position.x;
      const toPlayerZ = playerPos.z - v.position.z;
      const dist = Math.hypot(toPlayerX, toPlayerZ);
      // Distance LOD optimization: hide fine interior seats beyond 78m while preserving full sculpted exterior!
      if (v.lodDetail) v.lodDetail.visible = dist < 78;
      const fwdX = Math.sin(v.yaw);
      const fwdZ = Math.cos(v.yaw);
      const forwardProj = toPlayerX * fwdX + toPlayerZ * fwdZ;
      const lateralProj = Math.abs(-toPlayerX * fwdZ + toPlayerZ * fwdX);

      const blockedByPlayer = !this.accidentMode && forwardProj > 0.5 && forwardProj < 12.5 && lateralProj < v.radius + 1.1;
      const sigAhead = this.world.getSignalAhead ? this.world.getSignalAhead(v.position.x, v.position.z, fwdX, fwdZ) : null;
      const stoppedAtSignal = Boolean(sigAhead && (sigAhead.state === 'red' || sigAhead.state === 'amber'));

      let blockedByTraffic = false;
      for (let j = 0; j < this.vehicles.length; j++) {
        if (i === j || !this.vehicles[j].root.visible) continue;
        const o = this.vehicles[j];
        const ox = o.position.x - v.position.x;
        const oz = o.position.z - v.position.z;
        const fp = ox * fwdX + oz * fwdZ;
        const lp = Math.abs(-ox * fwdZ + oz * fwdX);
        if (fp > 0.5 && fp < v.radius + o.radius + 6.0 && lp < 2.2) {
          blockedByTraffic = true;
          break;
        }
      }

      const mustStop = blockedByPlayer || stoppedAtSignal || blockedByTraffic;
      const targetSpd = mustStop ? 0 : v.baseSpeed;
      v.curSpeed = THREE.MathUtils.lerp(v.curSpeed, targetSpd, 1 - Math.exp(-(mustStop ? 7.5 : 3.2) * dt));

      if (mustStop) v.brakeMat.color.setRGB(2.9, 0.22, 0.16);
      else v.brakeMat.color.setRGB(0.9, 0.1, 0.08);

      if (blockedByPlayer && v.hornCooldown <= 0) {
        v.hornCooldown = 3.2;
        onTrafficHorn?.();
      }

      const approxLen = v.road.id === 'coastal-loop' ? 980 : 240;
      v.t += (v.curSpeed * dt * v.dir) / approxLen;
      if (v.road.closed) {
        v.t = ((v.t % 1) + 1) % 1;
      } else if (v.t > 0.96 || v.t < 0.04) {
        v.dir *= -1;
        v.lane *= -1;
        v.t = THREE.MathUtils.clamp(v.t, 0.04, 0.96);
      }

      this._placeOnRoad(v);
      const wheelSpin = v.curSpeed * dt * 2.5;
      for (const w of v.wheels) w.rotation.x += wheelSpin;

      // Impact detection -> Dramatic Accident Collapse on the OTHER vehicle/driver (NOT the player!)
      if (dist < v.radius + playerRadius && v.bumpTimer <= 0) {
        v.bumpTimer = 1.6;
        const len = Math.max(0.01, dist);
        const nx = toPlayerX / len;
        const nz = toPlayerZ / len;
        const impactSpeed = Math.abs(playerSpeed);
        const shouldCrash = this.accidentMode || impactSpeed > 6.5 || v.type === 'scooter';

        if (shouldCrash) {
          v.crashed = true;
          v.crashTimer = 4.2;
          const knock = v.type === 'scooter' ? 9.5 : v.type === 'taxi' ? 6.5 : 3.8;
          v.crashVx = -nx * knock;
          v.crashVz = -nz * knock;
          v.crashSpin = (Math.random() > 0.5 ? 1 : -1) * (v.type === 'scooter' ? 3.8 : v.type === 'taxi' ? 2.6 : 1.1);
          v.crashRollDir = Math.random() > 0.5 ? 1 : -1;
          this._burstCrashFX(v.position.x, v.position.y, v.position.z);
        }

        collision = {
          normalX: nx,
          normalZ: nz,
          vehicleName: v.name,
          crashed: shouldCrash,
          isScooter: v.type === 'scooter',
          reward: v.type === 'bus' ? 60 : v.type === 'taxi' ? 45 : 35
        };
      }
    }

    return collision;
  }

  getMinimapDots() {
    if (!this.group.visible) return [];
    return this.vehicles
      .filter((v) => v.root.visible)
      .map((v) => ({ x: v.position.x, z: v.position.z, type: v.type, crashed: v.crashed }));
  }

  dispose() {
    if (this.group && this.scene) this.scene.remove(this.group);
  }
}
