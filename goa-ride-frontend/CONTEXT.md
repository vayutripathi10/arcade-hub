# CONTEXT.md — Goa Ride (Arcade Hub)

> Concise, factual project handoff for **Goa Ride** (`goa-ride-frontend/` + `play-goa-ride.html`). All paths, symbols, and behaviors are verified directly from this workspace.

---

## 1. Project Overview
**Goa Ride** is a zero-build, 3D browser Need-for-Speed-inspired golden-hour coastal driving, delivery, and racing game set in Goa, integrated into **Arcade Hub** (`arcadehubplay.com`).

- **Live Entry URLs:**
  - Launcher wrapper: `/play-goa-ride` (`play-goa-ride.html`)
  - Direct game viewport: `/goa-ride-frontend/index.html`
- **Current Hub Placement:** Linked in the Arcade Hub sidebar (`index.html` & `play-goa-ride.html`) directly below **🎬 ClipDeck** as **🌴 Goa Ride** during live testing. Once validated, it is planned to be promoted to a featured **"New Release"** banner section above `.games-grid` on `index.html`.
- **Visual & Physics Edition:** `GoaRide_V18` — **Complete Open-World Goa Environment & 6-Vehicle Standardized 3D PBR System**: clean realistic coastal asphalt (zero puddle artifacts), paver sidewalks & drainage gutters, upgraded Panaji roundabout, ringed-bark feathered coconut palms & tropical canopy trees, beach umbrellas/loungers/boardwalks/boulders/red coastal fences, 4 distinct coastal shop architectures (Beach Shack Restaurants, Juice & Shake Pavilions, Coconut Water Stalls, Ice Cream Parlors), 3 Portuguese-Goan beach hotels with turquoise swimming pools, upgraded multi-volume Fontainhas houses with projecting balconies, colonial streetlights & Goa bus stops, plus 6 standardized sculpted vehicles, 2 maps, 3 camera modes, Day/Golden/Night illumination, and rigged CC0 riders (`kabir.glb`, `maya.glb`).

---

## 2. Tech Stack & Dependencies
- **Zero Build Step:** Pure HTML5, CSS3, and native ES6+ JavaScript modules (`<script type="module">`) — complies with `DEVELOPMENT_GUIDELINES.md` (no React, Vite, Tailwind, or bundler).
- **3D Rendering & Post-Processing:** **Three.js `0.170.0`** + `three/addons/` (`EffectComposer`, `RenderPass`, `UnrealBloomPass`, `OutputPass`) loaded via ES `<script type="importmap">` from `https://cdn.jsdelivr.net/npm/three@0.170.0/` (whitelisted in `_headers` CSP).
- **Textures & Artwork:** Procedural paired PBR (`map` + Sobel-derived `normalMap` + `roughnessMap`) HTML5 `<canvas>` textures (`js/textures.js`) + optimized local transparent PNG character portraits, 3D face textures, and vehicle showcase cutouts (`goa-ride-frontend/assets/`) + custom cover artwork (`thumbnail.jpg`) — **zero external CDN image dependencies**.
- **Audio:** Pure **Web Audio API** synthesizer (`js/audio.js`) with zero `.mp3`/`.wav` dependencies; default volume `0.35` so background Sonora music remains audible.
- **Persistence:** Client-only `localStorage` key `goa_ride_state_v1` wrapped in `try...catch`.

---

