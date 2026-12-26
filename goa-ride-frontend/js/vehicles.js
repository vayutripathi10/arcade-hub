import * as THREE from 'three';
import { PALETTE, VEHICLE_SPECS } from './config.js';

/**
 * Goa Ride Selectable Player Vehicles:
 * 1) Classic Goan Vespa Scooter (curved leg shield, teardrop cowls, whitewall tires, GA 07 plate, visible face)
 * 2) Open-Top Goan Beach Jeep (rollbar, surfboard, wide knobby wheels, twin headlights, visible driver)
 *
 * Includes working headlights, brake lights, Nitro Boost flames, camera shake,
 * and a 3D FLOATING GLOWING DIRECTIONAL WAYPOINT ARROW above the vehicle that
 * dynamically points toward Task destinations & Race checkpoints!
 */
export class GoaPlayerVehicle {
  constructor(scene, textures, initialType = 'vespa') {
    this.scene = scene;
    this.textures = textures;
    this.type = VEHICLE_SPECS[initialType] ? initialType : 'vespa';
    this.spec = VEHICLE_SPECS[this.type];

    // Physics state
    this.position = new THREE.Vector3();
    this.velocity = new THREE.Vector3();
    this.yaw = 0;
    this.speed = 0;
    this.leanAngle = 0;
    this.pitchAngle = 0;
    this.steerVisual = 0;
    this.wheelSpin = 0;
    this.isBraking = false;
    this.isBoosting = false;
    this.nitro = 100; // 0..100
    this.onRoad = true;
    this.currentZone = 'Baga Beach Road';
    this.invulnTimer = 0;
    this.cameraShake = 0;

    this.camPos = new THREE.Vector3();
    this.camLook = new THREE.Vector3();
    this.camInitialized = false;

    this.root = new THREE.Group();
    this.leanPivot = new THREE.Group();
    this.root.add(this.leanPivot);
    this.scene.add(this.root);

    this.vespaGroup = this._buildVespaModel();
    this.jeepGroup = this._buildJeepModel();
    this.leanPivot.add(this.vespaGroup, this.jeepGroup);

    // 3D Floating Glowing Waypoint Arrow hovering cleanly above vehicle!
    this.waypointArrow = this._buildFloatingWaypointArrow();
    this.waypointArrow.visible = false;
    this.root.add(this.waypointArrow);

    this.setVehicleType(this.type);
  }

  _buildVisibleFaceHead(skinHex, helmetHex) {
    const g = new THREE.Group();
    const skin = new THREE.MeshStandardMaterial({ color: skinHex, roughness: 0.72, flatShading: true });
    const hair = new THREE.MeshStandardMaterial({ color: 0x241814, roughness: 0.9, flatShading: true });
    const dark = new THREE.MeshStandardMaterial({ color: 0x161b26, roughness: 0.15, metalness: 0.65 });
    const smileMat = new THREE.MeshBasicMaterial({ color: 0x6b2f26 });

    const face = new THREE.Mesh(new THREE.SphereGeometry(0.18, 10, 8), skin);
    face.scale.set(0.92, 1.06, 0.96);
    face.castShadow = true;
    g.add(face);

    const nose = new THREE.Mesh(new THREE.BoxGeometry(0.038, 0.052, 0.048), skin);
    nose.position.set(0, -0.01, 0.175);
    g.add(nose);

    for (const lx of [-0.062, 0.062]) {
      const lens = new THREE.Mesh(new THREE.BoxGeometry(0.082, 0.05, 0.028), dark);
      lens.position.set(lx, 0.035, 0.16);
      g.add(lens);
    }
    const smile = new THREE.Mesh(new THREE.BoxGeometry(0.078, 0.022, 0.02), smileMat);
    smile.position.set(0, -0.075, 0.162);
    g.add(smile);

    const hairBack = new THREE.Mesh(new THREE.BoxGeometry(0.23, 0.14, 0.14), hair);
    hairBack.position.set(0, -0.06, -0.11);
    g.add(hairBack);

    if (helmetHex !== null) {
      const hMat = new THREE.MeshStandardMaterial({ color: helmetHex, roughness: 0.35, flatShading: true });
      const shell = new THREE.Mesh(
        new THREE.SphereGeometry(0.21, 10, 8, 0, Math.PI * 2, 0, Math.PI * 0.62),
        hMat
      );
      shell.rotation.x = -0.34;
      shell.position.set(0, 0.025, -0.022);
      g.add(shell);

      const stripe = new THREE.Mesh(
        new THREE.BoxGeometry(0.05, 0.11, 0.32),
        new THREE.MeshStandardMaterial({ color: 0xff5e62, roughness: 0.4 })
      );
      stripe.position.set(0, 0.18, -0.025);
      g.add(stripe);
    }
    return g;
  }

