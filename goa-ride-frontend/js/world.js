import * as THREE from 'three';
import { PALETTE } from './config.js?v=18';
import {
  createRealisticCoconutPalm,
  createTropicalCanopyTree,
  createBeachUmbrellaSet,
  createBeachShackRestaurant,
  createJuiceAndShakeShop,
  createCoconutWaterStall,
  createIceCreamShop,
  createGoaBeachResort,
  createFontainhasResidence,
  createColonialStreetlight,
  createGoaBusStop,
  createRoadsideBenchAndBin
} from './world-buildings.js?v=18';

function createRng(seed = 7709) {
  let s = seed >>> 0;
  return () => {
    s = (s * 1664525 + 1013904223) >>> 0;
    return s / 4294967296;
  };
}

/**
 * Goa Ride Next-Gen Coastal World:
 * - Paired PBR roads (albedo + normal + damp roughness map) & raised concrete curbs
 * - Animated multi-layered normal-mapped Arabian Sea with sun-glint specular & white shoreline surf foam
 * - Functional 3-light Traffic Signals (Red/Amber/Green emissive lenses) at major junctions
 * - PBR Fontainhas colonial villas (shuttered windows, balconies, Mangalore clay roofs, warm dusk glow)
 * - Deep-relief laterite stone walls, Goan beach shacks, Heritage Chapel, Aguada Lighthouse & feathered palms
 */
export class GoaWorld {
  constructor(scene, textures, sunDirection, mapId = 'coastal') {
    this.scene = scene;
    this.textures = textures;
    this.mapId = mapId === 'ghats' ? 'ghats' : 'coastal';
    this.sunDirection = (sunDirection || new THREE.Vector3(-0.64, 0.22, -0.73)).clone().normalize();
    this.group = new THREE.Group();
    this.scene.add(this.group);

    this.roads = [];
    this.allRoadSamples = [];
    this.loopPoly = [];
    this.crosswalks = [];
    this.trafficSignals = []; // { x, z, dirX, dirZ, phaseOffset, redMat, amberMat, greenMat, state }
    this.colliders = [];
    this.landmarks = [];
    this.palms = [];
    this.boats = [];
    this.gulls = [];
    this.coastlineContour = [];
    this.lighthouseBeam = null;

    // Shared Paired PBR Materials (Clean Realistic Indian Coastal Asphalt — zero glossy spots!)
    const asphaltPBR = this.textures.getAsphaltPBR();
    this.asphaltMat = new THREE.MeshStandardMaterial({
      map: asphaltPBR.map,
      normalMap: asphaltPBR.normalMap,
      normalScale: new THREE.Vector2(0.75, 0.75),
      roughnessMap: asphaltPBR.roughnessMap,
      roughness: 1.0,
      metalness: 0.04,
      envMapIntensity: 0.65
    });

    const sidewalkPBR = this.textures.getSidewalkPBR();
    this.sidewalkMat = new THREE.MeshStandardMaterial({
      map: sidewalkPBR.map,
      normalMap: sidewalkPBR.normalMap,
      normalScale: new THREE.Vector2(0.95, 0.95),
      roughness: 0.86,
      metalness: 0.03
    });

    const cobblePBR = this.textures.getCobblePBR();
    this.cobbleMat = new THREE.MeshStandardMaterial({
      map: cobblePBR.map,
      normalMap: cobblePBR.normalMap,
      normalScale: new THREE.Vector2(1.1, 1.1),
      roughness: 0.7,
      metalness: 0.08,
      envMapIntensity: 1.18
    });

    const tilePBR = this.textures.getMangaloreTilePBR();
    this.tileRoofMat = new THREE.MeshStandardMaterial({
      map: tilePBR.map,
      normalMap: tilePBR.normalMap,
      normalScale: new THREE.Vector2(1.15, 1.15),
      roughness: 0.72,
      metalness: 0.04
    });

    const lateritePBR = this.textures.getLateritePBR();
    this.lateriteMat = new THREE.MeshStandardMaterial({
      map: lateritePBR.map,
      normalMap: lateritePBR.normalMap,
      normalScale: new THREE.Vector2(1.3, 1.3),
      roughness: 0.92,
      metalness: 0.02
    });

    this.plasterMats = PALETTE.villaWalls.map((hex) => {
      const pbr = this.textures.getPlasterPBR(hex);
      return new THREE.MeshStandardMaterial({
        map: pbr.map,
        normalMap: pbr.normalMap,
        normalScale: new THREE.Vector2(0.65, 0.65),
        roughness: 0.82,
        metalness: 0.03
      });
    });

    this.whiteTrimMat = new THREE.MeshStandardMaterial({ color: 0xfbf6ee, roughness: 0.72 });
    this.shutterMat = new THREE.MeshStandardMaterial({ color: 0x20527a, roughness: 0.74 });
    this.ironMat = new THREE.MeshStandardMaterial({ color: 0x222630, roughness: 0.35, metalness: 0.75 });
    // Warm glowing evening villa windows (catches subtle bloom!)
    this.windowMat = new THREE.MeshStandardMaterial({
      color: 0xffe4a0,
      emissive: 0xffb854,
      emissiveIntensity: 1.25,
      roughness: 0.2
    });
    this.lampMat = new THREE.MeshBasicMaterial({ color: new THREE.Color(1.7, 1.45, 0.95) });

    // Shared Vegetation, Thatch & Coastal Building PBR Material Pack
    const palmBarkPBR = this.textures.getPalmBarkPBR();
    const thatchPBR = this.textures.getThatchPBR();
    this.envMats = {
      palmBarkMat: new THREE.MeshStandardMaterial({
        map: palmBarkPBR.map,
        normalMap: palmBarkPBR.normalMap,
        normalScale: new THREE.Vector2(1.2, 1.2),
        roughness: 0.92
      }),
      palmFrondRichMat: new THREE.MeshStandardMaterial({
        map: this.textures.getPalmFrondAlphaTex('rich'),
        alphaTest: 0.42,
        roughness: 0.68,
        side: THREE.DoubleSide
      }),
      palmFrondSunMat: new THREE.MeshStandardMaterial({
        map: this.textures.getPalmFrondAlphaTex('sun'),
        alphaTest: 0.42,
        roughness: 0.64,
        side: THREE.DoubleSide
      }),
      thatchMat: new THREE.MeshStandardMaterial({
        map: thatchPBR.map,
        normalMap: thatchPBR.normalMap,
        normalScale: new THREE.Vector2(1.25, 1.25),
        roughness: 0.92
      }),
      woodMat: new THREE.MeshStandardMaterial({ color: 0x8e603d, roughness: 0.85 }),
      darkWoodMat: new THREE.MeshStandardMaterial({ color: 0x5c3a22, roughness: 0.88 }),
      canopyLushMat: new THREE.MeshStandardMaterial({ color: 0x2d7a36, roughness: 0.78 }),
      canopyDeepMat: new THREE.MeshStandardMaterial({ color: 0x1e5c2c, roughness: 0.80 }),
      canopySunMat: new THREE.MeshStandardMaterial({ color: 0x4ca33f, roughness: 0.72 }),
      gulmoharMat: new THREE.MeshStandardMaterial({ color: 0xe84d2a, roughness: 0.72 }),
      bougPinkMat: new THREE.MeshStandardMaterial({ color: 0xe6297b, roughness: 0.75 }),
      coconutGreenMat: new THREE.MeshStandardMaterial({ color: 0x558b2f, roughness: 0.62 }),
      coconutGoldMat: new THREE.MeshStandardMaterial({ color: 0xc9962b, roughness: 0.64 }),
      whiteTrimMat: this.whiteTrimMat,
      shutterMat: this.shutterMat,
      ironMat: this.ironMat,
      windowMat: this.windowMat,
      lampMat: this.lampMat,
      lateriteMat: this.lateriteMat,
      tileRoofMat: this.tileRoofMat,
      plasterMats: this.plasterMats
    };

    this.shopSigns = [
      this.textures.getSignTexture('FENI & SEAFOOD', 'GOAN TAVERN · FRESH CATCH', '#8f2d24', '#ffd166', 'EST. 1978 · GOA'),
      this.textures.getSignTexture('BAGA BEACH SHACK', 'COLD BREW · GRILLED FISH', '#1a6173', '#ffe082', 'SEAFRONT'),
      this.textures.getSignTexture('CAFÉ CALANGUTE', 'POEE · CHAI · COFFEE', '#224a78', '#ffd166', 'GOAN BAKERY'),
      this.textures.getSignTexture('GOA SCOOTER RENT', 'VESPA · BEACH JEEPS', '#6e2c66', '#ffcf70', 'DAILY RENTALS'),
      this.textures.getSignTexture('ANJUNA SPICES', 'CASHEW · MASALA · FENI', '#1d6b57', '#ffd166', 'VILLAGE STALL')
    ];

    this.roadSigns = [
      this.textures.getKonkaniRoadSignTexture('बागा बीच', 'BAGA BEACH', '→'),
      this.textures.getKonkaniRoadSignTexture('कलंगुट', 'CALANGUTE', '↑'),
      this.textures.getKonkaniRoadSignTexture('पणजी चौक', 'PANAJI SQ', '←'),
      this.textures.getKonkaniRoadSignTexture('अंजुना बाजार', 'ANJUNA MKT', '→'),
      this.textures.getKonkaniRoadSignTexture('आग्वाद किल्लो', 'FORT AGUADA', '↓')
    ];

    this._buildRoadNetwork();
    this._buildOceanShader();
    this._buildIslandTerrain();
    this._buildAllRoadsCurbsAndCrosswalks();
    this._buildTrafficSignals();
    this._buildPanajiSquare();
    this._buildGoaChapel();
    this._buildAguadaLighthouse();
    this._buildPierAndBoats();
    this._buildBeachShacks();
    this._buildHotelsAndResorts();
    this._buildAnjunaMarket();
    this._buildGoaTownAndLateriteWalls();
    this._buildBeachAtmosphereAndVegetation();
    this._buildStreetFurniture();
    this._buildSeagulls();
    this._registerLandmarks();
  }

