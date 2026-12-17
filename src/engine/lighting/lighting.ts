import * as THREE from 'three';

export interface LightRigOptions {
  sky?: THREE.ColorRepresentation;
  ground?: THREE.ColorRepresentation;
  hemiIntensity?: number;
  keyColor?: THREE.ColorRepresentation;
  keyIntensity?: number;
  keyPosition?: [number, number, number];
  rimColor?: THREE.ColorRepresentation;
  rimIntensity?: number;
  rimPosition?: [number, number, number];
  ambientColor?: THREE.ColorRepresentation;
  ambientIntensity?: number;
  showSpot?: boolean;
}

export interface LightRig {
  hemi: THREE.HemisphereLight;
  key: THREE.DirectionalLight;
  rim: THREE.DirectionalLight;
  ambient: THREE.AmbientLight;
}

/** Standard three-point style rig used by the lit presets. */
export function addLightRig(scene: THREE.Scene, opts: LightRigOptions = {}): LightRig {
  const hemi = new THREE.HemisphereLight(opts.sky ?? 0xbfd8ff, opts.ground ?? 0x2a2220, opts.hemiIntensity ?? 0.65);
  const key = new THREE.DirectionalLight(opts.keyColor ?? 0xffffff, opts.keyIntensity ?? 2.4);
  key.position.set(...(opts.keyPosition ?? [4, 7, 6]));
  const rim = new THREE.DirectionalLight(opts.rimColor ?? 0x7fb2ff, opts.rimIntensity ?? 1.3);
  rim.position.set(...(opts.rimPosition ?? [-6, 3, -5]));
  const ambient = new THREE.AmbientLight(opts.ambientColor ?? 0xffffff, opts.ambientIntensity ?? 0.25);
  scene.add(hemi, key, rim, ambient);
  return { hemi, key, rim, ambient };
}

/** Warm point light helper with a sensible physically-based intensity. */
export function addPointLight(scene: THREE.Scene, color: THREE.ColorRepresentation, intensity: number, distance: number, x: number, y: number, z: number): THREE.PointLight {
  const light = new THREE.PointLight(color, intensity, distance, 1.8);
  light.position.set(x, y, z);
  scene.add(light);
  return light;
}
