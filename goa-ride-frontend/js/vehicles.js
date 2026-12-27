import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { VEHICLE_SPECS, CHARACTER_ROSTER } from './config.js';
import { loadRiggedCharacterAsset, RiggedCharacterController } from './character-rig.js';
import {
  createCoilSpring,
  createBrakeAssembly,
  createSculptedGTWing,
  createContouredBucketSeat,
  getSpeedoDialTexture
} from './procedural-parts.js';

/**
 * Goa Ride V7 Hybrid 3D Vehicles (GLTFLoader + AAA Procedural Fallbacks) & NFS Motion Physics:
 * - Checks assets/models/manifest.json for optional external GLB models (royal-enfield.glb,
 *   midnight-911.glb): auto-centers via THREE.Box3, snaps tire bottoms to y = 0, normalizes scale
 *   to VEHICLE_SPECS, enables castShadow/receiveShadow on high quality, boosts envMapIntensity=1.35,
 *   and binds wheel nodes (/wheel|tire|rim/i) for rotation & front steering.
 * - AAA Procedural Fallbacks:
 *   1. Royal Enfield Classic 350: British Racing Green metallic teardrop tank (clearcoat 1.0,
 *      metalness 0.65), chrome casquette headlight + HDR projector beam + ground cone, spoked wheels
 *      with getTireTreadPBR(), finned engine block, chrome peashooter exhaust, brown leather saddle,
 *      and articulated rider gripping handlebars with tilting retro helmet.
 *   2. Midnight 911 GT: Low-slung aerodynamic coupe with sloped hood, flared rear arches, 4-point
 *      LED matrix headlights, tinted PMREM-reflective cabin glass, dark multi-spoke alloy rims with
 *      yellow brake calipers, steerable front wheels, glossy obsidian paint (clearcoat 1.0,
 *      clearcoatRoughness 0.06), glowing red rear brake lightbar, and dual cyan HDR Nitro flames.
 *   3. Classic Goan Vespa & Open-Top Beach Jeep.
 */
export class GoaPlayerVehicle {
  constructor(scene, textures, initialType = 'enfield', initialCharacter = 'kabir', highShadows = true) {
    this.scene = scene;
    this.textures = textures;
    this.type = VEHICLE_SPECS[initialType] ? initialType : 'enfield';
    this.characterId = CHARACTER_ROSTER[initialCharacter] ? initialCharacter : 'kabir';
    this.highShadows = highShadows;
    this.spec = VEHICLE_SPECS[this.type];

    // Physics & spring-damper chassis state
    this.position = new THREE.Vector3();
    this.velocity = new THREE.Vector3();
    this.yaw = 0;
    this.speed = 0;
    this.prevSpeed = 0;
    this.leanAngle = 0;
    this.leanVel = 0;
    this.pitchAngle = 0;
    this.pitchVel = 0;
    this.steerVisual = 0;
    this.wheelSpin = 0;
    this.lateralSlip = 0;
    this.isBraking = false;
    this.isBoosting = false;
    this.nitro = 100;
    this.onRoad = true;
    this.currentZone = 'Baga Beach Road';
    this.invulnTimer = 0;
    this.cameraShake = 0;

    // Dynamic NFS chase camera state
    this.camPos = new THREE.Vector3();
    this.camLook = new THREE.Vector3();
    this.camDriftOffset = 0;
    this.camInitialized = false;

    this.root = new THREE.Group();
    this.leanPivot = new THREE.Group();
    this.root.add(this.leanPivot);
    this.scene.add(this.root);

    // Shared tire tread PBR, clothing bump maps & soft grounded under-chassis AO shadow
    const tirePBR = this.textures.getTireTreadPBR();
    this.fabricBump = this.textures.getFabricBumpMap();
    this.denimBump = this.textures.getDenimBumpMap();
    this.matUnderShadow = new THREE.MeshBasicMaterial({
      map: this.textures.getSoftShadowTexture(),
      color: 0xffffff,
      transparent: true,
      opacity: 0.85,
      depthWrite: false
    });
    this.matTire = new THREE.MeshStandardMaterial({
      map: tirePBR.map,
      normalMap: tirePBR.normalMap,
      normalScale: new THREE.Vector2(1.45, 1.45),
      roughness: 0.85,
      metalness: 0.04
    });
    this.matChrome = new THREE.MeshStandardMaterial({
      color: 0xf0f5fa,
      metalness: 0.95,
      roughness: 0.1,
      envMapIntensity: 1.35
    });
    this.matDarkAlloy = new THREE.MeshStandardMaterial({
      color: 0x262930,
      metalness: 0.86,
      roughness: 0.2,
      envMapIntensity: 1.25
    });
    this.matGlass = new THREE.MeshPhysicalMaterial({
      color: 0xdcf4ff,
      transparent: true,
      opacity: 0.34,
      roughness: 0.05,
      metalness: 0.12,
      clearcoat: 1.0,
      envMapIntensity: 1.35
    });
    this.matTintedGlass = new THREE.MeshPhysicalMaterial({
      color: 0x121822,
      transparent: true,
      opacity: 0.66,
      roughness: 0.04,
      metalness: 0.28,
      clearcoat: 1.0,
      clearcoatRoughness: 0.04,
      envMapIntensity: 1.5
    });

    // Dynamic rider attachment anchors, tilting helmets & time-reactive headlight beams
    this.riderAnchors = {};
    this.riderHelmets = [];
    this.headlightCones = [];
    this.headlightPoints = [];
    this.timeOfDay = 'golden';

    // Hybrid GLB override registry (populated when external .glb vehicles or rigged characters exist)
    this.gltfLoader = new GLTFLoader();
    this.glbOverrides = {}; // type -> { group, spinWheels: [], steerWheels: [], steerNodes: [] }
    this.riggedCharacterAssets = {}; // charId -> loaded asset
    this.activeRiggedRiders = []; // [{ ctrl, pose }]

    this.enfieldGroup = this._buildRoyalEnfield();
    this.gt911Group = this._buildMidnight911();
    this.vespaGroup = this._buildSculptedVespa();
    this.jeepGroup = this._buildSculptedJeep();
    this.leanPivot.add(this.enfieldGroup, this.gt911Group, this.vespaGroup, this.jeepGroup);

    this.waypointArrow = this._buildFloatingWaypointArrow();
    this.waypointArrow.visible = false;
    this.root.add(this.waypointArrow);

    this._initSkidmarksAndSmoke();
    this.setCharacter(this.characterId);
    this.setVehicleType(this.type);
    this._probeOptionalGlbManifest();
  }

  /**
   * Checks assets/models/manifest.json for external GLB vehicles (e.g. vespa.glb)
   * and rigged GLB characters (e.g. maya.glb) with zero 404 console spam when absent.
   */
  async _probeOptionalGlbManifest() {
    try {
      const resp = await fetch('assets/models/manifest.json', { cache: 'no-cache' });
      if (!resp.ok) return;
      const manifest = await resp.json();
      if (!manifest) return;

      if (manifest.vehicles && typeof manifest.vehicles === 'object') {
        for (const [type, entry] of Object.entries(manifest.vehicles)) {
          if (!VEHICLE_SPECS[type] || !entry) continue;
          const url = typeof entry === 'string' ? entry.trim() : (entry.url || '').trim();
          if (url) this.loadExternalVehicleGLB(type, entry);
        }
      }

      if (manifest.characters && typeof manifest.characters === 'object') {
        for (const [charId, cfg] of Object.entries(manifest.characters)) {
          if (!CHARACTER_ROSTER[charId] || !cfg || !cfg.url) continue;
          const asset = await loadRiggedCharacterAsset(cfg);
          if (asset) {
            this.riggedCharacterAssets[charId] = asset;
            if (this.characterId === charId) {
              this.setCharacter(this.characterId);
            }
          }
        }
      }
    } catch {
      // Optional manifest unavailable; AAA procedural fallbacks stay active
    }
  }

  /**
   * Re-pivots a sub-mesh around its true bounding-box center so wheels & handlebars
   * spin/steer around their actual axle/stem even if exported with origin at (0,0,0).
   */
  _wrapAtBoundingCenter(node) {
    if (!node || !node.parent) return node;
    const parent = node.parent;
    node.updateWorldMatrix(true, true);
    const box = new THREE.Box3().setFromObject(node);
    if (box.isEmpty()) return node;
    const worldCenter = new THREE.Vector3();
    box.getCenter(worldCenter);

    const localCenter = parent.worldToLocal(worldCenter.clone());
    const pivot = new THREE.Group();
    pivot.name = `${node.name || 'part'}_pivot`;
    pivot.position.copy(localCenter);
    parent.add(pivot);

    // Reparent node into pivot preserving world transform
    pivot.attach(node);
    return pivot;
  }

  /**
   * Loads an external GLB vehicle model via GLTFLoader, auto-centers via THREE.Box3,
   * snaps tire bottoms to y = 0, normalizes scale to VEHICLE_SPECS, enables shadows
   * on high quality, boosts envMapIntensity = 1.35, re-pivots rotatable wheels and
   * steerable handlebar/fork assemblies, and attaches rider saddle + headlight glow!
   */
  loadExternalVehicleGLB(type, entry) {
    const spec = VEHICLE_SPECS[type];
    if (!spec) return;
    const cfg = typeof entry === 'string' ? { url: entry } : entry;
    const url = (cfg.url || '').trim();
    if (!url) return;

    this.gltfLoader.load(
      url,
      (gltf) => {
        const model = gltf.scene;
        const container = new THREE.Group();
        container.add(model);

        if (typeof cfg.rotationY === 'number' && cfg.rotationY !== 0) {
          model.rotation.y = cfg.rotationY;
          model.updateMatrixWorld(true);
        }

        // Normalize scale to VEHICLE_SPECS target length
        const rawBox = new THREE.Box3().setFromObject(model);
        const rawSize = new THREE.Vector3();
        rawBox.getSize(rawSize);
        const maxDim = Math.max(rawSize.x, rawSize.z, 0.001);
        const scale = (cfg.targetLength || spec.targetLength || 2.4) / maxDim;
        model.scale.setScalar(scale);

        // Auto-center X/Z and snap tire bottoms cleanly to y = 0
        model.updateMatrixWorld(true);
        const normBox = new THREE.Box3().setFromObject(model);
        const center = new THREE.Vector3();
        normBox.getCenter(center);
        model.position.x -= center.x;
        model.position.z -= center.z;
        model.position.y -= normBox.min.y;
        model.updateMatrixWorld(true);

        const wheelRegex = /wheel|tire|tyre|rim/i;
        const frontRegex = new RegExp(cfg.wheelFrontRegex || 'front|wheel_f|fl|fr|_f\\b', 'i');
        const steerRegex = new RegExp(cfg.handlebarRegex || 'handlebar|steer|fork|headlight|mirror', 'i');

        const rawWheelNodes = [];
        const rawSteerNodes = [];

        model.traverse((node) => {
          if (node.isMesh) {
            node.castShadow = this.highShadows;
            node.receiveShadow = this.highShadows;
            const mats = Array.isArray(node.material) ? node.material : [node.material];
            for (const m of mats) {
              if (!m) continue;
              if ('envMapIntensity' in m) m.envMapIntensity = 1.35;
              m.needsUpdate = true;
            }
          }
          if (!node.name) return;
          if (wheelRegex.test(node.name)) {
            rawWheelNodes.push(node);
          } else if (steerRegex.test(node.name)) {
            rawSteerNodes.push(node);
          }
        });

        const spinWheels = [];
        const steerWheels = [];
        const steerNodes = [];

        for (const wNode of rawWheelNodes) {
          const isFront = frontRegex.test(wNode.name);
          const spinPivot = this._wrapAtBoundingCenter(wNode);
          spinWheels.push(spinPivot);
          if (isFront) {
            // Wrap front spin pivot inside a Y-axis steering pivot so wheel steers & spins cleanly!
            const steerPivot = new THREE.Group();
            steerPivot.name = `${wNode.name}_steerPivot`;
            steerPivot.position.copy(spinPivot.position);
            spinPivot.parent.add(steerPivot);
            spinPivot.position.set(0, 0, 0);
            steerPivot.add(spinPivot);
            steerWheels.push(steerPivot);
          }
        }

        for (const sNode of rawSteerNodes) {
          // Avoid double-wrapping child of an already captured steer node
          let p = sNode.parent;
          let nested = false;
          while (p) {
            if (rawSteerNodes.includes(p)) {
              nested = true;
              break;
            }
            p = p.parent;
          }
          if (!nested) {
            steerNodes.push(this._wrapAtBoundingCenter(sNode));
          }
        }

        // Add subtle grounded ambient shadow + saddle rider anchor for external GLB
        container.add(this._makeUnderShadow(spec.isMoto ? 1.05 : 2.1, (cfg.targetLength || spec.targetLength || 2.2) * 1.08));
        const seatArr = Array.isArray(cfg.seatOffset) ? cfg.seatOffset : [0, 0.2, -0.3];
        const glbRiderAnchor = new THREE.Group();
        container.add(glbRiderAnchor);
        this.riderAnchors[`${type}_glb`] = {
          anchor: glbRiderAnchor,
          pose: cfg.pose || (type === 'vespa' ? 'vespa' : spec.isMoto ? 'moto' : 'car'),
          offset: new THREE.Vector3(seatArr[0] || 0, seatArr[1] || 0, seatArr[2] || 0)
        };

        container.visible = this.type === type;
        this.leanPivot.add(container);
        this.glbOverrides[type] = { group: container, spinWheels, steerWheels, steerNodes };
        this.setCharacter(this.characterId);
        this._syncVehicleVisibility();
      },
      undefined,
      () => {
        // Graceful fallback: keep AAA procedural vehicle active
      }
    );
  }

  setShadowQuality(highShadows) {
    this.highShadows = Boolean(highShadows);
    for (const ov of Object.values(this.glbOverrides)) {
      ov.group.traverse((n) => {
        if (n.isMesh) {
          n.castShadow = this.highShadows;
          n.receiveShadow = this.highShadows;
        }
      });
    }
    // Re-sync character rig (swaps cleanly between rigged high-detail GLB and lightweight mobile Low rig!)
    this.setCharacter(this.characterId);
  }

