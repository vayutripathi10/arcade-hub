import * as THREE from 'three';
import { CHARACTER_ROSTER, CHARACTER_IDS } from './config.js';
import { loadRiggedCharacterAsset, RiggedCharacterController } from './character-rig.js';

/**
 * Living Goa Streets V8 — Realistic 1/7.5 Adult-Proportion Articulated 3D Pedestrians:
 * - Supports optional cloned GLB pedestrians (assets/models/pedestrian-01.glb to 04.glb
 *   via GLTFLoader + SkeletonUtils.clone + AnimationMixer when listed in manifest.json).
 * - Anatomically scaled adult proportions (total height ~1.74m, head ~0.23m = 1/7.5 ratio,
 *   narrower shoulders/hips, tapered forearms & calves, realistic hands & sneakers).
 * - Procedural fabric weave & denim twill bump maps (roughness 0.75 cotton/denim, 0.35 bomber/leather),
 *   soft radial grounded shoe contact shadows, counter-swinging arms, natural pelvic sway,
 *   knee flexion during stride, idle breathing at curbs, and smooth head turns toward oncoming traffic!
 */
export class PedestrianSystem {
  constructor(scene, world, textures, highQuality = true) {
    this.scene = scene;
    this.world = world;
    this.textures = textures;
    this.highQuality = Boolean(highQuality);
    this.group = new THREE.Group();
    this.scene.add(this.group);

    this.peds = [];
    this.riggedControllers = [];
    this.riggedEntries = []; // [{ asset, config }]

    this.fabricBump = this.textures ? this.textures.getFabricBumpMap() : null;
    this.denimBump = this.textures ? this.textures.getDenimBumpMap() : null;

    // Soft radial grounded contact shadow texture directly beneath shoes
    this.contactShadowGeo = new THREE.PlaneGeometry(0.68, 0.68);
    this.contactShadowGeo.rotateX(-Math.PI / 2);
    this.contactShadowMat = new THREE.MeshBasicMaterial({
      map: this.textures ? this.textures.getSoftShadowTexture() : null,
      color: 0xffffff,
      transparent: true,
      opacity: 0.78,
      depthWrite: false
    });

    this._spawnPool();
    this._probeOptionalGlbPedestrians();
  }

  async _probeOptionalGlbPedestrians() {
    try {
      const resp = await fetch('assets/models/manifest.json', { cache: 'no-cache' });
      if (!resp.ok) return;
      const manifest = await resp.json();
      if (!manifest) return;

      const entries = [];
      if (manifest.characters && typeof manifest.characters === 'object') {
        for (const cfg of Object.values(manifest.characters)) {
          if (!cfg || !cfg.url) continue;
          const asset = await loadRiggedCharacterAsset(cfg);
          if (asset) entries.push({ asset, config: cfg });
        }
      } else if (Array.isArray(manifest.pedestrians) && manifest.pedestrians.length > 0) {
        const cfg = { url: manifest.pedestrians[0], targetHeight: 1.68, maxPedestrianInstances: 2, highQualityOnly: true };
        const asset = await loadRiggedCharacterAsset(cfg);
        if (asset) entries.push({ asset, config: cfg });
      }

      if (entries.length === 0) return;
      this.riggedEntries = entries;
      this._attachRiggedPedestrians();
    } catch {
      // Optional GLB manifest unavailable; realistic articulated procedural rigs remain active
    }
  }