## 3. Directory & File Map
```text
arcade-hub/
├── play-goa-ride.html              # Arcade Hub wrapper: sidebar, responsive console iframe (?v=GoaRide_V5), fullscreen/landscape lock & key bridge
├── index.html                      # Sidebar link: `🌴 Goa Ride` directly below `🎬 ClipDeck`
├── sitemap.xml                     # Includes https://arcadehubplay.com/play-goa-ride
├── sw.js                           # Service Worker (CACHE_NAME = 'arcade-hub-cache-v474')
└── goa-ride-frontend/
    ├── CONTEXT.md                  # This handoff document
    ├── index.html                  # Three.js 0.170.0 + three/addons/ importmap, Menu, HUD, Portrait Rotate Prompt, Touch Controls, Pause & Podium
    ├── style.css                   # Responsive glassmorphism HUD, mobile portrait (360px) & landscape (640x360+) layouts (?v=4)
    ├── thumbnail.jpg               # Custom Goa Ride cover artwork for Arcade Hub New Release card & OG image
    └── js/
        ├── main.js                 # `GoaRideApp`: state machine (MENU/PLAYING/PAUSED/PODIUM), loop, HUD, quality/fog sync, landscape bridge (?v=4)
        ├── config.js               # `PALETTE`, `VEHICLE_SPECS` (vespa/jeep), `QUALITY_PRESETS` (high/low), `loadState`/`saveState`
        ├── textures.js             # `GoaTextureFactory`: paired PBR sets (asphalt, cobble, laterite, Mangalore tile, plaster, tire tread), water normal, smoke puff, Goan/Konkani signs
        ├── engine.js               # `GoaEngine`: ACESFilmic renderer, Rayleigh/Mie sky dome + FBM clouds + HDR sun, FogExp2, PMREMGenerator envMap, high-only UnrealBloomPass
        ├── world.js                # `GoaWorld`: normal-mapped Arabian Sea shader with surf foam, PBR roads & instanced curbs, 6 functional 3-light traffic signals, Fontainhas villas, feathered palms
        ├── vehicles.js             # `GoaPlayerVehicle`: sculpted Vespa & Beach Jeep (Lathe/Extrude/Tube + clearcoat), spring-damper pitch/roll, skidmarks, drift smoke, NFS chase camera
        ├── modes.js                # `GoaModeManager`: Free Roam viewpoints, Task Mode beacons/breadcrumbs, Race Mode (2-lap vs 4 rivals, 3-2-1-GO)
        ├── pedestrians.js          # `PedestrianSystem`: 22 pooled animated sidewalk & zebra-crosswalk walkers with smart step-back avoidance
        ├── traffic.js              # `GoaTraffic`: sculpted yellow-black Goa taxis, tourist buses & rental Vespas stopping smoothly at Red/Amber traffic signals
        ├── minimap.js              # `GoaMiniMap`: High-DPI rotating circular radar (roads, traffic, race rivals, pulsing waypoint + rim guide)
        ├── input.js                # `GoaInput`: Desktop keys, parent `postMessage` key receiver, mobile-only auto-detected touch buttons
        └── audio.js                # `GoaAudio`: Vespa/Jeep RPM engine synth, ocean surf, coastal bird chirps, horns, countdown & coin fanfares
```

---

## 4. Visual, Shader & Gameplay Architecture

### 4.1 Lighting, Sky, Reflections & Post-Processing (`js/engine.js`)
- **Procedural Golden-Hour Sky Dome:** Custom GLSL Rayleigh/Mie atmospheric scattering shader with animated FBM wispy sunset clouds lit from below and an HDR glowing low sun disc.
- **Distance Fog:** Warm golden exponential fog (`THREE.FogExp2`) synced with the ocean shader's `uFogDensity` uniform across `high` and `low` quality presets.
- **Procedural PMREM Environment Map:** Offscreen equirectangular golden-hour horizon canvas processed through `THREE.PMREMGenerator` and assigned to `scene.environment`, giving metallic vehicle paint (`clearcoat: 1.0`), chrome trim, windscreens, and damp asphalt authentic sunset reflections.
- **Quality-Aware Post-Processing:**
  - `quality === 'high'`: Renders via `EffectComposer` → `RenderPass` → subtle `UnrealBloomPass` (`threshold: 0.92`, `strength: 0.36`, `radius: 0.45`) → `OutputPass`, making HDR sun glare, projector headlights, red brake lights, nitro exhaust flames, and active traffic signal lenses glow cleanly without washing out daytime geometry.
  - `quality === 'low'`: Bypasses `EffectComposer` entirely and renders directly via `renderer.render()` with capped DPR (`1.0`) and shadows disabled to maintain 60 FPS on mobile GPUs.

### 4.2 Procedural PBR World, Arabian Sea & Traffic Signals (`js/textures.js`, `js/world.js`)
- **Paired Canvas PBR (`GoaTextureFactory`):** Uses a Sobel height-to-normal generator (`_heightToNormalTex`) to pair `map` + `normalMap` (+ `roughnessMap`) for:
  - `getAsphaltPBR()`: Aggregate stone grain normal map, worn twin tire tracks, crisp dashed road markings, and damp sunset specular patches.
  - `getCobblePBR()`, `getLateritePBR()` (deep-relief porous red Goan stone walls), `getMangaloreTilePBR()` (clay roof ridges), `getPlasterPBR(hex)` (weathered Fontainhas colonial stucco), `getTireTreadPBR()`, `getWaterNormalMap()`, and `getSmokePuffTexture()`.
