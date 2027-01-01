// ============================================================================
// PIXEL KINGDOM QUEST — Retro 8-Bit & Neon Side-Scrolling Platformer
// Option 3: Sunny 8-Bit Meadow -> Neon Cavern -> Cyber Skyway -> Magma Boss
// ============================================================================

const canvas = document.getElementById('gameCanvas');
const ctx = canvas.getContext('2d');

const LOGICAL_W = 800;
const LOGICAL_H = 450;
const TILE = 32;
canvas.width = LOGICAL_W;
canvas.height = LOGICAL_H;

// HUD DOM
const uiScore = document.getElementById('ui-score');
const uiCoins = document.getElementById('ui-coins');
const uiLives = document.getElementById('ui-lives');
const uiPowerBadge = document.getElementById('ui-power-badge');
const uiTime = document.getElementById('ui-time');
const uiWorldBadge = document.getElementById('ui-world-badge');
const mainMenu = document.getElementById('mainMenu');
const pauseMenu = document.getElementById('pauseMenu');
const endMenu = document.getElementById('endMenu');
const btnPause = document.getElementById('btn-pause');
const btnMute = document.getElementById('btn-mute');
const btnFs = document.getElementById('btn-fs');
const btnFire = document.getElementById('btn-fire');

// ============================================================================
// 1. 8-BIT CHIPTUNE WEB AUDIO SYNTHESIZER
// ============================================================================
class RetroPlatformSynth {
    constructor() {
        this.ctx = null;
        this.muted = localStorage.getItem('arcadeHubMuted') === 'true';
    }

    init() {
        if (!this.ctx) {
            const AudioCtx = window.AudioContext || window.webkitAudioContext;
            if (AudioCtx) this.ctx = new AudioCtx();
        }
        if (this.ctx && this.ctx.state === 'suspended') {
            this.ctx.resume().catch(() => {});
        }
    }

    playTone(freqStart, freqEnd, dur, type = 'square', vol = 0.11, delay = 0) {
        if (this.muted) return;
        this.init();
        if (!this.ctx) return;
        const t = this.ctx.currentTime + delay;
        const osc = this.ctx.createOscillator();
        const g = this.ctx.createGain();
        osc.type = type;
        osc.frequency.setValueAtTime(freqStart, t);
        if (freqEnd !== freqStart) {
            osc.frequency.exponentialRampToValueAtTime(Math.max(40, freqEnd), t + dur);
        }
        g.gain.setValueAtTime(vol, t);
        g.gain.exponentialRampToValueAtTime(0.001, t + dur);
        osc.connect(g);
        g.connect(this.ctx.destination);
        osc.start(t);
        osc.stop(t + dur + 0.015);
    }

    playJump(isBig) {
        this.playTone(isBig ? 220 : 280, isBig ? 540 : 680, 0.16, 'square', 0.09);
    }
    playCoin() {
        this.playTone(987.77, 987.77, 0.07, 'square', 0.1, 0);
        this.playTone(1318.51, 1318.51, 0.22, 'square', 0.1, 0.065);
    }
    playBump() {
        this.playTone(140, 75, 0.09, 'triangle', 0.14);
    }
    playBrickBreak() {
        this.playTone(260, 80, 0.12, 'sawtooth', 0.12, 0);
        this.playTone(180, 60, 0.1, 'square', 0.1, 0.04);
    }
    playPowerUp() {
        const notes = [392, 493.88, 587.33, 783.99, 987.77, 1174.66];
        notes.forEach((f, i) => this.playTone(f, f, 0.08, 'square', 0.09, i * 0.055));
    }
    playStomp() {
        this.playTone(420, 140, 0.11, 'triangle', 0.15);
    }
    playKick() {
        this.playTone(220, 520, 0.1, 'square', 0.12);
    }
    playFireball() {
        this.playTone(720, 210, 0.11, 'sawtooth', 0.09);
    }
    playSpring() {
        this.playTone(240, 960, 0.22, 'triangle', 0.13);
    }
    playHurt() {
        this.playTone(360, 110, 0.28, 'sawtooth', 0.14);
    }
    playOneUp() {
        const notes = [659.25, 783.99, 1318.51, 1046.5, 1174.66, 1567.98];
        notes.forEach((f, i) => this.playTone(f, f, 0.09, 'square', 0.09, i * 0.07));
    }
    playStageClear() {
        const fanfare = [523.25, 659.25, 783.99, 1046.5, 783.99, 1046.5];
        const times = [0, 0.11, 0.22, 0.34, 0.52, 0.66];
        fanfare.forEach((f, i) => this.playTone(f, f, i === fanfare.length - 1 ? 0.45 : 0.1, 'square', 0.1, times[i]));
    }
    playBossHit() {
        this.playTone(180, 65, 0.22, 'sawtooth', 0.16);
    }
}

const synth = new RetroPlatformSynth();

// ============================================================================
// 2. WORLD DEFINITIONS & LEVEL GENERATOR (4 DISTINCT WORLDS)
// ============================================================================
// Tile legend:
// '.' = Air, 'G' = Ground, 'B' = Brick, '?' = Mystery Coin, 'M' = Mystery PowerUp (Mushroom/Fire),
// 'S' = Solid Stone Block, 'P' = Pipe Body, 'T' = Pipe Top, 'L' = Lava, '^' = Spring Pad, '*' = Star Block