  _buildRoadNetwork() {
    const isGhats = this.mapId === 'ghats';
    const loopPts = isGhats
      ? [
          // Map 2: Dramatic Non-Circular Ghats Hairpin, Straightaway & S-Chicane Circuit!
          new THREE.Vector3(-118, 1.35, -72), // Miramar North Straight
          new THREE.Vector3(-122, 1.35, 14),  // Miramar Coastal Drag Strip
          new THREE.Vector3(-116, 1.55, 96),  // Dona Paula South Cape
          new THREE.Vector3(-54, 2.85, 118),  // South Bay Hairpin Entry
          new THREE.Vector3(-26, 4.4, 46),    // Deep Inward Hairpin Bend 1
          new THREE.Vector3(38, 5.2, 62),     // Mid-Valley S-Chicane
          new THREE.Vector3(116, 6.4, 102),   // South-East Ghats Apex
          new THREE.Vector3(128, 7.6, 16),    // Dudhsagar High Ridge Climb
          new THREE.Vector3(62, 6.2, -14),    // Deep East Hairpin Switchback 2
          new THREE.Vector3(112, 4.8, -86),   // Old Goa North-East Hairpin
          new THREE.Vector3(34, 3.1, -116),   // Mandovi River Sweep
          new THREE.Vector3(-44, 2.15, -52),  // North Chicane Dip
          new THREE.Vector3(-98, 1.55, -106)  // Chapora North Tip
        ]
      : [
          // Map 1: Classic Baga Coastal Loop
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

    const loopCurve = new THREE.CatmullRomCurve3(loopPts, true, 'catmullrom', isGhats ? 0.36 : 0.48);
    const loopRoad = this._sampleCurve({
      id: 'coastal-loop',
      closed: true,
      curve: loopCurve,
      width: isGhats ? 11.8 : 11.4,
      surface: 'asphalt',
      count: isGhats ? 280 : 240,
      nameForT: isGhats
        ? (t) => {
            if (t < 0.20) return 'Miramar Drag Straight';
            if (t < 0.38) return 'Dona Paula Hairpin';
            if (t < 0.56) return 'Dudhsagar Ghats Climb';
            if (t < 0.78) return 'Old Goa Switchbacks';
            return 'Mandovi River Chicane';
          }
        : (t) => {
            if (t < 0.24 || t >= 0.92) return 'Baga Beach Road';
            if (t < 0.45) return 'Fort Aguada Bend';
            if (t < 0.72) return 'Fontainhas Quarter';
            return 'Calangute Cove';
          }
    });
    this.roads.push(loopRoad);

    // Cache 70-point closed polygon for accurate non-circular point-in-polygon terrain & boundary checks
    this.loopPoly = [];
    for (let i = 0; i < 70; i++) {
      const p = loopCurve.getPointAt(i / 70);
      this.loopPoly.push({ x: p.x, z: p.z });
    }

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
      return best;
    };

    if (isGhats) {
      this.plazaCenter = new THREE.Vector3(-12, 4.75, 4);
      const sW = pickLoop(-121, 6);
      const sE = pickLoop(66, -12);
      const sN = pickLoop(-44, -52);
      const sS = pickLoop(-26, 46);
      this.junctionSamples = [sW, sE, sN, sS];
      this.junctionPoints = [sW.point, sE.point, sN.point, sS.point].map((p) => p.clone());

      // East-West Ghats Cross Pass connecting Miramar Straight to East Hairpin Switchback
      const crossCurve = new THREE.CatmullRomCurve3(
        [sW.point.clone(), new THREE.Vector3(-66, 3.2, 5), this.plazaCenter, new THREE.Vector3(28, 5.4, -4), sE.point.clone()],
        false,
        'catmullrom',
        0.4
      );
      this.roads.push(
        this._sampleCurve({
          id: 'chapora-ridge',
          closed: false,
          curve: crossCurve,
          width: 8.8,
          surface: 'asphalt',
          count: 84,
          nameForT: () => 'Ghats Express Shortcut'
        })
      );

      // North-South Cobblestone Spice Link across Mapusa Plaza
      const linkCurve = new THREE.CatmullRomCurve3(
        [sN.point.clone(), new THREE.Vector3(-24, 3.6, -24), this.plazaCenter, new THREE.Vector3(-18, 4.6, 26), sS.point.clone()],
        false,
        'catmullrom',
        0.4
      );
      this.roads.push(
        this._sampleCurve({
          id: 'anjuna-market',
          closed: false,
          curve: linkCurve,
          width: 7.8,
          surface: 'cobble',
          count: 68,
          nameForT: () => 'Mapusa Spice Link'
        })
      );
    } else {
      this.plazaCenter = new THREE.Vector3(2, 5.05, 4);
      const sW = pickLoop(-100, 2);
      const sE = pickLoop(104, 12);
      const sN = pickLoop(12, -103);
      const sS = pickLoop(-12, 118);
      const sSW1 = pickLoop(-94, 52);
      const sSW2 = pickLoop(-52, 104);

      this.junctionSamples = [sW, sE, sN, sS];
      this.junctionPoints = [sW.point, sE.point, sN.point, sS.point, sSW1.point, sSW2.point].map((p) => p.clone());

      const ridgeCurve = new THREE.CatmullRomCurve3(
        [sW.point.clone(), new THREE.Vector3(-56, 3.55, 3), this.plazaCenter, new THREE.Vector3(54, 4.65, 9), sE.point.clone()],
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
        [sN.point.clone(), new THREE.Vector3(8, 3.4, -52), this.plazaCenter, new THREE.Vector3(-4, 4.1, 58), sS.point.clone()],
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
        [sSW1.point.clone(), new THREE.Vector3(-74, 2.05, 68), sSW2.point.clone()],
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
    }

    for (const r of this.roads) {
      for (const s of r.samples) this.allRoadSamples.push(s);
    }

    const step = isGhats ? 5 : 4;
    for (let i = 0; i < loopRoad.samples.length; i += step) {
      const s = loopRoad.samples[i];
      const outDir = this._outwardNormal(s);
      const wave = Math.sin(Math.atan2(s.point.z, s.point.x) * 5.0) * 3.8;
      this.coastlineContour.push({
        x: s.point.x + outDir.x * (22 + wave),
        z: s.point.z + outDir.z * (22 + wave)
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

  /**
   * Multi-layered Normal-Mapped Arabian Sea Shader:
   * - Dual scrolling procedural normal maps for sparkling coastal swells
   * - Fresnel golden sunset reflection + sharp HDR sun-glint specular path
   * - Animated white shoreline surf foam lapping along Goa's sandy coastline
   */
  _buildOceanShader() {
    const geo = new THREE.PlaneGeometry(960, 960, 72, 72);
    geo.rotateX(-Math.PI / 2);

    const waterNormal = this.textures.getWaterNormalMap();
    this.oceanMat = new THREE.ShaderMaterial({
      uniforms: {
        uTime: { value: 0 },
        uSunDir: { value: this.sunDirection.clone() },
        uNormalMap: { value: waterNormal },
        uFogColor: { value: new THREE.Color(0xea9868) },
        uFogDensity: { value: 0.0023 },
        uDeepWater: { value: new THREE.Color(0.03, 0.25, 0.38) },
        uShallowWater: { value: new THREE.Color(0.08, 0.58, 0.60) },
        uSkyReflLow: { value: new THREE.Color(0.95, 0.58, 0.35) },
        uSkyReflHigh: { value: new THREE.Color(0.24, 0.32, 0.54) },
        uSpecCol: { value: new THREE.Color(1.0, 0.78, 0.45) },
        uFoamCol: { value: new THREE.Color(0.98, 0.96, 0.92) }
      },
      vertexShader: `
        uniform float uTime;
        varying vec3 vWorldPos;
        void main() {
          vec3 p = position;
          float w1 = sin(p.x * 0.055 + uTime * 1.45) * 0.18;
          float w2 = cos(p.z * 0.048 - uTime * 1.15) * 0.16;
          p.y += w1 + w2;
          vec4 wp = modelMatrix * vec4(p, 1.0);
          vWorldPos = wp.xyz;
          gl_Position = projectionMatrix * viewMatrix * wp;
        }
      `,
      fragmentShader: `
        uniform float uTime;
        uniform vec3 uSunDir;
        uniform sampler2D uNormalMap;
        uniform vec3 uFogColor;
        uniform float uFogDensity;
        uniform vec3 uDeepWater;
        uniform vec3 uShallowWater;
        uniform vec3 uSkyReflLow;
        uniform vec3 uSkyReflHigh;
        uniform vec3 uSpecCol;
        uniform vec3 uFoamCol;
        varying vec3 vWorldPos;

        void main() {
          vec2 uv1 = vWorldPos.xz * 0.028 + vec2(uTime * 0.032, uTime * 0.018);
          vec2 uv2 = vWorldPos.xz * 0.056 + vec2(-uTime * 0.024, uTime * 0.029);

          vec3 n1 = texture2D(uNormalMap, uv1).rgb * 2.0 - 1.0;
          vec3 n2 = texture2D(uNormalMap, uv2).rgb * 2.0 - 1.0;
          vec3 N = normalize(vec3((n1.x + n2.x) * 0.55, 2.2, (n1.y + n2.y) * 0.55));

          vec3 V = normalize(cameraPosition - vWorldPos);
          vec3 L = normalize(uSunDir);
          vec3 R = reflect(-V, N);

          float ndv = max(dot(N, V), 0.0);
          float fresnel = pow(1.0 - ndv, 3.6);

          float angle = atan(vWorldPos.z, vWorldPos.x);
          float islandR = 124.0 + sin(angle * 2.0 + 0.6) * 10.0 + sin(angle * 5.0) * 4.5;
          float shoreDist = length(vWorldPos.xz) - islandR;

          vec3 baseWater = mix(uShallowWater, uDeepWater, smoothstep(0.0, 48.0, shoreDist));
          vec3 skyRefl = mix(uSkyReflLow, uSkyReflHigh, clamp(R.y * 1.4, 0.0, 1.0));
          vec3 col = mix(baseWater, skyRefl, clamp(fresnel * 0.85 + 0.12, 0.0, 0.92));

          float specBroad = pow(max(dot(R, L), 0.0), 26.0) * 0.65;
          float specSharp = pow(max(dot(R, L), 0.0), 140.0) * 2.4;
          col += uSpecCol * (specBroad + specSharp);

          float foamBand = 1.0 - smoothstep(-2.0, 11.5, shoreDist);
          float surfCrest = sin(shoreDist * 1.35 - uTime * 3.1 + sin(angle * 16.0) * 1.5);
          float foamLine = smoothstep(0.32, 0.88, surfCrest) * foamBand;
          float innerFoam = (1.0 - smoothstep(-1.5, 2.8, shoreDist)) * 0.85;
          float foam = clamp(max(foamLine * 0.78, innerFoam), 0.0, 1.0);
          col = mix(col, uFoamCol, foam);

          float dist = length(cameraPosition - vWorldPos);
          float fogFactor = 1.0 - exp(-pow(dist * uFogDensity, 2.0));
          col = mix(col, uFogColor, clamp(fogFactor, 0.0, 1.0));

          gl_FragColor = vec4(col, 1.0);
        }
      `
    });

    this.oceanMesh = new THREE.Mesh(geo, this.oceanMat);
    this.oceanMesh.position.y = -0.32;
    this.group.add(this.oceanMesh);
  }

  _buildIslandTerrain() {
    const geo = new THREE.PlaneGeometry(340, 340, 74, 74);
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
      new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.92, flatShading: false })
    );
    mesh.receiveShadow = true;
    this.group.add(mesh);
  }

  _isInsideLoop(x, z) {
    const poly = this.loopPoly;
    if (!poly || poly.length < 3) return false;
    let inside = false;
    for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) {
      const xi = poly[i].x, zi = poly[i].z;
      const xj = poly[j].x, zj = poly[j].z;
      const intersect = (zi > z) !== (zj > z) && x < ((xj - xi) * (z - zi)) / (zj - zi + 1e-7) + xi;
      if (intersect) inside = !inside;
    }
    return inside;
  }

  _computeTerrain(x, z) {
    const loopNear = this._sampleSpecificRoad(this.roads[0], x, z);
    const anyNear = this.sampleRoadXY(x, z);
    const isInside = this._isInsideLoop(x, z);

    let baseY;
    if (isInside) {
      const inland = Math.max(0, loopNear.dist - 10);
      baseY =
        loopNear.point.y +
        Math.min(this.mapId === 'ghats' ? 11.5 : 9.2, inland * 0.125) +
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

  _buildAllRoadsCurbsAndCrosswalks() {
    const sidewalkMat = this.sidewalkMat;
    const gutterMat = new THREE.MeshStandardMaterial({ color: 0x5b5d64, roughness: 0.86, metalness: 0.05 });

    for (let rIdx = 0; rIdx < this.roads.length; rIdx++) {
      const road = this.roads[rIdx];
      const samples = road.samples;
      const count = samples.length;
      // Keep main coastal loop (rIdx 0) highest so side roads merge flush without overhanging
      const yBias = (this.roads.length - 1 - rIdx) * 0.008;

      const buildRibbon = (halfW, yOff, mat, uvScale = 14, trimEnds = 0) => {
        const positions = [];
        const uvs = [];
        const indices = [];
        const startI = road.closed ? 0 : trimEnds;
        const limit = road.closed ? count : Math.max(startI + 1, count - 1 - trimEnds);
        let accumDist = 0;
        let vCount = 0;

        for (let i = startI; i <= limit; i++) {
          const s = samples[i % count];
          if (i > startI) {
            const prev = samples[(i - 1) % count];
            accumDist += prev.point.distanceTo(s.point);
          }
          const lx = s.point.x - s.right.x * halfW;
          const lz = s.point.z - s.right.z * halfW;
          const rx = s.point.x + s.right.x * halfW;
          const rz = s.point.z + s.right.z * halfW;
          // Smoothly taper non-closed side-road tips into the main coastal road apron
          let endDip = 0;
          if (!road.closed) {
            const dEnd = Math.min(i, count - 1 - i);
            if (dEnd < 3) endDip = -0.022 * (1 - dEnd / 3);
          }
          const y = s.point.y + yOff + yBias + endDip;

          positions.push(lx, y, lz, rx, y, rz);
          const vCoord = accumDist / uvScale;
          uvs.push(0, vCoord, 1, vCoord);

          if (i < limit) {
            const b = vCount * 2;
            indices.push(b, b + 1, b + 2, b + 1, b + 3, b + 2);
          }
          vCount++;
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

      // Textured coastal paver sidewalks + subtle concrete drainage shoulder gutter + clean asphalt
      buildRibbon(road.width * 0.5 + 2.35, rIdx === 0 ? -0.035 : -0.095, sidewalkMat, 8, rIdx === 0 ? 0 : 2);
      if (rIdx === 0) {
        buildRibbon(road.width * 0.5 + 0.42, 0.008, gutterMat, 12, 0);
      }
      buildRibbon(road.width * 0.5, 0.035, road.surface === 'cobble' ? this.cobbleMat : this.asphaltMat, 15, 0);
    }

    // Raised concrete coastal curbs (instanced along outer loop, clear at junctions)
    const loopSamples = this.roads[0].samples;
    const curbGeo = new THREE.BoxGeometry(0.36, 0.2, 2.6);
    const curbMat = new THREE.MeshStandardMaterial({ roughness: 0.78, metalness: 0.04 });
    const curbMesh = new THREE.InstancedMesh(curbGeo, curbMat, loopSamples.length * 2);
    const cLight = new THREE.Color(0xf6ead8);
    const cStripe = new THREE.Color(0xd95843);
    const dummy = new THREE.Object3D();

    let cIdx = 0;
    const edgeOff = this.roads[0].width * 0.5 + 0.18;
    for (let i = 0; i < loopSamples.length; i++) {
      const s = loopSamples[i];
      const yaw = Math.atan2(s.tangent.x, s.tangent.z);
      const col = i % 2 === 0 ? cLight : cStripe;
      for (const side of [-1, 1]) {
        const cx = s.point.x + s.right.x * edgeOff * side;
        const cz = s.point.z + s.right.z * edgeOff * side;
        const nearJ = this.junctionPoints.some((jp) => Math.hypot(cx - jp.x, cz - jp.z) < 9.5);
        if (nearJ) {
          dummy.scale.set(0, 0, 0);
        } else {
          dummy.position.set(cx, s.point.y + 0.08, cz);
          dummy.rotation.set(0, yaw, 0);
          dummy.scale.set(1, 1, 1);
        }
        dummy.updateMatrix();
        curbMesh.setMatrixAt(cIdx, dummy.matrix);
        curbMesh.setColorAt(cIdx, col);
        cIdx++;
      }
    }
    curbMesh.instanceMatrix.needsUpdate = true;
    if (curbMesh.instanceColor) curbMesh.instanceColor.needsUpdate = true;
    curbMesh.receiveShadow = true;
    this.group.add(curbMesh);

    // Painted Zebra Crosswalks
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
      cw.position.set(s.point.x, s.point.y + 0.082, s.point.z);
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

    // Junction aprons + Konkani/English road signs
    const apronGeo = new THREE.CylinderGeometry(7.2, 7.2, 0.08, 16);
    const poleMat = new THREE.MeshStandardMaterial({ color: 0x323640, metalness: 0.5, roughness: 0.45 });

    this.junctionSamples.forEach((s, idx) => {
      const jp = s.point;
      const apron = new THREE.Mesh(apronGeo, this.asphaltMat);
      apron.position.set(jp.x, jp.y + 0.015, jp.z);
      apron.receiveShadow = true;
      this.group.add(apron);

      const out = this._outwardNormal(s);
      const px = jp.x + out.x * (s.width * 0.5 + 3.6);
      const pz = jp.z + out.z * (s.width * 0.5 + 3.6);
      if (this._tooCloseToRoad(px, pz, 2.4)) return;
      const post = new THREE.Group();
      post.position.set(px, jp.y, pz);
      post.rotation.y = Math.atan2(-out.x, -out.z);
      const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.09, 0.11, 3.6, 8), poleMat);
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

  /**
   * Functional 3-Light Traffic Signals (Red / Amber / Green emissive lenses)
   * placed at Panaji Sun Square & major coastal junctions!
   */
  _buildTrafficSignals() {
    const steelMat = new THREE.MeshStandardMaterial({ color: 0x262a34, metalness: 0.65, roughness: 0.35 });
    const hoodMat = new THREE.MeshStandardMaterial({ color: 0x181b22, metalness: 0.4, roughness: 0.5 });

    const createSignalAt = (x, y, z, faceDirX, faceDirZ, phaseOffset) => {
      const g = new THREE.Group();
      g.position.set(x, y, z);
      g.rotation.y = Math.atan2(faceDirX, faceDirZ);

      // Vertical steel pole + overhead cantilever arm
      const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.15, 5.4, 10), steelMat);
      pole.position.y = 2.7;
      pole.castShadow = true;
      const arm = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.09, 3.4, 8), steelMat);
      arm.rotation.z = Math.PI / 2;
      arm.position.set(-1.55, 5.2, 0);
      g.add(pole, arm);

      // Visored 3-lens signal housing facing oncoming traffic (+Z in local coords)
      const box = new THREE.Mesh(new THREE.BoxGeometry(0.56, 1.48, 0.38), hoodMat);
      box.position.set(-2.6, 4.95, 0);
      g.add(box);

      const lensGeo = new THREE.CircleGeometry(0.16, 12);
      const redMat = new THREE.MeshBasicMaterial({ color: new THREE.Color(0.25, 0.04, 0.04) });
      const amberMat = new THREE.MeshBasicMaterial({ color: new THREE.Color(0.24, 0.16, 0.02) });
      const greenMat = new THREE.MeshBasicMaterial({ color: new THREE.Color(0.03, 0.24, 0.08) });

      const lenses = [
        { y: 5.38, mat: redMat },
        { y: 4.95, mat: amberMat },
        { y: 4.52, mat: greenMat }
      ];
      for (const l of lenses) {
        const m = new THREE.Mesh(lensGeo, l.mat);
        m.position.set(-2.6, l.y, 0.2);
        const visor = new THREE.Mesh(
          new THREE.CylinderGeometry(0.18, 0.18, 0.22, 10, 1, true, -Math.PI * 0.5, Math.PI),
          hoodMat
        );
        visor.rotation.x = Math.PI / 2;
        visor.rotation.z = Math.PI;
        visor.position.set(-2.6, l.y + 0.02, 0.28);
        g.add(m, visor);
      }

      this.group.add(g);

      // Stop line sits slightly upstream of the signal pole
      this.trafficSignals.push({
        x: x - faceDirX * 2.5,
        z: z - faceDirZ * 2.5,
        dirX: faceDirX,
        dirZ: faceDirZ,
        phaseOffset,
        redMat,
        amberMat,
        greenMat,
        state: 'green'
      });
    };

    // Place signals at the 4 major coastal highway T-junctions
    this.junctionSamples.forEach((s, idx) => {
      const out = this._outwardNormal(s);
      const px = s.point.x + out.x * (s.width * 0.5 + 1.2) - s.tangent.x * 7.5;
      const pz = s.point.z + out.z * (s.width * 0.5 + 1.2) - s.tangent.z * 7.5;
      createSignalAt(px, s.point.y, pz, -s.tangent.x, -s.tangent.z, idx * 4.5);
    });

    // Place 2 signals guarding Panaji Sun Square approaches (West & East)
    createSignalAt(this.plazaCenter.x - 13.5, this.plazaCenter.y, this.plazaCenter.z + 5.2, -1, 0, 2.0);
    createSignalAt(this.plazaCenter.x + 13.5, this.plazaCenter.y, this.plazaCenter.z - 5.2, 1, 0, 10.0);
  }

  /**
   * Returns 'red' | 'amber' | 'green' | null for the closest traffic signal ahead of a vehicle.
   */
  getSignalAhead(x, z, fwdX, fwdZ) {
    for (let i = 0; i < this.trafficSignals.length; i++) {
      const sig = this.trafficSignals[i];
      // Signal faces oncoming traffic: dot(vehicleFwd, signalFaceDir) < -0.55
      const facing = fwdX * sig.dirX + fwdZ * sig.dirZ;
      if (facing > -0.55) continue;

      const dx = sig.x - x;
      const dz = sig.z - z;
      const forwardDist = dx * fwdX + dz * fwdZ;
      const lateralDist = Math.abs(-dx * fwdZ + dz * fwdX);
      if (forwardDist > 1.5 && forwardDist < 17.5 && lateralDist < 6.8) {
        return { state: sig.state, dist: forwardDist };
      }
    }
    return null;
  }

  _updateTrafficSignals(elapsed) {
    // 17-second cycle: Green (8s) -> Amber (2.5s) -> Red (6.5s)
    const cycle = 17.0;
    for (let i = 0; i < this.trafficSignals.length; i++) {
      const sig = this.trafficSignals[i];
      const t = (elapsed + sig.phaseOffset) % cycle;
      let state = 'green';
      if (t >= 8.0 && t < 10.5) state = 'amber';
      else if (t >= 10.5) state = 'red';

      if (sig.state !== state) {
        sig.state = state;
        // HDR color values > 1.0 trigger crisp UnrealBloomPass halo on active lens!
        sig.redMat.color.setRGB(state === 'red' ? 2.6 : 0.22, state === 'red' ? 0.16 : 0.04, state === 'red' ? 0.14 : 0.04);
        sig.amberMat.color.setRGB(state === 'amber' ? 2.5 : 0.22, state === 'amber' ? 1.55 : 0.14, state === 'amber' ? 0.12 : 0.02);
        sig.greenMat.color.setRGB(state === 'green' ? 0.18 : 0.03, state === 'green' ? 2.4 : 0.22, state === 'green' ? 0.65 : 0.07);
      }
    }
  }

  _buildPanajiSquare() {
    const plaza = new THREE.Group();
    plaza.position.copy(this.plazaCenter);

    // Textured cobblestone rotary apron + outer white stone curb ring
    const floor = new THREE.Mesh(new THREE.CylinderGeometry(11.9, 12.2, 0.22, 32), this.cobbleMat);
    floor.position.y = -0.02;
    floor.receiveShadow = true;
    const outerRing = new THREE.Mesh(new THREE.TorusGeometry(11.8, 0.24, 8, 36), this.whiteTrimMat);
    outerRing.rotation.x = Math.PI / 2;
    outerRing.position.y = 0.09;
    plaza.add(floor, outerRing);

    // Lush central tropical roundabout garden island + low laterite stone parapet
    const islandWall = new THREE.Mesh(new THREE.CylinderGeometry(4.6, 4.9, 0.65, 24), this.lateriteMat);
    islandWall.position.y = 0.34;
    islandWall.castShadow = true;
    const islandGrass = new THREE.Mesh(
      new THREE.CylinderGeometry(4.35, 4.35, 0.14, 24),
      this.envMats.canopyLushMat
    );
    islandGrass.position.y = 0.68;
    const islandRim = new THREE.Mesh(new THREE.TorusGeometry(4.65, 0.14, 8, 28), this.whiteTrimMat);
    islandRim.rotation.x = Math.PI / 2;
    islandRim.position.y = 0.68;
    plaza.add(islandWall, islandGrass, islandRim);

    // Ornamental bougainvillea ring + 2-tier Goan colonial water fountain
    for (let i = 0; i < 8; i++) {
      const a = (i / 8) * Math.PI * 2;
      const bush = new THREE.Mesh(
        new THREE.DodecahedronGeometry(0.55, 1),
        i % 2 === 0 ? this.envMats.bougPinkMat : this.envMats.canopySunMat
      );
      bush.position.set(Math.cos(a) * 3.45, 0.96, Math.sin(a) * 3.45);
      plaza.add(bush);
    }

    const basin = new THREE.Mesh(new THREE.CylinderGeometry(2.4, 2.7, 0.72, 18), this.whiteTrimMat);
    basin.position.y = 0.96;
    const pool = new THREE.Mesh(
      new THREE.CylinderGeometry(2.15, 2.15, 0.16, 18),
      new THREE.MeshPhysicalMaterial({ color: 0x1ac7d4, roughness: 0.08, clearcoat: 1.0 })
    );
    pool.position.y = 1.28;
    const pillar = new THREE.Mesh(new THREE.CylinderGeometry(0.38, 0.62, 3.2, 12), this.whiteTrimMat);
    pillar.position.y = 2.6;
    const tierBowl = new THREE.Mesh(new THREE.CylinderGeometry(1.25, 0.55, 0.36, 14), this.whiteTrimMat);
    tierBowl.position.y = 3.2;
    const orb = new THREE.Mesh(new THREE.SphereGeometry(0.65, 14, 10), this.lampMat);
    orb.position.y = 4.55;
    plaza.add(basin, pool, pillar, tierBowl, orb);

    this.group.add(plaza);
    this.colliders.push({ x: this.plazaCenter.x, z: this.plazaCenter.z, r: 4.9 });
  }

  _buildGoaChapel() {
    const chapel = new THREE.Group();
    const isGhats = this.mapId === 'ghats';
    const cx = isGhats ? 22 : -24;
    const cz = isGhats ? 24 : -24;
    chapel.position.set(cx, this.getGroundHeight(cx, cz) - 0.25, cz);
    chapel.rotation.y = isGhats ? -Math.PI * 0.35 : Math.PI * 0.25;

    const blueTrim = new THREE.MeshStandardMaterial({ color: 0x2f6cb0, roughness: 0.65 });
    const wood = new THREE.MeshStandardMaterial({ color: 0x6b3e26, roughness: 0.82 });
    const gold = new THREE.MeshStandardMaterial({ color: 0xffd166, metalness: 0.8, roughness: 0.2 });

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
    const rose = new THREE.Mesh(new THREE.CircleGeometry(1.05, 16), this.windowMat);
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
    const isGhats = this.mapId === 'ghats';
    lh.position.set(isGhats ? -82 : -14, 1.5, isGhats ? 142 : 146);

    const baseRock = new THREE.Mesh(new THREE.DodecahedronGeometry(11.5, 1), this.lateriteMat);
    baseRock.scale.set(1.35, 0.55, 1.2);
    baseRock.position.y = 0.5;
    lh.add(baseRock);

    const fortWall = new THREE.Mesh(new THREE.CylinderGeometry(6.6, 7.2, 2.8, 12), this.lateriteMat);
    fortWall.position.y = 2.6;
    fortWall.castShadow = true;
    lh.add(fortWall);

    const coralMat = new THREE.MeshStandardMaterial({ color: 0xd6493d, roughness: 0.68 });
    [
      { rB: 3.4, rT: 2.95, h: 4.5, y: 5.2, m: this.whiteTrimMat },
      { rB: 2.95, rT: 2.55, h: 4.2, y: 9.5, m: coralMat },
      { rB: 2.55, rT: 2.2, h: 4.2, y: 13.7, m: this.whiteTrimMat },
      { rB: 2.2, rT: 1.9, h: 3.8, y: 17.7, m: coralMat }
    ].forEach((b) => {
      const seg = new THREE.Mesh(new THREE.CylinderGeometry(b.rT, b.rB, b.h, 14), b.m);
      seg.position.y = b.y;
      seg.castShadow = true;
      lh.add(seg);
    });

    const lantern = new THREE.Mesh(new THREE.CylinderGeometry(1.45, 1.45, 2.3, 14), this.lampMat);
    lantern.position.y = 21.2;
    const cap = new THREE.Mesh(new THREE.ConeGeometry(2.1, 2.2, 14), coralMat);
    cap.position.y = 23.4;
    lh.add(lantern, cap);

    const beamPivot = new THREE.Group();
    beamPivot.position.y = 21.3;
    const bGeo = new THREE.ConeGeometry(8.5, 48, 12, 1, true);
    bGeo.rotateX(Math.PI / 2);
    bGeo.translate(0, 0, 24);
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
    const wood = new THREE.MeshStandardMaterial({ color: 0x7c503a, roughness: 0.88 });
    const pier = new THREE.Group();
    const isGhats = this.mapId === 'ghats';
    pier.position.set(isGhats ? -153 : -134, 0.9, -18);
    const deck = new THREE.Mesh(new THREE.BoxGeometry(34, 0.45, 6.2), wood);
    deck.receiveShadow = true;
    pier.add(deck);

    const postGeo = new THREE.CylinderGeometry(0.24, 0.28, 3.6, 8);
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
    const hullMat = new THREE.MeshStandardMaterial({ color: 0xf7e7d4, roughness: 0.55 });
    boatSpots.forEach((sp, i) => {
      const boat = new THREE.Group();
      boat.position.set(sp.x, 0.1, sp.z);
      boat.rotation.y = sp.yaw;
      boat.add(new THREE.Mesh(new THREE.BoxGeometry(2.4, 0.9, 5.8), hullMat));
      const mast = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.1, 6.2, 6), wood);
      mast.position.set(0, 3.2, 0.2);
      boat.add(mast);

      const sGeo = new THREE.BufferGeometry();
      sGeo.setAttribute('position', new THREE.Float32BufferAttribute([0, 1.0, 0.1, 0, 6.1, 0.1, 0, 1.2, -2.6], 3));
      sGeo.computeVertexNormals();
      boat.add(
        new THREE.Mesh(
          sGeo,
          new THREE.MeshStandardMaterial({ color: sp.sail, side: THREE.DoubleSide, roughness: 0.6 })
        )
      );
      this.group.add(boat);
      this.boats.push({ mesh: boat, phase: i * 1.4 });
    });
  }