  _attachRiggedPedestrians() {
    if (!this.riggedEntries.length || !this.peds.length) return;
    // Featured slots: index 0 (sidewalk near spawn) -> Kabir, index 16 (crosswalk on Baga Beach Rd) -> Maya
    const featuredIndices = [0, 16, 1, 17].filter((idx) => idx < this.peds.length);
    let slotCursor = 0;

    for (const entry of this.riggedEntries) {
      const allowRig = this.highQuality || !entry.config?.highQualityOnly;
      const maxForEntry = Math.max(1, entry.config?.maxPedestrianInstances || 1);

      for (let k = 0; k < maxForEntry && slotCursor < featuredIndices.length; k++) {
        const ped = this.peds[featuredIndices[slotCursor++]];
        if (!ped) continue;
        if (allowRig) {
          if (!ped.rigCtrl) {
            const ctrl = new RiggedCharacterController(entry.asset, { highShadows: this.highQuality });
            ped.root.add(ctrl.root);
            ped.rigCtrl = ctrl;
            this.riggedControllers.push(ctrl);
          }
          ped.rigCtrl.root.visible = true;
          ped.rigCtrl.setShadowQuality(this.highQuality);
          if (ped.rigGroup) ped.rigGroup.visible = false;
        } else {
          if (ped.rigCtrl) ped.rigCtrl.root.visible = false;
          if (ped.rigGroup) ped.rigGroup.visible = true;
        }
      }
    }
  }

  setQuality(highQuality) {
    this.highQuality = Boolean(highQuality);
    this._attachRiggedPedestrians();
  }

