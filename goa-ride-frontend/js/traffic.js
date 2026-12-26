import * as THREE from 'three';
import { PALETTE } from './config.js';

/**
 * Ambient Goan Traffic System:
 * - Iconic Yellow-and-Black Goa Taxis
 * - Colorful Goan Tourist Buses
 * - Rental Vespa Scooters (varied colors + distinct colored helmets & visible faces)
 * - Smart braking & polite horn warning when player stops ahead in their lane
 */
export class GoaTraffic {
  constructor(scene, world) {
    this.scene = scene;
    this.world = world;
    this.group = new THREE.Group();
    this.scene.add(this.group);

    this.vehicles = [];
    this._spawnFleet();
  }

  _spawnFleet() {
    const configs = [
      // Outer coastal highway
      { roadIdx: 0, t: 0.09, dir: 1, lane: 2.55, speed: 12.2, type: 'taxi' },
      { roadIdx: 0, t: 0.19, dir: -1, lane: -2.55, speed: 13.0, type: 'scooter', colorIdx: 0, helmetIdx: 1 },
      { roadIdx: 0, t: 0.31, dir: 1, lane: 2.55, speed: 10.6, type: 'bus' },
      { roadIdx: 0, t: 0.44, dir: -1, lane: -2.55, speed: 12.8, type: 'taxi' },
      { roadIdx: 0, t: 0.56, dir: 1, lane: 2.55, speed: 13.4, type: 'scooter', colorIdx: 2, helmetIdx: 5 },
      { roadIdx: 0, t: 0.69, dir: -1, lane: -2.55, speed: 10.8, type: 'bus' },
      { roadIdx: 0, t: 0.81, dir: 1, lane: 2.55, speed: 13.2, type: 'scooter', colorIdx: 4, helmetIdx: 6 },
      { roadIdx: 0, t: 0.91, dir: -1, lane: -2.55, speed: 12.5, type: 'taxi' },
      // Chapora Ridge crossroad
      { roadIdx: 1, t: 0.25, dir: 1, lane: 1.95, speed: 11.4, type: 'scooter', colorIdx: 1, helmetIdx: 2 },
      { roadIdx: 1, t: 0.74, dir: -1, lane: -1.95, speed: 11.6, type: 'taxi' }
    ];

    configs.forEach((cfg, idx) => {
      const road = this.world.roads[cfg.roadIdx];
      if (!road) return;

      let built;
      if (cfg.type === 'taxi') built = this._buildGoaTaxi();
      else if (cfg.type === 'bus') built = this._buildTouristBus(idx);
      else built = this._buildRentalScooter(cfg.colorIdx || 0, cfg.helmetIdx || 0);

      this.group.add(built.root);
      const v = {
        id: `traffic-${idx}`,
        type: cfg.type,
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
        ...built
      };
      this._placeOnRoad(v);
      this.vehicles.push(v);
    });
  }

  _buildGoaTaxi() {
    // Iconic Black-and-Yellow Goa Taxi!
    const root = new THREE.Group();
    const blackMat = new THREE.MeshStandardMaterial({ color: 0x1b1c22, roughness: 0.42, metalness: 0.25, flatShading: true });
    const yellowMat = new THREE.MeshStandardMaterial({ color: 0xffc824, roughness: 0.4, flatShading: true });
    const glassMat = new THREE.MeshStandardMaterial({ color: 0x99d6ea, roughness: 0.2, metalness: 0.4 });
    const tireMat = new THREE.MeshStandardMaterial({ color: 0x1f1d24, roughness: 0.9 });

    const lower = new THREE.Mesh(new THREE.BoxGeometry(1.78, 0.68, 3.6), blackMat);
    lower.position.y = 0.68;
    lower.castShadow = true;
    const cabin = new THREE.Mesh(new THREE.BoxGeometry(1.56, 0.62, 1.85), yellowMat);
    cabin.position.set(0, 1.3, -0.1);
    cabin.castShadow = true;
    const glass = new THREE.Mesh(new THREE.BoxGeometry(1.58, 0.4, 1.68), glassMat);
    glass.position.set(0, 1.28, -0.1);
    const taxiSign = new THREE.Mesh(new THREE.BoxGeometry(0.56, 0.2, 0.24), new THREE.MeshBasicMaterial({ color: 0xfff0a6 }));
    taxiSign.position.set(0, 1.71, 0.1);
    root.add(lower, cabin, glass, taxiSign);

    const wheels = [];
    for (const wx of [-0.88, 0.88]) {
      for (const wz of [-1.1, 1.1]) {
        const w = new THREE.Mesh(new THREE.CylinderGeometry(0.36, 0.36, 0.24, 10), tireMat);
        w.rotation.z = Math.PI / 2;
        w.position.set(wx, 0.36, wz);
        root.add(w);
        wheels.push(w);
      }
    }

    const brakeMat = new THREE.MeshBasicMaterial({ color: 0xaa2424 });
    for (const bx of [-0.62, 0.62]) {
      const bl = new THREE.Mesh(new THREE.BoxGeometry(0.28, 0.14, 0.08), brakeMat);
      bl.position.set(bx, 0.72, -1.82);
      const hl = new THREE.Mesh(new THREE.BoxGeometry(0.26, 0.16, 0.08), new THREE.MeshBasicMaterial({ color: 0xfff3c4 }));
      hl.position.set(bx, 0.72, 1.82);
      root.add(bl, hl);
    }

    return { root, wheels, brakeMat };
  }