  _syncVehicleVisibility() {
    const show = (id, procGroup) => {
      const hasGlb = Boolean(this.glbOverrides[id]);
      procGroup.visible = this.type === id && !hasGlb;
      if (hasGlb) this.glbOverrides[id].group.visible = this.type === id;
    };
    show('enfield', this.enfieldGroup);
    show('gt911', this.gt911Group);
    show('vespa', this.vespaGroup);
    show('jeep', this.jeepGroup);
  }

  /**
   * Builds a smooth LatheGeometry rounded tire + spoked metallic alloy wheel.
   */
  _makeSpokedAlloyWheel(radius, width, opts = {}) {
    const { whitewall = false, wireSpokes = false, darkAlloy = false, yellowCaliper = false } = opts;
    const wg = new THREE.Group();
    const halfW = width * 0.5;
    const innerR = radius * (darkAlloy ? 0.68 : 0.62);

    const pts = [
      new THREE.Vector2(innerR, -halfW * 0.85),
      new THREE.Vector2(radius * 0.88, -halfW),
      new THREE.Vector2(radius, -halfW * 0.55),
      new THREE.Vector2(radius, halfW * 0.55),
      new THREE.Vector2(radius * 0.88, halfW),
      new THREE.Vector2(innerR, halfW * 0.85)
    ];
    const tireGeo = new THREE.LatheGeometry(pts, 22);
    tireGeo.rotateZ(Math.PI / 2);
    const tire = new THREE.Mesh(tireGeo, this.matTire);
    tire.castShadow = true;
    wg.add(tire);

    if (whitewall) {
      const ww = new THREE.Mesh(
        new THREE.CylinderGeometry(radius * 0.72, radius * 0.72, width * 0.88, 18),
        new THREE.MeshStandardMaterial({ color: 0xfaf0dc, roughness: 0.5 })
      );
      ww.rotation.z = Math.PI / 2;
      wg.add(ww);
    }

    const rimMat = darkAlloy ? this.matDarkAlloy : this.matChrome;

    if (wireSpokes) {
      // Realistic Royal Enfield chrome rim + dark metallic hub/brake rotor + twin-row crossed wire spokes
      const hoop = new THREE.Mesh(new THREE.TorusGeometry(innerR, width * 0.13, 8, 24), this.matChrome);
      hoop.rotation.y = Math.PI / 2;
      const darkHub = new THREE.Mesh(
        new THREE.CylinderGeometry(radius * 0.21, radius * 0.21, width * 0.85, 14),
        this.matDarkAlloy
      );
      darkHub.rotation.z = Math.PI / 2;
      const brakeDisc = new THREE.Mesh(
        new THREE.CylinderGeometry(innerR * 0.68, innerR * 0.68, 0.018, 18),
        new THREE.MeshStandardMaterial({ color: 0x3b4048, metalness: 0.88, roughness: 0.3 })
      );
      brakeDisc.rotation.z = Math.PI / 2;
      brakeDisc.position.x = -width * 0.34;
      wg.add(hoop, darkHub, brakeDisc);
      const wireGeo = new THREE.CylinderGeometry(0.006, 0.006, innerR * 1.92, 5);
      for (let s = 0; s < 12; s++) {
        const sp = new THREE.Mesh(wireGeo, this.matChrome);
        sp.rotation.x = (s / 12) * Math.PI;
        sp.rotation.z = (s % 2 === 0 ? 0.07 : -0.07);
        wg.add(sp);
      }
    } else if (darkAlloy) {
      const hoop = new THREE.Mesh(new THREE.TorusGeometry(innerR, width * 0.12, 8, 22), rimMat);
      hoop.rotation.y = Math.PI / 2;
      const disc = new THREE.Mesh(
        new THREE.CylinderGeometry(innerR * 0.82, innerR * 0.82, width * 0.25, 18),
        new THREE.MeshStandardMaterial({ color: 0x7a808a, metalness: 0.84, roughness: 0.32 })
      );
      disc.rotation.z = Math.PI / 2;
      const hub = new THREE.Mesh(new THREE.CylinderGeometry(radius * 0.18, radius * 0.18, width * 0.72, 12), rimMat);
      hub.rotation.z = Math.PI / 2;
      wg.add(hoop, disc, hub);

      const spokeGeo = new THREE.BoxGeometry(width * 0.45, innerR * 1.9, radius * 0.075);
      for (let s = 0; s < 5; s++) {
        const sp = new THREE.Mesh(spokeGeo, rimMat);
        sp.rotation.x = (s / 5) * Math.PI;
        wg.add(sp);
      }
      if (yellowCaliper) {
        const cal = new THREE.Mesh(
          new THREE.BoxGeometry(width * 0.56, innerR * 0.58, innerR * 0.34),
          new THREE.MeshStandardMaterial({ color: 0xf4c414, roughness: 0.22, metalness: 0.28 })
        );
        cal.position.set(0, 0.04, -innerR * 0.55);
        wg.add(cal);
      }
    } else {
      const rim = new THREE.Mesh(new THREE.CylinderGeometry(innerR, innerR, width * 0.75, 16), rimMat);
      rim.rotation.z = Math.PI / 2;
      wg.add(rim);
      const spokeGeo = new THREE.BoxGeometry(width * 0.82, innerR * 1.85, radius * 0.14);
      for (let s = 0; s < 5; s++) {
        const sp = new THREE.Mesh(spokeGeo, rimMat);
        sp.rotation.x = (s / 5) * Math.PI;
        wg.add(sp);
      }
    }

    return wg;
  }

  _makeUnderShadow(w, l) {
    const geo = new THREE.PlaneGeometry(w, l);
    geo.rotateX(-Math.PI / 2);
    const m = new THREE.Mesh(geo, this.matUnderShadow);
    m.position.y = 0.028;
    return m;
  }

  /**
   * Builds a realistic 1/7.5 adult-proportion articulated 3D character matching Ananya, Maya,
   * Rohan, or Kabir with procedural fabric/denim bump maps, tapered forearms & calves,
   * anatomically sized hands/sneakers, mapped real face PNG, and a properly scaled open-face
   * retro helmet with tinted visor on motorcycles & scooters.
   */
  _buildCharacterRider(charSpec, pose = 'enfield') {
    const g = new THREE.Group();
    const isSlim = charSpec.build === 'slim';
    const isBomber = charSpec.sleeve === 'bomber';

    const matTop = new THREE.MeshStandardMaterial({
      color: charSpec.top,
      bumpMap: this.fabricBump,
      bumpScale: isBomber ? 0.008 : 0.016,
      roughness: isBomber ? 0.35 : 0.75,
      metalness: isBomber ? 0.14 : 0.02
    });
    const matInner = new THREE.MeshStandardMaterial({
      color: charSpec.inner,
      bumpMap: this.fabricBump,
      bumpScale: 0.014,
      roughness: 0.78
    });
    const matPants = new THREE.MeshStandardMaterial({
      color: charSpec.pants,
      bumpMap: this.denimBump,
      bumpScale: 0.018,
      roughness: 0.75,
      metalness: 0.02
    });
    const matSkin = new THREE.MeshStandardMaterial({ color: charSpec.skin, roughness: 0.58, metalness: 0.02 });
    const matShoe = new THREE.MeshStandardMaterial({ color: charSpec.shoes, roughness: 0.68 });
    const matShoeAcc = new THREE.MeshStandardMaterial({ color: charSpec.shoeAccent, roughness: 0.62 });
    const matHair = new THREE.MeshStandardMaterial({ color: charSpec.hair, roughness: 0.72 });
    const matVisor = new THREE.MeshPhysicalMaterial({
      color: 0x0c1420,
      transparent: true,
      opacity: 0.72,
      roughness: 0.06,
      metalness: 0.55,
      clearcoat: 1.0,
      envMapIntensity: 1.3
    });

    const isCar = pose === 'jeep' || pose === 'gt911';
    const leanFwd = pose === 'enfield' ? 0.22 : pose === 'vespa' ? 0.12 : -0.05;

    // Realistic tapered torso (narrower shoulders & waist)
    const torso = new THREE.Mesh(
      new THREE.CylinderGeometry(isSlim ? 0.132 : 0.154, isSlim ? 0.106 : 0.122, 0.48, 12),
      matTop
    );
    torso.position.set(0, 1.18, -0.32);
    torso.rotation.x = leanFwd;
    torso.scale.set(1.06, 1.0, 0.66);
    torso.castShadow = true;
    g.add(torso);

    const shoulders = new THREE.Mesh(
      new THREE.CapsuleGeometry(isSlim ? 0.068 : 0.080, isSlim ? 0.18 : 0.22, 6, 10),
      matTop
    );
    shoulders.rotation.z = Math.PI / 2;
    shoulders.scale.set(0.86, 1.0, 0.82);
    shoulders.position.set(0, 1.38, -0.27);
    g.add(shoulders);

    if (isBomber) {
      const innerPanel = new THREE.Mesh(new THREE.BoxGeometry(0.11, 0.40, 0.13), matInner);
      innerPanel.position.set(0, 1.18, -0.25);
      innerPanel.rotation.x = leanFwd;
      const hoodRoll = new THREE.Mesh(new THREE.TorusGeometry(0.092, 0.032, 6, 12), matInner);
      hoodRoll.rotation.x = Math.PI / 2 - 0.15;
      hoodRoll.position.set(0, 1.43, -0.29);
      g.add(innerPanel, hoodRoll);
    } else if (charSpec.id === 'maya') {
      const collar = new THREE.Mesh(new THREE.CylinderGeometry(0.068, 0.078, 0.065, 10, 1, true), matTop);
      collar.position.set(0, 1.44, -0.27);
      const zip = new THREE.Mesh(new THREE.BoxGeometry(0.014, 0.38, 0.015), matInner);
      zip.position.set(0, 1.19, -0.20);
      zip.rotation.x = leanFwd;
      g.add(collar, zip);
    } else if (charSpec.id === 'ananya') {
      const collar = new THREE.Mesh(new THREE.TorusGeometry(0.076, 0.022, 6, 12), matTop);
      collar.rotation.x = Math.PI / 2;
      collar.position.set(0, 1.42, -0.27);
      g.add(collar);
    }

    // Tapered upper arms & forearms gripping slim bars / steering wheel
    const handX = pose === 'enfield' ? 0.34 : pose === 'vespa' ? 0.30 : 0.20;
    const handY = pose === 'enfield' ? 1.13 : pose === 'vespa' ? 1.06 : 1.14;
    const handZ = pose === 'enfield' ? 0.36 : pose === 'vespa' ? 0.39 : 0.26;
    const forearmMat = charSpec.sleeve === 'short' || charSpec.sleeve === 'rolled' ? matSkin : matTop;

    for (const side of [-1, 1]) {
      const shX = side * (isSlim ? 0.165 : 0.192);
      const upperArm = new THREE.Mesh(
        new THREE.CylinderGeometry(isSlim ? 0.042 : 0.048, isSlim ? 0.035 : 0.040, 0.29, 8),
        matTop
      );
      upperArm.position.set(shX, 1.27, -0.14);
      upperArm.rotation.x = Math.PI * 0.35;
      upperArm.rotation.z = side * -0.14;
      g.add(upperArm);

      const forearm = new THREE.Mesh(
        new THREE.CylinderGeometry(isSlim ? 0.034 : 0.039, isSlim ? 0.024 : 0.028, 0.30, 8),
        forearmMat
      );
      forearm.position.set(side * (handX * 0.88), (1.27 + handY) * 0.49, (handZ - 0.14) * 0.56);
      forearm.rotation.x = Math.PI * 0.44;
      g.add(forearm);

      const hand = new THREE.Mesh(new THREE.SphereGeometry(0.034, 8, 8), matSkin);
      hand.scale.set(0.85, 1.1, 0.72);
      hand.position.set(side * handX, handY, handZ);
      g.add(hand);
    }

    if (!isCar) {
      // Tapered thighs, calves & anatomically sized sneakers
      const hipSpread = pose === 'enfield' ? 0.18 : 0.125;
      const footSpread = pose === 'enfield' ? 0.22 : 0.135;
      const footZ = pose === 'enfield' ? 0.02 : 0.09;
      const footY = pose === 'enfield' ? 0.36 : 0.37;
      for (const s of [-1, 1]) {
        const thigh = new THREE.Mesh(
          new THREE.CylinderGeometry(isSlim ? 0.060 : 0.068, isSlim ? 0.046 : 0.052, 0.38, 9),
          matPants
        );
        thigh.rotation.x = pose === 'enfield' ? Math.PI * 0.42 : Math.PI * 0.48;
        thigh.rotation.z = s * (pose === 'enfield' ? 0.13 : 0.02);
        thigh.position.set(s * hipSpread, 0.88, -0.15);

        const calf = new THREE.Mesh(
          new THREE.CylinderGeometry(isSlim ? 0.045 : 0.050, isSlim ? 0.033 : 0.037, 0.40, 9),
          matPants
        );
        calf.position.set(s * footSpread, 0.59, footZ);

        const shoe = new THREE.Mesh(new THREE.BoxGeometry(0.090, 0.064, 0.21), matShoe);
        shoe.position.set(s * footSpread, footY, footZ + 0.04);
        const sole = new THREE.Mesh(new THREE.BoxGeometry(0.094, 0.022, 0.216), matShoeAcc);
        sole.position.set(s * footSpread, footY - 0.03, footZ + 0.04);
        g.add(thigh, calf, shoe, sole);
      }
    }

    // Realistic Adult Neck + 1/7.5 Head (~0.23m tall) with Mapped Face Texture
    const neck = new THREE.Mesh(new THREE.CylinderGeometry(0.044, 0.050, 0.095, 10), matSkin);
    neck.position.set(0, 1.46, -0.25);
    g.add(neck);

    const headG = new THREE.Group();
    headG.position.set(0, 1.59, -0.24);

    const skull = new THREE.Mesh(new THREE.SphereGeometry(0.106, 16, 14), matSkin);
    skull.scale.set(0.86, 1.08, 0.94);
    skull.castShadow = true;
    headG.add(skull);

    const faceTex = this.textures.getCharacterFaceTexture(charSpec.id);
    const faceGeo = new THREE.SphereGeometry(0.110, 16, 14, -Math.PI * 0.34, Math.PI * 0.68, Math.PI * 0.18, Math.PI * 0.64);
    faceGeo.rotateY(Math.PI * 0.5);
    const faceMat = new THREE.MeshStandardMaterial({
      map: faceTex,
      transparent: true,
      roughness: 0.58,
      metalness: 0.02
    });
    const facePatch = new THREE.Mesh(faceGeo, faceMat);
    facePatch.scale.set(0.87, 1.09, 0.95);
    headG.add(facePatch);

    if (charSpec.hairStyle === 'ponytail') {
      const topHair = new THREE.Mesh(new THREE.SphereGeometry(0.112, 14, 10, 0, Math.PI * 2, 0, Math.PI * 0.54), matHair);
      topHair.scale.set(0.88, 1.06, 0.95);
      topHair.position.set(0, 0.015, -0.012);
      const tail = new THREE.Mesh(new THREE.CapsuleGeometry(0.036, 0.13, 5, 8), matHair);
      tail.position.set(0, -0.02, -0.125);
      tail.rotation.x = 0.45;
      headG.add(topHair, tail);
    } else if (charSpec.hairStyle === 'bob') {
      const bob = new THREE.Mesh(new THREE.SphereGeometry(0.118, 14, 12, 0, Math.PI * 2, 0, Math.PI * 0.74), matHair);
      bob.position.set(0, 0.01, -0.024);
      bob.scale.set(0.95, 1.12, 0.96);
      headG.add(bob);
    } else if (charSpec.hairStyle === 'fade') {
      const topFade = new THREE.Mesh(new THREE.CylinderGeometry(0.084, 0.094, 0.056, 12), matHair);
      topFade.position.set(0, 0.092, -0.006);
      headG.add(topFade);
    } else {
      const shortHair = new THREE.Mesh(new THREE.SphereGeometry(0.112, 14, 10, 0, Math.PI * 2, 0, Math.PI * 0.52), matHair);
      shortHair.scale.set(0.88, 1.06, 0.95);
      shortHair.position.set(0, 0.022, -0.012);
      headG.add(shortHair);
    }

    // Properly scaled Open-Face Helmet with Curved Tinted Visor on Royal Enfield & Vespa
    if (pose === 'enfield' || pose === 'vespa') {
      const matHelmet = new THREE.MeshPhysicalMaterial({
        color: pose === 'enfield' ? 0x113a26 : charSpec.helmet,
        roughness: 0.35,
        metalness: 0.42,
        clearcoat: 1.0,
        clearcoatRoughness: 0.08,
        envMapIntensity: 1.35
      });
      const shell = new THREE.Mesh(
        new THREE.SphereGeometry(0.132, 18, 14, 0, Math.PI * 2, 0, Math.PI * 0.60),
        matHelmet
      );
      shell.rotation.x = -0.32;
      shell.position.set(0, 0.018, -0.016);
      shell.castShadow = true;

      const brim = new THREE.Mesh(new THREE.TorusGeometry(0.128, 0.009, 6, 18), this.matChrome);
      brim.rotation.x = Math.PI / 2 - 0.32;
      brim.position.set(0, 0.024, -0.014);

      const visor = new THREE.Mesh(
        new THREE.CylinderGeometry(0.134, 0.134, 0.068, 16, 1, true, -Math.PI * 0.34, Math.PI * 0.68),
        matVisor
      );
      visor.position.set(0, 0.028, 0.005);

      headG.add(shell, brim, visor);
      this.riderHelmets.push(headG);
    }

    g.add(headG);
    return g;
  }

