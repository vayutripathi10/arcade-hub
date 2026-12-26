import * as THREE from 'three';
import { PALETTE } from './config.js';

/**
 * Living Goa Streets — Pooled Animated 3D Pedestrians:
 * - Sidewalk walkers (tourists in summer outfits/sunhats, locals, beachgoers)
 * - Crosswalk walkers crossing cleanly across painted zebra crossings
 * - Smart collision avoidance: dynamically step back & wave if player gets close;
 *   never any graphic violence — only a harmless hop back + minor player speed/horn warning!
 */
export class PedestrianSystem {
  constructor(scene, world) {
    this.scene = scene;
    this.world = world;
    this.group = new THREE.Group();
    this.scene.add(this.group);

    this.peds = [];
    this._spawnPool();
  }

  _createPedMesh(idx) {
    const root = new THREE.Group();
    const outfits = [0xff6b57, 0x24c8c4, 0xffd166, 0xe85d9e, 0x4ea8de, 0xf4a261, 0x72d687, 0xfaf3e0];
    const bottoms = [0x2a4f6e, 0x3d3a4b, 0xc99c66, 0x1d3557];
    const skinHex = PALETTE.skinTones[idx % PALETTE.skinTones.length];
    const shirtMat = new THREE.MeshStandardMaterial({ color: outfits[idx % outfits.length], roughness: 0.82, flatShading: true });
    const shortsMat = new THREE.MeshStandardMaterial({ color: bottoms[idx % bottoms.length], roughness: 0.85, flatShading: true });
    const skinMat = new THREE.MeshStandardMaterial({ color: skinHex, roughness: 0.72, flatShading: true });
    const hairMat = new THREE.MeshStandardMaterial({ color: 0x241814, roughness: 0.9 });

    // Legs (animated swing)
    const legGeo = new THREE.BoxGeometry(0.13, 0.56, 0.14);
    legGeo.translate(0, -0.28, 0);
    const legL = new THREE.Mesh(legGeo, shortsMat);
    legL.position.set(-0.1, 0.58, 0);
    const legR = new THREE.Mesh(legGeo, shortsMat);
    legR.position.set(0.1, 0.58, 0);
    root.add(legL, legR);

    // Torso
    const torso = new THREE.Mesh(new THREE.BoxGeometry(0.36, 0.52, 0.22), shirtMat);
    torso.position.y = 0.86;
    torso.castShadow = true;
    root.add(torso);

    // Arms (animated swing / wave when dodging)
    const armGeo = new THREE.BoxGeometry(0.1, 0.46, 0.1);
    armGeo.translate(0, -0.2, 0);
    const armL = new THREE.Mesh(armGeo, skinMat);
    armL.position.set(-0.24, 1.06, 0);
    const armR = new THREE.Mesh(armGeo, skinMat);
    armR.position.set(0.24, 1.06, 0);
    root.add(armL, armR);

    // Visible Face Head + Optional Tourist Sunhat
    const head = new THREE.Mesh(new THREE.SphereGeometry(0.17, 8, 6), skinMat);
    head.position.y = 1.3;
    head.castShadow = true;
    root.add(head);

    if (idx % 3 === 0) {
      // Goan beach tourist straw sunhat!
      const hatMat = new THREE.MeshStandardMaterial({ color: 0xf2d18c, roughness: 0.85, flatShading: true });
      const brim = new THREE.Mesh(new THREE.CylinderGeometry(0.32, 0.32, 0.04, 10), hatMat);
      brim.position.y = 1.43;
      const crown = new THREE.Mesh(new THREE.CylinderGeometry(0.14, 0.17, 0.14, 8), hatMat);
      crown.position.y = 1.5;
      root.add(brim, crown);
    } else {
      const hair = new THREE.Mesh(new THREE.SphereGeometry(0.18, 8, 6, 0, Math.PI * 2, 0, Math.PI * 0.55), hairMat);
      hair.position.set(0, 1.33, -0.02);
      root.add(hair);
    }

    return { root, legL, legR, armL, armR };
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
        speed: 1.7 + (i % 4) * 0.35,
        phase: i * 1.1,
        waveTimer: 0,
        bumpCooldown: 0,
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
        progress: (i % 2 === 0 ? -0.8 : 0.8),
        dir: i % 2 === 0 ? 1 : -1,
        speed: 0.26 + (i % 3) * 0.04,
        phase: i * 1.5,
        waveTimer: 0,
        bumpCooldown: 0,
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

      if (p.kind === 'sidewalk') {
        const approxLen = p.road.id === 'coastal-loop' ? 980 : 240;
        const moveMult = dangerNear ? 0.35 : 1.0;
        p.t += (p.speed * moveMult * dt * p.dir) / approxLen;
        if (p.road.closed) {
          p.t = ((p.t % 1) + 1) % 1;
        } else if (p.t > 0.94 || p.t < 0.06) {
          p.dir *= -1;
          p.t = THREE.MathUtils.clamp(p.t, 0.06, 0.94);
        }

        // Smart step-back further onto outer sidewalk if player drifts too close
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
        // Crosswalk walker — retreats back to nearest curb if player approaches fast!
        const halfSpan = p.cw.width * 0.5 + 1.45;
        if (dangerNear && Math.abs(p.progress) < 0.95) {
          const retreatDir = p.progress >= 0 ? 1 : -1;
          p.progress = THREE.MathUtils.clamp(p.progress + retreatDir * 0.95 * dt, -1, 1);
          p.waveTimer = 0.75;
        } else {
          p.progress += p.speed * p.dir * dt;
          if (p.progress >= 1) {
            p.progress = 1;
            p.dir = -1;
          } else if (p.progress <= -1) {
            p.progress = -1;
            p.dir = 1;
          }
        }

        const rx = p.cw.right.x * (p.progress * halfSpan);
        const rz = p.cw.right.z * (p.progress * halfSpan);
        p.position.set(p.cw.x + rx, p.cw.y, p.cw.z + rz);
        p.root.position.copy(p.position);
        p.root.rotation.y = Math.atan2(p.cw.right.x * p.dir, p.cw.right.z * p.dir);
      }

      // Walking limb swing & polite dodge wave animation
      const walkSwing = Math.sin(elapsed * 6.5 + p.phase) * 0.48;
      p.legL.rotation.x = walkSwing;
      p.legR.rotation.x = -walkSwing;
      if (p.waveTimer > 0) {
        p.armR.rotation.x = -2.4;
        p.armR.rotation.z = Math.sin(elapsed * 16) * 0.35;
        p.armL.rotation.x = -walkSwing * 0.4;
      } else {
        p.armR.rotation.x = walkSwing * 0.8;
        p.armR.rotation.z = 0;
        p.armL.rotation.x = -walkSwing * 0.8;
      }

      // Harmless proximity bump check (minor speed penalty + horn warning, zero violence!)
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
}
