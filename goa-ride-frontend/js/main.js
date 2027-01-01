import { loadState, saveState, CHARACTER_ROSTER, MAP_CONFIGS, CAMERA_MODES } from './config.js?v=18';
import { GoaTextureFactory } from './textures.js?v=18';
import { GoaEngine } from './engine.js?v=18';
import { GoaWorld } from './world.js?v=18';
import { GoaPlayerVehicle } from './vehicles.js?v=18';
import { PedestrianSystem } from './pedestrians.js?v=18';
import { GoaTraffic } from './traffic.js?v=18';
import { GoaModeManager } from './modes.js?v=18';
import { GoaAudio } from './audio.js?v=18';
import { GoaInput } from './input.js?v=18';
import { GoaMiniMap } from './minimap.js?v=18';

function formatTime(sec) {
  const m = Math.floor(sec / 60);
  const s = Math.floor(sec % 60);
  const ms = Math.floor((sec % 1) * 10);
  return `${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}.${ms}`;
}

function ordinal(n) {
  if (n === 1) return '1st';
  if (n === 2) return '2nd';
  if (n === 3) return '3rd';
  return `${n}th`;
}

/**
 * Goa Ride — Main Game Orchestrator
 */
class GoaRideApp {
  constructor() {
    this.saved = loadState();
    this.screen = 'MENU'; // 'MENU' | 'PLAYING' | 'PAUSED' | 'PODIUM'
    this.elapsed = 0;
    this.lastFrame = performance.now();
    this.toastTimer = null;
    this.countdownHideTimer = null;
    this.raceReverse = false;
    this._minimapAccum = 0;
    this._hudCache = { speed: '', nitro: '', zone: '', tag: '', obj: '', speedLines: '' };

    this._cacheDom();
    this._initSystems();
    this._bindUi();
    this._syncUi();

    this.showcase = null;
    if (new URLSearchParams(window.location.search).get('autorecord') === '1') {
      setTimeout(() => this._startShowcaseRecording(), 900);
    }

    this._loop = this._loop.bind(this);
    requestAnimationFrame(this._loop);
  }

  _cacheDom() {
    this.canvas = document.getElementById('game-canvas');
    this.rotatePrompt = document.getElementById('rotate-prompt');
    this.rotateTip = document.getElementById('rotate-tip');
    this.btnEnterLandscape = document.getElementById('btn-enter-landscape');
    this.btnContinuePortrait = document.getElementById('btn-continue-portrait');

    this.menuOverlay = document.getElementById('menu-overlay');
    this.pauseOverlay = document.getElementById('pause-overlay');
    this.podiumOverlay = document.getElementById('podium-overlay');
    this.hud = document.getElementById('hud');
    this.touchControls = document.getElementById('touch-controls');

    // Menu buttons
    this.modeButtons = Array.from(document.querySelectorAll('[data-mode]'));
    this.mapButtons = Array.from(document.querySelectorAll('[data-map]'));
    this.timeButtons = Array.from(document.querySelectorAll('[data-time]'));
    this.characterButtons = Array.from(document.querySelectorAll('[data-character]'));
    this.vehicleButtons = Array.from(document.querySelectorAll('[data-vehicle]'));
    this.btnPlay = document.getElementById('btn-play');
    this.btnMenuQuality = document.getElementById('btn-menu-quality');
    this.btnMenuAudio = document.getElementById('btn-menu-audio');
    this.menuCoins = document.getElementById('menu-coins');
    this.menuTasks = document.getElementById('menu-tasks');
    this.menuWins = document.getElementById('menu-wins');

    // HUD
    this.speedLines = document.getElementById('speed-lines');
    this.hudAvatar = document.getElementById('hud-avatar');
    this.hudAvatarFallback = document.getElementById('hud-avatar-fallback');
    this.btnPause = document.getElementById('btn-pause');
    this.btnCamera = document.getElementById('btn-camera');
    this.btnTime = document.getElementById('btn-time');
    this.btnHorn = document.getElementById('btn-horn');
    this.btnMute = document.getElementById('btn-mute');
    this.hudSpeed = document.getElementById('hud-speed');
    this.hudNitroFill = document.getElementById('hud-nitro-fill');
    this.hudModeTag = document.getElementById('hud-mode-tag');
    this.hudZone = document.getElementById('hud-zone');
    this.hudCoins = document.getElementById('hud-coins');
    this.hudObjective = document.getElementById('hud-objective');
    this.minimapCanvas = document.getElementById('minimap-canvas');
    this.raceCountdown = document.getElementById('race-countdown');
    this.hudToast = document.getElementById('hud-toast');

    // Podium
    this.podiumMedal = document.getElementById('podium-medal');
    this.podiumPlace = document.getElementById('podium-place');
    this.podiumTime = document.getElementById('podium-time');
    this.podiumCoins = document.getElementById('podium-coins');
    this.btnRaceReplay = document.getElementById('btn-race-replay');
    this.btnRaceNext = document.getElementById('btn-race-next');
    this.btnRaceMenu = document.getElementById('btn-race-menu');

    // Pause
    this.pauseMap = document.getElementById('pause-map');
    this.pauseCamera = document.getElementById('pause-camera');
    this.pauseTime = document.getElementById('pause-time');
    this.pauseCharacter = document.getElementById('pause-character');
    this.pauseVehicle = document.getElementById('pause-vehicle');
    this.pauseQuality = document.getElementById('pause-quality');
    this.pauseVolume = document.getElementById('pause-volume');
    this.btnResume = document.getElementById('btn-resume');
    this.btnResetRoad = document.getElementById('btn-reset-road');
    this.btnMainMenu = document.getElementById('btn-main-menu');
  }

