# Mobile compatibility

## What was tested

Testing in this environment was done in **headless Chromium (Playwright)** only:

- Desktop Chromium 1280×800 (software WebGL / SwiftShader).
- Mobile emulation with the Playwright `Pixel 7` device profile (Chromium, 412×915, touch enabled,
  mobile viewport, DPR 2.625) on the landing page, explorer, viewer, playground and calibration
  wizard.

The mobile tests check:

- No horizontal overflow on landing and explorer at phone width.
- Viewer: touch fallback works without a camera; drag steering; PiP show/hide and minimize;
  landscape orientation (915×412) keeps the scene and controls usable.
- Playground and calibration wizard fit inside the phone viewport.
- Settings and explorer cards are usable with touch-sized targets.

## What was NOT tested

- **No physical Android device was available.**
- **No physical iOS device or Safari was available.** iOS Safari was not tested in any form.
- No real front-facing camera on a phone, no real camera permission prompts, no real thermal
  throttling, no real memory-pressure behaviour and no real mobile GPU frame rates were measured.

The points below are implementation notes and expectations based on the code, not verified
results on hardware.

## Implementation notes relevant to mobile

- **Camera selection:** `getUserMedia({ video: { facingMode: 'user', width, height } })` requests
  the front camera on phones. The capture resolution follows the tracking quality tier
  (480p / 640p / 720p), which limits decode and inference cost on phones.
- **Permission flow:** the viewer and playground explain camera use before calling
  `getUserMedia`. Denied permission, missing `mediaDevices`, insecure context and "no camera
  found" produce distinct error messages and touch/mouse controls stay active. The camera is not
  requested on page load.
- **HTTPS:** `getUserMedia` requires a secure context. `localhost` and the Vercel HTTPS
  deployment both qualify; plain HTTP on a LAN IP does not.
- **Preview positioning:** the camera PiP is a draggable panel (`previewPos` stored as fractions
  of free space), its size is adjustable (`previewScale`, 0.14–0.34 of viewport width) and it can
  be minimized or hidden. Mirroring of the preview and coordinates is a setting (`mirrorPreview`).
- **Orientation:** the renderer uses a `ResizeObserver` on its host, so portrait/landscape
  changes resize the canvas and camera aspect. No orientation lock is requested.
- **Touch input:** pointer events cover single-touch steering and dragging; two-finger pinch maps
  to contract/expand where the viewer handles it; all interactive controls use buttons with
  accessible names. `touch-action: none` is applied to the stage so drags do not scroll the page.
- **Fullscreen:** the viewer has a Fullscreen API button; it falls back silently when the browser
  refuses fullscreen.
- **Memory and thermal load:** the renderer caps device pixel ratio by quality tier, particle
  counts scale with `ctx.quality.particleScale`, and `PerformanceMonitor` steps the tier down when
  frames are consistently slow. Preset switching disposes scene resources. None of this was
  measured on a phone.
- **Backgrounding:** tracking stops when the viewer unmounts or the camera is turned off. Browser
  tab backgrounding pauses `requestAnimationFrame`; on return the duplicate-frame guard prevents
  stale-frame inference. Actual lock-screen/background behaviour on phones was not tested.
