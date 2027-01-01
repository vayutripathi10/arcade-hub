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

/**
 * Procedural dark hexagonal honeycomb grille texture for deep automotive air intakes.
 */
let _honeycombTex = null;
export function getHoneycombGrilleTexture() {
  if (_honeycombTex) return _honeycombTex;
  const c = document.createElement('canvas');
  c.width = 256;
  c.height = 128;
  const ctx = c.getContext('2d');
  ctx.fillStyle = '#07080b';
  ctx.fillRect(0, 0, 256, 128);

  ctx.strokeStyle = '#242934';
  ctx.lineWidth = 2.2;
  const r = 9;
  const dx = r * 1.5;
  const dy = r * Math.sqrt(3);
  for (let row = -1; row < 12; row++) {
    for (let col = -1; col < 22; col++) {
      const cx = col * dx;
      const cy = row * dy + (col % 2 ? dy * 0.5 : 0);
      ctx.beginPath();
      for (let i = 0; i < 6; i++) {
        const a = (i / 6) * Math.PI * 2;
        const px = cx + Math.cos(a) * (r - 1.1);
        const py = cy + Math.sin(a) * (r - 1.1);
        if (i === 0) ctx.moveTo(px, py);
        else ctx.lineTo(px, py);
      }
      ctx.closePath();
      ctx.stroke();
    }
  }
  const tex = new THREE.CanvasTexture(c);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(3, 1.5);
  tex.colorSpace = THREE.SRGBColorSpace;
  _honeycombTex = tex;
  return tex;
}

/**
 * Builds a smooth, closed 3D lofted BufferGeometry from longitudinal cross-section rings.
 * Each ring is an array of [x, y, z] points ordered counter-clockwise when viewed from +Z
 * (i.e. bottom-center -> +X right side -> top-center -> -X left side -> back to bottom-center),
 * with rings ordered from front (+Z) to rear (-Z).
 */
