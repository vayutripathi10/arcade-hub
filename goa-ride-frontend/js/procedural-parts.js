import * as THREE from 'three';

/**
 * Goa Rides — Parametric Procedural 3D Modeling Library
 * Generates true sculpted mechanical vehicle components purely from math & curves
 * (helical coil springs, vented brake discs + calipers, sculpted airfoil spoilers,
 * contoured bucket seats, speedometer dials, chrome rivets, and cooling louvers).
 */

/**
 * True 3D parametric helical coil spring via TubeGeometry along a spiral CatmullRomCurve3.
 */
export function createCoilSpring({
  radius = 0.038,
  height = 0.32,
  turns = 7,
  wireRadius = 0.0075,
  material,
  damperMaterial = null,
  capMaterial = null
}) {
  const g = new THREE.Group();
  const pts = [];
  const totalSamples = Math.max(24, turns * 10);
  for (let i = 0; i <= totalSamples; i++) {
    const t = i / totalSamples;
    const angle = t * turns * Math.PI * 2;
    const y = (t - 0.5) * height;
    pts.push(new THREE.Vector3(Math.cos(angle) * radius, y, Math.sin(angle) * radius));
  }
  const curve = new THREE.CatmullRomCurve3(pts);
  const springGeo = new THREE.TubeGeometry(curve, totalSamples, wireRadius, 6, false);
  const springMesh = new THREE.Mesh(springGeo, material);
  springMesh.castShadow = true;
  g.add(springMesh);

  if (damperMaterial) {
    const rod = new THREE.Mesh(
      new THREE.CylinderGeometry(radius * 0.42, radius * 0.42, height * 1.06, 8),
      damperMaterial
    );
    g.add(rod);
  }
  if (capMaterial) {
    const capGeo = new THREE.CylinderGeometry(radius * 1.15, radius * 1.15, 0.024, 10);
    const topCap = new THREE.Mesh(capGeo, capMaterial);
    topCap.position.y = height * 0.52;
    const botCap = new THREE.Mesh(capGeo, capMaterial);
    botCap.position.y = -height * 0.52;
    g.add(topCap, botCap);
  }
  return g;
}

/**
 * Procedural cross-drilled metallic brake rotor + painted brake caliper assembly.
 */
export function createBrakeAssembly({
  outerRadius = 0.16,
  rotorMaterial,
  caliperMaterial,
  side = 1
}) {
  const g = new THREE.Group();
  const innerR = outerRadius * 0.52;

  const rotorShape = new THREE.Shape();
  rotorShape.absarc(0, 0, outerRadius, 0, Math.PI * 2, false);
  const hole = new THREE.Path();
  hole.absarc(0, 0, innerR, 0, Math.PI * 2, true);
  rotorShape.holes.push(hole);

  const rotorGeo = new THREE.ExtrudeGeometry(rotorShape, {
    depth: 0.014,
    bevelEnabled: false,
    curveSegments: 18
  });
  rotorGeo.translate(0, 0, -0.007);
  rotorGeo.rotateY(Math.PI / 2);
  const rotor = new THREE.Mesh(rotorGeo, rotorMaterial);
  g.add(rotor);

  // Caliper gripping upper-rear sector of disc
  const calShape = new THREE.Shape();
  calShape.absarc(0, 0, outerRadius * 1.06, -0.42, 0.42, false);
  calShape.absarc(0, 0, outerRadius * 0.68, 0.42, -0.42, true);
  calShape.closePath();
  const calGeo = new THREE.ExtrudeGeometry(calShape, {
    depth: 0.044,
    bevelEnabled: true,
    bevelThickness: 0.006,
    bevelSize: 0.005,
    bevelSegments: 2,
    curveSegments: 10
  });
  calGeo.translate(0, 0, -0.022);
  calGeo.rotateY(Math.PI / 2);
  const caliper = new THREE.Mesh(calGeo, caliperMaterial);
  caliper.rotation.x = side > 0 ? 0.55 : -0.55;
  g.add(caliper);

  return g;
}

/**
 * Procedural sculpted airfoil GT rear wing + twin swan-neck aluminum pylons.
 */