  _initSystems() {
    this.textures = new GoaTextureFactory();
    this.engine = new GoaEngine(this.canvas, this.saved.quality, this.saved.timeOfDay);
    this.vehicle = new GoaPlayerVehicle(
      this.engine.scene,
      this.textures,
      this.saved.vehicle,
      this.saved.character,
      this.saved.quality === 'high'
    );
    this._buildMapSystems(this.saved.mapId);
    this.audio = new GoaAudio(this.saved.volume, this.saved.muted);

    this.input = new GoaInput(this.touchControls, {
      onPauseToggle: () => this.togglePause(),
      onHorn: () => this.triggerHorn(),
      onCameraCycle: () => this.cycleCameraMode()
    });

    window.addEventListener('resize', () => {
      this.engine.resize();
      // Auto-dismiss rotation hint once device rotates into landscape
      if (window.innerWidth > window.innerHeight && this.rotateTip) {
        this.rotateTip.classList.add('hidden');
      }
    });

    window.addEventListener('message', (e) => {
      if (e.data && e.data.type === 'LANDSCAPE_LOCK_RESULT') {
        if (!e.data.locked && window.innerWidth < window.innerHeight && this.rotateTip) {
          this.rotateTip.classList.remove('hidden');
        }
      } else if (e.data && e.data.type === 'GOA_KEY' && e.data.eventType === 'keydown' && e.data.code === 'KeyT' && !e.data.repeat) {
        if (this.screen !== 'PAUSED') this.cycleTimeOfDay();
      } else if (e.data && e.data.type === 'GOA_KEY' && e.data.eventType === 'keydown' && e.data.code === 'KeyC' && !e.data.repeat) {
        if (this.screen === 'PLAYING') this.cycleCameraMode();
      }
    });

    // Auto-pause on tab hidden (Arcade Hub requirement)
    document.addEventListener('visibilitychange', () => {
      if (document.hidden && this.screen === 'PLAYING') {
        this.pauseGame();
      }
    });
  }

  _bindUi() {
    this.btnEnterLandscape.addEventListener('click', () => {
      this._requestLandscapeFullscreen(true);
    });

    this.btnContinuePortrait.addEventListener('click', () => {
      this.rotatePrompt.classList.add('dismissed');
    });

    this.modeButtons.forEach((btn) => {
      btn.addEventListener('click', () => {
        this.saved.mode = btn.dataset.mode;
        saveState(this.saved);
        this._syncUi();
      });
    });

    this.mapButtons.forEach((btn) => {
      btn.addEventListener('click', () => {
        this.switchMap(btn.dataset.map);
      });
    });

    this.timeButtons.forEach((btn) => {
      btn.addEventListener('click', () => {
        this.applyTimeOfDay(btn.dataset.time, true);
      });
    });

    if (this.btnCamera) {
      this.btnCamera.addEventListener('click', () => {
        this.btnCamera.blur();
        this.cycleCameraMode();
      });
    }

    if (this.btnTime) {
      this.btnTime.addEventListener('click', () => {
        this.btnTime.blur();
        this.cycleTimeOfDay();
      });
    }

    window.addEventListener('keydown', (e) => {
      if (e.code === 'KeyT' && !e.repeat && this.screen !== 'PAUSED') {
        this.cycleTimeOfDay();
      }
    });

    this.characterButtons.forEach((btn) => {
      btn.addEventListener('click', () => {
        this.saved.character = btn.dataset.character;
        this.vehicle.setCharacter(this.saved.character);
        saveState(this.saved);
        this._syncUi();
      });
    });

    this.vehicleButtons.forEach((btn) => {
      btn.addEventListener('click', () => {
        this.saved.vehicle = btn.dataset.vehicle;
        this.vehicle.setCharacter(this.saved.character);
    this.vehicle.setVehicleType(this.saved.vehicle);
        saveState(this.saved);
        this._syncUi();
      });
    });

    this.btnPlay.addEventListener('click', () => {
      this.btnPlay.blur();
      // On mobile devices, automatically request Landscape Fullscreen on Start Ride
      if (this.input.isMobileTouch || Math.min(window.innerWidth, window.innerHeight) <= 500) {
        this._requestLandscapeFullscreen(false);
      }
      this.startGame(this.saved.mode, false);
    });

    // Graceful image fallback handlers so missing asset files never break the Garage or HUD UI
    document.querySelectorAll('.char-cutout, .vehicle-thumb').forEach((img) => {
      img.addEventListener('error', () => {
        img.style.display = 'none';
        const fb = img.parentElement && img.parentElement.querySelector('.img-fallback');
        if (fb) fb.classList.remove('hidden');
      });
    });
    if (this.hudAvatar) {
      this.hudAvatar.addEventListener('error', () => {
        this.hudAvatar.style.display = 'none';
        if (this.hudAvatarFallback) this.hudAvatarFallback.classList.remove('hidden');
      });
    }

    this.btnMenuQuality.addEventListener('click', () => {
      this.saved.quality = this.saved.quality === 'high' ? 'low' : 'high';
      this.engine.applyQuality(this.saved.quality);
      this.vehicle.setShadowQuality(this.saved.quality === 'high');
      this.traffic.setShadowQuality(this.saved.quality === 'high');
      if (this.pedestrians) this.pedestrians.setQuality(this.saved.quality === 'high');
      if (this.engine.scene.fog && this.engine.scene.fog.density) {
        this.world.setFogDensity(this.engine.scene.fog.density);
      }
      saveState(this.saved);
      this._syncUi();
    });

    this.btnMenuAudio.addEventListener('click', () => this.toggleMute());

    this.btnPause.addEventListener('click', () => {
      this.btnPause.blur();
      this.pauseGame();
    });
    this.btnHorn.addEventListener('click', () => {
      this.btnHorn.blur();
      this.triggerHorn();
    });
    this.btnMute.addEventListener('click', () => {
      this.btnMute.blur();
      this.toggleMute();
    });

    this.btnResume.addEventListener('click', () => this.resumeGame());
    this.btnResetRoad.addEventListener('click', () => {
      const near = this.world.sampleRoadXY(this.vehicle.position.x, this.vehicle.position.z);
      this.vehicle.resetTo({
        position: near.point.clone().setY(near.point.y + 0.06),
        yaw: Math.atan2(near.tangent.x, near.tangent.z)
      });
      this.resumeGame();
      this.showToast(`Reset onto ${near.zone}`);
    });
    this.btnMainMenu.addEventListener('click', () => this.returnToMenu());

    if (this.pauseMap) {
      this.pauseMap.addEventListener('change', (e) => {
        this.switchMap(e.target.value);
      });
    }

    if (this.pauseCamera) {
      this.pauseCamera.addEventListener('change', (e) => {
        this.applyCameraMode(e.target.value, true);
      });
    }

    if (this.pauseTime) {
      this.pauseTime.addEventListener('change', (e) => {
        this.applyTimeOfDay(e.target.value, true);
      });
    }

    this.pauseCharacter.addEventListener('change', (e) => {
      this.saved.character = e.target.value;
      this.vehicle.setCharacter(this.saved.character);
      saveState(this.saved);
      this._syncUi();
    });

    this.pauseVehicle.addEventListener('change', (e) => {
      this.saved.vehicle = e.target.value;
      this.vehicle.setCharacter(this.saved.character);
    this.vehicle.setVehicleType(this.saved.vehicle);
      saveState(this.saved);
      this._syncUi();
    });

    this.pauseQuality.addEventListener('change', (e) => {
      this.saved.quality = e.target.value;
      this.engine.applyQuality(this.saved.quality);
      this.vehicle.setShadowQuality(this.saved.quality === 'high');
      this.traffic.setShadowQuality(this.saved.quality === 'high');
      if (this.pedestrians) this.pedestrians.setQuality(this.saved.quality === 'high');
      if (this.engine.scene.fog && this.engine.scene.fog.density) {
        this.world.setFogDensity(this.engine.scene.fog.density);
      }
      saveState(this.saved);
      this._syncUi();
    });

    this.pauseVolume.addEventListener('input', (e) => {
      this.saved.volume = Number(e.target.value) / 100;
      if (this.saved.volume > 0 && this.saved.muted) this.saved.muted = false;
      this.audio.setVolume(this.saved.volume);
      this.audio.setMuted(this.saved.muted);
      saveState(this.saved);
      this._syncUi();
    });

    this.btnRaceReplay.addEventListener('click', () => this.startGame('race', this.raceReverse));
    this.btnRaceNext.addEventListener('click', () => this.startGame('race', !this.raceReverse));
    this.btnRaceMenu.addEventListener('click', () => this.returnToMenu());
  }

