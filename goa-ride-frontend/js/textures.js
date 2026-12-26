import * as THREE from 'three';

/**
 * High-Resolution Procedural Canvas Texture Factory for Goa Ride.
 * Produces realistic weathered tarmac, zebra crosswalks, Mangalore clay roof tiles,
 * Goan laterite stone walls, textured Portuguese plaster, Goan beach shack signboards,
 * "Feni & Seafood" tavern signs, and bilingual Konkani/English road signs — zero external image dependencies!
 */
export class GoaTextureFactory {
  constructor() {
    this.cache = new Map();
  }

  _makeCanvasTex(key, w, h, drawFn, repeatX = 1, repeatY = 1) {
    if (this.cache.has(key)) return this.cache.get(key);
    const canvas = document.createElement('canvas');
    canvas.width = w;
    canvas.height = h;
    const ctx = canvas.getContext('2d');
    drawFn(ctx, w, h);

    const tex = new THREE.CanvasTexture(canvas);
    tex.colorSpace = THREE.SRGBColorSpace;
    if (repeatX !== 1 || repeatY !== 1) {
      tex.wrapS = THREE.RepeatWrapping;
      tex.wrapT = THREE.RepeatWrapping;
      tex.repeat.set(repeatX, repeatY);
    }
    tex.anisotropy = 4;
    this.cache.set(key, tex);
    return tex;
  }

  getAsphaltTexture() {
    return this._makeCanvasTex('asphalt', 256, 256, (ctx, w, h) => {
      ctx.fillStyle = '#38343d';
      ctx.fillRect(0, 0, w, h);
      // Realistic asphalt aggregate grain
      for (let i = 0; i < 4200; i++) {
        const x = (i * 73) % w;
        const y = (i * 197 + Math.floor(i / 5) * 19) % h;
        const shade = 44 + ((i * 29) % 30);
        ctx.fillStyle = `rgb(${shade},${shade - 2},${shade + 4})`;
        ctx.fillRect(x, y, 2, 2);
      }
      // Subtle sun-baked coastal lane wear streaks
      ctx.fillStyle = 'rgba(255, 224, 180, 0.045)';
      ctx.fillRect(42, 0, 26, h);
      ctx.fillRect(w - 68, 0, 26, h);
      // Warm white roadside edge lines
      ctx.fillStyle = 'rgba(255, 244, 220, 0.65)';
      ctx.fillRect(8, 0, 6, h);
      ctx.fillRect(w - 14, 0, 6, h);
    }, 1, 24);
  }

  getCobbleTexture() {
    return this._makeCanvasTex('cobble', 256, 256, (ctx, w, h) => {
      ctx.fillStyle = '#6c4d41';
      ctx.fillRect(0, 0, w, h);
      const rows = 8;
      const cols = 6;
      const bh = h / rows;
      const bw = w / cols;
      for (let r = 0; r < rows; r++) {
        const off = (r % 2) * (bw * 0.5);
        for (let c = -1; c <= cols; c++) {
          const x = c * bw + off + 2;
          const y = r * bh + 2;
          const v = ((r * 17 + c * 31) & 15) - 7;
          ctx.fillStyle = `rgb(${138 + v}, ${96 + v}, ${78 + v})`;
          ctx.fillRect(x, y, bw - 4, bh - 4);
        }
      }
    }, 2, 16);
  }

  getZebraCrosswalkTexture() {
    return this._makeCanvasTex('zebra', 256, 128, (ctx, w, h) => {
      ctx.fillStyle = 'rgba(42, 38, 48, 0.85)';
      ctx.fillRect(0, 0, w, h);
      ctx.fillStyle = '#f8f3e6';
      const stripes = 6;
      const step = w / stripes;
      for (let i = 0; i < stripes; i++) {
        ctx.fillRect(i * step + 8, 12, step - 18, h - 24);
      }
    });
  }