  _createPedMesh(idx) {
    const root = new THREE.Group();

    // Soft grounded shoe contact shadow plane
    const contactShadow = new THREE.Mesh(this.contactShadowGeo, this.contactShadowMat);
    contactShadow.position.y = 0.02;
    root.add(contactShadow);

    const rigGroup = new THREE.Group();
    root.add(rigGroup);

    const charId = CHARACTER_IDS[idx % CHARACTER_IDS.length];
    const spec = CHARACTER_ROSTER[charId];
    const isSlim = spec.build === 'slim';
    const isBomber = spec.sleeve === 'bomber';

    // PBR Clothing & Skin materials with fabric weave / denim bump maps
    const topMat = new THREE.MeshStandardMaterial({
      color: spec.top,
      bumpMap: this.fabricBump,
      bumpScale: isBomber ? 0.008 : 0.016,
      roughness: isBomber ? 0.35 : 0.75,
      metalness: isBomber ? 0.14 : 0.02
    });
    const innerMat = new THREE.MeshStandardMaterial({
      color: spec.inner,
      bumpMap: this.fabricBump,
      bumpScale: 0.014,
      roughness: 0.78
    });
    const pantsMat = new THREE.MeshStandardMaterial({
      color: spec.pants,
      bumpMap: this.denimBump,
      bumpScale: 0.018,
      roughness: 0.75,
      metalness: 0.02
    });
    const skinMat = new THREE.MeshStandardMaterial({
      color: spec.skin,
      roughness: 0.58,
      metalness: 0.02
    });
    const shoeMat = new THREE.MeshStandardMaterial({ color: spec.shoes, roughness: 0.68 });
    const shoeAccMat = new THREE.MeshStandardMaterial({ color: spec.shoeAccent, roughness: 0.62 });
    const hairMat = new THREE.MeshStandardMaterial({ color: spec.hair, roughness: 0.72 });

    // Pelvis root pivot (y = 0.90m — realistic leg length ~52% of 1.74m adult height!)
    const pelvis = new THREE.Group();
    pelvis.position.y = 0.90;
    rigGroup.add(pelvis);

    const hipBlock = new THREE.Mesh(
      new THREE.CylinderGeometry(isSlim ? 0.112 : 0.126, isSlim ? 0.122 : 0.132, 0.14, 12),
      pantsMat
    );
    hipBlock.scale.set(1.06, 1.0, 0.68);
    hipBlock.position.y = 0.02;
    pelvis.add(hipBlock);

    // Anatomically Tapered Multi-Jointed Legs (Hip -> Thigh -> Knee -> Tapered Calf -> Sneaker)
    const makeArticulatedLeg = (xOff) => {
      const hip = new THREE.Group();
      hip.position.set(xOff, -0.02, 0);

      const thigh = new THREE.Mesh(
        new THREE.CylinderGeometry(isSlim ? 0.062 : 0.070, isSlim ? 0.048 : 0.054, 0.42, 10),
        pantsMat
      );
      thigh.position.y = -0.21;
      thigh.castShadow = true;
      hip.add(thigh);

      const knee = new THREE.Group();
      knee.position.set(0, -0.42, 0);

      const kneeCap = new THREE.Mesh(new THREE.SphereGeometry(isSlim ? 0.048 : 0.053, 8, 8), pantsMat);
      const calf = new THREE.Mesh(
        new THREE.CylinderGeometry(isSlim ? 0.047 : 0.052, isSlim ? 0.034 : 0.038, 0.39, 10),
        pantsMat
      );
      calf.position.y = -0.195;
      calf.castShadow = true;

      // Anatomically sized modern sneaker + contrast sole
      const shoe = new THREE.Mesh(new THREE.BoxGeometry(0.088, 0.062, 0.21), shoeMat);
      shoe.position.set(0, -0.415, 0.042);
      const sole = new THREE.Mesh(new THREE.BoxGeometry(0.092, 0.022, 0.216), shoeAccMat);
      sole.position.set(0, -0.448, 0.042);

      knee.add(kneeCap, calf, shoe, sole);
      hip.add(knee);
      return { hip, knee };
    };

    const hipX = isSlim ? 0.082 : 0.092;
    const legL = makeArticulatedLeg(-hipX);
    const legR = makeArticulatedLeg(hipX);
    pelvis.add(legL.hip, legR.hip);

    // Tapered Realistic Upper Torso (Chest wider than waist, narrower realistic shoulders)
    const upperBody = new THREE.Group();
    upperBody.position.y = 0.06;
    pelvis.add(upperBody);

    const torso = new THREE.Mesh(
      new THREE.CylinderGeometry(isSlim ? 0.132 : 0.156, isSlim ? 0.106 : 0.124, 0.48, 12),
      topMat
    );
    torso.scale.set(1.06, 1.0, 0.66);
    torso.position.y = 0.24;
    torso.castShadow = true;
    upperBody.add(torso);

    const shoulderCap = new THREE.Mesh(
      new THREE.CapsuleGeometry(isSlim ? 0.072 : 0.084, isSlim ? 0.19 : 0.23, 6, 10),
      topMat
    );
    shoulderCap.rotation.z = Math.PI / 2;
    shoulderCap.scale.set(0.88, 1.0, 0.85);
    shoulderCap.position.y = 0.45;
    upperBody.add(shoulderCap);

    if (isBomber) {
      const inner = new THREE.Mesh(new THREE.BoxGeometry(0.11, 0.42, 0.12), innerMat);
      inner.position.set(0, 0.24, 0.055);
      const hood = new THREE.Mesh(new THREE.TorusGeometry(0.092, 0.032, 6, 12), innerMat);
      hood.rotation.x = Math.PI / 2;
      hood.position.set(0, 0.50, -0.015);
      upperBody.add(inner, hood);
    } else if (spec.id === 'maya') {
      const collar = new THREE.Mesh(new THREE.CylinderGeometry(0.068, 0.078, 0.065, 10, 1, true), topMat);
      collar.position.set(0, 0.51, 0);
      upperBody.add(collar);
    }

    // Anatomically Tapered Arms (Shoulder -> Upper Arm -> Elbow -> Tapered Forearm -> Hand)
    const makeArticulatedArm = (xOff) => {
      const shoulder = new THREE.Group();
      shoulder.position.set(xOff, 0.45, 0);

      const upper = new THREE.Mesh(
        new THREE.CylinderGeometry(isSlim ? 0.042 : 0.049, isSlim ? 0.036 : 0.042, 0.27, 9),
        topMat
      );
      upper.position.y = -0.135;
      upper.castShadow = true;
      shoulder.add(upper);

      const elbow = new THREE.Group();
      elbow.position.set(0, -0.27, 0);
      const lowerMat = spec.sleeve === 'short' || spec.sleeve === 'rolled' ? skinMat : topMat;
      const forearm = new THREE.Mesh(
        new THREE.CylinderGeometry(isSlim ? 0.035 : 0.040, isSlim ? 0.025 : 0.029, 0.25, 9),
        lowerMat
      );
      forearm.position.y = -0.125;
      const hand = new THREE.Mesh(new THREE.SphereGeometry(0.032, 8, 8), skinMat);
      hand.scale.set(0.82, 1.22, 0.65);
      hand.position.y = -0.27;
      elbow.add(forearm, hand);
      shoulder.add(elbow);
      return { shoulder, elbow };
    };
    const shX = isSlim ? 0.168 : 0.196;
    const armL = makeArticulatedArm(-shX);
    const armR = makeArticulatedArm(shX);
    upperBody.add(armL.shoulder, armR.shoulder);

    // Realistic Adult Neck + Head (~0.23m tall = 1/7.5 of 1.74m total height!)
    const neck = new THREE.Mesh(new THREE.CylinderGeometry(0.044, 0.050, 0.095, 10), skinMat);
    neck.position.y = 0.535;
    upperBody.add(neck);

    const headG = new THREE.Group();
    headG.position.y = 0.675; // Top of skull lands cleanly at ~1.74m!

    const skull = new THREE.Mesh(new THREE.SphereGeometry(0.106, 14, 12), skinMat);
    skull.scale.set(0.86, 1.08, 0.94);
    skull.castShadow = true;
    headG.add(skull);

    if (this.textures) {
      const faceGeo = new THREE.SphereGeometry(0.110, 14, 12, -Math.PI * 0.34, Math.PI * 0.68, Math.PI * 0.18, Math.PI * 0.64);
      faceGeo.rotateY(Math.PI * 0.5);
      const facePatch = new THREE.Mesh(
        faceGeo,
        new THREE.MeshStandardMaterial({
          map: this.textures.getCharacterFaceTexture(spec.id),
          transparent: true,
          roughness: 0.58
        })
      );
      facePatch.scale.set(0.87, 1.09, 0.95);
      headG.add(facePatch);
    }

    if (spec.hairStyle === 'ponytail') {
      const topH = new THREE.Mesh(new THREE.SphereGeometry(0.112, 12, 8, 0, Math.PI * 2, 0, Math.PI * 0.54), hairMat);
      topH.scale.set(0.88, 1.06, 0.95);
      topH.position.set(0, 0.015, -0.012);
      const tail = new THREE.Mesh(new THREE.CapsuleGeometry(0.036, 0.13, 5, 8), hairMat);
      tail.position.set(0, -0.02, -0.125);
      tail.rotation.x = 0.45;
      headG.add(topH, tail);
    } else if (spec.hairStyle === 'bob') {
      const bob = new THREE.Mesh(new THREE.SphereGeometry(0.118, 12, 10, 0, Math.PI * 2, 0, Math.PI * 0.74), hairMat);
      bob.position.set(0, 0.01, -0.024);
      bob.scale.set(0.95, 1.12, 0.96);
      headG.add(bob);
    } else if (spec.hairStyle === 'fade') {
      const fade = new THREE.Mesh(new THREE.CylinderGeometry(0.084, 0.094, 0.056, 10), hairMat);
      fade.position.set(0, 0.092, -0.006);
      headG.add(fade);
    } else {
      const hair = new THREE.Mesh(new THREE.SphereGeometry(0.112, 12, 8, 0, Math.PI * 2, 0, Math.PI * 0.52), hairMat);
      hair.scale.set(0.88, 1.06, 0.95);
      hair.position.set(0, 0.022, -0.012);
      headG.add(hair);
    }

    upperBody.add(headG);
    return { root, rigGroup, pelvis, upperBody, headG, legL, legR, armL, armR };
  }

