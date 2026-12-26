import * as THREE from 'three';
import { PALETTE } from './config.js';

function createRng(seed = 7709) {
  let s = seed >>> 0;
  return () => {
    s = (s * 1664525 + 1013904223) >>> 0;
    return s / 4294967296;
  };
}

/**
 * Goa Ride Sun-Drenched Coastal World:
 * - Textured asphalt & cobblestone Goan roads + Zebra Crosswalks
 * - Portuguese-Goan Fontainhas villas (mustard yellow, terracotta red, cobalt blue, white trim,
 *   Mangalore clay tile roof textures, balcão pillars, cascading bougainvillea)
 * - Goan beach shacks with "FENI & SEAFOOD" / "BAGA BEACH SHACK" boards, umbrellas & loungers
 * - Laterite stone boundary walls, Konkani/English road signs, Goan Chapel & Aguada Lighthouse
 * - Shimmering Arabian Sea with gentle waves, pier, sailboats & seagulls
 */
export class GoaWorld {
  constructor(scene, textures) {
    this.scene = scene;
    this.textures = textures;
    this.group = new THREE.Group();
    this.scene.add(this.group);

    this.roads = [];
    this.allRoadSamples = [];
    this.crosswalks = []; // { x, y, z, yaw, width, right }
    this.colliders = [];
    this.landmarks = [];
    this.palms = [];
    this.boats = [];
    this.gulls = [];
    this.coastlineContour = [];
    this.lighthouseBeam = null;

    // Shared procedural real-style materials
    this.asphaltMat = new THREE.MeshStandardMaterial({
      map: this.textures.getAsphaltTexture(),
      roughness: 0.78,
      metalness: 0.05
    });
    this.cobbleMat = new THREE.MeshStandardMaterial({
      map: this.textures.getCobbleTexture(),
      roughness: 0.88
    });
    this.tileRoofMat = new THREE.MeshStandardMaterial({
      map: this.textures.getMangaloreTileTexture(),
      roughness: 0.74
    });
    this.lateriteMat = new THREE.MeshStandardMaterial({
      map: this.textures.getLateriteWallTexture(),
      roughness: 0.92
    });
    this.plasterMats = PALETTE.villaWalls.map(
      (hex) =>
        new THREE.MeshStandardMaterial({
          map: this.textures.getPlasterWallTexture(hex),
          roughness: 0.82
        })
    );
    this.whiteTrimMat = new THREE.MeshStandardMaterial({ color: 0xfbf6ee, roughness: 0.72 });
    this.windowMat = new THREE.MeshBasicMaterial({ color: PALETTE.windowGlow });
    this.lampMat = new THREE.MeshBasicMaterial({ color: 0xfff0b8 });
    this.fairyMat = new THREE.MeshBasicMaterial({ color: 0xffd573 });

    // Real-style Goan shop & beach shack boards
    this.shopSigns = [
      this.textures.getSignTexture('FENI & SEAFOOD', 'GOAN TAVERN · FRESH CATCH', '#8f2d24', '#ffd166', 'EST. 1978 · GOA'),
      this.textures.getSignTexture('BAGA BEACH SHACK', 'COLD BREW · GRILLED FISH', '#1a6173', '#ffe082', 'SEAFRONT'),
      this.textures.getSignTexture('CAFÉ CALANGUTE', 'POEE · CHAI · COFFEE', '#224a78', '#ffd166', 'GOAN BAKERY'),
      this.textures.getSignTexture('GOA SCOOTER RENT', 'VESPA · BEACH JEEPS', '#6e2c66', '#ffcf70', 'DAILY RENTALS'),
      this.textures.getSignTexture('ANJUNA SPICES', 'CASHEW · MASALA · FENI', '#1d6b57', '#ffd166', 'VILLAGE STALL')
    ];

    // Bilingual Konkani / English road signs
    this.roadSigns = [
      this.textures.getKonkaniRoadSignTexture('बागा बीच', 'BAGA BEACH', '→'),
      this.textures.getKonkaniRoadSignTexture('कलंगुट', 'CALANGUTE', '↑'),
      this.textures.getKonkaniRoadSignTexture('पणजी चौक', 'PANAJI SQ', '←'),
      this.textures.getKonkaniRoadSignTexture('अंजुना बाजार', 'ANJUNA MKT', '→'),
      this.textures.getKonkaniRoadSignTexture('आग्वाद किल्लो', 'FORT AGUADA', '↓')
    ];

    this._buildRoadNetwork();
    this._buildOcean();
    this._buildIslandTerrain();
    this._buildAllRoadsAndCrosswalks();
    this._buildPanajiSquare();
    this._buildGoaChapel();
    this._buildAguadaLighthouse();
    this._buildPierAndBoats();
    this._buildBeachShacks();
    this._buildAnjunaMarket();
    this._buildGoaTownAndLateriteWalls();
    this._buildSeagulls();
    this._registerLandmarks();
  }