function buildWorldData(worldIdx) {
    const H = 14; // rows 0..13 (y = 0..448)
    const W = worldIdx === 3 ? 96 : 112; // columns
    const grid = Array.from({ length: H }, () => Array(W).fill('.'));

    const fillGround = (c1, c2, rowStart = 12) => {
        for (let c = c1; c <= c2 && c < W; c++) {
            for (let r = rowStart; r < H; r++) grid[r][c] = 'G';
        }
    };
    const setTile = (r, c, ch) => {
        if (r >= 0 && r < H && c >= 0 && c < W) grid[r][c] = ch;
    };
    const addPipe = (c, height) => {
        const topRow = 12 - height;
        setTile(topRow, c, 'T');
        setTile(topRow, c + 1, 'T');
        for (let r = topRow + 1; r < 12; r++) {
            setTile(r, c, 'P');
            setTile(r, c + 1, 'P');
        }
    };
    const addStairs = (startCol, height, ascending = true) => {
        for (let i = 0; i < height; i++) {
            const c = startCol + i;
            const colH = ascending ? (i + 1) : (height - i);
            for (let r = 12 - colH; r < 12; r++) setTile(r, c, 'S');
        }
    };

    const enemies = [];
    const coins = [];
    const movingPlatforms = [];
    let boss = null;
    let flagCol = W - 10;

    if (worldIdx === 0) {
        // WORLD 1-1: CLASSIC SUNNY 8-BIT MEADOW
        fillGround(0, 32);
        fillGround(35, 62);
        fillGround(65, W - 1);

        // First iconic ? and brick cluster
        setTile(8, 12, '?');
        setTile(8, 16, 'B'); setTile(8, 17, 'M'); setTile(8, 18, 'B'); setTile(8, 19, '?'); setTile(8, 20, 'B');
        setTile(4, 18, '?');

        // Pipes
        addPipe(24, 2);
        addPipe(38, 3);
        addPipe(52, 2);

        // Brick bridge & coins
        for (let c = 43; c <= 48; c++) setTile(8, c, 'B');
        setTile(8, 45, '?');
        for (let c = 44; c <= 47; c++) coins.push({ x: c * TILE + 16, y: 6 * TILE + 16 });

        // Raised coin shelf & powerup
        setTile(8, 69, 'B'); setTile(8, 70, 'M'); setTile(8, 71, 'B');
        setTile(5, 74, '*'); // Secret Star block!
        for (let c = 77; c <= 81; c++) {
            setTile(8, c, 'B');
            coins.push({ x: c * TILE + 16, y: 7 * TILE + 16 });
        }

        // Classic staircase before flagpole
        addStairs(86, 4, true);
        addStairs(91, 4, false);
        addStairs(96, 4, true);
        flagCol = 102;

        // Enemies
        enemies.push(
            { type: 'shroom', x: 18 * TILE, y: 11 * TILE, dir: -1 },
            { type: 'shroom', x: 30 * TILE, y: 11 * TILE, dir: -1 },
            { type: 'shell',  x: 46 * TILE, y: 11 * TILE, dir: -1 },
            { type: 'shroom', x: 58 * TILE, y: 11 * TILE, dir: -1 },
            { type: 'shroom', x: 72 * TILE, y: 11 * TILE, dir: -1 },
            { type: 'shell',  x: 80 * TILE, y: 11 * TILE, dir: -1 }
        );
    } else if (worldIdx === 1) {
        // WORLD 2-1: NEON CRYSTAL CAVERN (Underground Neon Cave!)
        fillGround(0, 26);
        fillGround(29, 54);
        fillGround(57, 82);
        fillGround(85, W - 1);

        // Underground brick ceiling (with sky opening near exit)
        for (let c = 0; c < 92; c++) setTile(1, c, 'S');

        setTile(8, 10, 'M');
        for (let c = 14; c <= 19; c++) setTile(8, c, 'B');
        setTile(8, 16, '?'); setTile(8, 17, '?');

        // Upper neon skybridge with bonus coins
        for (let c = 21; c <= 33; c++) {
            setTile(5, c, 'B');
            coins.push({ x: c * TILE + 16, y: 4 * TILE + 16 });
        }

        addPipe(35, 3);
        addPipe(49, 2);

        // Shell bowling alley!
        setTile(8, 59, 'B'); setTile(8, 60, 'M'); setTile(8, 61, 'B');
        setTile(8, 65, '?'); setTile(8, 66, '?');
        for (let c = 68; c <= 74; c++) coins.push({ x: c * TILE + 16, y: 10 * TILE + 16 });

        addPipe(89, 2);
        addStairs(94, 4, true);
        flagCol = 101;

        enemies.push(
            { type: 'shell',  x: 16 * TILE, y: 11 * TILE, dir: -1 },
            { type: 'shroom', x: 24 * TILE, y: 4 * TILE, dir: 1 },
            { type: 'shell',  x: 42 * TILE, y: 11 * TILE, dir: -1 },
            { type: 'shroom', x: 62 * TILE, y: 11 * TILE, dir: -1 },
            { type: 'shroom', x: 66 * TILE, y: 11 * TILE, dir: -1 },
            { type: 'shell',  x: 76 * TILE, y: 11 * TILE, dir: -1 },
            { type: 'shroom', x: 87 * TILE, y: 11 * TILE, dir: -1 }
        );
    } else if (worldIdx === 2) {
        // WORLD 3-1: CYBER SKYWAY (Floating Platforms + Spring Pads + Moving Lifts)
        fillGround(0, 18);
        fillGround(92, W - 1);

        setTile(8, 10, 'M');
        setTile(8, 12, '?');
        setTile(11, 16, '^'); // Spring pad launch!

        // Elevated island 1
        for (let c = 20; c <= 27; c++) setTile(8, c, 'S');
        setTile(4, 23, '?'); setTile(4, 24, '*');
        coins.push({ x: 22 * TILE + 16, y: 7 * TILE + 16 }, { x: 25 * TILE + 16, y: 7 * TILE + 16 });

        // Moving Sky Lift 1
        movingPlatforms.push({ x: 30 * TILE, y: 9 * TILE, w: 3 * TILE, h: 14, minX: 29 * TILE, maxX: 37 * TILE, vx: 1.6, vy: 0 });

        // Elevated island 2
        for (let c = 41; c <= 52; c++) setTile(9, c, 'S');
        setTile(5, 45, 'B'); setTile(5, 46, 'M'); setTile(5, 47, 'B');
        setTile(8, 51, '^');

        // High cloud deck
        for (let c = 55; c <= 64; c++) {
            setTile(6, c, 'B');
            coins.push({ x: c * TILE + 16, y: 5 * TILE + 16 });
        }

        // Moving Sky Lift 2 & 3
        movingPlatforms.push({ x: 67 * TILE, y: 8 * TILE, w: 3 * TILE, h: 14, minX: 66 * TILE, maxX: 74 * TILE, vx: -1.8, vy: 0 });
        for (let c = 78; c <= 87; c++) setTile(9, c, 'S');
        setTile(5, 82, '?'); setTile(5, 83, '?');

        addStairs(94, 4, true);
        flagCol = 102;

        enemies.push(
            { type: 'shroom', x: 23 * TILE, y: 7 * TILE, dir: -1 },
            { type: 'shell',  x: 45 * TILE, y: 8 * TILE, dir: -1 },
            { type: 'shroom', x: 60 * TILE, y: 5 * TILE, dir: -1 },
            { type: 'shell',  x: 82 * TILE, y: 8 * TILE, dir: -1 }
        );
    } else {
        // WORLD 4-1: MAGMA BOSS CITADEL (Lava Pits + IGNIS REX Boss Arena!)
        fillGround(0, 18);
        fillGround(22, 34);
        fillGround(38, 52);
        fillGround(56, W - 1);

        // Lava pools in gaps
        for (let r = 12; r < H; r++) {
            for (let c = 19; c <= 21; c++) grid[r][c] = 'L';
            for (let c = 35; c <= 37; c++) grid[r][c] = 'L';
            for (let c = 53; c <= 55; c++) grid[r][c] = 'L';
        }

        // Fortress ceiling
        for (let c = 0; c < W; c++) setTile(1, c, 'S');

        setTile(8, 10, 'M'); // Mushroom or Fire Flower
        setTile(8, 13, 'M'); // Second upgrade straight to Fire Flower!
        setTile(8, 14, '?');

        movingPlatforms.push({ x: 19 * TILE, y: 9 * TILE, w: 3 * TILE, h: 14, minX: 18 * TILE, maxX: 22 * TILE, vx: 1.3, vy: 0 });

        for (let c = 26; c <= 31; c++) setTile(8, c, 'B');
        setTile(8, 28, '*');

        setTile(8, 43, 'M');
        setTile(8, 45, '?');
        setTile(11, 51, '^');

        // Boss Arena (Cols 58..92)
        for (let c = 62; c <= 66; c++) setTile(8, c, 'S'); // Left jump platform
        for (let c = 76; c <= 80; c++) setTile(8, c, 'S'); // Right jump platform
        setTile(5, 71, 'M'); // Bonus mid-fight Fire Flower!
        flagCol = W - 5;

        enemies.push(
            { type: 'shell',  x: 28 * TILE, y: 11 * TILE, dir: -1 },
            { type: 'shroom', x: 46 * TILE, y: 11 * TILE, dir: -1 }
        );

        boss = {
            x: 78 * TILE,
            y: 10 * TILE,
            w: 54,
            h: 58,
            vx: -1.8,
            vy: 0,
            hp: 4,
            maxHp: 4,
            minX: 60 * TILE,
            maxX: 86 * TILE,
            fireTimer: 90,
            jumpTimer: 130,
            hurtTimer: 0,
            defeated: false
        };
    }

    return {
        W,
        H,
        grid,
        enemies,
        coins,
        movingPlatforms,
        boss,
        flagCol
    };
}

const WORLD_THEMES = [
    {
        name: 'WORLD 1-1: SUNNY MEADOW',
        skyTop: '#4ea5ff',
        skyBot: '#8bd3ff',
        groundTop: '#2fd63b',
        groundBody: '#a45729',
        brickFill: '#c9592b',
        brickStroke: '#572009',
        stoneFill: '#7f8ea3',
        pipeFill: '#22c55e',
        pipeDark: '#15803d',
        isNeon: false
    },
    {
        name: 'WORLD 2-1: NEON CAVERN',
        skyTop: '#070a1b',
        skyBot: '#131838',
        groundTop: '#00f3ff',
        groundBody: '#161b3a',
        brickFill: '#221548',
        brickStroke: '#bf00ff',
        stoneFill: '#1e294d',
        pipeFill: '#00d9ff',
        pipeDark: '#007799',
        isNeon: true
    },
    {
        name: 'WORLD 3-1: CYBER SKYWAY',
        skyTop: '#160a30',
        skyBot: '#5e1d52',
        groundTop: '#ffd700',
        groundBody: '#2d1c48',
        brickFill: '#3b2461',
        brickStroke: '#00f3ff',
        stoneFill: '#362d66',
        pipeFill: '#ff2d78',
        pipeDark: '#990f42',
        isNeon: true
    },
    {
        name: 'WORLD 4-1: MAGMA BOSS',
        skyTop: '#140409',
        skyBot: '#330b14',
        groundTop: '#ff4500',
        groundBody: '#25151b',
        brickFill: '#3a1a22',
        brickStroke: '#ff5500',
        stoneFill: '#3d2c33',
        pipeFill: '#ff5500',
        pipeDark: '#8a2300',
        isNeon: true
    }
];

// ============================================================================
// 3. GAME STATE & ENTITIES
// ============================================================================
let gameState = 'MENU'; // MENU, PLAYING, PAUSED, FLAGPOLE, STAGE_CLEAR, GAMEOVER
let currentWorld = 0;
let unlockedWorlds = parseInt(localStorage.getItem('pixelKingdomUnlocked') || '1', 10);
let bestScore = parseInt(localStorage.getItem('pixelKingdomBest') || '0', 10);

