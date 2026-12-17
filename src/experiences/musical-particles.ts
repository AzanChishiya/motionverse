import {
  BaseExperience, THREE, makeGlowTexture, makeGlowSprite, seeded, range, clamp01,
  type ExperienceContext, type ExperienceInput,
} from './kit';

const COLUMNS = 28;
const STEPS = 6;
const PENTATONIC = [261.63, 293.66, 329.63, 392.0, 440.0, 523.25, 587.33, 659.25, 783.99, 880.0];
const NOTE_COLORS = [0x5fe8ff, 0x7a8cff, 0xb06bff, 0xff6ad5, 0xff8a5c, 0xffd166, 0x7dffb2];

interface NoteWave {
  pos: Float32Array;
  vel: Float32Array;
  life: Float32Array;
  colors: Float32Array;
}

const WAVE_PARTICLES = 180;

class MusicalParticles extends BaseExperience {
  private bars!: THREE.InstancedMesh;
  private energy = new Float32Array(COLUMNS);
  private hue = new Float32Array(COLUMNS);
  private floorGlow!: THREE.Mesh;
  private waves: NoteWave = { pos: new Float32Array(WAVE_PARTICLES * 3), vel: new Float32Array(WAVE_PARTICLES * 3), life: new Float32Array(WAVE_PARTICLES), colors: new Float32Array(WAVE_PARTICLES * 3) };
  private wavePoints!: THREE.Points;
  private waveCursor = 0;
  private noteCooldown = 0;
  private autoTimer = 0;
  private arpeggio = 0;
  private dummy = new THREE.Object3D();
  private color = new THREE.Color();
  private recent: number[] = [];
  private rng = seeded('musical-particles');

  protected build(): void {
    this.setBackdrop('#07061a', { color: '#090822', near: 16, far: 44 });
    this.setCamera([0, 2.3, 9.2], [0, 1.2, 0], 48);
    this.scene.add(new THREE.AmbientLight(0x8f9cff, 0.5));
    const key = new THREE.PointLight(0xffffff, 80, 26, 1.6);
    key.position.set(0, 5, 6);
    this.scene.add(key);

    // Bars: COLUMNS columns of STEPS stacked cubes
    const geo = new THREE.BoxGeometry(0.3, 0.3, 0.3);
    const mat = new THREE.MeshBasicMaterial({ color: 0xffffff });
    this.bars = new THREE.InstancedMesh(geo, mat, COLUMNS * STEPS);
    for (let c = 0; c < COLUMNS; c++) {
      const base = new THREE.Color(NOTE_COLORS[c % NOTE_COLORS.length]);
      this.hue[c] = c / COLUMNS;
      for (let s = 0; s < STEPS; s++) {
        const idx = c * STEPS + s;
        const f = 0.25 + (s / STEPS) * 0.75;
        this.color.copy(base).multiplyScalar(f);
        this.bars.setColorAt(idx, this.color);
      }
      this.energy[c] = 0.34;
    }
    if (this.bars.instanceColor) this.bars.instanceColor.needsUpdate = true;
    this.bars.frustumCulled = false;
    this.scene.add(this.bars);

    // Floor
    const floor = new THREE.Mesh(
      new THREE.PlaneGeometry(20, 12),
      new THREE.MeshStandardMaterial({ color: 0x0e1030, roughness: 0.35, metalness: 0.7 }),
    );
    floor.rotation.x = -Math.PI / 2;
    floor.position.y = -0.25;
    this.scene.add(floor);
    this.floorGlow = new THREE.Mesh(
      new THREE.PlaneGeometry(13, 5),
      new THREE.MeshBasicMaterial({ color: 0x2a3cff, transparent: true, opacity: 0.12, blending: THREE.AdditiveBlending, depthWrite: false }),
    );
    this.floorGlow.rotation.x = -Math.PI / 2;
    this.floorGlow.position.y = -0.2;
    this.scene.add(this.floorGlow);

    // Note particles that rise from triggered columns
    const tex = this.track(makeGlowTexture(64, 2.0));
    // Ambient stage light behind the equaliser so the scene is never an empty black frame.
    const backGlow = makeGlowSprite(tex, 0x3a5cff, 17, 0.28);
    backGlow.position.set(0, 3.2, -4.5);
    this.scene.add(backGlow);
    const backGlow2 = makeGlowSprite(tex, 0xb04cff, 11, 0.2);
    backGlow2.position.set(3.5, 1.8, -4);
    this.scene.add(backGlow2);
    const wg = new THREE.BufferGeometry();
    wg.setAttribute('position', new THREE.BufferAttribute(this.waves.pos, 3));
    wg.setAttribute('color', new THREE.BufferAttribute(this.waves.colors, 3));
    this.wavePoints = new THREE.Points(wg, new THREE.PointsMaterial({
      size: 0.26, map: tex, vertexColors: true, transparent: true, opacity: 1, depthWrite: false, blending: THREE.AdditiveBlending,
    }));
    this.wavePoints.frustumCulled = false;
    this.scene.add(this.wavePoints);
    for (let i = 0; i < WAVE_PARTICLES; i++) this.waves.life[i] = 0;

    // Light beams on the sides
    const beamMat = new THREE.MeshBasicMaterial({ color: 0x6f8cff, transparent: true, opacity: 0.09, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide });
    for (const x of [-5.2, 5.2]) {
      const beam = new THREE.Mesh(new THREE.PlaneGeometry(1.4, 9), beamMat);
      beam.position.set(x, 3.4, -2);
      beam.rotation.z = x > 0 ? 0.25 : -0.25;
      this.scene.add(beam);
    }
  }

