import * as THREE from 'three';
import { PALETTE } from './config.js';
import { createCoilSpring, createSculptedGTWing, createContouredBucketSeat } from './procedural-parts.js';

/**
 * Goa Ride Game Mode Controller:
 * 1) Free Roam Mode: Relaxed exploration + 5 Hidden Scenic Viewpoints
 * 2) Task Mode: Delivery / Tourist Drop-Off with countdown timer, glowing beacon,
 *    glowing road checkpoint breadcrumb markers, 3D floating arrow target, & coin rewards
 * 3) Race Mode: 2-Lap Goa Coastal Circuit vs 4 AI Rivals (scooters & beach buggies),
 *    3-2-1-GO countdown, live position tracker (1st/5th), nitro boost pickups, & podium results!
 */
export class GoaModeManager {
  constructor(scene, world) {
    this.scene = scene;
    this.world = world;
    this.group = new THREE.Group();
    this.scene.add(this.group);

    this.mode = 'free'; // 'free' | 'task' | 'race' | 'accident'

    // Accident Mode state (takedowns + combo streak!)
    this.accidentCount = 0;
    this.accidentCombo = 0;
    this.accidentComboTimer = 0;
    this.accidentCoins = 0;

    // Free Roam hidden scenic viewpoints
    this.viewpoints = [];
    this.viewpointMeshes = [];

    // Task Mode state
    this.taskStops = [];
    this.taskCatalog = [];
    this.currentTask = null;
    this.taskStage = 'IDLE'; // 'PICKUP' | 'DROPOFF' | 'COOLDOWN'
    this.taskCooldown = 0;
    this.taskIdx = 0;
    this.breadcrumbMeshes = [];

    // Race Mode state
    this.raceState = 'IDLE'; // 'COUNTDOWN' | 'RACING' | 'FINISHED'
    this.countdownTimer = 0;
    this.lastCountdownNum = 4;
    this.raceTime = 0;
    this.totalLaps = 2;
    this.checkpointsPerLap = 10;
    this.playerLap = 1;
    this.playerNextCp = 1;
    this.playerPassedCps = 0;
    this.rivals = [];
    this.nitroPickups = [];
    this.raceReverse = false;

    this._buildFreeRoamViewpoints();
    this._buildTaskVisuals();
    this._buildRaceVisuals();
  }

  _buildFreeRoamViewpoints() {
    const raw = [
      { id: 'vp-pier', name: 'Baga Sunset Pier Vista', x: -108, z: -18 },
      { id: 'vp-aguada', name: 'Fort Aguada Cliff Overlook', x: -14, z: 122 },
      { id: 'vp-chapel', name: 'Panaji Heritage Chapel View', x: -12, z: -10 },
      { id: 'vp-fontainhas', name: 'Fontainhas Quarter Ridge', x: 104, z: 30 },
      { id: 'vp-calangute', name: 'Calangute Cove Lookout', x: 24, z: -102 }
    ];

    const ringGeo = new THREE.RingGeometry(2.2, 3.0, 20);
    ringGeo.rotateX(-Math.PI / 2);
    const orbGeo = new THREE.OctahedronGeometry(0.75, 0);

    this.viewpointGroup = new THREE.Group();
    this.group.add(this.viewpointGroup);

    for (const r of raw) {
      const road = this.world.sampleRoadXY(r.x, r.z);
      const vp = { ...r, x: road.point.x, y: road.point.y + 0.08, z: road.point.z };
      this.viewpoints.push(vp);

      const g = new THREE.Group();
      g.position.set(vp.x, vp.y, vp.z);
      const ring = new THREE.Mesh(
        ringGeo,
        new THREE.MeshBasicMaterial({ color: 0xffd166, transparent: true, opacity: 0.78, side: THREE.DoubleSide })
      );
      ring.position.y = 0.1;
      const orb = new THREE.Mesh(
        orbGeo,
        new THREE.MeshStandardMaterial({ color: 0xffd166, emissive: 0xff9a44, emissiveIntensity: 0.75, flatShading: true })
      );
      orb.position.y = 2.6;
      g.add(ring, orb);
      this.viewpointGroup.add(g);
      this.viewpointMeshes.push({ vp, group: g, orb, ring });
    }
  }