let score = 0;
let coinsCount = 0;
let lives = 3;
let stageTimer = 300;
let timerAccum = 0;
let powerMode = 'small'; // 'small', 'big', 'fire'
let starTimer = 0;
let invulnTimer = 0;

let level = null;
let player = null;
let enemies = [];
let items = [];
let fireballs = [];
let enemyFireballs = [];
let worldCoins = [];
let particles = [];
let floatingTexts = [];
let bumpedBlocks = [];
let cameraX = 0;
let shakeTimer = 0;
let stompChain = 0;
let flagpoleAnim = { active: false, y: 0, bonusAdded: false };

const keys = { left: false, right: false, jump: false, fire: false };
let jumpPressedThisFrame = false;
let firePressedThisFrame = false;

// ============================================================================
// 4. LEVEL INITIALIZATION & HELPERS
// ============================================================================
function startWorld(worldIdx, resetProgress = false) {
    synth.init();
    currentWorld = worldIdx;
    if (resetProgress) {
        score = 0;
        coinsCount = 0;
        lives = 3;
        powerMode = 'small';
    }

    const data = buildWorldData(worldIdx);
    level = data;

    player = {
        x: 3 * TILE,
        y: 10 * TILE,
        w: 22,
        h: powerMode === 'small' ? 28 : 42,
        vx: 0,
        vy: 0,
        facing: 1,
        onGround: false,
        coyoteTimer: 0,
        jumpBuffer: 0,
        walkFrame: 0
    };

    enemies = data.enemies.map(e => ({
        type: e.type,
        x: e.x,
        y: e.y,
        w: 26,
        h: e.type === 'shell' ? 26 : 24,
        vx: e.dir * 1.4,
        vy: 0,
        state: 'walk', // 'walk', 'shell_idle', 'shell_slide', 'dead'
        deadTimer: 0
    }));

    worldCoins = data.coins.map(c => ({ x: c.x, y: c.y, collected: false }));
    items = [];
    fireballs = [];
    enemyFireballs = [];
    particles = [];
    floatingTexts = [];
    bumpedBlocks = [];
    cameraX = 0;
    stageTimer = 300;
    timerAccum = 0;
    starTimer = 0;
    invulnTimer = 0;
    stompChain = 0;
    flagpoleAnim = { active: false, y: 0, bonusAdded: false };

    mainMenu.classList.add('hidden');
    pauseMenu.classList.add('hidden');
    endMenu.classList.add('hidden');
    btnPause.classList.remove('hidden');

    gameState = 'PLAYING';
    updateHUD();
}

function setPowerMode(mode) {
    const prevH = player.h;
    powerMode = mode;
    player.h = mode === 'small' ? 28 : 42;
    if (player.h > prevH) {
        player.y -= (player.h - prevH);
    }
    updateHUD();
}

function addScore(pts, x, y, color = '#ffd700') {
    score += pts;
    if (x !== undefined) {
        floatingTexts.push({ x, y, text: `+${pts}`, color, life: 1.0 });
    }
    updateHUD();
}

function spawnParticles(x, y, color, count = 8, speed = 5) {
    for (let i = 0; i < count; i++) {
        particles.push({
            x,
            y,
            vx: (Math.random() - 0.5) * speed * 2,
            vy: (Math.random() - 0.7) * speed * 2,
            size: 3 + Math.random() * 3,
            color,
            life: 1.0
        });
    }
}

function isSolidTile(ch) {
    return ch === 'G' || ch === 'B' || ch === '?' || ch === 'M' || ch === '*' || ch === 'S' || ch === 'P' || ch === 'T' || ch === 'U';
}

function getTileAt(r, c) {
    if (!level || r < 0 || r >= level.H || c < 0 || c >= level.W) return '.';
    return level.grid[r][c];
}

// ============================================================================
// 5. COLLISION & BLOCK INTERACTION
// ============================================================================
function bumpBlockFromBelow(r, c) {
    const ch = getTileAt(r, c);
    if (ch !== 'B' && ch !== '?' && ch !== 'M' && ch !== '*') return;

    const bx = c * TILE + TILE / 2;
    const by = r * TILE + TILE / 2;

    // Knock out any enemy standing directly on top of this block!
    enemies.forEach(en => {
        if (en.state !== 'dead' && Math.abs(en.x - bx) < TILE * 0.9 && Math.abs((en.y + en.h / 2) - r * TILE) < 12) {
            en.state = 'dead';
            en.deadTimer = 25;
            addScore(200, en.x, en.y - 10, '#39ff14');
            synth.playStomp();
        }
    });

    if (ch === 'B') {
        if (powerMode !== 'small') {
            level.grid[r][c] = '.';
            synth.playBrickBreak();
            shakeTimer = 6;
            addScore(50, bx, by, '#ff9944');
            spawnParticles(bx, by, WORLD_THEMES[currentWorld].brickFill, 10, 6);
        } else {
            synth.playBump();
            bumpedBlocks.push({ r, c, offset: -8 });
        }
        return;
    }

    // Mystery Block (?, M, *)
    level.grid[r][c] = 'U'; // Used block
    bumpedBlocks.push({ r, c, offset: -10 });

    if (ch === '?') {
        coinsCount++;
        synth.playCoin();
        addScore(100, bx, by - 16, '#ffd700');
        spawnParticles(bx, r * TILE, '#ffd700', 8, 4);
    } else if (ch === 'M') {
        synth.playPowerUp();
        const itemType = powerMode === 'small' ? 'mushroom' : 'flower';
        items.push({
            type: itemType,
            x: bx,
            y: r * TILE - 14,
            vx: itemType === 'mushroom' ? 1.8 : 0,
            vy: -3,
            w: 24,
            h: 24
        });
    } else if (ch === '*') {
        synth.playPowerUp();
        items.push({
            type: 'star',
            x: bx,
            y: r * TILE - 14,
            vx: 2.2,
            vy: -5,
            w: 24,
            h: 24
        });
    }
}

function resolveEntityTileCollision(ent, isPlayer = false) {
    // Horizontal move & collide
    ent.x += ent.vx;
    const topR = Math.floor((ent.y - ent.h / 2 + 2) / TILE);
    const botR = Math.floor((ent.y + ent.h / 2 - 2) / TILE);
    const leftC = Math.floor((ent.x - ent.w / 2) / TILE);
    const rightC = Math.floor((ent.x + ent.w / 2) / TILE);

    if (ent.vx > 0) {
        for (let r = topR; r <= botR; r++) {
            if (isSolidTile(getTileAt(r, rightC))) {
                ent.x = rightC * TILE - ent.w / 2 - 0.01;
                if (isPlayer) ent.vx = 0;
                else ent.vx *= -1;
                break;
            }
        }
    } else if (ent.vx < 0) {
        for (let r = topR; r <= botR; r++) {
            if (isSolidTile(getTileAt(r, leftC))) {
                ent.x = (leftC + 1) * TILE + ent.w / 2 + 0.01;
                if (isPlayer) ent.vx = 0;
                else ent.vx *= -1;
                break;
            }
        }
    }

    // Clamp left level boundary
    if (ent.x - ent.w / 2 < 0) {
        ent.x = ent.w / 2;
        if (!isPlayer) ent.vx = Math.abs(ent.vx);
    }

    // Vertical move & collide
    ent.y += ent.vy;
    ent.onGround = false;

    const nLeftC = Math.floor((ent.x - ent.w / 2 + 3) / TILE);
    const nRightC = Math.floor((ent.x + ent.w / 2 - 3) / TILE);
    const nTopR = Math.floor((ent.y - ent.h / 2) / TILE);
    const nBotR = Math.floor((ent.y + ent.h / 2) / TILE);

    if (ent.vy > 0) {
        for (let c = nLeftC; c <= nRightC; c++) {
            const tile = getTileAt(nBotR, c);
            if (tile === '^' && isPlayer) {
                ent.y = nBotR * TILE - ent.h / 2 - 0.01;
                ent.vy = -13.2;
                synth.playSpring();
                spawnParticles(ent.x, nBotR * TILE, '#39ff14', 8, 4);
                break;
            }
            if (isSolidTile(tile)) {
                ent.y = nBotR * TILE - ent.h / 2 - 0.01;
                ent.vy = 0;
                ent.onGround = true;
                break;
            }
        }
    } else if (ent.vy < 0) {
        for (let c = nLeftC; c <= nRightC; c++) {
            if (isSolidTile(getTileAt(nTopR, c))) {
                ent.y = (nTopR + 1) * TILE + ent.h / 2 + 0.01;
                ent.vy = 0;
                if (isPlayer) {
                    const centerC = Math.floor(ent.x / TILE);
                    const hitC = isSolidTile(getTileAt(nTopR, centerC)) ? centerC : c;
                    bumpBlockFromBelow(nTopR, hitC);
                }
                break;
            }
        }
    }
}

