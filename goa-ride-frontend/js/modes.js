import * as THREE from 'three';
import { PALETTE } from './config.js?v=18';

/**
 * Goa Ride Game Mode Controller:
 * 1) Free Roam Mode: Relaxed exploration + 5 Hidden Scenic Viewpoints
 * 2) Task Mode: Delivery / Tourist Drop-Off with countdown timer, glowing beacon,
 *    glowing road checkpoint breadcrumb markers, 3D floating arrow target, & coin rewards
 * 3) Race Mode: 2-Lap Goa Coastal Circuit vs 4 AI Rivals (scooters & beach buggies),
 *    3-2-1-GO countdown, live position tracker (1st/5th), nitro boost pickups, & podium results!
 */
export class GoaModeManager {
  constructor(scene, world, playerVehicle = null) {
    this.scene = scene;
    this.world = world;
    this.playerVehicle = playerVehicle;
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

    // 4 Competitive AI Rivals using ONLY Standardized Approved Vehicles (Zero boxy buggies/legacy scooters!)
    const rivalDefs = [
      { name: 'Vikram (Porsche 911 GT)', type: 'gt911', color: 0xb81d2a, baseSpeed: 30.2, lane: 2.4 },
      { name: 'Zoya (Beach Jeep)', type: 'jeep', color: 0x189ea8, baseSpeed: 29.4, lane: -2.4 },
      { name: 'Arjun (Royal Enfield 350)', type: 'enfield', color: 0x262d36, baseSpeed: 28.6, lane: 1.0 },
      { name: 'Priya (Classic Vespa)', type: 'vespa', color: 0xe85a4f, baseSpeed: 27.8, lane: -1.0 }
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
    let wheels = [];

    // Clone the EXACT approved high-detail standardized vehicle from GoaPlayerVehicle (shared GPU BufferGeometry!)
    const cloned = this.playerVehicle
      ? this.playerVehicle.createStandardizedClone(type, { colorHex: hex })
      : null;

    if (cloned) {
      g.add(cloned.group);
      wheels = cloned.wheels;
    }

    // Add an articulated helmeted AI racer on open vehicles (Royal Enfield, Classic Vespa, Beach Jeep)
    if (type === 'vespa' || type === 'enfield' || type === 'jeep') {
      const jacketMat = new THREE.MeshStandardMaterial({ color: 0x1e2430, roughness: 0.72 });
      const pantsMat = new THREE.MeshStandardMaterial({ color: 0x2a313e, roughness: 0.78 });
      const helmetMat = new THREE.MeshPhysicalMaterial({ color: hex, roughness: 0.22, metalness: 0.35, clearcoat: 1.0 });
      const visorMat = new THREE.MeshPhysicalMaterial({ color: 0x0b121c, roughness: 0.05, metalness: 0.72, clearcoat: 1.0 });
      const rider = new THREE.Group();

      if (type === 'jeep') {
        rider.position.set(0.42, 0.24, -0.22);
      } else if (type === 'enfield') {
        rider.position.set(0, 0.04, -0.02);
      }

      const torso = new THREE.Mesh(new THREE.CylinderGeometry(0.145, 0.12, 0.46, 10), jacketMat);
      torso.scale.set(1.05, 1.0, 0.70);
      torso.position.set(0, 1.16, -0.24);
      torso.rotation.x = type === 'jeep' ? 0.06 : 0.20;
      const helmet = new THREE.Mesh(new THREE.SphereGeometry(0.138, 12, 10), helmetMat);
      helmet.position.set(0, 1.54, -0.18);
      const visor = new THREE.Mesh(
        new THREE.CylinderGeometry(0.142, 0.142, 0.072, 12, 1, true, -Math.PI * 0.34, Math.PI * 0.68),
        visorMat
      );
      visor.position.set(0, 1.54, -0.17);
      rider.add(torso, helmet, visor);

      for (const s of [-1, 1]) {
        const arm = new THREE.Mesh(new THREE.CapsuleGeometry(0.042, 0.42, 4, 8), jacketMat);
        arm.position.set(s * 0.20, 1.14, 0.06);
        arm.rotation.x = Math.PI * 0.44;
        arm.rotation.z = s * 0.16;
        rider.add(arm);
        if (type !== 'jeep') {
          const leg = new THREE.Mesh(new THREE.CapsuleGeometry(0.056, 0.40, 4, 8), pantsMat);
          leg.position.set(s * 0.16, 0.64, -0.06);
          leg.rotation.x = -0.32;
          rider.add(leg);
        }
      }
      g.add(rider);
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