  _buildBeachShacks() {
    const isGhats = this.mapId === 'ghats';
    const spots = isGhats
      ? [
          { x: -136, z: 42, yaw: 1.55, accent: 0xff6b57, kind: 'shack' },
          { x: -135, z: 76, yaw: 1.48, accent: 0x24b8b5, kind: 'juice' },
          { x: -136, z: -46, yaw: 1.58, accent: 0xffc857, kind: 'shack' },
          { x: -135, z: -8, yaw: 1.54, accent: 0x2ec4b6, kind: 'coconut' }
        ]
      : [
          { x: -119, z: 54, yaw: 0.55, accent: 0xff6b57, kind: 'shack' },
          { x: -107, z: 82, yaw: 0.78, accent: 0x24b8b5, kind: 'juice' },
          { x: -120, z: -52, yaw: 0.15, accent: 0xffc857, kind: 'shack' },
          { x: -118, z: 12, yaw: 1.48, accent: 0xf4a261, kind: 'juice' },
          { x: -114, z: -26, yaw: 1.45, accent: 0x2ec4b6, kind: 'coconut' }
        ];

    spots.forEach((s, idx) => {
      if (this._tooCloseToRoad(s.x, s.z, 6.2)) return;
      let built;
      if (s.kind === 'juice') {
        built = createJuiceAndShakeShop(this.textures, this.envMats, idx);
      } else if (s.kind === 'coconut') {
        built = createCoconutWaterStall(this.textures, this.envMats);
      } else {
        built = createBeachShackRestaurant(this.textures, this.envMats, idx, s.accent);
      }
      built.position.set(s.x, Math.max(0.22, this.getGroundHeight(s.x, s.z) - 0.1), s.z);
      built.rotation.y = s.yaw;
      this.group.add(built);
      this.colliders.push({ x: s.x, z: s.z, r: s.kind === 'coconut' ? 2.6 : 4.8 });
    });
  }

