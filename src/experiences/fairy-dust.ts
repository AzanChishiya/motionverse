import {
  BaseExperience, THREE, makeGlowTexture, makeGlowSprite, seeded, range, clamp01,
  type ExperienceContext, type ExperienceInput,
} from './kit';

const COUNT = 560;

class FairyDust extends BaseExperience {
  private points!: THREE.Points;
  private pos!: Float32Array;
  private vel!: Float32Array;
  private colors!: Float32Array;
  private offsets!: Float32Array;
  private speeds!: Float32Array;
  private hand!: THREE.Sprite;
  private energy = 0;
  private mode = 0; // 0 idle, 1 gather, 2 scatter, 3 swirl
  private rng = seeded('fairy-dust');
  private pointer = new THREE.Vector3(0, 0.6, 0.6);
  private flash = 0;

  protected build(): void {
    this.setBackdrop('#06041a', { color: '#080622', near: 18, far: 48 });
    this.setCamera([0, 0.6, 9.4], [0, 0.6, 0], 50);
    this.scene.add(new THREE.AmbientLight(0x7a6cff, 0.4));

    this.pos = new Float32Array(COUNT * 3);
    this.vel = new Float32Array(COUNT * 3);
    this.colors = new Float32Array(COUNT * 3);
    this.offsets = new Float32Array(COUNT * 4);
    this.speeds = new Float32Array(COUNT);
    const c = new THREE.Color();
    for (let i = 0; i < COUNT; i++) {
      const r = range(this.rng, 0.5, 5);
      const a = this.rng() * Math.PI * 2;
      this.pos[i * 3] = Math.cos(a) * r;
      this.pos[i * 3 + 1] = 0.6 + Math.sin(a * 1.3) * r * 0.5;
      this.pos[i * 3 + 2] = Math.sin(a) * r * 0.4;
      this.offsets[i * 4] = this.rng() * Math.PI * 2;
      this.offsets[i * 4 + 1] = range(this.rng, 0.15, 0.85);
      this.offsets[i * 4 + 2] = range(this.rng, -1.2, 1.2);
      this.offsets[i * 4 + 3] = range(this.rng, 0.2, 0.9);
      this.speeds[i] = range(this.rng, 0.6, 1.8);
      c.setHSL(0.55 + this.rng() * 0.35, 0.95, 0.68);
      this.colors[i * 3] = c.r;
      this.colors[i * 3 + 1] = c.g;
      this.colors[i * 3 + 2] = c.b;
    }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(this.pos, 3));
    geo.setAttribute('color', new THREE.BufferAttribute(this.colors, 3));
    const tex = this.track(makeGlowTexture(64, 2.0));
    this.points = new THREE.Points(geo, new THREE.PointsMaterial({
      size: 0.17, map: tex, vertexColors: true, transparent: true, opacity: 0.95, depthWrite: false, blending: THREE.AdditiveBlending,
    }));
    this.points.frustumCulled = false;
    this.scene.add(this.points);

    this.hand = makeGlowSprite(tex, 0xbfe8ff, 1.6, 0.65);
    this.scene.add(this.hand);