  _buildTaskVisuals() {
    this.taskGroup = new THREE.Group();
    this.group.add(this.taskGroup);

    const rawStops = [
      { id: 'baga', name: 'Baga Beach Shack', x: -101, z: 24 },
      { id: 'shacks', name: 'Feni & Seafood Tavern', x: -86, z: 62 },
      { id: 'pier', name: 'Baga Sunset Pier', x: -97, z: -22 },
      { id: 'panaji', name: 'Panaji Sun Square', x: -6, z: 8 },
      { id: 'anjuna', name: 'Anjuna Spice Market', x: 10, z: -48 },
      { id: 'aguada', name: 'Fort Aguada Lookout', x: -14, z: 118 },
      { id: 'fontainhas', name: 'Fontainhas Heritage Villas', x: 103, z: 32 },
      { id: 'calangute', name: 'Calangute Cove', x: 18, z: -102 }
    ];
    this.taskStops = rawStops.map((s) => {
      const r = this.world.sampleRoadXY(s.x, s.z);
      return { ...s, x: r.point.x, y: r.point.y + 0.08, z: r.point.z };
    });

    this.taskCatalog = [
      { title: 'Feni & Seafood Express', icon: '🍤', from: 'baga', to: 'shacks', reward: 120, time: 34 },
      { title: 'Anjuna Spice Delivery', icon: '🌶️', from: 'anjuna', to: 'panaji', reward: 135, time: 36 },
      { title: 'Tourist Drop-Off: Fort Aguada', icon: '🧳', from: 'panaji', to: 'aguada', reward: 150, time: 40 },
      { title: 'Baga Surfboard Shuttle', icon: '🏄', from: 'shacks', to: 'pier', reward: 140, time: 36 },
      { title: 'Calangute Resort Tourist', icon: '🌴', from: 'calangute', to: 'fontainhas', reward: 170, time: 44 },
      { title: 'Fontainhas Bakery Pao', icon: '🥖', from: 'fontainhas', to: 'baga', reward: 180, time: 46 }
    ];

    // Glowing tall beacon + ring + diamond
    this.beaconGroup = new THREE.Group();
    const pGeo = new THREE.CylinderGeometry(1.1, 2.5, 22, 12, 1, true);
    pGeo.translate(0, 11, 0);
    this.beaconPillarMat = new THREE.MeshBasicMaterial({
      color: 0x24c8c4,
      transparent: true,
      opacity: 0.25,
      side: THREE.DoubleSide,
      depthWrite: false
    });
    this.beaconGroup.add(new THREE.Mesh(pGeo, this.beaconPillarMat));

    const rGeo = new THREE.RingGeometry(2.7, 3.8, 24);
    rGeo.rotateX(-Math.PI / 2);
    this.beaconRingMat = new THREE.MeshBasicMaterial({
      color: 0x24c8c4,
      transparent: true,
      opacity: 0.88,
      side: THREE.DoubleSide,
      depthWrite: false
    });
    this.beaconRing = new THREE.Mesh(rGeo, this.beaconRingMat);
    this.beaconRing.position.y = 0.14;
    this.beaconGroup.add(this.beaconRing);

    this.beaconDiamond = new THREE.Mesh(
      new THREE.OctahedronGeometry(0.95, 0),
      new THREE.MeshStandardMaterial({ color: 0xffd166, emissive: 0xff9a44, emissiveIntensity: 0.8, flatShading: true })
    );
    this.beaconDiamond.position.y = 4.6;
    this.beaconGroup.add(this.beaconDiamond);
    this.taskGroup.add(this.beaconGroup);

    // Glowing road checkpoint breadcrumb chevrons leading toward the Task destination!
    const chevGeo = new THREE.ConeGeometry(0.75, 1.5, 3);
    chevGeo.rotateX(Math.PI / 2);
    const chevMat = new THREE.MeshBasicMaterial({
      color: 0xffd166,
      transparent: true,
      opacity: 0.72,
      depthWrite: false
    });
    for (let i = 0; i < 6; i++) {
      const m = new THREE.Mesh(chevGeo, chevMat);
      m.scale.set(1.2, 0.22, 1.1);
      m.visible = false;
      this.taskGroup.add(m);
      this.breadcrumbMeshes.push(m);
    }
  }

