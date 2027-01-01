import * as THREE from 'three';

/**
 * Procedural PBR Texture & Decal Factory for Goa Ride.
 * Generates paired albedo + normal + roughness maps entirely on offscreen canvases
 * with zero external image dependencies.
 */
export class GoaTextureFactory {
  constructor() {
    this.cache = new Map();
  }

  _makeCanvasTex(key, w, h, drawFn, repeatX = 1, repeatY = 1, isSRGB = true) {
    if (this.cache.has(key)) return this.cache.get(key);
    const canvas = document.createElement('canvas');
    canvas.width = w;
    canvas.height = h;
    const ctx = canvas.getContext('2d');
    drawFn(ctx, w, h);

    const tex = new THREE.CanvasTexture(canvas);
    tex.colorSpace = isSRGB ? THREE.SRGBColorSpace : THREE.NoColorSpace;
    if (repeatX !== 1 || repeatY !== 1) {
      tex.wrapS = THREE.RepeatWrapping;
      tex.wrapT = THREE.RepeatWrapping;
      tex.repeat.set(repeatX, repeatY);
    }
    tex.anisotropy = 4;
    this.cache.set(key, tex);
    return tex;
  }

  /**
   * Converts a grayscale height canvas into a tangent-space RGB normal map texture.
   */
  _heightToNormalTex(key, heightCanvas, strength = 2.2, repeatX = 1, repeatY = 1) {
    if (this.cache.has(key)) return this.cache.get(key);
    const w = heightCanvas.width;
    const h = heightCanvas.height;
    const srcCtx = heightCanvas.getContext('2d');
    const src = srcCtx.getImageData(0, 0, w, h).data;

    const outCanvas = document.createElement('canvas');
    outCanvas.width = w;
    outCanvas.height = h;
    const outCtx = outCanvas.getContext('2d');
    const outImg = outCtx.createImageData(w, h);
    const dst = outImg.data;

    const sampleH = (x, y) => {
      const wx = ((x % w) + w) % w;
      const wy = ((y % h) + h) % h;
      return src[(wy * w + wx) * 4] / 255;
    };

    for (let y = 0; y < h; y++) {
      for (let x = 0; x < w; x++) {
        const tl = sampleH(x - 1, y - 1);
        const t = sampleH(x, y - 1);
        const tr = sampleH(x + 1, y - 1);
        const l = sampleH(x - 1, y);
        const r = sampleH(x + 1, y);
        const bl = sampleH(x - 1, y + 1);
        const b = sampleH(x, y + 1);
        const br = sampleH(x + 1, y + 1);

        const dx = (tr + 2 * r + br - (tl + 2 * l + bl)) * strength;
        const dy = (bl + 2 * b + br - (tl + 2 * t + tr)) * strength;
        const dz = 1.0;
        const invLen = 1 / Math.hypot(dx, dy, dz);

        const idx = (y * w + x) * 4;
        dst[idx] = Math.round((-dx * invLen * 0.5 + 0.5) * 255);
        dst[idx + 1] = Math.round((-dy * invLen * 0.5 + 0.5) * 255);
        dst[idx + 2] = Math.round((dz * invLen * 0.5 + 0.5) * 255);
        dst[idx + 3] = 255;
      }
    }

    outCtx.putImageData(outImg, 0, 0);
    const tex = new THREE.CanvasTexture(outCanvas);
    tex.colorSpace = THREE.NoColorSpace;
    tex.wrapS = THREE.RepeatWrapping;
    tex.wrapT = THREE.RepeatWrapping;
    tex.repeat.set(repeatX, repeatY);
    tex.anisotropy = 4;
    this.cache.set(key, tex);
    return tex;
  }

