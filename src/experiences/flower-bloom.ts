import {
  BaseExperience, THREE, addLightRig, seeded, range, clamp01, smoothstep,
  type ExperienceContext, type ExperienceInput,
} from './kit';

interface Bloom {
  group: THREE.Group;
  head: THREE.Group;
  petals: THREE.Mesh[];
  center: THREE.Mesh;
  stem: THREE.Mesh;
  bloom: number;
  phase: number;
  x: number;
  z: number;
  maxHeight: number;
}

const PETAL_COLORS = [0xff7fa8, 0xffb38a, 0xfff0d6, 0xc3a6ff, 0xff6b6b, 0xffd166, 0xff9ad5, 0x8fd3ff];

class FlowerBloom extends BaseExperience {
  private flowers: Bloom[] = [];
  private meadow = new THREE.Group();
  private energy = 0;
  private rng = seeded('flower-bloom');

  protected build(): void {
    this.setBackdrop('#0a100c', { color: '#0d1712', near: 10, far: 30 });
    this.setCamera([0, 2.7, 8.2], [0, 1.1, 0], 48);
    addLightRig(this.scene, { sky: 0xf2ffe0, ground: 0x20361c, hemiIntensity: 0.8, keyColor: 0xfff0c4, keyIntensity: 2.5, rimColor: 0xb6ffb0, rimIntensity: 1.0 });

    const ground = new THREE.Mesh(
      new THREE.CircleGeometry(14, 40),
      new THREE.MeshStandardMaterial({ color: 0x18351f, roughness: 1 }),
    );
    ground.rotation.x = -Math.PI / 2;
    this.scene.add(ground);

    const stemMat = new THREE.MeshStandardMaterial({ color: 0x3b8a4a, roughness: 0.8 });
    const count = 13;
    for (let i = 0; i < count; i++) {
      const group = new THREE.Group();
      const angle = (i / count) * Math.PI * 2 + 0.3;
      const radius = i === 0 ? 0 : range(this.rng, 1.5, 4.6);
      const x = Math.cos(angle) * radius;
      const z = Math.sin(angle) * radius * 0.62 - 0.9;
      group.position.set(x, 0, z);
      const maxHeight = range(this.rng, 1.15, 2.15);
      const stem = new THREE.Mesh(new THREE.CylinderGeometry(0.035, 0.055, maxHeight, 6), stemMat);
      stem.position.y = maxHeight / 2;
      group.add(stem);

      const leaf = new THREE.Mesh(
        new THREE.SphereGeometry(0.2, 8, 5),
        new THREE.MeshStandardMaterial({ color: 0x3e9450, roughness: 0.75, side: THREE.DoubleSide }),
      );
      leaf.scale.set(1.1, 0.12, 0.42);
      leaf.position.set(0.2, maxHeight * 0.35, 0);
      leaf.rotation.z = 0.5;
      group.add(leaf);

      const head = new THREE.Group();
      head.position.y = maxHeight;
      const color = PETAL_COLORS[i % PETAL_COLORS.length];
      const petalMat = new THREE.MeshStandardMaterial({ color, roughness: 0.5, side: THREE.DoubleSide, emissive: color, emissiveIntensity: 0.18 });
      const petals: THREE.Mesh[] = [];
      const petalCount = 7;
      for (let p = 0; p < petalCount; p++) {
        const petal = new THREE.Mesh(new THREE.SphereGeometry(0.15, 10, 6), petalMat);
        petal.scale.set(1.45, 0.22, 0.72);
        const a = (p / petalCount) * Math.PI * 2;
        petal.userData.angle = a;
        head.add(petal);
        petals.push(petal);
      }
      const center = new THREE.Mesh(
        new THREE.SphereGeometry(0.12, 12, 8),
        new THREE.MeshStandardMaterial({ color: 0xffc83d, emissive: 0xffa200, emissiveIntensity: 0.55, roughness: 0.4 }),
      );
      head.add(center);
      group.add(head);
      this.meadow.add(group);
      this.flowers.push({ group, head, petals, center, stem, bloom: 0.2 + this.rng() * 0.15, phase: this.rng() * 6.28, x, z, maxHeight });
    }
    this.scene.add(this.meadow);
  }

  protected tick(input: ExperienceInput, dt: number): void {
    const m = this.motion;
    const target = input.expand - input.contract;
    this.energy += (target - this.energy) * Math.min(1, dt * 3.5);
    this.meadow.rotation.y += input.rotateDelta * 0.7;

    // Hand position on the meadow plane
    const hx = input.x * 4.4;
    const hz = -input.y * 3.4 - 0.5;

    for (const f of this.flowers) {
      const dist = Math.hypot(f.x - hx, f.z - hz);
      let desired = 0.16;
      if (input.active) {
        const prox = smoothstep(2.4, 0.35, dist);
        desired = Math.max(desired, prox);
        if (input.expand > 0.5) desired = Math.max(desired, 0.8);
        if (input.contract > 0.5) desired = Math.min(desired, 0.22);
        if (input.pinch > 0.5 && dist < 1.2) desired = 1;
      }
      const growSpeed = desired > f.bloom ? 2.8 : 1.4;
      f.bloom += (desired - f.bloom) * Math.min(1, dt * growSpeed);

      // Proximity to camera-facing flowers: scale + petals open
      const b = clamp01(f.bloom);
      const open = smoothstep(0.15, 1, b);
      f.head.position.y = f.maxHeight * (0.55 + 0.45 * b);
      f.stem.scale.y = 0.55 + 0.45 * b;
      f.stem.position.y = (f.maxHeight * (0.55 + 0.45 * b)) / 2;
      f.head.scale.setScalar(0.45 + 0.6 * open);
      for (const petal of f.petals) {
        const a = petal.userData.angle as number;
        const r = 0.05 + open * 0.24;
        petal.position.set(Math.cos(a) * r, open * 0.07 - (1 - open) * 0.06, Math.sin(a) * r);
        petal.rotation.set(0, -a, 0.35 * open);
      }
      (f.center.material as THREE.MeshStandardMaterial).emissiveIntensity = 0.4 + open * 0.9;
      f.group.rotation.z = Math.sin(this.time * 1.1 * m + f.phase) * 0.05;
    }

    const release = Math.max(0, ...input.events.filter((e) => e.type === 'hold_release').map((e) => e.charge ?? 0));
    if (release > 0) {
      for (const f of this.flowers) f.bloom = 1;
      this.ctx.audio.blip(640, 0.3, 'triangle', 0.06);
    }
    this.camera.position.x = Math.sin(this.time * 0.15 * m) * 0.35;
    this.camera.position.y = 2.7 + input.elevateDelta * 2;
    this.camera.lookAt(0, 1.1, 0);
  }
}

export default function create(ctx: ExperienceContext) {
  const xp = new FlowerBloom();
  xp.mount(ctx);
  return xp;
}