  _buildRaceVisuals() {
    this.raceGroup = new THREE.Group();
    this.group.add(this.raceGroup);

    // 10 circuit checkpoints evenly spaced around Goa's outer coastal highway loop
    this.raceCheckpoints = [];
    const loop = this.world.roads[0];
    for (let i = 0; i < this.checkpointsPerLap; i++) {
      const t = i / this.checkpointsPerLap;
      const pt = loop.curve.getPointAt(t);
      const tan = loop.curve.getTangentAt(t).normalize();
      this.raceCheckpoints.push({
        idx: i,
        t,
        x: pt.x,
        y: pt.y + 0.08,
        z: pt.z,
        yaw: Math.atan2(tan.x, tan.z)
      });
    }

    // Active Glowing Checkpoint Arch Gate
    this.cpGate = new THREE.Group();
    const archMat = new THREE.MeshBasicMaterial({ color: 0xffd166, transparent: true, opacity: 0.85 });
    for (const sx of [-5.2, 5.2]) {
      const post = new THREE.Mesh(new THREE.CylinderGeometry(0.28, 0.34, 6.2, 8), archMat);
      post.position.set(sx, 3.1, 0);
      this.cpGate.add(post);
    }
    const bar = new THREE.Mesh(new THREE.BoxGeometry(11.0, 0.75, 0.4), archMat);
    bar.position.y = 6.2;
    this.cpGate.add(bar);
    const gateGlow = new THREE.Mesh(
      new THREE.PlaneGeometry(10.2, 5.8),
      new THREE.MeshBasicMaterial({ color: 0x24c8c4, transparent: true, opacity: 0.16, side: THREE.DoubleSide, depthWrite: false })
    );
    gateGlow.position.y = 3.0;
    this.cpGate.add(gateGlow);
    this.raceGroup.add(this.cpGate);

    // 8 Glowing Nitro / Boost Pickups along the racing circuit!
    const orbGeo = new THREE.OctahedronGeometry(0.75, 0);
    const orbMat = new THREE.MeshStandardMaterial({
      color: 0x38f9ff,
      emissive: 0x00c8ff,
      emissiveIntensity: 0.9,
      flatShading: true
    });
    const ringGeo = new THREE.RingGeometry(0.95, 1.35, 16);
    ringGeo.rotateX(-Math.PI / 2);
    const ringMat = new THREE.MeshBasicMaterial({ color: 0x38f9ff, transparent: true, opacity: 0.7, side: THREE.DoubleSide });

    for (let i = 0; i < 8; i++) {
      const t = (i + 0.5) / 8;
      const pt = loop.curve.getPointAt(t);
      const tan = loop.curve.getTangentAt(t).normalize();
      const right = new THREE.Vector3(-tan.z, 0, tan.x).normalize();
      const lane = i % 2 === 0 ? -1.8 : 1.8;

      const g = new THREE.Group();
      g.position.set(pt.x + right.x * lane, pt.y + 0.1, pt.z + right.z * lane);
      const orb = new THREE.Mesh(orbGeo, orbMat);
      orb.position.y = 1.25;
      const ring = new THREE.Mesh(ringGeo, ringMat);
      ring.position.y = 0.08;
      g.add(orb, ring);
      this.raceGroup.add(g);

      this.nitroPickups.push({
        x: g.position.x,
        z: g.position.z,
        group: g,
        orb,
        respawnTimer: 0
      });
    }

    // 4 Competitive AI Rivals (2 Procedural Racing Scooters + 2 Procedural Beach Buggies)
    const rivalDefs = [
      { name: 'Vikram (Scooter)', type: 'scooter', color: PALETTE.rivalColors[0], baseSpeed: 28.5, lane: -2.4 },
      { name: 'Maya (Buggy)', type: 'buggy', color: PALETTE.rivalColors[1], baseSpeed: 29.8, lane: 2.4 },
      { name: 'Arjun (Scooter)', type: 'scooter', color: PALETTE.rivalColors[2], baseSpeed: 27.6, lane: -1.0 },
      { name: 'Zoya (Buggy)', type: 'buggy', color: PALETTE.rivalColors[3], baseSpeed: 30.4, lane: 1.0 }
    ];

    for (const def of rivalDefs) {
      const built = this._createRivalMesh(def.type, def.color);
      this.raceGroup.add(built.root);
      this.rivals.push({
        ...def,
        mesh: built.root,
        wheels: built.wheels,
        wheelSpin: 0,
        progress: 0, // continuous lap progress (0 -> totalLaps)
        speed: def.baseSpeed,
        position: new THREE.Vector3(),
        finished: false,
        finishTime: 0
      });
    }
  }

