import {
  BaseExperience, THREE, applyGradientEnvironment, makeGlowTexture, makeGlowSprite, seeded, clamp01,
  type ExperienceContext, type ExperienceInput,
} from './kit';

const FONT: Record<string, string[]> = {
  M: ['#...#', '##.##', '#.#.#', '#...#', '#...#', '#...#', '#...#'],
  O: ['.###.', '#...#', '#...#', '#...#', '#...#', '#...#', '.###.'],
  T: ['#####', '..#..', '..#..', '..#..', '..#..', '..#..', '..#..'],
  I: ['#####', '..#..', '..#..', '..#..', '..#..', '..#..', '#####'],
  V: ['#...#', '#...#', '#...#', '#...#', '#...#', '.#.#.', '..#..'],
  E: ['#####', '#....', '#....', '####.', '#....', '#....', '#####'],
  N: ['#...#', '##..#', '#.#.#', '#..##', '#...#', '#...#', '#...#'],
  R: ['####.', '#...#', '#...#', '####.', '#.#..', '#..#.', '#...#'],
  S: ['.####', '#....', '#....', '.###.', '....#', '....#', '####.'],
  P: ['####.', '#...#', '#...#', '####.', '#....', '#....', '#....'],
  L: ['#....', '#....', '#....', '#....', '#....', '#....', '#####'],
  A: ['.###.', '#...#', '#...#', '#####', '#...#', '#...#', '#...#'],
  Y: ['#...#', '#...#', '.#.#.', '..#..', '..#..', '..#..', '..#..'],
  C: ['.###.', '#...#', '#....', '#....', '#....', '#...#', '.###.'],
};

const WORDS = ['MOVE', 'PLAY', 'CREATE', 'MOTION'];
const SPACING = 0.4;

function wordVoxels(word: string): THREE.Vector3[] {
  const pts: THREE.Vector3[] = [];
  const letters = word.split('');
  const totalCols = letters.length * 6 - 1;
  letters.forEach((ch, li) => {
    const rows = FONT[ch];
    if (!rows) return;
    for (let ry = 0; ry < rows.length; ry++) {
      for (let cx = 0; cx < 5; cx++) {
        if (rows[ry][cx] === '#') {
          pts.push(new THREE.Vector3((li * 6 + cx - totalCols / 2 + 0.5) * SPACING, (3 - ry) * SPACING, 0));
        }
      }
    }
  });
  return pts;
}

class MorphingTypography extends BaseExperience {
  private textGroup = new THREE.Group();
  private mesh!: THREE.InstancedMesh;
  private current: THREE.Vector3[] = [];
  private vectorSets: THREE.Vector3[][] = [];
  private wordIndex = 0;
  private autoTimer = 0;
  private explode = 0;
  private burst = 0;
  private spin = 0;
  private rng = seeded('morphing-typography');
  private dummy = new THREE.Object3D();

  protected build(): void {
    this.setBackdrop('#05060f', { color: '#060814', near: 22, far: 55 });
    this.setCamera([0, 0, 16], [0, 0, 0], 50);
    const env = applyGradientEnvironment(this.scene, '#e8eeff', '#8295c8', '#141a2c');
    this.track(env);
    this.scene.add(new THREE.AmbientLight(0xbfd0ff, 0.35));
    const key = new THREE.PointLight(0xffe6c0, 160, 40, 1.5);
    key.position.set(5, 6, 10);
    const rim = new THREE.PointLight(0x6fb8ff, 140, 40, 1.5);
    rim.position.set(-7, -3, 6);
    this.scene.add(key, rim);

    this.vectorSets = WORDS.map((w) => wordVoxels(w));
    const maxCount = Math.max(...this.vectorSets.map((s) => s.length));
    const geo = new THREE.BoxGeometry(0.3, 0.3, 0.3);
    const mat = new THREE.MeshStandardMaterial({ color: 0xffffff, metalness: 0.75, roughness: 0.22, envMapIntensity: 1.35, emissive: 0x151a2a, emissiveIntensity: 0.4 });
    this.mesh = new THREE.InstancedMesh(geo, mat, maxCount);
    const color = new THREE.Color();
    for (let i = 0; i < maxCount; i++) {
      color.setHSL(0.08 + (i / maxCount) * 0.5, 0.85, 0.62);
      this.mesh.setColorAt(i, color);
      this.current.push(this.vectorSets[this.wordIndex][i % this.vectorSets[this.wordIndex].length].clone());
    }
    if (this.mesh.instanceColor) this.mesh.instanceColor.needsUpdate = true;
    this.mesh.frustumCulled = false;
    this.textGroup.add(this.mesh);
    this.scene.add(this.textGroup);

    const tex = this.track(makeGlowTexture(64, 2.0));
    const glow = makeGlowSprite(tex, 0x6f9cff, 10, 0.18);
    glow.position.set(0, 0, -1.5);
    this.scene.add(glow);
  }