  _syncUi() {
    this.modeButtons.forEach((b) => b.classList.toggle('active', b.dataset.mode === this.saved.mode));
    this.mapButtons.forEach((b) => b.classList.toggle('active', b.dataset.map === this.saved.mapId));
    this.timeButtons.forEach((b) => b.classList.toggle('active', b.dataset.time === this.saved.timeOfDay));
    this.characterButtons.forEach((b) => b.classList.toggle('active', b.dataset.character === this.saved.character));
    this.vehicleButtons.forEach((b) => b.classList.toggle('active', b.dataset.vehicle === this.saved.vehicle));

    const timeIcons = { day: '☀️', golden: '🌅', night: '🌙' };
    if (this.btnTime) this.btnTime.textContent = timeIcons[this.saved.timeOfDay] || '🌅';
    if (this.pauseTime) this.pauseTime.value = this.saved.timeOfDay;
    if (this.pauseMap) this.pauseMap.value = this.saved.mapId;

    const charSpec = CHARACTER_ROSTER[this.saved.character] || CHARACTER_ROSTER.kabir;
    if (this.hudAvatar) {
      this.hudAvatar.style.display = '';
      if (this.hudAvatarFallback) this.hudAvatarFallback.classList.add('hidden');
      this.hudAvatar.src = charSpec.avatar || charSpec.portrait;
      this.hudAvatar.alt = charSpec.name;
    }

    const qLabel = this.saved.quality === 'high' ? 'High' : 'Low';
    this.btnMenuQuality.textContent = `⚙️ Graphics: ${qLabel}`;
    this.pauseQuality.value = this.saved.quality;
    if (this.pauseCamera) this.pauseCamera.value = this.saved.cameraMode || 'chase';
    if (this.btnCamera) {
      const camCfg = CAMERA_MODES[this.saved.cameraMode] || CAMERA_MODES.chase;
      this.btnCamera.textContent = camCfg.icon;
      this.btnCamera.title = `Camera: ${camCfg.label} (C)`;
    }
    this.pauseCharacter.value = this.saved.character;
    this.pauseVehicle.value = this.saved.vehicle;
    this.pauseVolume.value = String(Math.round(this.saved.volume * 100));

    const muted = this.saved.muted || this.saved.volume <= 0.001;
    this.btnMenuAudio.textContent = muted ? '🔇 Sound: Off' : '🔊 Sound: On';
    this.btnMute.textContent = muted ? '🔇' : '🔊';

    this.menuCoins.textContent = String(this.saved.coins);
    this.menuTasks.textContent = String(this.saved.tasksCompleted);
    this.menuWins.textContent = String(this.saved.racesWon);
    this.hudCoins.textContent = String(this.saved.coins);
  }

