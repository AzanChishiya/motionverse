# Privacy and security

## Camera data

- Camera access starts only after the user chooses to enable it in the viewer, playground or
  calibration wizard. The landing and explorer pages never open the camera.
- Video frames are processed locally in the browser by MediaPipe (`@mediapipe/tasks-vision`).
  Frames, landmarks and images are **never uploaded**, recorded, sent to a server, or written to
  disk/storage.
- No analytics, telemetry, tracking pixels or third-party scripts are included. The only network
  requests are for the app's own static files: JavaScript/CSS bundles, `/mediapipe/wasm/*` and
  `/models/hand_landmarker.task`.
- Turning the camera off, minimizing/closing the preview or leaving the viewer stops every
  `MediaStreamTrack` and closes the landmarker.

## Local storage

`localStorage` key `motionverse-settings-v1` stores only user preferences: graphics/tracking
quality, mirror preference, PiP size and position, reduced motion, performance mode, sound
settings, gesture calibration numbers, favourites and recent experience ids. No images, video or
biometric data are stored.

## Test and QA data

- Automated camera tests use Chromium's synthetic fake capture device; no real camera is used.
- The visual audit script (`scripts/visual-audit.mjs`) saves screenshots of the 3D scenes (no
  camera preview) under `qa/`, which is gitignored and not deployed.
- No recorded camera sessions are included in the repository.

## Repository hygiene

- No secrets, tokens, credentials or environment files are committed. `.gitignore` excludes
  `.env*` (except `.env.example`), `node_modules`, `dist`, `.vercel`, `qa/`, `recordings/` and
  the fetched MediaPipe binaries.
- The app reads no environment variables. Do not add `VITE_`-prefixed secrets: they would be
  inlined into the public bundle.
- Downloaded model files are integrity-checked with a pinned SHA-256 in
  `scripts/prepare-assets.mjs`.

## Known limitations

- The app has no Content-Security-Policy of its own; it relies on the hosting platform's headers.
  MediaPipe's WASM runtime may require `wasm-unsafe-eval` if a CSP is added later.
- Client-side code cannot be protected from users inspecting it; there are no server-side
  components or secrets to protect.
- `file://` or plain-HTTP LAN origins do not provide a secure context, so the browser will refuse
  camera access there.
