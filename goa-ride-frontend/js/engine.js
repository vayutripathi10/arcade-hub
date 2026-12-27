import * as THREE from 'three';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js';
import { QUALITY_PRESETS } from './config.js';

const TIME_PRESETS = {
  day: {
    sunDir: new THREE.Vector3(-0.35, 0.76, -0.54).normalize(),
    zenith: new THREE.Color(0x166bd6),
    mid: new THREE.Color(0x52a9f2),
    horizon: new THREE.Color(0xc8ecff),
    sunCol: new THREE.Color(2.4, 2.35, 2.15),
    mieWarm: new THREE.Color(0.95, 0.96, 0.9),
    cloudDark: new THREE.Color(0.76, 0.84, 0.92),
    cloudLit: new THREE.Color(1.0, 1.0, 0.98),
    starIntensity: 0.0,
    fogColor: 0xbce2f7,
    fogDensityHigh: 0.0016,
    fogDensityLow: 0.0023,
    hemiSky: 0xdff4ff,
    hemiGround: 0x3b6c75,
    hemiInt: 1.25,
    sunLightColor: 0xfff8ea,
    sunLightInt: 2.95,
    fillColor: 0x7fd8f0,
    fillInt: 0.55,
    exposure: 1.12,
    envInt: 0.95,
    bloomStrength: 0.2,
    bloomThreshold: 1.02,
    pmremStops: ['#125fc4', '#4da5f0', '#a9defa', '#e3f6ff', '#d0e8e4', '#18889e', '#0c4359']
  },
  golden: {
    sunDir: new THREE.Vector3(-0.64, 0.24, -0.73).normalize(), // ~14° golden-hour sunset
    zenith: new THREE.Color(0x14306b),
    mid: new THREE.Color(0xc25c5c),
    horizon: new THREE.Color(0xffb86e),
    sunCol: new THREE.Color(2.2, 1.95, 1.45),
    mieWarm: new THREE.Color(1.0, 0.56, 0.24),
    cloudDark: new THREE.Color(0.54, 0.31, 0.38),
    cloudLit: new THREE.Color(1.0, 0.78, 0.50),
    starIntensity: 0.0,
    fogColor: 0xea9868,
    fogDensityHigh: 0.0023,
    fogDensityLow: 0.0031,
    hemiSky: 0xffd2a4,
    hemiGround: 0x1d4f66,
    hemiInt: 1.05,
    sunLightColor: 0xffbe74,
    sunLightInt: 2.75,
    fillColor: 0x52c7da,
    fillInt: 0.48,
    exposure: 1.06,
    envInt: 0.92,
    bloomStrength: 0.28,
    bloomThreshold: 0.94,
    pmremStops: ['#162857', '#4e4884', '#e07257', '#ffd480', '#d98957', '#19667a', '#0c2838']
  },
  night: {
    sunDir: new THREE.Vector3(-0.55, 0.46, -0.69).normalize(), // Silver coastal moon over the Arabian Sea
    zenith: new THREE.Color(0x040714),
    mid: new THREE.Color(0x0c1530),
    horizon: new THREE.Color(0x1a284d),
    sunCol: new THREE.Color(1.85, 1.98, 2.35),
    mieWarm: new THREE.Color(0.24, 0.36, 0.65),
    cloudDark: new THREE.Color(0.05, 0.08, 0.16),
    cloudLit: new THREE.Color(0.18, 0.26, 0.44),
    starIntensity: 1.0,
    fogColor: 0x0b1224,
    fogDensityHigh: 0.0034,
    fogDensityLow: 0.0044,
    hemiSky: 0x2e457a,
    hemiGround: 0x09101c,
    hemiInt: 0.68,
    sunLightColor: 0x8bb0ff,
    sunLightInt: 0.72,
    fillColor: 0x24567a,
    fillInt: 0.34,
    exposure: 1.02,
    envInt: 0.62,
    bloomStrength: 0.44,
    bloomThreshold: 0.82,
    pmremStops: ['#030612', '#0b142c', '#182446', '#253966', '#162138', '#0a1829', '#050a14']
  }
};

/**
 * Goa Ride V9 Engine with 3 Time-of-Day Lighting Modes (Day, Golden Hour, Night):
 * - Procedural Rayleigh/Mie sky dome with animated FBM clouds, twinkling night stars & HDR sun/moon disc
 * - Dynamic procedural PMREM environment map regenerated cleanly per time-of-day
 * - ACESFilmic tone mapping + selective UnrealBloomPass on `high` quality (`low` stays 60 FPS)
 */
