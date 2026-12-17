import {
  BaseExperience, THREE, applyGradientEnvironment, makeGlowTexture, makeGlowSprite, seeded, range, clamp01,
  type ExperienceContext, type ExperienceInput,
} from './kit';

const ATOM_COUNT = 8;
const MODES = ['tetra', 'ring', 'chain'] as const;
type Mode = (typeof MODES)[number];

const ELEMENTS = [
  { color: 0x9aa4b8, radius: 0.34, name: 'C' },
  { color: 0xff5a5a, radius: 0.32, name: 'O' },
  { color: 0x5a8cff, radius: 0.33, name: 'N' },
  { color: 0xf2f4f8, radius: 0.22, name: 'H' },
  { color: 0xffd166, radius: 0.36, name: 'S' },
  { color: 0x6fe8c8, radius: 0.3, name: 'F' },
];

function layoutFor(mode: Mode): Array<[number, number, number]> {
  if (mode === 'tetra') {
    const k = 1.45;
    return [[0, 0, 0], [k, k, k], [k, -k, -k], [-k, k, -k], [-k, -k, k], [k * 1.35, 0, -k * 0.9], [-k * 1.2, k * 0.8, k * 0.4], [0.2, -k * 1.3, 0.5]];
  }
  if (mode === 'ring') {
    const pts: Array<[number, number, number]> = [[0, 0, 0.9], [0, 0.1, -1.0]];
    for (let i = 0; i < 6; i++) {
      const a = (i / 6) * Math.PI * 2;
      pts.push([Math.cos(a) * 1.85, Math.sin(a) * 1.05, 0]);
    }
    return pts;
  }
  // zig-zag chain
  const pts: Array<[number, number, number]> = [];
  for (let i = 0; i < ATOM_COUNT; i++) {
    pts.push([(i - (ATOM_COUNT - 1) / 2) * 1.0, (i % 2 ? 0.55 : -0.55), Math.sin(i * 1.4) * 0.5]);
  }
  return pts;
}

function bondsFor(mode: Mode): Array<[number, number]> {
  if (mode === 'tetra') return [[0, 1], [0, 2], [0, 3], [0, 4], [1, 2], [1, 3], [1, 5], [4, 6], [2, 7], [0, 7]];
  if (mode === 'ring') return [[2, 3], [3, 4], [4, 5], [5, 6], [6, 7], [7, 2], [0, 2], [0, 5], [1, 4], [1, 2], [1, 0]];
  const pairs: Array<[number, number]> = [];
  for (let i = 0; i < ATOM_COUNT - 1; i++) pairs.push([i, i + 1]);
  pairs.push([1, 4], [3, 6]);
  return pairs;
}

class MolecularExplorer extends BaseExperience {
  private group = new THREE.Group();
  private atoms: THREE.Mesh[] = [];
  private atomPos: THREE.Vector3[] = [];
  private atomTargets: THREE.Vector3[] = [];
  private bonds: THREE.Mesh[] = [];
  private bondSet: Array<[number, number]> = [];
  private modeIndex = 0;
  private grabbed = -1;
  private hovered = -1;
  private energy = 0;
  private spin = 0;
  private up = new THREE.Vector3(0, 1, 0);
  private tmpDir = new THREE.Vector3();
  private rng = seeded('molecular-explorer');

  protected build(): void {
    this.setBackdrop('#050b12', { color: '#07121c', near: 16, far: 40 });
    this.setCamera([0, 0, 9.4], [0, 0, 0], 46);
    const env = applyGradientEnvironment(this.scene, '#dbe8ff', '#7890c0', '#101828');
    this.track(env);
    this.scene.add(new THREE.AmbientLight(0xbfd4ff, 0.4));
    const key = new THREE.PointLight(0xffffff, 110, 30, 1.6);
    key.position.set(4, 5, 6);
    const rim = new THREE.PointLight(0x6fb8ff, 100, 30, 1.6);
    rim.position.set(-5, -2, 3);
    this.scene.add(key, rim);

    for (let i = 0; i < ATOM_COUNT; i++) {
      const el = ELEMENTS[i % ELEMENTS.length];
      const mat = new THREE.MeshStandardMaterial({
        color: el.color, roughness: 0.25, metalness: 0.35, envMapIntensity: 1.2, emissive: el.color, emissiveIntensity: 0.12,
      });
      const mesh = new THREE.Mesh(new THREE.SphereGeometry(el.radius, 28, 20), mat);
      this.group.add(mesh);
      this.atoms.push(mesh);
      const p = new THREE.Vector3(range(this.rng, -2, 2), range(this.rng, -1.5, 1.5), range(this.rng, -1, 1));
      this.atomPos.push(p);
      this.atomTargets.push(p.clone());
      mesh.position.copy(p);
    }

    const bondMat = new THREE.MeshStandardMaterial({ color: 0xc8d4ea, roughness: 0.4, metalness: 0.5, envMapIntensity: 1.1 });
    for (let i = 0; i < 14; i++) {
      const bond = new THREE.Mesh(new THREE.CylinderGeometry(0.055, 0.055, 1, 10), bondMat);
      bond.visible = false;
      this.group.add(bond);
      this.bonds.push(bond);
    }
    this.applyMode();
    this.scene.add(this.group);

    const glow = makeGlowSprite(this.track(makeGlowTexture(64, 2.0)), 0x5fb8ff, 8, 0.16);
    glow.position.z = -3;
    this.scene.add(glow);
  }