  /**
   * Stage 4: Portuguese-Goan Beach Hotels & Boutique Resorts (with Turquoise Pools & Loungers!)
   */
  _buildHotelsAndResorts() {
    const isGhats = this.mapId === 'ghats';
    const plots = isGhats
      ? [
          { x: -72, z: -8, yaw: -1.45, style: 0 },
          { x: 56, z: 22, yaw: 2.4, style: 1 },
          { x: 70, z: -64, yaw: -2.2, style: 2 }
        ]
      : [
          { x: -64, z: 36, yaw: -1.42, style: 0 },  // Casa Aguada Beach Resort overlooking Baga Coast!
          { x: 64, z: 54, yaw: 2.28, style: 1 },    // Baga Palms Boutique Hotel
          { x: 58, z: -56, yaw: -2.45, style: 2 }   // Sunset Cove Resort near Calangute!
        ];

    for (const p of plots) {
      if (this._tooCloseToRoad(p.x, p.z, 11.5)) continue;
      const resort = createGoaBeachResort(this.textures, this.envMats, p.style);
      resort.position.set(p.x, this.getGroundHeight(p.x, p.z) - 0.25, p.z);
      resort.rotation.y = p.yaw;
      this.group.add(resort);
      this.colliders.push({ x: p.x, z: p.z, r: 9.2 });
    }
  }

