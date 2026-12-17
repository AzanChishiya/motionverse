# MOTIONVERSE

An immersive, mobile-first 3D interactive experience platform powered by real-time hand tracking
and gesture-controlled environments.

MOTIONVERSE is a browser application with 52 procedural 3D experiences — nature, cosmic, abstract,
magic, creative and seasonal scenes. When a camera is available, MediaPipe Hand Landmarker tracks
your hands locally in the browser and turns poses and motions (open palm, fist, pinch, point,
swipe, circle, hold, two hands) into controls for the scene. Mouse, touch and keyboard always work
too, so every experience is fully usable without a camera.

## Screenshots

All screenshots were captured from the production build in Chromium with software WebGL at
1280×800.

| Landing | Explorer |
| --- | --- |
| ![Landing page](docs/screenshots/landing.png) | ![Experience explorer](docs/screenshots/explorer.png) |

| Koi Pond | Nebula Explorer |
| --- | --- |
| ![Koi Pond viewer](docs/screenshots/viewer-koi-pond.png) | ![Nebula Explorer viewer](docs/screenshots/viewer-nebula-explorer.png) |

| Musical Particles | Fireworks Symphony |
| --- | --- |
| ![Musical Particles viewer](docs/screenshots/viewer-musical-particles.png) | ![Fireworks Symphony viewer](docs/screenshots/viewer-fireworks-symphony.png) |

| Gesture Playground | Settings |
| --- | --- |
| ![Gesture Playground](docs/screenshots/playground.png) | ![Settings page](docs/screenshots/settings.png) |

## Features

- **52 experiences in 6 categories**, each with its own Three.js scene, shaders/particles and tick
  logic. See [docs/EXPERIENCES.md](docs/EXPERIENCES.md).
- **Real-time hand tracking** with MediaPipe Hand Landmarker (WASM + `hand_landmarker.task` model,
  up to 2 hands): finger-geometry pose classification, temporal gesture recognition (swipes,
  circles, holds), adaptive smoothing and gesture stabilisation.
- **GPU with CPU fallback**: the MediaPipe GPU delegate is tried first; if creation fails or the
  first GPU inference throws, the tracker switches to the CPU delegate and shows which is active.
- **Camera PiP**: movable/resizable camera preview with mirroring, minimize/hide, skeleton overlay
  and live status. Camera off by default; the app explains camera use before requesting it.
- **Gesture Playground** (`#/playground`): live metrics (delegate, inference latency, detection
  rate, hands tracked, FPS), current gesture, skeleton preview and a calibration wizard.
- **Explorer** (`#/explore`): search, category filters, favourites, recent experiences.
- **Settings** (`#/settings`): graphics quality (Auto/Low/Medium/High/Ultra), particle density,
  tracking quality (Low 480p/12 fps, Balanced 640p/24 fps, High 720p/36 fps), mirroring, PiP size,
  reduced motion, performance mode, sound. Persisted to `localStorage`.
- **Quality scaling and disposal**: FPS/frame-time monitor with automatic tier reduction; deep
  scene disposal on preset switching.
- **Lazy loading**: MediaPipe runtime and every experience module load on demand.
- **Accessibility**: keyboard, mouse and touch fallbacks for every interaction; labelled buttons;
  reduced-motion support; error boundary around scenes.

## Technology stack

- React 18, TypeScript 5.6, Vite 5
- Three.js 0.170 (procedural geometry, custom GLSL shaders, GPU point clouds)
- Zustand 5 with `persist` middleware
- `@mediapipe/tasks-vision` 0.10.14 (Hand Landmarker, WASM, GPU delegate)
- Vitest 2 + Testing Library + jsdom; Playwright 1.66 for end-to-end tests
- No backend, no database, no analytics, no environment variables

## Architecture overview

```
camera / mouse / touch / keyboard
  → vision/ (MediaPipe, landmarks, gestures, smoothing, calibration)
  → interaction/ (GestureInterpreter, assembleInput)
  → engine/ (renderer, disposal, performance, particles, audio)
  → experiences/ (52 scenes built on BaseExperience in kit.ts)
```

Details, data flow and chunking: [docs/ARCHITECTURE.md](docs/ARCHITECTURE.md).

## Installation

Requirements: Node.js 20 or newer (CI uses Node 22) and npm.

```bash
git clone https://github.com/AzanChishiya/motionverse.git
cd motionverse
npm install
```

`npm install` runs `scripts/prepare-assets.mjs` (postinstall), which:

1. copies the MediaPipe WASM runtime from `node_modules/@mediapipe/tasks-vision/wasm` to
   `public/mediapipe/wasm/`, and
2. downloads `hand_landmarker.task` (7.8 MB) to `public/models/hand_landmarker.task` and verifies
   its SHA-256 checksum.

These binaries are not committed; the script recreates them on every install/build. If the
download fails, run `npm run prepare-assets` again.

## Development

```bash
npm run dev        # Vite dev server on http://localhost:3000
npm run typecheck  # tsc --noEmit
npm test           # Vitest unit + gesture evaluation tests
```

Camera access needs a secure context: `http://localhost` works, a plain-HTTP LAN address does not.
Routes are hash-based: `#/`, `#/explore`, `#/experience/<id>`, `#/playground`, `#/settings`.

## Production build

```bash
npm run build      # tsc --noEmit, prepare-assets, vite build → dist/
npm run preview    # serves dist/ on http://localhost:4173
```

The build emits `index.html`, one CSS file and split JS chunks: three vendor chunks for the initial
route (`vendor-three`, `vendor-react`, `vendor-state`) plus `index`, a lazy `vendor-mediapipe`
chunk and one lazy chunk per experience. Measured in this workspace: initial JS ≈ 877 kB
(≈ 240 kB gzip) — `index` 198.9 kB (58.7 gzip), `vendor-three` 533.1 kB (133.4 gzip),
`vendor-react` 142.1 kB (45.6 gzip), `vendor-state` 2.4 kB; `vendor-mediapipe` 125.0 kB
(38.1 gzip) loads only when tracking starts; experience chunks are 2.9–8.5 kB each; CSS 41.0 kB
(8.7 gzip).

## Gesture documentation

| Input | Gesture | Notes |
| --- | --- | --- |
| Steer / hover | Move hand, mouse move, touch drag, arrow keys | Mirrored selfie mapping |
| Trigger | Pinch, click/tap, Enter | |
| Expand | Open palm, `E`, two-finger spread | |
| Contract | Closed fist, `C`, two-finger pinch | |
| Hold / charge | Keep pinch closed, hold mouse/touch, hold `Space` | Release triggers `hold_release` |
| Cancel | Fist-thumbs down or `X` | Clears/reset where supported |
| Rotate | Swipe (hand or pointer drag) | |
| Zoom | Mouse wheel, two-hand spread, PiP controls | |
| Two hands | `2 Hands` — spread / together / pinch | Where listed in the preset metadata |

Exact geometry rules, thresholds, stability handling, calibration and the evaluation framework are
documented in [docs/GESTURES.md](docs/GESTURES.md).

## Camera permission explanation

- The camera is **never** requested on page load. Landing and Explorer do not touch
  `getUserMedia`.
- Entering the viewer shows a consent card explaining that the camera is optional, that video is
  processed locally and never uploaded or recorded, and offers "Continue with touch & mouse" or
  "Enable camera & track hands".
- The Playground has its own "Enable camera & start tracking" button.
- If permission is denied, no camera exists, `mediaDevices` is missing, or the context is
  insecure, a specific message is shown and mouse/touch/keyboard controls remain active.
- Camera consent in the viewer is remembered for the session; turning the camera off stops all
  media tracks immediately.

## Mobile compatibility

**Verified:** phone layout in Chromium emulation (Playwright `Pixel 7` profile, 412×915, touch
enabled) for landing, explorer, viewer, playground and calibration wizard, including touch
fallback, drag steering, PiP controls and landscape orientation (915×412).

**Not verified:** no physical Android device and no iOS device/Safari were available; front-camera
behaviour, real permission prompts, thermal throttling, memory pressure and real device FPS on
phones were not measured. See [docs/MOBILE_COMPATIBILITY.md](docs/MOBILE_COMPATIBILITY.md).

## Performance profiles

Tracking quality presets (`Settings → Tracking quality`):

| Tier | Capture | Detection rate | Interval |
| --- | --- | --- | --- |
| Low | 480×360 | 12/s | ~83 ms |
| Balanced (default) | 640×480 | 24/s | ~42 ms |
| High | 960×720 | 36/s | ~28 ms |

Graphics quality tiers (Auto/Low/Medium/High/Ultra) scale device pixel ratio and particle counts;
Auto steps down when the performance monitor sees sustained slow frames. Performance mode reduces
work further; reduced motion lowers animation amplitudes.

Measured in this workspace (headless Chromium, **software WebGL / SwiftShader**, no GPU):