  /**
   * Paired PBR Coastal Asphalt (V18 Clean Realistic Indian Tourist Road):
   * - Albedo: fine multi-scale stone aggregate, subtle worn wheel tracks, micro-cracks,
   *   crisp warm-white shoulder edge lines & authentic Indian golden-yellow dashed centerline
   * - Normal: micro stone aggregate grain + subtle tar seams
   * - Roughness: realistic satin-matte tarmac (0.72 wheel tracks -> 0.88 coarse shoulder,
   *   ZERO repeating circular puddle polka-dots!)
   */
  getAsphaltPBR() {
    if (this.cache.has('pbr-asphalt')) return this.cache.get('pbr-asphalt');
    const w = 512;
    const h = 512;

    const heightCanvas = document.createElement('canvas');
    heightCanvas.width = w;
    heightCanvas.height = h;
    const hCtx = heightCanvas.getContext('2d');
    hCtx.fillStyle = '#808080';
    hCtx.fillRect(0, 0, w, h);

    // Fine multi-scale stone aggregate grain
    for (let i = 0; i < 24000; i++) {
      const x = (i * 131 + (i >> 3) * 37) % w;
      const y = (i * 353 + (i >> 2) * 59) % h;
      const g = 96 + ((i * 29) % 68);
      hCtx.fillStyle = `rgb(${g},${g},${g})`;
      hCtx.fillRect(x, y, 2, 2);
    }
    // Subtle tar repair seams
    hCtx.fillStyle = '#606060';
    hCtx.fillRect(0, 188, w, 2);
    hCtx.fillRect(0, 412, w, 2);

    const map = this._makeCanvasTex('asphalt-albedo', w, h, (ctx) => {
      // Rich dark-charcoal coastal Indian asphalt base
      ctx.fillStyle = '#34363d';
      ctx.fillRect(0, 0, w, h);

      // Multi-scale mineral aggregate speckle
      for (let i = 0; i < 24000; i++) {
        const x = (i * 131 + (i >> 3) * 37) % w;
        const y = (i * 353 + (i >> 2) * 59) % h;
        const s = 42 + ((i * 29) % 26);
        ctx.fillStyle = `rgb(${s},${s + 1},${s + 4})`;
        ctx.fillRect(x, y, 2, 2);
      }

      // Subtle dusty warm coastal sand drift near road edges
      const leftDust = ctx.createLinearGradient(0, 0, 34, 0);
      leftDust.addColorStop(0, 'rgba(182, 152, 114, 0.32)');
      leftDust.addColorStop(1, 'rgba(182, 152, 114, 0)');
      ctx.fillStyle = leftDust;
      ctx.fillRect(0, 0, 34, h);

      const rightDust = ctx.createLinearGradient(w - 34, 0, w, 0);
      rightDust.addColorStop(0, 'rgba(182, 152, 114, 0)');
      rightDust.addColorStop(1, 'rgba(182, 152, 114, 0.32)');
      ctx.fillStyle = rightDust;
      ctx.fillRect(w - 34, 0, 34, h);

      // Continuous subtle darkened tire-wear tracks in both driving lanes (zero circular spots!)
      const drawTrack = (cx) => {
        const grad = ctx.createLinearGradient(cx - 46, 0, cx + 46, 0);
        grad.addColorStop(0, 'rgba(18,19,24,0)');
        grad.addColorStop(0.5, 'rgba(18,19,24,0.22)');
        grad.addColorStop(1, 'rgba(18,19,24,0)');
        ctx.fillStyle = grad;
        ctx.fillRect(cx - 46, 0, 92, h);
      };
      drawTrack(126);
      drawTrack(386);

      // Subtle tar crack lines
      ctx.strokeStyle = 'rgba(20, 20, 24, 0.35)';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(0, 189);
      ctx.lineTo(w, 189);
      ctx.stroke();

      // Crisp warm-white outer shoulder lines
      ctx.fillStyle = 'rgba(248, 244, 232, 0.88)';
      ctx.fillRect(18, 0, 10, h);
      ctx.fillRect(w - 28, 0, 10, h);

      // Authentic Indian coastal highway golden-yellow dashed centerline
      ctx.fillStyle = '#f6c84c';
      ctx.fillRect(w * 0.5 - 5, 28, 10, 184);
      ctx.fillRect(w * 0.5 - 5, 284, 10, 184);
    }, 1, 1);
    map.wrapS = THREE.RepeatWrapping;
    map.wrapT = THREE.RepeatWrapping;

    const roughnessMap = this._makeCanvasTex('asphalt-rough', w, h, (ctx) => {
      // Matte-satin dry coastal asphalt base (~0.86 roughness — zero wet polka-dots!)
      ctx.fillStyle = '#dcdcdc';
      ctx.fillRect(0, 0, w, h);

      // Smoothly worn satin tire tracks (~0.70 roughness for gentle golden-hour road sheen)
      const drawRoughTrack = (cx) => {
        const g = ctx.createLinearGradient(cx - 48, 0, cx + 48, 0);
        g.addColorStop(0, 'rgba(176,176,176,0)');
        g.addColorStop(0.5, 'rgba(176,176,176,1)');
        g.addColorStop(1, 'rgba(176,176,176,0)');
        ctx.fillStyle = g;
        ctx.fillRect(cx - 48, 0, 96, h);
      };
      drawRoughTrack(126);
      drawRoughTrack(386);

      // Subtle stone grain roughness variation
      for (let i = 0; i < 6000; i++) {
        const x = (i * 97 + (i >> 2) * 23) % w;
        const y = (i * 223 + (i >> 3) * 41) % h;
        const v = 195 + ((i * 17) % 45);
        ctx.fillStyle = `rgb(${v},${v},${v})`;
        ctx.fillRect(x, y, 2, 2);
      }
    }, 1, 1, false);
    roughnessMap.wrapS = THREE.RepeatWrapping;
    roughnessMap.wrapT = THREE.RepeatWrapping;

    const normalMap = this._heightToNormalTex('asphalt-normal', heightCanvas, 1.35, 1, 1);

    const pbr = { map, normalMap, roughnessMap };
    this.cache.set('pbr-asphalt', pbr);
    return pbr;
  }