    // Soft backdrop stars
    const bgGeo = new THREE.BufferGeometry();
    const bgCount = this.count(240);
    const bgPos = new Float32Array(bgCount * 3);
    for (let i = 0; i < bgCount; i++) {
      bgPos[i * 3] = range(this.rng, -12, 12);
      bgPos[i * 3 + 1] = range(this.rng, -6, 8);
      bgPos[i * 3 + 2] = range(this.rng, -12, -5);
    }
    bgGeo.setAttribute('position', new THREE.BufferAttribute(bgPos, 3));
    this.scene.add(new THREE.Points(bgGeo, new THREE.PointsMaterial({
      color: 0x9f8fff, size: 0.2, map: tex, transparent: true, opacity: 0.5, depthWrite: false, blending: THREE.AdditiveBlending,
    })));
  }

  protected tick(input: ExperienceInput, dt: number): void {
    const m = this.motion;
    const target = input.expand - input.contract;
    this.energy += (target - this.energy) * Math.min(1, dt * 3.5);
    this.flash = Math.max(0, this.flash - dt * 1.5);

    // Pointer in world space: hand when tracking, otherwise the mouse/touch pointer
    const tx = input.active ? input.x * 4.5 : Math.sin(this.time * 0.4 * m) * 1.4;
    const ty = input.active ? 0.7 + input.y * 2.5 : 0.8 + Math.cos(this.time * 0.33 * m) * 0.7;
    this.pointer.x += (tx - this.pointer.x) * Math.min(1, dt * 7);
    this.pointer.y += (ty - this.pointer.y) * Math.min(1, dt * 7);
    this.hand.position.copy(this.pointer);
    this.hand.position.z += 0.3;
    this.hand.scale.setScalar(1.2 + Math.max(0, this.energy) * 1.2 + this.flash * 2 + (input.pinch > 0.5 ? 0.6 : 0));
    (this.hand.material as THREE.SpriteMaterial).opacity = input.active ? 0.6 : 0.35;
    (this.hand.material as THREE.SpriteMaterial).color.setHSL(0.55 + input.x * 0.1, 0.9, 0.72);

    // Mode target: gather (fist/pinch), scatter (palm), otherwise swirl
    if (input.active && (input.contract > 0.5 || input.pinch > 0.5)) this.mode = 1;
    else if (input.active && input.expand > 0.5) this.mode = 2;
    else this.mode = 3;
    const orbit = input.pinch > 0.5 ? 1.25 : 0.9 + Math.max(0, this.energy) * 0.5;
    const spread = this.mode === 2 ? 3.2 : this.mode === 1 ? 0.36 + orbit * 0.3 : 1.35 + orbit * 0.4;

    const t = this.time;
    const pos = this.pos, vel = this.vel;
    for (let i = 0; i < COUNT; i++) {
      const i3 = i * 3, i4 = i * 4;
      const off = this.offsets[i4];
      const r = this.offsets[i4 + 1] * spread;
      const a = off + t * this.offsets[i4 + 3] * (1.2 + Math.max(0, this.energy) * 2.2) * m * (this.mode === 2 ? -0.6 : 1);
      const bx = this.pointer.x + Math.cos(a) * r;
      const by = this.pointer.y + Math.sin(a * 1.3 + this.offsets[i4 + 2]) * r * 0.62 + this.offsets[i4 + 2] * 0.35;
      const bz = this.pointer.z + Math.sin(a) * r * 0.42;

      const k = this.mode === 2 ? 8 : 5.5;
      const damp = this.mode === 1 ? 3.2 : 2.2;
      vel[i3] += ((bx - pos[i3]) * k - vel[i3] * damp) * dt;
      vel[i3 + 1] += ((by - pos[i3 + 1]) * k - vel[i3 + 1] * damp) * dt;
      vel[i3 + 2] += ((bz - pos[i3 + 2]) * k - vel[i3 + 2] * damp) * dt;
      pos[i3] += vel[i3] * dt;
      pos[i3 + 1] += vel[i3 + 1] * dt;
      pos[i3 + 2] += vel[i3 + 2] * dt;
    }
    (this.points.geometry.getAttribute('position') as THREE.BufferAttribute).needsUpdate = true;

    const mat = this.points.material as THREE.PointsMaterial;
    mat.size = 0.15 + Math.max(0, this.energy) * 0.05 + this.flash * 0.08;
    mat.opacity = 0.75 + Math.sin(t * 2.4) * 0.12 + this.flash * 0.2;

    for (const ev of input.events) {
      if (ev.type === 'hold_release' || ev.type === 'confirm') {
        this.flash = 1;
        // Kick particles outward
        for (let i = 0; i < COUNT; i++) {
          const dx = this.pos[i * 3] - this.pointer.x, dy = this.pos[i * 3 + 1] - this.pointer.y;
          const d = Math.hypot(dx, dy) + 0.2;
          this.vel[i * 3] += (dx / d) * 6;
          this.vel[i * 3 + 1] += (dy / d) * 6 + 1.5;
        }
        this.ctx.audio.blip(ev.type === 'confirm' ? 980 : 620, 0.4, 'sine', 0.05);
      }
    }

    this.camera.position.x = -input.x * 0.4 * (input.active ? 0.4 : 0) + Math.sin(t * 0.07 * m) * 0.35;
    this.camera.position.z = 9.4 / Math.max(0.62, Math.min(1.8, input.scale));
    this.camera.lookAt(0, 0.6, 0);
    void clamp01; void this.speeds;
  }
}

export default function create(ctx: ExperienceContext) {
  const xp = new FairyDust();
  xp.mount(ctx);
  return xp;
}