  private noteFreq(col: number): number {
    return PENTATONIC[col % PENTATONIC.length] * (Math.floor(col / PENTATONIC.length) % 2 ? 2 : 1);
  }

  private trigger(col: number, strength: number, playSound: boolean): void {
    const c = Math.max(0, Math.min(COLUMNS - 1, col));
    this.energy[c] = Math.min(1.6, Math.max(this.energy[c], 0.3 + strength));
    const base = new THREE.Color(NOTE_COLORS[c % NOTE_COLORS.length]);
    for (let i = 0; i < 6; i++) {
      const idx = this.waveCursor;
      this.waveCursor = (this.waveCursor + 1) % WAVE_PARTICLES;
      const i3 = idx * 3;
      const x = (c - (COLUMNS - 1) / 2) * 0.36 + range(this.rng, -0.12, 0.12);
      this.waves.pos[i3] = x;
      this.waves.pos[i3 + 1] = 0.4 + this.energy[c] * 2.4;
      this.waves.pos[i3 + 2] = range(this.rng, -0.35, 0.35);
      this.waves.vel[i3] = range(this.rng, -0.25, 0.25);
      this.waves.vel[i3 + 1] = range(this.rng, 1.0, 2.2) * (0.6 + strength);
      this.waves.vel[i3 + 2] = range(this.rng, -0.25, 0.25);
      this.waves.life[idx] = range(this.rng, 1.0, 1.8);
      this.waves.colors[i3] = base.r;
      this.waves.colors[i3 + 1] = base.g;
      this.waves.colors[i3 + 2] = base.b;
    }
    if (playSound) {
      const freq = this.noteFreq(c);
      this.ctx.audio.blip(freq, 0.55, 'triangle', 0.07 + strength * 0.03);
      this.ctx.audio.blip(freq * 2, 0.25, 'sine', 0.025);
    }
  }

