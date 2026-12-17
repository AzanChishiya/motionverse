# Testing

## Test layers

| Layer | Command | Location |
| --- | --- | --- |
| TypeScript | `npm run typecheck` | `tsc --noEmit` |
| Unit + gesture evaluation | `npm test` | `src/tests/*.test.ts(x)` |
| Gesture evaluation only | `npm run eval:gestures` | `src/tests/gestureEval.test.ts` |
| End-to-end (Playwright) | `npm run test:e2e` | `e2e/*.spec.ts` |
| Production build | `npm run build` | `vite build` |

Vitest runs in jsdom with Testing Library. The gesture evaluation suite builds deterministic
synthetic landmark fixtures (scales, distances, aspect ratios, rolls, noise, occlusion, relaxed
hands) and checks classification accuracy, temporal stability, recovery, swipe directions,
circular motion at 24/15 fps and stationary jitter.

## Playwright projects

`playwright.config.ts` starts `npm run preview` (the production build on
`http://127.0.0.1:4173`) and defines three projects:

| Project | Browser | Specs | Purpose |
| --- | --- | --- | --- |
| `chromium` | Desktop Chromium 1280×800 | landing, explorer, viewer, presets, settings, camera-unavailable | Functional coverage of the built app |
| `mobile-chromium` | Chromium emulation, Pixel 7 profile | `mobile.spec.ts` | Phone viewport layout, touch fallback, drag, PiP, landscape |
| `chromium-camera` | Desktop Chromium with `--use-fake-device-for-media-stream --use-fake-ui-for-media-stream` | `camera.spec.ts` | Camera permission/lifecycle and the **real** MediaPipe runtime with a synthetic camera stream |

The fake camera device is Chromium's built-in moving test pattern. It contains **no hands**. These
tests prove that WASM and model files load, the GPU delegate starts, real `detectForVideo` calls
run, latency/rate are measured, zero hands are reported for a hand-less stream, and every media
track is stopped on camera-off/exit. They are **not** real-camera or real-hand validation.

Simulated permission denial is done by overriding `navigator.mediaDevices.getUserMedia` to reject
with `NotAllowedError`; that tests the UI error path, not a browser permission prompt.

### Running Playwright locally in a minimal environment

```bash
npx playwright install chromium
npx playwright test --project=chromium
npx playwright test --project=mobile-chromium
npx playwright test --project=chromium-camera
```

In this workspace the headless browser needed system libraries that were not installed; they were
extracted rootlessly from Ubuntu packages into `/tmp/pwroot` and loaded with
`LD_LIBRARY_PATH`/`FONTCONFIG_PATH`/`XDG_DATA_DIRS`. On GitHub Actions,
`npx playwright install --with-deps chromium` installs them normally.

## What was actually run in this workspace

Results from the final verification run are recorded in the deployment report. Summary of the
state used for release:

- `npx tsc --noEmit`: clean.
- `npx vitest run`: 6 test files, 82 tests passed (includes the 14 gesture-evaluation tests).
- `npm run build`: succeeds, see `docs/ARCHITECTURE.md` for chunk sizes.
- Playwright `chromium` project: landing, explorer, viewer, settings, camera-unavailable and the
  52-preset test pass.
- Playwright `mobile-chromium`: 3 tests pass (Chromium emulation only).
- Playwright `chromium-camera`: 3 tests pass (fake camera device, real MediaPipe runtime, no hands).
- Real bugs found and fixed by these tests: missing PiP `<video>` mount when the viewer PiP
  appears after consent, and "tracking lost" flicker on slow devices. A broken GLSL shader in
  Nebula Explorer (invalid `clamp01` in GLSL) was found by the 52-preset browser test and the
  visual audit.

## What was NOT tested

- No physical Android or iOS device; no Safari.
- No real camera and no real hands (the VM has no camera). Gesture classification accuracy on real
  hands, lighting variation, partial visibility in real footage and two-hand detection on live
  video were not validated. Only synthetic landmarks and a hand-less fake camera stream were used.
- Real mobile GPU frame rates, thermal throttling and long-session memory behaviour on hardware.

## Determinism and setup

- `src/tests/setup.ts` registers jest-dom and stubs browser APIs missing in jsdom (ResizeObserver,
  matchMedia, WebGL context where needed).
- `src/tests/experiences.test.ts` mounts every preset in the renderer test harness, runs frames,
  resizes and disposes it, both at the default and the low quality tier.
- The Playwright report and traces are written under `qa/` (gitignored).