  /**
   * Paired PBR Coastal Paver Sidewalk & Footpath with concrete drainage edge.
   */
  getSidewalkPBR() {
    if (this.cache.has('pbr-sidewalk')) return this.cache.get('pbr-sidewalk');
    const w = 256;
    const h = 256;
    const hc = document.createElement('canvas');
    hc.width = w;
    hc.height = h;
    const hCtx = hc.getContext('2d');
    hCtx.fillStyle = '#383838';
    hCtx.fillRect(0, 0, w, h);

    const rows = 8;
    const cols = 4;
    const rh = h / rows;
    const cw = w / cols;
    for (let r = 0; r < rows; r++) {
      const off = (r % 2) * (cw * 0.5);
      for (let c = -1; c <= cols; c++) {
        hCtx.fillStyle = '#d2d2d2';
        hCtx.fillRect(c * cw + off + 3, r * rh + 3, cw - 6, rh - 6);
      }
    }

    const map = this._makeCanvasTex('sidewalk-albedo', w, h, (ctx) => {
      ctx.fillStyle = '#8f7b68';
      ctx.fillRect(0, 0, w, h);
      for (let r = 0; r < rows; r++) {
        const off = (r % 2) * (cw * 0.5);
        for (let c = -1; c <= cols; c++) {
          const v = ((r * 19 + c * 31) & 15) - 7;
          const isTerracotta = (r + c) % 4 === 0;
          ctx.fillStyle = isTerracotta
            ? `rgb(${194 + v}, ${134 + v}, ${104 + v})`
            : `rgb(${216 + v}, ${196 + v}, ${168 + v})`;
          ctx.fillRect(c * cw + off + 2, r * rh + 2, cw - 4, rh - 4);
        }
      }
      // Subtle concrete gutter shadow strip along road edges
      ctx.fillStyle = 'rgba(65, 58, 52, 0.25)';
      ctx.fillRect(0, 0, 14, h);
      ctx.fillRect(w - 14, 0, 14, h);
    }, 1, 1);
    map.wrapS = THREE.RepeatWrapping;
    map.wrapT = THREE.RepeatWrapping;

    const normalMap = this._heightToNormalTex('sidewalk-normal', hc, 2.0, 1, 1);
    const pbr = { map, normalMap };
    this.cache.set('pbr-sidewalk', pbr);
    return pbr;
  }

  /**
   * Paired PBR Ringed Coconut Palm Bark Texture.
   */
  getPalmBarkPBR() {
    if (this.cache.has('pbr-palmbark')) return this.cache.get('pbr-palmbark');
    const w = 128;
    const h = 256;
    const hc = document.createElement('canvas');
    hc.width = w;
    hc.height = h;
    const hCtx = hc.getContext('2d');
    hCtx.fillStyle = '#808080';
    hCtx.fillRect(0, 0, w, h);
    for (let y = 0; y < h; y += 16) {
      hCtx.fillStyle = '#d8d8d8';
      hCtx.fillRect(0, y, w, 10);
      hCtx.fillStyle = '#303030';
      hCtx.fillRect(0, y + 10, w, 6);
    }

    const map = this._makeCanvasTex('palmbark-albedo', w, h, (ctx) => {
      ctx.fillStyle = '#6f533c';
      ctx.fillRect(0, 0, w, h);
      for (let y = 0; y < h; y += 16) {
        const shade = ((y * 13) % 18) - 9;
        ctx.fillStyle = `rgb(${124 + shade}, ${96 + Math.floor(shade * 0.7)}, ${72 + Math.floor(shade * 0.5)})`;
        ctx.fillRect(0, y, w, 11);
        ctx.fillStyle = '#4a3525';
        ctx.fillRect(0, y + 11, w, 5);
      }
    }, 1, 3);
    const normalMap = this._heightToNormalTex('palmbark-normal', hc, 2.4, 1, 3);
    const pbr = { map, normalMap };
    this.cache.set('pbr-palmbark', pbr);
    return pbr;
  }

  /**
   * High-Detail Alpha-Cutout Feathered Coconut Palm Frond Texture:
   * Draws a central golden-green midrib with 22 pairs of individual drooping leaflets!
   */
  getPalmFrondAlphaTex(tone = 'rich') {
    const key = `palm-frond-alpha-${tone}`;
    if (this.cache.has(key)) return this.cache.get(key);
    const c = document.createElement('canvas');
    c.width = 256;
    c.height = 512;
    const ctx = c.getContext('2d');
    ctx.clearRect(0, 0, 256, 512);

    const midCol = tone === 'sun' ? '#7fa83b' : '#587d2c';
    const leafDark = tone === 'sun' ? '#3d8b37' : '#22632d';
    const leafBright = tone === 'sun' ? '#6db846' : '#3d8a3c';

    // Central stem midrib
    ctx.strokeStyle = midCol;
    ctx.lineWidth = 7;
    ctx.beginPath();
    ctx.moveTo(128, 504);
    ctx.lineTo(128, 16);
    ctx.stroke();

    // 22 pairs of individual slender feathered coconut leaflets tapering toward the frond tip
    const pairs = 22;
    for (let i = 0; i < pairs; i++) {
      const t = i / (pairs - 1); // 0 = base, 1 = tip
      const y = 472 - t * 442;
      const env = Math.sin(Math.pow(t, 0.72) * Math.PI * 0.94 + 0.14);
      const len = 34 + env * 86;
      const droop = 22 + (1 - t) * 26;
      const wLeaf = 6.5 + env * 4.5;

      for (const s of [-1, 1]) {
        const grad = ctx.createLinearGradient(128, y, 128 + s * len, y - droop);
        grad.addColorStop(0, leafDark);
        grad.addColorStop(0.65, leafBright);
        grad.addColorStop(1, tone === 'sun' ? '#8cc94e' : '#559c43');
        ctx.fillStyle = grad;

        ctx.beginPath();
        ctx.moveTo(128, y);
        ctx.quadraticCurveTo(128 + s * len * 0.52, y - droop * 0.25 - wLeaf, 128 + s * len, y - droop);
        ctx.quadraticCurveTo(128 + s * len * 0.48, y - droop * 0.25 + wLeaf * 0.65, 128, y + 6);
        ctx.closePath();
        ctx.fill();
      }
    }

    const tex = new THREE.CanvasTexture(c);
    tex.colorSpace = THREE.SRGBColorSpace;
    tex.anisotropy = 4;
    this.cache.set(key, tex);
    return tex;
  }