  getMangaloreTileTexture() {
    return this._makeCanvasTex('mangalore-tile', 256, 256, (ctx, w, h) => {
      ctx.fillStyle = '#a83c24';
      ctx.fillRect(0, 0, w, h);
      const rows = 10;
      const cols = 10;
      const rh = h / rows;
      const cw = w / cols;
      for (let r = 0; r < rows; r++) {
        for (let c = 0; c < cols; c++) {
          const x = c * cw;
          const y = r * rh;
          const shade = ((r * 13 + c * 29) % 18) - 8;
          ctx.fillStyle = `rgb(${186 + shade}, ${72 + Math.floor(shade * 0.6)}, ${45 + Math.floor(shade * 0.4)})`;
          ctx.fillRect(x + 1, y + 1, cw - 2, rh - 2);
          // Curved tile ridge highlight & overlap shadow
          ctx.fillStyle = 'rgba(255, 210, 160, 0.16)';
          ctx.fillRect(x + 3, y + 2, cw * 0.35, rh - 4);
          ctx.fillStyle = 'rgba(42, 14, 8, 0.28)';
          ctx.fillRect(x, y + rh - 3, cw, 3);
        }
      }
    }, 2, 2);
  }

  getLateriteWallTexture() {
    return this._makeCanvasTex('laterite-wall', 256, 128, (ctx, w, h) => {
      ctx.fillStyle = '#5e2b20';
      ctx.fillRect(0, 0, w, h);
      const rows = 4;
      const cols = 4;
      const rh = h / rows;
      const cw = w / cols;
      for (let r = 0; r < rows; r++) {
        const off = (r % 2) * (cw * 0.5);
        for (let c = -1; c <= cols; c++) {
          const x = c * cw + off + 2;
          const y = r * rh + 2;
          const v = ((r * 19 + c * 37) % 20) - 10;
          ctx.fillStyle = `rgb(${144 + v}, ${68 + Math.floor(v * 0.5)}, ${50 + Math.floor(v * 0.4)})`;
          ctx.fillRect(x, y, cw - 4, rh - 4);
          // Laterite porous speckles
          ctx.fillStyle = 'rgba(48, 16, 10, 0.32)';
          for (let p = 0; p < 8; p++) {
            ctx.fillRect(x + ((p * 17 + r * 9) % (cw - 8)), y + ((p * 11 + c * 7) % (rh - 6)), 3, 2);
          }
        }
      }
    }, 3, 1);
  }

  getPlasterWallTexture(hexColor) {
    const key = `plaster-${hexColor}`;
    return this._makeCanvasTex(key, 256, 256, (ctx, w, h) => {
      const col = new THREE.Color(hexColor);
      const r = Math.round(col.r * 255);
      const g = Math.round(col.g * 255);
      const b = Math.round(col.b * 255);
      ctx.fillStyle = `rgb(${r},${g},${b})`;
      ctx.fillRect(0, 0, w, h);
      // Warm weathered colonial plaster mottling
      for (let i = 0; i < 650; i++) {
        const x = (i * 89) % w;
        const y = (i * 151) % h;
        const a = (i % 2 === 0) ? 0.045 : 0.035;
        ctx.fillStyle = i % 2 === 0 ? `rgba(255,248,230,${a})` : `rgba(40,20,10,${a})`;
        ctx.fillRect(x, y, 10 + (i % 14), 8 + (i % 10));
      }
      // Subtle lower stucco plinth band
      ctx.fillStyle = 'rgba(255, 250, 240, 0.25)';
      ctx.fillRect(0, h - 24, w, 24);
    });
  }

  getSignTexture(title, subtitle, bgHex, borderHex, tag = '') {
    const key = `sign-${title}-${subtitle}`;
    return this._makeCanvasTex(key, 320, 108, (ctx, w, h) => {
      ctx.fillStyle = bgHex;
      ctx.fillRect(0, 0, w, h);
      // Decorative Goan wood/tile border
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
      ctx.fillStyle = '#14533c'; // Authentic Indian highway emerald green sign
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
}
