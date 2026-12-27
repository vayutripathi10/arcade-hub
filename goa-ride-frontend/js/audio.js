/**
 * Goa Ride Web Audio API Synthesizer:
 * - Dynamic engine synth (2-stroke Vespa purr vs deeper Beach Jeep rumble + Nitro surge)
 * - Ambient Arabian Sea surf + periodic gentle coastal bird chirps
 * - Horn, traffic horn, 3-2-1-GO countdown beeps, nitro whoosh, checkpoint & coin fanfare
 * Volume capped comfortably (default 0.35) to coexist with background Sonora music.
 */
export class GoaAudio {
  constructor(initialVolume = 0.35, initialMuted = false) {
    this.ctx = null;
    this.master = null;
    this.engGain = null;
    this.engOsc1 = null;
    this.engOsc2 = null;
    this.engFilter = null;
    this.surfGain = null;

    this.volume = initialVolume;
    this.muted = initialMuted;
    this.initialized = false;
    this.running = false;
    this.birdTimer = 4.5;
  }

  init() {
    if (this.initialized) {
      if (this.ctx && this.ctx.state === 'suspended') this.ctx.resume().catch(() => {});
      return;
    }
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return;

    this.ctx = new AC();
    this.master = this.ctx.createGain();
    this.master.gain.value = this.muted ? 0 : this.volume;
    this.master.connect(this.ctx.destination);

    // Engine synth
    this.engFilter = this.ctx.createBiquadFilter();
    this.engFilter.type = 'lowpass';
    this.engFilter.frequency.value = 280;
    this.engFilter.Q.value = 2.2;

    this.engGain = this.ctx.createGain();
    this.engGain.gain.value = 0.001;

    this.engOsc1 = this.ctx.createOscillator();
    this.engOsc1.type = 'sawtooth';
    this.engOsc1.frequency.value = 56;

    this.engOsc2 = this.ctx.createOscillator();
    this.engOsc2.type = 'triangle';
    this.engOsc2.frequency.value = 112;

    this.engOsc1.connect(this.engFilter);
    this.engOsc2.connect(this.engFilter);
    this.engFilter.connect(this.engGain);
    this.engGain.connect(this.master);
    this.engOsc1.start();
    this.engOsc2.start();

    // Soft ocean surf bed
    const sr = this.ctx.sampleRate;
    const buf = this.ctx.createBuffer(1, sr * 2, sr);
    const data = buf.getChannelData(0);
    let last = 0;
    for (let i = 0; i < data.length; i++) {
      last = (last + 0.04 * (Math.random() * 2 - 1)) / 1.04;
      data[i] = last * 2.1;
    }
    const src = this.ctx.createBufferSource();
    src.buffer = buf;
    src.loop = true;

    const surfFilter = this.ctx.createBiquadFilter();
    surfFilter.type = 'lowpass';
    surfFilter.frequency.value = 390;

    this.surfGain = this.ctx.createGain();
    this.surfGain.gain.value = 0.13;

    src.connect(surfFilter);
    surfFilter.connect(this.surfGain);
    this.surfGain.connect(this.master);
    src.start();

    this.initialized = true;
    this.running = true;
  }

  setVolume(v) {
    this.volume = Math.max(0, Math.min(1, v));
    if (this.master && this.ctx) {
      this.master.gain.setTargetAtTime(this.muted ? 0 : this.volume, this.ctx.currentTime, 0.05);
    }
  }

  setMuted(m) {
    this.muted = Boolean(m);
    if (this.master && this.ctx) {
      this.master.gain.setTargetAtTime(this.muted ? 0 : this.volume, this.ctx.currentTime, 0.05);
    }
  }

  setPaused(paused) {
    if (!this.ctx) return;
    if (paused) this.ctx.suspend().catch(() => {});
    else if (this.running) this.ctx.resume().catch(() => {});
  }

  update(dt, speedNorm, throttle, isBoosting, vehicleType, elapsed) {
    if (!this.initialized || !this.ctx || this.ctx.state !== 'running') return;
    const now = this.ctx.currentTime;
    const s = Math.max(0, Math.min(1.35, speedNorm));

    let base = 54;
    let span = 112;
    let harmonic = 1.98;
    let filterBase = 220;
    let filterSpan = 640;

    if (vehicleType === 'enfield') {
      // Iconic deep single-cylinder Royal Enfield thump ("dug-dug-dug")
      const thump = Math.sin(elapsed * (26 + s * 42)) * 4.5;
      base = 31 + thump;
      span = 58;
      harmonic = 2.02;
      filterBase = 185;
      filterSpan = 480;
    } else if (vehicleType === 'gt911') {
      // Aggressive high-revving flat-6 GT coupe growl
      base = 58;
      span = 158;
      harmonic = 1.5;
      filterBase = 300;
      filterSpan = 960;
    } else if (vehicleType === 'jeep') {
      base = 38;
      span = 72;
      harmonic = 1.5;
      filterBase = 210;
      filterSpan = 560;
    }

    const freq = base + s * span + throttle * 15 + (isBoosting ? 32 : 0);

    this.engOsc1.frequency.setTargetAtTime(Math.max(24, freq), now, 0.06);
    this.engOsc2.frequency.setTargetAtTime(Math.max(36, freq * harmonic), now, 0.06);
    this.engFilter.frequency.setTargetAtTime(filterBase + s * filterSpan + (isBoosting ? 380 : 0), now, 0.07);
    this.engGain.gain.setTargetAtTime(0.1 + throttle * 0.07 + s * 0.06 + (isBoosting ? 0.045 : 0), now, 0.08);

    const swell = 0.11 + (Math.sin(elapsed * 0.55) * 0.5 + 0.5) * 0.07;
    this.surfGain.gain.setTargetAtTime(swell + s * 0.05, now, 0.14);

    // Occasional gentle tropical coastal bird chirp
    this.birdTimer -= dt;
    if (this.birdTimer <= 0) {
      this.birdTimer = 5.5 + Math.random() * 6;
      if (!this.muted) this._playBirdChirp();
    }
  }