  _createRivalMesh(type, hex) {
    const g = new THREE.Group();
    const wheels = [];
    const bodyMat = new THREE.MeshPhysicalMaterial({
      color: hex,
      metalness: 0.42,
      roughness: 0.2,
      clearcoat: 1.0,
      clearcoatRoughness: 0.08,
      envMapIntensity: 1.25
    });
    const darkMat = new THREE.MeshStandardMaterial({ color: 0x1a1c22, roughness: 0.72, metalness: 0.25 });
    const chromeMat = new THREE.MeshStandardMaterial({ color: 0xedf2f8, metalness: 0.92, roughness: 0.14 });
    const leatherMat = new THREE.MeshStandardMaterial({ color: 0x3a2a22, roughness: 0.52 });
    const whiteMat = new THREE.MeshStandardMaterial({ color: 0xfbf6ee, roughness: 0.55 });
    const hlMat = new THREE.MeshBasicMaterial({ color: new THREE.Color(2.4, 2.1, 1.55) });
    const tlMat = new THREE.MeshBasicMaterial({ color: new THREE.Color(1.8, 0.14, 0.12) });

    const makeRivalWheel = (radius, width) => {
      const wg = new THREE.Group();
      const halfW = width * 0.5;
      const innerR = radius * 0.6;
      const pts = [
        new THREE.Vector2(innerR, -halfW * 0.85),
        new THREE.Vector2(radius * 0.88, -halfW),
        new THREE.Vector2(radius, -halfW * 0.55),
        new THREE.Vector2(radius, halfW * 0.55),
        new THREE.Vector2(radius * 0.88, halfW),
        new THREE.Vector2(innerR, halfW * 0.85)
      ];
      const tGeo = new THREE.LatheGeometry(pts, 16);
      tGeo.rotateZ(Math.PI / 2);
      wg.add(new THREE.Mesh(tGeo, darkMat));
      const rim = new THREE.Mesh(new THREE.CylinderGeometry(innerR, innerR, width * 0.86, 12), chromeMat);
      rim.rotation.z = Math.PI / 2;
      wg.add(rim);
      for (let s = 0; s < 5; s++) {
        const sp = new THREE.Mesh(new THREE.BoxGeometry(width * 0.92, innerR * 1.8, radius * 0.12), chromeMat);
        sp.rotation.x = (s / 5) * Math.PI;
        wg.add(sp);
      }
      return wg;
    };

    if (type === 'buggy') {
      // Sculpted procedural off-road racing dune buggy (ExtrudeGeometry body + TubeGeometry rollcage + airfoil wing + coil springs!)
      const prof = new THREE.Shape();
      prof.moveTo(-1.42, 0.36);
      prof.lineTo(1.52, 0.36);
      prof.quadraticCurveTo(1.62, 0.62, 1.38, 0.78);
      prof.lineTo(0.45, 0.94);
      prof.lineTo(0.28, 0.72);
      prof.lineTo(-0.78, 0.72);
      prof.lineTo(-0.92, 0.98);
      prof.lineTo(-1.48, 0.90);
      prof.closePath();
      const chGeo = new THREE.ExtrudeGeometry(prof, {
        depth: 1.48,
        bevelEnabled: true,
        bevelThickness: 0.06,
        bevelSize: 0.05,
        bevelSegments: 3
      });
      chGeo.translate(0, 0, -0.74);
      chGeo.rotateY(-Math.PI / 2);
      const ch = new THREE.Mesh(chGeo, bodyMat);
      ch.castShadow = true;
      g.add(ch);

      // Full tubular rollcage + roof rally light bar
      for (const rx of [-0.66, 0.66]) {
        const cage = new THREE.CatmullRomCurve3([
          new THREE.Vector3(rx, 0.88, 0.48),
          new THREE.Vector3(rx, 1.56, 0.16),
          new THREE.Vector3(rx, 1.56, -0.76),
          new THREE.Vector3(rx, 0.88, -1.32)
        ]);
        g.add(new THREE.Mesh(new THREE.TubeGeometry(cage, 14, 0.036, 6, false), darkMat));
      }
      const topBar = new THREE.Mesh(new THREE.CylinderGeometry(0.034, 0.034, 1.34, 8), darkMat);
      topBar.rotation.z = Math.PI / 2;
      topBar.position.set(0, 1.56, 0.16);
      g.add(topBar);

      // Sculpted NACA airfoil rear racing wing
      const wing = createSculptedGTWing({ width: 1.52, paintMat: bodyMat, metalMat: darkMat, endplateMat: whiteMat });
      wing.position.set(0, 1.44, -1.26);
      g.add(wing);

      // Contoured bucket seat + helmeted driver
      const seat = createContouredBucketSeat({ leatherMat, frameMat: chromeMat });
      seat.position.set(0, 0.62, -0.22);
      g.add(seat);
      const helmet = new THREE.Mesh(new THREE.SphereGeometry(0.15, 12, 10), whiteMat);
      helmet.position.set(0, 1.32, -0.18);
      g.add(helmet);

      // Headlights + rear lightbar + 4 helical coil springs + spoked tires
      for (const hx of [-0.52, 0.52]) {
        const hl = new THREE.Mesh(new THREE.CircleGeometry(0.11, 12), hlMat);
        hl.position.set(hx, 0.66, 1.58);
        g.add(hl);
      }
      const tl = new THREE.Mesh(new THREE.BoxGeometry(1.24, 0.09, 0.06), tlMat);
      tl.position.set(0, 0.82, -1.52);
      g.add(tl);

      for (const wx of [-0.90, 0.90]) {
        for (const wz of [-0.98, 1.02]) {
          const w = makeRivalWheel(0.41, 0.30);
          w.position.set(wx, 0.41, wz);
          g.add(w);
          wheels.push(w);

          const coil = createCoilSpring({
            radius: 0.045,
            height: 0.26,
            turns: 5,
            wireRadius: 0.009,
            material: bodyMat,
            damperMaterial: darkMat
          });
          coil.position.set(wx * 0.78, 0.60, wz);
          g.add(coil);
        }
      }
    } else {
      // Sculpted Procedural Sport Vespa Racing Scooter + Articulated Helmeted Racer!
      const cowlPts = [
        new THREE.Vector2(0.01, -0.46),
        new THREE.Vector2(0.14, -0.38),
        new THREE.Vector2(0.22, -0.18),
        new THREE.Vector2(0.23, 0.06),
        new THREE.Vector2(0.17, 0.32),
        new THREE.Vector2(0.01, 0.46)
      ];
      const cowlGeo = new THREE.LatheGeometry(cowlPts, 16);
      cowlGeo.rotateX(Math.PI / 2);
      const body = new THREE.Mesh(cowlGeo, bodyMat);
      body.position.set(0, 0.54, -0.46);
      body.castShadow = true;

      const deck = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.07, 0.74), bodyMat);
      deck.position.set(0, 0.28, 0.04);
      const saddle = new THREE.Mesh(new THREE.CapsuleGeometry(0.15, 0.36, 6, 10), leatherMat);
      saddle.rotation.x = Math.PI / 2;
      saddle.scale.set(1.05, 0.58, 1.0);
      saddle.position.set(0, 0.82, -0.38);

