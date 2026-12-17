import {
  BaseExperience, THREE, ParticleField, makeGlowTexture, makeGlowSprite, seeded, range, clamp01,
  type ExperienceContext, type ExperienceInput,
} from './kit';

class GalaxyCreator extends BaseExperience {
  private field!: ParticleField;
  private core!: THREE.Sprite;
  private arms = 3;
  private energy = 0;
  private swirl = 0;
  private spin = 0;
  private pulse = 0;
  private rng = seeded('galaxy-creator');
  private colorA = new THREE.Color(0xffd9a0);
  private colorB = new THREE.Color(0x7b6bff);

  protected build(): void {
    this.setBackdrop('#03040c', { color: '#03040c', near: 20, far: 60 });
    this.setCamera([0, 4.6, 9.5], [0, 0, 0], 50);
    this.scene.add(new THREE.AmbientLight(0x404060, 0.4));

    const count = this.count(5200);
    this.field = new ParticleField({
      count, radius: 5.8, distribution: 'shell', colorA: this.colorA, colorB: this.colorB, size: 22, opacity: 0.95, seed: this.rng,
    });
    this.buildSpiral(count, this.arms);
    this.scene.add(this.field.points);

    // Bright nucleus
    const tex = this.track(makeGlowTexture(64, 2.0));
    this.core = makeGlowSprite(tex, 0xfff0c8, 3.4, 0.9);
    this.core.position.set(0, 0, 0);
    this.scene.add(this.core);
    const corePoints = new ParticleField({ count: 320, radius: 0.8, distribution: 'sphere', colorA: 0xffffff, colorB: 0xffd28a, size: 20, opacity: 0.9, seed: this.rng });
    this.scene.add(corePoints.points);
    this.track(corePoints);

    // Distant background stars
    const bg = new ParticleField({ count: this.count(500), radius: 28, distribution: 'shell', colorA: 0xaac8ff, colorB: 0xffffff, size: 14, opacity: 0.55, seed: this.rng });
    bg.uniforms.uDpr.value = 1;
    this.scene.add(bg.points);
    this.track(bg);
    this.track(this.field);
  }

  private buildSpiral(count: number, arms: number): void {
    const pos = this.field.geometry.getAttribute('position') as THREE.BufferAttribute;
    const col = this.field.geometry.getAttribute('aColor') as THREE.BufferAttribute;
    const tmp = new THREE.Color();
    for (let i = 0; i < count; i++) {
      const r = Math.pow(this.rng(), 0.72) * 5.6 + 0.35;
      const arm = i % arms;
      const angle = (arm / arms) * Math.PI * 2 + r * 1.42 + (this.rng() - 0.5) * (0.5 + 2.0 / (r + 0.8));
      const thickness = (1 - r / 6.4) * 0.42 + 0.05;
      const y = (this.rng() + this.rng() + this.rng() - 1.5) * thickness;
      pos.setXYZ(i, Math.cos(angle) * r, y, Math.sin(angle) * r);
      tmp.copy(this.colorA).lerp(this.colorB, clamp01(r / 6 + (this.rng() - 0.5) * 0.25));
      col.setXYZ(i, tmp.r, tmp.g, tmp.b);
    }
    pos.needsUpdate = true;
    col.needsUpdate = true;
  }

  protected tick(input: ExperienceInput, dt: number): void {
    const m = this.motion;
    const target = input.expand - input.contract;
    this.energy += (target - this.energy) * Math.min(1, dt * 3);
    this.spin += input.rotateDelta * 0.7 + dt * 0.16 * m;
    const swirlTarget = input.pinch > 0.5 ? 1.3 : input.gesture === 'circular' ? 1.8 : 0;
    this.swirl += (swirlTarget - this.swirl) * Math.min(1, dt * 3);
    this.pulse = Math.max(0, this.pulse - dt * 1.4);

    const u = this.field.uniforms;
    u.uSpin.value = this.spin;
    u.uExpand.value = 1 + this.energy * 0.2 + this.pulse * 0.25;
    u.uSwirl.value = this.swirl;
    u.uAttract.value = input.pinch > 0.5 ? 1.6 : this.energy * 0.4;
    u.uPointer.value.set(input.x * 3.5, input.y * 1.6, 0);
    this.field.update(dt);

    this.core.scale.setScalar(3.2 + this.energy * 0.9 + this.pulse * 2 + Math.sin(this.time * 2) * 0.12);
    (this.core.material as THREE.SpriteMaterial).opacity = 0.75 + this.pulse * 0.25;

    for (const ev of input.events) {
      if (ev.type === 'confirm' || ev.type === 'hold_release') {
        this.arms = this.arms >= 5 ? 2 : this.arms + 1;
        this.buildSpiral(this.field.geometry.getAttribute('position').count, this.arms);
        this.pulse = 1;
        this.ctx.audio.blip(620 + this.arms * 80, 0.35, 'triangle', 0.06);
      }
    }

    this.camera.position.y = 4.6 + input.y * 1.0 * (input.active ? 0.4 : 0);
    this.camera.position.z = 9.5 / Math.max(0.6, Math.min(1.8, input.scale));
    this.camera.lookAt(0, 0, 0);
    void range;
  }
}

export default function create(ctx: ExperienceContext) {
  const xp = new GalaxyCreator();
  xp.mount(ctx);
  return xp;
}