function hurtPlayer() {
    if (invulnTimer > 0 || starTimer > 0) return;

    if (powerMode === 'fire') {
        setPowerMode('big');
        invulnTimer = 95;
        synth.playHurt();
        shakeTimer = 8;
        floatingTexts.push({ x: player.x, y: player.y - 25, text: 'SHIELD HIT!', color: '#ff9944', life: 1.0 });
    } else if (powerMode === 'big') {
        setPowerMode('small');
        invulnTimer = 95;
        synth.playHurt();
        shakeTimer = 8;
        floatingTexts.push({ x: player.x, y: player.y - 25, text: 'POWER LOST!', color: '#ff4444', life: 1.0 });
    } else {
        loseLife();
    }
}

function loseLife() {
    lives--;
    synth.playHurt();
    shakeTimer = 12;
    updateHUD();
    if (lives <= 0) {
        endWorldRun(false, 'GAME OVER!', 'Out of lives — try again from the World Menu!');
    } else {
        powerMode = 'small';
        startWorld(currentWorld, false);
    }
}

function endWorldRun(isWin, title, subtitle) {
    gameState = isWin ? 'STAGE_CLEAR' : 'GAMEOVER';
    btnPause.classList.add('hidden');

    if (score > bestScore) {
        bestScore = score;
        localStorage.setItem('pixelKingdomBest', bestScore);
    }

    if (isWin) {
        if (currentWorld + 1 >= unlockedWorlds && currentWorld < 3) {
            unlockedWorlds = currentWorld + 2;
            localStorage.setItem('pixelKingdomUnlocked', unlockedWorlds);
        }
        if (window.achievements) {
            if (currentWorld === 0) window.achievements.unlock('pixelkingdom', 'world1', 'Meadow Hero');
            if (currentWorld === 3) window.achievements.unlock('pixelkingdom', 'boss', 'Dragon Slayer');
        }
    }

    document.getElementById('end-title').textContent = title;
    document.getElementById('end-subtitle').textContent = subtitle;
    document.getElementById('end-score').textContent = score.toLocaleString();
    document.getElementById('end-best').textContent = bestScore.toLocaleString();
    document.getElementById('end-coins').textContent = coinsCount;

    const btnNext = document.getElementById('btn-next-world');
    const btnRetry = document.getElementById('btn-retry-world');
    if (isWin && currentWorld < 3) {
        btnNext.classList.remove('hidden');
        btnRetry.classList.add('hidden');
    } else {
        btnNext.classList.add('hidden');
        btnRetry.classList.remove('hidden');
    }

    endMenu.classList.remove('hidden');
    refreshMenuUI();
}