export function createLoftedShellGeometry(rings) {
  const ringCount = rings.length;
  const ptsPerRing = rings[0].length;
  const positions = [];
  const uvs = [];
  const indices = [];

  for (let r = 0; r < ringCount; r++) {
    const v = r / Math.max(1, ringCount - 1);
    for (let p = 0; p < ptsPerRing; p++) {
      const [x, y, z] = rings[r][p];
      positions.push(x, y, z);
      uvs.push(p / ptsPerRing, v);
    }
  }

  for (let r = 0; r < ringCount - 1; r++) {
    const rowA = r * ptsPerRing;
    const rowB = (r + 1) * ptsPerRing;
    for (let p = 0; p < ptsPerRing; p++) {
      const pNext = (p + 1) % ptsPerRing;
      const a = rowA + p;
      const b = rowA + pNext;
      const c = rowB + pNext;
      const d = rowB + p;
      // Winding ensures outward normals for rings ordered CCW from +Z going +Z -> -Z
      indices.push(a, d, b);
      indices.push(b, d, c);
    }
  }

  // Smooth front cap (+Z)
  const frontCenterIdx = positions.length / 3;
  let fx = 0, fy = 0, fz = 0;
  for (let p = 0; p < ptsPerRing; p++) {
    fx += rings[0][p][0];
    fy += rings[0][p][1];
    fz += rings[0][p][2];
  }
  positions.push(fx / ptsPerRing, fy / ptsPerRing, fz / ptsPerRing + 0.03);
  uvs.push(0.5, 0);
  for (let p = 0; p < ptsPerRing; p++) {
    const pNext = (p + 1) % ptsPerRing;
    indices.push(frontCenterIdx, p, pNext);
  }

  // Smooth rear cap (-Z)
  const rearCenterIdx = positions.length / 3;
  const lastRow = (ringCount - 1) * ptsPerRing;
  let rx = 0, ry = 0, rz = 0;
  for (let p = 0; p < ptsPerRing; p++) {
    rx += rings[ringCount - 1][p][0];
    ry += rings[ringCount - 1][p][1];
    rz += rings[ringCount - 1][p][2];
  }
  positions.push(rx / ptsPerRing, ry / ptsPerRing, rz / ptsPerRing - 0.03);
  uvs.push(0.5, 1);
  for (let p = 0; p < ptsPerRing; p++) {
    const pNext = (p + 1) % ptsPerRing;
    indices.push(rearCenterIdx, lastRow + pNext, lastRow + p);
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  geo.setIndex(indices);
  geo.computeVertexNormals();
  return geo;
}

/**
 * Generates a curved quad strip BufferGeometry (ideal for curved windshields, rear glass & side glass).
 */
export function createCurvedPanelGeometry(rows) {
  const rCount = rows.length;
  const cCount = rows[0].length;
  const pos = [];
  const uvs = [];
  const idx = [];

  for (let r = 0; r < rCount; r++) {
    for (let c = 0; c < cCount; c++) {
      const [x, y, z] = rows[r][c];
      pos.push(x, y, z);
      uvs.push(c / Math.max(1, cCount - 1), r / Math.max(1, rCount - 1));
    }
  }
  for (let r = 0; r < rCount - 1; r++) {
    for (let c = 0; c < cCount - 1; c++) {
      const a = r * cCount + c;
      const b = a + 1;
      const d = (r + 1) * cCount + c;
      const e = d + 1;
      idx.push(a, d, b);
      idx.push(b, d, e);
    }
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  geo.setIndex(idx);
  geo.computeVertexNormals();
  return geo;
}

/**
 * High-Detail Forged 10-Spoke Split Y-Spoke Porsche GT Wheel with wide treaded tire,
 * deep-dish barrel, center-lock hub, cross-drilled metallic rotor & static bright yellow caliper!
 * Returns { carrier, spinGroup } so spinGroup rotates while the yellow caliper stays fixed!
 */
export function createPorscheGTWheel({
  radius = 0.39,
  width = 0.30,
  tireMat,
  alloyMat,
  lipMat,
  rotorMat,
  caliperMat,
  side = 1
}) {
  const carrier = new THREE.Group();
  const spinGroup = new THREE.Group();
  carrier.add(spinGroup);

  const halfW = width * 0.5;
  const rimR = radius * 0.72;

  // 1. Wide low-profile rounded tire (LatheGeometry)
  const tirePts = [
    new THREE.Vector2(rimR * 0.96, -halfW * 0.88),
    new THREE.Vector2(radius * 0.86, -halfW),
    new THREE.Vector2(radius * 0.97, -halfW * 0.84),
    new THREE.Vector2(radius, -halfW * 0.45),
    new THREE.Vector2(radius, halfW * 0.45),
    new THREE.Vector2(radius * 0.97, halfW * 0.84),
    new THREE.Vector2(radius * 0.86, halfW),
    new THREE.Vector2(rimR * 0.96, halfW * 0.88)
  ];
  const tireGeo = new THREE.LatheGeometry(tirePts, 28);
  tireGeo.rotateZ(Math.PI / 2);
  const tire = new THREE.Mesh(tireGeo, tireMat);
  tire.castShadow = true;
  spinGroup.add(tire);

  // 2. Deep-dish hollow alloy barrel + outer machined silver lip ring
  const barrel = new THREE.Mesh(
    new THREE.CylinderGeometry(rimR, rimR, width * 0.86, 24, 1, true),
    alloyMat
  );
  barrel.rotation.z = Math.PI / 2;
  spinGroup.add(barrel);

  const outerFaceX = side * (halfW * 0.82);
  const lipRing = new THREE.Mesh(new THREE.TorusGeometry(rimR * 0.985, 0.012, 8, 28), lipMat);
  lipRing.rotation.y = Math.PI / 2;
  lipRing.position.x = outerFaceX;
  spinGroup.add(lipRing);

  // 3. Forged 5x2 Split Y-Spokes (10 crisp spokes tapering from center hub to outer barrel!)
  const hubR = radius * 0.21;
  const hubBarrel = new THREE.Mesh(
    new THREE.CylinderGeometry(hubR, hubR * 1.12, width * 0.36, 16),
    alloyMat
  );
  hubBarrel.rotation.z = Math.PI / 2;
  hubBarrel.position.x = outerFaceX - side * 0.03;
  spinGroup.add(hubBarrel);

  // Center-lock anodized nut + crest cap
  const lockNut = new THREE.Mesh(
    new THREE.CylinderGeometry(hubR * 0.52, hubR * 0.62, 0.035, 6),
    lipMat
  );
  lockNut.rotation.z = Math.PI / 2;
  lockNut.position.x = outerFaceX + side * 0.012;
  spinGroup.add(lockNut);

  const spokeLen = rimR * 0.92 - hubR * 0.65;
  const spokeGeo = new THREE.BoxGeometry(0.022, spokeLen, 0.022);
  for (let i = 0; i < 5; i++) {
    const baseAng = (i / 5) * Math.PI * 2;
    for (const spread of [-0.17, 0.17]) {
      const sp = new THREE.Group();
      sp.rotation.x = baseAng + spread;
      const bar = new THREE.Mesh(spokeGeo, alloyMat);
      bar.position.set(outerFaceX - side * 0.014, hubR * 0.65 + spokeLen * 0.5, 0);
      // Slight inward dish taper toward hub
      bar.rotation.z = side * -0.09;
      sp.add(bar);
      spinGroup.add(sp);
    }
  }

  // 4. Cross-drilled metallic brake rotor (spins with wheel!)
  const rotorOuter = rimR * 0.80;
  const rotorInner = hubR * 1.05;
  const rShape = new THREE.Shape();
  rShape.absarc(0, 0, rotorOuter, 0, Math.PI * 2, false);
  const rHole = new THREE.Path();
  rHole.absarc(0, 0, rotorInner, 0, Math.PI * 2, true);
  rShape.holes.push(rHole);
  const rotorGeo = new THREE.ExtrudeGeometry(rShape, { depth: 0.018, bevelEnabled: false, curveSegments: 22 });
  rotorGeo.translate(0, 0, -0.009);
  rotorGeo.rotateY(Math.PI / 2);
  const rotor = new THREE.Mesh(rotorGeo, rotorMat);
  rotor.position.x = outerFaceX - side * 0.065;
  spinGroup.add(rotor);

  // 5. Large Static Porsche PCCB Yellow 6-Piston Brake Caliper (mounted to carrier — does NOT spin!)
  const calShape = new THREE.Shape();
  calShape.absarc(0, 0, rotorOuter * 1.08, -0.52, 0.52, false);
  calShape.absarc(0, 0, rotorOuter * 0.66, 0.52, -0.52, true);
  calShape.closePath();
  const calGeo = new THREE.ExtrudeGeometry(calShape, {
    depth: 0.056,
    bevelEnabled: true,
    bevelThickness: 0.008,
    bevelSize: 0.006,
    bevelSegments: 2,
    curveSegments: 12
  });
  calGeo.translate(0, 0, -0.028);
  calGeo.rotateY(Math.PI / 2);
  const caliper = new THREE.Mesh(calGeo, caliperMat);
  caliper.position.x = outerFaceX - side * 0.065;
  // Mount caliper visibly toward the upper-rear/front inner quadrant
  caliper.rotation.x = side > 0 ? 0.35 : -0.35;
  carrier.add(caliper);

  return { carrier, spinGroup };
}

/**
 * Detailed Modern Sedan 5-Split-Spoke Alloy Wheel with treaded rubber tire, machined lip,
 * 5 lug nuts, cross-drilled brake rotor & static caliper (spins cleanly on X axle!).
 */
export function createModernSedanWheel({
  radius = 0.34,
  width = 0.22,
  tireMat,
  alloyMat,
  darkAlloyMat,
  rotorMat,
  caliperMat,
  side = 1
}) {
  const carrier = new THREE.Group();
  const spinGroup = new THREE.Group();
  carrier.add(spinGroup);

  const halfW = width * 0.5;
  const rimR = radius * 0.66;

  // Rounded treaded tire profile (LatheGeometry)
  const tirePts = [
    new THREE.Vector2(rimR * 0.96, -halfW * 0.86),
    new THREE.Vector2(radius * 0.85, -halfW),
    new THREE.Vector2(radius * 0.97, -halfW * 0.80),
    new THREE.Vector2(radius, -halfW * 0.44),
    new THREE.Vector2(radius, halfW * 0.44),
    new THREE.Vector2(radius * 0.97, halfW * 0.80),
    new THREE.Vector2(radius * 0.85, halfW),
    new THREE.Vector2(rimR * 0.96, halfW * 0.86)
  ];
  const tireGeo = new THREE.LatheGeometry(tirePts, 24);
  tireGeo.rotateZ(Math.PI / 2);
  const tire = new THREE.Mesh(tireGeo, tireMat);
  tire.castShadow = true;
  spinGroup.add(tire);

  // Hollow alloy rim barrel + machined outer bead lip
  const barrel = new THREE.Mesh(
    new THREE.CylinderGeometry(rimR, rimR, width * 0.84, 22, 1, true),
    darkAlloyMat || alloyMat
  );
  barrel.rotation.z = Math.PI / 2;
  spinGroup.add(barrel);

  const outerX = side * (halfW * 0.80);
  const lip = new THREE.Mesh(new THREE.TorusGeometry(rimR * 0.985, 0.011, 8, 24), alloyMat);
  lip.rotation.y = Math.PI / 2;
  lip.position.x = outerX;
  spinGroup.add(lip);

  // Center hub + 5 lug bolts
  const hubR = radius * 0.21;
  const hub = new THREE.Mesh(
    new THREE.CylinderGeometry(hubR, hubR * 1.14, width * 0.34, 16),
    alloyMat
  );
  hub.rotation.z = Math.PI / 2;
  hub.position.x = outerX - side * 0.024;
  spinGroup.add(hub);

  const lugGeo = new THREE.CylinderGeometry(0.0085, 0.0085, 0.02, 6);
  lugGeo.rotateZ(Math.PI / 2);
  for (let i = 0; i < 5; i++) {
    const a = (i / 5) * Math.PI * 2;
    const lug = new THREE.Mesh(lugGeo, darkAlloyMat || alloyMat);
    lug.position.set(outerX + side * 0.004, Math.cos(a) * hubR * 0.62, Math.sin(a) * hubR * 0.62);
    spinGroup.add(lug);
  }

  // 5 Sculpted Twin-Blade Alloy Spokes
  const spokeLen = rimR * 0.92 - hubR * 0.65;
  const spokeGeo = new THREE.BoxGeometry(0.018, spokeLen, 0.022);
  for (let i = 0; i < 5; i++) {
    const baseA = (i / 5) * Math.PI * 2;
    for (const spread of [-0.15, 0.15]) {
      const sp = new THREE.Group();
      sp.rotation.x = baseA + spread;
      const bar = new THREE.Mesh(spokeGeo, alloyMat);
      bar.position.set(outerX - side * 0.012, hubR * 0.65 + spokeLen * 0.5, 0);
      bar.rotation.z = side * -0.07;
      sp.add(bar);
      spinGroup.add(sp);
    }
  }

  // Cross-drilled brake rotor (rotates with wheel)
  const rotorOuter = rimR * 0.78;
  const rotorInner = hubR * 1.05;
  const rShape = new THREE.Shape();
  rShape.absarc(0, 0, rotorOuter, 0, Math.PI * 2, false);
  const rHole = new THREE.Path();
  rHole.absarc(0, 0, rotorInner, 0, Math.PI * 2, true);
  rShape.holes.push(rHole);
  const rotorGeo = new THREE.ExtrudeGeometry(rShape, { depth: 0.015, bevelEnabled: false, curveSegments: 18 });
  rotorGeo.translate(0, 0, -0.0075);
  rotorGeo.rotateY(Math.PI / 2);
  const rotor = new THREE.Mesh(rotorGeo, rotorMat);
  rotor.position.x = outerX - side * 0.055;
  spinGroup.add(rotor);

  // Static brake caliper (attached to carrier, stays upright!)
  const calShape = new THREE.Shape();
  calShape.absarc(0, 0, rotorOuter * 1.08, -0.45, 0.45, false);
  calShape.absarc(0, 0, rotorOuter * 0.66, 0.45, -0.45, true);
  calShape.closePath();
  const calGeo = new THREE.ExtrudeGeometry(calShape, {
    depth: 0.044,
    bevelEnabled: true,
    bevelThickness: 0.005,
    bevelSize: 0.005,
    bevelSegments: 2,
    curveSegments: 10
  });
  calGeo.translate(0, 0, -0.022);
  calGeo.rotateY(Math.PI / 2);
  const caliper = new THREE.Mesh(calGeo, caliperMat);
  caliper.position.x = outerX - side * 0.055;
  caliper.rotation.x = side > 0 ? 0.35 : -0.35;
  carrier.add(caliper);

  return { carrier, spinGroup };
}

/**
 * Heavy-Duty Commercial Bus Wheel Assembly (single steer front OR dual-tire rear drive)
 * with deep-profile commercial rubber treads, ventilated 10-lug steel/alloy rim dish,
 * and protruding heavy-duty axle hub drum.
 */
export function createCommercialBusWheel({
  radius = 0.48,
  width = 0.29,
  dual = false,
  tireMat,
  rimMat,
  hubMat,
  lugMat,
  side = 1
}) {
  const carrier = new THREE.Group();
  const spinGroup = new THREE.Group();
  carrier.add(spinGroup);

  const halfW = width * 0.5;
  const rimR = radius * 0.58;

  const tirePts = [
    new THREE.Vector2(rimR * 0.96, -halfW * 0.88),
    new THREE.Vector2(radius * 0.84, -halfW),
    new THREE.Vector2(radius * 0.97, -halfW * 0.82),
    new THREE.Vector2(radius, -halfW * 0.46),
    new THREE.Vector2(radius, halfW * 0.46),
    new THREE.Vector2(radius * 0.97, halfW * 0.82),
    new THREE.Vector2(radius * 0.84, halfW),
    new THREE.Vector2(rimR * 0.96, halfW * 0.88)
  ];
  const tireGeo = new THREE.LatheGeometry(tirePts, 24);
  tireGeo.rotateZ(Math.PI / 2);

  const addTireAndRim = (xOff, isOuter) => {
    const tire = new THREE.Mesh(tireGeo, tireMat);
    tire.position.x = xOff;
    tire.castShadow = true;
    spinGroup.add(tire);

    const barrel = new THREE.Mesh(
      new THREE.CylinderGeometry(rimR, rimR, width * 0.86, 22, 1, true),
      rimMat
    );
    barrel.rotation.z = Math.PI / 2;
    barrel.position.x = xOff;
    spinGroup.add(barrel);

    if (isOuter) {
      const faceX = xOff + side * (halfW * 0.78);
      // Outer rim bead ring
      const lip = new THREE.Mesh(new THREE.TorusGeometry(rimR * 0.98, 0.015, 8, 24), rimMat);
      lip.rotation.y = Math.PI / 2;
      lip.position.x = faceX;
      spinGroup.add(lip);

      // Deep-dished commercial steel wheel disc (front bulges outward, dual rear dishes inward!)
      const dishDepth = dual ? -side * 0.10 : side * 0.03;
      const dish = new THREE.Mesh(
        new THREE.CylinderGeometry(rimR * 0.94, rimR * 0.94, 0.025, 22),
        rimMat
      );
      dish.rotation.z = Math.PI / 2;
      dish.position.x = faceX - side * 0.04 + dishDepth * 0.5;
      spinGroup.add(dish);

      // 8 Dark cooling ventilation hand-holes around commercial rim dish
      const holeGeo = new THREE.CylinderGeometry(0.032, 0.032, 0.032, 10);
      holeGeo.rotateZ(Math.PI / 2);
      for (let h = 0; h < 8; h++) {
        const ang = (h / 8) * Math.PI * 2;
        const hole = new THREE.Mesh(holeGeo, lugMat);
        hole.position.set(
          faceX - side * 0.036 + dishDepth * 0.5,
          Math.cos(ang) * rimR * 0.68,
          Math.sin(ang) * rimR * 0.68
        );
        spinGroup.add(hole);
      }

      // Heavy-duty protruding commercial axle hub drum + 10 lug nuts
      const hubDrum = new THREE.Mesh(
        new THREE.CylinderGeometry(rimR * 0.34, rimR * 0.39, 0.11, 16),
        hubMat
      );
      hubDrum.rotation.z = Math.PI / 2;
      hubDrum.position.x = faceX - side * 0.01 + dishDepth * 0.45;
      spinGroup.add(hubDrum);

      const lugGeo = new THREE.CylinderGeometry(0.012, 0.012, 0.026, 6);
      lugGeo.rotateZ(Math.PI / 2);
      for (let l = 0; l < 10; l++) {
        const ang = (l / 10) * Math.PI * 2;
        const lug = new THREE.Mesh(lugGeo, lugMat);
        lug.position.set(
          faceX - side * 0.012 + dishDepth * 0.5,
          Math.cos(ang) * rimR * 0.44,
          Math.sin(ang) * rimR * 0.44
        );
        spinGroup.add(lug);
      }
    }
  };

  if (dual) {
    // Inner tire shifted inward, outer tire flush to fender
    addTireAndRim(-side * (width * 0.54), false);
    addTireAndRim(side * (width * 0.54), true);
  } else {
    addTireAndRim(0, true);
  }

  return { carrier, spinGroup };
}

/**
 * Crisp CanvasTexture for commercial Indian license plates, TAXI roof beacons,
 * LED bus destination boards, and modern Goa Coastal Transit bus livery.
 */
const _decalCache = new Map();

export function getCommercialPlateTexture(text = 'GA 07 T 4829', bg = '#f6c21c', fg = '#111318') {
  const key = `plate_${text}_${bg}`;
  if (_decalCache.has(key)) return _decalCache.get(key);
  const c = document.createElement('canvas');
  c.width = 256;
  c.height = 64;
  const ctx = c.getContext('2d');
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, 256, 64);
  ctx.strokeStyle = '#1b1d24';
  ctx.lineWidth = 4;
  ctx.strokeRect(3, 3, 250, 58);
  // Blue IND strip on left
  ctx.fillStyle = '#1854b4';
  ctx.fillRect(6, 6, 26, 52);
  ctx.fillStyle = '#ffffff';
  ctx.font = 'bold 10px system-ui, sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText('IND', 19, 44);
  // Registration text
  ctx.fillStyle = fg;
  ctx.font = '900 28px "Segoe UI", Arial, sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(text, 142, 34);
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  _decalCache.set(key, tex);
  return tex;
}

export function getTaxiBeaconTexture() {
  if (_decalCache.has('taxi_beacon')) return _decalCache.get('taxi_beacon');
  const c = document.createElement('canvas');
  c.width = 256;
  c.height = 96;
  const ctx = c.getContext('2d');
  const grad = ctx.createLinearGradient(0, 0, 0, 96);
  grad.addColorStop(0, '#ffe359');
  grad.addColorStop(1, '#f4b614');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, 256, 96);
  // Checker border strip along bottom
  for (let x = 0; x < 256; x += 16) {
    ctx.fillStyle = ((x / 16) % 2 === 0) ? '#14161c' : '#ffe359';
    ctx.fillRect(x, 80, 16, 16);
  }
  ctx.fillStyle = '#111318';
  ctx.font = '900 54px "Segoe UI", Arial, sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText('TAXI', 128, 44);
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  _decalCache.set('taxi_beacon', tex);
  return tex;
}

