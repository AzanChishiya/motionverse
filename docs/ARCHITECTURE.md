# Architecture

MOTIONVERSE is a single-page Vite + React + TypeScript application. It has no backend and no
database. All tracking runs locally in the browser.

## Layers

```
Camera / mouse / keyboard / touch
        │
        ▼
vision/                      camera + MediaPipe + landmark geometry + gestures
  mediapipe/HandLandmarkerService.ts   lazy-loads WASM + model, GPU delegate with CPU fallback
  tracking/HandTrackingEngine.ts       camera stream, rAF loop, duplicate-frame guard, per-hand views
  tracking/TrackingController.ts       start/stop lifecycle, cleanup, settings application
  landmarks/normalize.ts                image-normalized → design space (mirrored, aspect corrected)
  landmarks/fingers.ts                  finger extension, reach ratios, pinch geometry
  gestures/classify.ts                  static poses (palm, fist, pinch, point, thumbs)
  gestures/motion.ts                    temporal gestures (swipe, circle, two-hand)
  smoothing/AdaptiveSmoother.ts         adaptive low-pass filter for pointer motion
  smoothing/GestureStabilizer.ts        hysteresis + minimum hold time for gesture transitions
  calibration/calibration.ts            user calibration profile (sensitivity, dead zone)
        │  TrackingFrame
        ▼
interaction/
  GestureInterpreter.ts      raw gesture stream → stable gesture + discrete events
  assembleInput.ts           TrackingFrame → normalized ExperienceInput (or pointer fallback)
        │  ExperienceInput
        ▼
engine/ + experiences/
  rendering/ExperienceRenderer.ts   WebGLRenderer, sizing, quality tier, render loop
  rendering/disposal.ts             deep disposal of scene resources on preset switch
  performance/PerformanceMonitor.ts FPS and frame-time sampling; quality scaling
  particles/ParticleField.ts        shared GPU point cloud helper
  audio/AudioEngine.ts              optional WebAudio synth (off by default)
  experiences/kit.ts                BaseExperience base class + helpers
  experiences/<id>.ts               one module per experience (52 modules)
```

## State and routing

- `src/state/store.ts` is a Zustand store persisted to `localStorage` under the key
  `motionverse-settings-v1` (settings, calibration, favourites, recent experiences). Camera
  frames and landmarks are never written to storage.
- `src/app/router.ts` is a small hash router (`#/`, `#/explore`, `#/experience/:id`,
  `#/playground`, `#/settings`). Hash routing keeps deep links working on any static host,
  including Vercel, without server rewrites. `vercel.json` also adds a fallback rewrite to
  `index.html` for non-asset paths.

## Presets

- `src/presets/metadata/presets.ts` holds the static metadata for all 52 presets (name, category,
  palette, supported gestures, particle budget, minimum quality tier).
- `src/presets/registry/index.ts` maps each id to a dynamic `import()` of
  `src/experiences/<id>.ts`, so the viewer only downloads the experience it shows.
- Each experience extends `BaseExperience` from `src/experiences/kit.ts` and implements `build()`
  and `tick(input, dt)`. The kit owns the camera, backdrop, resize, reduced-motion factor and
  cleanup of tracked resources.

## Camera and MediaPipe pipeline

1. `CameraManager` requests `getUserMedia({ video, facingMode: 'user' })` with the capture
   resolution of the selected tracking quality tier (Low 480p / Balanced 640p / High 720p).
2. `HandLandmarkerService` dynamically imports `@mediapipe/tasks-vision`, creates a
   `FilesetResolver` from `/mediapipe/wasm`, then a `HandLandmarker` with
   `/models/hand_landmarker.task`, `runningMode: 'VIDEO'` and `numHands: 2`. It tries the GPU
   delegate first and falls back to the CPU delegate when creation fails or when the first GPU
   inference throws. The chosen delegate is shown in the UI (`MediaPipe · GPU delegate` /
   `MediaPipe · CPU delegate`).
3. `HandTrackingEngine` runs one `requestAnimationFrame` loop. It skips detection when the video
   time did not advance (duplicate-frame guard) or when the per-tier interval has not elapsed.
   Each detected hand is converted to a `HandView` in design space: image coordinates are mirrored
   for a selfie view, x/y are normalised to `[-1, 1]` with the video aspect ratio applied, and
   handedness is relabelled consistently with the mirrored preview.
4. Latency (`inferenceMs`) and detection rate (`inferenceFps`) are measured on real calls to
   `detectForVideo` and exposed on every `TrackingFrame`. UI freshness windows scale with the
   measured inference time so slow (software WebGL) devices do not flash "tracking lost" between
   legitimate frames.
5. `TrackingController.stop()` stops every media track, disconnects the video element, cancels
   the animation frame and closes the landmarker. It is called on Exit, on camera toggle-off and
   on unmount (verified by Playwright with a fake camera device).

## Rendering, quality and performance

- `vite.config.ts` splits the bundle into `vendor-three`, `vendor-react`, `vendor-state`,
  `vendor-mediapipe` and `vendor-misc` chunks. `vendor-mediapipe` is loaded only when the user
  enables tracking.
- `PerformanceMonitor` measures frame times and drops the effective quality tier when frames are
  consistently slow; the viewer shows FPS, frame time and the active tier.
- `disposal.ts` traverses the scene on every preset switch and disposes geometries, materials,
  textures, render targets and audio-related resources.
- Quality tiers control device pixel ratio, particle counts through `ctx.quality.particleScale`
  and post-processing-free rendering (all scenes use plain WebGLRenderer materials/shaders).
- Worker-based inference is **not** implemented. `@mediapipe/tasks-vision` drives WebGL and
  DOM video on the main thread; moving it into a worker would require OffscreenCanvas and a
  custom build of the pipeline. This is documented as a limitation, not a feature.

## Accessibility and input

Mouse, touch and keyboard always work, with or without a camera. The viewer shows a hint bar
with the active bindings. `prefers-reduced-motion` lowers the motion factor; the Settings page
can override it.