// ============================================================================
// 6. MAIN PHYSICS UPDATE
// ============================================================================
function update(dt) {
    if (shakeTimer > 0) shakeTimer -= dt;
    if (invulnTimer > 0) invulnTimer -= dt;
    if (starTimer > 0) {
        starTimer -= dt;
        if (starTimer <= 0) { starTimer = 0; updateHUD(); }
    }

    // Bumped blocks spring back
    for (let i = bumpedBlocks.length - 1; i >= 0; i--) {
        bumpedBlocks[i].offset += 1.4 * dt;
        if (bumpedBlocks[i].offset >= 0) bumpedBlocks.splice(i, 1);
    }

    // Flagpole victory slide animation
    if (gameState === 'FLAGPOLE') {
        const targetGroundY = 12 * TILE - player.h / 2;
        if (player.y < targetGroundY) {
            player.y = Math.min(targetGroundY, player.y + 4.2 * dt);
        } else {
            player.x += 2.2 * dt;
            player.walkFrame += 0.25 * dt;
            if (player.x >= (level.flagCol + 5) * TILE) {
                endWorldRun(true, `WORLD ${currentWorld + 1}-1 CLEAR!`, 'You raised the Castle Flag!');
            }
        }
        updateParticlesAndTexts(dt);
        return;
    }

    if (gameState !== 'PLAYING') return;

    // Timer countdown
    timerAccum += dt * 16.67;
    if (timerAccum >= 1000) {
        timerAccum -= 1000;
        stageTimer--;
        updateHUD();
        if (stageTimer <= 0) {
            loseLife();
            return;
        }
    }

    // Player horizontal movement
    const maxRun = starTimer > 0 ? 5.6 : 4.3;
    const accel = player.onGround ? 0.48 : 0.34;
    if (keys.left) {
        player.vx = Math.max(-maxRun, player.vx - accel * dt);
        player.facing = -1;
    } else if (keys.right) {
        player.vx = Math.min(maxRun, player.vx + accel * dt);
        player.facing = 1;
    } else {
        player.vx *= Math.pow(player.onGround ? 0.78 : 0.92, dt);
        if (Math.abs(player.vx) < 0.08) player.vx = 0;
    }

    if (player.onGround) {
        player.coyoteTimer = 6;
        stompChain = 0;
    } else if (player.coyoteTimer > 0) {
        player.coyoteTimer -= dt;
    }

    if (jumpPressedThisFrame) {
        player.jumpBuffer = 6;
        jumpPressedThisFrame = false;
    } else if (player.jumpBuffer > 0) {
        player.jumpBuffer -= dt;
    }

    // Execute jump with coyote + buffer
    if (player.jumpBuffer > 0 && player.coyoteTimer > 0) {
        player.vy = -10.4;
        player.onGround = false;
        player.coyoteTimer = 0;
        player.jumpBuffer = 0;
        synth.playJump(powerMode !== 'small');
        spawnParticles(player.x, player.y + player.h / 2, '#ffffff', 4, 2);
    }

    // Variable jump height cut when releasing jump early
    if (!keys.jump && player.vy < -4.2) {
        player.vy *= 0.65;
    }

    // Gravity
    player.vy = Math.min(11.5, player.vy + 0.44 * dt);

    // Move & collide player against static tiles
    resolveEntityTileCollision(player, true);

    // Moving Platforms collision
    level.movingPlatforms.forEach(mp => {
        mp.x += mp.vx * dt;
        if (mp.x <= mp.minX) { mp.x = mp.minX; mp.vx = Math.abs(mp.vx); }
        if (mp.x >= mp.maxX) { mp.x = mp.maxX; mp.vx = -Math.abs(mp.vx); }

        if (player.vy >= 0 &&
            player.x + player.w / 2 > mp.x &&
            player.x - player.w / 2 < mp.x + mp.w &&
            player.y + player.h / 2 >= mp.y - 4 &&
            player.y + player.h / 2 <= mp.y + 14) {
            player.y = mp.y - player.h / 2;
            player.vy = 0;
            player.x += mp.vx * dt;
            player.onGround = true;
            player.coyoteTimer = 6;
        }
    });

    if (player.onGround && Math.abs(player.vx) > 0.4) {
        player.walkFrame += Math.abs(player.vx) * 0.08 * dt;
    }

    // Fireball shooting
    if (firePressedThisFrame) {
        firePressedThisFrame = false;
        if (powerMode === 'fire' && fireballs.length < 3) {
            synth.playFireball();
            fireballs.push({
                x: player.x + player.facing * 14,
                y: player.y - 2,
                vx: player.facing * 7.2,
                vy: 1.5,
                r: 6,
                life: 140
            });
        }
    }

    // Lava or Pit death check
    const footRow = Math.floor((player.y + player.h / 2 - 4) / TILE);
    const footCol = Math.floor(player.x / TILE);
    if (player.y > LOGICAL_H + 40 || getTileAt(footRow, footCol) === 'L') {
        loseLife();
        return;
    }

    // Collect World Coins
    worldCoins.forEach(c => {
        if (c.collected) return;
        if (Math.hypot(player.x - c.x, player.y - c.y) < 24) {
            c.collected = true;
            coinsCount++;
            synth.playCoin();
            addScore(100, c.x, c.y - 10, '#ffd700');
            if (coinsCount % 25 === 0) {
                lives++;
                synth.playOneUp();
                floatingTexts.push({ x: player.x, y: player.y - 34, text: '1-UP!', color: '#39ff14', life: 1.3 });
            }
            updateHUD();
        }
    });

    // Update Power-Up Items
    for (let i = items.length - 1; i >= 0; i--) {
        const it = items[i];
        it.vy = Math.min(8, it.vy + 0.35 * dt);
        resolveEntityTileCollision(it, false);

        if (it.type === 'star' && it.onGround) {
            it.vy = -7.5;
        }

        if (Math.hypot(player.x - it.x, player.y - it.y) < 26) {
            if (it.type === 'mushroom') {
                if (powerMode === 'small') setPowerMode('big');
                addScore(1000, it.x, it.y - 12, '#39ff14');
                synth.playPowerUp();
            } else if (it.type === 'flower') {
                setPowerMode('fire');
                addScore(1000, it.x, it.y - 12, '#ff7700');
                synth.playPowerUp();
                if (window.achievements) window.achievements.unlock('pixelkingdom', 'fire', 'Plasma Hero');
            } else if (it.type === 'star') {
                starTimer = 420; // 7 seconds invincibility
                addScore(1000, it.x, it.y - 12, '#ffd700');
                synth.playOneUp();
            }
            spawnParticles(it.x, it.y, '#ffd700', 12, 5);
            items.splice(i, 1);
            updateHUD();
        }
    }

    // Update Player Fireballs
    for (let i = fireballs.length - 1; i >= 0; i--) {
        const fb = fireballs[i];
        fb.life -= dt;
        fb.vy += 0.35 * dt;
        fb.x += fb.vx * dt;
        fb.y += fb.vy * dt;

        const r = Math.floor(fb.y / TILE);
        const c = Math.floor(fb.x / TILE);
        if (isSolidTile(getTileAt(r, c))) {
            // Check if hitting floor vs wall
            const prevR = Math.floor((fb.y - fb.vy * dt) / TILE);
            if (prevR < r) {
                fb.y = r * TILE - fb.r;
                fb.vy = -5.6;
            } else {
                spawnParticles(fb.x, fb.y, '#ff7700', 6, 4);
                fireballs.splice(i, 1);
                continue;
            }
        }

        // Hit enemies
        let hitSomething = false;
        for (const en of enemies) {
            if (en.state !== 'dead' && Math.hypot(fb.x - en.x, fb.y - en.y) < 20) {
                en.state = 'dead';
                en.deadTimer = 20;
                synth.playStomp();
                addScore(200, en.x, en.y - 10, '#ff7700');
                spawnParticles(en.x, en.y, '#ff7700', 8, 5);
                hitSomething = true;
                break;
            }
        }

        // Hit Boss
        if (!hitSomething && level.boss && !level.boss.defeated) {
            const b = level.boss;
            if (Math.abs(fb.x - b.x) < b.w / 2 + 8 && Math.abs(fb.y - b.y) < b.h / 2 + 8) {
                damageBoss(0.5);
                hitSomething = true;
            }
        }

        if (hitSomething || fb.life <= 0 || fb.y > LOGICAL_H) {
            fireballs.splice(i, 1);
        }
    }

    // Update Enemies & Shell Bowling
    for (let i = enemies.length - 1; i >= 0; i--) {
        const en = enemies[i];
        if (en.state === 'dead') {
            en.deadTimer -= dt;
            if (en.deadTimer <= 0) enemies.splice(i, 1);
            continue;
        }

        if (Math.abs(en.x - player.x) > LOGICAL_W * 1.1) continue; // Only simulate nearby enemies

        en.vy = Math.min(9, en.vy + 0.4 * dt);
        resolveEntityTileCollision(en, false);

        if (en.y > LOGICAL_H + 50) {
            enemies.splice(i, 1);
            continue;
        }

        // Sliding shell knocks out other enemies!
        if (en.state === 'shell_slide') {
            enemies.forEach(other => {
                if (other !== en && other.state !== 'dead' && Math.hypot(en.x - other.x, en.y - other.y) < 24) {
                    other.state = 'dead';
                    other.deadTimer = 20;
                    synth.playStomp();
                    addScore(400, other.x, other.y - 12, '#00f3ff');
                    if (window.achievements) window.achievements.unlock('pixelkingdom', 'shell', 'Shell Bowler');
                }
            });
        }

        // Player <-> Enemy collision
        if (Math.abs(player.x - en.x) < (player.w + en.w) * 0.45 &&
            Math.abs(player.y - en.y) < (player.h + en.h) * 0.48) {
            if (starTimer > 0) {
                en.state = 'dead';
                en.deadTimer = 20;
                synth.playKick();
                addScore(300, en.x, en.y - 12, '#ffd700');
                spawnParticles(en.x, en.y, '#ffd700', 8, 5);
                continue;
            }

            const isStomp = player.vy > 0 && (player.y < en.y - 4);
            if (isStomp) {
                player.vy = keys.jump ? -10.2 : -7.4;
                stompChain++;
                const pts = 100 * Math.pow(2, Math.min(4, stompChain - 1));
                addScore(pts, en.x, en.y - 16, '#39ff14');
                synth.playStomp();

                if (en.type === 'shroom') {
                    en.state = 'dead';
                    en.deadTimer = 18;
                    spawnParticles(en.x, en.y, '#ff9944', 6, 4);
                } else if (en.type === 'shell') {
                    if (en.state === 'walk' || en.state === 'shell_slide') {
                        en.state = 'shell_idle';
                        en.vx = 0;
                    } else {
                        en.state = 'shell_slide';
                        en.vx = (player.x < en.x ? 1 : -1) * 6.5;
                        synth.playKick();
                    }
                }
            } else if (en.state === 'shell_idle') {
                // Kick stopped shell
                en.state = 'shell_slide';
                en.vx = (player.x < en.x ? 1 : -1) * 6.5;
                en.x += en.vx * 2;
                synth.playKick();
                addScore(150, en.x, en.y - 14, '#00f3ff');
            } else {
                hurtPlayer();
            }
        }
    }

    // Update Magma Boss (World 4-1)
    if (level.boss && !level.boss.defeated) {
        const b = level.boss;
        if (b.hurtTimer > 0) b.hurtTimer -= dt;
        b.x += b.vx * dt;
        if (b.x <= b.minX) { b.x = b.minX; b.vx = Math.abs(b.vx); }
        if (b.x >= b.maxX) { b.x = b.maxX; b.vx = -Math.abs(b.vx); }

        b.vy = Math.min(9, b.vy + 0.35 * dt);
        b.y += b.vy * dt;
        const floorY = 12 * TILE - b.h / 2;
        if (b.y >= floorY) { b.y = floorY; b.vy = 0; }

        b.jumpTimer -= dt;
        if (b.jumpTimer <= 0 && b.y >= floorY - 2) {
            b.vy = -8.2;
            b.jumpTimer = 110 + Math.random() * 50;
        }

        // Boss shoots telegraphed fireballs when player is near arena
        if (player.x > 55 * TILE) {
            b.fireTimer -= dt;
            if (b.fireTimer <= 0) {
                b.fireTimer = 105;
                const dir = player.x < b.x ? -1 : 1;
                enemyFireballs.push({ x: b.x + dir * 24, y: b.y - 6, vx: dir * 4.2, vy: 0, r: 8 });
                synth.playFireball();
            }
        }

        // Player <-> Boss collision
        if (Math.abs(player.x - b.x) < (player.w + b.w) * 0.45 &&
            Math.abs(player.y - b.y) < (player.h + b.h) * 0.46) {
            if (starTimer > 0 || (player.vy > 0 && player.y < b.y - 12)) {
                player.vy = -9.8;
                damageBoss(1);
            } else {
                hurtPlayer();
            }
        }
    }

    // Update Boss Fireballs
    for (let i = enemyFireballs.length - 1; i >= 0; i--) {
        const ef = enemyFireballs[i];
        ef.x += ef.vx * dt;
        if (ef.x < 54 * TILE || ef.x > level.W * TILE) {
            enemyFireballs.splice(i, 1);
            continue;
        }
        if (Math.hypot(player.x - ef.x, player.y - ef.y) < player.w * 0.5 + ef.r) {
            enemyFireballs.splice(i, 1);
            hurtPlayer();
        }
    }

    // Check Flagpole Goal (Worlds 1-3, or World 4 after Boss defeated)
    const flagX = level.flagCol * TILE + 16;
    if (Math.abs(player.x - flagX) < 20 && player.y > 3 * TILE) {
        if (currentWorld === 3 && level.boss && !level.boss.defeated) {
            // Must defeat Boss first!
            player.x = flagX - 22;
            floatingTexts.push({ x: flagX, y: player.y - 30, text: 'DEFEAT IGNIS REX FIRST!', color: '#ff4444', life: 1.0 });
        } else {
            gameState = 'FLAGPOLE';
            synth.playStageClear();
            const poleBonus = Math.max(100, Math.round((12 * TILE - player.y) * 4));
            addScore(poleBonus, flagX, player.y - 20, '#ffd700');
            spawnParticles(flagX, player.y, '#ffd700', 18, 6);
        }
    }

    // Smooth camera follow
    const targetCamX = Math.max(0, Math.min(level.W * TILE - LOGICAL_W, player.x - LOGICAL_W * 0.36));
    cameraX += (targetCamX - cameraX) * 0.14 * dt;

    updateParticlesAndTexts(dt);
}