  /**
   * Paired PBR Shaggy Dried Palm-Thatch Texture for Goa Beach Shacks & Juice Pavilions.
   */
  getThatchPBR() {
    if (this.cache.has('pbr-thatch')) return this.cache.get('pbr-thatch');
    const w = 256;
    const h = 256;
    const hc = document.createElement('canvas');
    hc.width = w;
    hc.height = h;
    const hCtx = hc.getContext('2d');
    hCtx.fillStyle = '#707070';
    hCtx.fillRect(0, 0, w, h);
    for (let i = 0; i < 4200; i++) {
      const x = (i * 53) % w;
      const y = (i * 19) % h;
      const g = 70 + ((i * 37) % 140);
      hCtx.fillStyle = `rgb(${g},${g},${g})`;
      hCtx.fillRect(x, y, 2, 18);
    }

    const map = this._makeCanvasTex('thatch-albedo', w, h, (ctx) => {
      ctx.fillStyle = '#9c7844';
      ctx.fillRect(0, 0, w, h);
      for (let i = 0; i < 4200; i++) {
        const x = (i * 53) % w;
        const y = (i * 19) % h;
        const v = ((i * 29) % 44) - 22;
        ctx.fillStyle = `rgb(${168 + v}, ${132 + Math.floor(v * 0.8)}, ${76 + Math.floor(v * 0.5)})`;
        ctx.fillRect(x, y, 2, 18);
      }
      // Subtle horizontal layered thatch eave shadows
      ctx.fillStyle = 'rgba(46, 30, 14, 0.24)';
      for (let y = 42; y < h; y += 52) ctx.fillRect(0, y, w, 6);
    }, 2, 2);

    const normalMap = this._heightToNormalTex('thatch-normal', hc, 2.5, 2, 2);
    const pbr = { map, normalMap };
    this.cache.set('pbr-thatch', pbr);
    return pbr;
  }

  /**
   * Paired PBR Cobblestone for Anjuna Market & Vagator Spur.
   */
  getCobblePBR() {
    if (this.cache.has('pbr-cobble')) return this.cache.get('pbr-cobble');
    const w = 256;
    const h = 256;
    const heightCanvas = document.createElement('canvas');
    heightCanvas.width = w;
    heightCanvas.height = h;
    const hCtx = heightCanvas.getContext('2d');
    hCtx.fillStyle = '#222222';
    hCtx.fillRect(0, 0, w, h);

    const rows = 8;
    const cols = 6;
    const bh = h / rows;
    const bw = w / cols;

    for (let r = 0; r < rows; r++) {
      const off = (r % 2) * (bw * 0.5);
      for (let c = -1; c <= cols; c++) {
        const x = c * bw + off + 3;
        const y = r * bh + 3;
        hCtx.fillStyle = '#d4d4d4';
        hCtx.fillRect(x, y, bw - 6, bh - 6);
      }
    }

    const map = this._makeCanvasTex('cobble-albedo', w, h, (ctx) => {
      ctx.fillStyle = '#4e352c';
      ctx.fillRect(0, 0, w, h);
      for (let r = 0; r < rows; r++) {
        const off = (r % 2) * (bw * 0.5);
        for (let c = -1; c <= cols; c++) {
          const x = c * bw + off + 2;
          const y = r * bh + 2;
          const v = ((r * 17 + c * 31) & 15) - 7;
          ctx.fillStyle = `rgb(${136 + v}, ${92 + v}, ${74 + v})`;
          ctx.fillRect(x, y, bw - 4, bh - 4);
        }
      }
    }, 1, 1);
    map.wrapS = THREE.RepeatWrapping;
    map.wrapT = THREE.RepeatWrapping;

    const normalMap = this._heightToNormalTex('cobble-normal', heightCanvas, 2.8, 1, 1);
    const pbr = { map, normalMap };
    this.cache.set('pbr-cobble', pbr);
    return pbr;
  }

  /**
   * Paired PBR Deep-Relief Goan Laterite Stone Wall.
   */
  getLateritePBR() {
    if (this.cache.has('pbr-laterite')) return this.cache.get('pbr-laterite');
    const w = 256;
    const h = 128;
    const heightCanvas = document.createElement('canvas');
    heightCanvas.width = w;
    heightCanvas.height = h;
    const hCtx = heightCanvas.getContext('2d');
    hCtx.fillStyle = '#181818';
    hCtx.fillRect(0, 0, w, h);

    const rows = 4;
    const cols = 4;
    const rh = h / rows;
    const cw = w / cols;

    for (let r = 0; r < rows; r++) {
      const off = (r % 2) * (cw * 0.5);
      for (let c = -1; c <= cols; c++) {
        const x = c * cw + off + 3;
        const y = r * rh + 3;
        hCtx.fillStyle = '#dcdcdc';
        hCtx.fillRect(x, y, cw - 6, rh - 6);
        hCtx.fillStyle = '#555555';
        for (let p = 0; p < 12; p++) {
          hCtx.fillRect(x + ((p * 17 + r * 9) % (cw - 10)), y + ((p * 11 + c * 7) % (rh - 8)), 3, 2);
        }
      }
    }

    const map = this._makeCanvasTex('laterite-albedo', w, h, (ctx) => {
      ctx.fillStyle = '#4e2218';
      ctx.fillRect(0, 0, w, h);
      for (let r = 0; r < rows; r++) {
        const off = (r % 2) * (cw * 0.5);
        for (let c = -1; c <= cols; c++) {
          const x = c * cw + off + 2;
          const y = r * rh + 2;
          const v = ((r * 19 + c * 37) % 22) - 11;
          ctx.fillStyle = `rgb(${148 + v}, ${66 + Math.floor(v * 0.5)}, ${48 + Math.floor(v * 0.4)})`;
          ctx.fillRect(x, y, cw - 4, rh - 4);
          ctx.fillStyle = 'rgba(42, 14, 9, 0.38)';
          for (let p = 0; p < 12; p++) {
            ctx.fillRect(x + ((p * 17 + r * 9) % (cw - 8)), y + ((p * 11 + c * 7) % (rh - 6)), 3, 2);
          }
        }
      }
    }, 3, 1);

    const normalMap = this._heightToNormalTex('laterite-normal', heightCanvas, 3.2, 3, 1);
    const pbr = { map, normalMap };
    this.cache.set('pbr-laterite', pbr);
    return pbr;
  }