  private applyMode(): void {
    const mode = MODES[this.modeIndex];
    const layout = layoutFor(mode);
    for (let i = 0; i < ATOM_COUNT; i++) {
      this.atomTargets[i].set(...layout[i]);
    }
    this.bondSet = bondsFor(mode);
  }

  protected tick(input: ExperienceInput, dt: number): void {
    const m = this.motion;
    const target = input.expand - input.contract;
    this.energy += (target - this.energy) * Math.min(1, dt * 3.5);
    this.spin += input.rotateDelta * 0.7 + dt * 0.12 * m;

    const px = input.x * 3.8;
    const py = input.y * 2.6;

    for (const ev of input.events) {
      if (ev.type === 'confirm') {
        this.modeIndex = (this.modeIndex + 1) % MODES.length;
        this.applyMode();
        this.ctx.audio.blip(520 + this.modeIndex * 140, 0.25, 'triangle', 0.05);
      }
      if (ev.type === 'hold_release') {
        this.energy = 1;
        this.ctx.audio.blip(360, 0.3, 'sine', 0.06);
      }
    }

    // Pinch grabs the closest atom; pointing highlights the closest atom.
    const pointer = new THREE.Vector3(px, py, 1.5);
    if (input.active && input.pinch > 0.5) {
      if (this.grabbed < 0) {
        let best = 1.8;
        this.atoms.forEach((a, i) => {
          const d = this.atomPos[i].distanceTo(pointer);
          if (d < best) { best = d; this.grabbed = i; }
        });
        if (this.grabbed >= 0) this.ctx.audio.blip(680, 0.1, 'sine', 0.04);
      }
    } else {
      this.grabbed = -1;
    }
    this.hovered = -1;
    if (input.active) {
      let best = 1.5;
      this.atoms.forEach((_, i) => {
        const d = Math.hypot(this.atomPos[i].x - px, this.atomPos[i].y - py);
        if (d < best) { best = d; this.hovered = i; }
      });
    }

    const spread = 1 + Math.max(0, this.energy) * 0.25;
    this.group.rotation.y = this.spin;
    this.group.rotation.x = Math.sin(this.time * 0.25 * m) * 0.14;
    this.group.scale.setScalar(1 + Math.max(0, this.energy) * 0.08);

    for (let i = 0; i < ATOM_COUNT; i++) {
      const mesh = this.atoms[i];
      const targetPos = this.atomTargets[i].clone().multiplyScalar(spread);
      if (i === this.grabbed) {
        targetPos.copy(pointer);
      } else {
        // Small breathing motion around the layout position (kept in local space)
        targetPos.x += Math.sin(this.time * 1.1 * m + i * 1.3) * 0.06;
        targetPos.y += Math.cos(this.time * 0.9 * m + i * 1.7) * 0.06;
      }
      // Convert pointer from world to group local space (group is rotated by spin)
      if (i === this.grabbed) {
        const inv = new THREE.Matrix4().copy(this.group.matrixWorld).invert();
        targetPos.applyMatrix4(inv);
      }
      this.atomPos[i].lerp(targetPos, Math.min(1, dt * (i === this.grabbed ? 12 : 3.5)));
      mesh.position.copy(this.atomPos[i]);
      const mat = mesh.material as THREE.MeshStandardMaterial;
      const highlight = i === this.hovered ? 1 : 0;
      const selected = i === this.grabbed ? 1 : 0;
      mat.emissiveIntensity = 0.12 + highlight * 0.55 + selected * 0.8 + Math.max(0, this.energy) * 0.25;
      mesh.scale.setScalar(1 + highlight * 0.18 + selected * 0.3 + Math.sin(this.time * 2 + i) * 0.02);
      mesh.rotation.y += dt * 0.6 * m;
    }

    for (let i = 0; i < this.bonds.length; i++) {
      const bond = this.bonds[i];
      if (i >= this.bondSet.length) {
        bond.visible = false;
        continue;
      }
      const [ai, bi] = this.bondSet[i];
      const a = this.atomPos[ai], b = this.atomPos[bi];
      this.tmpDir.subVectors(b, a);
      const len = this.tmpDir.length();
      if (len < 0.01) { bond.visible = false; continue; }
      bond.visible = true;
      bond.position.copy(a).addScaledVector(this.tmpDir, 0.5);
      bond.scale.set(1, Math.max(0.1, len - 0.42), 1);
      bond.quaternion.setFromUnitVectors(this.up, this.tmpDir.normalize());
    }

    this.camera.position.z = 9.4 / Math.max(0.62, Math.min(1.8, input.scale));
    this.camera.position.x = Math.sin(this.time * 0.07 * m) * 0.5;
    this.camera.position.y = input.y * 0.3 * (input.active ? 0.4 : 0);
    this.camera.lookAt(0, 0, 0);
    void clamp01;
  }
}

export default function create(ctx: ExperienceContext) {
  const xp = new MolecularExplorer();
  xp.mount(ctx);
  return xp;
}