function damageBoss(amt) {
    const b = level.boss;
    if (!b || b.defeated || b.hurtTimer > 0) return;
    b.hp -= amt;
    b.hurtTimer = 28;
    synth.playBossHit();
    shakeTimer = 10;
    spawnParticles(b.x, b.y, '#ff5500', 14, 6);

    if (b.hp <= 0) {
        b.defeated = true;
        addScore(3000, b.x, b.y - 20, '#ffd700');
        spawnParticles(b.x, b.y, '#ffd700', 30, 8);
        floatingTexts.push({ x: b.x, y: b.y - 40, text: 'IGNIS REX DEFEATED!', color: '#39ff14', life: 1.6 });
        synth.playStageClear();
        setTimeout(() => {
            if (gameState === 'PLAYING') {
                endWorldRun(true, '👑 QUEST COMPLETE!', 'You defeated Ignis Rex and saved Pixel Kingdom!');
            }
        }, 1200);
    }
}

function updateParticlesAndTexts(dt) {
    for (let i = particles.length - 1; i >= 0; i--) {
        const p = particles[i];
        p.x += p.vx * dt;
        p.y += p.vy * dt;
        p.vy += 0.25 * dt;
        p.life -= 0.03 * dt;
        if (p.life <= 0) particles.splice(i, 1);
    }
    for (let i = floatingTexts.length - 1; i >= 0; i--) {
        const ft = floatingTexts[i];
        ft.y -= 1.1 * dt;
        ft.life -= 0.025 * dt;
        if (ft.life <= 0) floatingTexts.splice(i, 1);
    }
}

// ============================================================================
// 7. PIXEL-ART RENDERING ENGINE
// ============================================================================
function draw() {
    const theme = WORLD_THEMES[currentWorld];

    // 1. Sky / Cave Gradient Background
    const grad = ctx.createLinearGradient(0, 0, 0, LOGICAL_H);
    grad.addColorStop(0, theme.skyTop);
    grad.addColorStop(1, theme.skyBot);
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, LOGICAL_W, LOGICAL_H);

    // 2. Parallax Scenery (Clouds & Hills in Meadow; Crystals/Stars in Neon Worlds)
    drawParallaxBackground(theme);

    ctx.save();
    if (shakeTimer > 0) {
        ctx.translate((Math.random() - 0.5) * 6, (Math.random() - 0.5) * 6);
    }
    ctx.translate(-Math.floor(cameraX), 0);

    if (level) {
        const startC = Math.max(0, Math.floor(cameraX / TILE) - 1);
        const endC = Math.min(level.W - 1, Math.ceil((cameraX + LOGICAL_W) / TILE) + 1);

        // 3. Draw Tiles
        for (let r = 0; r < level.H; r++) {
            for (let c = startC; c <= endC; c++) {
                const ch = level.grid[r][c];
                if (ch === '.') continue;
                let bumpOffset = 0;
                const bObj = bumpedBlocks.find(b => b.r === r && b.c === c);
                if (bObj) bumpOffset = bObj.offset;
                drawTile(ch, c * TILE, r * TILE + bumpOffset, theme);
            }
        }

        // 4. Draw Moving Platforms
        level.movingPlatforms.forEach(mp => {
            ctx.save();
            ctx.fillStyle = '#222b45';
            ctx.strokeStyle = '#00f3ff';
            ctx.lineWidth = 2;
            ctx.fillRect(mp.x, mp.y, mp.w, mp.h);
            ctx.strokeRect(mp.x, mp.y, mp.w, mp.h);
            ctx.restore();
        });

        // 5. Draw Flagpole & Castle
        drawFlagpoleAndCastle(theme);

        // 6. Draw World Coins
        const spinW = 3 + Math.abs(Math.sin(Date.now() * 0.008)) * 6;
        worldCoins.forEach(c => {
            if (c.collected) return;
            ctx.save();
            ctx.fillStyle = '#ffd700';
            ctx.strokeStyle = '#fff59d';
            ctx.lineWidth = 1.5;
            ctx.beginPath();
            ctx.ellipse(c.x, c.y, spinW, 10, 0, 0, Math.PI * 2);
            ctx.fill();
            ctx.stroke();
            ctx.restore();
        });

        // 7. Draw Items (Mushroom / Fire Flower / Star)
        items.forEach(drawItem);

        // 8. Draw Enemies
        enemies.forEach(drawEnemy);

        // 9. Draw Boss & Boss Fireballs
        if (level.boss && !level.boss.defeated) drawBoss(level.boss);
        enemyFireballs.forEach(ef => {
            ctx.save();
            ctx.fillStyle = '#ff4500';
            ctx.shadowBlur = 12;
            ctx.shadowColor = '#ff4500';
            ctx.beginPath();
            ctx.arc(ef.x, ef.y, ef.r, 0, Math.PI * 2);
            ctx.fill();
            ctx.fillStyle = '#ffff00';
            ctx.beginPath();
            ctx.arc(ef.x, ef.y, ef.r * 0.45, 0, Math.PI * 2);
            ctx.fill();
            ctx.restore();
        });

        // 10. Draw Player Fireballs
        fireballs.forEach(fb => {
            ctx.save();
            ctx.fillStyle = '#ff6a00';
            ctx.shadowBlur = 10;
            ctx.shadowColor = '#ffd700';
            ctx.beginPath();
            ctx.arc(fb.x, fb.y, fb.r, 0, Math.PI * 2);
            ctx.fill();
            ctx.restore();
        });

        // 11. Draw Player Hero ("Pip")
        if (player) drawPlayer();

        // 12. Draw Particles & Floating Texts
        particles.forEach(p => {
            ctx.save();
            ctx.globalAlpha = Math.max(0, p.life);
            ctx.fillStyle = p.color;
            ctx.fillRect(p.x - p.size / 2, p.y - p.size / 2, p.size, p.size);
            ctx.restore();
        });

        floatingTexts.forEach(ft => {
            ctx.save();
            ctx.globalAlpha = Math.max(0, ft.life);
            ctx.fillStyle = ft.color;
            ctx.font = '900 14px Outfit';
            ctx.textAlign = 'center';
            ctx.fillText(ft.text, ft.x, ft.y);
            ctx.restore();
        });
    }

    ctx.restore();
}

function drawParallaxBackground(theme) {
    ctx.save();
    if (!theme.isNeon) {
        // Rolling green hills + pixel clouds
        for (let i = 0; i < 6; i++) {
            const hx = ((i * 260 - cameraX * 0.25) % (LOGICAL_W + 300)) - 120;
            ctx.fillStyle = '#24b33b';
            ctx.beginPath();
            ctx.arc(hx + 80, 12 * TILE, 110, Math.PI, 0);
            ctx.fill();

            const cx = ((i * 220 - cameraX * 0.15) % (LOGICAL_W + 240)) - 80;
            const cy = 65 + (i % 2) * 38;
            ctx.fillStyle = 'rgba(255, 255, 255, 0.88)';
            ctx.fillRect(cx, cy, 56, 18);
            ctx.fillRect(cx + 12, cy - 10, 32, 12);
        }
    } else {
        // Glowing neon stars / crystal grid backdrop
        for (let i = 0; i < 24; i++) {
            const sx = ((i * 97 - cameraX * 0.2) % LOGICAL_W + LOGICAL_W) % LOGICAL_W;
            const sy = 36 + ((i * 53) % 240);
            ctx.fillStyle = i % 2 === 0 ? 'rgba(0, 243, 255, 0.35)' : 'rgba(255, 45, 120, 0.35)';
            ctx.fillRect(sx, sy, 3, 3);
        }
    }
    ctx.restore();
}