  async _requestLandscapeFullscreen(showTipOnFail = false) {
    // If embedded inside play-goa-ride.html, ask the parent container to enter Fullscreen & lock landscape
    if (window.parent && window.parent !== window) {
      try {
        window.parent.postMessage({ type: 'ENTER_LANDSCAPE_FULLSCREEN' }, '*');
      } catch (e) {}
    } else {
      try {
        const root = document.documentElement;
        if (root.requestFullscreen && !document.fullscreenElement) {
          await root.requestFullscreen();
        }
      } catch (e) {}
    }

    let locked = false;
    try {
      if (screen.orientation && typeof screen.orientation.lock === 'function') {
        await screen.orientation.lock('landscape');
        locked = true;
      }
    } catch (e) {
      locked = false;
    }

    if (!locked && showTipOnFail && window.innerWidth < window.innerHeight && this.rotateTip) {
      this.rotateTip.classList.remove('hidden');
    }
  }

  _buildMapSystems(mapId) {
    const valid = MAP_CONFIGS[mapId] ? mapId : 'coastal';
    if (this.world) this.world.dispose();
    if (this.pedestrians) this.pedestrians.dispose();
    if (this.traffic) this.traffic.dispose();
    if (this.modes) this.modes.dispose();

    this.world = new GoaWorld(this.engine.scene, this.textures, this.engine.sunDirection, valid);
    this.pedestrians = new PedestrianSystem(this.engine.scene, this.world, this.textures, this.saved.quality === 'high');
    this.traffic = new GoaTraffic(this.engine.scene, this.world, this.textures, this.saved.quality === 'high', this.vehicle);
    this.modes = new GoaModeManager(this.engine.scene, this.world, this.vehicle);
    this.minimap = new GoaMiniMap(this.minimapCanvas, this.world.getMapData());

    this.vehicle.resetTo(this.world.getSpawnTransform(0.015));
    this.applyTimeOfDay(this.saved.timeOfDay, false);
  }

  switchMap(mapId) {
    const valid = MAP_CONFIGS[mapId] ? mapId : 'coastal';
    if (valid === this.saved.mapId && this.world) return;
    this.saved.mapId = valid;
    saveState(this.saved);
    this._buildMapSystems(valid);
    if (this.screen === 'PLAYING' || this.screen === 'PAUSED') {
      this.traffic.setVisible(this.saved.mode !== 'race');
      this.traffic.setAccidentMode(this.saved.mode === 'accident');
      this.modes.startMode(this.saved.mode, this.vehicle, this.saved.viewpointsFound, this.raceReverse);
    }
    this._syncUi();
    const cfg = MAP_CONFIGS[valid];
    if (cfg) this.showToast(`${cfg.icon} Loaded ${cfg.name}`);
  }

  applyTimeOfDay(mode, showNotice = false) {
    const valid = ['day', 'golden', 'night'].includes(mode) ? mode : 'golden';
    this.saved.timeOfDay = valid;
    this.engine.setTimeOfDay(valid);
    this.world.setTimeOfDay(
      valid,
      this.engine.sunDirection,
      this.engine.scene.fog ? this.engine.scene.fog.color : null,
      this.engine.scene.fog ? this.engine.scene.fog.density : 0.0023
    );
    this.vehicle.setTimeOfDay(valid);
    saveState(this.saved);
    this._syncUi();
    if (showNotice && this.screen === 'PLAYING') {
      const names = { day: '☀️ Goa Sunny Day', golden: '🌅 Goa Golden Hour', night: '🌙 Goa Coastal Night' };
      this.showToast(names[valid]);
    }
  }

  cycleTimeOfDay() {
    const order = ['day', 'golden', 'night'];
    const next = order[(order.indexOf(this.saved.timeOfDay) + 1) % order.length];
    this.applyTimeOfDay(next, true);
  }

  applyCameraMode(mode, showNotice = false) {
    const valid = CAMERA_MODES[mode] ? mode : 'chase';
    this.saved.cameraMode = valid;
    saveState(this.saved);
    this._syncUi();
    if (showNotice && (this.screen === 'PLAYING' || this.screen === 'PAUSED')) {
      const cfg = CAMERA_MODES[valid];
      this.showToast(`${cfg.icon} Camera: ${cfg.label}`);
    }
  }

  cycleCameraMode() {
    const order = ['chase', 'hood', 'wide'];
    const next = order[(order.indexOf(this.saved.cameraMode || 'chase') + 1) % order.length];
    this.applyCameraMode(next, true);
  }

  startGame(mode, reverseRace = false) {
    this.saved.mode = mode;
    this.raceReverse = reverseRace;
    saveState(this.saved);

    this.audio.init();
    this.audio.setPaused(false);
    this.vehicle.setCharacter(this.saved.character);
    this.vehicle.setVehicleType(this.saved.vehicle);
    this.vehicle.setTimeOfDay(this.saved.timeOfDay);

    // Keep ambient traffic active in Free Roam, Task Mode & Accident Mode (dense!), clear during Race
    this.traffic.setVisible(mode !== 'race');
    this.traffic.setAccidentMode(mode === 'accident');
    this.modes.startMode(mode, this.vehicle, this.saved.viewpointsFound, reverseRace);

    this.screen = 'PLAYING';
    this.menuOverlay.classList.add('hidden');
    this.pauseOverlay.classList.add('hidden');
    this.podiumOverlay.classList.add('hidden');
    this.hud.classList.remove('hidden');
    this.raceCountdown.classList.add('hidden');
    window.scrollTo(0, 0);
    document.documentElement.scrollTop = 0;
    document.body.scrollTop = 0;
    const mc = this.menuOverlay.querySelector('.menu-card');
    if (mc) mc.scrollTop = 0;
    this.input.setPlaying(true);
    this._syncUi();
    setTimeout(() => this.engine.resize(), 120);

    if (mode === 'free') this.showToast('🌴 Free Roam · Find 5 Hidden Goa Viewpoints!');
    else if (mode === 'task') this.showToast('📦 Follow the Floating Arrow to Pick Up!');
    else if (mode === 'accident') this.showToast('💥 Accident Mode · Smash Traffic — Other Drivers Collapse!');
    else this.showToast('🏁 Goa Coastal Circuit · Get Ready!');
  }