  private selectWord(index: number): void {
    const next = ((index % WORDS.length) + WORDS.length) % WORDS.length;
    if (next === this.wordIndex) return;
    this.wordIndex = next;
    this.ctx.audio.blip(440 + next * 110, 0.2, 'triangle', 0.05);
  }

  protected tick(input: ExperienceInput, dt: number): void {
    const m = this.motion;
    const target = input.expand - input.contract;
    this.explode += (target - this.explode) * Math.min(1, dt * 3);
    this.burst = Math.max(0, this.burst - dt * 1.4);
    this.spin += input.rotateDelta * 0.5 + (input.gesture === 'circular' ? dt * 1.2 : 0);

    // Word selection: point or pinch left/right to pick a word, otherwise auto-cycle.
    const selecting = input.active && (input.pinch > 0.5 || input.gesture === 'pointing' || input.keys.confirm);
    if (selecting) {
      const idx = Math.floor(clamp01((input.x + 1) / 2) * WORDS.length * 0.999);
      this.selectWord(idx);
      this.autoTimer = 0;
    } else {
      this.autoTimer += dt;
      if (this.autoTimer > 7) {
        this.autoTimer = 0;
        this.selectWord(this.wordIndex + 1);
      }
    }
    for (const ev of input.events) {
      if (ev.type === 'confirm') this.selectWord(this.wordIndex + 1);
      if (ev.type === 'hold_release') {
        this.burst = ev.charge ?? 0.7;
        this.ctx.audio.thump(0.4);
      }
    }

    const targetSet = this.vectorSets[this.wordIndex];
    const n = this.current.length;
    const t = this.time * m;
    const burstDir = this.burst;
    const ease = Math.min(1, dt * (4.2 + burstDir * 4));
    for (let i = 0; i < n; i++) {
      const tp = targetSet[i % targetSet.length];
      const c = this.current[i];
      c.x += (tp.x - c.x) * ease;
      c.y += (tp.y - c.y) * ease;
      c.z += (tp.z - c.z) * ease;
      const wobble = Math.sin(t * 1.3 + i * 0.6) * 0.035;
      const zOff = (this.explode * (0.9 + Math.sin(i * 1.7 + t) * 0.8) + burstDir * (1.6 + Math.cos(i * 2.1) * 1.4));
      this.dummy.position.set(c.x + wobble, c.y + Math.cos(t + i) * 0.02, c.z + zOff);
      this.dummy.rotation.set(t * 0.2 + i, t * 0.3 + i * 0.5, burstDir * i * 0.3);
      const s = 1 + burstDir * 0.4 + Math.abs(zOff) * 0.12;
      this.dummy.scale.set(s, s, s);
      this.dummy.updateMatrix();
      this.mesh.setMatrixAt(i, this.dummy.matrix);
    }
    this.mesh.instanceMatrix.needsUpdate = true;

    const aspect = this.width / Math.max(1, this.height);
    const fit = Math.min(1.15, Math.max(0.45, aspect * 1.02));
    this.textGroup.scale.setScalar(fit * Math.max(0.75, Math.min(1.5, input.scale)));
    this.textGroup.rotation.y = Math.sin(t * 0.35) * 0.22 + this.spin * 0.4;
    this.textGroup.rotation.x = input.y * 0.18 * (input.active ? 1 : 0) - 0.05;
    this.textGroup.position.x = input.x * 0.4 * (input.active ? 0.5 : 0);

    this.camera.position.z = 16;
    this.camera.lookAt(0, 0, 0);
    void this.rng;
  }
}

export default function create(ctx: ExperienceContext) {
  const xp = new MorphingTypography();
  xp.mount(ctx);
  return xp;
}