  _buildRoadNetwork() {
    const loopPts = [
      new THREE.Vector3(-96, 1.35, -35),
      new THREE.Vector3(-102, 1.35, 32),
      new THREE.Vector3(-76, 1.65, 92),
      new THREE.Vector3(-12, 2.65, 118),
      new THREE.Vector3(64, 3.35, 98),
      new THREE.Vector3(106, 3.85, 34),
      new THREE.Vector3(98, 3.15, -42),
      new THREE.Vector3(52, 2.05, -96),
      new THREE.Vector3(-18, 1.45, -106),
      new THREE.Vector3(-74, 1.35, -82)
    ];
    const loopCurve = new THREE.CatmullRomCurve3(loopPts, true, 'catmullrom', 0.48);
    const loopRoad = this._sampleCurve({
      id: 'coastal-loop',
      closed: true,
      curve: loopCurve,
      width: 11.2,
      surface: 'asphalt',
      count: 240,
      nameForT: (t) => {
        if (t < 0.24 || t >= 0.92) return 'Baga Beach Road';
        if (t < 0.45) return 'Fort Aguada Bend';
        if (t < 0.72) return 'Fontainhas Quarter';
        return 'Calangute Cove';
      }
    });
    this.roads.push(loopRoad);

    const pickLoop = (tx, tz) => {
      let best = loopRoad.samples[0];
      let bestD = Infinity;
      for (const s of loopRoad.samples) {
        const d = Math.hypot(s.point.x - tx, s.point.z - tz);
        if (d < bestD) {
          bestD = d;
          best = s;
        }
      }
      return best.point.clone();
    };

    this.plazaCenter = new THREE.Vector3(2, 5.05, 4);
    const jW = pickLoop(-100, 2);
    const jE = pickLoop(104, 12);
    const jN = pickLoop(12, -103);
    const jS = pickLoop(-12, 118);
    const jSW1 = pickLoop(-94, 52);
    const jSW2 = pickLoop(-52, 104);
    this.junctionPoints = [jW, jE, jN, jS, jSW1, jSW2];

    // Cross-island roads
    const ridgeCurve = new THREE.CatmullRomCurve3(
      [jW, new THREE.Vector3(-56, 3.55, 3), this.plazaCenter, new THREE.Vector3(54, 4.65, 9), jE],
      false,
      'catmullrom',
      0.45
    );
    this.roads.push(
      this._sampleCurve({
        id: 'chapora-ridge',
        closed: false,
        curve: ridgeCurve,
        width: 8.6,
        surface: 'asphalt',
        count: 84,
        nameForT: () => 'Chapora Ridge Road'
      })
    );

    const marketCurve = new THREE.CatmullRomCurve3(
      [jN, new THREE.Vector3(8, 3.4, -52), this.plazaCenter, new THREE.Vector3(-4, 4.1, 58), jS],
      false,
      'catmullrom',
      0.45
    );
    this.roads.push(
      this._sampleCurve({
        id: 'anjuna-market',
        closed: false,
        curve: marketCurve,
        width: 7.6,
        surface: 'cobble',
        count: 88,
        nameForT: (t) => (t < 0.48 ? 'Anjuna Market Lane' : 'Chapel Hill Lane')
      })
    );

    const shackCurve = new THREE.CatmullRomCurve3(
      [jSW1, new THREE.Vector3(-74, 2.05, 68), jSW2],
      false,
      'catmullrom',
      0.45
    );
    this.roads.push(
      this._sampleCurve({
        id: 'vagator-spur',
        closed: false,
        curve: shackCurve,
        width: 7.0,
        surface: 'cobble',
        count: 36,
        nameForT: () => 'Vagator Shack Spur'
      })
    );

    for (const r of this.roads) {
      for (const s of r.samples) this.allRoadSamples.push(s);
    }

    // Outer coastline silhouette for minimap
    for (let i = 0; i < loopRoad.samples.length; i += 4) {
      const s = loopRoad.samples[i];
      const outDir = this._outwardNormal(s);
      const wave = Math.sin(Math.atan2(s.point.z, s.point.x) * 5.0) * 4.2;
      this.coastlineContour.push({
        x: s.point.x + outDir.x * (24 + wave),
        z: s.point.z + outDir.z * (24 + wave)
      });
    }
  }

  _sampleCurve({ id, closed, curve, width, surface, count, nameForT }) {
    const samples = [];
    for (let i = 0; i < count; i++) {
      const t = closed ? i / count : i / (count - 1);
      const point = curve.getPointAt(t);
      const tangent = curve.getTangentAt(t).normalize();
      const right = new THREE.Vector3(-tangent.z, 0, tangent.x).normalize();
      samples.push({ roadId: id, surface, width, t, point, tangent, right, zone: nameForT(t) });
    }
    return { id, closed, curve, width, surface, samples };
  }

  _buildOcean() {
    const geo = new THREE.PlaneGeometry(900, 900, 48, 48);
    geo.rotateX(-Math.PI / 2);
    const pos = geo.attributes.position;
    this.oceanBaseY = new Float32Array(pos.count);
    for (let i = 0; i < pos.count; i++) this.oceanBaseY[i] = pos.getY(i);

    const mat = new THREE.MeshStandardMaterial({
      color: PALETTE.oceanShallow,
      emissive: 0x0b3c4d,
      emissiveIntensity: 0.42,
      roughness: 0.22,
      metalness: 0.14,
      flatShading: true
    });
    this.oceanMesh = new THREE.Mesh(geo, mat);
    this.oceanMesh.position.y = -0.35;
    this.oceanMesh.receiveShadow = true;
    this.group.add(this.oceanMesh);

    // Sunlit ocean shimmer path
    const shimGeo = new THREE.PlaneGeometry(64, 360, 8, 18);
    shimGeo.rotateX(-Math.PI / 2);
    const shim = new THREE.Mesh(
      shimGeo,
      new THREE.MeshBasicMaterial({ color: 0xffe09c, transparent: true, opacity: 0.24, depthWrite: false })
    );
    shim.position.set(-220, -0.17, -230);
    shim.rotation.y = Math.PI * 0.24;
    this.group.add(shim);
  }