  pauseGame() {
    if (this.screen !== 'PLAYING') return;
    this.screen = 'PAUSED';
    this.pauseOverlay.classList.remove('hidden');
    this.input.setPlaying(false);
    this.audio.setPaused(true);
  }

  resumeGame() {
    if (this.screen !== 'PAUSED') return;
    this.screen = 'PLAYING';
    this.pauseOverlay.classList.add('hidden');
    window.scrollTo(0, 0);
    this.input.setPlaying(true);
    this.audio.setPaused(false);
    this.lastFrame = performance.now();
  }

  togglePause() {
    if (this.screen === 'PLAYING') this.pauseGame();
    else if (this.screen === 'PAUSED') this.resumeGame();
  }

  returnToMenu() {
    this.screen = 'MENU';
    this.pauseOverlay.classList.add('hidden');
    this.podiumOverlay.classList.add('hidden');
    this.hud.classList.add('hidden');
    this.menuOverlay.classList.remove('hidden');
    this.raceCountdown.classList.add('hidden');
    this.input.setPlaying(false);
    this.audio.setPaused(true);
    if (this.speedLines) {
      this.speedLines.style.opacity = '0';
      this.speedLines.classList.remove('active');
    }
    this.vehicle.updateWaypointArrow(null, 0, 0);
    this.vehicle.resetTo(this.world.getSpawnTransform(0.015));
    this.traffic.setVisible(true);
    this._syncUi();
  }

  toggleMute() {
    this.saved.muted = !this.saved.muted;
    this.audio.setMuted(this.saved.muted);
    saveState(this.saved);
    this._syncUi();
  }

  triggerHorn() {
    this.audio.playHorn(this.saved.vehicle);
  }

  showToast(msg) {
    this.hudToast.textContent = msg;
    this.hudToast.classList.add('visible');
    clearTimeout(this.toastTimer);
    this.toastTimer = setTimeout(() => this.hudToast.classList.remove('visible'), 2300);
  }

  _showCountdown(text) {
    this.raceCountdown.textContent = text;
    this.raceCountdown.classList.remove('hidden');
    clearTimeout(this.countdownHideTimer);
    if (text === 'GO!') {
      this.countdownHideTimer = setTimeout(() => this.raceCountdown.classList.add('hidden'), 900);
    }
  }

  _handleModeEvents(events) {
    for (const ev of events) {
      if (ev.type === 'viewpoint') {
        this.saved.viewpointsFound.push(ev.viewpoint.id);
        this.saved.coins += ev.coins;
        saveState(this.saved);
        this._syncUi();
        this.audio.playCoinFanfare();
        this.showToast(`📸 Discovered ${ev.viewpoint.name}! +${ev.coins} 🪙`);
      } else if (ev.type === 'task_pickup') {
        this.audio.playChime([523, 659]);
        this.showToast(`${ev.task.icon} Picked Up! Race to ${ev.task.dropoff.name}`);
      } else if (ev.type === 'task_complete') {
        this.saved.coins += ev.coins;
        this.saved.tasksCompleted += 1;
        saveState(this.saved);
        this._syncUi();
        this.audio.playCoinFanfare();
        this.showToast(`🪙 +${ev.coins} Coins Credited! (Speed Bonus +${ev.bonus})`);
      } else if (ev.type === 'task_expired') {
        this.audio.playWarningBeep();
        this.showToast('⏱️ Time Up! Assigning next Goa delivery...');
      } else if (ev.type === 'task_assigned') {
        this.showToast(`New Task: ${ev.task.icon} ${ev.task.title}`);
      } else if (ev.type === 'race_countdown') {
        this._showCountdown(ev.label);
        this.audio.playCountdown(false);
      } else if (ev.type === 'race_go') {
        this._showCountdown('GO!');
        this.audio.playCountdown(true);
      } else if (ev.type === 'nitro_pickup') {
        this.audio.playNitro();
        this.showToast('⚡ Nitro Refilled!');
      } else if (ev.type === 'race_checkpoint') {
        this.audio.playChime([659, 880], 0.16);
      } else if (ev.type === 'race_finish') {
        this.saved.coins += ev.coins;
        if (ev.rank === 1) this.saved.racesWon += 1;
        saveState(this.saved);
        this._syncUi();
        this.audio.playCoinFanfare();
        this._openPodium(ev);
      }
    }
  }

  _openPodium(ev) {
    this.screen = 'PODIUM';
    this.input.setPlaying(false);
    this.audio.setPaused(true);
    const medals = ['🥇', '🥈', '🥉', '🏁', '🏁'];
    this.podiumMedal.textContent = medals[Math.min(medals.length - 1, ev.rank - 1)];
    this.podiumPlace.textContent = `${ordinal(ev.rank)} Place! (${ev.rank}/${ev.total})`;
    this.podiumTime.textContent = formatTime(ev.time);
    this.podiumCoins.textContent = `🪙 +${ev.coins}`;
    this.podiumOverlay.classList.remove('hidden');
  }