  /**
   * Paired PBR Terracotta Mangalore Clay Roof Tiles.
   */
  getMangaloreTilePBR() {
    if (this.cache.has('pbr-mangalore')) return this.cache.get('pbr-mangalore');
    const w = 256;
    const h = 256;
    const heightCanvas = document.createElement('canvas');
    heightCanvas.width = w;
    heightCanvas.height = h;
    const hCtx = heightCanvas.getContext('2d');
    const rows = 10;
    const cols = 10;
    const rh = h / rows;
    const cw = w / cols;

    for (let r = 0; r < rows; r++) {
      for (let c = 0; c < cols; c++) {
        const x = c * cw;
        const y = r * rh;
        const grad = hCtx.createLinearGradient(x, y, x + cw, y);
        grad.addColorStop(0, '#3a3a3a');
        grad.addColorStop(0.5, '#f0f0f0');
        grad.addColorStop(1, '#3a3a3a');
        hCtx.fillStyle = grad;
        hCtx.fillRect(x, y, cw, rh - 3);
        hCtx.fillStyle = '#181818';
        hCtx.fillRect(x, y + rh - 3, cw, 3);
      }
    }

    const map = this._makeCanvasTex('mangalore-albedo', w, h, (ctx) => {
      ctx.fillStyle = '#9c3620';
      ctx.fillRect(0, 0, w, h);
      for (let r = 0; r < rows; r++) {
        for (let c = 0; c < cols; c++) {
          const x = c * cw;
          const y = r * rh;
          const shade = ((r * 13 + c * 29) % 18) - 8;
          ctx.fillStyle = `rgb(${190 + shade}, ${74 + Math.floor(shade * 0.6)}, ${45 + Math.floor(shade * 0.4)})`;
          ctx.fillRect(x + 1, y + 1, cw - 2, rh - 2);
          ctx.fillStyle = 'rgba(255, 220, 172, 0.2)';
          ctx.fillRect(x + 3, y + 2, cw * 0.36, rh - 4);
          ctx.fillStyle = 'rgba(38, 12, 6, 0.32)';
          ctx.fillRect(x, y + rh - 3, cw, 3);
        }
      }
    }, 2, 2);

    const normalMap = this._heightToNormalTex('mangalore-normal', heightCanvas, 3.0, 2, 2);
    const pbr = { map, normalMap };
    this.cache.set('pbr-mangalore', pbr);
    return pbr;
  }

  /**
   * Paired PBR Fontainhas Colonial Plaster with stucco normal relief.
   */
  getPlasterPBR(hexColor) {
    const key = `pbr-plaster-${hexColor}`;
    if (this.cache.has(key)) return this.cache.get(key);

    let normalMap = this.cache.get('plaster-shared-normal');
    if (!normalMap) {
      const hc = document.createElement('canvas');
      hc.width = 128;
      hc.height = 128;
      const hCtx = hc.getContext('2d');
      hCtx.fillStyle = '#808080';
      hCtx.fillRect(0, 0, 128, 128);
      for (let i = 0; i < 900; i++) {
        const g = 108 + ((i * 23) % 42);
        hCtx.fillStyle = `rgb(${g},${g},${g})`;
        hCtx.fillRect((i * 53) % 128, (i * 97) % 128, 6, 5);
      }
      normalMap = this._heightToNormalTex('plaster-shared-normal', hc, 1.3, 1, 1);
    }

    const map = this._makeCanvasTex(`plaster-${hexColor}`, 256, 256, (ctx, w, h) => {
      const col = new THREE.Color(hexColor);
      ctx.fillStyle = `rgb(${Math.round(col.r * 255)},${Math.round(col.g * 255)},${Math.round(col.b * 255)})`;
      ctx.fillRect(0, 0, w, h);
      for (let i = 0; i < 720; i++) {
        const x = (i * 89) % w;
        const y = (i * 151) % h;
        ctx.fillStyle = i % 2 === 0 ? 'rgba(255,248,230,0.055)' : 'rgba(40,20,10,0.045)';
        ctx.fillRect(x, y, 12 + (i % 14), 8 + (i % 10));
      }
      // Subtle stucco stone base plinth
      ctx.fillStyle = 'rgba(255, 250, 240, 0.3)';
      ctx.fillRect(0, h - 22, w, 22);
    });

    const pbr = { map, normalMap };
    this.cache.set(key, pbr);
    return pbr;
  }