  _buildIslandTerrain() {
    const geo = new THREE.PlaneGeometry(340, 340, 72, 72);
    geo.rotateX(-Math.PI / 2);
    const pos = geo.attributes.position;
    const colors = [];
    const cWet = new THREE.Color(PALETTE.sandWet);
    const cSand = new THREE.Color(PALETTE.sandWarm);
    const cGrass = new THREE.Color(PALETTE.grassLush);
    const cLat = new THREE.Color(PALETTE.laterite);
    const tmp = new THREE.Color();

    for (let i = 0; i < pos.count; i++) {
      const x = pos.getX(i);
      const z = pos.getZ(i);
      const info = this._computeTerrain(x, z);
      pos.setY(i, info.y);

      if (info.y < 0.05) tmp.copy(cWet);
      else if (info.y < 1.4 || (!info.isInside && info.loopDist > 6.5)) tmp.copy(cSand);
      else if (info.y > 8.6) tmp.copy(cLat).lerp(cGrass, 0.35);
      else tmp.copy(cGrass);
      colors.push(tmp.r, tmp.g, tmp.b);
    }

    geo.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3));
    geo.computeVertexNormals();
    const mesh = new THREE.Mesh(
      geo,
      new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.92, flatShading: true })
    );
    mesh.receiveShadow = true;
    this.group.add(mesh);
  }

  _computeTerrain(x, z) {
    const loopNear = this._sampleSpecificRoad(this.roads[0], x, z);
    const anyNear = this.sampleRoadXY(x, z);
    const isInside = Math.hypot(x, z) < Math.hypot(loopNear.point.x, loopNear.point.z);

    let baseY;
    if (isInside) {
      const inland = Math.max(0, loopNear.dist - 10);
      baseY =
        loopNear.point.y +
        Math.min(9.2, inland * 0.115) +
        Math.sin(x * 0.045) * Math.cos(z * 0.042) * 1.5;
    } else {
      const coast = Math.max(0, loopNear.dist - 8);
      const bw = 24 + Math.sin(Math.atan2(z, x) * 5.0) * 4.5;
      baseY = loopNear.point.y - 0.38 - (coast / Math.max(8, bw)) * 3.85;
    }

    const plazaDist = Math.hypot(x - this.plazaCenter.x, z - this.plazaCenter.z);
    let roadGradeY = anyNear.point.y - 0.38;
    let gradeDist = anyNear.dist;
    let gradeHalfW = anyNear.width * 0.5 + 2.8;

    if (plazaDist < 15 && plazaDist < gradeDist) {
      roadGradeY = this.plazaCenter.y - 0.32;
      gradeDist = plazaDist;
      gradeHalfW = 12.2;
    }

    let y = baseY;
    const span = 7.5;
    if (gradeDist < gradeHalfW) y = roadGradeY;
    else if (gradeDist < gradeHalfW + span) {
      const k = (gradeDist - gradeHalfW) / span;
      y = THREE.MathUtils.lerp(roadGradeY, baseY, k * k * (3 - 2 * k));
    }
    return { y, isInside, loopDist: loopNear.dist };
  }

  _buildAllRoadsAndCrosswalks() {
    const sidewalkMat = new THREE.MeshStandardMaterial({ color: 0xe3cab0, roughness: 0.88, flatShading: true });
    const dashGeo = new THREE.BoxGeometry(0.24, 0.04, 2.2);
    const dashMat = new THREE.MeshBasicMaterial({ color: 0xffe4a1 });

    for (let rIdx = 0; rIdx < this.roads.length; rIdx++) {
      const road = this.roads[rIdx];
      const samples = road.samples;
      const count = samples.length;
      const yBias = rIdx * 0.008;

      const buildRibbon = (halfW, yOff, mat) => {
        const positions = [];
        const uvs = [];
        const indices = [];
        const limit = road.closed ? count : count - 1;
        let accumDist = 0;

        for (let i = 0; i <= limit; i++) {
          const s = samples[i % count];
          if (i > 0) {
            const prev = samples[(i - 1) % count];
            accumDist += prev.point.distanceTo(s.point);
          }
          const lx = s.point.x - s.right.x * halfW;
          const lz = s.point.z - s.right.z * halfW;
          const rx = s.point.x + s.right.x * halfW;
          const rz = s.point.z + s.right.z * halfW;
          const y = s.point.y + yOff + yBias;

          positions.push(lx, y, lz, rx, y, rz);
          const vCoord = accumDist / 16;
          uvs.push(0, vCoord, 1, vCoord);

          if (i < limit) {
            const b = i * 2;
            indices.push(b, b + 1, b + 2, b + 1, b + 3, b + 2);
          }
        }
        const geo = new THREE.BufferGeometry();
        geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
        geo.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
        geo.setIndex(indices);
        geo.computeVertexNormals();
        const mesh = new THREE.Mesh(geo, mat);
        mesh.receiveShadow = true;
        this.group.add(mesh);
      };

      // Footpath sidewalks on both sides (where pedestrians walk!) + textured road
      buildRibbon(road.width * 0.5 + 2.1, -0.04, sidewalkMat);
      buildRibbon(road.width * 0.5, 0.035, road.surface === 'cobble' ? this.cobbleMat : this.asphaltMat);

      if (road.surface === 'asphalt') {
        const total = Math.floor(count / 2);
        const dashes = new THREE.InstancedMesh(dashGeo, dashMat, total);
        const dummy = new THREE.Object3D();
        let idx = 0;
        for (let i = 0; i < count && idx < total; i += 2) {
          const s = samples[i];
          if (Math.hypot(s.point.x - this.plazaCenter.x, s.point.z - this.plazaCenter.z) < 11) {
            dummy.scale.set(0, 0, 0);
          } else {
            dummy.position.set(s.point.x, s.point.y + 0.06 + yBias, s.point.z);
            dummy.rotation.set(0, Math.atan2(s.tangent.x, s.tangent.z), 0);
            dummy.scale.set(1, 1, 1);
          }
          dummy.updateMatrix();
          dashes.setMatrixAt(idx++, dummy.matrix);
        }
        dashes.instanceMatrix.needsUpdate = true;
        this.group.add(dashes);
      }
    }

    // Zebra Crosswalks at 6 busy Goan beach & village crossings!
    const zebraMat = new THREE.MeshBasicMaterial({
      map: this.textures.getZebraCrosswalkTexture(),
      transparent: true
    });
    const crossingSpecs = [
      { roadIdx: 0, sampleIdx: 12 },
      { roadIdx: 0, sampleIdx: 48 },
      { roadIdx: 0, sampleIdx: 108 },
      { roadIdx: 0, sampleIdx: 162 },
      { roadIdx: 0, sampleIdx: 212 },
      { roadIdx: 1, sampleIdx: 26 }
    ];
    for (const cs of crossingSpecs) {
      const road = this.roads[cs.roadIdx];
      const s = road.samples[cs.sampleIdx % road.samples.length];
      const yaw = Math.atan2(s.tangent.x, s.tangent.z);
      const cw = new THREE.Mesh(new THREE.PlaneGeometry(road.width - 0.5, 4.2), zebraMat);
      cw.rotation.x = -Math.PI / 2;
      cw.rotation.z = -yaw;
      cw.position.set(s.point.x, s.point.y + 0.065, s.point.z);
      this.group.add(cw);

      this.crosswalks.push({
        x: s.point.x,
        y: s.point.y + 0.06,
        z: s.point.z,
        yaw,
        width: road.width,
        right: s.right.clone()
      });
    }

    // Flush junction aprons + Bilingual Konkani/English road signposts!
    const apronGeo = new THREE.CylinderGeometry(7.0, 7.0, 0.08, 12);
    const poleMat = new THREE.MeshStandardMaterial({ color: 0x3b3d47, metalness: 0.4, roughness: 0.5 });

    this.junctionPoints.forEach((jp, idx) => {
      const apron = new THREE.Mesh(apronGeo, this.asphaltMat);
      apron.position.set(jp.x, jp.y + 0.015, jp.z);
      apron.receiveShadow = true;
      this.group.add(apron);

      // Konkani / English green highway signboard
      const out = new THREE.Vector2(jp.x, jp.z).normalize();
      const post = new THREE.Group();
      post.position.set(jp.x + out.x * 8.4, jp.y, jp.z + out.y * 8.4);
      post.rotation.y = Math.atan2(-out.x, -out.z);

      const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.09, 0.11, 3.6, 6), poleMat);
      pole.position.y = 1.8;
      const board = new THREE.Mesh(
        new THREE.BoxGeometry(2.6, 1.0, 0.12),
        new THREE.MeshBasicMaterial({ map: this.roadSigns[idx % this.roadSigns.length] })
      );
      board.position.y = 3.25;
      post.add(pole, board);
      this.group.add(post);
    });
  }

  _buildPanajiSquare() {
    const plaza = new THREE.Group();
    plaza.position.copy(this.plazaCenter);

    const floor = new THREE.Mesh(
      new THREE.CylinderGeometry(11.8, 12.2, 0.2, 16),
      new THREE.MeshStandardMaterial({ color: 0xe6cda9, roughness: 0.85, flatShading: true })
    );
    floor.position.y = -0.02;
    floor.receiveShadow = true;
    plaza.add(floor);

    const rim = new THREE.Mesh(
      new THREE.CylinderGeometry(3.2, 3.5, 0.88, 10),
      new THREE.MeshStandardMaterial({ color: 0x2b6cb0, roughness: 0.65, flatShading: true })
    );
    rim.position.y = 0.45;
    rim.castShadow = true;
    plaza.add(rim);

    const pool = new THREE.Mesh(
      new THREE.CylinderGeometry(2.65, 2.65, 0.78, 10),
      new THREE.MeshStandardMaterial({ color: PALETTE.oceanShallow, emissive: 0x155e68, emissiveIntensity: 0.35 })
    );
    pool.position.y = 0.55;
    plaza.add(pool);

    const pillar = new THREE.Mesh(new THREE.CylinderGeometry(0.5, 0.8, 3.8, 8), this.whiteTrimMat);
    pillar.position.y = 2.2;
    const orb = new THREE.Mesh(new THREE.OctahedronGeometry(0.9, 0), this.lampMat);
    orb.position.y = 4.65;
    plaza.add(pillar, orb);

    this.group.add(plaza);
    this.colliders.push({ x: this.plazaCenter.x, z: this.plazaCenter.z, r: 3.5 });
  }

  _buildGoaChapel() {
    const chapel = new THREE.Group();
    const cx = -24;
    const cz = -24;
    chapel.position.set(cx, this.getGroundHeight(cx, cz) - 0.25, cz);
    chapel.rotation.y = Math.PI * 0.25;

    const blueTrim = new THREE.MeshStandardMaterial({ color: 0x2f6cb0, roughness: 0.68, flatShading: true });
    const wood = new THREE.MeshStandardMaterial({ color: 0x6b3e26, roughness: 0.85, flatShading: true });
    const gold = new THREE.MeshStandardMaterial({ color: 0xffd166, metalness: 0.6, roughness: 0.3 });

    const nave = new THREE.Mesh(new THREE.BoxGeometry(10.5, 7.6, 13), this.whiteTrimMat);
    nave.position.y = 3.8;
    nave.castShadow = true;
    chapel.add(nave);

    const roof = new THREE.Mesh(new THREE.ConeGeometry(8.6, 3.2, 4), this.tileRoofMat);
    roof.position.set(0, 9.1, -0.5);
    roof.rotation.y = Math.PI * 0.25;
    roof.scale.set(1, 1, 1.25);
    chapel.add(roof);

    const gable = new THREE.Mesh(new THREE.BoxGeometry(10.8, 3.4, 1.2), this.whiteTrimMat);
    gable.position.set(0, 8.8, 6.2);
    const crown = new THREE.Mesh(new THREE.ConeGeometry(3.4, 3.2, 4), this.whiteTrimMat);
    crown.position.set(0, 11.8, 6.2);
    crown.rotation.y = Math.PI * 0.25;
    chapel.add(gable, crown);

    for (const tx of [-4.6, 4.6]) {
      const tower = new THREE.Mesh(new THREE.BoxGeometry(2.4, 11.4, 2.4), this.whiteTrimMat);
      tower.position.set(tx, 5.7, 5.8);
      const cap = new THREE.Mesh(new THREE.ConeGeometry(1.9, 2.2, 4), this.tileRoofMat);
      cap.position.set(tx, 12.4, 5.8);
      cap.rotation.y = Math.PI * 0.25;
      chapel.add(tower, cap);
    }

    const doorFrame = new THREE.Mesh(new THREE.BoxGeometry(3.0, 4.2, 0.35), blueTrim);
    doorFrame.position.set(0, 2.1, 6.6);
    const door = new THREE.Mesh(new THREE.BoxGeometry(2.4, 3.8, 0.42), wood);
    door.position.set(0, 1.9, 6.62);
    const rose = new THREE.Mesh(new THREE.CircleGeometry(1.05, 10), this.windowMat);
    rose.position.set(0, 6.2, 6.65);
    const crossV = new THREE.Mesh(new THREE.BoxGeometry(0.22, 1.6, 0.22), gold);
    crossV.position.set(0, 13.8, 6.2);
    const crossH = new THREE.Mesh(new THREE.BoxGeometry(0.9, 0.22, 0.22), gold);
    crossH.position.set(0, 14.1, 6.2);
    chapel.add(doorFrame, door, rose, crossV, crossH);

    this.group.add(chapel);
    this.colliders.push({ x: cx, z: cz, r: 8.2 });
  }

  _buildAguadaLighthouse() {
    const lh = new THREE.Group();
    lh.position.set(-14, 1.5, 146);

    const baseRock = new THREE.Mesh(new THREE.DodecahedronGeometry(11.5, 0), this.lateriteMat);
    baseRock.scale.set(1.35, 0.55, 1.2);
    baseRock.position.y = 0.5;
    lh.add(baseRock);

    const fortWall = new THREE.Mesh(new THREE.CylinderGeometry(6.6, 7.2, 2.8, 8), this.lateriteMat);
    fortWall.position.y = 2.6;
    fortWall.castShadow = true;
    lh.add(fortWall);

    const coralMat = new THREE.MeshStandardMaterial({ color: 0xd6493d, roughness: 0.72, flatShading: true });
    [
      { rB: 3.4, rT: 2.95, h: 4.5, y: 5.2, m: this.whiteTrimMat },
      { rB: 2.95, rT: 2.55, h: 4.2, y: 9.5, m: coralMat },
      { rB: 2.55, rT: 2.2, h: 4.2, y: 13.7, m: this.whiteTrimMat },
      { rB: 2.2, rT: 1.9, h: 3.8, y: 17.7, m: coralMat }
    ].forEach((b) => {
      const seg = new THREE.Mesh(new THREE.CylinderGeometry(b.rT, b.rB, b.h, 8), b.m);
      seg.position.y = b.y;
      seg.castShadow = true;
      lh.add(seg);
    });

    const lantern = new THREE.Mesh(new THREE.CylinderGeometry(1.45, 1.45, 2.3, 8), this.lampMat);
    lantern.position.y = 21.2;
    const cap = new THREE.Mesh(new THREE.ConeGeometry(2.1, 2.2, 8), coralMat);
    cap.position.y = 23.4;
    lh.add(lantern, cap);

    const beamPivot = new THREE.Group();
    beamPivot.position.y = 21.3;
    const bGeo = new THREE.ConeGeometry(8.5, 46, 8, 1, true);
    bGeo.rotateX(Math.PI / 2);
    bGeo.translate(0, 0, 23);
    const bMat = new THREE.MeshBasicMaterial({
      color: 0xffe48f,
      transparent: true,
      opacity: 0.14,
      side: THREE.DoubleSide,
      depthWrite: false
    });
    const bA = new THREE.Mesh(bGeo, bMat);
    const bB = new THREE.Mesh(bGeo, bMat);
    bB.rotation.y = Math.PI;
    beamPivot.add(bA, bB);
    lh.add(beamPivot);
    this.lighthouseBeam = beamPivot;

    this.group.add(lh);
    this.colliders.push({ x: lh.position.x, z: lh.position.z, r: 9.5 });
  }

  _buildPierAndBoats() {
    const wood = new THREE.MeshStandardMaterial({ color: 0x7c503a, roughness: 0.9, flatShading: true });
    const pier = new THREE.Group();
    pier.position.set(-134, 0.9, -18);
    const deck = new THREE.Mesh(new THREE.BoxGeometry(34, 0.45, 6.2), wood);
    deck.receiveShadow = true;
    pier.add(deck);

    const postGeo = new THREE.CylinderGeometry(0.24, 0.28, 3.6, 6);
    for (let x = -14; x <= 14; x += 7) {
      for (const z of [-2.6, 2.6]) {
        const p = new THREE.Mesh(postGeo, wood);
        p.position.set(x, -1.3, z);
        pier.add(p);
      }
    }
    this.group.add(pier);

    const boatSpots = [
      { x: -165, z: -48, yaw: 0.5, sail: 0xfff2dc },
      { x: -158, z: 45, yaw: -0.9, sail: 0xffd166 },
      { x: -45, z: -152, yaw: 1.8, sail: 0xff8a70 },
      { x: 35, z: -156, yaw: 2.6, sail: 0xfff2dc }
    ];
    const hullMat = new THREE.MeshStandardMaterial({ color: 0xf7e7d4, roughness: 0.75, flatShading: true });
    boatSpots.forEach((sp, i) => {
      const boat = new THREE.Group();
      boat.position.set(sp.x, 0.1, sp.z);
      boat.rotation.y = sp.yaw;
      boat.add(new THREE.Mesh(new THREE.BoxGeometry(2.4, 0.9, 5.8), hullMat));
      const mast = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.1, 6.2, 5), wood);
      mast.position.set(0, 3.2, 0.2);
      boat.add(mast);

      const sGeo = new THREE.BufferGeometry();
      sGeo.setAttribute('position', new THREE.Float32BufferAttribute([0, 1.0, 0.1, 0, 6.1, 0.1, 0, 1.2, -2.6], 3));
      sGeo.computeVertexNormals();
      boat.add(
        new THREE.Mesh(
          sGeo,
          new THREE.MeshStandardMaterial({ color: sp.sail, side: THREE.DoubleSide, roughness: 0.6, flatShading: true })
        )
      );
      this.group.add(boat);
      this.boats.push({ mesh: boat, phase: i * 1.4 });
    });
  }

  _buildBeachShacks() {
    const wood = new THREE.MeshStandardMaterial({ color: 0x87583c, roughness: 0.88, flatShading: true });
    const thatch = new THREE.MeshStandardMaterial({ color: 0xd9aa62, roughness: 0.92, flatShading: true });
    const spots = [
      { x: -118, z: 58, yaw: 0.55, accent: 0xff6b57, signIdx: 0 }, // FENI & SEAFOOD
      { x: -106, z: 82, yaw: 0.78, accent: 0x24b8b5, signIdx: 1 }, // BAGA BEACH SHACK
      { x: -120, z: -54, yaw: 0.15, accent: 0xffc857, signIdx: 1 }
    ];

    for (const s of spots) {
      const shack = new THREE.Group();
      shack.position.set(s.x, Math.max(0.22, this.getGroundHeight(s.x, s.z) - 0.1), s.z);
      shack.rotation.y = s.yaw;

      const deck = new THREE.Mesh(new THREE.BoxGeometry(7.6, 0.32, 5.6), wood);
      deck.position.y = 0.16;
      shack.add(deck);

      const bar = new THREE.Mesh(new THREE.BoxGeometry(5.0, 1.15, 1.3), wood);
      bar.position.set(0, 0.86, -1.25);
      shack.add(bar);

      for (const px of [-3.2, 3.2]) {
        for (const pz of [-2.3, 2.3]) {
          const post = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.13, 3.2, 5), wood);
          post.position.set(px, 1.7, pz);
          shack.add(post);
        }
      }

      const roof = new THREE.Mesh(new THREE.ConeGeometry(5.6, 2.1, 4), thatch);
      roof.position.y = 4.0;
      roof.rotation.y = Math.PI * 0.25;
      roof.scale.set(1.12, 1, 0.88);
      roof.castShadow = true;
      shack.add(roof);

      // Clear prominent signboard in front of eave ("FENI & SEAFOOD" / "BAGA BEACH SHACK")
      const board = new THREE.Mesh(
        new THREE.BoxGeometry(3.8, 1.15, 0.14),
        new THREE.MeshBasicMaterial({ map: this.shopSigns[s.signIdx] })
      );
      board.position.set(0, 3.05, 2.9);
      shack.add(board);

      // Beach Umbrella + Lounger + Surfboard
      const uPole = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.06, 2.5, 5), wood);
      uPole.position.set(-2.6, 1.25, 4.4);
      const uTop = new THREE.Mesh(
        new THREE.ConeGeometry(1.75, 0.65, 8),
        new THREE.MeshStandardMaterial({ color: s.accent, roughness: 0.72, flatShading: true })
      );
      uTop.position.set(-2.6, 2.45, 4.4);
      const surfboard = new THREE.Mesh(
        new THREE.BoxGeometry(0.55, 2.2, 0.1),
        new THREE.MeshStandardMaterial({ color: s.accent, roughness: 0.45, flatShading: true })
      );
      surfboard.position.set(4.1, 1.1, 0.5);
      surfboard.rotation.z = 0.2;
      shack.add(uPole, uTop, surfboard);

      this.group.add(shack);
      this.colliders.push({ x: s.x, z: s.z, r: 4.5 });
    }
  }

  _buildAnjunaMarket() {
    const road = this.roads.find((r) => r.id === 'anjuna-market');
    if (!road) return;
    const wood = new THREE.MeshStandardMaterial({ color: 0x7a4e37, roughness: 0.88, flatShading: true });
    const samples = road.samples;

    for (let i = 10; i < samples.length - 10; i += 10) {
      const s = samples[i];
      if (Math.hypot(s.point.x - this.plazaCenter.x, s.point.z - this.plazaCenter.z) < 16) continue;
      const yaw = Math.atan2(s.tangent.x, s.tangent.z);

      const side = i % 20 === 10 ? 1 : -1;
      const sx = s.point.x + s.right.x * (road.width * 0.5 + 3.8) * side;
      const sz = s.point.z + s.right.z * (road.width * 0.5 + 3.8) * side;
      if (this.sampleRoadXY(sx, sz).dist < road.width * 0.5 + 2.4) continue;

      const stall = new THREE.Group();
      stall.position.set(sx, s.point.y, sz);
      stall.rotation.y = yaw + (side > 0 ? -Math.PI / 2 : Math.PI / 2);

      const counter = new THREE.Mesh(new THREE.BoxGeometry(3.6, 1.05, 1.8), wood);
      counter.position.y = 0.52;
      const awning = new THREE.Mesh(
        new THREE.BoxGeometry(4.0, 0.18, 2.4),
        new THREE.MeshStandardMaterial({
          color: [0xe64a45, 0x1fa8a8, 0xf5b82e, 0xd9387a][(i / 10) % 4 | 0],
          roughness: 0.72,
          flatShading: true
        })
      );
      awning.position.set(0, 2.55, 0.15);
      awning.rotation.x = 0.18;
      const sign = new THREE.Mesh(
        new THREE.BoxGeometry(3.0, 0.85, 0.1),
        new THREE.MeshBasicMaterial({ map: this.shopSigns[(i / 10) % this.shopSigns.length | 0] })
      );
      sign.position.set(0, 3.08, 0.98);
      stall.add(counter, awning, sign);

      this.group.add(stall);
      this.colliders.push({ x: sx, z: sz, r: 2.3 });
    }
  }

  _buildGoaTownAndLateriteWalls() {
    const rng = createRng(90210);
    const loopSamples = this.roads[0].samples;

    // 1. Coconut Palm Trees
    for (let i = 0; i < loopSamples.length; i += 4) {
      const s = loopSamples[i];
      const out = this._outwardNormal(s);
      const side = i % 8 === 0 ? 1 : -1;
      const dist = s.width * 0.5 + 4.4 + rng() * 5.8;
      const px = s.point.x + out.x * dist * side;
      const pz = s.point.z + out.z * dist * side;
      if (this._tooCloseToRoad(px, pz, 3.2)) continue;

      const palm = this._createPalm(rng);
      palm.position.set(px, Math.max(0.15, this.getGroundHeight(px, pz) - 0.15), pz);
      palm.rotation.y = rng() * Math.PI * 2;
      this.group.add(palm);
      this.palms.push({ mesh: palm, phase: rng() * Math.PI * 2, baseTilt: palm.rotation.z });
      this.colliders.push({ x: px, z: pz, r: 0.75 });
    }

    // 2. Authentic Goan Laterite Stone Compound Walls along Fontainhas & Village edges
    for (let i = 6; i < loopSamples.length; i += 14) {
      const s = loopSamples[i];
      const inDir = this._outwardNormal(s).multiplyScalar(-1);
      const wx = s.point.x + inDir.x * (s.width * 0.5 + 3.2);
      const wz = s.point.z + inDir.z * (s.width * 0.5 + 3.2);
      if (this.junctionPoints.some((jp) => Math.hypot(wx - jp.x, wz - jp.z) < 11)) continue;
      if (this._tooCloseToRoad(wx, wz, 2.2)) continue;

      const wall = new THREE.Mesh(new THREE.BoxGeometry(0.55, 1.35, 7.2), this.lateriteMat);
      wall.position.set(wx, s.point.y + 0.62, wz);
      wall.rotation.y = Math.atan2(s.tangent.x, s.tangent.z);
      wall.castShadow = true;
      wall.receiveShadow = true;
      this.group.add(wall);
    }

    // 3. Detailed Goan Shops ("FENI & SEAFOOD", "CAFÉ CALANGUTE") & Portuguese Heritage Villas
    let shopIdx = 0;
    for (let i = 3; i < loopSamples.length; i += 8) {
      const s = loopSamples[i];
      const inDir = this._outwardNormal(s).multiplyScalar(-1);
      const isShop = i % 16 === 3;
      const dist = s.width * 0.5 + (isShop ? 9.4 : 11.2) + rng() * 3.0;
      const vx = s.point.x + inDir.x * dist;
      const vz = s.point.z + inDir.z * dist;
      if (this._tooCloseToRoad(vx, vz, 7.2)) continue;

      const b = isShop
        ? this._createGoanShop(shopIdx++)
        : this._createFontainhasVilla(rng, false);
      b.position.set(vx, this.getGroundHeight(vx, vz) - 0.25, vz);
      b.rotation.y = Math.atan2(-inDir.x, -inDir.z);
      this.group.add(b);
      this.colliders.push({ x: vx, z: vz, r: 5.0 });
    }

    // 4. Hilltop Fontainhas villas inside island quadrants
    const quads = [[44, -42], [-44, 48], [46, 48], [34, -22], [32, 34]];
    for (const [qx, qz] of quads) {
      const vx = qx + (rng() - 0.5) * 10;
      const vz = qz + (rng() - 0.5) * 10;
      if (this._tooCloseToRoad(vx, vz, 7.6)) continue;
      const v = this._createFontainhasVilla(rng, true);
      v.position.set(vx, this.getGroundHeight(vx, vz) - 0.35, vz);
      v.rotation.y = rng() * Math.PI * 2;
      this.group.add(v);
      this.colliders.push({ x: vx, z: vz, r: 5.1 });
    }
  }

  _createPalm(rng) {
    const palm = new THREE.Group();
    const trunkMat = new THREE.MeshStandardMaterial({ color: PALETTE.palmTrunk, roughness: 0.92, flatShading: true });
    const leafMat = new THREE.MeshStandardMaterial({
      color: rng() > 0.4 ? PALETTE.palmLeaf : PALETTE.palmLeafBright,
      roughness: 0.8,
      flatShading: true
    });
    const segs = 4;
    const totalH = 6.6 + rng() * 3.2;
    const segH = totalH / segs;
    let cy = 0;
    let cx = 0;
    const bend = 0.24 + rng() * 0.22;

    for (let i = 0; i < segs; i++) {
      const m = new THREE.Mesh(
        new THREE.CylinderGeometry(0.28 - i * 0.04, 0.34 - i * 0.04, segH + 0.14, 6),
        trunkMat
      );
      m.position.set(cx, cy + segH * 0.5, 0);
      m.rotation.z = -bend * (i * 0.28);
      m.castShadow = true;
      palm.add(m);
      cx += Math.sin(bend * i * 0.28) * segH * 0.85;
      cy += segH * 0.96;
    }

    const crown = new THREE.Group();
    crown.position.set(cx, cy, 0);
    const fGeo = new THREE.ConeGeometry(0.64, 3.8, 4);
    fGeo.rotateX(Math.PI * 0.5);
    fGeo.translate(0, 0, 1.85);
    for (let f = 0; f < 6; f++) {
      const fr = new THREE.Mesh(fGeo, leafMat);
      fr.rotation.y = (f / 6) * Math.PI * 2 + rng() * 0.25;
      fr.rotation.x = 0.26 + rng() * 0.2;
      fr.scale.set(1, 0.22, 0.95);
      fr.castShadow = true;
      crown.add(fr);
    }
    palm.add(crown);
    return palm;
  }

  _createFontainhasVilla(rng, tall) {
    const villa = new THREE.Group();
    const w = 6.8 + rng() * 2.4;
    const d = 5.4 + rng() * 2.0;
    const h = (tall ? 6.4 : 4.7) + rng() * 2.0;

    const wallMat = this.plasterMats[Math.floor(rng() * this.plasterMats.length)];
    const body = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), wallMat);
    body.position.y = h * 0.5;
    body.castShadow = true;
    body.receiveShadow = true;
    villa.add(body);

    const cornice = new THREE.Mesh(new THREE.BoxGeometry(w + 0.28, 0.28, d + 0.28), this.whiteTrimMat);
    cornice.position.y = h - 0.12;
    villa.add(cornice);

    const roof = new THREE.Mesh(new THREE.ConeGeometry(Math.max(w, d) * 0.82, 2.5, 4), this.tileRoofMat);
    roof.position.y = h + 1.25;
    roof.rotation.y = Math.PI * 0.25;
    roof.castShadow = true;
    villa.add(roof);

    // Goan Balcão Porch with White Columns
    const pD = 1.85;
    const plinth = new THREE.Mesh(new THREE.BoxGeometry(w * 0.88, 0.45, pD), this.whiteTrimMat);
    plinth.position.set(0, 0.22, d * 0.5 + pD * 0.5);
    villa.add(plinth);
    for (const px of [-w * 0.36, 0, w * 0.36]) {
      const col = new THREE.Mesh(new THREE.CylinderGeometry(0.14, 0.16, 2.75, 6), this.whiteTrimMat);
      col.position.set(px, 1.78, d * 0.5 + pD - 0.22);
      villa.add(col);
    }
    const pRoof = new THREE.Mesh(new THREE.BoxGeometry(w * 0.94, 0.2, pD + 0.45), this.tileRoofMat);
    pRoof.position.set(0, 3.22, d * 0.5 + pD * 0.5);
    pRoof.rotation.x = 0.24;
    villa.add(pRoof);

    // Shuttered Goan windows with white frames
    const winGeo = new THREE.PlaneGeometry(0.95, 1.3);
    const frameGeo = new THREE.BoxGeometry(1.24, 1.56, 0.12);
    const cols = w > 7.4 ? 3 : 2;
    const rows = h > 5.8 ? 2 : 1;
    for (let r = 0; r < rows; r++) {
      for (let c = 0; c < cols; c++) {
        const wx = ((c + 0.5) / cols - 0.5) * (w * 0.72);
        const wy = 1.9 + r * 2.5;
        if (wy < h - 0.8) {
          const fr = new THREE.Mesh(frameGeo, this.whiteTrimMat);
          fr.position.set(wx, wy, d * 0.5 + 0.02);
          const wn = new THREE.Mesh(winGeo, this.windowMat);
          wn.position.set(wx, wy, d * 0.5 + 0.09);
          villa.add(fr, wn);
        }
      }
    }

    // Bougainvillea magenta flower cluster
    const bougMat = new THREE.MeshStandardMaterial({
      color: PALETTE.bougainvillea[Math.floor(rng() * PALETTE.bougainvillea.length)],
      roughness: 0.75,
      flatShading: true
    });
    const side = rng() > 0.5 ? 1 : -1;
    for (let b = 0; b < 4; b++) {
      const puff = new THREE.Mesh(new THREE.DodecahedronGeometry(0.5, 0), bougMat);
      puff.position.set(side * (w * 0.34) + (rng() - 0.5), 2.95 + (rng() - 0.3) * 1.0, d * 0.5 + pD - 0.2);
      villa.add(puff);
    }

    return villa;
  }

  _createGoanShop(idx) {
    const shop = new THREE.Group();
    const w = 7.0;
    const d = 5.6;
    const h = 4.8;

    const wallMat = this.plasterMats[idx % this.plasterMats.length];
    const awningCol = [0xe64a45, 0x1fa8a8, 0xf5b82e, 0x2d6aa6, 0xd9387a][idx % 5];
    const awningMat = new THREE.MeshStandardMaterial({ color: awningCol, roughness: 0.72, flatShading: true });
    const woodMat = new THREE.MeshStandardMaterial({ color: 0x6e442c, roughness: 0.85 });

    const body = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), wallMat);
    body.position.y = h * 0.5;
    body.castShadow = true;
    body.receiveShadow = true;
    shop.add(body);

    const roof = new THREE.Mesh(new THREE.ConeGeometry(5.6, 2.2, 4), this.tileRoofMat);
    roof.position.y = h + 1.1;
    roof.rotation.y = Math.PI * 0.25;
    roof.scale.set(1.05, 1, 0.88);
    shop.add(roof);

    const frame = new THREE.Mesh(new THREE.BoxGeometry(3.5, 2.2, 0.16), this.whiteTrimMat);
    frame.position.set(-1.1, 1.55, d * 0.5 + 0.04);
    const glass = new THREE.Mesh(new THREE.PlaneGeometry(3.15, 1.85), this.windowMat);
    glass.position.set(-1.1, 1.55, d * 0.5 + 0.13);
    const door = new THREE.Mesh(new THREE.BoxGeometry(1.35, 2.4, 0.14), woodMat);
    door.position.set(2.0, 1.2, d * 0.5 + 0.05);
    shop.add(frame, glass, door);

    const awning = new THREE.Mesh(new THREE.BoxGeometry(w + 0.2, 0.22, 2.2), awningMat);
    awning.position.set(0, 3.05, d * 0.5 + 0.95);
    awning.rotation.x = 0.24;
    shop.add(awning);

    // High-res Goan signboard ("FENI & SEAFOOD", "CAFÉ CALANGUTE", etc.)
    const sign = new THREE.Mesh(
      new THREE.BoxGeometry(4.6, 1.25, 0.16),
      new THREE.MeshBasicMaterial({ map: this.shopSigns[idx % this.shopSigns.length] })
    );
    sign.position.set(0, 4.02, d * 0.5 + 0.18);
    shop.add(sign);

    // Sidewalk café umbrella table
    const uPole = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.05, 2.2, 5), woodMat);
    uPole.position.set(-1.6, 1.1, d * 0.5 + 2.3);
    const uTop = new THREE.Mesh(new THREE.ConeGeometry(1.25, 0.45, 7), awningMat);
    uTop.position.set(-1.6, 2.32, d * 0.5 + 2.3);
    shop.add(uPole, uTop);

    return shop;
  }

  _buildSeagulls() {
    const mat = new THREE.MeshBasicMaterial({ color: 0xfff8ed, side: THREE.DoubleSide });
    const wGeo = new THREE.PlaneGeometry(1.1, 0.34);
    for (let i = 0; i < 8; i++) {
      const bird = new THREE.Group();
      const l = new THREE.Mesh(wGeo, mat);
      l.position.x = -0.5;
      const r = new THREE.Mesh(wGeo, mat);
      r.position.x = 0.5;
      bird.add(l, r);
      this.group.add(bird);
      this.gulls.push({
        group: bird,
        l,
        r,
        radius: 65 + (i % 4) * 26,
        speed: 0.15 + (i % 3) * 0.04,
        height: 22 + (i % 5) * 4.5,
        phase: i * 1.2
      });
    }
  }

  _registerLandmarks() {
    this.landmarks = [
      { id: 'plaza', name: 'Panaji Sun Square', color: '#ffd166', x: this.plazaCenter.x, z: this.plazaCenter.z },
      { id: 'chapel', name: 'Goa Heritage Chapel', color: '#ffffff', x: -24, z: -24 },
      { id: 'lighthouse', name: 'Fort Aguada', color: '#ff6b57', x: -14, z: 144 },
      { id: 'pier', name: 'Baga Sunset Pier', color: '#24c8c4', x: -124, z: -18 },
      { id: 'market', name: 'Anjuna Market', color: '#ff9f43', x: 8, z: -48 },
      { id: 'shacks', name: 'Feni & Seafood Shacks', color: '#79f2ef', x: -108, z: 68 }
    ];
  }

  _tooCloseToRoad(x, z, clearance) {
    if (Math.hypot(x - this.plazaCenter.x, z - this.plazaCenter.z) < 13.5 + clearance) return true;
    const near = this.sampleRoadXY(x, z);
    return near.dist < near.width * 0.5 + clearance;
  }

  _outwardNormal(sample) {
    const dot = sample.right.x * sample.point.x + sample.right.z * sample.point.z;
    return sample.right.clone().multiplyScalar(dot >= 0 ? 1 : -1);
  }

  _sampleSpecificRoad(road, x, z) {
    let best = road.samples[0];
    let bestSq = Infinity;
    for (let i = 0; i < road.samples.length; i++) {
      const s = road.samples[i];
      const dx = x - s.point.x;
      const dz = z - s.point.z;
      const dSq = dx * dx + dz * dz;
      if (dSq < bestSq) {
        bestSq = dSq;
        best = s;
      }
    }
    return { ...best, dist: Math.sqrt(bestSq) };
  }

  sampleRoadXY(x, z) {
    let best = this.allRoadSamples[0];
    let bestSq = Infinity;
    for (let i = 0; i < this.allRoadSamples.length; i++) {
      const s = this.allRoadSamples[i];
      const dx = x - s.point.x;
      const dz = z - s.point.z;
      const dSq = dx * dx + dz * dz;
      if (dSq < bestSq) {
        bestSq = dSq;
        best = s;
      }
    }
    const dist = Math.sqrt(bestSq);
    const inPlaza = Math.hypot(x - this.plazaCenter.x, z - this.plazaCenter.z) < 11.4;
    return {
      ...best,
      dist,
      onRoad: inPlaza || dist <= best.width * 0.5 + 0.75,
      surface: inPlaza ? 'cobble' : best.surface,
      zone: inPlaza ? 'Panaji Sun Square' : best.zone
    };
  }

  getGroundHeight(x, z) {
    if (Math.hypot(x - this.plazaCenter.x, z - this.plazaCenter.z) < 11.4) {
      return this.plazaCenter.y + 0.08;
    }
    const near = this.sampleRoadXY(x, z);
    if (near.dist < near.width * 0.5 + 1.8) return near.point.y + 0.05;
    return Math.max(-0.2, this._computeTerrain(x, z).y);
  }

  getSpawnTransform(t = 0.015) {
    const road = this.roads[0];
    const pt = road.curve.getPointAt(t);
    const tan = road.curve.getTangentAt(t).normalize();
    return {
      position: new THREE.Vector3(pt.x, pt.y + 0.06, pt.z),
      yaw: Math.atan2(tan.x, tan.z)
    };
  }

  resolveCollision(position, radius = 1.0) {
    let hit = false;
    for (let i = 0; i < this.colliders.length; i++) {
      const c = this.colliders[i];
      const dx = position.x - c.x;
      const dz = position.z - c.z;
      const minD = c.r + radius;
      const dSq = dx * dx + dz * dz;
      if (dSq < minD * minD && dSq > 0.0001) {
        const d = Math.sqrt(dSq);
        const push = minD - d;
        position.x += (dx / d) * push;
        position.z += (dz / d) * push;
        hit = true;
      }
    }

    const loopNear = this._sampleSpecificRoad(this.roads[0], position.x, position.z);
    if (Math.hypot(position.x, position.z) > Math.hypot(loopNear.point.x, loopNear.point.z) && loopNear.dist > 21) {
      const pull = (loopNear.dist - 21) / loopNear.dist;
      position.x -= (position.x - loopNear.point.x) * pull;
      position.z -= (position.z - loopNear.point.z) * pull;
      hit = true;
    }

    return { hit, roadInfo: this.sampleRoadXY(position.x, position.z) };
  }

  getMapData() {
    return {
      roads: this.roads.map((r) => ({
        id: r.id,
        closed: r.closed,
        width: r.width,
        points: r.samples.map((s) => ({ x: s.point.x, z: s.point.z }))
      })),
      coastline: this.coastlineContour,
      landmarks: this.landmarks,
      plaza: { x: this.plazaCenter.x, z: this.plazaCenter.z }
    };
  }

  update(elapsed) {
    if (this.oceanMesh) {
      const pos = this.oceanMesh.geometry.attributes.position;
      for (let i = 0; i < pos.count; i++) {
        const x = pos.getX(i);
        const z = pos.getZ(i);
        pos.setY(i, this.oceanBaseY[i] + Math.sin(x * 0.045 + elapsed * 1.4) * 0.26 + Math.cos(z * 0.04 + elapsed * 1.1) * 0.22);
      }
      pos.needsUpdate = true;
    }
    for (const p of this.palms) {
      p.mesh.rotation.z = p.baseTilt + Math.sin(elapsed * 1.3 + p.phase) * 0.035;
    }
    if (this.lighthouseBeam) this.lighthouseBeam.rotation.y = elapsed * 0.55;
    for (const b of this.boats) {
      b.mesh.position.y = 0.08 + Math.sin(elapsed * 1.5 + b.phase) * 0.16;
      b.mesh.rotation.z = Math.sin(elapsed * 1.2 + b.phase) * 0.05;
    }
    for (const g of this.gulls) {
      const ang = elapsed * g.speed + g.phase;
      g.group.position.set(Math.cos(ang) * g.radius, g.height + Math.sin(elapsed + g.phase) * 1.5, Math.sin(ang) * g.radius);
      g.group.rotation.y = -ang;
      const flap = Math.sin(elapsed * 5.2 + g.phase * 3) * 0.42;
      g.l.rotation.z = flap;
      g.r.rotation.z = -flap;
    }
  }
}