function drawTile(ch, x, y, theme) {
    if (ch === 'G') {
        ctx.fillStyle = theme.groundBody;
        ctx.fillRect(x, y, TILE, TILE);
        ctx.fillStyle = theme.groundTop;
        ctx.fillRect(x, y, TILE, 7);
        ctx.fillStyle = 'rgba(0, 0, 0, 0.16)';
        ctx.fillRect(x + 4, y + 14, 8, 6);
        ctx.fillRect(x + 18, y + 22, 8, 6);
    } else if (ch === 'B') {
        ctx.fillStyle = theme.brickFill;
        ctx.fillRect(x, y, TILE, TILE);
        ctx.strokeStyle = theme.brickStroke;
        ctx.lineWidth = 2;
        ctx.strokeRect(x + 1, y + 1, TILE - 2, TILE - 2);
        ctx.beginPath();
        ctx.moveTo(x, y + TILE / 2); ctx.lineTo(x + TILE, y + TILE / 2);
        ctx.moveTo(x + TILE / 2, y); ctx.lineTo(x + TILE / 2, y + TILE / 2);
        ctx.moveTo(x + TILE / 4, y + TILE / 2); ctx.lineTo(x + TILE / 4, y + TILE);
        ctx.stroke();
    } else if (ch === '?' || ch === 'M' || ch === '*') {
        const pulse = Math.sin(Date.now() * 0.008) > 0;
        ctx.fillStyle = ch === '*' ? '#bf00ff' : (pulse ? '#ffd700' : '#f59e0b');
        ctx.fillRect(x, y, TILE, TILE);
        ctx.strokeStyle = '#78350f';
        ctx.lineWidth = 2;
        ctx.strokeRect(x + 1, y + 1, TILE - 2, TILE - 2);
        ctx.fillStyle = '#090c16';
        ctx.font = '900 18px Outfit';
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText(ch === '*' ? '★' : '?', x + TILE / 2, y + TILE / 2 + 1);
    } else if (ch === 'U') {
        ctx.fillStyle = '#475569';
        ctx.fillRect(x, y, TILE, TILE);
        ctx.strokeStyle = '#1e293b';
        ctx.lineWidth = 2;
        ctx.strokeRect(x + 1, y + 1, TILE - 2, TILE - 2);
    } else if (ch === 'S') {
        ctx.fillStyle = theme.stoneFill;
        ctx.fillRect(x, y, TILE, TILE);
        ctx.strokeStyle = 'rgba(0,0,0,0.45)';
        ctx.lineWidth = 2;
        ctx.strokeRect(x + 1, y + 1, TILE - 2, TILE - 2);
    } else if (ch === 'P' || ch === 'T') {
        ctx.fillStyle = theme.pipeFill;
        ctx.fillRect(x, y, TILE, TILE);
        ctx.fillStyle = theme.pipeDark;
        ctx.fillRect(x + TILE - 7, y, 7, TILE);
        ctx.strokeStyle = '#090c16';
        ctx.lineWidth = 2;
        ctx.strokeRect(x, y, TILE, TILE);
        if (ch === 'T') {
            ctx.fillStyle = theme.pipeFill;
            ctx.fillRect(x - 2, y, TILE + 4, 12);
            ctx.strokeRect(x - 2, y, TILE + 4, 12);
        }
    } else if (ch === 'L') {
        const wave = Math.sin(Date.now() * 0.01 + x * 0.1) * 3;
        ctx.fillStyle = '#ff3300';
        ctx.fillRect(x, y + wave, TILE, TILE);
        ctx.fillStyle = '#ffd700';
        ctx.fillRect(x, y + wave, TILE, 5);
    } else if (ch === '^') {
        ctx.fillStyle = '#334155';
        ctx.fillRect(x + 4, y + 18, TILE - 8, 14);
        ctx.fillStyle = '#39ff14';
        ctx.fillRect(x + 2, y + 12, TILE - 4, 7);
    }
}

function drawFlagpoleAndCastle(theme) {
    const fx = level.flagCol * TILE + 16;
    const baseY = 12 * TILE;
    const topY = 4 * TILE;

    // Flagpole shaft
    ctx.fillStyle = '#e2e8f0';
    ctx.fillRect(fx - 2, topY, 4, baseY - topY);
    ctx.fillStyle = '#ffd700';
    ctx.beginPath();
    ctx.arc(fx, topY, 7, 0, Math.PI * 2);
    ctx.fill();

    // Flag banner
    const flagY = gameState === 'FLAGPOLE' ? Math.max(topY + 6, Math.min(baseY - 26, player.y)) : topY + 6;
    ctx.fillStyle = '#ff2d78';
    ctx.beginPath();
    ctx.moveTo(fx + 2, flagY);
    ctx.lineTo(fx + 34, flagY + 12);
    ctx.lineTo(fx + 2, flagY + 24);
    ctx.closePath();
    ctx.fill();

    // Pixel Castle
    const cx = fx + 95;
    ctx.fillStyle = theme.stoneFill;
    ctx.fillRect(cx, baseY - 96, 84, 96);
    ctx.fillRect(cx + 16, baseY - 128, 52, 32);
    // Battlements
    [0, 20, 40, 64].forEach(ox => ctx.fillRect(cx + ox, baseY - 108, 14, 12));
    // Arch door
    ctx.fillStyle = '#090c16';
    ctx.beginPath();
    ctx.roundRect(cx + 28, baseY - 44, 28, 44, [14, 14, 0, 0]);
    ctx.fill();
}