  _buildVespaModel() {
    const g = new THREE.Group();
    const spec = VEHICLE_SPECS.vespa;
    const matBody = new THREE.MeshStandardMaterial({ color: spec.bodyColor, roughness: 0.32, metalness: 0.24, flatShading: true });
    const matCream = new THREE.MeshStandardMaterial({ color: spec.trimColor, roughness: 0.55, flatShading: true });
    const matSeat = new THREE.MeshStandardMaterial({ color: 0x6b3a24, roughness: 0.8, flatShading: true });
    const matChrome = new THREE.MeshStandardMaterial({ color: 0xe6ecf2, roughness: 0.22, metalness: 0.8, flatShading: true });
    const matTire = new THREE.MeshStandardMaterial({ color: 0x201d24, roughness: 0.92, flatShading: true });
    const matGlass = new THREE.MeshStandardMaterial({ color: 0xe8f9ff, transparent: true, opacity: 0.32 });

    const makeWheel = () => {
      const wg = new THREE.Group();
      const t = new THREE.Mesh(new THREE.CylinderGeometry(0.31, 0.31, 0.21, 12), matTire);
      t.rotation.z = Math.PI / 2;
      t.castShadow = true;
      const ww = new THREE.Mesh(new THREE.CylinderGeometry(0.23, 0.23, 0.225, 12), matCream);
      ww.rotation.z = Math.PI / 2;
      const hub = new THREE.Mesh(new THREE.CylinderGeometry(0.15, 0.15, 0.235, 8), matChrome);
      hub.rotation.z = Math.PI / 2;
      wg.add(t, ww, hub);
      return wg;
    };

    this.vespaWheels = [];
    const rearW = makeWheel();
    rearW.position.set(0, 0.31, -0.66);
    g.add(rearW);
    this.vespaWheels.push(rearW);

    // Step-through floorboard + rear monocoque + teardrop side cheeks
    const floor = new THREE.Mesh(new THREE.BoxGeometry(0.56, 0.08, 0.86), matBody);
    floor.position.set(0, 0.28, 0.06);
    g.add(floor);

    const rear = new THREE.Mesh(new THREE.BoxGeometry(0.46, 0.46, 0.86), matBody);
    rear.position.set(0, 0.57, -0.52);
    rear.castShadow = true;
    g.add(rear);

    const cheekGeo = new THREE.SphereGeometry(0.32, 8, 6);
    for (const s of [-1, 1]) {
      const ck = new THREE.Mesh(cheekGeo, matBody);
      ck.scale.set(0.44, 0.78, 1.5);
      ck.position.set(s * 0.26, 0.54, -0.56);
      ck.castShadow = true;
      g.add(ck);
    }

    const saddle = new THREE.Mesh(new THREE.BoxGeometry(0.44, 0.16, 0.78), matSeat);
    saddle.position.set(0, 0.88, -0.44);
    g.add(saddle);

    // License plate + brake light + nitro flame
    const plate = new THREE.Mesh(
      new THREE.PlaneGeometry(0.24, 0.12),
      new THREE.MeshBasicMaterial({ map: this.textures.getLicensePlateTexture('GA 07'), side: THREE.DoubleSide })
    );
    plate.position.set(0, 0.48, -1.04);
    plate.rotation.y = Math.PI;
    g.add(plate);

    this.vespaBrakeMat = new THREE.MeshBasicMaterial({ color: 0xb52424 });
    const tail = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.12, 0.08), this.vespaBrakeMat);
    tail.position.set(0, 0.66, -1.03);
    g.add(tail);

    this.vespaFlame = new THREE.Mesh(
      new THREE.ConeGeometry(0.16, 1.05, 7),
      new THREE.MeshBasicMaterial({ color: 0x38f9ff, transparent: true, opacity: 0.85 })
    );
    this.vespaFlame.rotation.x = -Math.PI / 2;
    this.vespaFlame.position.set(0.24, 0.34, -1.35);
    this.vespaFlame.visible = false;
    g.add(this.vespaFlame);

    // Curved front leg shield + tie nose
    const shield = new THREE.Mesh(new THREE.BoxGeometry(0.56, 0.74, 0.1), matBody);
    shield.position.set(0, 0.66, 0.52);
    shield.rotation.x = -0.22;
    shield.castShadow = true;
    g.add(shield);

    const tie = new THREE.Mesh(new THREE.BoxGeometry(0.12, 0.52, 0.08), matCream);
    tie.position.set(0, 0.68, 0.59);
    tie.rotation.x = -0.22;
    g.add(tie);

    // Steerable Vespa Headset & Front Wheel
    this.vespaSteer = new THREE.Group();
    this.vespaSteer.position.set(0, 1.04, 0.56);
    g.add(this.vespaSteer);

    const mudguard = new THREE.Mesh(
      new THREE.CylinderGeometry(0.36, 0.36, 0.28, 10, 1, false, -Math.PI * 0.42, Math.PI * 0.85),
      matBody
    );
    mudguard.rotation.z = Math.PI / 2;
    mudguard.position.set(0, -0.71, 0.2);
    this.vespaSteer.add(mudguard);

    const frontW = makeWheel();
    frontW.position.set(0, -0.73, 0.2);
    this.vespaSteer.add(frontW);
    this.vespaWheels.push(frontW);

    const headset = new THREE.Mesh(new THREE.BoxGeometry(0.46, 0.18, 0.24), matBody);
    headset.position.set(0, 0.06, 0.02);
    const bar = new THREE.Mesh(new THREE.CylinderGeometry(0.032, 0.032, 0.88, 6), matChrome);
    bar.rotation.z = Math.PI / 2;
    bar.position.set(0, 0.05, 0);
    const screen = new THREE.Mesh(new THREE.BoxGeometry(0.46, 0.32, 0.03), matGlass);
    screen.position.set(0, 0.29, 0.13);
    screen.rotation.x = -0.18;
    const hl = new THREE.Mesh(new THREE.CylinderGeometry(0.13, 0.13, 0.1, 10), new THREE.MeshBasicMaterial({ color: 0xfff4c9 }));
    hl.rotation.x = Math.PI / 2;
    hl.position.set(0, 0.07, 0.18);
    this.vespaSteer.add(headset, bar, screen, hl);

    // Rider with visible face
    const shirt = new THREE.MeshStandardMaterial({ color: 0xff6f4c, roughness: 0.78, flatShading: true });
    const pants = new THREE.MeshStandardMaterial({ color: 0x2a4f6e, roughness: 0.85, flatShading: true });
    const torso = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.54, 0.28), shirt);
    torso.position.set(0, 1.24, -0.34);
    torso.castShadow = true;
    g.add(torso);
    for (const s of [-0.26, 0.26]) {
      const arm = new THREE.Mesh(new THREE.BoxGeometry(0.13, 0.13, 0.62), shirt);
      arm.position.set(s, 1.26, 0.02);
      arm.rotation.x = 0.26;
      g.add(arm);
    }
    for (const s of [-0.15, 0.15]) {
      const leg = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.48, 0.16), pants);
      leg.position.set(s, 0.68, 0.04);
      g.add(leg);
    }
    const head = this._buildVisibleFaceHead(0xdca074, 0xfef4e4);
    head.position.set(0, 1.72, -0.28);
    g.add(head);

    this.vespaScarf = new THREE.Mesh(
      new THREE.BoxGeometry(0.15, 0.06, 0.56),
      new THREE.MeshStandardMaterial({ color: 0xffd166, roughness: 0.75 })
    );
    this.vespaScarf.position.set(0.08, 1.48, -0.56);
    g.add(this.vespaScarf);

    return g;
  }

  _buildJeepModel() {
    // Open-Top Goan Beach Jeep (Thar-style) with rollbar, surfboard, wide wheels, working lights & visible driver!
    const g = new THREE.Group();
    const spec = VEHICLE_SPECS.jeep;
    const matBody = new THREE.MeshStandardMaterial({ color: spec.bodyColor, roughness: 0.42, metalness: 0.18, flatShading: true });
    const matTrim = new THREE.MeshStandardMaterial({ color: spec.trimColor, roughness: 0.5, flatShading: true });
    const matDark = new THREE.MeshStandardMaterial({ color: 0x222029, roughness: 0.9, flatShading: true });
    const matChrome = new THREE.MeshStandardMaterial({ color: 0xe2e8ee, roughness: 0.28, metalness: 0.75, flatShading: true });
    const matSeat = new THREE.MeshStandardMaterial({ color: 0x5c3626, roughness: 0.85, flatShading: true });

    const chassis = new THREE.Mesh(new THREE.BoxGeometry(1.78, 0.66, 3.25), matBody);
    chassis.position.set(0, 0.76, 0);
    chassis.castShadow = true;
    chassis.receiveShadow = true;
    g.add(chassis);

    // Sculpted hood + iconic vertical jeep grille slats
    const hood = new THREE.Mesh(new THREE.BoxGeometry(1.52, 0.36, 1.15), matBody);
    hood.position.set(0, 1.18, 0.98);
    hood.castShadow = true;
    g.add(hood);

    for (let gx = -0.36; gx <= 0.36; gx += 0.18) {
      const slat = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.34, 0.05), matDark);
      slat.position.set(gx, 1.1, 1.62);
      g.add(slat);
    }

    // Windshield frame + tinted glass + open-top tubular rollbar
    const wsFrame = new THREE.Mesh(new THREE.BoxGeometry(1.66, 0.58, 0.12), matTrim);
    wsFrame.position.set(0, 1.54, 0.44);
    wsFrame.rotation.x = -0.22;
    g.add(wsFrame);

    const rollbarTop = new THREE.Mesh(new THREE.CylinderGeometry(0.045, 0.045, 1.54, 6), matDark);
    rollbarTop.rotation.z = Math.PI / 2;
    rollbarTop.position.set(0, 1.88, -0.55);
    g.add(rollbarTop);
    for (const rx of [-0.75, 0.75]) {
      const post = new THREE.Mesh(new THREE.CylinderGeometry(0.045, 0.045, 0.92, 6), matDark);
      post.position.set(rx, 1.44, -0.55);
      g.add(post);
    }

    // Coastal Surfboard strapped across rollbar!
    const surf = new THREE.Mesh(
      new THREE.BoxGeometry(0.54, 0.09, 2.2),
      new THREE.MeshStandardMaterial({ color: 0x24c8c4, roughness: 0.4, flatShading: true })
    );
    surf.position.set(0.45, 1.98, -0.3);
    surf.castShadow = true;
    g.add(surf);

    // Seats + Visible Driver with sunglasses!
    for (const sx of [-0.42, 0.42]) {
      const seat = new THREE.Mesh(new THREE.BoxGeometry(0.56, 0.58, 0.46), matSeat);
      seat.position.set(sx, 1.15, -0.25);
      g.add(seat);
    }
    const dTorso = new THREE.Mesh(
      new THREE.BoxGeometry(0.44, 0.48, 0.28),
      new THREE.MeshStandardMaterial({ color: 0x24c8c4, roughness: 0.8, flatShading: true })
    );
    dTorso.position.set(0.42, 1.32, -0.18);
    const dHead = this._buildVisibleFaceHead(0xdca074, null);
    dHead.position.set(0.42, 1.72, -0.15);
    g.add(dTorso, dHead);

    // 4 Wide Beach Wheels + Rear Spare Tire
    this.jeepWheels = [];
    for (const wx of [-0.94, 0.94]) {
      for (const wz of [-1.05, 1.05]) {
        const wg = new THREE.Group();
        const tire = new THREE.Mesh(new THREE.CylinderGeometry(0.44, 0.44, 0.34, 12), matDark);
        tire.rotation.z = Math.PI / 2;
        tire.castShadow = true;
        const rim = new THREE.Mesh(new THREE.CylinderGeometry(0.24, 0.24, 0.36, 8), matChrome);
        rim.rotation.z = Math.PI / 2;
        wg.add(tire, rim);
        wg.position.set(wx, 0.44, wz);
        g.add(wg);
        this.jeepWheels.push(wg);
      }
    }
    const spare = new THREE.Mesh(new THREE.CylinderGeometry(0.38, 0.38, 0.26, 10), matDark);
    spare.rotation.x = Math.PI / 2;
    spare.position.set(0, 0.92, -1.72);
    g.add(spare);

    // Working Twin Headlights, Brake Lights, GA-07 Plate & Twin Nitro Flames
    const hlMat = new THREE.MeshBasicMaterial({ color: 0xfff4c9 });
    for (const hx of [-0.6, 0.6]) {
      const hl = new THREE.Mesh(new THREE.CylinderGeometry(0.15, 0.15, 0.08, 10), hlMat);
      hl.rotation.x = Math.PI / 2;
      hl.position.set(hx, 1.12, 1.65);
      g.add(hl);
    }

    this.jeepBrakeMat = new THREE.MeshBasicMaterial({ color: 0xb52424 });
    this.jeepFlames = [];
    for (const rx of [-0.68, 0.68]) {
      const bl = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.14, 0.08), this.jeepBrakeMat);
      bl.position.set(rx, 0.9, -1.65);
      g.add(bl);

      const fl = new THREE.Mesh(
        new THREE.ConeGeometry(0.18, 1.15, 7),
        new THREE.MeshBasicMaterial({ color: 0x38f9ff, transparent: true, opacity: 0.85 })
      );
      fl.rotation.x = -Math.PI / 2;
      fl.position.set(rx * 0.72, 0.48, -2.05);
      fl.visible = false;
      g.add(fl);
      this.jeepFlames.push(fl);
    }

    const plate = new THREE.Mesh(
      new THREE.PlaneGeometry(0.36, 0.18),
      new THREE.MeshBasicMaterial({ map: this.textures.getLicensePlateTexture('GA 07'), side: THREE.DoubleSide })
    );
    plate.position.set(0, 0.56, -1.65);
    plate.rotation.y = Math.PI;
    g.add(plate);

    return g;
  }

  _buildFloatingWaypointArrow() {
    // Clear 3D Glowing Directional Arrow hovering above vehicle in Task & Race Modes!
    const pivot = new THREE.Group();
    pivot.position.set(0, 3.05, 0);

    const arrowMat = new THREE.MeshStandardMaterial({
      color: 0xffd166,
      emissive: 0xff9a44,
      emissiveIntensity: 0.85,
      roughness: 0.25,
      flatShading: true
    });
    this.waypointArrowMat = arrowMat;

    // Arrow shaft + bright chevron tip pointing along +Z
    const shaft = new THREE.Mesh(new THREE.BoxGeometry(0.26, 0.16, 0.95), arrowMat);
    shaft.position.z = -0.25;
    const head = new THREE.Mesh(new THREE.ConeGeometry(0.48, 0.9, 4), arrowMat);
    head.rotation.x = Math.PI / 2;
    head.rotation.y = Math.PI * 0.25;
    head.position.z = 0.58;

    pivot.add(shaft, head);
    return pivot;
  }

  setVehicleType(type) {
    this.type = VEHICLE_SPECS[type] ? type : 'vespa';
    this.spec = VEHICLE_SPECS[this.type];
    this.vespaGroup.visible = this.type === 'vespa';
    this.jeepGroup.visible = this.type === 'jeep';
    this.waypointArrow.position.y = this.type === 'jeep' ? 3.25 : 2.95;
  }

  addNitro(amount = 45) {
    this.nitro = Math.min(100, this.nitro + amount);
  }

  applyMinorPenalty(normalX, normalZ, factor = 0.72) {
    if (this.invulnTimer > 0) return false;
    this.invulnTimer = 0.6;
    this.cameraShake = 0.38;
    this.velocity.multiplyScalar(factor);
    this.speed *= factor;
    this.velocity.x += normalX * 2.2;
    this.velocity.z += normalZ * 2.2;
    return true;
  }

  resetTo(transform) {
    this.position.copy(transform.position);
    this.yaw = transform.yaw;
    this.velocity.set(0, 0, 0);
    this.speed = 0;
    this.leanAngle = 0;
    this.pitchAngle = 0;
    this.steerVisual = 0;
    this.nitro = 100;
    this.isBoosting = false;
    this.invulnTimer = 0;
    this.cameraShake = 0;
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

    // Point arrow smoothly in world XZ toward targetPos (compensating for root.rotation.y = this.yaw)
    const desiredWorldYaw = Math.atan2(targetPos.x - this.position.x, targetPos.z - this.position.z);
    this.waypointArrow.rotation.y = desiredWorldYaw - this.yaw;
    const baseY = this.type === 'jeep' ? 3.25 : 2.95;
    this.waypointArrow.position.y = baseY + Math.sin(elapsed * 5.2) * 0.16;
  }

  update(dt, input, world, elapsed, locked = false) {
    if (this.invulnTimer > 0) this.invulnTimer = Math.max(0, this.invulnTimer - dt);
    if (this.cameraShake > 0) this.cameraShake = Math.max(0, this.cameraShake - dt * 1.7);

    const spec = this.spec;
    const throttle = locked ? 0 : input.throttle;
    const brake = locked ? 1 : input.brake;
    const steer = locked ? 0 : input.steer;
    const wantNitro = !locked && input.nitro && throttle > 0.1 && this.nitro > 4;

    this.isBoosting = wantNitro;
    if (this.isBoosting) {
      this.nitro = Math.max(0, this.nitro - dt * 30);
    } else {
      this.nitro = Math.min(100, this.nitro + dt * 7.5);
    }

    const fwdX = Math.sin(this.yaw);
    const fwdZ = Math.cos(this.yaw);
    const rightX = -fwdZ;
    const rightZ = fwdX;

    let fwdVel = this.velocity.x * fwdX + this.velocity.z * fwdZ;
    let latVel = this.velocity.x * rightX + this.velocity.z * rightZ;

    this.isBraking = brake > 0.1 && fwdVel > 0.5;
    const boostAccel = this.isBoosting ? 1.55 : 1.0;

    if (throttle > 0.05) {
      fwdVel += throttle * spec.accel * boostAccel * dt;
    }
    if (brake > 0.05) {
      if (fwdVel > 0.6) {
        fwdVel = Math.max(0, fwdVel - brake * spec.brakeDecel * dt);
      } else if (!locked) {
        fwdVel -= brake * (spec.accel * 0.55) * dt;
      }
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

    latVel *= Math.exp(-10.5 * dt);
    this.velocity.x = nFwdX * fwdVel + nRightX * latVel;
    this.velocity.z = nFwdZ * fwdVel + nRightZ * latVel;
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

    const sr = THREE.MathUtils.clamp(absSpd / 16, 0, 1);
    const targetLean = -steer * spec.maxLean * sr;
    this.leanAngle = THREE.MathUtils.lerp(this.leanAngle, targetLean, 1 - Math.exp(-8 * dt));
    this.pitchAngle = THREE.MathUtils.lerp(
      this.pitchAngle,
      (this.isBoosting ? -0.07 : throttle > 0.1 ? -0.035 : 0) + (this.isBraking ? 0.065 : 0),
      1 - Math.exp(-8 * dt)
    );
    this.steerVisual = THREE.MathUtils.lerp(this.steerVisual, -steer * THREE.MathUtils.lerp(0.42, 0.15, sr), 1 - Math.exp(-12 * dt));
    this.wheelSpin += (this.speed / (this.type === 'jeep' ? 0.44 : 0.31)) * dt;

    // Brake lights & Nitro exhaust flames
    const brakeHex = this.isBraking ? 0xff6e54 : 0x992424;
    this.vespaBrakeMat.color.setHex(brakeHex);
    this.jeepBrakeMat.color.setHex(brakeHex);

    const flScale = 0.8 + Math.sin(elapsed * 45) * 0.28;
    this.vespaFlame.visible = this.type === 'vespa' && this.isBoosting;
    this.vespaFlame.scale.set(1, flScale, 1);
    for (const fl of this.jeepFlames) {
      fl.visible = this.type === 'jeep' && this.isBoosting;
      fl.scale.set(1, flScale, 1);
    }

    if (this.vespaScarf) {
      this.vespaScarf.rotation.y = Math.sin(elapsed * (6 + absSpd * 0.7)) * (0.08 + sr * 0.24);
    }

    this._syncTransform(elapsed);
  }

  _syncTransform(elapsed) {
    const hum = Math.sin(elapsed * 22) * (Math.abs(this.speed) < 0.8 ? 0.006 : 0.003);
    this.root.position.set(this.position.x, this.position.y + hum, this.position.z);
    this.root.rotation.y = this.yaw;
    this.leanPivot.rotation.z = this.leanAngle;
    this.leanPivot.rotation.x = this.pitchAngle;

    this.vespaSteer.rotation.y = this.steerVisual;
    for (const w of this.vespaWheels) w.rotation.x = this.wheelSpin;
    for (const w of this.jeepWheels) w.rotation.x = this.wheelSpin;
  }

  updateCamera(camera, mode, dt, elapsed) {
    const fwdX = Math.sin(this.yaw);
    const fwdZ = Math.cos(this.yaw);
    const topMax = this.spec.maxSpeed + this.spec.nitroBonus;
    const sr = THREE.MathUtils.clamp(Math.abs(this.speed) / topMax, 0, 1);

    if (mode === 'menu') {
      // Showcase vehicle in right half beside the main menu card
      const ang = this.yaw + 2.45 + Math.sin(elapsed * 0.28) * 0.34;
      const dist = this.type === 'jeep' ? 6.2 : 4.8;
      const cx = this.position.x - Math.sin(ang) * dist;
      const cz = this.position.z - Math.cos(ang) * dist;
      camera.position.set(cx, this.position.y + 2.0 + Math.sin(elapsed * 0.4) * 0.14, cz);

      const shift = camera.aspect > 1.15 ? 1.25 : 0;
      const dx = this.position.x - cx;
      const dz = this.position.z - cz;
      const len = Math.max(0.01, Math.hypot(dx, dz));
      camera.lookAt(this.position.x + (dz / len) * shift, this.position.y + 1.1, this.position.z + (-dx / len) * shift);
      camera.fov = 50;
      camera.updateProjectionMatrix();
      this.camInitialized = false;
      return;
    }

    const baseDist = this.type === 'jeep' ? 7.2 : 6.0;
    const chaseDist = THREE.MathUtils.lerp(baseDist, baseDist + 1.2, sr) + (this.isBoosting ? 0.6 : 0);
    const chaseH = this.type === 'jeep' ? 3.25 : 2.8;

    const desiredPos = new THREE.Vector3(
      this.position.x - fwdX * chaseDist,
      this.position.y + chaseH,
      this.position.z - fwdZ * chaseDist
    );
    const desiredLook = new THREE.Vector3(
      this.position.x + fwdX * 7.2,
      this.position.y + 1.45,
      this.position.z + fwdZ * 7.2
    );

    if (!this.camInitialized) {
      this.camPos.copy(desiredPos);
      this.camLook.copy(desiredLook);
      this.camInitialized = true;
    } else {
      this.camPos.lerp(desiredPos, 1 - Math.exp(-8 * dt));
      this.camLook.lerp(desiredLook, 1 - Math.exp(-12 * dt));
    }

    camera.position.copy(this.camPos);
    if (this.cameraShake > 0) {
      const s = this.cameraShake * 0.45;
      camera.position.x += (Math.random() - 0.5) * s;
      camera.position.y += (Math.random() - 0.5) * s;
    }
    camera.lookAt(this.camLook);

    const targetFov = THREE.MathUtils.lerp(58, 72, sr) + (this.isBoosting ? 5 : 0);
    camera.fov = THREE.MathUtils.lerp(camera.fov, targetFov, 1 - Math.exp(-6 * dt));
    camera.updateProjectionMatrix();
  }

  getSpeedKmh() {
    return Math.round(Math.abs(this.speed) * 3.6);
  }
}