  /**
   * Stage 2 & Beach Atmosphere:
   * - Dense Tropical Canopy Trees (Banyan / Mango / Gulmohar)
   * - Beach Umbrella & Sun Lounger Clusters + Wooden Beach Boardwalks
   * - Iconic Red-and-Bamboo Coastal Safety Fences along scenic ocean edges
   * - Instanced Roadside Tropical Bushes, Flowering Shrubs & Shoreline Rocks (60 FPS!)
   */
  _buildBeachAtmosphereAndVegetation() {
    const rng = createRng(44109);
    const loopSamples = this.roads[0].samples;

    // 1. Dense Tropical Canopy Trees (inland & village greenbelts for lush height/species variety!)
    for (let i = 2; i < loopSamples.length; i += 10) {
      const s = loopSamples[i];
      const inDir = this._outwardNormal(s).multiplyScalar(-1);
      const dist = s.width * 0.5 + 14.5 + rng() * 14.0;
      const tx = s.point.x + inDir.x * dist;
      const tz = s.point.z + inDir.z * dist;
      if (this._tooCloseToRoad(tx, tz, 6.5)) continue;
      if (this.colliders.some((c) => Math.hypot(tx - c.x, tz - c.z) < c.r + 4.5)) continue;

      const tree = createTropicalCanopyTree(rng, this.envMats, i % 30 === 2);
      tree.position.set(tx, this.getGroundHeight(tx, tz) - 0.2, tz);
      tree.rotation.y = rng() * Math.PI * 2;
      this.group.add(tree);
      this.colliders.push({ x: tx, z: tz, r: 1.1 });
    }

    // 2. Beach Umbrella & Sun Lounger Clusters + Wooden Beach Access Pathways along Ocean Side!
    const umbColors = [0x14b8a6, 0xf97316, 0xef4444, 0x3b82f6, 0xf59e0b];
    for (let i = 4; i < loopSamples.length; i += 18) {
      const s = loopSamples[i];
      const out = this._outwardNormal(s);
      const bx = s.point.x + out.x * (s.width * 0.5 + 11.5);
      const bz = s.point.z + out.z * (s.width * 0.5 + 11.5);
      const by = this.getGroundHeight(bx, bz);
      if (by < 0.15 || this._tooCloseToRoad(bx, bz, 7.5)) continue;
      if (this.colliders.some((c) => Math.hypot(bx - c.x, bz - c.z) < c.r + 4.0)) continue;

      const set = createBeachUmbrellaSet(umbColors[(i / 18) % umbColors.length | 0], this.envMats);
      set.position.set(bx, by - 0.05, bz);
      set.rotation.y = Math.atan2(out.x, out.z);
      this.group.add(set);

      // Wooden beach access boardwalk leading from coastal sidewalk toward the loungers!
      if (i % 36 === 4) {
        const bw = new THREE.Mesh(new THREE.BoxGeometry(1.85, 0.10, 6.2), this.envMats.woodMat);
        bw.position.set(
          s.point.x + out.x * (s.width * 0.5 + 5.6),
          Math.max(0.2, (s.point.y + by) * 0.5),
          s.point.z + out.z * (s.width * 0.5 + 5.6)
        );
        bw.rotation.y = Math.atan2(out.x, out.z);
        bw.receiveShadow = true;
        this.group.add(bw);
      }
    }

    // 3. Iconic Red-and-Bamboo Coastal Safety Railings along ocean-side scenic curves (Reference 1!)
    const fenceGeo = new THREE.BoxGeometry(0.14, 0.92, 3.2);
    const fenceMat = new THREE.MeshStandardMaterial({ color: 0xc93b2b, roughness: 0.78 });
    const fenceMatrices = [];
    const dummy = new THREE.Object3D();
    for (let i = 0; i < loopSamples.length; i += 2) {
      if ((i % 24) > 12) continue; // Scenic stretches with natural openings for beach access
      const s = loopSamples[i];
      const out = this._outwardNormal(s);
      const fx = s.point.x + out.x * (s.width * 0.5 + 2.55);
      const fz = s.point.z + out.z * (s.width * 0.5 + 2.55);
      if (this.junctionPoints.some((jp) => Math.hypot(fx - jp.x, fz - jp.z) < 12)) continue;
      if (this._tooCloseToRoad(fx, fz, 2.0)) continue;
      dummy.position.set(fx, s.point.y + 0.46, fz);
      dummy.rotation.set(0, Math.atan2(s.tangent.x, s.tangent.z), 0);
      dummy.scale.set(1, 1, 1);
      dummy.updateMatrix();
      fenceMatrices.push(dummy.matrix.clone());
    }
    if (fenceMatrices.length > 0) {
      const fInst = new THREE.InstancedMesh(fenceGeo, fenceMat, fenceMatrices.length);
      fenceMatrices.forEach((m, idx) => fInst.setMatrixAt(idx, m));
      fInst.instanceMatrix.needsUpdate = true;
      fInst.castShadow = true;
      this.group.add(fInst);
    }

    // 4. Instanced Tropical Roadside Bushes, Ferns & Flowering Bougainvillea Shrubs (60 FPS!)
    const bushGeo = new THREE.DodecahedronGeometry(0.85, 1);
    const bushMat = new THREE.MeshStandardMaterial({ roughness: 0.82 });
    const bushSpecs = [];
    const bushPalette = [
      new THREE.Color(0x2a7a34),
      new THREE.Color(0x3f963d),
      new THREE.Color(0x1f612d),
      new THREE.Color(0xe6297b),
      new THREE.Color(0xf59e0b)
    ];
    for (let i = 0; i < loopSamples.length; i += 2) {
      const s = loopSamples[i];
      const out = this._outwardNormal(s);
      for (const side of [-1, 1]) {
        if (rng() > 0.62) continue;
        const dist = s.width * 0.5 + 3.1 + rng() * 3.8;
        const bx = s.point.x + out.x * dist * side;
        const bz = s.point.z + out.z * dist * side;
        if (this._tooCloseToRoad(bx, bz, 2.7)) continue;
        const by = this.getGroundHeight(bx, bz);
        if (by < 0.2) continue;
        const sc = 0.55 + rng() * 0.78;
        dummy.position.set(bx, by + sc * 0.42, bz);
        dummy.rotation.set(rng() * 0.4, rng() * Math.PI * 2, rng() * 0.4);
        dummy.scale.set(sc * 1.25, sc * 0.82, sc * 1.25);
        dummy.updateMatrix();
        bushSpecs.push({
          mat: dummy.matrix.clone(),
          col: bushPalette[rng() > 0.82 ? (3 + Math.floor(rng() * 2)) : Math.floor(rng() * 3)]
        });
      }
    }
    if (bushSpecs.length > 0) {
      const bInst = new THREE.InstancedMesh(bushGeo, bushMat, bushSpecs.length);
      bushSpecs.forEach((b, idx) => {
        bInst.setMatrixAt(idx, b.mat);
        bInst.setColorAt(idx, b.col);
      });
      bInst.instanceMatrix.needsUpdate = true;
      if (bInst.instanceColor) bInst.instanceColor.needsUpdate = true;
      bInst.castShadow = true;
      this.group.add(bInst);
    }

    // 5. Instanced Coastal Laterite Shoreline Boulders & Rocks along Surf Edge (Reference 1!)
    const rockGeo = new THREE.DodecahedronGeometry(1.4, 1);
    const rockMat = new THREE.MeshStandardMaterial({ color: 0x5d4a42, roughness: 0.94, flatShading: true });
    const rockMats = [];
    for (let i = 0; i < this.coastlineContour.length; i += 2) {
      const pt = this.coastlineContour[i];
      for (let k = 0; k < 2; k++) {
        const rx = pt.x + (rng() - 0.5) * 6.5;
        const rz = pt.z + (rng() - 0.5) * 6.5;
        const sc = 0.65 + rng() * 1.35;
        dummy.position.set(rx, -0.15 + sc * 0.25, rz);
        dummy.rotation.set(rng(), rng() * Math.PI, rng());
        dummy.scale.set(sc * 1.3, sc * 0.72, sc * 1.1);
        dummy.updateMatrix();
        rockMats.push(dummy.matrix.clone());
      }
    }
    if (rockMats.length > 0) {
      const rInst = new THREE.InstancedMesh(rockGeo, rockMat, rockMats.length);
      rockMats.forEach((m, idx) => rInst.setMatrixAt(idx, m));
      rInst.instanceMatrix.needsUpdate = true;
      this.group.add(rInst);
    }
  }

