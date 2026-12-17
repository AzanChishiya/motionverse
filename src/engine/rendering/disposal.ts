import * as THREE from 'three';

/** Dispose a material and any textures attached to its properties. */
export function disposeMaterial(material: THREE.Material | THREE.Material[] | undefined): void {
  if (!material) return;
  const list = Array.isArray(material) ? material : [material];
  for (const mat of list) {
    if (!mat) continue;
    const record = mat as unknown as Record<string, unknown>;
    for (const key of Object.keys(record)) {
      const value = record[key];
      if (value && typeof value === 'object' && (value as THREE.Texture).isTexture) {
        try { (value as THREE.Texture).dispose(); } catch { /* ignore */ }
      }
    }
    try { mat.dispose(); } catch { /* ignore */ }
  }
}

/** Traverse an object tree and dispose all geometries, materials and attached textures. */
export function disposeObject(root: THREE.Object3D): void {
  root.traverse((obj) => {
    const mesh = obj as THREE.Mesh & { geometry?: THREE.BufferGeometry; material?: THREE.Material | THREE.Material[] };
    if (mesh.geometry) {
      try { mesh.geometry.dispose(); } catch { /* ignore */ }
    }
    if (mesh.material) disposeMaterial(mesh.material);
  });
}
