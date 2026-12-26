import * as THREE from 'three';
import { PALETTE, QUALITY_PRESETS } from './config.js';

/**
 * Goa Ride Three.js Engine:
 * Bright tropical golden-hour Goa sky shader, warm sun with dynamic shadows,
 * coastal clouds, and Low / High quality presets targeting smooth 60 FPS on mobile.
 */
export class GoaEngine {
  constructor(canvas, initialQuality = 'high') {
    this.canvas = canvas;
    this.quality = QUALITY_PRESETS[initialQuality] ? initialQuality : 'high';
    const preset = QUALITY_PRESETS[this.quality];

    this.scene = new THREE.Scene();
    this.scene.fog = new THREE.Fog(PALETTE.fogColor, preset.fogNear, preset.fogFar);

    this.camera = new THREE.PerspectiveCamera(
      60,
      window.innerWidth / Math.max(1, window.innerHeight),
      0.15,
      620
    );

    this.renderer = new THREE.WebGLRenderer({
      canvas: this.canvas,
      antialias: this.quality === 'high',
      powerPreference: 'high-performance'
    });
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.12;
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    this.renderer.shadowMap.enabled = preset.shadows;
    this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;

    // Bright tropical golden-hour sunlight over the Arabian Sea
    this.sunDirection = new THREE.Vector3(-0.62, 0.34, -0.71).normalize();

    this._createSkyDome();
    this._createClouds();
    this._createLights(preset);

    this.applyQuality(this.quality);
    this.resize();
  }

  _createSkyDome() {
    const geo = new THREE.SphereGeometry(470, 22, 14);
    const mat = new THREE.ShaderMaterial({
      side: THREE.BackSide,
      depthWrite: false,
      fog: false,
      uniforms: {
        uZenith: { value: new THREE.Color(PALETTE.skyZenith) },
        uMid: { value: new THREE.Color(PALETTE.skyMid) },
        uHorizon: { value: new THREE.Color(PALETTE.skyHorizon) },
        uSunCore: { value: new THREE.Color(PALETTE.sunCore) },
        uSunGlow: { value: new THREE.Color(PALETTE.sunGlow) },
        uSunDir: { value: this.sunDirection.clone() }
      },
      vertexShader: `
        varying vec3 vDir;
        void main() {
          vDir = normalize(position);
          gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
        }
      `,
      fragmentShader: `
        uniform vec3 uZenith;
        uniform vec3 uMid;
        uniform vec3 uHorizon;
        uniform vec3 uSunCore;
        uniform vec3 uSunGlow;
        uniform vec3 uSunDir;
        varying vec3 vDir;

        void main() {
          vec3 d = normalize(vDir);
          float h = clamp(d.y, 0.0, 1.0);
          vec3 col = mix(uHorizon, uMid, smoothstep(0.0, 0.24, h));
          col = mix(col, uZenith, smoothstep(0.18, 0.78, h));
          if (d.y < 0.0) {
            col = mix(uHorizon, vec3(0.14, 0.45, 0.56), clamp(-d.y * 5.0, 0.0, 1.0));
          }
          float sd = max(dot(d, normalize(uSunDir)), 0.0);
          col += uSunGlow * (pow(sd, 6.0) * 0.38 + pow(sd, 48.0) * 0.65);
          col = mix(col, uSunCore, smoothstep(0.9968, 0.9983, sd));
          gl_FragColor = vec4(col, 1.0);
        }
      `
    });
    this.skyDome = new THREE.Mesh(geo, mat);
    this.scene.add(this.skyDome);
  }