  protected tick(input: ExperienceInput, dt: number): void {
    const m = this.motion;
    this.noteCooldown -= dt;
    this.autoTimer -= dt;

    // Column under the hand / pointer
    const activeCol = Math.floor(clamp01((input.x + 1) / 2) * (COLUMNS - 1.001));
    const pressure = input.pinch > 0.5 ? 1 : input.expand > 0.5 ? 0.8 : input.contract > 0.5 ? 0.45 : 0.6;

    if (input.active && input.events.length > 0) {
      for (const ev of input.events) {
        if (ev.type === 'click' || ev.type === 'pinch_start' || ev.type === 'point_start' || ev.type === 'confirm') {
          this.trigger(activeCol, pressure, true);
          this.trigger(Math.max(0, activeCol - 4), pressure * 0.6, false);
          this.trigger(Math.min(COLUMNS - 1, activeCol + 4), pressure * 0.6, false);
        }
      }
    }
    // Sweeping the hand plays the columns it passes over
    if (input.active && this.noteCooldown <= 0) {
      this.noteCooldown = 0.16;
      this.trigger(activeCol, pressure, input.pinch > 0.5 || this.recent.length === 0);
    }
    this.recent.push(activeCol);
    if (this.recent.length > 2) this.recent.shift();

    // Gentle auto arpeggio keeps the scene alive when nobody interacts
    if (!input.active && this.autoTimer <= 0) {
      this.autoTimer = 0.42;
      const col = [3, 5, 8, 10, 12, 15, 17, 19, 22, 24][this.arpeggio % 10];
      this.arpeggio++;
      this.trigger(col, 0.6, true);
      this.trigger(col - 2, 0.3, false);
      this.trigger(col + 2, 0.3, false);
    }
    for (const ev of input.events) {
      if (ev.type === 'hold_release') {
        for (let c = 0; c < COLUMNS; c++) this.energy[c] = Math.min(1.6, this.energy[c] + 0.5 * (ev.charge ?? 0.6));
        this.ctx.audio.thump(0.4);
      }
    }

    // Update bars
    for (let c = 0; c < COLUMNS; c++) {
      this.energy[c] = Math.max(0.1, this.energy[c] - dt * (0.7 + this.energy[c] * 0.9));
      const e = this.energy[c];
      const x = (c - (COLUMNS - 1) / 2) * 0.36;
      for (let s = 0; s < STEPS; s++) {
        const idx = c * STEPS + s;
        const threshold = s / STEPS;
        const visible = e > threshold * 0.85;
        this.dummy.position.set(x, 0.16 + s * 0.38, 0);
        const scale = visible ? 1 + (e - threshold) * 0.55 : 0.001;
        this.dummy.scale.setScalar(scale);
        this.dummy.rotation.set(0, 0, 0);
        this.dummy.updateMatrix();
        this.bars.setMatrixAt(idx, this.dummy.matrix);
      }
    }
    this.bars.instanceMatrix.needsUpdate = true;
    (this.floorGlow.material as THREE.MeshBasicMaterial).opacity = 0.08 + Math.max(...this.energy) * 0.12;

    // Rising note particles
    const pos = this.waves.pos, vel = this.waves.vel, life = this.waves.life;
    for (let i = 0; i < WAVE_PARTICLES; i++) {
      const i3 = i * 3;
      if (life[i] <= 0) {
        pos[i3 + 1] = -99;
        continue;
      }
      life[i] -= dt;
      pos[i3] += vel[i3] * dt;
      pos[i3 + 1] += vel[i3 + 1] * dt * (1 + Math.max(0, input.expand) * 0.8);
      pos[i3 + 2] += vel[i3 + 2] * dt;
      vel[i3 + 1] -= dt * 0.25;
    }
    const wg = this.wavePoints.geometry;
    (wg.getAttribute('position') as THREE.BufferAttribute).needsUpdate = true;
    (wg.getAttribute('color') as THREE.BufferAttribute).needsUpdate = true;

    this.camera.position.x = input.x * 0.5 * (input.active ? 0.4 : 0) + Math.sin(this.time * 0.08 * m) * 0.5;
    this.camera.position.z = 9.2 / Math.max(0.62, Math.min(1.8, input.scale));
    this.camera.lookAt(0, 1.2 + Math.max(...this.energy) * 0.3, 0);
  }
}

export default function create(ctx: ExperienceContext) {
  const xp = new MusicalParticles();
  xp.mount(ctx);
  return xp;
}