  _buildTouristBus(idx) {
    // Colorful Goan Coastal Tourist Bus
    const root = new THREE.Group();
    const bodyCol = idx % 2 === 0 ? 0x2482c4 : 0xe05844;
    const bodyMat = new THREE.MeshStandardMaterial({ color: bodyCol, roughness: 0.5, flatShading: true });
    const whiteMat = new THREE.MeshStandardMaterial({ color: 0xfbf6ec, roughness: 0.6, flatShading: true });
    const winMat = new THREE.MeshStandardMaterial({ color: 0x7bcce6, roughness: 0.2, metalness: 0.35 });
    const tireMat = new THREE.MeshStandardMaterial({ color: 0x1e1c22, roughness: 0.9 });

    const body = new THREE.Mesh(new THREE.BoxGeometry(2.2, 1.9, 6.2), bodyMat);
    body.position.y = 1.48;
    body.castShadow = true;
    const stripe = new THREE.Mesh(new THREE.BoxGeometry(2.24, 0.36, 6.22), whiteMat);
    stripe.position.y = 1.15;
    const windows = new THREE.Mesh(new THREE.BoxGeometry(2.23, 0.72, 5.4), winMat);
    windows.position.y = 1.85;
    const roof = new THREE.Mesh(new THREE.BoxGeometry(2.12, 0.18, 6.0), whiteMat);
    roof.position.y = 2.48;
    root.add(body, stripe, windows, roof);

    const wheels = [];
    for (const wx of [-1.05, 1.05]) {
      for (const wz of [-1.9, 1.9]) {
        const w = new THREE.Mesh(new THREE.CylinderGeometry(0.48, 0.48, 0.3, 10), tireMat);
        w.rotation.z = Math.PI / 2;
        w.position.set(wx, 0.48, wz);
        root.add(w);
        wheels.push(w);
      }
    }

    const brakeMat = new THREE.MeshBasicMaterial({ color: 0xaa2424 });
    for (const bx of [-0.76, 0.76]) {
      const bl = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.2, 0.08), brakeMat);
      bl.position.set(bx, 0.9, -3.12);
      const hl = new THREE.Mesh(new THREE.BoxGeometry(0.3, 0.2, 0.08), new THREE.MeshBasicMaterial({ color: 0xfff3c4 }));
      hl.position.set(bx, 0.9, 3.12);
      root.add(bl, hl);
    }

    return { root, wheels, brakeMat };
  }

  _buildRentalScooter(colorIdx, helmetIdx) {
    const root = new THREE.Group();
    const bodyHex = PALETTE.scooterColors[colorIdx % PALETTE.scooterColors.length];
    const helmetHex = PALETTE.helmetColors[helmetIdx % PALETTE.helmetColors.length];
    const skinHex = PALETTE.skinTones[(colorIdx + helmetIdx) % PALETTE.skinTones.length];

    const bodyMat = new THREE.MeshStandardMaterial({ color: bodyHex, roughness: 0.35, flatShading: true });
    const creamMat = new THREE.MeshStandardMaterial({ color: 0xfaf0dc, roughness: 0.6 });
    const tireMat = new THREE.MeshStandardMaterial({ color: 0x201d24, roughness: 0.9 });

    const wheels = [];
    for (const wz of [-0.6, 0.62]) {
      const w = new THREE.Mesh(new THREE.CylinderGeometry(0.28, 0.28, 0.18, 10), tireMat);
      w.rotation.z = Math.PI / 2;
      w.position.set(0, 0.28, wz);
      root.add(w);
      wheels.push(w);
    }

    const body = new THREE.Mesh(new THREE.BoxGeometry(0.46, 0.46, 0.8), bodyMat);
    body.position.set(0, 0.56, -0.42);
    body.castShadow = true;
    const shield = new THREE.Mesh(new THREE.BoxGeometry(0.5, 0.66, 0.1), bodyMat);
    shield.position.set(0, 0.64, 0.5);
    shield.rotation.x = -0.2;
    const rider = new THREE.Mesh(
      new THREE.BoxGeometry(0.38, 0.5, 0.24),
      new THREE.MeshStandardMaterial({ color: 0xffd166, roughness: 0.8, flatShading: true })
    );
    rider.position.set(0, 1.18, -0.24);
    const face = new THREE.Mesh(
      new THREE.SphereGeometry(0.17, 8, 6),
      new THREE.MeshStandardMaterial({ color: skinHex, roughness: 0.72 })
    );
    face.position.set(0, 1.6, -0.2);
    const helmet = new THREE.Mesh(
      new THREE.SphereGeometry(0.195, 8, 6, 0, Math.PI * 2, 0, Math.PI * 0.6),
      new THREE.MeshStandardMaterial({ color: helmetHex, roughness: 0.35 })
    );
    helmet.rotation.x = -0.34;
    helmet.position.set(0, 1.62, -0.22);
    const hl = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.11, 0.08, 8), new THREE.MeshBasicMaterial({ color: 0xfff3c4 }));
    hl.rotation.x = Math.PI / 2;
    hl.position.set(0, 1.0, 0.58);
    const brakeMat = new THREE.MeshBasicMaterial({ color: 0xaa2424 });
    const tl = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.1, 0.06), brakeMat);
    tl.position.set(0, 0.66, -0.84);
    root.add(body, shield, rider, face, helmet, hl, tl, new THREE.Mesh(new THREE.BoxGeometry(0.44, 0.07, 0.76), creamMat));

    return { root, wheels, brakeMat };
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

  update(dt, playerPos, playerRadius, onTrafficHorn) {
    if (!this.group.visible) return null;
    let collision = null;

    for (let i = 0; i < this.vehicles.length; i++) {
      const v = this.vehicles[i];
      if (v.hornCooldown > 0) v.hornCooldown -= dt;
      if (v.bumpTimer > 0) v.bumpTimer -= dt;

      // Smart braking & horn if player blocks directly ahead in this vehicle's lane
      const toPlayerX = playerPos.x - v.position.x;
      const toPlayerZ = playerPos.z - v.position.z;
      const dist = Math.hypot(toPlayerX, toPlayerZ);
      const fwdX = Math.sin(v.yaw);
      const fwdZ = Math.cos(v.yaw);
      const forwardProj = toPlayerX * fwdX + toPlayerZ * fwdZ;
      const lateralProj = Math.abs(-toPlayerX * fwdZ + toPlayerZ * fwdX);

      const blocked = forwardProj > 0.5 && forwardProj < 12.5 && lateralProj < v.radius + 1.1;
      const targetSpd = blocked ? 0 : v.baseSpeed;
      v.curSpeed = THREE.MathUtils.lerp(v.curSpeed, targetSpd, 1 - Math.exp(-(blocked ? 8 : 3.5) * dt));
      v.brakeMat.color.setHex(blocked ? 0xff4c4c : 0x992424);

      if (blocked && v.hornCooldown <= 0) {
        v.hornCooldown = 3.2;
        onTrafficHorn?.();
      }

      const approxLen = v.road.id === 'coastal-loop' ? 980 : 240;
      v.t += (v.curSpeed * dt * v.dir) / approxLen;
      if (!v.road.closed) {
        if (v.t >= 0.95) {
          v.t = 0.95;
          v.dir = -1;
          v.lane = -Math.abs(v.lane);
        } else if (v.t <= 0.05) {
          v.t = 0.05;
          v.dir = 1;
          v.lane = Math.abs(v.lane);
        }
      }
      this._placeOnRoad(v);

      for (const w of v.wheels) w.rotation.x += v.curSpeed * 2.2 * dt;

      // Collision check with player
      const minD = v.radius + playerRadius;
      if (dist < minD && dist > 0.001 && v.bumpTimer <= 0) {
        v.bumpTimer = 1.0;
        collision = {
          vehicleName: v.name,
          normalX: toPlayerX / dist,
          normalZ: toPlayerZ / dist
        };
      }
    }

    return collision;
  }

  getMinimapDots() {
    if (!this.group.visible) return [];
    return this.vehicles.map((v) => ({ x: v.position.x, z: v.position.z, type: v.type }));
  }
}