export function getTaxiCheckerStripeTexture() {
  if (_decalCache.has('taxi_checker')) return _decalCache.get('taxi_checker');
  const c = document.createElement('canvas');
  c.width = 512;
  c.height = 32;
  const ctx = c.getContext('2d');
  ctx.fillStyle = '#ffc824';
  ctx.fillRect(0, 0, 512, 32);
  ctx.fillStyle = '#12141a';
  const sq = 16;
  for (let x = 0; x < 512; x += sq) {
    const row = ((x / sq) % 2);
    ctx.fillRect(x, row * sq, sq, sq);
  }
  const tex = new THREE.CanvasTexture(c);
  tex.wrapS = THREE.RepeatWrapping;
  tex.colorSpace = THREE.SRGBColorSpace;
  _decalCache.set('taxi_checker', tex);
  return tex;
}

export function getBusDestinationBoardTexture(route = '105', dest = 'PANAJI  ▸  BAGA BEACH') {
  const key = `bus_dest_${route}_${dest}`;
  if (_decalCache.has(key)) return _decalCache.get(key);
  const c = document.createElement('canvas');
  c.width = 512;
  c.height = 96;
  const ctx = c.getContext('2d');
  ctx.fillStyle = '#090b0f';
  ctx.fillRect(0, 0, 512, 96);
  // Subtle LED matrix grid
  ctx.fillStyle = '#14171f';
  for (let y = 4; y < 96; y += 6) {
    for (let x = 4; x < 512; x += 6) {
      ctx.fillRect(x, y, 3, 3);
    }
  }
  // Route badge
  ctx.fillStyle = '#ff9f1c';
  ctx.fillRect(14, 14, 92, 68);
  ctx.fillStyle = '#0a0b0e';
  ctx.font = '900 42px "Consolas", monospace';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(route, 60, 50);
  // Glowing amber LED destination text
  ctx.fillStyle = '#ffb732';
  ctx.shadowColor = '#ff8c00';
  ctx.shadowBlur = 10;
  ctx.font = '800 30px "Segoe UI", Arial, sans-serif';
  ctx.textAlign = 'left';
  ctx.fillText(dest, 124, 51);
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  _decalCache.set(key, tex);
  return tex;
}

