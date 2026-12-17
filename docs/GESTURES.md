# Gestures

Tracking uses two hands at most (`numHands: 2`). Every gesture has a pointer/touch/keyboard
equivalent, so all experiences work without a camera.

## Static poses (one hand)

| Gesture | How it is detected | Typical use |
| --- | --- | --- |
| Open palm (`Palm`) | 3+ non-thumb fingers extended (`open_palm`) | Expand, brighten, scatter |
| Closed fist (`Fist`) | All fingers folded near the palm (reach < 1.22) | Contract, slow down, pull |
| Pinch (`Pinch`) | Thumb tip–index tip ratio below the pinch threshold, index reach > 0.95 and index tip crossing the ring finger | Grab, drag, paint |
| Point (`Point`) | Index extended, middle/ring/pinky folded | Aim, hover, place |
| Thumbs up / down | Thumb extended while the four fingers are folded; direction from thumb tip vs thumb MCP | Confirm, lock, clear |

Geometry rules live in `src/vision/landmarks/fingers.ts`:

- `fingerReach`: wrist→tip distance divided by wrist→MCP distance (scale invariant, works at
  different camera distances and hand sizes).
- Extension: reach > 1.25 **and** (joints straight **or** chain compactness > 0.94).
- Pinch additionally requires `indexReach > 0.95` and `indexOverRing > 1.08` so a closed fist or
  a curled index finger is not classified as a pinch.

All thresholds are relative to the palm size, so they do not depend on the absolute distance to
the camera. Camera-space coordinates are mirrored on X to match the selfie preview, and X is
corrected by the video aspect ratio before mapping to the `[-1, 1]` design space.

## Temporal gestures

Computed in `src/vision/gestures/motion.ts` over a 420 ms window with at least 5 samples:

- Swipe left / right / up / down: dominant axis must exceed the other axis by a 1.15 ratio.
- Circular: accumulated signed turning angle around the window centroid with a minimum radius.
- Hold: sustained pinch or two-hand pinch above the hold time (interpreted in
  `GestureInterpreter`), released as a `hold_release` event with a charge value.
- Two hands: `open_two_hands` (spread), `hands_together` (bring together), `two_hand_pinch`.

## Stability

- `AdaptiveSmoother` filters pointer position with a velocity-dependent cutoff.
- `GestureStabilizer` applies hysteresis (confidence margin) and a minimum duration before a new
  gesture is emitted, and holds the previous gesture briefly during short dropouts.
- `GestureInterpreter` turns stable gestures into events (`click`, `confirm`, `hold_release`,
  `pinch_start`/`pinch_end`, `swipe_*`, `gesture_start`, `cancel`). On tracking loss the
  interpreter resets cleanly and pointer/touch input takes over.

## Evaluation framework

`src/tests/helpers/gestureEval.ts` builds deterministic synthetic landmark fixtures:

- sizes (small, medium, large hand),
- camera distances,
- aspect ratios (16:9, 4:3, portrait, ultrawide),
- hand roll angles,
- Gaussian landmark noise (as a fraction of scaled palm size),
- finger occlusion (dropped/curled fingers),
- relaxed half-open hands that must stay `none`.

`src/tests/gestureEval.test.ts` (run with `npm run eval:gestures`) checks classification accuracy
and temporal behaviour: clean 42/42, noisy 24/24, occlusion 30/30, relaxed hands `none`,
temporal stability, recovery after occluded frames, swipe directions, circular motion at 24 and
15 fps and stationary jitter producing no false swipes.

**Scope of these results:** the fixtures are synthetic, generated from hand geometry in code.
They measure robustness of the geometry rules to noise, scale, aspect, roll and occlusion. They
are **not** a substitute for real-camera accuracy testing with real hands. Thresholds were tuned
against these fixtures and have not been validated with a physical camera in this environment
(see `docs/TESTING.md`, "What was not tested").

## Calibration

`#/playground` includes a calibration wizard (`CalibrationWizard`) that measures neutral hand
position, reach and pinch range and stores a `CalibrationProfile` (sensitivity, dead zone,
minConfidence) in `localStorage`. `normalizeCalibration` clamps any stored profile to safe limits.