function drawItem(it) {
    ctx.save();
    ctx.translate(it.x, it.y);
    if (it.type === 'mushroom') {
        ctx.fillStyle = '#fef3c7';
        ctx.fillRect(-6, 0, 12, 11);
        ctx.fillStyle = '#ef4444';
        ctx.beginPath();
        ctx.arc(0, 0, 12, Math.PI, 0);
        ctx.fill();
        ctx.fillStyle = '#fff';
        ctx.beginPath();
        ctx.arc(-5, -5, 3, 0, Math.PI * 2);
        ctx.arc(5, -5, 3, 0, Math.PI * 2);
        ctx.fill();
    } else if (it.type === 'flower') {
        ctx.fillStyle = '#22c55e';
        ctx.fillRect(-2, 2, 4, 10);
        ctx.fillStyle = '#ff6a00';
        ctx.beginPath();
        ctx.arc(0, -4, 10, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = '#ffd700';
        ctx.beginPath();
        ctx.arc(0, -4, 5, 0, Math.PI * 2);
        ctx.fill();
    } else {
        ctx.fillStyle = `hsl(${(Date.now() * 0.5) % 360}, 100%, 60%)`;
        ctx.font = '900 22px Outfit';
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText('★', 0, 0);
    }
    ctx.restore();
}

function drawEnemy(en) {
    ctx.save();
    ctx.translate(en.x, en.y);
    if (en.state === 'dead') {
        ctx.fillStyle = '#92400e';
        ctx.fillRect(-13, 4, 26, 8);
        ctx.restore();
        return;
    }

    if (en.type === 'shroom') {
        // Classic brown pixel mushroom critter
        ctx.fillStyle = '#9a3412';
        ctx.beginPath();
        ctx.arc(0, -2, 13, Math.PI, 0);
        ctx.fill();
        ctx.fillStyle = '#fde68a';
        ctx.fillRect(-8, -2, 16, 12);
        ctx.fillStyle = '#000';
        ctx.fillRect(-5, 0, 3, 4);
        ctx.fillRect(2, 0, 3, 4);
    } else {
        // Neon Shell Koopa
        const isShell = en.state !== 'walk';
        ctx.fillStyle = '#10b981';
        ctx.strokeStyle = '#00f3ff';
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.roundRect(-13, isShell ? -8 : -12, 26, isShell ? 20 : 22, 8);
        ctx.fill();
        ctx.stroke();
        if (!isShell) {
            ctx.fillStyle = '#fde047';
            ctx.fillRect(en.vx >= 0 ? 6 : -14, -14, 8, 9);
        }
    }
    ctx.restore();
}

function drawBoss(b) {
    ctx.save();
    ctx.translate(b.x, b.y);
    ctx.fillStyle = b.hurtTimer > 0 && Math.floor(b.hurtTimer / 3) % 2 === 0 ? '#ffffff' : '#991b1b';
    ctx.strokeStyle = '#ff6a00';
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.roundRect(-b.w / 2, -b.h / 2, b.w, b.h, 10);
    ctx.fill();
    ctx.stroke();

    // Horns & Glowing Eyes
    ctx.fillStyle = '#ffd700';
    ctx.beginPath();
    ctx.moveTo(-18, -b.h / 2); ctx.lineTo(-24, -b.h / 2 - 14); ctx.lineTo(-10, -b.h / 2);
    ctx.moveTo(18, -b.h / 2);  ctx.lineTo(24, -b.h / 2 - 14);  ctx.lineTo(10, -b.h / 2);
    ctx.fill();

    ctx.fillStyle = '#00f3ff';
    ctx.fillRect(-14, -10, 8, 8);
    ctx.fillRect(6, -10, 8, 8);

    // Boss HP Bar
    ctx.fillStyle = '#111';
    ctx.fillRect(-26, -b.h / 2 - 22, 52, 7);
    ctx.fillStyle = '#ff2d78';
    ctx.fillRect(-26, -b.h / 2 - 22, 52 * Math.max(0, b.hp / b.maxHp), 7);
    ctx.restore();
}

function drawPlayer() {
    if (invulnTimer > 0 && Math.floor(invulnTimer / 4) % 2 === 0) return;

    ctx.save();
    ctx.translate(player.x, player.y);
    if (player.facing < 0) ctx.scale(-1, 1);

    const h = player.h;
    const isFire = powerMode === 'fire';
    const isStar = starTimer > 0;
    const hatCol = isStar ? `hsl(${(Date.now() * 0.8) % 360}, 100%, 55%)` : (isFire ? '#ffffff' : '#ef4444');
    const suitCol = isStar ? '#ffd700' : (isFire ? '#ff6a00' : '#2563eb');

    // Hat + Visor
    ctx.fillStyle = hatCol;
    ctx.fillRect(-11, -h / 2, 22, 8);
    ctx.fillRect(-6, -h / 2 + 4, 19, 4);

    // Face
    ctx.fillStyle = '#fed7aa';
    ctx.fillRect(-9, -h / 2 + 8, 18, 9);
    ctx.fillStyle = '#0f172a';
    ctx.fillRect(3, -h / 2 + 10, 3, 4); // Eye

    // Overalls Body
    ctx.fillStyle = suitCol;
    ctx.fillRect(-10, -h / 2 + 17, 20, h - 23);
    ctx.fillStyle = '#ffd700';
    ctx.fillRect(-6, -h / 2 + 19, 3, 3);
    ctx.fillRect(3, -h / 2 + 19, 3, 3);

    // Animated Boots
    const step = player.onGround ? Math.sin(player.walkFrame * 2) * 3 : 3;
    ctx.fillStyle = '#78350f';
    ctx.fillRect(-10 + step, h / 2 - 6, 8, 6);
    ctx.fillRect(2 - step, h / 2 - 6, 8, 6);

    ctx.restore();
}

// ============================================================================
// 8. HUD, MENUS & INPUT HANDLERS
// ============================================================================
function updateHUD() {
    if (uiScore) uiScore.textContent = score.toLocaleString();
    if (uiCoins) uiCoins.textContent = coinsCount;
    if (uiLives) uiLives.textContent = lives;
    if (uiTime) uiTime.textContent = stageTimer;
    if (uiWorldBadge) uiWorldBadge.textContent = WORLD_THEMES[currentWorld].name;

    if (uiPowerBadge) {
        if (starTimer > 0) {
            uiPowerBadge.textContent = '★ STAR';
            uiPowerBadge.className = 'stat-item stat-power star';
        } else if (powerMode === 'fire') {
            uiPowerBadge.textContent = '🔥 FIRE';
            uiPowerBadge.className = 'stat-item stat-power fire';
        } else if (powerMode === 'big') {
            uiPowerBadge.textContent = '🍄 SUPER';
            uiPowerBadge.className = 'stat-item stat-power super';
        } else {
            uiPowerBadge.textContent = 'SMALL';
            uiPowerBadge.className = 'stat-item stat-power';
        }
    }
    btnFire?.classList.toggle('disabled-fire', powerMode !== 'fire');
}

function refreshMenuUI() {
    const bestEl = document.getElementById('menu-best-score');
    if (bestEl) bestEl.textContent = bestScore.toLocaleString();

    document.querySelectorAll('.world-card').forEach(card => {
        const w = parseInt(card.getAttribute('data-world'), 10);
        const locked = (w + 1) > unlockedWorlds;
        card.classList.toggle('locked', locked);
        card.disabled = locked;
    });
}

function togglePause() {
    if (gameState === 'PLAYING') {
        gameState = 'PAUSED';
        pauseMenu.classList.remove('hidden');
    } else if (gameState === 'PAUSED') {
        gameState = 'PLAYING';
        pauseMenu.classList.add('hidden');
        lastTime = performance.now();
    }
}

function returnToArcadeHub() {
    try {
        if (window.top && window.top !== window && window.top.document && window.top.document.getElementById('sonora-hub-frame')) {
            window.top.document.getElementById('sonora-hub-frame').src = 'index.html';
            return;
        }
    } catch (e) {}
    try {
        if (window.parent && window.parent !== window) {
            window.parent.location.href = '../index.html';
            return;
        }
    } catch (e) {}
    window.location.href = '../index.html';
}

// Keyboard Listeners
window.addEventListener('keydown', (e) => {
    if (e.code === 'ArrowLeft' || e.code === 'KeyA') keys.left = true;
    if (e.code === 'ArrowRight' || e.code === 'KeyD') keys.right = true;
    if (e.code === 'Space' || e.code === 'ArrowUp' || e.code === 'KeyW') {
        if (gameState === 'PLAYING') e.preventDefault();
        if (!keys.jump) jumpPressedThisFrame = true;
        keys.jump = true;
    }
    if (e.code === 'ShiftLeft' || e.code === 'ShiftRight' || e.code === 'KeyF' || e.code === 'KeyX') {
        if (!keys.fire) firePressedThisFrame = true;
        keys.fire = true;
    }
    if (e.code === 'KeyP' || e.code === 'Escape') {
        if (gameState === 'PLAYING' || gameState === 'PAUSED') togglePause();
    }
});

window.addEventListener('keyup', (e) => {
    if (e.code === 'ArrowLeft' || e.code === 'KeyA') keys.left = false;
    if (e.code === 'ArrowRight' || e.code === 'KeyD') keys.right = false;
    if (e.code === 'Space' || e.code === 'ArrowUp' || e.code === 'KeyW') keys.jump = false;
    if (e.code === 'ShiftLeft' || e.code === 'ShiftRight' || e.code === 'KeyF' || e.code === 'KeyX') keys.fire = false;
});

// Touch / Pointer Controls Bar
function bindHoldBtn(id, onDown, onUp) {
    const el = document.getElementById(id);
    if (!el) return;
    el.addEventListener('pointerdown', (e) => { e.preventDefault(); el.classList.add('pressed'); onDown(); });
    const release = () => { el.classList.remove('pressed'); onUp(); };
    el.addEventListener('pointerup', release);
    el.addEventListener('pointercancel', release);
    el.addEventListener('pointerleave', release);
}

bindHoldBtn('btn-left',  () => { keys.left = true; },  () => { keys.left = false; });
bindHoldBtn('btn-right', () => { keys.right = true; }, () => { keys.right = false; });
bindHoldBtn('btn-jump',  () => { if (!keys.jump) jumpPressedThisFrame = true; keys.jump = true; }, () => { keys.jump = false; });
bindHoldBtn('btn-fire',  () => { if (!keys.fire) firePressedThisFrame = true; keys.fire = true; }, () => { keys.fire = false; });

// Menu Buttons
document.getElementById('btn-start-adventure')?.addEventListener('click', () => startWorld(0, true));
document.querySelectorAll('.world-card').forEach(card => {
    card.addEventListener('click', () => {
        const w = parseInt(card.getAttribute('data-world'), 10);
        if (w + 1 <= unlockedWorlds) startWorld(w, true);
    });
});
document.getElementById('btn-resume')?.addEventListener('click', togglePause);
document.getElementById('btn-restart-stage')?.addEventListener('click', () => startWorld(currentWorld, false));
document.getElementById('btn-next-world')?.addEventListener('click', () => startWorld(Math.min(3, currentWorld + 1), false));
document.getElementById('btn-retry-world')?.addEventListener('click', () => startWorld(currentWorld, true));

function showWorldsMenu() {
    gameState = 'MENU';
    btnPause.classList.add('hidden');
    pauseMenu.classList.add('hidden');
    endMenu.classList.add('hidden');
    mainMenu.classList.remove('hidden');
    refreshMenuUI();
}
document.getElementById('btn-quit')?.addEventListener('click', showWorldsMenu);
document.getElementById('btn-back-worlds')?.addEventListener('click', showWorldsMenu);
btnPause?.addEventListener('click', togglePause);

document.getElementById('hud-hub-btn')?.addEventListener('click', () => {
    if (gameState === 'MENU') returnToArcadeHub();
    else showWorldsMenu();
});

btnMute?.addEventListener('click', () => {
    synth.muted = !synth.muted;
    localStorage.setItem('arcadeHubMuted', synth.muted);
    btnMute.textContent = synth.muted ? '🔇' : '🔊';
});
if (btnMute) btnMute.textContent = synth.muted ? '🔇' : '🔊';

btnFs?.addEventListener('click', () => {
    try {
        if (window.parent && window.parent !== window && typeof window.parent.toggleFullscreen === 'function') {
            window.parent.toggleFullscreen();
            return;
        }
    } catch (e) {}
    try { window.parent.postMessage({ type: 'TOGGLE_FULLSCREEN' }, '*'); } catch (e) {}
    if (!document.fullscreenElement) document.documentElement.requestFullscreen?.().catch(() => {});
    else document.exitFullscreen?.().catch(() => {});
});

// ============================================================================
// 9. ANIMATION LOOP
// ============================================================================
let lastTime = 0;
function loop(timestamp) {
    if (!lastTime) lastTime = timestamp;
    const dt = Math.min((timestamp - lastTime) / 16.67, 2.2);
    lastTime = timestamp;

    update(dt);
    draw();
    requestAnimationFrame(loop);
}

// Boot background preview & Menu
level = buildWorldData(0);
refreshMenuUI();
requestAnimationFrame(loop);