export class GoaEngine {
  constructor(canvas, initialQuality = 'high', initialTimeOfDay = 'golden') {
    this.canvas = canvas;
    this.isMobile =
      /Android|iPhone|iPad|iPod|Mobile/i.test(navigator.userAgent || '') ||
      (navigator.maxTouchPoints || 0) > 1;
    this.quality = QUALITY_PRESETS[initialQuality] ? initialQuality : 'high';
    this.timeOfDay = TIME_PRESETS[initialTimeOfDay] ? initialTimeOfDay : 'golden';
    this._envRT = null;
    const preset = QUALITY_PRESETS[this.quality];

    this.scene = new THREE.Scene();
    this.scene.fog = new THREE.FogExp2(0xea9868, 0.0023);

    this.camera = new THREE.PerspectiveCamera(
      60,
      window.innerWidth / Math.max(1, window.innerHeight),
      0.15,
      650
    );

    this.renderer = new THREE.WebGLRenderer({
      canvas: this.canvas,
      antialias: this.quality === 'high',
      powerPreference: 'high-performance'
    });
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.06;
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    this.renderer.shadowMap.enabled = preset.shadows;
    this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;

    this.sunDirection = TIME_PRESETS[this.timeOfDay].sunDir.clone();

    this._createSkyDome();
    this._createLights(preset);
    this._createPostProcessing();

    this.setTimeOfDay(this.timeOfDay);
    this.applyQuality(this.quality);
    this.resize();
  }

  _buildPMREMEnvironment(stops, isNight) {
    const c = document.createElement('canvas');
    c.width = 512;
    c.height = 256;
    const ctx = c.getContext('2d');

    const grad = ctx.createLinearGradient(0, 0, 0, 256);
    const pos = [0.0, 0.28, 0.44, 0.51, 0.56, 0.72, 1.0];
    stops.forEach((col, i) => grad.addColorStop(pos[i], col));
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, 512, 256);

    const sunGrad = ctx.createRadialGradient(145, isNight ? 88 : 112, 4, 145, isNight ? 88 : 112, 68);
    sunGrad.addColorStop(0, isNight ? 'rgba(205, 224, 255, 0.9)' : 'rgba(255, 252, 232, 1.0)');
    sunGrad.addColorStop(0.28, isNight ? 'rgba(110, 150, 235, 0.45)' : 'rgba(255, 214, 130, 0.85)');
    sunGrad.addColorStop(1, 'rgba(0, 0, 0, 0)');
    ctx.fillStyle = sunGrad;
    ctx.fillRect(60, 20, 170, 170);

    const envTex = new THREE.CanvasTexture(c);
    envTex.mapping = THREE.EquirectangularReflectionMapping;
    envTex.colorSpace = THREE.SRGBColorSpace;