  /**
   * Procedural Tire Tread Albedo + Normal Map for realistic scooter & jeep rubber.
   */
  getTireTreadPBR() {
    if (this.cache.has('pbr-tire')) return this.cache.get('pbr-tire');
    const w = 128;
    const h = 128;
    const hc = document.createElement('canvas');
    hc.width = w;
    hc.height = h;
    const hCtx = hc.getContext('2d');
    hCtx.fillStyle = '#c8c8c8';
    hCtx.fillRect(0, 0, w, h);
    hCtx.fillStyle = '#242424';
    for (let y = 0; y < h; y += 16) {
      hCtx.fillRect(0, y, w, 4);
      hCtx.fillRect(w * 0.48, y + 4, 6, 12);
    }

    const map = this._makeCanvasTex('tire-albedo', w, h, (ctx) => {
      ctx.fillStyle = '#1f1d23';
      ctx.fillRect(0, 0, w, h);
      ctx.fillStyle = '#121016';
      for (let y = 0; y < h; y += 16) {
        ctx.fillRect(0, y, w, 4);
        ctx.fillRect(w * 0.48, y + 4, 6, 12);
      }
    }, 1, 6);
    const normalMap = this._heightToNormalTex('tire-normal', hc, 2.5, 1, 6);
    const pbr = { map, normalMap };
    this.cache.set('pbr-tire', pbr);
    return pbr;
  }

  /**
   * Seamless Tileable Multi-Frequency Ocean Wave Normal Map.
   */
  getWaterNormalMap() {
    if (this.cache.has('water-normal')) return this.cache.get('water-normal');
    const size = 256;
    const hc = document.createElement('canvas');
    hc.width = size;
    hc.height = size;
    const ctx = hc.getContext('2d');
    const img = ctx.createImageData(size, size);
    const d = img.data;
    const tau = Math.PI * 2;

    for (let y = 0; y < size; y++) {
      const v = (y / size) * tau;
      for (let x = 0; x < size; x++) {
        const u = (x / size) * tau;
        // Seamless periodic wave harmonics
        const h =
          Math.sin(u * 3 + v * 2) * 0.3 +
          Math.cos(u * 5 - v * 4) * 0.22 +
          Math.sin(u * 8 + v * 7) * 0.16 +
          Math.cos(u * 13 - v * 9) * 0.12 +
          Math.sin(v * 6) * 0.2;
        const val = Math.max(0, Math.min(255, Math.round((h * 0.5 + 0.5) * 255)));
        const idx = (y * size + x) * 4;
        d[idx] = val;
        d[idx + 1] = val;
        d[idx + 2] = val;
        d[idx + 3] = 255;
      }
    }
    ctx.putImageData(img, 0, 0);
    return this._heightToNormalTex('water-normal', hc, 2.6, 1, 1);
  }

  /**
   * Soft Radial Smoke/Dust Puff Texture for NFS drift & nitro clouds.
   */
  getSmokePuffTexture() {
    return this._makeCanvasTex('smoke-puff', 64, 64, (ctx, w, h) => {
      const g = ctx.createRadialGradient(w * 0.5, h * 0.5, 4, w * 0.5, h * 0.5, w * 0.5);
      g.addColorStop(0, 'rgba(255, 240, 224, 0.82)');
      g.addColorStop(0.55, 'rgba(240, 214, 190, 0.36)');
      g.addColorStop(1, 'rgba(240, 214, 190, 0)');
      ctx.fillStyle = g;
      ctx.fillRect(0, 0, w, h);
    });
  }

  getZebraCrosswalkTexture() {
    return this._makeCanvasTex('zebra', 256, 128, (ctx, w, h) => {
      ctx.fillStyle = 'rgba(38, 35, 44, 0.72)';
      ctx.fillRect(0, 0, w, h);
      ctx.fillStyle = '#f8f2e4';
      const stripes = 6;
      const step = w / stripes;
      for (let i = 0; i < stripes; i++) {
        ctx.fillRect(i * step + 8, 12, step - 18, h - 24);
      }
    });
  }

  getSignTexture(title, subtitle, bgHex, borderHex, tag = '') {
    const key = `sign-${title}-${subtitle}`;
    return this._makeCanvasTex(key, 320, 108, (ctx, w, h) => {
      ctx.fillStyle = bgHex;
      ctx.fillRect(0, 0, w, h);
      ctx.strokeStyle = borderHex;
      ctx.lineWidth = 7;
      ctx.strokeRect(5, 5, w - 10, h - 10);
      ctx.strokeStyle = 'rgba(255,255,255,0.28)';
      ctx.lineWidth = 2;
      ctx.strokeRect(12, 12, w - 24, h - 24);
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      if (tag) {
        ctx.fillStyle = borderHex;
        ctx.font = 'bold 13px sans-serif';
        ctx.fillText(tag, w * 0.5, 24);
      }
      ctx.fillStyle = '#fff9ec';
      ctx.font = '900 30px Outfit, sans-serif';
      ctx.fillText(title, w * 0.5, tag ? 54 : 44);
      ctx.fillStyle = borderHex;
      ctx.font = 'bold 15px sans-serif';
      ctx.fillText(subtitle, w * 0.5, tag ? 82 : 76);
    });
  }

