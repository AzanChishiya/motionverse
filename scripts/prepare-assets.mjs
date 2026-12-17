#!/usr/bin/env node
/**
 * Prepares the self-hosted MediaPipe assets in public/ before dev/build/install.
 * - Copies the WASM runtime from the installed @mediapipe/tasks-vision package (no network needed).
 * - Downloads the Hand Landmarker model from Google's official model bucket when missing and
 *   verifies its SHA-256 so a corrupted or replaced file is never used.
 *
 * The binaries are not committed to Git; this script makes a clean checkout reproducible.
 */
import { createHash } from 'node:crypto';
import { createWriteStream, existsSync, mkdirSync, readFileSync, renameSync, rmSync, statSync, copyFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { Readable } from 'node:stream';
import { pipeline } from 'node:stream/promises';
import { fileURLToPath } from 'node:url';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const wasmSrc = join(root, 'node_modules', '@mediapipe', 'tasks-vision', 'wasm');
const wasmDst = join(root, 'public', 'mediapipe', 'wasm');
const modelDst = join(root, 'public', 'models', 'hand_landmarker.task');
const MODEL_URL = 'https://storage.googleapis.com/mediapipe-models/hand_landmarker/hand_landmarker/float16/1/hand_landmarker.task';
const MODEL_SHA256 = 'fbc2a30080c3c557093b5ddfc334698132eb341044ccee322ccf8bcf3607cde1';
const WASM_FILES = [
  'vision_wasm_internal.js',
  'vision_wasm_internal.wasm',
  'vision_wasm_nosimd_internal.js',
  'vision_wasm_nosimd_internal.wasm',
  'vision_wasm_module_internal.js',
  'vision_wasm_module_internal.wasm',
];

function sha256File(path) {
  return createHash('sha256').update(readFileSync(path)).digest('hex');
}

// 1. WASM runtime — copied from the pinned npm package.
if (!existsSync(wasmSrc)) {
  console.error('[assets] @mediapipe/tasks-vision is not installed. Run "npm install" first.');
  process.exit(1);
}
mkdirSync(wasmDst, { recursive: true });
let copied = 0;
for (const file of WASM_FILES) {
  const src = join(wasmSrc, file);
  const dst = join(wasmDst, file);
  if (!existsSync(src)) continue;
  if (existsSync(dst) && statSync(dst).size === statSync(src).size) continue;
  copyFileSync(src, dst);
  copied++;
}
if (copied > 0) console.log(`[assets] Copied ${copied} MediaPipe WASM file(s) from @mediapipe/tasks-vision.`);

// 2. Hand Landmarker model — downloaded once and integrity-checked.
const modelOk = existsSync(modelDst) && sha256File(modelDst) === MODEL_SHA256;
if (!modelOk) {
  if (existsSync(modelDst)) {
    console.warn('[assets] Existing hand_landmarker.task failed the SHA-256 check. Re-downloading.');
    rmSync(modelDst, { force: true });
  }
  console.log('[assets] Downloading hand_landmarker.task (7.8 MB) from the official MediaPipe model bucket…');
  mkdirSync(dirname(modelDst), { recursive: true });
  const tmp = `${modelDst}.part`;
  let res;
  try {
    res = await fetch(MODEL_URL);
  } catch (err) {
    console.error(`[assets] Could not reach ${MODEL_URL}: ${err instanceof Error ? err.message : String(err)}`);
    console.error('[assets] The model is required for camera hand tracking. Retry with network access.');
    process.exit(1);
  }
  if (!res.ok || !res.body) {
    console.error(`[assets] Model download failed with HTTP ${res.status}.`);
    process.exit(1);
  }
  await pipeline(Readable.fromWeb(res.body), createWriteStream(tmp));
  const got = sha256File(tmp);
  if (got !== MODEL_SHA256) {
    rmSync(tmp, { force: true });
    console.error(`[assets] Model SHA-256 mismatch (got ${got}). Aborting.`);
    process.exit(1);
  }
  renameSync(tmp, modelDst);
  console.log('[assets] hand_landmarker.task downloaded and verified.');
} else {
  console.log('[assets] MediaPipe WASM and hand_landmarker.task are ready.');
}