    const pmrem = new THREE.PMREMGenerator(this.renderer);
    pmrem.compileEquirectangularShader();
    const envRT = pmrem.fromEquirectangular(envTex);
    if (this._envRT) this._envRT.dispose();
    this._envRT = envRT;
    this.scene.environment = envRT.texture;
    envTex.dispose();
    pmrem.dispose();
  }

  _createSkyDome() {
    const geo = new THREE.SphereGeometry(500, 32, 20);
    const tp = TIME_PRESETS[this.timeOfDay];
    this.skyMat = new THREE.ShaderMaterial({
      side: THREE.BackSide,
      depthWrite: false,
      fog: false,
      uniforms: {
        uSunDir: { value: tp.sunDir.clone() },
        uTime: { value: 0 },
        uZenith: { value: tp.zenith.clone() },
        uMid: { value: tp.mid.clone() },
        uHorizon: { value: tp.horizon.clone() },
        uSunCol: { value: tp.sunCol.clone() },
        uMieWarm: { value: tp.mieWarm.clone() },
        uCloudDark: { value: tp.cloudDark.clone() },
        uCloudLit: { value: tp.cloudLit.clone() },
        uStarIntensity: { value: tp.starIntensity },
        uSimpleClouds: { value: this.quality === 'low' || this.isMobile ? 1.0 : 0.0 }
      },
      vertexShader: `
        varying vec3 vDir;
        void main() {
          vDir = normalize(position);
          gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
        }
      `,
      fragmentShader: `
        uniform vec3 uSunDir;
        uniform float uTime;
        uniform vec3 uZenith;
        uniform vec3 uMid;
        uniform vec3 uHorizon;
        uniform vec3 uSunCol;
        uniform vec3 uMieWarm;
        uniform vec3 uCloudDark;
        uniform vec3 uCloudLit;
        uniform float uStarIntensity;
        uniform float uSimpleClouds;
        varying vec3 vDir;

        float hash(vec2 p) {
          return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453);
        }
        float noise(vec2 p) {
          vec2 i = floor(p);
          vec2 f = fract(p);
          vec2 u = f * f * (3.0 - 2.0 * f);
          return mix(
            mix(hash(i), hash(i + vec2(1.0, 0.0)), u.x),
            mix(hash(i + vec2(0.0, 1.0)), hash(i + vec2(1.0, 1.0)), u.x),
            u.y
          );
        }
        float fbm(vec2 p) {
          float v = 0.52 * noise(p);
          p = p * 2.05 + vec2(13.4, 7.1);
          v += 0.26 * noise(p);
          if (uSimpleClouds < 0.5) {
            p = p * 2.05 + vec2(13.4, 7.1);
            v += 0.13 * noise(p);
            p = p * 2.05 + vec2(13.4, 7.1);
            v += 0.065 * noise(p);
          }
          return v;
        }

        void main() {
          vec3 d = normalize(vDir);
          float y = max(d.y, 0.0);
          vec3 sunD = normalize(uSunDir);
          float sunDot = max(dot(d, sunD), 0.0);

          vec3 sky = mix(uHorizon, uMid, smoothstep(0.0, 0.24, y));
          sky = mix(sky, uZenith, smoothstep(0.18, 0.78, y));

          // Mie atmospheric scatter around sun/moon
          float mieWide = pow(sunDot, 4.0) * (1.0 - smoothstep(0.0, 0.62, y));
          float mieTight = pow(sunDot, 28.0);
          sky += uMieWarm * mieWide * 0.52;
          sky += uSunCol * 0.34 * mieTight;

          // Procedural twinkling starry Goa night sky when in Night Mode!
          if (uStarIntensity > 0.01 && d.y > 0.06) {
            vec2 starUv = floor(d.xz / (d.y + 0.32) * 145.0);
            float rnd = hash(starUv);
            if (rnd > 0.992) {
              float twinkle = 0.65 + 0.35 * sin(uTime * 3.5 + rnd * 900.0);
              float starFade = smoothstep(0.06, 0.26, d.y);
              sky += vec3(0.85, 0.92, 1.0) * twinkle * starFade * uStarIntensity * 1.15;
            }
          }

          // Animated layered wispy clouds
          if (d.y > 0.03) {
            vec2 uv = d.xz / (d.y + 0.16);
            float c1 = fbm(uv * 1.15 + vec2(uTime * 0.012, uTime * 0.005));
            float c2 = fbm(uv * 2.4 - vec2(uTime * 0.018, -uTime * 0.007));
            float cloudMask = smoothstep(0.50, 0.80, c1 * 0.7 + c2 * 0.3) * smoothstep(0.03, 0.20, d.y) * (1.0 - smoothstep(0.55, 0.92, d.y));
            vec3 cloudCol = mix(uCloudDark, uCloudLit, smoothstep(0.35, 0.85, c2 + pow(sunDot, 3.0) * 0.5));
            sky = mix(sky, cloudCol, cloudMask * (uStarIntensity > 0.5 ? 0.45 : 0.76));
          }

          // Glowing HDR sun / silver moon disc
          float sunDisc = smoothstep(0.9972, 0.9986, sunDot);
          sky = mix(sky, uSunCol, sunDisc);

          if (d.y < 0.0) {
            sky = mix(uHorizon * 0.88, uZenith * 0.4, clamp(-d.y * 5.0, 0.0, 1.0));
          }

          gl_FragColor = vec4(sky, 1.0);
        }
      `
    });

    this.skyDome = new THREE.Mesh(geo, this.skyMat);
    this.scene.add(this.skyDome);
  }

  _createLights(preset) {
    this.hemiLight = new THREE.HemisphereLight(0xffd2a4, 0x1d4f66, 1.05);
    this.scene.add(this.hemiLight);

    this.sunLight = new THREE.DirectionalLight(0xffbe74, 2.75);
    this.sunLight.position.copy(this.sunDirection).multiplyScalar(145);
    this.sunLight.castShadow = preset.shadows;
    this.sunLight.shadow.mapSize.set(preset.shadowMapSize, preset.shadowMapSize);
    this.sunLight.shadow.camera.near = 22;
    this.sunLight.shadow.camera.far = 290;
    const b = 74;
    this.sunLight.shadow.camera.left = -b;
    this.sunLight.shadow.camera.right = b;
    this.sunLight.shadow.camera.top = b;
    this.sunLight.shadow.camera.bottom = -b;
    this.sunLight.shadow.bias = -0.0005;
    this.sunLight.shadow.normalBias = 0.035;

    this.sunTarget = new THREE.Object3D();
    this.scene.add(this.sunTarget);
    this.sunLight.target = this.sunTarget;
    this.scene.add(this.sunLight);

    this.fillLight = new THREE.DirectionalLight(0x52c7da, 0.48);
    this.fillLight.position.set(100, 44, 100);
    this.scene.add(this.fillLight);
  }

  _createPostProcessing() {
    const w = Math.max(1, window.innerWidth);
    const h = Math.max(1, window.innerHeight);

    this.composer = new EffectComposer(this.renderer);
    this.renderPass = new RenderPass(this.scene, this.camera);
    this.composer.addPass(this.renderPass);

    this.bloomPass = new UnrealBloomPass(
      new THREE.Vector2(Math.max(1, Math.floor(w * 0.5)), Math.max(1, Math.floor(h * 0.5))),
      0.28,
      0.45,
      0.94
    );
    this.composer.addPass(this.bloomPass);

    this.outputPass = new OutputPass();
    this.composer.addPass(this.outputPass);
  }

  /**
   * Switches between 'day', 'golden', and 'night' coastal lighting presets live!
   */
  setTimeOfDay(mode) {
    const key = TIME_PRESETS[mode] ? mode : 'golden';
    this.timeOfDay = key;
    const tp = TIME_PRESETS[key];

    this.sunDirection.copy(tp.sunDir);
    if (this.skyMat) {
      const u = this.skyMat.uniforms;
      u.uSunDir.value.copy(tp.sunDir);
      u.uZenith.value.copy(tp.zenith);
      u.uMid.value.copy(tp.mid);
      u.uHorizon.value.copy(tp.horizon);
      u.uSunCol.value.copy(tp.sunCol);
      u.uMieWarm.value.copy(tp.mieWarm);
      u.uCloudDark.value.copy(tp.cloudDark);
      u.uCloudLit.value.copy(tp.cloudLit);
      u.uStarIntensity.value = tp.starIntensity;
    }

    this.hemiLight.color.setHex(tp.hemiSky);
    this.hemiLight.groundColor.setHex(tp.hemiGround);
    this.hemiLight.intensity = tp.hemiInt;

    this.sunLight.color.setHex(tp.sunLightColor);
    this.sunLight.intensity = tp.sunLightInt;
    this.fillLight.color.setHex(tp.fillColor);
    this.fillLight.intensity = tp.fillInt;

    this.renderer.toneMappingExposure = tp.exposure;
    this.scene.environmentIntensity = tp.envInt;
    this._buildPMREMEnvironment(tp.pmremStops, key === 'night');

    if (this.scene.fog && this.scene.fog.isFogExp2) {
      this.scene.fog.color.setHex(tp.fogColor);
      this.scene.fog.density = this.quality === 'high' ? tp.fogDensityHigh : tp.fogDensityLow;
    }

    if (this.bloomPass) {
      this.bloomPass.strength = tp.bloomStrength;
      this.bloomPass.threshold = tp.bloomThreshold;
    }
  }

  applyQuality(name) {
    const preset = QUALITY_PRESETS[name] || QUALITY_PRESETS.high;
    this.quality = QUALITY_PRESETS[name] ? name : 'high';
    this.useBloom = this.quality === 'high';

    const maxDpr = this.isMobile ? Math.min(preset.maxDpr, 1.25) : preset.maxDpr;
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, maxDpr));
    this.renderer.shadowMap.enabled = preset.shadows;
    this.sunLight.castShadow = preset.shadows;
    if (this.skyMat) {
      this.skyMat.uniforms.uSimpleClouds.value = this.quality === 'low' || this.isMobile ? 1.0 : 0.0;
    }

    if (this.sunLight.shadow.mapSize.width !== preset.shadowMapSize) {
      this.sunLight.shadow.mapSize.set(preset.shadowMapSize, preset.shadowMapSize);
      if (this.sunLight.shadow.map) {
        this.sunLight.shadow.map.dispose();
        this.sunLight.shadow.map = null;
      }
    }

    const tp = TIME_PRESETS[this.timeOfDay] || TIME_PRESETS.golden;
    if (this.scene.fog && this.scene.fog.isFogExp2) {
      this.scene.fog.density = this.quality === 'high' ? tp.fogDensityHigh : tp.fogDensityLow;
    }

    this.resize();
  }

  updateAtmosphere(targetPos, elapsed) {
    if (this.skyMat) {
      this.skyMat.uniforms.uTime.value = elapsed;
    }
    if (targetPos) {
      this.skyDome.position.set(targetPos.x, 0, targetPos.z);
      this.sunTarget.position.set(targetPos.x, targetPos.y, targetPos.z);
      this.sunLight.position.copy(this.sunTarget.position).addScaledVector(this.sunDirection, 135);
    }
  }

  resize() {
    const w = Math.max(1, window.innerWidth);
    const h = Math.max(1, window.innerHeight);
    this.camera.aspect = w / h;
    this.camera.updateProjectionMatrix();
    this.renderer.setSize(w, h, false);
    if (this.composer) {
      this.composer.setSize(w, h);
    }
    if (this.bloomPass) {
      this.bloomPass.resolution.set(Math.max(1, Math.floor(w * 0.5)), Math.max(1, Math.floor(h * 0.5)));
    }
  }

  render() {
    if (this.useBloom && this.composer) {
      this.composer.render();
    } else {
      this.renderer.render(this.scene, this.camera);
    }
  }
}