  _updateHud() {
    const spdStr = String(this.vehicle.getSpeedKmh());
    if (this._hudCache.speed !== spdStr) {
      this._hudCache.speed = spdStr;
      this.hudSpeed.textContent = spdStr;
    }
    const nitroStr = `${Math.round(this.vehicle.nitro)}%`;
    if (this._hudCache.nitro !== nitroStr) {
      this._hudCache.nitro = nitroStr;
      this.hudNitroFill.style.width = nitroStr;
    }
    if (this._hudCache.zone !== this.vehicle.currentZone) {
      this._hudCache.zone = this.vehicle.currentZone;
      this.hudZone.textContent = this.vehicle.currentZone;
    }

    // Subtle NFS radial speed-lines along viewport edges during Nitro or >85% top speed
    if (this.speedLines) {
      const ratio = this.vehicle.getSpeedRatio();
      let intensity = 0;
      if (this.vehicle.isBoosting) {
        intensity = 0.72;
      } else if (ratio > 0.85) {
        intensity = Math.min(0.48, ((ratio - 0.85) / 0.2) * 0.48);
      }
      const opStr = intensity.toFixed(2);
      if (this._hudCache.speedLines !== opStr) {
        this._hudCache.speedLines = opStr;
        this.speedLines.style.opacity = opStr;
        this.speedLines.classList.toggle('active', intensity > 0.05);
      }
    }

    if (this.modes.mode === 'free') {
      this.hudModeTag.textContent = 'FREE ROAM';
      this.hudModeTag.className = 'mode-tag';
      const found = this.saved.viewpointsFound.length;
      this.hudObjective.textContent = `Scenic Viewpoints Discovered: ${found} / ${this.modes.viewpoints.length}`;
    } else if (this.modes.mode === 'task') {
      const task = this.modes.currentTask;
      if (task && this.modes.taskStage !== 'COOLDOWN') {
        const isPick = this.modes.taskStage === 'PICKUP';
        const stop = isPick ? task.pickup : task.dropoff;
        const dist = Math.round(Math.hypot(stop.x - this.vehicle.position.x, stop.z - this.vehicle.position.z));
        this.hudModeTag.textContent = isPick ? 'PICKUP' : `DROP-OFF · ${Math.ceil(task.timeLeft)}s`;
        this.hudModeTag.className = `mode-tag${isPick ? '' : ' gold'}`;
        this.hudObjective.textContent = `${task.icon} ${task.title} → ${stop.name} (${dist} m)`;
      } else {
        this.hudModeTag.textContent = 'TASK MODE';
        this.hudModeTag.className = 'mode-tag gold';
        this.hudObjective.textContent = 'Next Goa delivery incoming...';
      }
    } else if (this.modes.mode === 'accident') {
      this.hudModeTag.textContent = this.modes.accidentCombo > 1 ? `💥 COMBO x${this.modes.accidentCombo}` : '💥 ACCIDENT';
      this.hudModeTag.className = 'mode-tag gold';
      this.hudObjective.textContent = `Crashes: ${this.modes.accidentCount} • Earned: +${this.modes.accidentCoins} 🪙 • Smash traffic!`;
    } else if (this.modes.mode === 'race') {
      const pos = this.modes.getPlayerRacePosition(this.vehicle);
      const cpTarget = this.modes.getActiveWaypoint();
      const dist = cpTarget
        ? Math.round(Math.hypot(cpTarget.x - this.vehicle.position.x, cpTarget.z - this.vehicle.position.z))
        : 0;
      this.hudModeTag.textContent = `${ordinal(pos.rank)} / ${pos.total}`;
      this.hudModeTag.className = 'mode-tag gold';
      this.hudObjective.textContent = `Lap ${this.modes.playerLap}/${this.modes.totalLaps} • CP ${(this.modes.playerPassedCps % this.modes.checkpointsPerLap) + 1}/${this.modes.checkpointsPerLap} • ${dist} m`;
    }
  }