  /**
   * Stage 6: Roadside Street Furniture (Colonial Streetlights, Goa Bus Stops, Benches & Dustbins)
   * Placed strictly outside driving lanes & crosswalks!
   */
  _buildStreetFurniture() {
    const loopSamples = this.roads[0].samples;

    // 1. Curved Colonial Coastal Streetlights along outer highway
    for (let i = 5; i < loopSamples.length; i += 12) {
      const s = loopSamples[i];
      const inDir = this._outwardNormal(s).multiplyScalar(-1);
      const lx = s.point.x + inDir.x * (s.width * 0.5 + 1.85);
      const lz = s.point.z + inDir.z * (s.width * 0.5 + 1.85);
      if (this.junctionPoints.some((jp) => Math.hypot(lx - jp.x, lz - jp.z) < 11)) continue;
      if (this._tooCloseToRoad(lx, lz, 1.5)) continue;

      const lamp = createColonialStreetlight(this.envMats);
      lamp.position.set(lx, s.point.y, lz);
      // Aim curved arm inward over the coastal roadway
      lamp.rotation.y = Math.atan2(-inDir.z, -inDir.x);
      this.group.add(lamp);
    }

    // 2. Covered Goa Public Bus Stops (3 scenic stops along the coastal route)
    for (const idx of [24, 118, 194]) {
      const s = loopSamples[idx % loopSamples.length];
      const inDir = this._outwardNormal(s).multiplyScalar(-1);
      const bx = s.point.x + inDir.x * (s.width * 0.5 + 3.4);
      const bz = s.point.z + inDir.z * (s.width * 0.5 + 3.4);
      if (this._tooCloseToRoad(bx, bz, 2.5)) continue;
      if (this.colliders.some((c) => Math.hypot(bx - c.x, bz - c.z) < c.r + 3.5)) continue;

      const stop = createGoaBusStop(this.textures, this.envMats);
      stop.position.set(bx, s.point.y, bz);
      stop.rotation.y = Math.atan2(-inDir.x, -inDir.z);
      this.group.add(stop);
      this.colliders.push({ x: bx, z: bz, r: 2.2 });
    }

    // 3. Roadside Timber Benches & Coastal Dustbins on scenic ocean-side sidewalk bays
    for (let i = 16; i < loopSamples.length; i += 34) {
      const s = loopSamples[i];
      const out = this._outwardNormal(s);
      const bx = s.point.x + out.x * (s.width * 0.5 + 2.8);
      const bz = s.point.z + out.z * (s.width * 0.5 + 2.8);
      if (this.junctionPoints.some((jp) => Math.hypot(bx - jp.x, bz - jp.z) < 12)) continue;
      if (this._tooCloseToRoad(bx, bz, 2.1)) continue;

      const bench = createRoadsideBenchAndBin(this.envMats);
      bench.position.set(bx, s.point.y, bz);
      bench.rotation.y = Math.atan2(-out.x, -out.z);
      this.group.add(bench);
    }
  }