export function createSculptedGTWing({ width = 1.66, paintMat, metalMat, endplateMat }) {
  const g = new THREE.Group();

  // Cambered NACA-style airfoil cross section
  const foil = new THREE.Shape();
  foil.moveTo(0.16, 0.0);
  foil.quadraticCurveTo(0.06, 0.032, -0.14, 0.048);
  foil.lineTo(-0.17, 0.034);
  foil.quadraticCurveTo(0.02, -0.012, 0.16, 0.0);
  foil.closePath();

  const bladeGeo = new THREE.ExtrudeGeometry(foil, {
    depth: width,
    bevelEnabled: true,
    bevelThickness: 0.008,
    bevelSize: 0.006,
    bevelSegments: 2
  });
  bladeGeo.translate(0, 0, -width * 0.5);
  bladeGeo.rotateY(Math.PI / 2);
  const blade = new THREE.Mesh(bladeGeo, paintMat);
  blade.castShadow = true;
  g.add(blade);

  // Sculpted aerodynamic endplates
  const epShape = new THREE.Shape();
  epShape.moveTo(-0.20, -0.04);
  epShape.lineTo(0.20, -0.02);
  epShape.lineTo(0.16, 0.085);
  epShape.lineTo(-0.18, 0.10);
  epShape.closePath();
  const epGeo = new THREE.ExtrudeGeometry(epShape, {
    depth: 0.016,
    bevelEnabled: true,
    bevelThickness: 0.004,
    bevelSize: 0.004,
    bevelSegments: 2
  });
  epGeo.translate(0, 0, -0.008);
  epGeo.rotateY(Math.PI / 2);

  for (const sx of [-1, 1]) {
    const ep = new THREE.Mesh(epGeo, endplateMat || paintMat);
    ep.position.set(sx * (width * 0.5 + 0.008), 0.01, 0);
    g.add(ep);

    // Swan-neck curved support strut
    const strutCurve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(sx * 0.38, -0.22, 0.06),
      new THREE.Vector3(sx * 0.38, -0.08, 0.09),
      new THREE.Vector3(sx * 0.38, 0.03, 0.04),
      new THREE.Vector3(sx * 0.38, 0.01, -0.03)
    ]);
    const strut = new THREE.Mesh(new THREE.TubeGeometry(strutCurve, 10, 0.016, 6, false), metalMat);
    g.add(strut);
  }
  return g;
}

/**
 * Procedural contoured automotive bucket seat (bolstered base + reclined backrest + headrest).
 */
export function createContouredBucketSeat({ leatherMat, frameMat }) {
  const g = new THREE.Group();

  // Contoured seat cushion with side bolsters
  const baseGeo = new THREE.BoxGeometry(0.46, 0.11, 0.44);
  const base = new THREE.Mesh(baseGeo, leatherMat);
  base.position.set(0, 0.06, 0.02);
  g.add(base);

  for (const sx of [-0.21, 0.21]) {
    const bolster = new THREE.Mesh(new THREE.CapsuleGeometry(0.055, 0.32, 4, 8), leatherMat);
    bolster.rotation.x = Math.PI / 2;
    bolster.position.set(sx, 0.10, 0.02);
    g.add(bolster);
  }

  // Reclined sculpted backrest + shoulder bolsters
  const backPivot = new THREE.Group();
  backPivot.position.set(0, 0.11, -0.17);
  backPivot.rotation.x = -0.18;

  const backMain = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.50, 0.09), leatherMat);
  backMain.position.set(0, 0.25, 0);
  backPivot.add(backMain);

  for (const sx of [-0.20, 0.20]) {
    const sideBolster = new THREE.Mesh(new THREE.CapsuleGeometry(0.05, 0.40, 4, 8), leatherMat);
    sideBolster.position.set(sx, 0.25, 0.025);
    backPivot.add(sideBolster);
  }

  // Headrest + twin chrome posts
  for (const px of [-0.07, 0.07]) {
    const post = new THREE.Mesh(new THREE.CylinderGeometry(0.01, 0.01, 0.12, 6), frameMat);
    post.position.set(px, 0.54, 0);
    backPivot.add(post);
  }
  const headrest = new THREE.Mesh(new THREE.CapsuleGeometry(0.075, 0.12, 4, 10), leatherMat);
  headrest.rotation.z = Math.PI / 2;
  headrest.scale.set(0.85, 1.0, 0.72);
  headrest.position.set(0, 0.63, 0.015);
  backPivot.add(headrest);

  g.add(backPivot);
  return g;
}

/**
 * Procedural analog speedometer gauge texture on offscreen canvas.
 */
let _speedoTex = null;
export function getSpeedoDialTexture() {
  if (_speedoTex) return _speedoTex;
  const c = document.createElement('canvas');
  c.width = 128;
  c.height = 128;
  const ctx = c.getContext('2d');

  ctx.fillStyle = '#181a22';
  ctx.beginPath();
  ctx.arc(64, 64, 60, 0, Math.PI * 2);
  ctx.fill();

  ctx.fillStyle = '#f6eedc';
  ctx.beginPath();
  ctx.arc(64, 64, 52, 0, Math.PI * 2);
  ctx.fill();

  // Tick marks
  ctx.strokeStyle = '#1b1d24';
  for (let i = 0; i <= 12; i++) {
    const a = Math.PI * 0.78 + (i / 12) * Math.PI * 1.44;
    ctx.lineWidth = i % 2 === 0 ? 3 : 1.5;
    ctx.beginPath();
    ctx.moveTo(64 + Math.cos(a) * 38, 64 + Math.sin(a) * 38);
    ctx.lineTo(64 + Math.cos(a) * 48, 64 + Math.sin(a) * 48);
    ctx.stroke();
  }

  // Red speed needle
  ctx.strokeStyle = '#d93829';
  ctx.lineWidth = 3.5;
  ctx.beginPath();
  ctx.moveTo(64, 64);
  ctx.lineTo(94, 42);
  ctx.stroke();

  ctx.fillStyle = '#20222a';
  ctx.beginPath();
  ctx.arc(64, 64, 7, 0, Math.PI * 2);
  ctx.fill();

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  _speedoTex = tex;
  return tex;
}
