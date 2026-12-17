# Deployment

## Target

Vercel, static Vite build. No server, no environment variables, no secrets.

## Local production build

```bash
npm install        # runs postinstall → scripts/prepare-assets.mjs
npm run build      # runs tsc --noEmit, prepare-assets (prebuild), vite build
npm run preview    # serves dist on http://localhost:4173
```

`scripts/prepare-assets.mjs` prepares the MediaPipe runtime that is intentionally **not**
committed:

- Copies the WASM runtime from `node_modules/@mediapipe/tasks-vision/wasm` to
  `public/mediapipe/wasm/`.
- Downloads `hand_landmarker.task` from
  `https://storage.googleapis.com/mediapipe-models/hand_landmarker/hand_landmarker/float16/1/hand_landmarker.task`
  to `public/models/hand_landmarker.task` and verifies its SHA-256
  (`fbc2a30080c3c557093b5ddfc334698132eb341044ccee322ccf8bcf3607cde1`) before keeping it.
  A second run reuses the cached file after re-verifying the hash.

Both directories are in `.gitignore` (`public/mediapipe/`, `public/models/`), so a clean checkout
recreates them during `npm install` or `npm run build` on Vercel, CI and locally.

## Vercel configuration

`vercel.json`:

- `framework: vite`
- rewrites: everything except `/assets/`, `/mediapipe/`, `/models/` and files with an extension
  is rewritten to `/index.html` (SPA fallback; the app itself uses hash routes).
- cache headers: `/assets/(.*)` → `public, max-age=31536000, immutable`;
  `/mediapipe/(.*)` and `/models/(.*)` → `public, max-age=604800, stale-while-revalidate=86400`.

Project settings expected in Vercel:

| Setting | Value |
| --- | --- |
| Framework preset | Vite |
| Build command | `npm run build` |
| Output directory | `dist` |
| Install command | `npm install` |
| Root directory | repository root |
| Production branch | `main` |

`npm install` is used (not `npm ci`) so that any minor lockfile drift on the Vercel image does
not block a deployment; CI uses `npm ci` to enforce the lockfile.

## Environment variables

None are required by the application. There are no `VITE_*` variables in the code, and no
private credentials are read or exposed at build time. Do not add server secrets with a `VITE_`
prefix: Vite inlines such values into the public bundle.

## Deployment process

1. Preview deployment from a branch or pull request. Vercel's GitHub integration posts the
   preview URL on the PR; deployments for branches other than `main` are previews.
2. Inspect the build log: `npm install`, `postinstall` (assets fetched and verified),
   `tsc --noEmit`, `vite build`.
3. Smoke-test the preview URL (homepage, explorer, viewer, 52 preset routes, `/models/...`,
   `/mediapipe/wasm/...`, deep-link refresh, camera flow over HTTPS).
4. Merge/push to `main` → production deployment.

Required MediaPipe files on the built site:

- `/mediapipe/wasm/vision_wasm_internal.js`
- `/mediapipe/wasm/vision_wasm_internal.wasm`
- `/mediapipe/wasm/vision_wasm_nosimd_internal.js`
- `/mediapipe/wasm/vision_wasm_nosimd_internal.wasm`
- `/models/hand_landmarker.task` (7,819,105 bytes)

## Verification commands

```bash
curl -s -o /dev/null -w "%{http_code}\n" https://<deployment>/
curl -s -o /dev/null -w "%{http_code} %{size_download}\n" https://<deployment>/models/hand_landmarker.task
curl -s -o /dev/null -w "%{http_code} %{size_download}\n" https://<deployment>/mediapipe/wasm/vision_wasm_internal.wasm
```

Camera APIs need HTTPS; both the Vercel production URL and preview URLs are HTTPS.

## Notes and limitations

- The temporary `vercel deploy --temporary` CLI flow creates an anonymous deployment that expires
  after 60 minutes and is not attached to the account. It was used only as an interim HTTPS check
  and is not the production deployment.
- No custom domain is configured.
- The deployment is a static SPA; server-side logging/analytics do not exist.