  _spawnPool() {
    const loopRoad = this.world.roads[0];
    const ridgeRoad = this.world.roads[1];

    // 16 Sidewalk pedestrians patrolling Goa's beachfront & village footpaths
    for (let i = 0; i < 16; i++) {
      const useRidge = i >= 12;
      const road = useRidge ? ridgeRoad : loopRoad;
      const side = i % 2 === 0 ? 1 : -1;
      const built = this._createPedMesh(i);
      this.group.add(built.root);

      this.peds.push({
        kind: 'sidewalk',
        road,
        t: (i * 0.083) % 0.94 + 0.03,
        dir: i % 3 === 0 ? -1 : 1,
        side,
        baseOffset: road.width * 0.5 + 1.35,
        dodgeOffset: 0,
        speed: 1.65 + (i % 4) * 0.32,
        walkPhase: i * 1.1,
        curbPauseTimer: 0,
        waveTimer: 0,
        bumpCooldown: 0,
        headLookYaw: 0,
        position: new THREE.Vector3(),
        ...built
      });
    }

    // 6 Zebra Crosswalk pedestrians crossing carefully at painted crossings
    for (let i = 0; i < this.world.crosswalks.length; i++) {
      const cw = this.world.crosswalks[i];
      const built = this._createPedMesh(16 + i);
      this.group.add(built.root);

      this.peds.push({
        kind: 'crosswalk',
        cw,
        progress: i % 2 === 0 ? -0.82 : 0.82,
        dir: i % 2 === 0 ? 1 : -1,
        speed: 0.25 + (i % 3) * 0.04,
        walkPhase: i * 1.5,
        curbPauseTimer: i % 2 === 0 ? 1.2 : 0,
        waveTimer: 0,
        bumpCooldown: 0,
        headLookYaw: 0,
        position: new THREE.Vector3(),
        ...built
      });
    }
  }