  getKonkaniRoadSignTexture(konkani, english, arrow = '→') {
    const key = `roadsign-${english}`;
    return this._makeCanvasTex(key, 256, 96, (ctx, w, h) => {
      ctx.fillStyle = '#12543c';
      ctx.fillRect(0, 0, w, h);
      ctx.strokeStyle = '#ffffff';
      ctx.lineWidth = 6;
      ctx.strokeRect(4, 4, w - 8, h - 8);
      ctx.fillStyle = '#ffd166';
      ctx.font = 'bold 20px sans-serif';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(konkani, w * 0.5, 32);
      ctx.fillStyle = '#ffffff';
      ctx.font = '800 22px Outfit, sans-serif';
      ctx.fillText(`${english} ${arrow}`, w * 0.5, 65);
    });
  }

  getLicensePlateTexture(code = 'GA 07') {
    return this._makeCanvasTex(`plate-${code}`, 128, 64, (ctx, w, h) => {
      ctx.fillStyle = '#fff9e6';
      ctx.fillRect(0, 0, w, h);
      ctx.strokeStyle = '#1b1d24';
      ctx.lineWidth = 6;
      ctx.strokeRect(4, 4, w - 8, h - 8);
      ctx.fillStyle = '#1b1d24';
      ctx.font = 'bold 30px sans-serif';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(code, w * 0.5, h * 0.54);
    });
  }

  /**
   * Royal Enfield Classic 350 Chrome Tank Panel + Gold Pinstripe & Emblem
   */
  getRoyalEnfieldTankBadge() {
    return this._makeCanvasTex('re-tank-badge', 256, 128, (ctx, w, h) => {
      ctx.clearRect(0, 0, w, h);
      // Chrome metallic oval panel
      const grad = ctx.createLinearGradient(0, 12, 0, h - 12);
      grad.addColorStop(0, '#f4f7f8');
      grad.addColorStop(0.45, '#cfd6db');
      grad.addColorStop(0.55, '#8c969e');
      grad.addColorStop(1, '#e8eef2');
      ctx.fillStyle = grad;
      ctx.beginPath();
      ctx.ellipse(w * 0.5, h * 0.5, w * 0.44, h * 0.38, 0, 0, Math.PI * 2);
      ctx.fill();

      // Classic gold hand-painted pinstripe border
      ctx.strokeStyle = '#d4af5a';
      ctx.lineWidth = 6;
      ctx.stroke();

      // Subtle black rubber knee grip on rear side
      ctx.fillStyle = '#191c1e';
      ctx.beginPath();
      ctx.ellipse(w * 0.82, h * 0.52, w * 0.12, h * 0.24, 0.15, 0, Math.PI * 2);
      ctx.fill();

      // Iconic Royal Enfield lettering
      ctx.fillStyle = '#14171a';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.font = '900 26px Georgia, serif';
      ctx.fillText('ROYAL', w * 0.44, h * 0.42);
      ctx.font = '900 24px Georgia, serif';
      ctx.fillText('ENFIELD', w * 0.44, h * 0.64);
    });
  }

  /**
   * Midnight 911 GT Hood Shield Crest
   */
  getGTCrestTexture() {
    return this._makeCanvasTex('gt911-crest', 96, 112, (ctx, w, h) => {
      ctx.clearRect(0, 0, w, h);
      ctx.fillStyle = '#d4a644';
      ctx.beginPath();
      ctx.moveTo(14, 10);
      ctx.lineTo(w - 14, 10);
      ctx.lineTo(w - 14, h * 0.62);
      ctx.quadraticCurveTo(w * 0.5, h - 8, 14, h * 0.62);
      ctx.closePath();
      ctx.fill();
      ctx.strokeStyle = '#fff0b3';
      ctx.lineWidth = 4;
      ctx.stroke();

      // Red & black quarter stripes
      ctx.fillStyle = '#b91c1c';
      ctx.fillRect(22, 22, 24, 24);
      ctx.fillRect(50, 50, 24, 24);
      ctx.fillStyle = '#111318';
      ctx.fillRect(50, 22, 24, 24);
      ctx.fillRect(22, 50, 24, 24);
    });
  }

  /**
   * Procedural Fine Cotton/Linen Fabric Weave Bump Map for realistic clothing shaders.
   */
  getFabricBumpMap() {
    return this._makeCanvasTex('bump-fabric', 128, 128, (ctx, w, h) => {
      ctx.fillStyle = '#808080';
      ctx.fillRect(0, 0, w, h);
      for (let y = 0; y < h; y += 4) {
        ctx.fillStyle = y % 8 === 0 ? 'rgba(255,255,255,0.22)' : 'rgba(0,0,0,0.18)';
        ctx.fillRect(0, y, w, 2);
      }
      for (let x = 0; x < w; x += 4) {
        ctx.fillStyle = x % 8 === 0 ? 'rgba(255,255,255,0.20)' : 'rgba(0,0,0,0.16)';
        ctx.fillRect(x, 0, 2, h);
      }
      for (let i = 0; i < 650; i++) {
        const px = (i * 53) % w;
        const py = (i * 97) % h;
        ctx.fillStyle = i % 2 === 0 ? 'rgba(255,255,255,0.12)' : 'rgba(0,0,0,0.12)';
        ctx.fillRect(px, py, 2, 2);
      }
    }, 4, 4, false);
  }