  _loop(now) {
    requestAnimationFrame(this._loop);

    const rawDt = (now - this.lastFrame) / 1000;
    this.lastFrame = now;
    const dt = Math.min(Math.max(rawDt, 0.001), 0.05);

    if (this.screen === 'PAUSED' || this.screen === 'PODIUM') {
      this.engine.render();
      return;
    }

    this.elapsed += dt;
    this.world.update(this.elapsed);

    if (this.screen === 'PLAYING') {
      const inputState = this.showcase ? this._computeShowcaseInput(dt) : this.input.getState();
      const raceLocked = this.modes.mode === 'race' && this.modes.raceState === 'COUNTDOWN';
      this.vehicle.update(dt, inputState, this.world, this.elapsed, raceLocked);

      // Update pedestrians with smart collision avoidance
      const pedBump = this.pedestrians.update(dt, this.elapsed, this.vehicle.position, this.vehicle.speed);
      if (pedBump) {
        if (this.vehicle.applyMinorPenalty(pedBump.normalX, pedBump.normalZ, 0.58)) {
          this.audio.playWarningBeep();
          this.showToast('🚶 Watch out for pedestrians! Slow down');
        }
      }

      // Update Goan taxis, tourist buses & rental scooters (with Accident Mode collapse physics!)
      const trafficHit = this.traffic.update(
        dt,
        this.vehicle.position,
        this.vehicle.spec.radius,
        () => this.audio.playTrafficHorn(),
        this.vehicle.speed
      );
      if (trafficHit) {
        if (trafficHit.crashed) {
          this.audio.playCrash(!trafficHit.isScooter);
          // Player stays upright & armored — light shake & slight momentum bump while OTHER driver collapses!
          this.vehicle.applyMinorPenalty(trafficHit.normalX, trafficHit.normalZ, this.modes.mode === 'accident' ? 0.86 : 0.72);
          if (this.modes.mode === 'accident') {
            const res = this.modes.registerAccidentCrash(trafficHit.reward);
            this.saved.coins += res.coins;
            this.saved.takedowns = (this.saved.takedowns || 0) + 1;
            saveState(this.saved);
            this._syncUi();
            this.showToast(`💥 ${trafficHit.vehicleName} Crashed! x${res.combo} (+${res.coins} 🪙)`);
          } else {
            this.saved.coins += 20;
            saveState(this.saved);
            this._syncUi();
            this.showToast(`💥 ${trafficHit.vehicleName} Collapsed! +20 🪙`);
          }
        } else if (this.vehicle.applyMinorPenalty(trafficHit.normalX, trafficHit.normalZ, 0.68)) {
          this.audio.playWarningBeep();
          this.showToast(`🚕 Careful around ${trafficHit.vehicleName}!`);
        }
      }

      // Update active Game Mode (Free Roam / Task / Race)
      const events = this.modes.update(dt, this.elapsed, this.vehicle, this.saved.viewpointsFound);
      this._handleModeEvents(events);

      // Update 3D floating directional arrow above player vehicle!
      const wp = this.modes.getActiveWaypoint();
      this.vehicle.updateWaypointArrow(wp, wp ? wp.colorHex : 0xffd166, this.elapsed);

      this.vehicle.updateCamera(this.engine.camera, 'play', dt, this.elapsed, this.saved.cameraMode);
      this.audio.update(
        dt,
        Math.abs(this.vehicle.speed) / (this.vehicle.spec.maxSpeed + this.vehicle.spec.nitroBonus),
        inputState.throttle,
        this.vehicle.isBoosting,
        this.vehicle.type,
        this.elapsed
      );
      this._updateHud();
      // Throttle 2D canvas minimap redraw to 20 Hz for silky 60 FPS on Mobile Chrome
      this._minimapAccum += dt;
      if (this._minimapAccum >= 0.05) {
        this._minimapAccum = 0;
        this.minimap.render(this.vehicle, {
          traffic: this.traffic.getMinimapDots(),
          rivals: this.modes.getRivalMinimapDots(),
          waypoint: wp,
          elapsed: this.elapsed
        });
      }
    } else {
      // Main menu live Goa showcase orbit
      this.pedestrians.update(dt, this.elapsed, this.vehicle.position, 0);
      this.traffic.update(dt, this.vehicle.position, 0.5);
      this.vehicle._syncTransform(this.elapsed);
      this.vehicle.updateCamera(this.engine.camera, 'menu', dt, this.elapsed);
    }

    this.engine.updateAtmosphere(this.vehicle.position, this.elapsed);
    this.engine.render();

    if (this.showcase && this.showcase.active) {
      this._stepShowcaseRecording(dt);
    }
  }

  _startShowcaseRecording() {
    if (this.showcase || typeof MediaRecorder === 'undefined') return;
    const recCanvas = document.createElement('canvas');
    recCanvas.width = 1280;
    recCanvas.height = 720;
    const ctx = recCanvas.getContext('2d');

    const mime = MediaRecorder.isTypeSupported('video/webm;codecs=vp9')
      ? 'video/webm;codecs=vp9'
      : 'video/webm';
    const stream = recCanvas.captureStream(30);
    const recorder = new MediaRecorder(stream, { mimeType: mime, videoBitsPerSecond: 4500000 });
    const chunks = [];
    recorder.ondataavailable = (e) => {
      if (e.data && e.data.size > 0) chunks.push(e.data);
    };
    recorder.onstop = () => {
      const blob = new Blob(chunks, { type: 'video/webm' });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = 'goa-ride-v9-showcase.webm';
      document.body.appendChild(a);
      a.click();
      a.remove();
      document.body.dataset.recordingStatus = 'done';
      this.showToast(`🎬 Showcase Clip Saved (${Math.round(blob.size / 1024)} KB)`);
    };

    // Preload avatar images for crisp HUD compositing
    const avatarImgs = {};
    for (const id of Object.keys(CHARACTER_ROSTER)) {
      const im = new Image();
      im.src = CHARACTER_ROSTER[id].avatar;
      avatarImgs[id] = im;
    }

    // Start in Showroom 1: Royal Enfield 350 + Maya
    this.saved.vehicle = 'enfield';
    this.saved.character = 'maya';
    this.vehicle.setCharacter('maya');
    this.vehicle.setVehicleType('enfield');
    this.vehicle.resetTo(this.world.getSpawnTransform(0.015));
    this.menuOverlay.classList.add('hidden');
    this._syncUi();

    document.body.dataset.recordingStatus = 'recording';
    recorder.start(250);
    this.showcase = {
      active: true,
      t: 0,
      stage: 0,
      duration: 15.0,
      recCanvas,
      ctx,
      recorder,
      avatarImgs,
      caption: 'ROYAL ENFIELD CLASSIC 350 · MAYA',
      subcaption: 'Goa Ride V7 · Golden Hour & Tilting Helmet'
    };
  }

  _computeShowcaseInput() {
    // Smooth coastal-loop lane-following autopilot
    const loop = this.world.roads[0];
    const near = this.world.sampleRoadXY(this.vehicle.position.x, this.vehicle.position.z);
    const lookT = ((near.t || 0) + 0.025) % 1;
    const ahead = loop.curve.getPointAt(lookT);
    const desiredYaw = Math.atan2(ahead.x - this.vehicle.position.x, ahead.z - this.vehicle.position.z);
    let diff = desiredYaw - this.vehicle.yaw;
    while (diff > Math.PI) diff -= Math.PI * 2;
    while (diff < -Math.PI) diff += Math.PI * 2;
    const steer = Math.max(-1, Math.min(1, -diff * 2.2));
    const nitro = (this.showcase.t > 7.2 && this.showcase.t < 9.8) || (this.showcase.t > 11.4 && this.showcase.t < 14.5);
    return { throttle: 1, brake: 0, steer, nitro };
  }