  update(dt, elapsed, playerPos, playerSpeed) {
    let bumpedResult = null;

    for (let i = 0; i < this.peds.length; i++) {
      const p = this.peds[i];
      if (p.bumpCooldown > 0) p.bumpCooldown -= dt;
      if (p.waveTimer > 0) p.waveTimer -= dt;

      const distToPlayer = Math.hypot(p.position.x - playerPos.x, p.position.z - playerPos.z);
      const dangerNear = distToPlayer < 8.5 && Math.abs(playerSpeed) > 3.5;
      let actualMoveSpeed = 0;

      if (p.kind === 'sidewalk') {
        const approxLen = p.road.id === 'coastal-loop' ? 980 : 240;
        const moveMult = dangerNear ? 0.25 : 1.0;
        actualMoveSpeed = p.speed * moveMult;
        p.t += (actualMoveSpeed * dt * p.dir) / approxLen;
        if (p.road.closed) {
          p.t = ((p.t % 1) + 1) % 1;
        } else if (p.t > 0.94 || p.t < 0.06) {
          p.dir *= -1;
          p.t = THREE.MathUtils.clamp(p.t, 0.06, 0.94);
        }

        const targetDodge = dangerNear ? 1.55 : 0;
        p.dodgeOffset = THREE.MathUtils.lerp(p.dodgeOffset, targetDodge, 1 - Math.exp(-7 * dt));
        if (dangerNear) p.waveTimer = 0.6;

        const pt = p.road.curve.getPointAt(p.t);
        const tan = p.road.curve.getTangentAt(p.t).normalize();
        const right = new THREE.Vector3(-tan.z, 0, tan.x).normalize();
        const offset = (p.baseOffset + p.dodgeOffset) * p.side;

        p.position.set(pt.x + right.x * offset, pt.y + 0.03, pt.z + right.z * offset);
        p.root.position.copy(p.position);
        p.root.rotation.y = Math.atan2(tan.x * p.dir, tan.z * p.dir);
      } else {
        const halfSpan = p.cw.width * 0.5 + 1.45;
        if (dangerNear && Math.abs(p.progress) < 0.96) {
          const retreatDir = p.progress >= 0 ? 1 : -1;
          p.progress = THREE.MathUtils.clamp(p.progress + retreatDir * 1.05 * dt, -1, 1);
          p.waveTimer = 0.75;
          actualMoveSpeed = 2.4;
        } else if (p.curbPauseTimer > 0) {
          p.curbPauseTimer -= dt;
          actualMoveSpeed = 0;
        } else {
          p.progress += p.speed * p.dir * dt;
          actualMoveSpeed = p.speed * halfSpan;
          if (p.progress >= 1) {
            p.progress = 1;
            p.dir = -1;
            p.curbPauseTimer = 1.8;
          } else if (p.progress <= -1) {
            p.progress = -1;
            p.dir = 1;
            p.curbPauseTimer = 1.8;
          }
        }

        const rx = p.cw.right.x * (p.progress * halfSpan);
        const rz = p.cw.right.z * (p.progress * halfSpan);
        p.position.set(p.cw.x + rx, p.cw.y, p.cw.z + rz);
        p.root.position.copy(p.position);
        p.root.rotation.y = Math.atan2(p.cw.right.x * p.dir, p.cw.right.z * p.dir);
      }

      const prevYaw = p.prevYaw !== undefined ? p.prevYaw : p.root.rotation.y;
      let yawDelta = p.root.rotation.y - prevYaw;
      while (yawDelta > Math.PI) yawDelta -= Math.PI * 2;
      while (yawDelta < -Math.PI) yawDelta += Math.PI * 2;
      const turnRate = yawDelta / Math.max(dt, 0.001);
      p.prevYaw = p.root.rotation.y;

      // Smooth head turns toward oncoming traffic at zebra crossings or approaching vehicles (< 16m)
      let targetHeadYaw = 0;
      if (distToPlayer < 16) {
        const toPlayerYaw = Math.atan2(playerPos.x - p.position.x, playerPos.z - p.position.z);
        let rel = toPlayerYaw - p.root.rotation.y;
        while (rel > Math.PI) rel -= Math.PI * 2;
        while (rel < -Math.PI) rel += Math.PI * 2;
        targetHeadYaw = THREE.MathUtils.clamp(rel, -1.05, 1.05);
      } else if (p.kind === 'crosswalk' && p.curbPauseTimer > 0) {
        // Look left and right along the road before stepping onto zebra crossing!
        targetHeadYaw = Math.sin(elapsed * 2.1 + i) * 0.85;
      }
      p.headLookYaw = THREE.MathUtils.lerp(p.headLookYaw, targetHeadYaw, 1 - Math.exp(-7 * dt));

      // Update real rigged GLB skeleton (Idle / Walk / Run / Turn state machine) if active on this pedestrian
      if (p.rigCtrl && p.rigCtrl.root.visible) {
        p.rigCtrl.updateLocomotion(dt, elapsed, {
          moveSpeed: actualMoveSpeed,
          turnRate,
          headLookYaw: p.headLookYaw,
          isDangerDodge: dangerNear && actualMoveSpeed > 0.5
        });
        // Skip procedural bone loop when hidden procedural fallback is inactive
        if (distToPlayer < 1.85 && p.bumpCooldown <= 0 && Math.abs(playerSpeed) > 3.0) {
          p.bumpCooldown = 2.2;
          p.waveTimer = 1.3;
          const dx = playerPos.x - p.position.x;
          const dz = playerPos.z - p.position.z;
          const len = Math.max(0.01, Math.hypot(dx, dz));
          bumpedResult = { normalX: dx / len, normalZ: dz / len };
        }
        continue;
      }

      if (p.headG) p.headG.rotation.y = p.headLookYaw;

      // Realistic counter-swinging arms, slight pelvic sway & knee flexion during stride
      const isWalking = actualMoveSpeed > 0.2;
      if (isWalking) {
        p.walkPhase += dt * (2.6 + actualMoveSpeed * 2.15);
        const swing = Math.sin(p.walkPhase) * 0.50;
        const oppSwing = -swing;

        p.legL.hip.rotation.x = swing;
        p.legR.hip.rotation.x = oppSwing;
        p.legL.knee.rotation.x = Math.max(0, Math.cos(p.walkPhase)) * 0.52;
        p.legR.knee.rotation.x = Math.max(0, -Math.cos(p.walkPhase)) * 0.52;

        // Subtle natural pelvic sway, counter-twist & vertical stride bounce
        p.pelvis.position.y = 0.90 + Math.abs(Math.sin(p.walkPhase)) * 0.028;
        p.pelvis.rotation.z = Math.sin(p.walkPhase) * 0.042;
        p.pelvis.rotation.y = Math.sin(p.walkPhase) * 0.065;
        p.upperBody.rotation.y = -Math.sin(p.walkPhase) * 0.08;

        if (p.waveTimer > 0) {
          p.armR.shoulder.rotation.x = -2.3;
          p.armR.shoulder.rotation.z = Math.sin(elapsed * 16) * 0.34;
          p.armR.elbow.rotation.x = -0.35;
          p.armL.shoulder.rotation.x = swing * 0.42;
          p.armL.elbow.rotation.x = -0.25;
        } else {
          // Counter-swinging arms (opposite leg forward)
          p.armR.shoulder.rotation.x = swing * 0.68;
          p.armR.shoulder.rotation.z = 0;
          p.armR.elbow.rotation.x = -0.24 - Math.max(0, -swing) * 0.38;
          p.armL.shoulder.rotation.x = oppSwing * 0.68;
          p.armL.elbow.rotation.x = -0.24 - Math.max(0, -oppSwing) * 0.38;
        }
      } else {
        // Calm idle breathing pose while paused at the curb
        const breath = Math.sin(elapsed * 2.4 + i) * 0.012;
        p.pelvis.position.y = 0.90 + breath * 0.5;
        p.pelvis.rotation.z = THREE.MathUtils.lerp(p.pelvis.rotation.z, 0, 8 * dt);
        p.pelvis.rotation.y = THREE.MathUtils.lerp(p.pelvis.rotation.y, 0, 8 * dt);
        p.upperBody.rotation.y = THREE.MathUtils.lerp(p.upperBody.rotation.y, 0, 8 * dt);
        p.legL.hip.rotation.x = THREE.MathUtils.lerp(p.legL.hip.rotation.x, 0, 8 * dt);
        p.legR.hip.rotation.x = THREE.MathUtils.lerp(p.legR.hip.rotation.x, 0, 8 * dt);
        p.legL.knee.rotation.x = THREE.MathUtils.lerp(p.legL.knee.rotation.x, 0, 8 * dt);
        p.legR.knee.rotation.x = THREE.MathUtils.lerp(p.legR.knee.rotation.x, 0, 8 * dt);
        p.armL.shoulder.rotation.x = THREE.MathUtils.lerp(p.armL.shoulder.rotation.x, 0.04 + breath * 2, 8 * dt);
        p.armR.shoulder.rotation.x = THREE.MathUtils.lerp(p.armR.shoulder.rotation.x, 0.04 + breath * 2, 8 * dt);
        p.armL.elbow.rotation.x = -0.14;
        p.armR.elbow.rotation.x = -0.14;
        p.armR.shoulder.rotation.z = 0;
      }

      if (distToPlayer < 1.85 && p.bumpCooldown <= 0 && Math.abs(playerSpeed) > 3.0) {
        p.bumpCooldown = 2.2;
        p.waveTimer = 1.3;
        const dx = playerPos.x - p.position.x;
        const dz = playerPos.z - p.position.z;
        const len = Math.max(0.01, Math.hypot(dx, dz));
        bumpedResult = { normalX: dx / len, normalZ: dz / len };
      }
    }

    return bumpedResult;
  }

  dispose() {
    if (this.group && this.scene) this.scene.remove(this.group);
  }
}
