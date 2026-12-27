import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { PALETTE } from './config.js';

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
  constructor(scene, world, textures, highShadows = true) {
    this.scene = scene;
    this.world = world;
    this.textures = textures;
    this.highShadows = highShadows;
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

    configs.forEach((cfg, idx) => {
      const road = this.world.roads[cfg.roadIdx];
      if (!road) return;

      let built;
      if (cfg.type === 'taxi') built = this._buildAmbassadorGoaTaxi();
      else if (cfg.type === 'bus') built = this._buildPearlTouristBus();
      else built = this._buildSculptedRentalScooter(cfg.colorIdx || 0, cfg.helmetIdx || 0);

      built.root.visible = !cfg.accidentOnly;
      this.group.add(built.root);

      const v = {
        id: `traffic-${idx}`,
        type: cfg.type,
        accidentOnly: Boolean(cfg.accidentOnly),
        name: cfg.type === 'taxi' ? 'Goa Taxi' : cfg.type === 'bus' ? 'Tourist Bus' : 'Rental Scooter',
        road,
        t: cfg.t,
        dir: cfg.dir,
        lane: cfg.lane,
        baseSpeed: cfg.speed,
        curSpeed: cfg.speed,
        radius: cfg.type === 'bus' ? 2.15 : cfg.type === 'taxi' ? 1.65 : 1.0,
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
   * Classic Indian Ambassador Yellow-and-Black Goa Taxi matching `vehicle-goa-taxi.png`!
   */
  _buildAmbassadorGoaTaxi() {
    const root = new THREE.Group();
    root.add(this._makeShadowPlane(2.35, 4.45));
    const crashPivot = new THREE.Group();
    root.add(crashPivot);
    const bodyGroup = new THREE.Group();
    crashPivot.add(bodyGroup);

    const blackPaint = new THREE.MeshPhysicalMaterial({
      color: 0x111319,
      metalness: 0.45,
      roughness: 0.18,
      clearcoat: 1.0,
      clearcoatRoughness: 0.06,
      envMapIntensity: 1.3
    });
    const yellowPaint = new THREE.MeshPhysicalMaterial({
      color: 0xffc824,
      metalness: 0.22,
      roughness: 0.22,
      clearcoat: 1.0,
      clearcoatRoughness: 0.08,
      envMapIntensity: 1.2
    });
    const rubberMat = new THREE.MeshStandardMaterial({ color: 0x1a1c22, roughness: 0.72 });

    // Rounded retro Ambassador sedan body
    const bodyShape = new THREE.Shape();
    bodyShape.moveTo(-1.86, 0.30);
    bodyShape.lineTo(1.88, 0.30);
    bodyShape.quadraticCurveTo(2.02, 0.54, 1.90, 0.86);
    bodyShape.quadraticCurveTo(1.42, 0.99, 0.90, 0.96);
    bodyShape.lineTo(-1.60, 0.96);
    bodyShape.quadraticCurveTo(-1.96, 0.86, -1.86, 0.30);
    const bodyGeo = new THREE.ExtrudeGeometry(bodyShape, {
      depth: 1.60,
      bevelEnabled: true,
      bevelThickness: 0.08,
      bevelSize: 0.06,
      bevelSegments: 4
    });
    bodyGeo.translate(0, 0, -0.80);
    bodyGeo.rotateY(-Math.PI / 2);
    const lower = new THREE.Mesh(bodyGeo, blackPaint);
    lower.castShadow = true;
    lower.receiveShadow = true;
    bodyGroup.add(lower);

    // Classic dome-shaped Ambassador yellow cabin roof
    const cabShape = new THREE.Shape();
    cabShape.moveTo(-1.14, 0.92);
    cabShape.lineTo(0.86, 0.92);
    cabShape.quadraticCurveTo(0.66, 1.50, 0.34, 1.56);
    cabShape.quadraticCurveTo(-0.20, 1.62, -0.74, 1.54);
    cabShape.quadraticCurveTo(-1.02, 1.44, -1.14, 0.92);
    const cabGeo = new THREE.ExtrudeGeometry(cabShape, {
      depth: 1.36,
      bevelEnabled: true,
      bevelThickness: 0.06,
      bevelSize: 0.05,
      bevelSegments: 4
    });
    cabGeo.translate(0, 0, -0.68);
    cabGeo.rotateY(-Math.PI / 2);
    const cabin = new THREE.Mesh(cabGeo, yellowPaint);
    cabin.castShadow = true;
    bodyGroup.add(cabin);

    // Sloped tinted windshield, rear glass, side windows & chrome side mirrors
    const frontWS = new THREE.Mesh(new THREE.PlaneGeometry(1.32, 0.62), this.matGlass);
    frontWS.position.set(0, 1.24, 0.68);
    frontWS.rotation.x = -0.58;
    const rearWS = new THREE.Mesh(new THREE.PlaneGeometry(1.28, 0.56), this.matGlass);
    rearWS.position.set(0, 1.24, -0.96);
    rearWS.rotation.x = -Math.PI + 0.58;
    bodyGroup.add(frontWS, rearWS);

    for (const sx of [-0.745, 0.745]) {
      const sideW = new THREE.Mesh(new THREE.PlaneGeometry(1.44, 0.38), this.matGlass);
      sideW.position.set(sx, 1.24, -0.14);
      sideW.rotation.y = sx > 0 ? Math.PI / 2 : -Math.PI / 2;
      const mirror = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.09, 0.08), this.matChrome);
      mirror.position.set(sx * 1.26, 1.05, 0.56);
      // Chrome belt-line trim strip + front/rear door handles
      const beltTrim = new THREE.Mesh(new THREE.BoxGeometry(0.024, 0.032, 3.2), this.matChrome);
      beltTrim.position.set(sx * 1.15, 0.86, 0.02);
      for (const hz of [0.18, -0.58]) {
        const handle = new THREE.Mesh(new THREE.BoxGeometry(0.04, 0.03, 0.14), this.matChrome);
        handle.position.set(sx * 1.16, 0.90, hz);
        bodyGroup.add(handle);
      }
      bodyGroup.add(sideW, mirror, beltTrim);
    }

    // Chrome hood centerline ornament + twin windshield wipers + chrome roof luggage carrier + exhaust pipe
    const hoodCrest = new THREE.Mesh(new THREE.BoxGeometry(0.04, 0.035, 0.86), this.matChrome);
    hoodCrest.position.set(0, 1.01, 1.38);
    for (const wx of [-0.28, 0.24]) {
      const wiper = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.018, 0.02), rubberMat);
      wiper.position.set(wx, 1.03, 0.86);
      wiper.rotation.z = 0.22;
      bodyGroup.add(wiper);
    }
    const rackPts = [
      new THREE.Vector3(-0.56, 1.62, -0.82),
      new THREE.Vector3(-0.56, 1.68, -0.22),
      new THREE.Vector3(0.56, 1.68, -0.22),
      new THREE.Vector3(0.56, 1.62, -0.82),
      new THREE.Vector3(-0.56, 1.62, -0.82)
    ];
    const roofRack = new THREE.Mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(rackPts), 16, 0.016, 6, false), this.matChrome);
    const tailPipe = new THREE.Mesh(new THREE.CylinderGeometry(0.032, 0.036, 0.34, 8), this.matChrome);
    tailPipe.rotation.x = Math.PI / 2;
    tailPipe.position.set(-0.56, 0.26, -1.96);
    bodyGroup.add(hoodCrest, roofRack, tailPipe);

    // Iconic Ambassador Chrome Front Grille with Horizontal Yellow Center Bar!
    const grilleBg = new THREE.Mesh(new THREE.BoxGeometry(1.04, 0.28, 0.06), rubberMat);
    grilleBg.position.set(0, 0.64, 1.98);
    bodyGroup.add(grilleBg);
    for (let gy = -0.09; gy <= 0.09; gy += 0.06) {
      const matBar = Math.abs(gy) < 0.02 ? yellowPaint : this.matChrome;
      const slat = new THREE.Mesh(new THREE.BoxGeometry(0.98, 0.026, 0.075), matBar);
      slat.position.set(0, 0.64 + gy, 1.99);
      bodyGroup.add(slat);
    }

    // Chrome front/rear bumpers with classic black rubber overriders + yellow commercial plates
    const fBumper = new THREE.Mesh(new THREE.BoxGeometry(1.80, 0.12, 0.14), this.matChrome);
    fBumper.position.set(0, 0.38, 1.98);
    const rBumper = new THREE.Mesh(new THREE.BoxGeometry(1.80, 0.12, 0.14), this.matChrome);
    rBumper.position.set(0, 0.38, -1.91);
    const fPlate = new THREE.Mesh(new THREE.BoxGeometry(0.52, 0.12, 0.04), yellowPaint);
    fPlate.position.set(0, 0.30, 2.02);
    bodyGroup.add(fBumper, rBumper, fPlate);
    for (const ox of [-0.46, 0.46]) {
      const ov = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.22, 0.16), rubberMat);
      ov.position.set(ox, 0.40, 2.01);
      bodyGroup.add(ov);
    }

    // Glowing yellow TAXI roof light box
    const taxiSign = new THREE.Mesh(
      new THREE.BoxGeometry(0.52, 0.16, 0.22),
      new THREE.MeshBasicMaterial({ color: new THREE.Color(2.1, 1.75, 0.55) })
    );
    taxiSign.position.set(0, 1.66, 0.04);
    bodyGroup.add(taxiSign);

    // Classic round chrome headlights + amber blinkers + HDR brake lights
    const brakeMat = new THREE.MeshBasicMaterial({ color: new THREE.Color(0.9, 0.1, 0.08) });
    const hazardMat = new THREE.MeshBasicMaterial({ color: new THREE.Color(1.4, 0.72, 0.08) });
    const hlMat = new THREE.MeshBasicMaterial({ color: new THREE.Color(2.4, 2.1, 1.55) });
    for (const bx of [-0.66, 0.66]) {
      const hlRing = new THREE.Mesh(new THREE.CylinderGeometry(0.135, 0.135, 0.08, 14), this.matChrome);
      hlRing.rotation.x = Math.PI / 2;
      hlRing.position.set(bx, 0.76, 1.96);
      const hl = new THREE.Mesh(new THREE.CircleGeometry(0.118, 14), hlMat);
      hl.position.set(bx, 0.76, 2.005);
      const blink = new THREE.Mesh(new THREE.SphereGeometry(0.048, 8, 8), hazardMat);
      blink.position.set(bx, 0.56, 1.98);
      const bl = new THREE.Mesh(new THREE.BoxGeometry(0.26, 0.14, 0.06), brakeMat);
      bl.position.set(bx, 0.72, -1.93);
      bodyGroup.add(hlRing, hl, blink, bl);
    }

    const wheels = [];
    for (const wx of [-0.85, 0.85]) {
      for (const wz of [-1.14, 1.16]) {
        const w = this._makeWheel(0.35, 0.22);
        w.position.set(wx, 0.35, wz);
        bodyGroup.add(w);
        wheels.push(w);
      }
    }

    return { root, crashPivot, bodyGroup, wheels, brakeMat, hazardMat };
  }

  /**
   * Pearl-White Goan Coastal Tourist Bus matching `vehicle-tourist-bus.png`
   * (turquoise wave + sunset orange + palm-tree coastal livery, black window surround, tri-axle rear wheels!)
   */
  _buildPearlTouristBus() {
    const root = new THREE.Group();
    root.add(this._makeShadowPlane(2.95, 7.1));
    const crashPivot = new THREE.Group();
    root.add(crashPivot);
    const bodyGroup = new THREE.Group();
    crashPivot.add(bodyGroup);

    const pearlMat = new THREE.MeshPhysicalMaterial({
      color: 0xf5f7fa,
      metalness: 0.14,
      roughness: 0.22,
      clearcoat: 1.0,
      clearcoatRoughness: 0.08,
      envMapIntensity: 1.25
    });
    const blackMask = new THREE.MeshStandardMaterial({ color: 0x161920, roughness: 0.32, metalness: 0.25 });
    const liveryMat = new THREE.MeshPhysicalMaterial({
      map: this.busLiveryTex,
      roughness: 0.26,
      clearcoat: 0.85
    });

    // Sleek rounded pearl-white modern coach shell
    const busShape = new THREE.Shape();
    busShape.moveTo(-3.26, 0.46);
    busShape.lineTo(3.12, 0.46);
    busShape.quadraticCurveTo(3.34, 1.15, 3.22, 2.20);
    busShape.quadraticCurveTo(3.14, 2.60, 2.78, 2.64);
    busShape.lineTo(-3.04, 2.64);
    busShape.quadraticCurveTo(-3.28, 2.54, -3.28, 2.18);
    busShape.closePath();
    const busGeo = new THREE.ExtrudeGeometry(busShape, {
      depth: 2.16,
      bevelEnabled: true,
      bevelThickness: 0.08,
      bevelSize: 0.06,
      bevelSegments: 3
    });
    busGeo.translate(0, 0, -1.08);
    busGeo.rotateY(-Math.PI / 2);
    const body = new THREE.Mesh(busGeo, pearlMat);
    body.castShadow = true;
    body.receiveShadow = true;
    bodyGroup.add(body);

    // Coastal wave + palm tree livery side panels matching vehicle-tourist-bus.png!
    for (const sx of [-1.175, 1.175]) {
      const panel = new THREE.Mesh(new THREE.PlaneGeometry(6.16, 1.04), liveryMat);
      panel.position.set(sx, 1.06, -0.06);
      panel.rotation.y = sx > 0 ? Math.PI / 2 : -Math.PI / 2;
      bodyGroup.add(panel);

      // Black panoramic window frame + sky-reflective glass + dividers
      const winBg = new THREE.Mesh(new THREE.PlaneGeometry(5.86, 0.92), blackMask);
      winBg.position.set(sx * 0.996, 2.02, 0.08);
      winBg.rotation.y = sx > 0 ? Math.PI / 2 : -Math.PI / 2;
      const sideGlass = new THREE.Mesh(new THREE.PlaneGeometry(5.64, 0.80), this.matGlass);
      sideGlass.position.set(sx * 1.004, 2.02, 0.08);
      sideGlass.rotation.y = sx > 0 ? Math.PI / 2 : -Math.PI / 2;
      bodyGroup.add(winBg, sideGlass);

      for (let pz = -2.2; pz <= 2.3; pz += 0.92) {
        const pil = new THREE.Mesh(new THREE.BoxGeometry(0.03, 0.82, 0.06), blackMask);
        pil.position.set(sx * 1.008, 2.02, pz);
        bodyGroup.add(pil);
      }

      // Swept-forward tubular exterior coach mirrors (TubeGeometry arms!)
      const mCurve = new THREE.CatmullRomCurve3([
        new THREE.Vector3(sx * 0.96, 2.28, 3.04),
        new THREE.Vector3(sx * 1.12, 2.34, 3.24),
        new THREE.Vector3(sx * 1.18, 2.22, 3.34)
      ]);
      const mArm = new THREE.Mesh(new THREE.TubeGeometry(mCurve, 8, 0.024, 6, false), pearlMat);
      const mHead = new THREE.Mesh(new THREE.BoxGeometry(0.09, 0.34, 0.15), blackMask);
      mHead.position.set(sx * 1.18, 2.04, 3.34);
      bodyGroup.add(mArm, mHead);
    }

    // Panoramic dark front windshield + twin bus wipers + roof AC pod with louver vents + roof LED markers
    const frontWS = new THREE.Mesh(new THREE.PlaneGeometry(2.10, 1.24), this.matGlass);
    frontWS.position.set(0, 1.94, 3.32);
    frontWS.rotation.x = -0.10;
    for (const wx of [-0.46, 0.46]) {
      const wiper = new THREE.Mesh(new THREE.BoxGeometry(0.56, 0.025, 0.025), blackMask);
      wiper.position.set(wx, 1.38, 3.34);
      wiper.rotation.z = wx < 0 ? 0.16 : -0.16;
      bodyGroup.add(wiper);
    }
    const roofAC = new THREE.Mesh(new THREE.BoxGeometry(1.26, 0.22, 2.45), pearlMat);
    roofAC.position.set(0, 2.78, -0.35);
    for (let az = -1.2; az <= 0.6; az += 0.45) {
      const vent = new THREE.Mesh(new THREE.BoxGeometry(1.30, 0.08, 0.24), blackMask);
      vent.position.set(0, 2.80, az);
      bodyGroup.add(vent);
    }
    const markerMat = new THREE.MeshBasicMaterial({ color: new THREE.Color(2.4, 1.4, 0.2) });
    for (const mx of [-0.92, 0.92]) {
      const mk = new THREE.Mesh(new THREE.SphereGeometry(0.055, 8, 6), markerMat);
      mk.position.set(mx, 2.66, 3.16);
      bodyGroup.add(mk);
    }
    const grilleBg = new THREE.Mesh(new THREE.BoxGeometry(1.18, 0.30, 0.06), blackMask);
    grilleBg.position.set(0, 0.92, 3.32);
    const frontChromeBar = new THREE.Mesh(new THREE.BoxGeometry(2.12, 0.08, 0.12), this.matChrome);
    frontChromeBar.position.set(0, 0.56, 3.32);
    bodyGroup.add(frontWS, roofAC, grilleBg, frontChromeBar);
    for (let gy = -0.08; gy <= 0.08; gy += 0.08) {
      const slat = new THREE.Mesh(new THREE.BoxGeometry(1.12, 0.028, 0.08), this.matChrome);
      slat.position.set(0, 0.92 + gy, 3.33);
      bodyGroup.add(slat);
    }

    // Front single wheels + authentic TRI-AXLE DUAL REAR WHEELS (matching vehicle-tourist-bus.png!)
    const wheels = [];
    for (const wx of [-1.06, 1.06]) {
      const fw = this._makeWheel(0.46, 0.28, false);
      fw.position.set(wx, 0.46, 2.02);
      const rw1 = this._makeWheel(0.46, 0.21, true);
      rw1.position.set(wx * 0.94, 0.46, -1.42);
      const rw2 = this._makeWheel(0.46, 0.21, false);
      rw2.position.set(wx, 0.46, -2.42);
      bodyGroup.add(fw, rw1, rw2);
      wheels.push(fw, rw1, rw2);
    }

    const brakeMat = new THREE.MeshBasicMaterial({ color: new THREE.Color(0.9, 0.1, 0.08) });
    const hazardMat = new THREE.MeshBasicMaterial({ color: new THREE.Color(1.4, 0.72, 0.08) });
    const hlMat = new THREE.MeshBasicMaterial({ color: new THREE.Color(2.4, 2.3, 2.0) });
    for (const bx of [-0.84, 0.84]) {
      const bl = new THREE.Mesh(new THREE.BoxGeometry(0.36, 0.22, 0.08), brakeMat);
      bl.position.set(bx, 0.96, -3.32);
      const hl = new THREE.Mesh(new THREE.BoxGeometry(0.38, 0.16, 0.08), hlMat);
      hl.position.set(bx, 0.94, 3.32);
      bodyGroup.add(bl, hl);
    }

    return { root, crashPivot, bodyGroup, wheels, brakeMat, hazardMat };
  }

  /**
   * Sculpted Rental Scooter with separate Rider Group (so the OTHER rider collapses on crash!)
   */
  _buildSculptedRentalScooter(colorIdx, helmetIdx) {
    const root = new THREE.Group();
    root.add(this._makeShadowPlane(1.1, 2.2));
    const crashPivot = new THREE.Group();
    root.add(crashPivot);
    const bodyGroup = new THREE.Group();
    crashPivot.add(bodyGroup);

    const bodyHex = colorIdx === 0 ? 0x89b9d1 : PALETTE.scooterColors[colorIdx % PALETTE.scooterColors.length];
    const helmetHex = PALETTE.helmetColors[helmetIdx % PALETTE.helmetColors.length];
    const skinHex = PALETTE.skinTones[(colorIdx + helmetIdx) % PALETTE.skinTones.length];
    const shirtHex = PALETTE.scooterColors[(colorIdx + 3) % PALETTE.scooterColors.length];

    const bodyMat = new THREE.MeshPhysicalMaterial({
      color: bodyHex,
      metalness: 0.38,
      roughness: 0.2,
      clearcoat: 1.0,
      envMapIntensity: 1.25
    });
    const helmetMat = new THREE.MeshPhysicalMaterial({ color: helmetHex, roughness: 0.26, metalness: 0.25, clearcoat: 1.0 });
    const visorMat = new THREE.MeshPhysicalMaterial({ color: 0x0d1522, roughness: 0.06, metalness: 0.65, clearcoat: 1.0 });

    const wheels = [];
    for (const wz of [-0.60, 0.62]) {
      const w = this._makeWheel(0.28, 0.15, false, true);
      w.position.set(0, 0.28, wz);
      bodyGroup.add(w);
      wheels.push(w);
    }

    const saddleMat = new THREE.MeshStandardMaterial({ color: 0x5c321d, roughness: 0.45 });
    const rubberMat = new THREE.MeshStandardMaterial({ color: 0x1a1c20, roughness: 0.88 });

    // Sculpted teardrop rear cowl + chrome side louvers + stitched brown leather saddle + rear rack + exhaust
    const body = new THREE.Mesh(new THREE.CapsuleGeometry(0.21, 0.46, 6, 12), bodyMat);
    body.rotation.x = Math.PI / 2;
    body.position.set(0, 0.54, -0.44);
    body.castShadow = true;
    const saddle = new THREE.Mesh(new THREE.CapsuleGeometry(0.155, 0.38, 6, 10), saddleMat);
    saddle.rotation.x = Math.PI / 2;
    saddle.scale.set(1.06, 0.58, 1.0);
    saddle.position.set(0, 0.82, -0.40);
    const deck = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.07, 0.72), bodyMat);
    deck.position.set(0, 0.28, 0.04);
    for (const rx of [-0.15, 0, 0.15]) {
      const strip = new THREE.Mesh(new THREE.BoxGeometry(0.025, 0.018, 0.54), rubberMat);
      strip.position.set(rx, 0.32, 0.04);
      bodyGroup.add(strip);
    }
    for (const s of [-1, 1]) {
      for (let lv = 0; lv < 3; lv++) {
        const louver = new THREE.Mesh(new THREE.BoxGeometry(0.016, 0.016, 0.18), this.matChrome);
        louver.position.set(s * 0.215, 0.55 - lv * 0.036, -0.52);
        bodyGroup.add(louver);
      }
    }
    const shield = new THREE.Mesh(
      new THREE.CylinderGeometry(0.22, 0.24, 0.66, 12, 1, false, -Math.PI * 0.44, Math.PI * 0.88),
      bodyMat
    );
    shield.position.set(0, 0.62, 0.36);
    shield.rotation.x = -0.2;
    // Front mudguard + chrome crest + chrome leg-shield trim
    const mudguard = new THREE.Mesh(
      new THREE.CylinderGeometry(0.31, 0.31, 0.17, 14, 1, true, Math.PI * 0.22, Math.PI * 0.62),
      bodyMat
    );
    mudguard.rotation.z = Math.PI / 2;
    mudguard.position.set(0, 0.28, 0.62);
    const exhaust = new THREE.Mesh(new THREE.CylinderGeometry(0.036, 0.046, 0.52, 8), this.matChrome);
    exhaust.rotation.x = Math.PI / 2;
    exhaust.position.set(0.24, 0.26, -0.66);

    const barCurve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(-0.34, 1.03, 0.39),
      new THREE.Vector3(-0.16, 1.05, 0.45),
      new THREE.Vector3(0.16, 1.05, 0.45),
      new THREE.Vector3(0.34, 1.03, 0.39)
    ]);
    const bar = new THREE.Mesh(new THREE.TubeGeometry(barCurve, 10, 0.016, 6, false), this.matChrome);
    for (const s of [-1, 1]) {
      const mStem = new THREE.Mesh(new THREE.CylinderGeometry(0.009, 0.009, 0.18, 6), this.matChrome);
      mStem.position.set(s * 0.22, 1.16, 0.44);
      mStem.rotation.z = s * -0.26;
      const mirror = new THREE.Mesh(new THREE.CylinderGeometry(0.055, 0.055, 0.018, 10), this.matChrome);
      mirror.rotation.x = Math.PI / 2;
      mirror.position.set(s * 0.27, 1.25, 0.45);
      bodyGroup.add(mStem, mirror);
    }
    const hlRing = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.11, 0.07, 14), this.matChrome);
    hlRing.rotation.x = Math.PI / 2;
    hlRing.position.set(0, 1.02, 0.53);
    const hl = new THREE.Mesh(
      new THREE.CircleGeometry(0.095, 12),
      new THREE.MeshBasicMaterial({ color: new THREE.Color(2.2, 1.95, 1.4) })
    );
    hl.position.set(0, 1.02, 0.568);
    const brakeMat = new THREE.MeshBasicMaterial({ color: new THREE.Color(0.9, 0.1, 0.08) });
    const tl = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.085, 0.06), brakeMat);
    tl.position.set(0, 0.62, -0.82);
    bodyGroup.add(body, saddle, deck, shield, mudguard, exhaust, bar, hlRing, hl, tl);

    // Separate articulated AI rider group with arms gripping handlebars (collapses on accident!)
    const riderGroup = new THREE.Group();
    const shirtMat = new THREE.MeshStandardMaterial({ color: shirtHex, roughness: 0.75 });
    const pantsMat = new THREE.MeshStandardMaterial({ color: 0x2c3442, roughness: 0.78 });
    const torso = new THREE.Mesh(new THREE.CylinderGeometry(0.14, 0.115, 0.46, 10), shirtMat);
    torso.scale.set(1.05, 1.0, 0.68);
    torso.position.set(0, 1.15, -0.26);
    torso.rotation.x = 0.14;
    for (const s of [-1, 1]) {
      const arm = new THREE.Mesh(new THREE.CapsuleGeometry(0.042, 0.44, 4, 8), shirtMat);
      arm.position.set(s * 0.22, 1.16, 0.08);
      arm.rotation.x = Math.PI * 0.42;
      arm.rotation.z = s * 0.18;
      const leg = new THREE.Mesh(new THREE.CapsuleGeometry(0.056, 0.42, 4, 8), pantsMat);
      leg.position.set(s * 0.15, 0.64, -0.08);
      leg.rotation.x = -0.35;
      riderGroup.add(arm, leg);
    }
    const face = new THREE.Mesh(
      new THREE.SphereGeometry(0.106, 10, 8),
      new THREE.MeshStandardMaterial({ color: skinHex, roughness: 0.6 })
    );
    face.scale.set(0.86, 1.06, 0.94);
    face.position.set(0, 1.54, -0.22);
    const helmet = new THREE.Mesh(
      new THREE.SphereGeometry(0.132, 12, 10, 0, Math.PI * 2, 0, Math.PI * 0.64),
      helmetMat
    );
    helmet.rotation.x = -0.32;
    helmet.position.set(0, 1.56, -0.23);
    const visor = new THREE.Mesh(
      new THREE.CylinderGeometry(0.135, 0.135, 0.068, 12, 1, true, -Math.PI * 0.34, Math.PI * 0.68),
      visorMat
    );
    visor.position.set(0, 1.565, -0.215);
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