      const shieldShape = new THREE.Shape();
      shieldShape.moveTo(-0.23, 0);
      shieldShape.quadraticCurveTo(-0.26, 0.40, -0.18, 0.76);
      shieldShape.quadraticCurveTo(0, 0.82, 0.18, 0.76);
      shieldShape.quadraticCurveTo(0.26, 0.40, 0.23, 0);
      shieldShape.closePath();
      const shieldGeo = new THREE.ExtrudeGeometry(shieldShape, { depth: 0.05, bevelEnabled: true, bevelThickness: 0.015, bevelSize: 0.015, bevelSegments: 2 });
      const shield = new THREE.Mesh(shieldGeo, bodyMat);
      shield.position.set(0, 0.26, 0.42);
      shield.rotation.x = -0.18;

      const barCurve = new THREE.CatmullRomCurve3([
        new THREE.Vector3(-0.34, 1.03, 0.38),
        new THREE.Vector3(-0.16, 1.05, 0.44),
        new THREE.Vector3(0.16, 1.05, 0.44),
        new THREE.Vector3(0.34, 1.03, 0.38)
      ]);
      const bar = new THREE.Mesh(new THREE.TubeGeometry(barCurve, 10, 0.016, 6, false), chromeMat);
      const hl = new THREE.Mesh(new THREE.CircleGeometry(0.10, 12), hlMat);
      hl.position.set(0, 1.03, 0.56);
      const tl = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.09, 0.06), tlMat);
      tl.position.set(0, 0.64, -0.92);
      const exh = new THREE.Mesh(new THREE.CylinderGeometry(0.036, 0.046, 0.56, 8), chromeMat);
      exh.rotation.x = Math.PI / 2;
      exh.position.set(0.24, 0.27, -0.70);

      // Articulated helmeted racer leaning forward gripping the bars
      const torso = new THREE.Mesh(new THREE.CylinderGeometry(0.145, 0.12, 0.46, 10), whiteMat);
      torso.scale.set(1.05, 1.0, 0.72);
      torso.position.set(0, 1.14, -0.26);
      torso.rotation.x = 0.22;
      const helmet = new THREE.Mesh(new THREE.SphereGeometry(0.15, 12, 10), bodyMat);
      helmet.position.set(0, 1.50, -0.16);
      const visor = new THREE.Mesh(
        new THREE.CylinderGeometry(0.154, 0.154, 0.075, 12, 1, true, -Math.PI * 0.34, Math.PI * 0.68),
        darkMat
      );
      visor.position.set(0, 1.50, -0.15);
      for (const s of [-1, 1]) {
        const arm = new THREE.Mesh(new THREE.CapsuleGeometry(0.042, 0.44, 4, 8), whiteMat);
        arm.position.set(s * 0.22, 1.15, 0.08);
        arm.rotation.x = Math.PI * 0.42;
        arm.rotation.z = s * 0.18;
        g.add(arm);
      }

      g.add(body, deck, saddle, shield, bar, hl, tl, exh, torso, helmet, visor);
      for (const wz of [-0.60, 0.62]) {
        const w = makeRivalWheel(0.29, 0.155);
        w.position.set(0, 0.29, wz);
        g.add(w);
        wheels.push(w);
      }
    }
    return { root: g, wheels };
  }

  startMode(mode, vehicle, discoveredViewpoints = [], reverseRace = false) {
    this.mode = mode;
    this.viewpointGroup.visible = mode === 'free';
    this.taskGroup.visible = mode === 'task';
    this.raceGroup.visible = mode === 'race';

    if (mode === 'free') {
      const foundSet = new Set(discoveredViewpoints);
      for (const item of this.viewpointMeshes) {
        item.group.visible = !foundSet.has(item.vp.id);
      }
      vehicle.resetTo(this.world.getSpawnTransform(0.015));
      return;
    }

    if (mode === 'accident') {
      this.accidentCount = 0;
      this.accidentCombo = 0;
      this.accidentComboTimer = 0;
      this.accidentCoins = 0;
      vehicle.resetTo(this.world.getSpawnTransform(0.015));
      return;
    }

    if (mode === 'task') {
      this.taskIdx = 0;
      vehicle.resetTo(this.world.getSpawnTransform(0.015));
      this._assignNextTask();
      return;
    }

    if (mode === 'race') {
      this.raceReverse = reverseRace;
      this.raceState = 'COUNTDOWN';
      this.countdownTimer = 3.4;
      this.lastCountdownNum = 4;
      this.raceTime = 0;
      this.playerLap = 1;
      this.playerPassedCps = 0;
      this.playerNextCp = reverseRace ? this.checkpointsPerLap - 1 : 1;

      const startT = 0.0;
      const spawn = this.world.getSpawnTransform(startT);
      if (reverseRace) spawn.yaw += Math.PI;
      vehicle.resetTo(spawn);

      // Position rivals cleanly on the starting grid beside & slightly ahead
      this.rivals.forEach((r, idx) => {
        r.progress = 0.004 * (idx + 1);
        r.finished = false;
        r.finishTime = 0;
        r.speed = r.baseSpeed;
        this._placeRival(r);
      });

      for (const np of this.nitroPickups) {
        np.respawnTimer = 0;
        np.group.visible = true;
      }
      this._placeRaceGate();
    }
  }

  _assignNextTask() {
    const tpl = this.taskCatalog[this.taskIdx % this.taskCatalog.length];
    this.taskIdx++;
    const pickup = this.taskStops.find((s) => s.id === tpl.from) || this.taskStops[0];
    const dropoff = this.taskStops.find((s) => s.id === tpl.to) || this.taskStops[1];

    this.currentTask = { ...tpl, pickup, dropoff, timeLeft: tpl.time };
    this.taskStage = 'PICKUP';
    this._placeTaskBeacon(pickup, true);
  }

  _placeTaskBeacon(stop, isPickup) {
    this.beaconGroup.visible = true;
    this.beaconGroup.position.set(stop.x, stop.y, stop.z);
    const col = isPickup ? 0x24c8c4 : 0xffd166;
    this.beaconPillarMat.color.setHex(col);
    this.beaconRingMat.color.setHex(col);
  }

  _placeRaceGate() {
    const cp = this.raceCheckpoints[this.playerNextCp % this.checkpointsPerLap];
    this.cpGate.position.set(cp.x, cp.y, cp.z);
    this.cpGate.rotation.y = cp.yaw;
  }

  _placeRival(r) {
    const loop = this.world.roads[0];
    const dir = this.raceReverse ? -1 : 1;
    const rawT = r.progress * dir;
    const t = ((rawT % 1) + 1) % 1;
    const pt = loop.curve.getPointAt(t);
    const tan = loop.curve.getTangentAt(t).normalize();
    const right = new THREE.Vector3(-tan.z, 0, tan.x).normalize();

    r.position.set(pt.x + right.x * r.lane, pt.y + 0.05, pt.z + right.z * r.lane);
    r.mesh.position.copy(r.position);
    r.mesh.rotation.y = Math.atan2(tan.x * dir, tan.z * dir);
  }

  _updateTaskBreadcrumbs(vehicle, target, elapsed) {
    const loop = this.world.roads[0].samples;
    const dxTotal = target.x - vehicle.position.x;
    const dzTotal = target.z - vehicle.position.z;
    const totalDist = Math.hypot(dxTotal, dzTotal);

    for (let i = 0; i < this.breadcrumbMeshes.length; i++) {
      const m = this.breadcrumbMeshes[i];
      const frac = (i + 1) / (this.breadcrumbMeshes.length + 1);
      if (totalDist < 16) {
        m.visible = false;
        continue;
      }
      // Project smoothly along road samples between player & target
      const wx = vehicle.position.x + dxTotal * frac;
      const wz = vehicle.position.z + dzTotal * frac;
      const near = this.world.sampleRoadXY(wx, wz);
      m.visible = true;
      m.position.set(near.point.x, near.point.y + 0.28 + Math.sin(elapsed * 5 + i) * 0.08, near.point.z);
      m.rotation.y = Math.atan2(target.x - near.point.x, target.z - near.point.z);
    }
  }

  getActiveWaypoint() {
    if (this.mode === 'task' && this.currentTask && this.taskStage !== 'COOLDOWN') {
      const stop = this.taskStage === 'PICKUP' ? this.currentTask.pickup : this.currentTask.dropoff;
      return {
        x: stop.x,
        z: stop.z,
        color: this.taskStage === 'PICKUP' ? '#24c8c4' : '#ffd166',
        colorHex: this.taskStage === 'PICKUP' ? 0x24c8c4 : 0xffd166,
        label: stop.name
      };
    }
    if (this.mode === 'race' && this.raceState !== 'FINISHED') {
      const cp = this.raceCheckpoints[this.playerNextCp % this.checkpointsPerLap];
      return {
        x: cp.x,
        z: cp.z,
        color: '#ffd166',
        colorHex: 0xffd166,
        label: `Checkpoint ${this.playerPassedCps + 1}`
      };
    }
    return null;
  }

  getPlayerRacePosition(vehicle) {
    const cp = this.raceCheckpoints[this.playerNextCp % this.checkpointsPerLap];
    const distToCp = Math.hypot(vehicle.position.x - cp.x, vehicle.position.z - cp.z);
    const cpBonus = Math.max(0, 1 - distToCp / 120) / this.checkpointsPerLap;
    const playerProgress = this.playerPassedCps / this.checkpointsPerLap + cpBonus;

    let rank = 1;
    for (const r of this.rivals) {
      if (r.progress > playerProgress) rank++;
    }
    return { rank, total: this.rivals.length + 1, playerProgress };
  }

  getRivalMinimapDots() {
    if (this.mode !== 'race') return [];
    return this.rivals.map((r) => ({ x: r.position.x, z: r.position.z, color: `#${r.color.toString(16).padStart(6, '0')}` }));
  }

  registerAccidentCrash(baseReward = 35) {
    this.accidentCount += 1;
    this.accidentCombo = this.accidentComboTimer > 0 ? this.accidentCombo + 1 : 1;
    this.accidentComboTimer = 6.5;
    const total = Math.round(baseReward * (1 + (this.accidentCombo - 1) * 0.25));
    this.accidentCoins += total;
    return { count: this.accidentCount, combo: this.accidentCombo, coins: total };
  }

  update(dt, elapsed, vehicle, discoveredViewpoints) {
    const events = [];

    if (this.mode === 'accident') {
      if (this.accidentComboTimer > 0) {
        this.accidentComboTimer = Math.max(0, this.accidentComboTimer - dt);
        if (this.accidentComboTimer <= 0) this.accidentCombo = 0;
      }
      return events;
    }

    if (this.mode === 'free') {
      const foundSet = new Set(discoveredViewpoints);
      for (const item of this.viewpointMeshes) {
        if (!item.group.visible) continue;
        item.orb.rotation.y = elapsed * 2.2;
        item.orb.position.y = 2.6 + Math.sin(elapsed * 3) * 0.35;
        const d = Math.hypot(vehicle.position.x - item.vp.x, vehicle.position.z - item.vp.z);
        if (d < 7.2 && !foundSet.has(item.vp.id)) {
          item.group.visible = false;
          events.push({ type: 'viewpoint', viewpoint: item.vp, coins: 75 });
        }
      }
      return events;
    }

    if (this.mode === 'task') {
      if (this.taskStage === 'COOLDOWN') {
        this.taskCooldown -= dt;
        for (const m of this.breadcrumbMeshes) m.visible = false;
        if (this.taskCooldown <= 0) {
          this._assignNextTask();
          events.push({ type: 'task_assigned', task: this.currentTask });
        }
        return events;
      }
      if (!this.currentTask) return events;

      const pulse = 1 + Math.sin(elapsed * 4.5) * 0.12;
      this.beaconRing.scale.set(pulse, pulse, 1);
      this.beaconDiamond.rotation.y = elapsed * 2.5;
      this.beaconDiamond.position.y = 4.6 + Math.sin(elapsed * 3.2) * 0.4;

      const target = this.taskStage === 'PICKUP' ? this.currentTask.pickup : this.currentTask.dropoff;
      this._updateTaskBreadcrumbs(vehicle, target, elapsed);

      if (this.taskStage === 'DROPOFF') {
        this.currentTask.timeLeft = Math.max(0, this.currentTask.timeLeft - dt);
        if (this.currentTask.timeLeft <= 0) {
          events.push({ type: 'task_expired', task: this.currentTask });
          this.beaconGroup.visible = false;
          this.taskStage = 'COOLDOWN';
          this.taskCooldown = 1.8;
          return events;
        }
      }

      const dist = Math.hypot(vehicle.position.x - target.x, vehicle.position.z - target.z);
      if (dist < 7.8) {
        if (this.taskStage === 'PICKUP') {
          this.taskStage = 'DROPOFF';
          this._placeTaskBeacon(this.currentTask.dropoff, false);
          events.push({ type: 'task_pickup', task: this.currentTask });
        } else {
          const speedBonus = Math.round((this.currentTask.timeLeft / this.currentTask.time) * 60);
          const totalCoins = this.currentTask.reward + speedBonus;
          this.beaconGroup.visible = false;
          for (const m of this.breadcrumbMeshes) m.visible = false;
          this.taskStage = 'COOLDOWN';
          this.taskCooldown = 2.2;
          events.push({
            type: 'task_complete',
            task: this.currentTask,
            base: this.currentTask.reward,
            bonus: speedBonus,
            coins: totalCoins
          });
        }
      }
      return events;
    }

    if (this.mode === 'race') {
      // Animate nitro orbs
      for (const np of this.nitroPickups) {
        if (np.respawnTimer > 0) {
          np.respawnTimer -= dt;
          if (np.respawnTimer <= 0) np.group.visible = true;
        } else {
          np.orb.rotation.y = elapsed * 3.4;
          np.orb.position.y = 1.25 + Math.sin(elapsed * 4.5) * 0.25;
          if (this.raceState === 'RACING' && Math.hypot(vehicle.position.x - np.x, vehicle.position.z - np.z) < 3.8) {
            np.respawnTimer = 8.0;
            np.group.visible = false;
            vehicle.addNitro(55);
            events.push({ type: 'nitro_pickup' });
          }
        }
      }

      if (this.raceState === 'COUNTDOWN') {
        this.countdownTimer -= dt;
        const num = Math.ceil(this.countdownTimer);
        if (num < this.lastCountdownNum && num >= 1) {
          this.lastCountdownNum = num;
          events.push({ type: 'race_countdown', label: String(num) });
        }
        if (this.countdownTimer <= 0) {
          this.raceState = 'RACING';
          events.push({ type: 'race_go' });
        }
        return events;
      }

      if (this.raceState === 'RACING') {
        this.raceTime += dt;
        const { playerProgress } = this.getPlayerRacePosition(vehicle);

        // Update competitive AI rivals with subtle rubber-banding
        for (const r of this.rivals) {
          if (r.finished) continue;
          const gap = playerProgress - r.progress;
          const rubberBand = THREE.MathUtils.clamp(gap * 18, -3.5, 4.5);
          r.speed = r.baseSpeed + rubberBand + Math.sin(elapsed * 1.4 + r.lane) * 1.4;
          r.progress += (r.speed * dt) / 980;
          r.wheelSpin = (r.wheelSpin || 0) + (r.speed * dt) / (r.type === 'buggy' ? 0.41 : 0.29);
          if (r.wheels) {
            for (const w of r.wheels) w.rotation.x = r.wheelSpin;
          }
          this._placeRival(r);
          if (r.progress >= this.totalLaps) {
            r.finished = true;
            r.finishTime = this.raceTime;
          }
        }

        // Check active checkpoint gate capture
        const cp = this.raceCheckpoints[this.playerNextCp % this.checkpointsPerLap];
        if (Math.hypot(vehicle.position.x - cp.x, vehicle.position.z - cp.z) < 9.2) {
          this.playerPassedCps++;
          const dir = this.raceReverse ? -1 : 1;
          this.playerNextCp = (this.playerNextCp + dir + this.checkpointsPerLap) % this.checkpointsPerLap;
          this.playerLap = Math.min(this.totalLaps, Math.floor(this.playerPassedCps / this.checkpointsPerLap) + 1);
          this._placeRaceGate();

          const totalCps = this.totalLaps * this.checkpointsPerLap;
          if (this.playerPassedCps >= totalCps) {
            this.raceState = 'FINISHED';
            const posInfo = this.getPlayerRacePosition(vehicle);
            const prizeTable = [300, 200, 140, 90, 60];
            const prize = prizeTable[Math.min(prizeTable.length - 1, posInfo.rank - 1)];
            events.push({
              type: 'race_finish',
              rank: posInfo.rank,
              total: posInfo.total,
              time: this.raceTime,
              coins: prize
            });
          } else {
            events.push({
              type: 'race_checkpoint',
              passed: this.playerPassedCps,
              total: totalCps,
              lap: this.playerLap
            });
          }
        }
      }
    }

    return events;
  }

  dispose() {
    if (this.group && this.scene) this.scene.remove(this.group);
  }
}
