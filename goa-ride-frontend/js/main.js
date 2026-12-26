import { loadState, saveState } from './config.js';
import { GoaTextureFactory } from './textures.js';
import { GoaEngine } from './engine.js';
import { GoaWorld } from './world.js';
import { GoaPlayerVehicle } from './vehicles.js';
import { PedestrianSystem } from './pedestrians.js';
import { GoaTraffic } from './traffic.js';
import { GoaModeManager } from './modes.js';
import { GoaAudio } from './audio.js';
import { GoaInput } from './input.js';
import { GoaMiniMap } from './minimap.js';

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

    this._cacheDom();
    this._initSystems();
    this._bindUi();
    this._syncUi();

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
    this.vehicleButtons = Array.from(document.querySelectorAll('[data-vehicle]'));
    this.btnPlay = document.getElementById('btn-play');
    this.btnMenuQuality = document.getElementById('btn-menu-quality');
    this.btnMenuAudio = document.getElementById('btn-menu-audio');
    this.menuCoins = document.getElementById('menu-coins');
    this.menuTasks = document.getElementById('menu-tasks');
    this.menuWins = document.getElementById('menu-wins');

    // HUD
    this.btnPause = document.getElementById('btn-pause');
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
    this.pauseVehicle = document.getElementById('pause-vehicle');
    this.pauseQuality = document.getElementById('pause-quality');
    this.pauseVolume = document.getElementById('pause-volume');
    this.btnResume = document.getElementById('btn-resume');
    this.btnResetRoad = document.getElementById('btn-reset-road');
    this.btnMainMenu = document.getElementById('btn-main-menu');
  }

  _initSystems() {
    this.textures = new GoaTextureFactory();
    this.engine = new GoaEngine(this.canvas, this.saved.quality);
    this.world = new GoaWorld(this.engine.scene, this.textures);
    this.vehicle = new GoaPlayerVehicle(this.engine.scene, this.textures, this.saved.vehicle);
    this.vehicle.resetTo(this.world.getSpawnTransform(0.015));

    this.pedestrians = new PedestrianSystem(this.engine.scene, this.world);
    this.traffic = new GoaTraffic(this.engine.scene, this.world);
    this.modes = new GoaModeManager(this.engine.scene, this.world);
    this.minimap = new GoaMiniMap(this.minimapCanvas, this.world.getMapData());
    this.audio = new GoaAudio(this.saved.volume, this.saved.muted);

    this.input = new GoaInput(this.touchControls, {
      onPauseToggle: () => this.togglePause(),
      onHorn: () => this.triggerHorn()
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

    this.vehicleButtons.forEach((btn) => {
      btn.addEventListener('click', () => {
        this.saved.vehicle = btn.dataset.vehicle;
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

    this.btnMenuQuality.addEventListener('click', () => {
      this.saved.quality = this.saved.quality === 'high' ? 'low' : 'high';
      this.engine.applyQuality(this.saved.quality);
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

    this.pauseVehicle.addEventListener('change', (e) => {
      this.saved.vehicle = e.target.value;
      this.vehicle.setVehicleType(this.saved.vehicle);
      saveState(this.saved);
      this._syncUi();
    });

    this.pauseQuality.addEventListener('change', (e) => {
      this.saved.quality = e.target.value;
      this.engine.applyQuality(this.saved.quality);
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
    this.vehicleButtons.forEach((b) => b.classList.toggle('active', b.dataset.vehicle === this.saved.vehicle));

    const qLabel = this.saved.quality === 'high' ? 'High' : 'Low';
    this.btnMenuQuality.textContent = `⚙️ Graphics: ${qLabel}`;
    this.pauseQuality.value = this.saved.quality;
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

  startGame(mode, reverseRace = false) {
    this.saved.mode = mode;
    this.raceReverse = reverseRace;
    saveState(this.saved);

    this.audio.init();
    this.audio.setPaused(false);
    this.vehicle.setVehicleType(this.saved.vehicle);

    // Keep ambient traffic active in Free Roam & Task Mode, clear highway during Race Mode
    this.traffic.setVisible(mode !== 'race');
    this.modes.startMode(mode, this.vehicle, this.saved.viewpointsFound, reverseRace);

    this.screen = 'PLAYING';
    this.menuOverlay.classList.add('hidden');
    this.pauseOverlay.classList.add('hidden');
    this.podiumOverlay.classList.add('hidden');
    this.hud.classList.remove('hidden');
    this.raceCountdown.classList.add('hidden');
    this.input.setPlaying(true);
    this._syncUi();

    if (mode === 'free') this.showToast('🌴 Free Roam · Find 5 Hidden Goa Viewpoints!');
    else if (mode === 'task') this.showToast('📦 Follow the Floating Arrow to Pick Up!');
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
    this.audio.playHorn(this.saved.vehicle === 'jeep');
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
    this.hudSpeed.textContent = String(this.vehicle.getSpeedKmh());
    this.hudNitroFill.style.width = `${Math.round(this.vehicle.nitro)}%`;
    this.hudZone.textContent = this.vehicle.currentZone;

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
      const inputState = this.input.getState();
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

      // Update Goan taxis, tourist buses & rental scooters
      const trafficHit = this.traffic.update(
        dt,
        this.vehicle.position,
        this.vehicle.spec.radius,
        () => this.audio.playTrafficHorn()
      );
      if (trafficHit) {
        if (this.vehicle.applyMinorPenalty(trafficHit.normalX, trafficHit.normalZ, 0.68)) {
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

      this.vehicle.updateCamera(this.engine.camera, 'play', dt, this.elapsed);
      this.audio.update(
        dt,
        Math.abs(this.vehicle.speed) / (this.vehicle.spec.maxSpeed + this.vehicle.spec.nitroBonus),
        inputState.throttle,
        this.vehicle.isBoosting,
        this.vehicle.type,
        this.elapsed
      );
      this._updateHud();
      this.minimap.render(this.vehicle, {
        traffic: this.traffic.getMinimapDots(),
        rivals: this.modes.getRivalMinimapDots(),
        waypoint: wp,
        elapsed: this.elapsed
      });
    } else {
      // Main menu live Goa showcase orbit
      this.pedestrians.update(dt, this.elapsed, this.vehicle.position, 0);
      this.traffic.update(dt, this.vehicle.position, 0.5);
      this.vehicle.updateCamera(this.engine.camera, 'menu', dt, this.elapsed);
    }

    this.engine.updateAtmosphere(this.vehicle.position, this.elapsed);
    this.engine.render();
  }
}

window.addEventListener('DOMContentLoaded', () => {
  window.__goaRideApp = new GoaRideApp();
});