- **Animated Arabian Sea Shader (`_buildOcean`):** Dual counter-scrolling normal-map wave facets, Schlick Fresnel sunset sky reflections, sparkling HDR sun-glint specular path, shallow-to-deep turquoise gradient, and animated white shoreline surf foam lapping along the Goa peninsula contour.
- **Road Network & Curbs:** 4 interconnected `THREE.CatmullRomCurve3` roads (`coastal-loop`, `chapora-ridge`, `anjuna-market`, `vagator-spur`) sharing exact junction heights, lined with instanced raised concrete curbs (`InstancedMesh`), 6 zebra crosswalks, and `Panaji Sun Square` roundabout.
- **Functional 3-Light Traffic Signals (`_buildTrafficSignals`):** 6 overhead cantilevered 3-lens traffic signals (`Red` / `Amber` / `Green` HDR emissive lenses cycling in staggered phases) placed at Panaji Sun Square and major coastal intersections, queried via `world.getSignalAhead()`.
- **Goan Architecture & Foliage:** Fontainhas colonial villas with `balcão` porches, upper wrought-iron balconies, louvered wooden shutters, and warm glowing dusk windows; Goan shops with procedural Konkani/English signboards (`FENI & SEAFOOD`, `BAGA BEACH SHACK`, `CAFÉ CALANGUTE`, `GOA SCOOTER RENT`, `ANJUNA SPICES`); Heritage Chapel, Fort Aguada Lighthouse with rotating beam, Baga Sunset Pier with bobbing boats, wheeling seagulls, and curved `TubeGeometry` coconut palms with 2-tier feathered fronds swaying in the coastal breeze.

### 4.3 Sculpted Vehicles & NFS Motion Physics (`js/vehicles.js`)
- **🛵 Classic Goan Vespa (`vespa`):** Curved `ExtrudeGeometry` leg shield & floorboard, `LatheGeometry` teardrop side cowls with `MeshPhysicalMaterial` (`clearcoat: 1.0`), `TubeGeometry` chrome trim & handlebars, spoked alloy wheels with rubber tread PBR maps, tinted curved windscreen, HDR projector headlight + ground light cone + local `PointLight`, HDR brake light, `GA 07` plate, and articulated rider with glossy clearcoat helmet, reflective tinted visor, jacket, and hands gripping the bars.
- **🚙 Open-Top Beach Jeep (`jeep`):** Sculpted beveled tub with flared wheel arches, 7-slot front grille, `TubeGeometry` rollcage, interior dashboard with glowing speedometer dial & steering wheel, twin HDR headlights, wide knobby treaded tires (higher beach sand grip), roof surfboard, spare wheel, and articulated driver.
- **NFS Motion Physics & Visual FX:**
  - Spring-damper chassis pitch (squat under throttle/Nitro, nose-dive under braking) and smooth corner roll/lean.
  - Pooled ground tire skidmark ribbons and rising radial drift smoke/dust particle puffs during sharp high-speed turns or Nitro launches.
  - Speed-reactive chase camera with dynamic FOV widening (`58°` → `74°` on Nitro), subtle road-surface micro-shake at high speed, and smooth lateral drift lag.
  - 3D floating glowing directional waypoint arrow hovering above the vehicle for active Task/Race targets.

### 4.4 Three Game Modes & Living Streets (`js/modes.js`, `js/pedestrians.js`, `js/traffic.js`)
1. **🌴 Free Roam (`free`):** Ambient Goan traffic & pedestrians, surf/bird soundscape, and **5 hidden scenic viewpoints** (`+75 🪙` each, persisted in `viewpointsFound`).
2. **📦 Task Mode (`task`):** Pickup → Drop-Off beach shack deliveries & tourist rides against a countdown timer, guided by the 3D floating directional arrow, glowing road breadcrumb chevrons, tall 3D beacon + pulse ring, rotating mini-map radar pin, and live meter distance indicator.
3. **🏁 Race Mode (`race`):** 2-lap coastal highway circuit (`10` glowing checkpoint arches/lap) vs **4 AI rivals** (2 racing scooters + 2 beach buggies with subtle rubber-banding), **3-2-1-GO!** countdown, live rank (`1st / 5`), Lap/CP counter, **8 respawning cyan Nitro pickup orbs**, and **Podium Results** modal (`Replay Race`, `Next Race (Reverse Circuit)`, `Main Menu`).
4. **Pedestrians (`js/pedestrians.js`):** 22 pooled animated sidewalk & zebra-crosswalk walkers with smart step-back avoidance (`< 8.5m`), zero graphic violence, and gentle speed-penalty/beep feedback on close bumps.
5. **Signal-Aware Traffic (`js/traffic.js`):** 10 pooled sculpted yellow-and-black Goa taxis, streamlined tourist buses, and rental Vespas (hidden during Race Mode) with HDR headlights and brake lights that smoothly decelerate and hold behind Red/Amber traffic signals, other traffic, or the player, honking when blocked.