  _buildAnjunaMarket() {
    const road = this.roads.find((r) => r.id === 'anjuna-market');
    if (!road) return;
    const wood = new THREE.MeshStandardMaterial({ color: 0x7a4e37, roughness: 0.88 });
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
          roughness: 0.72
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

    // 1. Upgraded Curved Coconut Palm Trees with Layered Feathered Frond Clusters
    for (let i = 0; i < loopSamples.length; i += 4) {
      const s = loopSamples[i];
      const out = this._outwardNormal(s);
      const side = i % 8 === 0 ? 1 : -1;
      const dist = s.width * 0.5 + 4.4 + rng() * 5.8;
      const px = s.point.x + out.x * dist * side;
      const pz = s.point.z + out.z * dist * side;
      if (this._tooCloseToRoad(px, pz, 3.2)) continue;

      const palm = this._createFeatheredPalm(rng);
      palm.root.position.set(px, Math.max(0.15, this.getGroundHeight(px, pz) - 0.15), pz);
      palm.root.rotation.y = rng() * Math.PI * 2;
      this.group.add(palm.root);
      this.palms.push({ mesh: palm.crown, trunk: palm.root, phase: rng() * Math.PI * 2 });
      this.colliders.push({ x: px, z: pz, r: 0.75 });
    }

    // 2. Deep-Relief Goan Laterite Stone Compound Walls
    for (let i = 6; i < loopSamples.length; i += 14) {
      const s = loopSamples[i];
      const inDir = this._outwardNormal(s).multiplyScalar(-1);
      const wx = s.point.x + inDir.x * (s.width * 0.5 + 3.2);
      const wz = s.point.z + inDir.z * (s.width * 0.5 + 3.2);
      if (this.junctionPoints.some((jp) => Math.hypot(wx - jp.x, wz - jp.z) < 11)) continue;
      if (this._tooCloseToRoad(wx, wz, 2.2)) continue;

      const wall = new THREE.Mesh(new THREE.BoxGeometry(0.55, 1.38, 7.2), this.lateriteMat);
      wall.position.set(wx, s.point.y + 0.64, wz);
      wall.rotation.y = Math.atan2(s.tangent.x, s.tangent.z);
      wall.castShadow = true;
      wall.receiveShadow = true;
      this.group.add(wall);
    }

    // 3. Detailed Fontainhas Colonial Villas (balconies, shutters, glowing windows) & Goan Shops
    let shopIdx = 0;
    for (let i = 3; i < loopSamples.length; i += 8) {
      const s = loopSamples[i];
      const inDir = this._outwardNormal(s).multiplyScalar(-1);
      const isShop = i % 16 === 3;
      const dist = s.width * 0.5 + (isShop ? 9.4 : 11.2) + rng() * 3.0;
      const vx = s.point.x + inDir.x * dist;
      const vz = s.point.z + inDir.z * dist;
      if (this._tooCloseToRoad(vx, vz, 7.2)) continue;

      const b = isShop ? this._createGoanShop(shopIdx++) : this._createFontainhasVilla(rng, false);
      b.position.set(vx, this.getGroundHeight(vx, vz) - 0.25, vz);
      b.rotation.y = Math.atan2(-inDir.x, -inDir.z);
      this.group.add(b);
      this.colliders.push({ x: vx, z: vz, r: 5.0 });
    }

    // 4. Hilltop Fontainhas villas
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

  /**
   * Upgraded Realistic Curved Coconut Palm (Ringed Bark + Alpha-Cutout Feathered Fronds!)
   */
  _createFeatheredPalm(rng) {
    return createRealisticCoconutPalm(rng, this.envMats);
  }

  _createFontainhasVilla(rng, tall) {
    return createFontainhasResidence(rng, this.envMats, tall);
  }

  /**
   * Stage 3: Individually Architected Coastal Shops (rotates cleanly across Juice & Shake Pavilions,
   * Ice Cream & Gelato Parlors, Coconut Water Stalls, and Beach Shack Restaurants — ZERO generic boxes!)
   */
  _createGoanShop(idx) {
    const kind = idx % 4;
    if (kind === 0) return createJuiceAndShakeShop(this.textures, this.envMats, idx);
    if (kind === 1) return createIceCreamShop(this.textures, this.envMats);
    if (kind === 2) return createCoconutWaterStall(this.textures, this.envMats);
    return createBeachShackRestaurant(this.textures, this.envMats, idx, 0x24b8b5);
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
    // Test a probe 4m to the right vs left of the road to find true outward sea-facing direction even on hairpin curves!
    const px = sample.point.x + sample.right.x * 4.0;
    const pz = sample.point.z + sample.right.z * 4.0;
    const rightIsInside = this._isInsideLoop(px, pz);
    return sample.right.clone().multiplyScalar(rightIsInside ? -1 : 1);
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
    if (!this._isInsideLoop(position.x, position.z) && loopNear.dist > 21) {
      const pull = (loopNear.dist - 21) / loopNear.dist;
      position.x -= (position.x - loopNear.point.x) * pull;
      position.z -= (position.z - loopNear.point.z) * pull;
      hit = true;
    }

    return { hit, roadInfo: this.sampleRoadXY(position.x, position.z) };
  }

  dispose() {
    if (this.group && this.scene) {
      this.scene.remove(this.group);
    }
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

  setFogDensity(density) {
    if (this.oceanMat && this.oceanMat.uniforms && this.oceanMat.uniforms.uFogDensity) {
      this.oceanMat.uniforms.uFogDensity.value = density;
    }
  }

  /**
   * Synchronizes ocean shader palette, villa window glow, shack string lights & fog
   * across Day, Golden Hour, and Night modes!
   */
  setTimeOfDay(mode, sunDirection, fogColor, fogDensity) {
    if (sunDirection) this.sunDirection.copy(sunDirection);
    if (this.oceanMat && this.oceanMat.uniforms) {
      const u = this.oceanMat.uniforms;
      u.uSunDir.value.copy(this.sunDirection);
      if (fogColor) u.uFogColor.value.copy(fogColor);
      if (typeof fogDensity === 'number') u.uFogDensity.value = fogDensity;

      if (mode === 'day') {
        u.uDeepWater.value.setRGB(0.02, 0.34, 0.56);
        u.uShallowWater.value.setRGB(0.08, 0.72, 0.76);
        u.uSkyReflLow.value.setRGB(0.68, 0.88, 0.98);
        u.uSkyReflHigh.value.setRGB(0.16, 0.52, 0.88);
        u.uSpecCol.value.setRGB(1.0, 0.98, 0.92);
        u.uFoamCol.value.setRGB(0.99, 0.99, 1.0);
      } else if (mode === 'night') {
        u.uDeepWater.value.setRGB(0.01, 0.05, 0.12);
        u.uShallowWater.value.setRGB(0.03, 0.14, 0.24);
        u.uSkyReflLow.value.setRGB(0.12, 0.19, 0.36);
        u.uSkyReflHigh.value.setRGB(0.03, 0.06, 0.15);
        u.uSpecCol.value.setRGB(0.75, 0.86, 1.0);
        u.uFoamCol.value.setRGB(0.42, 0.52, 0.68);
      } else {
        u.uDeepWater.value.setRGB(0.03, 0.25, 0.38);
        u.uShallowWater.value.setRGB(0.08, 0.58, 0.60);
        u.uSkyReflLow.value.setRGB(0.95, 0.58, 0.35);
        u.uSkyReflHigh.value.setRGB(0.24, 0.32, 0.54);
        u.uSpecCol.value.setRGB(1.0, 0.78, 0.45);
        u.uFoamCol.value.setRGB(0.98, 0.96, 0.92);
      }
    }

    // Brighten warm villa windows & shack bulbs at Night, soften in bright tropical Day
    if (this.windowMat) {
      this.windowMat.emissiveIntensity = mode === 'night' ? 2.4 : mode === 'day' ? 0.18 : 1.25;
    }
    if (this.lampMat) {
      if (mode === 'night') this.lampMat.color.setRGB(2.6, 2.0, 1.1);
      else if (mode === 'day') this.lampMat.color.setRGB(0.95, 0.9, 0.78);
      else this.lampMat.color.setRGB(1.7, 1.45, 0.95);
    }
  }

  update(elapsed) {
    if (this.oceanMat) {
      this.oceanMat.uniforms.uTime.value = elapsed;
    }
    this._updateTrafficSignals(elapsed);

    for (let i = 0; i < this.palms.length; i++) {
      const p = this.palms[i];
      p.mesh.rotation.z = Math.sin(elapsed * 1.45 + p.phase) * 0.065;
      p.mesh.rotation.x = Math.cos(elapsed * 1.15 + p.phase) * 0.045;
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