export function getModernIndianBusLiveryTexture() {
  if (_decalCache.has('indian_city_bus_livery')) return _decalCache.get('indian_city_bus_livery');
  const c = document.createElement('canvas');
  c.width = 1024;
  c.height = 256;
  const ctx = c.getContext('2d');

  // Crisp pearl-white commercial coach base
  ctx.fillStyle = '#f3f6fa';
  ctx.fillRect(0, 0, 1024, 256);

  // Deep coastal teal-blue lower wave band (modern Indian Goa Kadamba / AC City Bus aesthetic)
  const tealGrad = ctx.createLinearGradient(0, 80, 0, 256);
  tealGrad.addColorStop(0, '#0c7c96');
  tealGrad.addColorStop(1, '#084c66');
  ctx.fillStyle = tealGrad;
  ctx.beginPath();
  ctx.moveTo(0, 256);
  ctx.lineTo(0, 136);
  ctx.bezierCurveTo(240, 86, 560, 198, 1024, 92);
  ctx.lineTo(1024, 256);
  ctx.closePath();
  ctx.fill();

  // Bright aqua mid-wave highlight
  ctx.fillStyle = '#25b5c9';
  ctx.beginPath();
  ctx.moveTo(0, 148);
  ctx.bezierCurveTo(240, 96, 560, 208, 1024, 104);
  ctx.lineTo(1024, 126);
  ctx.bezierCurveTo(560, 224, 240, 118, 0, 168);
  ctx.closePath();
  ctx.fill();

  // Vibrant Indian saffron-orange speed ribbon
  ctx.strokeStyle = '#f5841f';
  ctx.lineWidth = 14;
  ctx.beginPath();
  ctx.moveTo(0, 122);
  ctx.bezierCurveTo(260, 68, 560, 178, 1024, 72);
  ctx.stroke();

  // Crisp fleet typography centered cleanly between front & rear wheel arches with generous margins!
  ctx.textAlign = 'center';
  ctx.fillStyle = '#09435b';
  ctx.font = '900 26px "Segoe UI", Arial, sans-serif';
  ctx.fillText('GOA COASTAL TRANSIT', 492, 62);
  ctx.fillStyle = '#e06c14';
  ctx.font = '700 14px "Segoe UI", Arial, sans-serif';
  ctx.fillText('AC LOW-FLOOR CITY EXPRESS  •  ROUTE 105', 492, 88);
  ctx.textAlign = 'left';

  // Subtle metallic panel seam lines & maintenance latches
  ctx.strokeStyle = 'rgba(10, 20, 32, 0.24)';
  ctx.lineWidth = 2;
  for (const sx of [170, 360, 550, 740, 890]) {
    ctx.beginPath();
    ctx.moveTo(sx, 140);
    ctx.lineTo(sx, 250);
    ctx.stroke();
    // Recessed luggage latch handle
    ctx.fillStyle = '#1b222c';
    ctx.fillRect(sx - 44, 212, 22, 8);
  }

  // Reflective amber side safety strip along skirt
  ctx.fillStyle = '#ffb824';
  for (let x = 24; x < 1000; x += 96) {
    ctx.fillRect(x, 234, 48, 8);
  }

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 4;
  _decalCache.set('indian_city_bus_livery', tex);
  return tex;
}