  _playBirdChirp() {
    if (!this.ctx) return;
    const now = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    const g = this.ctx.createGain();
    osc.type = 'sine';
    const f0 = 2100 + Math.random() * 500;
    osc.frequency.setValueAtTime(f0, now);
    osc.frequency.exponentialRampToValueAtTime(f0 * 1.28, now + 0.07);
    osc.frequency.exponentialRampToValueAtTime(f0 * 0.92, now + 0.16);
    g.gain.setValueAtTime(0.0005, now);
    g.gain.exponentialRampToValueAtTime(0.045, now + 0.03);
    g.gain.exponentialRampToValueAtTime(0.0005, now + 0.17);
    osc.connect(g);
    g.connect(this.master);
    osc.start(now);
    osc.stop(now + 0.18);
  }

  playHorn(vehicleType = 'vespa') {
    this.init();
    if (!this.ctx || this.muted) return;
    const now = this.ctx.currentTime;
    const g = this.ctx.createGain();
    g.gain.setValueAtTime(0.001, now);
    g.gain.exponentialRampToValueAtTime(0.24, now + 0.02);
    g.gain.setValueAtTime(0.22, now + 0.18);
    g.gain.exponentialRampToValueAtTime(0.001, now + 0.3);
    g.connect(this.master);

    const tones =
      vehicleType === 'gt911'
        ? [420, 525]
        : vehicleType === 'jeep' || vehicleType === true
          ? [340, 425]
          : vehicleType === 'enfield'
            ? [390, 490]
            : [530, 668];
    for (const f of tones) {
      const osc = this.ctx.createOscillator();
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(f, now);
      osc.connect(g);
      osc.start(now);
      osc.stop(now + 0.32);
    }
  }

  playTrafficHorn() {
    if (!this.initialized || !this.ctx || this.muted) return;
    const now = this.ctx.currentTime;
    const g = this.ctx.createGain();
    g.gain.setValueAtTime(0.001, now);
    g.gain.exponentialRampToValueAtTime(0.11, now + 0.02);
    g.gain.exponentialRampToValueAtTime(0.001, now + 0.22);
    g.connect(this.master);
    const osc = this.ctx.createOscillator();
    osc.type = 'sawtooth';
    osc.frequency.setValueAtTime(410, now);
    osc.connect(g);
    osc.start(now);
    osc.stop(now + 0.24);
  }

  playChime(freqs = [523, 659], dur = 0.22) {
    this.init();
    if (!this.ctx || this.muted) return;
    const now = this.ctx.currentTime;
    freqs.forEach((f, idx) => {
      const t = now + idx * 0.075;
      const osc = this.ctx.createOscillator();
      const g = this.ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(f, t);
      g.gain.setValueAtTime(0.001, t);
      g.gain.exponentialRampToValueAtTime(0.22, t + 0.015);
      g.gain.exponentialRampToValueAtTime(0.001, t + dur);
      osc.connect(g);
      g.connect(this.master);
      osc.start(t);
      osc.stop(t + dur + 0.02);
    });
  }

  playCountdown(isGo = false) {
    this.playChime(isGo ? [880, 1174] : [440], isGo ? 0.35 : 0.16);
  }

  playNitro() {
    this.playChime([587, 880, 1174], 0.2);
  }

  /**
   * Synthesized arcade crash / metallic impact + tire screech SFX for Accident Mode!
   */
  playCrash(heavy = false) {
    this.init();
    if (!this.ctx || this.muted) return;
    const now = this.ctx.currentTime;

    // Low bass impact thud
    const osc = this.ctx.createOscillator();
    const g = this.ctx.createGain();
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(heavy ? 120 : 160, now);
    osc.frequency.exponentialRampToValueAtTime(34, now + 0.28);
    g.gain.setValueAtTime(0.42, now);
    g.gain.exponentialRampToValueAtTime(0.001, now + 0.32);
    osc.connect(g);
    g.connect(this.master);
    osc.start(now);
    osc.stop(now + 0.34);

    // Metallic crunch white-noise burst
    const sr = this.ctx.sampleRate;
    const dur = heavy ? 0.38 : 0.26;
    const buf = this.ctx.createBuffer(1, Math.floor(sr * dur), sr);
    const data = buf.getChannelData(0);
    for (let i = 0; i < data.length; i++) {
      data[i] = (Math.random() * 2 - 1) * Math.exp(-i / (sr * 0.09));
    }
    const noise = this.ctx.createBufferSource();
    noise.buffer = buf;
    const bp = this.ctx.createBiquadFilter();
    bp.type = 'bandpass';
    bp.frequency.value = heavy ? 680 : 1150;
    bp.Q.value = 1.2;
    const ng = this.ctx.createGain();
    ng.gain.setValueAtTime(0.35, now);
    ng.gain.exponentialRampToValueAtTime(0.001, now + dur);
    noise.connect(bp);
    bp.connect(ng);
    ng.connect(this.master);
    noise.start(now);
  }

  playCoinFanfare() {
    this.playChime([587, 740, 880, 1174], 0.28);
  }

  playWarningBeep() {
    this.playChime([380, 320], 0.18);
  }
}
