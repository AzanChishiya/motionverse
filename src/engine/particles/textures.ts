import * as THREE from 'three';

/** Radial soft particle texture generated in memory (no canvas, works in tests too). */
export function makeGlowTexture(size = 64, falloff = 2.2): THREE.DataTexture {
  const data = new Uint8Array(size * size * 4);
  const c = (size - 1) / 2;
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const dx = (x - c) / c;
      const dy = (y - c) / c;
      const d = Math.sqrt(dx * dx + dy * dy);
      const a = Math.max(0, 1 - d);
      const alpha = Math.pow(a, falloff);
      const i = (y * size + x) * 4;
      data[i] = 255;
      data[i + 1] = 255;
      data[i + 2] = 255;
      data[i + 3] = Math.round(alpha * 255);
    }
  }
  const tex = new THREE.DataTexture(data, size, size, THREE.RGBAFormat);
  tex.magFilter = THREE.LinearFilter;
  tex.minFilter = THREE.LinearFilter;
  tex.generateMipmaps = false;
  tex.needsUpdate = true;
  return tex;
}

/** Vertical gradient equirectangular environment map for reflections. */
export function makeGradientEnv(top: string, horizon: string, bottom: string): THREE.DataTexture {
  const w = 64;
  const h = 32;
  const data = new Uint8Array(w * h * 4);
  const cTop = new THREE.Color(top);
  const cHor = new THREE.Color(horizon);
  const cBot = new THREE.Color(bottom);
  const tmp = new THREE.Color();
  for (let y = 0; y < h; y++) {
    // Row 0 is the top of the sky in equirectangular layout.
    const t = y / (h - 1);
    if (t < 0.5) tmp.copy(cTop).lerp(cHor, t / 0.5);
    else tmp.copy(cHor).lerp(cBot, (t - 0.5) / 0.5);
    const band = Math.exp(-Math.pow((t - 0.5) * 9, 2)) * 0.35;
    for (let x = 0; x < w; x++) {
      const i = (y * w + x) * 4;
      data[i] = Math.min(255, Math.round((tmp.r + band) * 255));
      data[i + 1] = Math.min(255, Math.round((tmp.g + band) * 255));
      data[i + 2] = Math.min(255, Math.round((tmp.b + band) * 255));
      data[i + 3] = 255;
    }
  }
  const tex = new THREE.DataTexture(data, w, h, THREE.RGBAFormat);
  tex.mapping = THREE.EquirectangularReflectionMapping;
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.magFilter = THREE.LinearFilter;
  tex.minFilter = THREE.LinearFilter;
  tex.needsUpdate = true;
  return tex;
}

/** Set scene.environment to a compact procedural gradient and return it for tracking. */
export function applyGradientEnvironment(scene: THREE.Scene, top: string, horizon: string, bottom = '#05060a'): THREE.DataTexture {
  const env = makeGradientEnv(top, horizon, bottom);
  scene.environment = env;
  return env;
}

export function makeGlowSprite(texture: THREE.Texture, color: THREE.ColorRepresentation, size = 1, opacity = 0.9): THREE.Sprite {
  const material = new THREE.SpriteMaterial({
    map: texture,
    color,
    transparent: true,
    opacity,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
  });
  const sprite = new THREE.Sprite(material);
  sprite.scale.setScalar(size);
  return sprite;
}

export function makePointsMaterial(color: THREE.ColorRepresentation, size: number, map: THREE.Texture, opacity = 1): THREE.PointsMaterial {
  return new THREE.PointsMaterial({
    color,
    size,
    map,
    transparent: true,
    opacity,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
    sizeAttenuation: true,
  });
}