- Scene render cost: ~22–55 fps at 960×600 with the Low tier across the 52 scenes; frame times
  reported by the in-app monitor 0.1–3.1 ms for JS scene ticks.
- MediaPipe GPU delegate on SwiftShader: first inference ≈ 750–950 ms, then ≈ 550–650 ms per
  frame (≈ 1–2 detections/s). This is a software-rendering measurement, not representative of a
  hardware GPU, where MediaPipe typically runs at interactive rates. Adaptive freshness windows
  keep the UI from reporting "tracking lost" between slow frames.

No real-GPU or mobile-hardware performance numbers were measured. Worker-based inference is not
implemented (see [docs/ARCHITECTURE.md](docs/ARCHITECTURE.md)).

## Testing

```bash
npm run typecheck         # TypeScript
npm test                  # Vitest: 6 files, 82 tests (unit, UI, viewer, experiences, gesture eval)
npm run eval:gestures     # synthetic gesture evaluation suite (14 tests)
npx playwright install --with-deps chromium
npm run test:e2e          # all Playwright projects
```

Playwright projects:

- `chromium` — landing, explorer, viewer lifecycle/deep links, settings persistence,
  camera-unavailable state, and all 52 presets loading, rendering frames and producing no console
  errors.
- `mobile-chromium` — Pixel 7 emulation: layout, touch fallback, drag, PiP, landscape.
- `chromium-camera` — Chromium's **fake camera device** (synthetic test pattern, no hands) with
  the **real** MediaPipe WASM + model: verifies permission handling, GPU delegate startup, real
  inference metrics, track cleanup on camera off/exit. It is not real-camera validation.

Test results, the gesture evaluation framework and an explicit list of what was **not** tested are
in [docs/TESTING.md](docs/TESTING.md) and in the release report of this repository's latest work.

## Deployment

Deployed on Vercel as a static Vite build with Git integration (production branch `main`, preview
deployments for other branches and pull requests). Configuration lives in `vercel.json`; build
settings, asset pipeline, smoke tests and environment notes are in
[docs/DEPLOYMENT.md](docs/DEPLOYMENT.md).

- Build command: `npm run build`
- Output directory: `dist`
- Install command: `npm install`
- Environment variables: none required
- MediaPipe files (`/mediapipe/wasm/*`, `/models/hand_landmarker.task`) are generated during
  install/build from the public CDN and verified by SHA-256.

## Privacy and security

- Camera frames are processed locally in the browser; nothing is uploaded, recorded or persisted.
- No analytics, trackers, third-party runtime scripts or backend.
- `localStorage` holds only settings, calibration numbers, favourites and recent ids.
- No secrets or `.env` files are committed; `.gitignore` excludes env files, build output, QA
  output and camera recordings.
- See [docs/PRIVACY.md](docs/PRIVACY.md).

## Known limitations

- **No real-camera / real-hand validation was performed.** The build environment has no camera or
  physical device. Gesture thresholds were tuned on synthetic landmarks.
- **No physical mobile device was tested**; mobile results are Chromium emulation only. iOS Safari
  was not tested.
- **No internal scene audio is required**; optional sound uses WebAudio and is off by default.
- **Preview thumbnails** in the explorer are illustrated motifs, not scene screenshots.
- **Worker-based inference** is not implemented; MediaPipe runs on the main thread.
- **Single-hand and two-hand detection** exist in the pipeline (`numHands: 2`), but two-hand
  behaviour was only exercised with synthetic unit fixtures, not live video.
- **Performance numbers** come from software WebGL (SwiftShader) in a headless VM; real GPUs will
  differ.
- Very dark scenes (for example between fireworks) were tuned in the visual audit, but visual
  quality on HDR/wide-gamut displays and low-end mobile GPUs was not reviewed.
- No custom domain, no analytics, no server-side features.

## Contributing

1. Open an issue describing the bug or experience idea.
2. Create a branch, keep changes focused, and follow the existing structure:
   new experiences live in `src/experiences/<id>.ts` and are registered in
   `src/presets/registry/index.ts` with metadata in `src/presets/metadata/presets.ts`.
3. Run `npm run typecheck`, `npm test`, `npm run build` and the Playwright projects before opening
   a pull request.
4. Do not commit generated MediaPipe binaries, `dist/`, `qa/`, env files or camera recordings.
5. Describe what you actually tested (device, browser, camera) in the pull request.

## License

**No license is currently declared.** This project has no `LICENSE` file and no license field in
`package.json`. All rights are reserved by the author; the code is publicly viewable but not
licensed for reuse, modification or redistribution until the author adds a license.
