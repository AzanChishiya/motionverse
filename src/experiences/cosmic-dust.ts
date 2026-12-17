import {
  BaseExperience, THREE, ParticleField, makeGlowTexture, makeGlowSprite, seeded, clamp01,
  type ExperienceContext, type ExperienceInput,
} from './kit';

class CosmicDust extends BaseExperience {
  private field!: ParticleField;
  private halo!: THREE.Sprite;
  private pointerMark!: THREE.Sprite;
  private energy = 0;
  private swirl = 0;
  private attract = 0;
  private spin = 0;
  private burst = 0;
  private rng = seeded('cosmic-dust');

  protected build(): void {
    this.setBackdrop('#03040a', { color: '#04050f', near: 18, far: 60 });
    this.setCamera([0, 1.2, 9.4], [0, 0, 0], 52);

    const count = this.count(5200);
    this.field = new ParticleField({
      count, radius: 5.6, distribution: 'box', colorA: 0x7dd3fc, colorB: 0xc084fc, size: 22, opacity: 0.9, seed: this.rng,
    });
    // Flatten the box into a denser slab near z=0 so the dust reads as a field, not a cube.
    const pos = this.field.geometry.getAttribute('position') as THREE.BufferAttribute;
    for (let i = 0; i < pos.count; i++) {
      const z = pos.getZ(i);
      pos.setZ(i, z * 0.5 + Math.sin(pos.getX(i) * 0.8) * 0.4);
    }
    pos.needsUpdate = true;
    this.scene.add(this.field.points);
    this.track(this.field);

    const tex = this.track(makeGlowTexture(64, 2.0));
    this.halo = makeGlowSprite(tex, 0x5b8cff, 9, 0.22);
    this.halo.position.z = -3;
    this.scene.add(this.halo);

    this.pointerMark = makeGlowSprite(tex, 0xa5e8ff, 1.3, 0.75);
    this.scene.add(this.pointerMark);

    const bg = new ParticleField({ count: this.count(520), radius: 26, distribution: 'shell', colorA: 0xffffff, colorB: 0x9fc0ff, size: 13, opacity: 0.55, seed: this.rng });
    this.scene.add(bg.points);
    this.track(bg);
  }

  protected tick(input: ExperienceInput, dt: number): void {
    const m = this.motion;
    const energyTarget = input.expand - input.contract;
    this.energy += (energyTarget - this.energy) * Math.min(1, dt * 3.2);
    this.burst = Math.max(0, this.burst - dt * 1.6);

    let attractTarget = 0.25;
    if (input.pinch > 0.5) attractTarget = 2.2;
    else if (input.expand > 0.5) attractTarget = -1.5;
    else if (input.contract > 0.5) attractTarget = 1.2;
    this.attract += (attractTarget - this.attract) * Math.min(1, dt * 3);

    const swirlTarget = input.gesture === 'circular' ? 2.6 : input.pinch > 0.5 ? 1.1 : input.rotateDelta !== 0 ? 0.6 : 0.12;
    this.swirl += (swirlTarget - this.swirl) * Math.min(1, dt * 3.5);
    this.spin += dt * 0.05 * m + input.rotateDelta * 0.6;

    const u = this.field.uniforms;
    const wx = input.x * 5.2;
    const wy = input.y * 3.4;
    u.uPointer.value.set(wx, wy, 0.2);
    u.uAttract.value = this.attract + this.burst * 2.4;
    u.uSwirl.value = this.swirl;
    u.uSpin.value = this.spin;
    u.uExpand.value = 1 + Math.max(0, this.energy) * 0.16 + this.burst * 0.22;
    this.field.update(dt);

    this.pointerMark.position.set(wx, wy, 0.5);
    this.pointerMark.scale.setScalar(input.active ? 0.9 + this.attract * 0.35 + this.burst * 2 : 0.6);
    (this.pointerMark.material as THREE.SpriteMaterial).opacity = input.active ? 0.7 : 0.3;
    (this.pointerMark.material as THREE.SpriteMaterial).color.setHSL(0.55 + this.energy * 0.12, 0.95, 0.72);
    (this.halo.material as THREE.SpriteMaterial).opacity = 0.18 + Math.max(0, this.energy) * 0.14 + this.burst * 0.2;

    const release = Math.max(0, ...input.events.filter((e) => e.type === 'hold_release').map((e) => e.charge ?? 0));
    if (release > 0) {
      this.burst = release;
      this.ctx.audio.blip(520, 0.35, 'triangle', 0.06);
    }
    if (input.events.some((e) => e.type === 'confirm')) {
      this.burst = 1;
      this.ctx.audio.blip(880, 0.25, 'sine', 0.05);
    }

    this.camera.position.x = Math.sin(this.time * 0.09 * m) * 1.4 + input.x * 0.3 * (input.active ? 0.4 : 0);
    this.camera.position.y = 1.2 + Math.cos(this.time * 0.07 * m) * 0.5 + input.y * 0.3 * (input.active ? 0.4 : 0);
    this.camera.position.z = 9.4 / Math.max(0.62, Math.min(1.8, input.scale));
    this.camera.lookAt(0, 0, 0);
    void clamp01;
  }
}

export default function create(ctx: ExperienceContext) {
  const xp = new CosmicDust();
  xp.mount(ctx);
  return xp;
}