/**
 * Heavy-Duty Chunky Off-Road Beach Jeep Wheel:
 * - Deep-profile mud-terrain rubber tire with 20 real 3D shoulder tread lug blocks
 * - 5-Split-Spoke gunmetal off-road alloy rim + bolted beadlock ring + central hub
 * - Optional cross-drilled brake rotor & static caliper (disabled for tailgate spare!)
 * Returns { carrier, spinGroup } so spinGroup rotates cleanly on its X axle!
 */
export function createOffRoadJeepWheel({
  radius = 0.44,
  width = 0.34,
  tireMat,
  alloyMat,
  hubMat,
  rotorMat,
  caliperMat,
  side = 1,
  includeBrake = true
}) {
  const carrier = new THREE.Group();
  const spinGroup = new THREE.Group();
  carrier.add(spinGroup);

  const halfW = width * 0.5;
  const rimR = radius * 0.56;

  // 1. Chunky rounded off-road sidewall & crown tire (LatheGeometry)
  const tirePts = [
    new THREE.Vector2(rimR * 0.96, -halfW * 0.86),
    new THREE.Vector2(radius * 0.78, -halfW * 1.02),
    new THREE.Vector2(radius * 0.94, -halfW * 0.88),
    new THREE.Vector2(radius * 0.98, -halfW * 0.46),
    new THREE.Vector2(radius * 0.98, halfW * 0.46),
    new THREE.Vector2(radius * 0.94, halfW * 0.88),
    new THREE.Vector2(radius * 0.78, halfW * 1.02),
    new THREE.Vector2(rimR * 0.96, halfW * 0.86)
  ];
  const tireGeo = new THREE.LatheGeometry(tirePts, 24);
  tireGeo.rotateZ(Math.PI / 2);
  const tire = new THREE.Mesh(tireGeo, tireMat);
  tire.castShadow = true;
  spinGroup.add(tire);

  // 2. 20 Real 3D Mud-Terrain Tread Shoulder Lug Blocks around tire circumference!
  const lugGeo = new THREE.BoxGeometry(width * 0.86, 0.022, 0.062);
  const sideLugGeo = new THREE.BoxGeometry(0.018, 0.028, 0.048);
  for (let i = 0; i < 20; i++) {
    const a = (i / 20) * Math.PI * 2;
    const ca = Math.cos(a);
    const sa = Math.sin(a);
    const lug = new THREE.Mesh(lugGeo, tireMat);
    lug.position.set((i % 2 === 0 ? 0.01 : -0.01), ca * (radius - 0.016), sa * (radius - 0.016));
    lug.rotation.x = -a;
    spinGroup.add(lug);

    // Sidewall aggressive shoulder bite blocks on outer face
    const sLug = new THREE.Mesh(sideLugGeo, tireMat);
    sLug.position.set(side * (halfW * 0.92), ca * (radius * 0.88), sa * (radius * 0.88));
    sLug.rotation.x = -a;
    spinGroup.add(sLug);
  }

  // 3. Deep-Dish Gunmetal Alloy Barrel + Beadlock Ring with 10 Silver Bolts
  const barrel = new THREE.Mesh(
    new THREE.CylinderGeometry(rimR, rimR, width * 0.84, 22, 1, true),
    alloyMat
  );
  barrel.rotation.z = Math.PI / 2;
  spinGroup.add(barrel);

  const outerX = side * (halfW * 0.72);
  const beadRing = new THREE.Mesh(new THREE.TorusGeometry(rimR * 0.98, 0.016, 8, 24), alloyMat);
  beadRing.rotation.y = Math.PI / 2;
  beadRing.position.x = outerX;
  spinGroup.add(beadRing);

  const boltGeo = new THREE.CylinderGeometry(0.007, 0.007, 0.018, 6);
  boltGeo.rotateZ(Math.PI / 2);
  for (let b = 0; b < 10; b++) {
    const a = (b / 10) * Math.PI * 2;
    const bolt = new THREE.Mesh(boltGeo, rotorMat || alloyMat);
    bolt.position.set(outerX + side * 0.012, Math.cos(a) * rimR * 0.96, Math.sin(a) * rimR * 0.96);
    spinGroup.add(bolt);
  }

  // 4. Protruding Central Off-Road Locking Hub + 5 Lug Nuts
  const hubR = radius * 0.19;
  const hub = new THREE.Mesh(
    new THREE.CylinderGeometry(hubR * 0.86, hubR * 1.12, 0.095, 16),
    hubMat || alloyMat
  );
  hub.rotation.z = Math.PI / 2;
  hub.position.x = outerX - side * 0.01;
  spinGroup.add(hub);

  const cap = new THREE.Mesh(
    new THREE.CylinderGeometry(hubR * 0.52, hubR * 0.58, 0.04, 12),
    alloyMat
  );
  cap.rotation.z = Math.PI / 2;
  cap.position.x = outerX + side * 0.032;
  spinGroup.add(cap);

  // 5. 5x2 Split Gunmetal Off-Road Alloy Spokes
  const spokeLen = rimR * 0.92 - hubR * 0.65;
  const spokeGeo = new THREE.BoxGeometry(0.024, spokeLen, 0.028);
  for (let i = 0; i < 5; i++) {
    const baseA = (i / 5) * Math.PI * 2;
    for (const spread of [-0.19, 0.19]) {
      const sp = new THREE.Group();
      sp.rotation.x = baseA + spread;
      const bar = new THREE.Mesh(spokeGeo, alloyMat);
      bar.position.set(outerX - side * 0.026, hubR * 0.65 + spokeLen * 0.5, 0);
      bar.rotation.z = side * -0.10;
      sp.add(bar);
      spinGroup.add(sp);
    }
  }

  // 6. Optional Cross-Drilled Brake Rotor + Static Caliper
  if (includeBrake && rotorMat && caliperMat) {
    const rotorOuter = rimR * 0.78;
    const rotorInner = hubR * 1.04;
    const rShape = new THREE.Shape();
    rShape.absarc(0, 0, rotorOuter, 0, Math.PI * 2, false);
    const rHole = new THREE.Path();
    rHole.absarc(0, 0, rotorInner, 0, Math.PI * 2, true);
    rShape.holes.push(rHole);
    const rotorGeo = new THREE.ExtrudeGeometry(rShape, { depth: 0.016, bevelEnabled: false, curveSegments: 18 });
    rotorGeo.translate(0, 0, -0.008);
    rotorGeo.rotateY(Math.PI / 2);
    const rotor = new THREE.Mesh(rotorGeo, rotorMat);
    rotor.position.x = outerX - side * 0.085;
    spinGroup.add(rotor);

    const calShape = new THREE.Shape();
    calShape.absarc(0, 0, rotorOuter * 1.08, -0.45, 0.45, false);
    calShape.absarc(0, 0, rotorOuter * 0.66, 0.45, -0.45, true);
    calShape.closePath();
    const calGeo = new THREE.ExtrudeGeometry(calShape, {
      depth: 0.048,
      bevelEnabled: true,
      bevelThickness: 0.006,
      bevelSize: 0.005,
      bevelSegments: 2,
      curveSegments: 10
    });
    calGeo.translate(0, 0, -0.024);
    calGeo.rotateY(Math.PI / 2);
    const caliper = new THREE.Mesh(calGeo, caliperMat);
    caliper.position.x = outerX - side * 0.085;
    caliper.rotation.x = side > 0 ? 0.35 : -0.35;
    carrier.add(caliper);
  }

  return { carrier, spinGroup };
}