  _createClouds() {
    this.cloudGroup = new THREE.Group();
    const cloudMat = new THREE.MeshStandardMaterial({
      color: 0xfff0d9,
      emissive: 0xffb37a,
      emissiveIntensity: 0.25,
      roughness: 1,
      flatShading: true
    });
    const puffGeo = new THREE.DodecahedronGeometry(8, 0);
    const seeds = [
      [-165, 76, -155, 1.4],
      [-55, 86, -185, 1.25],
      [70, 88, -160, 1.35],
      [165, 78, -60, 1.2],
      [130, 84, 130, 1.15],
      [-135, 76, 140, 1.3],
      [-190, 72, 20, 1.2]
    ];
    for (const [x, y, z, s] of seeds) {
      const c = new THREE.Group();
      c.position.set(x, y, z);
      c.scale.set(s * 1.45, s * 0.52, s);
      for (const [ox, oy, oz, sc] of [[0, 0, 0, 1], [-7, -1, 1.5, 0.78], [7, -1, -1, 0.82]]) {
        const m = new THREE.Mesh(puffGeo, cloudMat);
        m.position.set(ox, oy, oz);
        m.scale.setScalar(sc);
        c.add(m);
      }
      this.cloudGroup.add(c);
    }
    this.scene.add(this.cloudGroup);
  }

  _createLights(preset) {
    this.hemiLight = new THREE.HemisphereLight(0xffe1b8, 0x246078, 1.22);
    this.scene.add(this.hemiLight);

    this.sunLight = new THREE.DirectionalLight(0xffcb88, 2.55);
    this.sunLight.position.copy(this.sunDirection).multiplyScalar(140);
    this.sunLight.castShadow = preset.shadows;
    this.sunLight.shadow.mapSize.set(preset.shadowMapSize, preset.shadowMapSize);
    this.sunLight.shadow.camera.near = 25;
    this.sunLight.shadow.camera.far = 280;
    const b = 68;
    this.sunLight.shadow.camera.left = -b;
    this.sunLight.shadow.camera.right = b;
    this.sunLight.shadow.camera.top = b;
    this.sunLight.shadow.camera.bottom = -b;
    this.sunLight.shadow.bias = -0.0005;
    this.sunLight.shadow.normalBias = 0.04;

    this.sunTarget = new THREE.Object3D();
    this.scene.add(this.sunTarget);
    this.sunLight.target = this.sunTarget;
    this.scene.add(this.sunLight);

    this.fillLight = new THREE.DirectionalLight(0x63d6de, 0.55);
    this.fillLight.position.set(95, 45, 95);
    this.scene.add(this.fillLight);
  }

  applyQuality(name) {
    const preset = QUALITY_PRESETS[name] || QUALITY_PRESETS.high;
    this.quality = QUALITY_PRESETS[name] ? name : 'high';

    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, preset.maxDpr));
    this.renderer.shadowMap.enabled = preset.shadows;
    this.sunLight.castShadow = preset.shadows;

    if (this.sunLight.shadow.mapSize.width !== preset.shadowMapSize) {
      this.sunLight.shadow.mapSize.set(preset.shadowMapSize, preset.shadowMapSize);
      if (this.sunLight.shadow.map) {
        this.sunLight.shadow.map.dispose();
        this.sunLight.shadow.map = null;
      }
    }

    this.scene.fog.near = preset.fogNear;
    this.scene.fog.far = preset.fogFar;
    this.resize();
  }

  updateAtmosphere(targetPos, elapsed) {
    if (targetPos) {
      this.skyDome.position.set(targetPos.x, 0, targetPos.z);
      this.sunTarget.position.set(targetPos.x, targetPos.y, targetPos.z);
      this.sunLight.position.copy(this.sunTarget.position).addScaledVector(this.sunDirection, 130);
    }
    if (this.cloudGroup) {
      this.cloudGroup.rotation.y = elapsed * 0.004;
    }
  }

  resize() {
    const w = Math.max(1, window.innerWidth);
    const h = Math.max(1, window.innerHeight);
    this.camera.aspect = w / h;
    this.camera.updateProjectionMatrix();
    this.renderer.setSize(w, h, false);
  }

  render() {
    this.renderer.render(this.scene, this.camera);
  }
}
