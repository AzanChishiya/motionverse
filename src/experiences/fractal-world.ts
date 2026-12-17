import {
  BaseExperience, THREE, applyGradientEnvironment, makeGlowTexture, makeGlowSprite, seeded, clamp01,
  type ExperienceContext, type ExperienceInput,
} from './kit';

interface Level {
  group: THREE.Group;
  inst: THREE.InstancedMesh;
  depth: number;
  mat: THREE.MeshStandardMaterial;
}

const DEPTH = 4;

class FractalWorld extends BaseExperience {
  private container = new THREE.Group();
  private levels: Level[] = [];
  private energy = 0;
  private burst = 0;
  private spinBoost = 0;
  private spin = 0;
  private coreGlow!: THREE.Sprite;

  protected build(): void {
    this.setBackdrop('#04050f', { color: '#050614', near: 16, far: 46 });
    this.setCamera([0, 1.0, 10], [0, 0, 0], 48);
    const env = applyGradientEnvironment(this.scene, '#dfe8ff', '#6b7fc0', '#0f1424');
    this.track(env);
    this.scene.add(new THREE.AmbientLight(0xbfd0ff, 0.35));
    const key = new THREE.PointLight(0xffe8c8, 120, 34, 1.6);
    key.position.set(4, 5, 6);
    const rim = new THREE.PointLight(0x7a8cff, 110, 34, 1.6);
    rim.position.set(-5, -3, 3);
    this.scene.add(key, rim);

    const baseSize = 2.7;
    // Vertices of the base tetrahedron normalised to circumradius 1
    const k = 1 / Math.sqrt(3);
    const verts = [
      new THREE.Vector3(k, k, k),
      new THREE.Vector3(k, -k, -k),
      new THREE.Vector3(-k, k, -k),
      new THREE.Vector3(-k, -k, k),
    ];
    const colors = [0x6fe8ff, 0x7a8cff, 0xc06bff, 0xffc46b];
    let points: THREE.Vector3[] = [new THREE.Vector3(0, 0, 0)];
    let size = baseSize;

    for (let d = 0; d < DEPTH; d++) {
      const mat = new THREE.MeshStandardMaterial({
        color: colors[d], metalness: 0.7, roughness: 0.22, envMapIntensity: 1.25,
        emissive: colors[d], emissiveIntensity: 0.25 + d * 0.08, side: THREE.DoubleSide,
      });
      const inst = new THREE.InstancedMesh(new THREE.TetrahedronGeometry(1), mat, points.length);
      const dummy = new THREE.Object3D();
      for (let i = 0; i < points.length; i++) {
        dummy.position.copy(points[i]);
        const s = size * (d % 2 === 0 ? 1 : -1);
        dummy.scale.setScalar(s);
        dummy.updateMatrix();
        inst.setMatrixAt(i, dummy.matrix);
      }
      inst.instanceMatrix.needsUpdate = true;
      inst.frustumCulled = false;
      const group = new THREE.Group();
      group.add(inst);
      this.container.add(group);
      this.levels.push({ group, inst, depth: d, mat });

      if (d < DEPTH - 1) {
        const next: THREE.Vector3[] = [];
        const offset = size * 0.5;
        for (const p of points) {
          for (const v of verts) next.push(p.clone().addScaledVector(v, offset));
        }
        points = next;
        size *= 0.5;
      }
    }
    this.container.scale.setScalar(1.0);
    this.scene.add(this.container);

    const tex = this.track(makeGlowTexture(64, 2.0));
    this.coreGlow = makeGlowSprite(tex, 0x8fb8ff, 3.4, 0.6);
    this.scene.add(this.coreGlow);
  }

  protected tick(input: ExperienceInput, dt: number): void {
    const m = this.motion;
    const target = input.expand - input.contract;
    this.energy += (target - this.energy) * Math.min(1, dt * 3);
    this.burst = Math.max(0, this.burst - dt * 1.3);
    this.spinBoost = Math.max(0, this.spinBoost - dt * 1.1);
    this.spin += input.rotateDelta * 0.7 + dt * (0.14 + this.spinBoost * 1.6) * m;

    for (const l of this.levels) {
      const dir = l.depth % 2 === 0 ? 1 : -1;
      l.group.rotation.y = this.spin * dir * (0.55 + l.depth * 0.35);
      l.group.rotation.x = Math.sin(this.time * 0.25 * m + l.depth * 0.6) * 0.28 * (l.depth + 1) * 0.6;
      l.group.rotation.z = Math.cos(this.time * 0.2 * m + l.depth) * 0.12;
      l.mat.emissiveIntensity = 0.22 + l.depth * 0.07 + Math.max(0, this.energy) * 0.35 + this.burst * 0.8;
    }

    const zoom = Math.max(0.55, Math.min(1.9, input.scale)) * (1 + Math.max(0, this.energy) * 0.32 + this.burst * 0.3);
    this.container.scale.setScalar(1 + Math.max(0, this.energy) * 0.1 + this.burst * 0.12);

    for (const ev of input.events) {
      if (ev.type === 'hold_release') {
        this.burst = ev.charge ?? 0.7;
        this.spinBoost = 1;
        this.ctx.audio.blip(420, 0.4, 'triangle', 0.06);
      }
      if (ev.type === 'confirm') {
        this.spinBoost = 1;
        this.spin += 0.8;
        this.ctx.audio.blip(720, 0.25, 'sine', 0.05);
      }
    }

    this.coreGlow.scale.setScalar(2.8 + this.energy * 0.9 + this.burst * 3);
    (this.coreGlow.material as THREE.SpriteMaterial).opacity = 0.4 + Math.max(0, this.energy) * 0.25 + this.burst * 0.35;

    this.camera.position.z = 10 / zoom;
    this.camera.position.x = Math.sin(this.time * 0.08 * m) * 0.9 + input.x * 0.5 * (input.active ? 0.4 : 0);
    this.camera.position.y = 1.0 + input.y * 0.5 * (input.active ? 0.4 : 0);
    this.camera.lookAt(0, 0, 0);
    void clamp01;
    void seeded;
  }
}

export default function create(ctx: ExperienceContext) {
  const xp = new FractalWorld();
  xp.mount(ctx);
  return xp;
}