  _stepShowcaseRecording(dt) {
    const sc = this.showcase;
    sc.t += dt;

    // Choreographed 4-scene showcase transitions
    if (sc.stage === 0 && sc.t >= 2.8) {
      sc.stage = 1;
      this.saved.vehicle = 'gt911';
      this.saved.character = 'kabir';
      this.vehicle.setCharacter('kabir');
      this.vehicle.setVehicleType('gt911');
      sc.caption = 'MIDNIGHT 911 GT · KABIR';
      sc.subcaption = '4-Point LED Matrix · Yellow Brake Calipers & Clearcoat';
      this._syncUi();
    } else if (sc.stage === 1 && sc.t >= 5.6) {
      sc.stage = 2;
      this.saved.vehicle = 'enfield';
      this.saved.character = 'maya';
      this.startGame('free', false);
      this.vehicle.resetTo(this.world.getSpawnTransform(0.015));
      sc.caption = 'ROYAL ENFIELD 350 · LIVE COASTAL RIDE';
      sc.subcaption = 'Baga Beach Road · PBR Wet Asphalt, Surf Foam & Signals';
    } else if (sc.stage === 2 && sc.t >= 10.3) {
      sc.stage = 3;
      this.saved.vehicle = 'gt911';
      this.saved.character = 'kabir';
      this.vehicle.setCharacter('kabir');
      this.vehicle.setVehicleType('gt911');
      this.vehicle.addNitro(100);
      sc.caption = 'MIDNIGHT 911 GT · NITRO COASTAL SPRINT';
      sc.subcaption = 'Golden Hour Bloom · Dynamic FOV & Twin Nitro Plumes';
      this._syncUi();
    }

    // Composite WebGL frame + radial Nitro speed-lines + sleek HUD onto 1280x720 recording canvas
    const { ctx, recCanvas } = sc;
    ctx.drawImage(this.canvas, 0, 0, recCanvas.width, recCanvas.height);

    if (this.screen === 'PLAYING' && (this.vehicle.isBoosting || this.vehicle.getSpeedRatio() > 0.85)) {
      ctx.save();
      ctx.translate(recCanvas.width * 0.5, recCanvas.height * 0.5);
      const count = 34;
      for (let i = 0; i < count; i++) {
        const ang = (i / count) * Math.PI * 2 + sc.t * 1.4;
        const rIn = 340 + ((i * 37) % 110);
        const rOut = 760;
        ctx.strokeStyle = i % 2 === 0 ? 'rgba(255, 224, 152, 0.28)' : 'rgba(56, 249, 255, 0.25)';
        ctx.lineWidth = 2.2;
        ctx.beginPath();
        ctx.moveTo(Math.cos(ang) * rIn, Math.sin(ang) * rIn);
        ctx.lineTo(Math.cos(ang) * rOut, Math.sin(ang) * rOut);
        ctx.stroke();
      }
      ctx.restore();
    }

    // Top-left active rider avatar + live telemetry bar
    const charSpec = CHARACTER_ROSTER[this.saved.character] || CHARACTER_ROSTER.kabir;
    const av = sc.avatarImgs[charSpec.id];
    ctx.save();
    ctx.fillStyle = 'rgba(18, 13, 28, 0.78)';
    ctx.strokeStyle = 'rgba(255, 209, 102, 0.52)';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.roundRect(22, 18, 360, 62, 14);
    ctx.fill();
    ctx.stroke();

    if (av && av.complete && av.naturalWidth > 0) {
      ctx.save();
      ctx.beginPath();
      ctx.arc(54, 49, 22, 0, Math.PI * 2);
      ctx.clip();
      ctx.drawImage(av, 32, 27, 44, 44);
      ctx.restore();
      ctx.strokeStyle = '#ffd166';
      ctx.lineWidth = 2.5;
      ctx.beginPath();
      ctx.arc(54, 49, 22, 0, Math.PI * 2);
      ctx.stroke();
    }

    ctx.fillStyle = '#ffd166';
    ctx.font = '900 13px Outfit, sans-serif';
    ctx.fillText(`GOA RIDE V9 · ${charSpec.name.toUpperCase()}`, 88, 39);
    ctx.fillStyle = '#fffaf2';
    ctx.font = '800 18px Outfit, sans-serif';
    const spdStr = this.screen === 'PLAYING' ? `${this.vehicle.getSpeedKmh()} km/h · ${this.vehicle.currentZone}` : '3D Garage Showcase · Golden Hour';
    ctx.fillText(spdStr, 88, 63);

    // Top-right circular minimap when driving
    if (this.screen === 'PLAYING' && this.minimapCanvas) {
      ctx.save();
      ctx.beginPath();
      ctx.arc(1214, 72, 48, 0, Math.PI * 2);
      ctx.clip();
      ctx.drawImage(this.minimapCanvas, 1166, 24, 96, 96);
      ctx.restore();
      ctx.strokeStyle = '#ffd166';
      ctx.lineWidth = 2.5;
      ctx.beginPath();
      ctx.arc(1214, 72, 48, 0, Math.PI * 2);
      ctx.stroke();
    }

    // Bottom-left cinematic caption card
    ctx.fillStyle = 'rgba(18, 13, 28, 0.8)';
    ctx.strokeStyle = 'rgba(255, 209, 102, 0.48)';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.roundRect(22, 636, 460, 62, 14);
    ctx.fill();
    ctx.stroke();

    ctx.fillStyle = '#ffd166';
    ctx.font = '900 16px Outfit, sans-serif';
    ctx.fillText(sc.caption, 38, 662);
    ctx.fillStyle = '#ebd3bc';
    ctx.font = '600 13px sans-serif';
    ctx.fillText(sc.subcaption, 38, 684);
    ctx.restore();

    if (sc.t >= sc.duration) {
      sc.active = false;
      sc.recorder.stop();
    }
  }
}

window.addEventListener('DOMContentLoaded', () => {
  window.__goaRideApp = new GoaRideApp();
});