---

## 5. Fullscreen, Controls & Mobile Landscape Bridge

### 5.1 Parent ↔ Iframe `postMessage` Contract (`play-goa-ride.html` ↔ `goa-ride-frontend/`)
Because the game runs inside `<iframe id="gameIframe">` on `play-goa-ride.html`:
- **Fullscreen Focus & Key Forwarding:** `play-goa-ride.html` auto-focuses `#gameIframe` on load/click/fullscreen transitions AND forwards gameplay keys (`KeyW/A/S/D`, `Arrow*`, `Space`, `Shift*`, `KeyH`, `KeyP`) via `{ type: 'GOA_KEY', eventType, code, repeat }` into `js/input.js` so fullscreen keyboard controls never drop focus.
- **CSS Fullscreen Fallback:** If `requestFullscreen()` rejects or resolves silently (e.g., iOS Safari or embedded webviews), `.css-fullscreen-active` (`100vw × 100dvh`) activates automatically after `120–220ms`, with `✕ Exit Fullscreen` placed cleanly at bottom-center (clear of the top-right mini-map).
- **Mobile Landscape Lock & Rotation Prompt:**
  - Opening on mobile portrait (`<= 760px` & portrait) shows `#rotate-prompt` (*"Landscape Mode Recommended"*) with **`⛶ Launch Landscape Fullscreen`** and **`Continue in Portrait`**.
  - Tapping Launch Landscape Fullscreen (or `▶ Start Goa Ride` on mobile) messages `{ type: 'ENTER_LANDSCAPE_FULLSCREEN' }` to `play-goa-ride.html`, which enters fullscreen and calls `screen.orientation.lock('landscape')`, reporting `{ type: 'LANDSCAPE_LOCK_RESULT', locked }`.
  - If orientation lock is blocked (`locked: false`, e.g., Auto-Rotate disabled or iOS Safari), `#rotate-tip` explicitly prompts the user to enable **Screen Rotation / Auto-Rotate** in device settings and turn sideways.
- **Mobile-Only Touch Controls:** Auto-detected via `pointer: coarse` / `ontouchstart` / `maxTouchPoints > 0` and strictly hidden on desktop (auto-hides if desktop keyboard is pressed):
  - Bottom-Left: `◀` / `▶` steering (`#touch-left`, `#touch-right`)
  - Bottom-Right: `⚡` Nitro, `▼` Brake/Reverse, `▲` Gas (`#touch-nitro`, `#touch-brake`, `#touch-gas`)
- **Page Visibility Auto-Pause:** `document.addEventListener('visibilitychange', ...)` automatically pauses simulation and suspends Web Audio when tab/app is backgrounded.

---

## 6. Local Dev, Persistence & Cache-Busting Rules
- **Run locally:** `npm run dev` (serves root at `http://localhost:3000` with clean URLs via `serve.json`).
- **Storage Key (`localStorage`):** `goa_ride_state_v1` storing `{ quality, vehicle, character, mode, mapId, timeOfDay, volume, muted, coins, tasksCompleted, racesWon, takedowns, viewpointsFound }`.
- **Current Cache Versions (bump on every edit):**
  - `play-goa-ride.html`: iframe `src="goa-ride-frontend/index.html?v=GoaRide_V18"`
  - `goa-ride-frontend/index.html`: `style.css?v=17`, `js/main.js?v=17`
  - `sw.js`: `CACHE_NAME = 'arcade-hub-cache-v490'` (precaches all 6 vehicle cutouts + character cutouts/avatars/faces + `assets/models/manifest.json`)
- **Git Hygiene:** Always stage specific files only (do not commit unrelated local working-tree files like `neon-ghat-drift-frontend/*` or `sunset-coast-moto-frontend/`).

---

## 7. Next Planned Milestone
- After live mobile & desktop testing via the sidebar link, promote **Goa Ride** into a prominent **"New Release"** featured section directly above `.games-grid` on `index.html` using `goa-ride-frontend/thumbnail.svg` and increment the displayed Hub game count.