  /**
   * 1. AAA PROCEDURAL FALLBACK: Royal Enfield Classic 350 (Refined Realistic Proportions)
   */
  _buildRoyalEnfield() {
    const g = new THREE.Group();
    g.add(this._makeUnderShadow(1.15, 2.45));

    const matGreen = new THREE.MeshPhysicalMaterial({
      color: 0x0e3422,
      metalness: 0.75,
      roughness: 0.22,
      clearcoat: 1.0,
      clearcoatRoughness: 0.06,
      envMapIntensity: 1.4
    });
    const matGreenDouble = matGreen.clone();
    matGreenDouble.side = THREE.DoubleSide;
    const matLeather = new THREE.MeshStandardMaterial({
      color: 0x563421,
      bumpMap: this.fabricBump,
      bumpScale: 0.01,
      roughness: 0.38,
      metalness: 0.06
    });
    const matFrame = new THREE.MeshStandardMaterial({ color: 0x15181d, roughness: 0.42, metalness: 0.62 });
    const matGold = new THREE.MeshStandardMaterial({ color: 0xd4af5a, metalness: 0.85, roughness: 0.22 });
    const matAmber = new THREE.MeshBasicMaterial({ color: new THREE.Color(1.9, 1.05, 0.15) });

    this.enfieldWheels = [];
    const rearW = this._makeSpokedAlloyWheel(0.38, 0.19, { wireSpokes: true });
    rearW.position.set(0, 0.38, -0.78);
    g.add(rearW);
    this.enfieldWheels.push(rearW);

    const frameCurve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(0, 0.96, 0.44),
      new THREE.Vector3(0, 0.34, 0.34),
      new THREE.Vector3(0, 0.32, -0.26),
      new THREE.Vector3(0, 0.72, -0.35),
      new THREE.Vector3(0, 0.96, 0.44)
    ]);
    g.add(new THREE.Mesh(new THREE.TubeGeometry(frameCurve, 18, 0.023, 8, false), matFrame));

    // Finned single-cylinder chrome engine block & crankcase
    const crankcase = new THREE.Mesh(new THREE.CylinderGeometry(0.18, 0.19, 0.34, 14), this.matChrome);
    crankcase.rotation.z = Math.PI / 2;
    crankcase.position.set(0, 0.44, -0.02);
    g.add(crankcase);

    const cylCore = new THREE.Mesh(new THREE.CylinderGeometry(0.115, 0.125, 0.34, 12), matFrame);
    cylCore.position.set(0, 0.68, 0.05);
    g.add(cylCore);
    for (let f = 0; f < 7; f++) {
      const fin = new THREE.Mesh(new THREE.CylinderGeometry(0.165, 0.165, 0.015, 14), this.matChrome);
      fin.position.set(0, 0.55 + f * 0.044, 0.05);
      g.add(fin);
    }

    // Sculpted British Racing Green teardrop tank + chrome ROYAL ENFIELD badge panels
    const tankPts = [
      new THREE.Vector2(0.01, -0.36),
      new THREE.Vector2(0.12, -0.28),
      new THREE.Vector2(0.21, -0.08),
      new THREE.Vector2(0.23, 0.12),
      new THREE.Vector2(0.19, 0.28),
      new THREE.Vector2(0.08, 0.36),
      new THREE.Vector2(0.01, 0.38)
    ];
    const tankGeo = new THREE.LatheGeometry(tankPts, 20);
    tankGeo.rotateX(Math.PI / 2);
    const tank = new THREE.Mesh(tankGeo, matGreen);
    tank.scale.set(1.06, 0.88, 1.18);
    tank.position.set(0, 0.96, 0.18);
    tank.castShadow = true;
    g.add(tank);

    const cap = new THREE.Mesh(new THREE.CylinderGeometry(0.055, 0.06, 0.035, 12), this.matChrome);
    cap.position.set(0, 1.15, 0.24);
    g.add(cap);

    const badgeMat = new THREE.MeshStandardMaterial({
      map: this.textures.getRoyalEnfieldTankBadge(),
      transparent: true,
      metalness: 0.78,
      roughness: 0.18
    });
    for (const side of [-1, 1]) {
      const badge = new THREE.Mesh(new THREE.PlaneGeometry(0.42, 0.21), badgeMat);
      badge.position.set(side * 0.245, 0.96, 0.18);
      badge.rotation.y = side > 0 ? Math.PI / 2 : -Math.PI / 2;
      g.add(badge);
    }

    for (const side of [-1, 1]) {
      const box = new THREE.Mesh(new THREE.SphereGeometry(0.16, 12, 10), matGreen);
      box.scale.set(0.42, 0.95, 1.15);
      box.position.set(side * 0.18, 0.68, -0.36);
      const stripe = new THREE.Mesh(new THREE.BoxGeometry(0.02, 0.02, 0.22), matGold);
      stripe.position.set(side * 0.245, 0.68, -0.36);
      g.add(box, stripe);
    }

    // Twin stitched brown leather saddles + rear grab rail
    const riderSeat = new THREE.Mesh(new THREE.CapsuleGeometry(0.18, 0.26, 6, 12), matLeather);
    riderSeat.rotation.x = Math.PI / 2;
    riderSeat.scale.set(1.12, 0.62, 1.0);
    riderSeat.position.set(0, 0.88, -0.32);
    riderSeat.castShadow = true;

    const pillionSeat = new THREE.Mesh(new THREE.CapsuleGeometry(0.16, 0.22, 6, 12), matLeather);
    pillionSeat.rotation.x = Math.PI / 2;
    pillionSeat.scale.set(1.06, 0.58, 1.0);
    pillionSeat.position.set(0, 0.91, -0.74);
    pillionSeat.castShadow = true;
    g.add(riderSeat, pillionSeat);

    const grabCurve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(-0.18, 0.82, -0.78),
      new THREE.Vector3(-0.16, 0.96, -1.04),
      new THREE.Vector3(0.16, 0.96, -1.04),
      new THREE.Vector3(0.18, 0.82, -0.78)
    ]);
    g.add(new THREE.Mesh(new THREE.TubeGeometry(grabCurve, 12, 0.02, 8, false), matFrame));

    // Curved British Racing Green rear mudguard + twin chrome shocks
    const rearFender = new THREE.Mesh(
      new THREE.CylinderGeometry(0.42, 0.42, 0.23, 18, 1, true, Math.PI * 0.42, Math.PI * 0.68),
      matGreenDouble
    );
    rearFender.rotation.z = Math.PI / 2;
    rearFender.position.set(0, 0.38, -0.78);
    g.add(rearFender);

    // True parametric helical coil-over twin rear shocks + chain guard
    const matShockBody = new THREE.MeshStandardMaterial({ color: 0x1e222a, metalness: 0.72, roughness: 0.3 });
    for (const side of [-1, 1]) {
      const shock = createCoilSpring({
        radius: 0.036,
        height: 0.38,
        turns: 8,
        wireRadius: 0.007,
        material: this.matChrome,
        damperMaterial: matShockBody,
        capMaterial: this.matChrome
      });
      shock.position.set(side * 0.16, 0.62, -0.68);
      shock.rotation.x = 0.24;
      g.add(shock);
    }
    const chainGuard = new THREE.Mesh(new THREE.BoxGeometry(0.03, 0.09, 0.56), matShockBody);
    chainGuard.position.set(-0.145, 0.41, -0.52);
    g.add(chainGuard);

    // Chrome peashooter exhaust + cyan Nitro flame
    const exhCurve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(0.12, 0.62, 0.22),
      new THREE.Vector3(0.22, 0.34, 0.12),
      new THREE.Vector3(0.23, 0.34, -0.96)
    ]);
    g.add(new THREE.Mesh(new THREE.TubeGeometry(exhCurve, 16, 0.044, 10, false), this.matChrome));

    this.enfieldFlame = new THREE.Mesh(
      new THREE.ConeGeometry(0.16, 1.35, 10),
      new THREE.MeshBasicMaterial({ color: new THREE.Color(0.45, 2.2, 2.6), transparent: true, opacity: 0.9 })
    );
    this.enfieldFlame.rotation.x = -Math.PI / 2;
    this.enfieldFlame.position.set(0.23, 0.34, -1.62);
    this.enfieldFlame.visible = false;
    g.add(this.enfieldFlame);

    this.enfieldBrakeMat = new THREE.MeshBasicMaterial({ color: new THREE.Color(1.0, 0.14, 0.12) });
    const tailLamp = new THREE.Mesh(new THREE.CylinderGeometry(0.075, 0.075, 0.08, 12), this.enfieldBrakeMat);
    tailLamp.rotation.x = Math.PI / 2;
    tailLamp.position.set(0, 0.74, -1.16);
    g.add(tailLamp);
    for (const side of [-1, 1]) {
      const blink = new THREE.Mesh(new THREE.SphereGeometry(0.042, 8, 8), matAmber);
      blink.position.set(side * 0.18, 0.72, -1.12);
      g.add(blink);
    }
    const plate = new THREE.Mesh(
      new THREE.PlaneGeometry(0.26, 0.15),
      new THREE.MeshBasicMaterial({ map: this.textures.getLicensePlateTexture('GA 07'), side: THREE.DoubleSide })
    );
    plate.position.set(0, 0.56, -1.16);
    plate.rotation.y = Math.PI;
    g.add(plate);

    // Steering assembly (forks, upper-hugging fender, chrome casquette headlamp + PointLight)
    this.enfieldSteer = new THREE.Group();
    this.enfieldSteer.position.set(0, 1.06, 0.46);
    g.add(this.enfieldSteer);

    for (const side of [-1, 1]) {
      const upperFork = new THREE.Mesh(new THREE.CylinderGeometry(0.030, 0.030, 0.44, 10), matGreen);
      upperFork.position.set(side * 0.105, -0.2, 0.1);
      upperFork.rotation.x = -0.34;
      const lowerFork = new THREE.Mesh(new THREE.CylinderGeometry(0.022, 0.022, 0.44, 10), this.matChrome);
      lowerFork.position.set(side * 0.105, -0.54, 0.22);
      lowerFork.rotation.x = -0.34;
      const refl = new THREE.Mesh(new THREE.BoxGeometry(0.012, 0.08, 0.030), matAmber);
      refl.position.set(side * 0.132, -0.48, 0.21);
      this.enfieldSteer.add(upperFork, lowerFork, refl);
    }

    const frontFender = new THREE.Mesh(
      new THREE.CylinderGeometry(0.41, 0.41, 0.17, 16, 1, true, Math.PI * 0.22, Math.PI * 0.72),
      matGreenDouble
    );
    frontFender.rotation.z = Math.PI / 2;
    frontFender.position.set(0, -0.68, 0.29);
    this.enfieldSteer.add(frontFender);

    const frontW = this._makeSpokedAlloyWheel(0.38, 0.15, { wireSpokes: true });
    frontW.position.set(0, -0.68, 0.29);
    this.enfieldSteer.add(frontW);
    this.enfieldWheels.push(frontW);

    // Parametric slotted front brake disc + caliper on fork leg
    const enfieldRotorMat = new THREE.MeshStandardMaterial({ color: 0xbec5cf, metalness: 0.9, roughness: 0.26 });
    const enfieldCalMat = new THREE.MeshStandardMaterial({ color: 0x2a2e38, metalness: 0.75, roughness: 0.32 });
    const fBrake = createBrakeAssembly({ outerRadius: 0.17, rotorMaterial: enfieldRotorMat, caliperMaterial: enfieldCalMat, side: 1 });
    fBrake.position.set(0.088, -0.68, 0.29);
    this.enfieldSteer.add(fBrake);

    // Analog speedometer dial recessed into casquette top
    const enfieldDial = new THREE.Mesh(
      new THREE.CircleGeometry(0.052, 16),
      new THREE.MeshBasicMaterial({ map: getSpeedoDialTexture() })
    );
    enfieldDial.rotation.x = -Math.PI * 0.42;
    enfieldDial.position.set(0, 0.095, 0.10);
    this.enfieldSteer.add(enfieldDial);

    const casq = new THREE.Mesh(new THREE.CylinderGeometry(0.125, 0.118, 0.20, 16), matGreen);
    casq.rotation.x = Math.PI / 2;
    casq.position.set(0, -0.02, 0.13);
    const hlRing = new THREE.Mesh(new THREE.CylinderGeometry(0.128, 0.128, 0.055, 16), this.matChrome);
    hlRing.rotation.x = Math.PI / 2;
    hlRing.position.set(0, -0.02, 0.225);
    const hlLens = new THREE.Mesh(
      new THREE.CircleGeometry(0.112, 16),
      new THREE.MeshBasicMaterial({ color: new THREE.Color(2.4, 2.15, 1.6) })
    );
    hlLens.position.set(0, -0.02, 0.258);
    this.enfieldSteer.add(casq, hlRing, hlLens);

    const hlPoint = new THREE.PointLight(0xffde9c, 1.5, 16, 1.6);
    hlPoint.position.set(0, -0.08, 1.9);
    this.enfieldSteer.add(hlPoint);
    this.headlightPoints.push(hlPoint);

    for (const side of [-1, 1]) {
      const fBlink = new THREE.Mesh(new THREE.SphereGeometry(0.036, 8, 8), matAmber);
      fBlink.position.set(side * 0.18, -0.08, 0.18);
      this.enfieldSteer.add(fBlink);
    }

    const barCurve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(-0.38, 0.07, -0.08),
      new THREE.Vector3(-0.18, 0.09, 0.02),
      new THREE.Vector3(0.18, 0.09, 0.02),
      new THREE.Vector3(0.38, 0.07, -0.08)
    ]);
    this.enfieldSteer.add(new THREE.Mesh(new THREE.TubeGeometry(barCurve, 14, 0.017, 8, false), this.matChrome));

    for (const side of [-1, 1]) {
      const grip = new THREE.Mesh(new THREE.CylinderGeometry(0.022, 0.022, 0.12, 8), matFrame);
      grip.rotation.z = Math.PI / 2;
      grip.position.set(side * 0.34, 0.075, -0.06);
      const mStem = new THREE.Mesh(new THREE.CylinderGeometry(0.008, 0.008, 0.22, 6), this.matChrome);
      mStem.position.set(side * 0.23, 0.21, -0.01);
      mStem.rotation.z = side * -0.32;
      const mirror = new THREE.Mesh(new THREE.CylinderGeometry(0.058, 0.058, 0.020, 14), this.matChrome);
      mirror.rotation.x = Math.PI / 2;
      mirror.position.set(side * 0.29, 0.31, -0.01);
      // Chrome brake/clutch hand lever + braided cable curve
      const lever = new THREE.Mesh(new THREE.BoxGeometry(0.11, 0.012, 0.016), this.matChrome);
      lever.position.set(side * 0.30, 0.058, -0.015);
      lever.rotation.y = side * -0.18;
      const cableCurve = new THREE.CatmullRomCurve3([
        new THREE.Vector3(side * 0.26, 0.05, -0.02),
        new THREE.Vector3(side * 0.16, -0.06, 0.06),
        new THREE.Vector3(side * 0.08, -0.22, 0.04)
      ]);
      const cable = new THREE.Mesh(new THREE.TubeGeometry(cableCurve, 8, 0.0055, 5, false), matFrame);
      this.enfieldSteer.add(grip, mStem, mirror, lever, cable);
    }

    const coneGeo = new THREE.ConeGeometry(1.9, 10.5, 14, 1, true);
    coneGeo.rotateX(-Math.PI / 2);
    coneGeo.translate(0, 0, 5.4);
    const cone = new THREE.Mesh(
      coneGeo,
      new THREE.MeshBasicMaterial({
        color: 0xffd888,
        transparent: true,
        opacity: 0.045,
        blending: THREE.AdditiveBlending,
        side: THREE.FrontSide,
        depthWrite: false
      })
    );
    cone.scale.set(1.0, 0.24, 1.0);
    cone.position.set(0, -0.44, 0.3);
    cone.rotation.x = 0.07;
    this.enfieldSteer.add(cone);
    this.headlightCones.push(cone);

    const anchor = new THREE.Group();
    g.add(anchor);
    this.riderAnchors.enfield = { anchor, pose: 'enfield', offset: new THREE.Vector3(0, 0.02, -0.04) };

    return g;
  }

  /**
   * 2. AAA PROCEDURAL FALLBACK: Midnight 911 GT (Gloss Obsidian-Black Sports Coupe)
   */
  _buildMidnight911() {
    const g = new THREE.Group();
    g.add(this._makeUnderShadow(2.45, 4.85));
    const matPaint = new THREE.MeshPhysicalMaterial({
      color: 0x090b10,
      metalness: 0.45,
      roughness: 0.14,
      clearcoat: 1.0,
      clearcoatRoughness: 0.06,
      envMapIntensity: 0.6
    });
    const matMatte = new THREE.MeshStandardMaterial({ color: 0x15181e, roughness: 0.72, metalness: 0.2 });

    const prof = new THREE.Shape();
    prof.moveTo(-2.12, 0.28);
    prof.lineTo(2.14, 0.26);
    prof.quadraticCurveTo(2.24, 0.42, 2.08, 0.62);
    prof.quadraticCurveTo(1.52, 0.76, 0.96, 0.84);
    prof.lineTo(0.28, 1.32);
    prof.quadraticCurveTo(-0.36, 1.38, -1.16, 1.08);
    prof.quadraticCurveTo(-1.78, 0.96, -2.14, 0.82);
    prof.lineTo(-2.18, 0.44);
    prof.closePath();

    const bodyGeo = new THREE.ExtrudeGeometry(prof, {
      depth: 1.72,
      bevelEnabled: true,
      bevelThickness: 0.14,
      bevelSize: 0.08,
      bevelSegments: 4
    });
    bodyGeo.translate(0, 0, -0.86);
    bodyGeo.rotateY(-Math.PI / 2);
    const body = new THREE.Mesh(bodyGeo, matPaint);
    body.castShadow = true;
    body.receiveShadow = true;
    g.add(body);

    for (const sx of [-0.92, 0.92]) {
      const haunch = new THREE.Mesh(new THREE.CapsuleGeometry(0.22, 0.95, 6, 12), matPaint);
      haunch.rotation.x = Math.PI / 2;
      haunch.scale.set(0.65, 1.0, 0.95);
      haunch.position.set(sx, 0.72, -1.08);
      g.add(haunch);

      const mirror = new THREE.Mesh(new THREE.SphereGeometry(0.11, 10, 8), matPaint);
      mirror.scale.set(1.4, 0.7, 0.9);
      mirror.position.set(sx * 1.08, 0.96, 0.56);
      g.add(mirror);
    }

    const ws = new THREE.Mesh(new THREE.PlaneGeometry(1.56, 0.78), this.matTintedGlass);
    ws.position.set(0, 1.12, 0.66);
    ws.rotation.x = -0.94;
    const rearGlass = new THREE.Mesh(new THREE.PlaneGeometry(1.46, 0.92), this.matTintedGlass);
    rearGlass.position.set(0, 1.24, -0.78);
    rearGlass.rotation.x = -Math.PI + 1.22;
    g.add(ws, rearGlass);
    for (const sx of [-0.88, 0.88]) {
      const sideWin = new THREE.Mesh(new THREE.PlaneGeometry(1.22, 0.34), this.matTintedGlass);
      sideWin.position.set(sx, 1.12, -0.14);
      sideWin.rotation.y = sx > 0 ? Math.PI / 2 : -Math.PI / 2;
      g.add(sideWin);
    }

    const frontGrill = new THREE.Mesh(new THREE.BoxGeometry(1.78, 0.24, 0.08), matMatte);
    frontGrill.position.set(0, 0.39, 2.2);
    const splitter = new THREE.Mesh(new THREE.BoxGeometry(1.92, 0.05, 0.16), matMatte);
    splitter.position.set(0, 0.25, 2.22);
    const crest = new THREE.Mesh(
      new THREE.PlaneGeometry(0.16, 0.19),
      new THREE.MeshBasicMaterial({ map: this.textures.getGTCrestTexture(), transparent: true })
    );
    crest.position.set(0, 0.71, 1.98);
    crest.rotation.x = -1.25;
    g.add(frontGrill, splitter, crest);

    // Signature Slanted Oval 4-Point LED Matrix Headlights + Bumper DRL Bars
    const hlBezelMat = new THREE.MeshStandardMaterial({ color: 0x1a1e28, metalness: 0.85, roughness: 0.15 });
    const hlDotMat = new THREE.MeshBasicMaterial({ color: new THREE.Color(2.6, 2.7, 3.0) });
    for (const hx of [-0.72, 0.72]) {
      const housing = new THREE.Group();
      housing.position.set(hx, 0.74, 1.95);
      housing.rotation.x = -0.92;

      const bezel = new THREE.Mesh(new THREE.RingGeometry(0.145, 0.178, 18), this.matChrome);
      bezel.scale.set(0.84, 1.26, 1);
      const darkBack = new THREE.Mesh(new THREE.CircleGeometry(0.148, 16), hlBezelMat);
      darkBack.scale.set(0.84, 1.26, 1);
      darkBack.position.z = -0.004;
      housing.add(darkBack, bezel);

      // Iconic 4-point matrix LED dots around central projector
      const dotGeo = new THREE.CircleGeometry(0.026, 8);
      for (const [dx, dy] of [[-0.055, 0.068], [0.055, 0.068], [-0.055, -0.068], [0.055, -0.068]]) {
        const dot = new THREE.Mesh(dotGeo, hlDotMat);
        dot.position.set(dx, dy, 0.006);
        housing.add(dot);
      }
      const centerLens = new THREE.Mesh(new THREE.CircleGeometry(0.044, 10), hlDotMat);
      centerLens.position.z = 0.005;
      housing.add(centerLens);
      g.add(housing);

      const drl = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.032, 0.04), hlDotMat);
      drl.position.set(hx, 0.51, 2.22);
      g.add(drl);
    }

    const coneGeo = new THREE.ConeGeometry(2.0, 11.5, 12, 1, true);
    coneGeo.rotateX(-Math.PI / 2);
    coneGeo.translate(0, 0, 5.8);
    const cone = new THREE.Mesh(
      coneGeo,
      new THREE.MeshBasicMaterial({
        color: 0xdcf0ff,
        transparent: true,
        opacity: 0.038,
        blending: THREE.AdditiveBlending,
        side: THREE.FrontSide,
        depthWrite: false
      })
    );
    cone.scale.set(1.2, 0.2, 1.0);
    cone.position.set(0, 0.35, 2.2);
    cone.rotation.x = 0.06;
    g.add(cone);
    this.headlightCones.push(cone);
    const gtPoint = new THREE.PointLight(0xdcf0ff, 1.6, 22, 1.5);
    gtPoint.position.set(0, 0.72, 3.0);
    g.add(gtPoint);
    this.headlightPoints.push(gtPoint);

    // Procedural Sculpted NACA Airfoil GT Wing + Twin Swan-Neck Pylons & Endplates
    const gtWing = createSculptedGTWing({
      width: 1.66,
      paintMat: matPaint,
      metalMat: this.matDarkAlloy,
      endplateMat: matMatte
    });
    gtWing.position.set(0, 1.15, -2.04);
    g.add(gtWing);

    // Sculpted side intake ducts behind doors
    for (const sx of [-0.94, 0.94]) {
      const intake = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.24, 0.44), matMatte);
      intake.position.set(sx, 0.62, -0.68);
      g.add(intake);
    }

    this.gt911BrakeMat = new THREE.MeshBasicMaterial({ color: new THREE.Color(1.4, 0.1, 0.12) });
    const lightBar = new THREE.Mesh(new THREE.BoxGeometry(1.78, 0.085, 0.06), this.gt911BrakeMat);
    lightBar.position.set(0, 0.78, -2.23);
    g.add(lightBar);

    // Aerodynamic 4-fin rear diffuser + Quad brushed-titanium exhaust tips
    const diff = new THREE.Mesh(new THREE.BoxGeometry(1.74, 0.22, 0.14), matMatte);
    diff.position.set(0, 0.35, -2.21);
    g.add(diff);
    for (const fx of [-0.62, -0.22, 0.22, 0.62]) {
      const fin = new THREE.Mesh(new THREE.BoxGeometry(0.032, 0.22, 0.24), matMatte);
      fin.position.set(fx, 0.32, -2.25);
      g.add(fin);
    }

    this.gt911Flames = [];
    for (const ex of [-0.54, 0.54]) {
      for (const pairOff of [-0.085, 0.085]) {
        const tip = new THREE.Mesh(new THREE.CylinderGeometry(0.048, 0.052, 0.18, 12), this.matChrome);
        tip.rotation.x = Math.PI / 2;
        tip.position.set(ex + pairOff, 0.33, -2.29);
        g.add(tip);
      }

      const fl = new THREE.Mesh(
        new THREE.ConeGeometry(0.18, 1.5, 10),
        new THREE.MeshBasicMaterial({ color: new THREE.Color(0.45, 2.2, 2.6), transparent: true, opacity: 0.92 })
      );
      fl.rotation.x = -Math.PI / 2;
      fl.position.set(ex, 0.34, -2.95);
      fl.visible = false;
      g.add(fl);
      this.gt911Flames.push(fl);
    }

    const plate = new THREE.Mesh(
      new THREE.PlaneGeometry(0.38, 0.18),
      new THREE.MeshBasicMaterial({ map: this.textures.getLicensePlateTexture('GA 07'), side: THREE.DoubleSide })
    );
    plate.position.set(0, 0.56, -2.25);
    plate.rotation.y = Math.PI;
    g.add(plate);

    // 4 Dark Multi-Spoke Sports Wheels with Yellow Brake Calipers + Steerable Front Wheel Pivots
    this.gt911Wheels = [];
    this.gt911FrontSteerPivots = [];
    for (const wx of [-0.94, 0.94]) {
      for (const wz of [-1.28, 1.28]) {
        const w = this._makeSpokedAlloyWheel(0.39, 0.29, { darkAlloy: true, yellowCaliper: true });
        if (wz > 0) {
          const pivot = new THREE.Group();
          pivot.position.set(wx, 0.39, wz);
          pivot.add(w);
          g.add(pivot);
          this.gt911FrontSteerPivots.push(pivot);
        } else {
          w.position.set(wx, 0.39, wz);
          g.add(w);
        }
        this.gt911Wheels.push(w);
      }
    }

    const anchor = new THREE.Group();
    g.add(anchor);
    this.riderAnchors.gt911 = { anchor, pose: 'gt911', offset: new THREE.Vector3(0.34, -0.64, 0.12) };

    return g;
  }

  /**
   * 3. Classic Goan Vespa Scooter
   */
  _buildSculptedVespa() {
    const g = new THREE.Group();
    g.add(this._makeUnderShadow(1.05, 2.15));
    const spec = VEHICLE_SPECS.vespa;

    const matPaint = new THREE.MeshPhysicalMaterial({
      color: spec.bodyColor,
      metalness: 0.42,
      roughness: 0.18,
      clearcoat: 1.0,
      clearcoatRoughness: 0.06,
      envMapIntensity: 1.3
    });
    const matPaintDouble = matPaint.clone();
    matPaintDouble.side = THREE.DoubleSide;
    const matCream = new THREE.MeshPhysicalMaterial({
      color: spec.trimColor,
      roughness: 0.28,
      clearcoat: 0.72
    });
    const matSeat = new THREE.MeshStandardMaterial({
      color: 0x5c321d,
      bumpMap: this.fabricBump,
      bumpScale: 0.008,
      roughness: 0.38
    });

    this.vespaWheels = [];
    const rearW = this._makeSpokedAlloyWheel(0.29, 0.155, { whitewall: true });
    rearW.position.set(0, 0.29, -0.64);
    g.add(rearW);
    this.vespaWheels.push(rearW);

    const floorShape = new THREE.Shape();
    floorShape.moveTo(-0.22, -0.40);
    floorShape.quadraticCurveTo(-0.25, 0.0, -0.21, 0.40);
    floorShape.lineTo(0.21, 0.40);
    floorShape.quadraticCurveTo(0.25, 0.0, 0.22, -0.40);
    floorShape.closePath();
    const floorGeo = new THREE.ExtrudeGeometry(floorShape, { depth: 0.06, bevelEnabled: true, bevelThickness: 0.018, bevelSize: 0.018, bevelSegments: 3 });
    floorGeo.rotateX(Math.PI / 2);
    const floor = new THREE.Mesh(floorGeo, matPaint);
    floor.position.set(0, 0.29, 0.04);
    floor.castShadow = true;
    g.add(floor);

    // Parametric ribbed rubber floorboard runner rails + center tunnel mat + metal foot brake pedal
    const matRubber = new THREE.MeshStandardMaterial({ color: 0x1a1c20, roughness: 0.88, metalness: 0.04 });
    const tunnelMat = new THREE.Mesh(new THREE.BoxGeometry(0.12, 0.028, 0.62), matRubber);
    tunnelMat.position.set(0, 0.312, 0.03);
    g.add(tunnelMat);
    for (const rx of [-0.18, -0.11, 0.11, 0.18]) {
      const rail = new THREE.Mesh(new THREE.BoxGeometry(0.022, 0.018, 0.56), matRubber);
      rail.position.set(rx, 0.308, 0.04);
      const chromeBead = new THREE.Mesh(new THREE.BoxGeometry(0.008, 0.022, 0.58), this.matChrome);
      chromeBead.position.set(rx, 0.308, 0.04);
      g.add(rail, chromeBead);
    }
    const brakePedal = new THREE.Mesh(new THREE.BoxGeometry(0.055, 0.022, 0.085), matRubber);
    brakePedal.position.set(-0.15, 0.34, 0.22);
    brakePedal.rotation.x = 0.25;
    g.add(brakePedal);

    // Undercarriage engine block + chrome center kickstand
    const vespaEngine = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.22, 0.36), this.matDarkAlloy);
    vespaEngine.position.set(0.06, 0.32, -0.46);
    const kickstandCurve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(-0.13, 0.22, -0.18),
      new THREE.Vector3(-0.14, 0.14, -0.34),
      new THREE.Vector3(0.14, 0.14, -0.34),
      new THREE.Vector3(0.13, 0.22, -0.18)
    ]);
    g.add(vespaEngine, new THREE.Mesh(new THREE.TubeGeometry(kickstandCurve, 10, 0.011, 6, false), this.matChrome));

    const cowlPts = [
      new THREE.Vector2(0.01, -0.50),
      new THREE.Vector2(0.14, -0.42),
      new THREE.Vector2(0.23, -0.20),
      new THREE.Vector2(0.24, 0.06),
      new THREE.Vector2(0.19, 0.32),
      new THREE.Vector2(0.07, 0.46),
      new THREE.Vector2(0.01, 0.50)
    ];
    const cowlGeo = new THREE.LatheGeometry(cowlPts, 20);
    cowlGeo.rotateX(Math.PI / 2);

    const rearCore = new THREE.Mesh(cowlGeo, matPaint);
    rearCore.scale.set(0.92, 1.0, 1.02);
    rearCore.position.set(0, 0.55, -0.50);
    rearCore.castShadow = true;
    g.add(rearCore);

    for (const s of [-1, 1]) {
      const cheek = new THREE.Mesh(cowlGeo, matPaint);
      cheek.scale.set(0.40, 0.80, 0.90);
      cheek.position.set(s * 0.20, 0.53, -0.53);
      cheek.castShadow = true;
      g.add(cheek);

      const trimCurve = new THREE.CatmullRomCurve3([
        new THREE.Vector3(s * 0.23, 0.50, -0.90),
        new THREE.Vector3(s * 0.29, 0.55, -0.52),
        new THREE.Vector3(s * 0.22, 0.59, -0.15)
      ]);
      g.add(new THREE.Mesh(new THREE.TubeGeometry(trimCurve, 12, 0.012, 6, false), this.matChrome));

      // 4 sculpted horizontal chrome air-intake louvers on each side cowl
      for (let lv = 0; lv < 4; lv++) {
        const louver = new THREE.Mesh(new THREE.CapsuleGeometry(0.007, 0.20 - lv * 0.018, 4, 6), this.matChrome);
        louver.rotation.x = Math.PI / 2;
        louver.position.set(s * (0.285 - lv * 0.006), 0.49 - lv * 0.032, -0.62);
        g.add(louver);
      }
    }

    const shieldShape = new THREE.Shape();
    shieldShape.moveTo(-0.25, 0.0);
    shieldShape.quadraticCurveTo(-0.28, 0.44, -0.20, 0.82);
    shieldShape.quadraticCurveTo(0, 0.89, 0.20, 0.82);
    shieldShape.quadraticCurveTo(0.28, 0.44, 0.25, 0.0);
    shieldShape.closePath();
    const shieldGeo = new THREE.ExtrudeGeometry(shieldShape, { depth: 0.05, bevelEnabled: true, bevelThickness: 0.02, bevelSize: 0.018, bevelSegments: 3 });
    const shield = new THREE.Mesh(shieldGeo, matPaint);
    shield.position.set(0, 0.25, 0.43);
    shield.rotation.x = -0.18;
    shield.castShadow = true;
    g.add(shield);

    // Chrome perimeter beading along the Vespa front leg shield
    const shieldRimCurve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(-0.255, 0.27, 0.44),
      new THREE.Vector3(-0.275, 0.68, 0.37),
      new THREE.Vector3(0, 1.12, 0.29),
      new THREE.Vector3(0.275, 0.68, 0.37),
      new THREE.Vector3(0.255, 0.27, 0.44)
    ]);
    g.add(new THREE.Mesh(new THREE.TubeGeometry(shieldRimCurve, 18, 0.012, 6, false), this.matChrome));

    const horncast = new THREE.Mesh(new THREE.CapsuleGeometry(0.085, 0.48, 6, 12), matCream);
    horncast.position.set(0, 0.68, 0.48);
    horncast.rotation.x = -0.18;
    // Chrome vintage horn grille medallion on lower leg-shield nose
    const hornRing = new THREE.Mesh(new THREE.TorusGeometry(0.056, 0.011, 8, 16), this.matChrome);
    hornRing.position.set(0, 0.48, 0.525);
    hornRing.rotation.x = -0.18;
    const hornCore = new THREE.Mesh(new THREE.CylinderGeometry(0.048, 0.048, 0.02, 14), this.matDarkAlloy);
    hornCore.rotation.x = Math.PI / 2 - 0.18;
    hornCore.position.set(0, 0.48, 0.515);
    g.add(horncast, hornRing, hornCore);

    // Twin split stitched brown leather saddles + chrome rivets + grab rail + rear spare wheel
    const riderSaddle = new THREE.Mesh(new THREE.CapsuleGeometry(0.165, 0.22, 6, 12), matSeat);
    riderSaddle.rotation.x = Math.PI / 2;
    riderSaddle.scale.set(1.12, 0.62, 1.0);
    riderSaddle.position.set(0, 0.85, -0.30);
    riderSaddle.castShadow = true;

    const pillionSaddle = new THREE.Mesh(new THREE.CapsuleGeometry(0.15, 0.18, 6, 12), matSeat);
    pillionSaddle.rotation.x = Math.PI / 2;
    pillionSaddle.scale.set(1.05, 0.58, 1.0);
    pillionSaddle.position.set(0, 0.84, -0.68);
    pillionSaddle.castShadow = true;
    g.add(riderSaddle, pillionSaddle);

    // Chrome leather-seat rivet studs & passenger grab-handle loop
    const rivetGeo = new THREE.SphereGeometry(0.009, 6, 6);
    for (const s of [-1, 1]) {
      for (const rz of [-0.42, -0.30, -0.18]) {
        const rv = new THREE.Mesh(rivetGeo, this.matChrome);
        rv.position.set(s * 0.175, 0.81, rz);
        g.add(rv);
      }
    }
    const grabCurve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(-0.14, 0.82, -0.45),
      new THREE.Vector3(-0.13, 0.90, -0.50),
      new THREE.Vector3(0.13, 0.90, -0.50),
      new THREE.Vector3(0.14, 0.82, -0.45)
    ]);
    g.add(new THREE.Mesh(new THREE.TubeGeometry(grabCurve, 10, 0.011, 6, false), this.matDarkAlloy));

    const rackCurve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(-0.16, 0.72, -0.84),
      new THREE.Vector3(-0.16, 0.90, -1.04),
      new THREE.Vector3(0.16, 0.90, -1.04),
      new THREE.Vector3(0.16, 0.72, -0.84)
    ]);
    g.add(new THREE.Mesh(new THREE.TubeGeometry(rackCurve, 12, 0.018, 6, false), this.matChrome));

    const vespaSpare = this._makeSpokedAlloyWheel(0.24, 0.13, { whitewall: false });
    vespaSpare.rotation.y = Math.PI / 2;
    vespaSpare.position.set(0, 0.88, -1.06);
    g.add(vespaSpare);

    const plate = new THREE.Mesh(
      new THREE.PlaneGeometry(0.28, 0.16),
      new THREE.MeshBasicMaterial({ map: this.textures.getLicensePlateTexture('GA 07'), side: THREE.DoubleSide })
    );
    plate.position.set(0, 0.48, -1.06);
    plate.rotation.y = Math.PI;
    g.add(plate);

    this.vespaBrakeMat = new THREE.MeshBasicMaterial({ color: new THREE.Color(1.0, 0.14, 0.12) });
    const tailLight = new THREE.Mesh(new THREE.BoxGeometry(0.22, 0.1, 0.08), this.vespaBrakeMat);
    tailLight.position.set(0, 0.68, -1.05);
    g.add(tailLight);

    const exhaust = new THREE.Mesh(new THREE.CylinderGeometry(0.042, 0.055, 0.62, 10), this.matChrome);
    exhaust.rotation.x = Math.PI / 2;
    exhaust.position.set(0.28, 0.28, -0.78);
    g.add(exhaust);

    this.vespaFlame = new THREE.Mesh(
      new THREE.ConeGeometry(0.16, 1.25, 10),
      new THREE.MeshBasicMaterial({ color: new THREE.Color(0.5, 2.2, 2.6), transparent: true, opacity: 0.9 })
    );
    this.vespaFlame.rotation.x = -Math.PI / 2;
    this.vespaFlame.position.set(0.28, 0.28, -1.55);
    this.vespaFlame.visible = false;
    g.add(this.vespaFlame);

    this.vespaSteer = new THREE.Group();
    this.vespaSteer.position.set(0, 1.04, 0.44);
    g.add(this.vespaSteer);

    const fork = new THREE.Mesh(new THREE.CylinderGeometry(0.026, 0.026, 0.78, 10), this.matChrome);
    fork.position.set(0, -0.36, 0.08);
    fork.rotation.x = -0.22;
    // Parametric helical front trailing-link suspension spring beside fork
    const frontSpring = createCoilSpring({
      radius: 0.028,
      height: 0.22,
      turns: 6,
      wireRadius: 0.006,
      material: this.matChrome,
      damperMaterial: this.matDarkAlloy
    });
    frontSpring.position.set(0.085, -0.56, 0.18);
    frontSpring.rotation.x = -0.18;
    this.vespaSteer.add(fork, frontSpring);

    const mudguard = new THREE.Mesh(
      new THREE.CylinderGeometry(0.33, 0.33, 0.19, 16, 1, true, Math.PI * 0.22, Math.PI * 0.66),
      matPaintDouble
    );
    mudguard.rotation.z = Math.PI / 2;
    mudguard.position.set(0, -0.75, 0.2);
    mudguard.castShadow = true;
    // Chrome fender crest fin + sweeping chrome mudguard bumper bar
    const crestFin = new THREE.Mesh(new THREE.CapsuleGeometry(0.012, 0.12, 4, 8), this.matChrome);
    crestFin.rotation.x = Math.PI / 2 + 0.38;
    crestFin.position.set(0, -0.42, 0.35);
    const guardCurve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(-0.11, -0.66, 0.04),
      new THREE.Vector3(-0.12, -0.58, 0.44),
      new THREE.Vector3(0.0, -0.55, 0.55),
      new THREE.Vector3(0.12, -0.58, 0.44),
      new THREE.Vector3(0.11, -0.66, 0.04)
    ]);
    const mudBumper = new THREE.Mesh(new THREE.TubeGeometry(guardCurve, 14, 0.009, 6, false), this.matChrome);
    this.vespaSteer.add(mudguard, crestFin, mudBumper);

    const frontW = this._makeSpokedAlloyWheel(0.29, 0.155, { whitewall: true });
    frontW.position.set(0, -0.75, 0.2);
    this.vespaSteer.add(frontW);
    this.vespaWheels.push(frontW);

    const headset = new THREE.Mesh(new THREE.SphereGeometry(0.15, 14, 10), matPaint);
    headset.scale.set(1.5, 0.6, 0.88);
    headset.position.set(0, 0.05, 0.02);
    // Analog speedometer dial recessed into Vespa headset top
    const vespaDial = new THREE.Mesh(
      new THREE.CircleGeometry(0.048, 16),
      new THREE.MeshBasicMaterial({ map: getSpeedoDialTexture() })
    );
    vespaDial.rotation.x = -Math.PI * 0.45;
    vespaDial.position.set(0, 0.142, -0.01);
    this.vespaSteer.add(headset, vespaDial);

    const barCurve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(-0.36, 0.04, -0.05),
      new THREE.Vector3(-0.18, 0.06, 0.02),
      new THREE.Vector3(0.18, 0.06, 0.02),
      new THREE.Vector3(0.36, 0.04, -0.05)
    ]);
    this.vespaSteer.add(new THREE.Mesh(new THREE.TubeGeometry(barCurve, 12, 0.018, 8, false), this.matChrome));

    const gripMat = new THREE.MeshStandardMaterial({ color: 0x8e908a, roughness: 0.82 });
    for (const s of [-1, 1]) {
      const grip = new THREE.Mesh(new THREE.CylinderGeometry(0.024, 0.024, 0.12, 10), gripMat);
      grip.rotation.z = Math.PI / 2;
      grip.position.set(s * 0.31, 0.045, -0.038);
      const lever = new THREE.Mesh(new THREE.BoxGeometry(0.10, 0.011, 0.015), this.matChrome);
      lever.position.set(s * 0.28, 0.036, 0.01);
      lever.rotation.y = s * -0.18;
      const mStem = new THREE.Mesh(new THREE.CylinderGeometry(0.012, 0.012, 0.22, 6), this.matChrome);
      mStem.position.set(s * 0.25, 0.2, 0.04);
      mStem.rotation.z = s * -0.28;
      const mirror = new THREE.Mesh(new THREE.CylinderGeometry(0.075, 0.075, 0.025, 14), this.matChrome);
      mirror.rotation.x = Math.PI / 2;
      mirror.position.set(s * 0.31, 0.31, 0.05);
      this.vespaSteer.add(grip, lever, mStem, mirror);
    }

    const screen = new THREE.Mesh(
      new THREE.CylinderGeometry(0.38, 0.38, 0.34, 14, 1, true, -Math.PI * 0.26, Math.PI * 0.52),
      this.matGlass
    );
    screen.position.set(0, 0.29, -0.2);
    this.vespaSteer.add(screen);

    const hlRing = new THREE.Mesh(new THREE.CylinderGeometry(0.135, 0.135, 0.1, 16), this.matChrome);
    hlRing.rotation.x = Math.PI / 2;
    hlRing.position.set(0, 0.07, 0.14);
    const hlLens = new THREE.Mesh(
      new THREE.CircleGeometry(0.115, 16),
      new THREE.MeshBasicMaterial({ color: new THREE.Color(2.4, 2.1, 1.55) })
    );
    hlLens.position.set(0, 0.07, 0.195);
    this.vespaSteer.add(hlRing, hlLens);

    const coneGeo = new THREE.ConeGeometry(1.9, 10.5, 14, 1, true);
    coneGeo.rotateX(-Math.PI / 2);
    coneGeo.translate(0, 0, 5.4);
    const cone = new THREE.Mesh(
      coneGeo,
      new THREE.MeshBasicMaterial({
        color: 0xffd888,
        transparent: true,
        opacity: 0.045,
        blending: THREE.AdditiveBlending,
        side: THREE.FrontSide,
        depthWrite: false
      })
    );
    cone.scale.set(1.0, 0.24, 1.0);
    cone.position.set(0, -0.35, 0.28);
    cone.rotation.x = 0.08;
    this.vespaSteer.add(cone);
    this.headlightCones.push(cone);
    const vPoint = new THREE.PointLight(0xffde9c, 1.4, 15, 1.6);
    vPoint.position.set(0, -0.05, 1.7);
    this.vespaSteer.add(vPoint);
    this.headlightPoints.push(vPoint);

    const anchor = new THREE.Group();
    g.add(anchor);
    this.riderAnchors.vespa = { anchor, pose: 'vespa', offset: new THREE.Vector3(0, 0, 0) };

    return g;
  }

  /**
   * 4. Open-Top Coastal Beach Jeep
   */
  _buildSculptedJeep() {
    const g = new THREE.Group();
    g.add(this._makeUnderShadow(2.45, 4.1));
    const spec = VEHICLE_SPECS.jeep;

    const matPaint = new THREE.MeshPhysicalMaterial({
      color: spec.bodyColor,
      metalness: 0.34,
      roughness: 0.22,
      clearcoat: 1.0,
      clearcoatRoughness: 0.08
    });
    const matTrim = new THREE.MeshStandardMaterial({ color: 0x1a1c22, roughness: 0.55, metalness: 0.35 });
    const matSeat = new THREE.MeshStandardMaterial({
      color: 0xb68f60,
      bumpMap: this.fabricBump,
      bumpScale: 0.01,
      roughness: 0.62
    });

    const sideProf = new THREE.Shape();
    sideProf.moveTo(-1.62, 0.42);
    sideProf.lineTo(1.64, 0.42);
    sideProf.lineTo(1.64, 1.12);
    sideProf.lineTo(0.45, 1.18);
    sideProf.lineTo(0.32, 0.9);
    sideProf.lineTo(-0.78, 0.9);
    sideProf.lineTo(-0.88, 1.16);
    sideProf.lineTo(-1.62, 1.16);
    sideProf.closePath();

    const tubGeo = new THREE.ExtrudeGeometry(sideProf, {
      depth: 1.68,
      bevelEnabled: true,
      bevelThickness: 0.06,
      bevelSize: 0.05,
      bevelSegments: 3
    });
    tubGeo.translate(0, 0, -0.84);
    tubGeo.rotateY(-Math.PI / 2);
    const tub = new THREE.Mesh(tubGeo, matPaint);
    tub.castShadow = true;
    tub.receiveShadow = true;
    g.add(tub);

    const archGeo = new THREE.CylinderGeometry(0.56, 0.56, 0.38, 14, 1, false, 0, Math.PI);
    archGeo.rotateZ(Math.PI / 2);
    for (const fx of [-0.94, 0.94]) {
      for (const fz of [-1.04, 1.04]) {
        const arch = new THREE.Mesh(archGeo, matTrim);
        arch.position.set(fx, 0.56, fz);
        g.add(arch);
      }
    }

    for (let gx = -0.42; gx <= 0.42; gx += 0.14) {
      const slot = new THREE.Mesh(new THREE.BoxGeometry(0.055, 0.34, 0.05), matTrim);
      slot.position.set(gx, 0.92, 1.66);
      g.add(slot);
    }
    // Heavy matte-black off-road front bumper with steel winch drum & fairlead (matching vehicle-beach-jeep.png!)
    const bumper = new THREE.Mesh(new THREE.BoxGeometry(1.88, 0.16, 0.22), matTrim);
    bumper.position.set(0, 0.52, 1.76);
    const bullBar = new THREE.Mesh(new THREE.TorusGeometry(0.42, 0.036, 8, 16, Math.PI), matTrim);
    bullBar.position.set(0, 0.58, 1.80);
    const winchDrum = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.08, 0.34, 10), this.matChrome);
    winchDrum.rotation.z = Math.PI / 2;
    winchDrum.position.set(0, 0.64, 1.76);
    // Tow D-ring shackles + tubular steel rock-slider side steps
    for (const sx of [-0.52, 0.52]) {
      const shackle = new THREE.Mesh(new THREE.TorusGeometry(0.048, 0.013, 6, 12), this.matDarkAlloy);
      shackle.position.set(sx, 0.50, 1.88);
      g.add(shackle);
    }
    for (const sx of [-0.96, 0.96]) {
      const slider = new THREE.Mesh(new THREE.CylinderGeometry(0.032, 0.032, 1.38, 8), matTrim);
      slider.rotation.x = Math.PI / 2;
      slider.position.set(sx, 0.42, 0.0);
      g.add(slider);
    }
    g.add(bumper, bullBar, winchDrum);

    const dash = new THREE.Mesh(new THREE.BoxGeometry(1.56, 0.28, 0.32), matTrim);
    dash.position.set(0, 1.14, 0.48);
    g.add(dash);
    const gauge = new THREE.Mesh(
      new THREE.CircleGeometry(0.08, 12),
      new THREE.MeshBasicMaterial({ color: new THREE.Color(0.4, 1.8, 1.8) })
    );
    gauge.position.set(0.42, 1.18, 0.31);
    gauge.rotation.y = Math.PI;
    const steerWheel = new THREE.Mesh(new THREE.TorusGeometry(0.16, 0.022, 8, 16), matTrim);
    steerWheel.position.set(0.42, 1.24, 0.22);
    steerWheel.rotation.x = 0.4;
    g.add(gauge, steerWheel);

    const ws = new THREE.Mesh(new THREE.BoxGeometry(1.54, 0.54, 0.04), this.matGlass);
    ws.position.set(0, 1.44, 0.46);
    ws.rotation.x = -0.22;
    // Windshield wiper blades + A-pillar side mirrors
    for (const wx of [-0.36, 0.24]) {
      const wiper = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.018, 0.022), matTrim);
      wiper.position.set(wx, 1.24, 0.52);
      wiper.rotation.z = 0.18;
      g.add(wiper);
    }
    for (const sx of [-0.88, 0.88]) {
      const mBox = new THREE.Mesh(new THREE.BoxGeometry(0.11, 0.15, 0.05), matTrim);
      mBox.position.set(sx, 1.32, 0.48);
      g.add(mBox);
    }
    g.add(ws);

    for (const rx of [-0.76, 0.76]) {
      const cageCurve = new THREE.CatmullRomCurve3([
        new THREE.Vector3(rx, 1.05, 0.46),
        new THREE.Vector3(rx, 1.88, 0.32),
        new THREE.Vector3(rx, 1.88, -0.78),
        new THREE.Vector3(rx, 0.92, -1.42)
      ]);
      g.add(new THREE.Mesh(new THREE.TubeGeometry(cageCurve, 14, 0.042, 8, false), matTrim));
    }
    const crossBar = new THREE.Mesh(new THREE.CylinderGeometry(0.042, 0.042, 1.54, 8), matTrim);
    crossBar.rotation.z = Math.PI / 2;
    crossBar.position.set(0, 1.88, -0.76);
    g.add(crossBar);

    const surf = new THREE.Mesh(
      new THREE.CapsuleGeometry(0.24, 1.8, 6, 12),
      new THREE.MeshPhysicalMaterial({ color: 0x24c8c4, roughness: 0.16, clearcoat: 1.0 })
    );
    surf.rotation.x = Math.PI / 2;
    surf.scale.set(1.1, 1.0, 0.22);
    surf.position.set(-0.36, 1.98, -0.22);
    surf.castShadow = true;
    g.add(surf);

    // Procedural contoured bolstered bucket seats with headrests + 4 lifted off-road helical coil springs
    for (const sx of [-0.42, 0.42]) {
      const bucket = createContouredBucketSeat({ leatherMat: matSeat, frameMat: this.matChrome });
      bucket.position.set(sx, 0.78, -0.22);
      g.add(bucket);
    }
    const jeepSpringMat = new THREE.MeshStandardMaterial({ color: 0xe63946, metalness: 0.45, roughness: 0.35 });
    for (const wx of [-0.72, 0.72]) {
      for (const wz of [-1.04, 1.04]) {
        const coil = createCoilSpring({
          radius: 0.055,
          height: 0.32,
          turns: 6,
          wireRadius: 0.011,
          material: jeepSpringMat,
          damperMaterial: this.matDarkAlloy
        });
        coil.position.set(wx, 0.62, wz);
        g.add(coil);
      }
    }

    this.jeepWheels = [];
    this.jeepFrontSteerPivots = [];
    for (const wx of [-0.94, 0.94]) {
      for (const wz of [-1.04, 1.04]) {
        const w = this._makeSpokedAlloyWheel(0.44, 0.34);
        if (wz > 0) {
          const pivot = new THREE.Group();
          pivot.position.set(wx, 0.44, wz);
          pivot.add(w);
          g.add(pivot);
          this.jeepFrontSteerPivots.push(pivot);
        } else {
          w.position.set(wx, 0.44, wz);
          g.add(w);
        }
        this.jeepWheels.push(w);
      }
    }
    const spare = this._makeSpokedAlloyWheel(0.38, 0.24);
    spare.rotation.y = Math.PI / 2;
    spare.position.set(0, 0.9, -1.72);
    g.add(spare);

    const hlMat = new THREE.MeshBasicMaterial({ color: new THREE.Color(2.4, 2.1, 1.5) });
    const coneGeo = new THREE.ConeGeometry(1.8, 10.5, 12, 1, true);
    coneGeo.rotateX(-Math.PI / 2);
    coneGeo.translate(0, 0, 5.4);
    const coneMat = new THREE.MeshBasicMaterial({
      color: 0xffd888,
      transparent: true,
      opacity: 0.038,
      blending: THREE.AdditiveBlending,
      side: THREE.FrontSide,
      depthWrite: false
    });

    for (const hx of [-0.62, 0.62]) {
      const hlRing = new THREE.Mesh(new THREE.CylinderGeometry(0.15, 0.15, 0.08, 14), this.matChrome);
      hlRing.rotation.x = Math.PI / 2;
      hlRing.position.set(hx, 0.96, 1.65);
      const hl = new THREE.Mesh(new THREE.CircleGeometry(0.13, 14), hlMat);
      hl.position.set(hx, 0.96, 1.695);
      const c = new THREE.Mesh(coneGeo, coneMat);
      c.scale.set(1.0, 0.22, 1.0);
      c.position.set(hx, 0.45, 1.72);
      c.rotation.x = 0.07;
      g.add(hlRing, hl, c);
      this.headlightCones.push(c);
    }
    const jeepPoint = new THREE.PointLight(0xffde9c, 1.6, 20, 1.5);
    jeepPoint.position.set(0, 0.9, 2.7);
    g.add(jeepPoint);
    this.headlightPoints.push(jeepPoint);

    this.jeepBrakeMat = new THREE.MeshBasicMaterial({ color: new THREE.Color(1.0, 0.14, 0.12) });
    this.jeepFlames = [];
    for (const rx of [-0.68, 0.68]) {
      const bl = new THREE.Mesh(new THREE.BoxGeometry(0.26, 0.14, 0.08), this.jeepBrakeMat);
      bl.position.set(rx, 0.82, -1.65);
      g.add(bl);

      const fl = new THREE.Mesh(
        new THREE.ConeGeometry(0.19, 1.3, 10),
        new THREE.MeshBasicMaterial({ color: new THREE.Color(0.5, 2.2, 2.6), transparent: true, opacity: 0.9 })
      );
      fl.rotation.x = -Math.PI / 2;
      fl.position.set(rx * 0.72, 0.46, -2.18);
      fl.visible = false;
      g.add(fl);
      this.jeepFlames.push(fl);
    }

    const plate = new THREE.Mesh(
      new THREE.PlaneGeometry(0.36, 0.18),
      new THREE.MeshBasicMaterial({ map: this.textures.getLicensePlateTexture('GA 07'), side: THREE.DoubleSide })
    );
    plate.position.set(0, 0.54, -1.66);
    plate.rotation.y = Math.PI;
    g.add(plate);

    const anchor = new THREE.Group();
    g.add(anchor);
    this.riderAnchors.jeep = { anchor, pose: 'jeep', offset: new THREE.Vector3(0.42, 0.02, 0.08) };

    return g;
  }

  _buildFloatingWaypointArrow() {
    const pivot = new THREE.Group();
    pivot.position.set(0, 2.95, 0.35);

    const arrowMat = new THREE.MeshStandardMaterial({
      color: 0xffd166,
      emissive: 0xff9a44,
      emissiveIntensity: 0.65,
      roughness: 0.28,
      metalness: 0.35
    });
    this.waypointArrowMat = arrowMat;

    const shape = new THREE.Shape();
    shape.moveTo(0, 0.72);
    shape.lineTo(0.46, 0.08);
    shape.lineTo(0.18, 0.08);
    shape.lineTo(0.18, -0.58);
    shape.lineTo(-0.18, -0.58);
    shape.lineTo(-0.18, 0.08);
    shape.lineTo(-0.46, 0.08);
    shape.closePath();

    const arrowGeo = new THREE.ExtrudeGeometry(shape, {
      depth: 0.14,
      bevelEnabled: true,
      bevelThickness: 0.03,
      bevelSize: 0.025,
      bevelSegments: 2
    });
    arrowGeo.rotateX(Math.PI / 2);
    arrowGeo.translate(0, 0.07, 0);

    const mesh = new THREE.Mesh(arrowGeo, arrowMat);
    mesh.rotation.x = 0.28;
    pivot.add(mesh);
    return pivot;
  }

  _initSkidmarksAndSmoke() {
    this.skids = [];
    this.skidIdx = 0;
    this.skidCooldown = 0;
    const skidGeo = new THREE.PlaneGeometry(0.38, 1.42);
    skidGeo.rotateX(-Math.PI / 2);
    const skidMat = new THREE.MeshBasicMaterial({
      color: 0x050408,
      transparent: true,
      opacity: 0.72,
      depthWrite: false,
      polygonOffset: true,
      polygonOffsetFactor: -2
    });
    for (let i = 0; i < 64; i++) {
      const m = new THREE.Mesh(skidGeo, skidMat.clone());
      m.visible = false;
      this.scene.add(m);
      this.skids.push({ mesh: m, life: 0, maxLife: 4.5 });
    }

    this.smokePuffs = [];
    this.smokeIdx = 0;
    this.smokeCooldown = 0;
    const smokeTex = this.textures.getSmokePuffTexture();
    for (let i = 0; i < 28; i++) {
      const mat = new THREE.SpriteMaterial({
        map: smokeTex,
        color: 0xffdfba,
        transparent: true,
        opacity: 0,
        depthWrite: false
      });
      const sp = new THREE.Sprite(mat);
      sp.visible = false;
      this.scene.add(sp);
      this.smokePuffs.push({ sprite: sp, life: 0, maxLife: 0.75, vx: 0, vy: 0, vz: 0 });
    }
  }

  _emitSkidAndSmoke(fwdX, fwdZ, rightX, rightZ, isOffroad, isNitro) {
    const isCar = !this.spec.isMoto;
    const offsets = isCar ? [-0.88, 0.88] : [0];
    const rearOff = this.type === 'gt911' ? -1.28 : this.type === 'jeep' ? -1.04 : this.type === 'enfield' ? -0.78 : -0.66;

    if (this.skidCooldown <= 0 && this.onRoad) {
      this.skidCooldown = 0.045;
      for (const lat of offsets) {
        const sk = this.skids[this.skidIdx];
        this.skidIdx = (this.skidIdx + 1) % this.skids.length;
        sk.life = sk.maxLife;
        sk.mesh.visible = true;
        sk.mesh.material.opacity = 0.72;
        sk.mesh.position.set(
          this.position.x + fwdX * rearOff + rightX * lat,
          this.position.y + 0.092,
          this.position.z + fwdZ * rearOff + rightZ * lat
        );
        sk.mesh.rotation.y = this.yaw;
      }
    }

    if (this.smokeCooldown <= 0) {
      this.smokeCooldown = 0.04;
      for (const lat of offsets) {
        const p = this.smokePuffs[this.smokeIdx];
        this.smokeIdx = (this.smokeIdx + 1) % this.smokePuffs.length;
        p.life = p.maxLife;
        p.sprite.visible = true;
        p.sprite.material.color.setHex(isNitro ? 0x9cf7ff : isOffroad ? 0xf2c27e : 0xffdfba);
        p.sprite.material.opacity = 0.56;
        p.sprite.scale.setScalar(0.65);
        p.sprite.position.set(
          this.position.x + fwdX * rearOff + rightX * lat,
          this.position.y + 0.3,
          this.position.z + fwdZ * rearOff + rightZ * lat
        );
        p.vx = -fwdX * 2.2 + (Math.random() - 0.5) * 1.4;
        p.vy = 1.1 + Math.random() * 0.9;
        p.vz = -fwdZ * 2.2 + (Math.random() - 0.5) * 1.4;
      }
    }
  }

  _updateEffects(dt) {
    for (let i = 0; i < this.skids.length; i++) {
      const sk = this.skids[i];
      if (sk.life > 0) {
        sk.life -= dt;
        if (sk.life <= 0) sk.mesh.visible = false;
        else if (sk.life < 1.2) sk.mesh.material.opacity = (sk.life / 1.2) * 0.72;
      }
    }
    for (let i = 0; i < this.smokePuffs.length; i++) {
      const p = this.smokePuffs[i];
      if (p.life > 0) {
        p.life -= dt;
        if (p.life <= 0) {
          p.sprite.visible = false;
        } else {
          p.sprite.position.x += p.vx * dt;
          p.sprite.position.y += p.vy * dt;
          p.sprite.position.z += p.vz * dt;
          const k = 1 - p.life / p.maxLife;
          p.sprite.scale.setScalar(0.65 + k * 2.4);
          p.sprite.material.opacity = (1 - k) * 0.52;
        }
      }
    }
  }

  setCharacter(charId) {
    this.characterId = CHARACTER_ROSTER[charId] ? charId : 'kabir';
    const charSpec = CHARACTER_ROSTER[this.characterId];
    this.riderHelmets = [];
    this.activeRiggedRiders = [];

    const riggedAsset = this.riggedCharacterAssets[this.characterId];
    const useRiggedGlb = Boolean(riggedAsset && (this.highShadows || !riggedAsset.config?.highQualityOnly));

    for (const key of Object.keys(this.riderAnchors)) {
      const entry = this.riderAnchors[key];
      while (entry.anchor.children.length > 0) {
        entry.anchor.remove(entry.anchor.children[0]);
      }

      if (useRiggedGlb) {
        const ctrl = new RiggedCharacterController(riggedAsset, { highShadows: this.highShadows });
        const glbOffset = entry.offset.clone();
        // Fine-tune seated saddle alignment for rigged skeletons (Kabir & Maya)
        if (entry.pose === 'vespa') {
          glbOffset.y = Math.max(0.16, entry.offset.y - 0.02);
          glbOffset.z -= 0.09;
        } else if (entry.pose === 'enfield' || entry.pose === 'moto') {
          glbOffset.set(0, 0.22, -0.26);
        }
        ctrl.root.position.copy(glbOffset);
        ctrl.updateSeatedPose(entry.pose, 0, 0, 0);
        entry.anchor.add(ctrl.root);
        this.activeRiggedRiders.push({ ctrl, pose: entry.pose });
      } else {
        const rider = this._buildCharacterRider(charSpec, entry.pose);
        rider.position.copy(entry.offset);
        entry.anchor.add(rider);
      }
    }
  }

  setTimeOfDay(mode) {
    this.timeOfDay = mode || 'golden';
    const isNight = this.timeOfDay === 'night';
    const isDay = this.timeOfDay === 'day';
    const coneOp = isNight ? 0.16 : isDay ? 0.014 : 0.045;
    const ptInt = isNight ? 5.2 : isDay ? 0.25 : 1.5;
    const ptDist = isNight ? 34 : 18;
    for (const c of this.headlightCones) {
      if (c.material) c.material.opacity = coneOp;
    }
    for (const p of this.headlightPoints) {
      p.intensity = ptInt;
      p.distance = ptDist;
    }
  }

  setVehicleType(type) {
    this.type = VEHICLE_SPECS[type] ? type : 'enfield';
    this.spec = VEHICLE_SPECS[this.type];
    this._syncVehicleVisibility();
    this.waypointArrow.position.y = this.type === 'jeep' ? 3.28 : this.type === 'gt911' ? 2.65 : 2.98;
  }

  addNitro(amount = 45) {
    this.nitro = Math.min(100, this.nitro + amount);
  }

  applyMinorPenalty(normalX, normalZ, factor = 0.72) {
    if (this.invulnTimer > 0) return false;
    this.invulnTimer = 0.6;
    this.cameraShake = 0.42;
    this.velocity.multiplyScalar(factor);
    this.speed *= factor;
    this.velocity.x += normalX * 2.2;
    this.velocity.z += normalZ * 2.2;
    this.pitchVel += 1.4;
    return true;
  }

  resetTo(transform) {
    this.position.copy(transform.position);
    this.yaw = transform.yaw;
    this.velocity.set(0, 0, 0);
    this.speed = 0;
    this.prevSpeed = 0;
    this.leanAngle = 0;
    this.leanVel = 0;
    this.pitchAngle = 0;
    this.pitchVel = 0;
    this.steerVisual = 0;
    this.lateralSlip = 0;
    this.nitro = 100;
    this.isBoosting = false;
    this.invulnTimer = 0;
    this.cameraShake = 0;
    this.camDriftOffset = 0;
    this.camInitialized = false;
    this._syncTransform(0);
  }

  updateWaypointArrow(targetPos, colorHex, elapsed) {
    if (!targetPos) {
      this.waypointArrow.visible = false;
      return;
    }
    this.waypointArrow.visible = true;
    this.waypointArrowMat.color.setHex(colorHex || 0xffd166);
    this.waypointArrowMat.emissive.setHex(colorHex || 0xff9a44);

    const desiredWorldYaw = Math.atan2(targetPos.x - this.position.x, targetPos.z - this.position.z);
    this.waypointArrow.rotation.y = desiredWorldYaw - this.yaw;
    const baseY = this.type === 'jeep' ? 3.28 : this.type === 'gt911' ? 2.65 : 2.98;
    this.waypointArrow.position.y = baseY + Math.sin(elapsed * 5.2) * 0.16;
  }

  update(dt, input, world, elapsed, locked = false) {
    if (this.invulnTimer > 0) this.invulnTimer = Math.max(0, this.invulnTimer - dt);
    if (this.cameraShake > 0) this.cameraShake = Math.max(0, this.cameraShake - dt * 1.7);
    if (this.skidCooldown > 0) this.skidCooldown -= dt;
    if (this.smokeCooldown > 0) this.smokeCooldown -= dt;

    const spec = this.spec;
    const throttle = locked ? 0 : input.throttle;
    const brake = locked ? 1 : input.brake;
    const steer = locked ? 0 : input.steer;
    const wantNitro = !locked && input.nitro && throttle > 0.1 && this.nitro > 4;

    this.isBoosting = wantNitro;
    if (this.isBoosting) this.nitro = Math.max(0, this.nitro - dt * 30);
    else this.nitro = Math.min(100, this.nitro + dt * 7.5);

    const fwdX = Math.sin(this.yaw);
    const fwdZ = Math.cos(this.yaw);
    const rightX = -fwdZ;
    const rightZ = fwdX;

    let fwdVel = this.velocity.x * fwdX + this.velocity.z * fwdZ;
    let latVel = this.velocity.x * rightX + this.velocity.z * rightZ;

    this.isBraking = brake > 0.1 && fwdVel > 0.5;
    const boostAccel = this.isBoosting ? 1.58 : 1.0;

    if (throttle > 0.05) fwdVel += throttle * spec.accel * boostAccel * dt;
    if (brake > 0.05) {
      if (fwdVel > 0.6) fwdVel = Math.max(0, fwdVel - brake * spec.brakeDecel * dt);
      else if (!locked) fwdVel -= brake * (spec.accel * 0.55) * dt;
    }

    const drag = this.onRoad ? spec.coastDrag : spec.offroadDrag;
    if (throttle < 0.05 && brake < 0.05) {
      fwdVel -= Math.sign(fwdVel) * Math.min(Math.abs(fwdVel), drag * dt);
    }

    const topSpd = (this.onRoad ? spec.maxSpeed : spec.maxSpeed * 0.8) + (this.isBoosting ? spec.nitroBonus : 0);
    fwdVel = THREE.MathUtils.clamp(fwdVel, -spec.maxReverse, topSpd);

    const absSpd = Math.abs(fwdVel);
    if (absSpd > 0.25) {
      const sf = THREE.MathUtils.clamp(absSpd / 9.0, 0.25, 1.0);
      const damp = THREE.MathUtils.lerp(1.0, 0.7, absSpd / (spec.maxSpeed + spec.nitroBonus));
      const dirSign = fwdVel >= 0 ? 1 : -1;
      this.yaw -= steer * spec.steerSpeed * sf * damp * dirSign * dt;
    }

    const nFwdX = Math.sin(this.yaw);
    const nFwdZ = Math.cos(this.yaw);
    const nRightX = -nFwdZ;
    const nRightZ = nFwdX;

    const sharpTurn = absSpd > 15 && Math.abs(steer) > 0.65;
    const latGrip = sharpTurn ? 5.8 : 10.5;
    latVel *= Math.exp(-latGrip * dt);
    if (sharpTurn) latVel += steer * 3.8 * dt;
    this.lateralSlip = latVel;

    this.velocity.x = nFwdX * fwdVel + nRightX * latVel;
    this.velocity.z = nFwdZ * fwdVel + nRightZ * latVel;
    const longitudinalAccel = (fwdVel - this.prevSpeed) / Math.max(0.005, dt);
    this.prevSpeed = fwdVel;
    this.speed = fwdVel;

    this.position.x += this.velocity.x * dt;
    this.position.z += this.velocity.z * dt;

    const col = world.resolveCollision(this.position, spec.radius);
    if (col.hit) {
      this.velocity.multiplyScalar(0.55);
      this.speed *= 0.55;
    }

    this.onRoad = col.roadInfo.onRoad;
    this.currentZone = col.roadInfo.zone;
    const targetY = world.getGroundHeight(this.position.x, this.position.z);
    this.position.y = THREE.MathUtils.lerp(this.position.y, targetY, 1 - Math.exp(-16 * dt));

    // Spring-damper pitch & roll
    const targetPitch = THREE.MathUtils.clamp(-longitudinalAccel * 0.0038, -0.095, 0.11);
    this.pitchVel += ((targetPitch - this.pitchAngle) * 52 - this.pitchVel * 9.5) * dt;
    this.pitchAngle += this.pitchVel * dt;

    const sr = THREE.MathUtils.clamp(absSpd / 16, 0, 1);
    const targetLean = -steer * spec.maxLean * sr;
    const leanStiff = spec.isMoto ? 48 : 38;
    this.leanVel += ((targetLean - this.leanAngle) * leanStiff - this.leanVel * 9.0) * dt;
    this.leanAngle += this.leanVel * dt;

    this.steerVisual = THREE.MathUtils.lerp(this.steerVisual, -steer * THREE.MathUtils.lerp(0.42, 0.16, sr), 1 - Math.exp(-12 * dt));
    const wheelR = this.type === 'jeep' ? 0.44 : this.type === 'vespa' ? 0.31 : 0.39;
    this.wheelSpin += (this.speed / wheelR) * dt;

    const emitSmoke = (sharpTurn && absSpd > 17) || (this.isBraking && absSpd > 14) || this.isBoosting || (!this.onRoad && absSpd > 11);
    if (emitSmoke) {
      this._emitSkidAndSmoke(nFwdX, nFwdZ, nRightX, nRightZ, !this.onRoad, this.isBoosting);
    }
    this._updateEffects(dt);

    // HDR brake lights
    const brR = this.isBraking ? 2.8 : 0.88;
    const brG = this.isBraking ? 0.24 : 0.1;
    const brB = this.isBraking ? 0.18 : 0.08;
    this.enfieldBrakeMat.color.setRGB(brR, brG, brB);
    this.gt911BrakeMat.color.setRGB(this.isBraking ? 3.2 : 1.25, brG, brB);
    this.vespaBrakeMat.color.setRGB(brR, brG, brB);
    this.jeepBrakeMat.color.setRGB(brR, brG, brB);

    const flScale = 0.8 + Math.sin(elapsed * 48) * 0.3;
    this.enfieldFlame.visible = this.type === 'enfield' && this.isBoosting;
    this.enfieldFlame.scale.set(1, flScale, 1);
    this.vespaFlame.visible = this.type === 'vespa' && this.isBoosting;
    this.vespaFlame.scale.set(1, flScale, 1);
    for (const fl of this.jeepFlames) {
      fl.visible = this.type === 'jeep' && this.isBoosting;
      fl.scale.set(1, flScale, 1);
    }
    for (const fl of this.gt911Flames) {
      fl.visible = this.type === 'gt911' && this.isBoosting;
      fl.scale.set(1, flScale, 1);
    }

    this._syncTransform(elapsed);
  }

  _syncTransform(elapsed) {
    const hum = Math.sin(elapsed * (this.type === 'enfield' ? 28 : 22)) * (Math.abs(this.speed) < 0.8 ? 0.006 : 0.002);
    this.root.position.set(this.position.x, this.position.y + hum, this.position.z);
    this.root.rotation.y = this.yaw;
    this.leanPivot.rotation.z = this.leanAngle;
    this.leanPivot.rotation.x = this.pitchAngle;

    // Front wheel steering & handlebar turn
    this.enfieldSteer.rotation.y = this.steerVisual;
    this.vespaSteer.rotation.y = this.steerVisual;
    for (const p of this.gt911FrontSteerPivots) p.rotation.y = this.steerVisual * 0.72;
    for (const p of this.jeepFrontSteerPivots) p.rotation.y = this.steerVisual * 0.72;

    // Rider helmet tilts naturally into corners!
    for (const head of this.riderHelmets) {
      head.rotation.z = -this.leanAngle * 0.35;
      head.rotation.y = this.steerVisual * 0.45;
    }

    // Speed-synced wheel spin
    for (const w of this.enfieldWheels) w.rotation.x = this.wheelSpin;
    for (const w of this.gt911Wheels) w.rotation.x = this.wheelSpin;
    for (const w of this.vespaWheels) w.rotation.x = this.wheelSpin;
    for (const w of this.jeepWheels) w.rotation.x = this.wheelSpin;

    // Animate live rigged GLB player skeleton seated on vehicle (head look + corner lean + handlebar grip)
    for (const rr of this.activeRiggedRiders) {
      rr.ctrl.updateSeatedPose(rr.pose, this.steerVisual, this.leanAngle, elapsed);
    }

    // Sync any active external GLB vehicle wheel & steerable handlebar nodes
    const ov = this.glbOverrides[this.type];
    if (ov) {
      for (const w of ov.spinWheels) w.rotation.x = this.wheelSpin;
      for (const w of ov.steerWheels) w.rotation.y = this.steerVisual * 0.72;
      if (ov.steerNodes) {
        for (const s of ov.steerNodes) s.rotation.y = this.steerVisual * 0.65;
      }
    }
  }

  updateCamera(camera, mode, dt, elapsed, cameraMode = 'chase') {
    const fwdX = Math.sin(this.yaw);
    const fwdZ = Math.cos(this.yaw);
    const rightX = -fwdZ;
    const rightZ = fwdX;
    const topMax = this.spec.maxSpeed + this.spec.nitroBonus;
    const sr = THREE.MathUtils.clamp(Math.abs(this.speed) / topMax, 0, 1);

    if (!this._desiredPos) {
      this._desiredPos = new THREE.Vector3();
      this._desiredLook = new THREE.Vector3();
    }

    if (mode === 'menu') {
      const ang = this.yaw + 2.52 + Math.sin(elapsed * 0.28) * 0.36;
      const dist = !this.spec.isMoto ? 6.15 : 4.75;
      const cx = this.position.x - Math.sin(ang) * dist;
      const cz = this.position.z - Math.cos(ang) * dist;
      camera.position.set(cx, this.position.y + (this.type === 'gt911' ? 1.72 : 1.95) + Math.sin(elapsed * 0.4) * 0.1, cz);

      const shift = camera.aspect > 1.15 ? 1.25 : 0;
      const dx = this.position.x - cx;
      const dz = this.position.z - cz;
      const len = Math.max(0.01, Math.hypot(dx, dz));
      camera.lookAt(this.position.x + (dz / len) * shift, this.position.y + 1.02, this.position.z + (-dx / len) * shift);
      if (Math.abs(camera.fov - 50) > 0.05) {
        camera.fov = 50;
        camera.updateProjectionMatrix();
      }
      this.camInitialized = false;
      return;
    }

    // Mobile & compact screen detection: apply tighter zoom & closer distance for crisp visibility!
    const isMobileZoom =
      Math.min(window.innerWidth, window.innerHeight) <= 520 ||
      camera.aspect < 1.35 ||
      'ontouchstart' in window ||
      (navigator.maxTouchPoints || 0) > 0;

    const targetDriftLag =
      cameraMode === 'hood'
        ? 0
        : THREE.MathUtils.clamp(this.lateralSlip * 0.25 + this.leanAngle * 1.25, -1.25, 1.25);
    this.camDriftOffset = THREE.MathUtils.lerp(this.camDriftOffset, targetDriftLag, 1 - Math.exp(-5.5 * dt));

    const baseDist = this.type === 'gt911' ? 6.6 : this.type === 'jeep' ? 6.7 : 5.55;
    const baseH = this.type === 'gt911' ? 2.45 : this.type === 'jeep' ? 3.0 : 2.55;

    let posLerp = 9.0;
    let lookLerp = 13.0;
    let targetFov = 54;

    if (cameraMode === 'hood') {
      // Camera Mode 2: Hood / Handlebar Action Cam (ultra-clear forward view & speed sensation)
      const fwdOffset = this.spec.isMoto ? 0.52 : this.type === 'gt911' ? 0.92 : 0.72;
      const hoodH = this.spec.isMoto ? 1.52 : this.type === 'gt911' ? 1.24 : 1.64;
      this._desiredPos.set(
        this.position.x + fwdX * fwdOffset,
        this.position.y + hoodH,
        this.position.z + fwdZ * fwdOffset
      );
      this._desiredLook.set(
        this.position.x + fwdX * 26.0,
        this.position.y + hoodH - 0.38,
        this.position.z + fwdZ * 26.0
      );
      posLerp = 24.0;
      lookLerp = 24.0;
      targetFov = THREE.MathUtils.lerp(isMobileZoom ? 56 : 62, isMobileZoom ? 66 : 72, sr) + (this.isBoosting ? 5.0 : 0);
    } else if (cameraMode === 'wide') {
      // Camera Mode 3: Pulled-Back Wide Coastal View (panoramic turns & traffic overview)
      const distScale = isMobileZoom ? 1.12 : 1.32;
      const wideDist = THREE.MathUtils.lerp(baseDist * distScale, baseDist * distScale + 1.5, sr) + (this.isBoosting ? 0.85 : 0);
      const wideH = baseH * (isMobileZoom ? 1.22 : 1.3);
      this._desiredPos.set(
        this.position.x - fwdX * wideDist + rightX * this.camDriftOffset * 1.1,
        this.position.y + wideH,
        this.position.z - fwdZ * wideDist + rightZ * this.camDriftOffset * 1.1
      );
      this._desiredLook.set(
        this.position.x + fwdX * 9.2,
        this.position.y + (this.type === 'gt911' ? 1.25 : 1.48),
        this.position.z + fwdZ * 9.2
      );
      targetFov = THREE.MathUtils.lerp(isMobileZoom ? 58 : 62, isMobileZoom ? 68 : 73, sr) + (this.isBoosting ? 5.5 : 0);
    } else {
      // Camera Mode 1 (Default): Close Zoom Chase (larger vehicle & sharper road/traffic visibility on mobile!)
      const distScale = isMobileZoom ? 0.72 : 0.88;
      const chaseDist = THREE.MathUtils.lerp(baseDist * distScale, baseDist * distScale + 1.15, sr) + (this.isBoosting ? 0.65 : 0);
      const chaseH = baseH * (isMobileZoom ? 0.88 : 0.96);
      this._desiredPos.set(
        this.position.x - fwdX * chaseDist + rightX * this.camDriftOffset * 0.85,
        this.position.y + chaseH,
        this.position.z - fwdZ * chaseDist + rightZ * this.camDriftOffset * 0.85
      );
      this._desiredLook.set(
        this.position.x + fwdX * (isMobileZoom ? 8.8 : 8.2),
        this.position.y + (this.type === 'gt911' ? 1.14 : 1.36),
        this.position.z + fwdZ * (isMobileZoom ? 8.8 : 8.2)
      );
      targetFov = THREE.MathUtils.lerp(isMobileZoom ? 48 : 55, isMobileZoom ? 57 : 65, sr) + (this.isBoosting ? 4.5 : 0);
    }

    if (!this.camInitialized || this._lastCamMode !== cameraMode) {
      this.camPos.copy(this._desiredPos);
      this.camLook.copy(this._desiredLook);
      this.camInitialized = true;
      this._lastCamMode = cameraMode;
    } else {
      this.camPos.lerp(this._desiredPos, 1 - Math.exp(-posLerp * dt));
      this.camLook.lerp(this._desiredLook, 1 - Math.exp(-lookLerp * dt));
    }

    camera.position.copy(this.camPos);

    const speedShake = sr > 0.64 ? (sr - 0.64) * (this.isBoosting ? 0.14 : 0.075) : 0;
    const totalShake = this.cameraShake * 0.42 + speedShake * (cameraMode === 'hood' ? 0.45 : 1.0);
    if (totalShake > 0.001) {
      camera.position.x += Math.sin(elapsed * 58) * totalShake;
      camera.position.y += Math.cos(elapsed * 71) * totalShake * 0.75;
    }
    camera.lookAt(this.camLook);

    const prevFov = camera.fov;
    camera.fov = THREE.MathUtils.lerp(camera.fov, targetFov, 1 - Math.exp(-6.5 * dt));
    if (Math.abs(camera.fov - prevFov) > 0.015) {
      camera.updateProjectionMatrix();
    }
  }

  getSpeedRatio() {
    return Math.min(1.25, Math.abs(this.speed) / Math.max(1, this.spec.maxSpeed));
  }

  getSpeedKmh() {
    return Math.round(Math.abs(this.speed) * 3.6);
  }
}
