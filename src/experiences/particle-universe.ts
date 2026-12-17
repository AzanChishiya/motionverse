import {
  BaseExperience, THREE, ParticleField, makeGlowTexture, makeGlowSprite, seeded, clamp01,
  type ExperienceContext, type ExperienceInput,
} from './kit';

class ParticleUniverse extends BaseExperience {
  private outer!: ParticleField;
  private inner!: ParticleField;
  private core!: THREE.Sprite;
  private marker!: THREE.Sprite;
  private energy = 0;
  private attract = 0.3;
  private swirl = 0.2;
  private burst = 0;
  private spin = 0;
  private rng = seeded('particle-universe');

  protected build(): void {
    this.setBackdrop('#03040c', { color: '#03040c', near: 20, far: 60 });
    this.setCamera([0, 1.6, 9.6], [0, 0, 0], 52);

    this.outer = new ParticleField({
      count: this.count(6200), radius: 5.6, innerRadius: 1.4, distribution: 'sphere',
      colorA: 0xffd6a5, colorB: 0x7b8cff, size: 21, opacity: 0.95, seed: this.rng,
    });
    this.scene.add(this.outer.points);
    this.track(this.outer);

    this.inner = new ParticleField({
      count: this.count(900), radius: 1.8, distribution: 'shell',
      colorA: 0xffffff, colorB: 0xff9ad5, size: 24, opacity: 0.95, seed: this.rng,
    });
    this.scene.add(this.inner.points);
    this.track(this.inner);

    const tex = this.track(makeGlowTexture(64, 2.0));
    this.core = makeGlowSprite(tex, 0xffe6c4, 2.4, 0.8);
    this.scene.add(this.core);
    this.marker = makeGlowSprite(tex, 0x9fe8ff, 1.0, 0.6);
    this.scene.add(this.marker);

    const bg = new ParticleField({ count: this.count(600), radius: 26, distribution: 'shell', colorA: 0x9fb8ff, colorB: 0xffffff, size: 12, opacity: 0.5, seed: this.rng });
    this.scene.add(bg.points);
    this.track(bg);
  }

  protected tick(input: ExperienceInput, dt: number): void {
    const m = this.motion;
    const energyTarget = input.expand - input.contract;
    this.energy += (energyTarget - this.energy) * Math.min(1, dt * 3.2);
    this.burst = Math.max(0, this.burst - dt * 1.5);

    let attractTarget = 0.3;
    if (input.pinch > 0.5) attractTarget = 2.4;
    else if (input.expand > 0.5) attractTarget = -1.8;
    else if (input.contract > 0.5) attractTarget = 1.4;
    this.attract += (attractTarget - this.attract) * Math.min(1, dt * 3.4);

    const swirlTarget = input.gesture === 'circular' ? 2.8 : input.pinch > 0.5 ? 1.2 : input.rotateDelta !== 0 ? 0.6 : 0.18;
    this.swirl += (swirlTarget - this.swirl) * Math.min(1, dt * 3.5);
    this.spin += input.rotateDelta * 0.7 + dt * 0.045 * m;

    const px = input.x * 5.2;
    const py = input.y * 3.2;
    const pz = 0.3;
    const expandScale = 1 + Math.max(0, this.energy) * 0.18 + this.burst * 0.3;

    const uo = this.outer.uniforms;
    uo.uPointer.value.set(px, py, pz);
    uo.uAttract.value = this.attract + this.burst * 2.6;
    uo.uSwirl.value = this.swirl;
    uo.uSpin.value = this.spin;
    uo.uExpand.value = expandScale;
    this.outer.update(dt);

    const ui = this.inner.uniforms;
    ui.uPointer.value.set(px * 0.5, py * 0.5, pz);
    ui.uAttract.value = this.attract * 0.9 + this.burst;
    ui.uSwirl.value = this.swirl * 1.3;
    ui.uSpin.value = -this.spin * 1.4;
    ui.uExpand.value = 1 + this.energy * 0.25 + this.burst * 0.4;
    this.inner.update(dt);

    this.core.scale.setScalar(2.2 + Math.max(0, this.energy) * 0.7 + this.burst * 2.2 + Math.sin(this.time * 2.2) * 0.1);
    (this.core.material as THREE.SpriteMaterial).opacity = 0.7 + this.burst * 0.3;
    (this.core.material as THREE.SpriteMaterial).color.setHSL(0.08 + Math.max(0, this.energy) * 0.08, 0.9, 0.72);
    this.marker.position.set(px, py, pz + 0.4);
    this.marker.scale.setScalar(input.active ? 0.8 + this.attract * 0.3 + this.burst * 1.8 : 0.5);
    (this.marker.material as THREE.SpriteMaterial).opacity = input.active ? 0.65 : 0.25;

    for (const ev of input.events) {
      if (ev.type === 'hold_release') {
        this.burst = Math.max(this.burst, ev.charge ?? 0.6);
        this.ctx.audio.blip(620, 0.4, 'triangle', 0.06);
      }
      if (ev.type === 'confirm') {
        this.burst = 1;
        this.ctx.audio.blip(920, 0.3, 'sine', 0.05);
      }
    }
    void clamp01;

    this.camera.position.x = Math.sin(this.time * 0.08 * m) * 1.1 + input.x * 0.3 * (input.active ? 0.4 : 0);
    this.camera.position.y = 1.6 + Math.cos(this.time * 0.06 * m) * 0.45 + input.y * 0.35 * (input.active ? 0.4 : 0);
    this.camera.position.z = 9.6 / Math.max(0.62, Math.min(1.8, input.scale));
    this.camera.lookAt(0, 0, 0);
  }
}

export default function create(ctx: ExperienceContext) {
  const xp = new ParticleUniverse();
  xp.mount(ctx);
  return xp;
}