  /**
   * Procedural Diagonal Twill Denim Bump Map for realistic jeans & cargo trousers.
   */
  getDenimBumpMap() {
    return this._makeCanvasTex('bump-denim', 128, 128, (ctx, w, h) => {
      ctx.fillStyle = '#7c7c7c';
      ctx.fillRect(0, 0, w, h);
      ctx.strokeStyle = 'rgba(255,255,255,0.26)';
      ctx.lineWidth = 2;
      for (let i = -h; i < w + h; i += 6) {
        ctx.beginPath();
        ctx.moveTo(i, 0);
        ctx.lineTo(i + h, h);
        ctx.stroke();
      }
      ctx.strokeStyle = 'rgba(0,0,0,0.22)';
      ctx.lineWidth = 1.5;
      for (let i = -h + 3; i < w + h; i += 6) {
        ctx.beginPath();
        ctx.moveTo(i, 0);
        ctx.lineTo(i + h, h);
        ctx.stroke();
      }
    }, 5, 5, false);
  }

  /**
   * Smooth Soft Radial Grounded Contact Shadow Texture for shoes & under-chassis vehicle AO.
   */
  getSoftShadowTexture() {
    return this._makeCanvasTex('soft-contact-shadow', 128, 128, (ctx, w, h) => {
      ctx.clearRect(0, 0, w, h);
      const grad = ctx.createRadialGradient(w * 0.5, h * 0.5, 6, w * 0.5, h * 0.5, w * 0.48);
      grad.addColorStop(0, 'rgba(5, 4, 10, 0.72)');
      grad.addColorStop(0.55, 'rgba(5, 4, 10, 0.36)');
      grad.addColorStop(1, 'rgba(5, 4, 10, 0)');
      ctx.fillStyle = grad;
      ctx.fillRect(0, 0, w, h);
    }, 1, 1, true);
  }

  /**
   * Pearl-White Goan Tourist Bus Side Coastal Livery (Turquoise Waves + Sunset Orange + Palms)
   * matching the uploaded vehicle-tourist-bus.png!
   */
  getTouristBusLiveryTexture() {
    return this._makeCanvasTex('bus-goa-livery', 512, 160, (ctx, w, h) => {
      // Crisp pearl-white coach base
      ctx.fillStyle = '#f6f8fa';
      ctx.fillRect(0, 0, w, h);

      // Sweeping turquoise Arabian Sea wave band
      ctx.fillStyle = '#1b9aa6';
      ctx.beginPath();
      ctx.moveTo(0, h);
      ctx.bezierCurveTo(w * 0.22, h * 0.28, w * 0.52, h * 0.92, w, h * 0.34);
      ctx.lineTo(w, h);
      ctx.closePath();
      ctx.fill();

      // Lighter coastal aqua crest
      ctx.fillStyle = '#48c6cc';
      ctx.beginPath();
      ctx.moveTo(0, h * 0.88);
      ctx.bezierCurveTo(w * 0.24, h * 0.22, w * 0.56, h * 0.76, w, h * 0.16);
      ctx.lineTo(w, h * 0.36);
      ctx.bezierCurveTo(w * 0.54, h * 0.92, w * 0.22, h * 0.38, 0, h);
      ctx.closePath();
      ctx.fill();

      // Golden-sunset orange sweeping ribbon
      ctx.strokeStyle = '#f28b3c';
      ctx.lineWidth = 10;
      ctx.beginPath();
      ctx.moveTo(w * 0.16, h * 0.45);
      ctx.bezierCurveTo(w * 0.42, h * 0.16, w * 0.66, h * 0.92, w * 0.96, h * 0.26);
      ctx.stroke();

      // Stylized turquoise Goa palm tree silhouettes
      ctx.strokeStyle = '#258a94';
      ctx.fillStyle = '#258a94';
      const drawPalm = (px, py, sc) => {
        ctx.lineWidth = 5 * sc;
        ctx.beginPath();
        ctx.moveTo(px, py);
        ctx.quadraticCurveTo(px + 8 * sc, py - 28 * sc, px + 16 * sc, py - 52 * sc);
        ctx.stroke();
        const tx = px + 16 * sc;
        const ty = py - 52 * sc;
        for (let a = 0; a < 6; a++) {
          const ang = (a / 6) * Math.PI * 2;
          ctx.lineWidth = 3 * sc;
          ctx.beginPath();
          ctx.moveTo(tx, ty);
          ctx.quadraticCurveTo(tx + Math.cos(ang) * 14 * sc, ty + Math.sin(ang) * 8 * sc - 4, tx + Math.cos(ang) * 22 * sc, ty + Math.sin(ang) * 16 * sc + 6);
          ctx.stroke();
        }
      };
      drawPalm(w * 0.64, h * 0.76, 1.0);
      drawPalm(w * 0.71, h * 0.72, 0.78);
    }, 1, 1, true);
  }

  /**
   * Loads & caches the real high-res cropped face PNG texture for any playable character / pedestrian.
   */
  getCharacterFaceTexture(charId) {
    const key = `char-face-${charId}`;
    if (this.cache.has(key)) return this.cache.get(key);
    if (!this._texLoader) this._texLoader = new THREE.TextureLoader();
    const tex = this._texLoader.load(`assets/face-${charId}.png`);
    tex.colorSpace = THREE.SRGBColorSpace;
    tex.anisotropy = 4;
    this.cache.set(key, tex);
    return tex;
  }
}
