import {
  BaseExperience, THREE, ParticleField, makeGlowTexture, makeGlowSprite, seeded, clamp01,
  type ExperienceContext, type ExperienceInput,
} from './kit';

class BlackHole extends BaseExperience {
  private holeGroup = new THREE.Group();
  private disk!: ParticleField;
  private ring!: THREE.Mesh;
  private halo!: THREE.Sprite;
  private jetMatA!: THREE.MeshBasicMaterial;
  private jetMatB!: THREE.MeshBasicMaterial;
  private pull = 0.6;
  private spin = 0;
  private burst = 0;
  private energy = 0;
  private rng = seeded('black-hole');

  protected build(): void {
    this.setBackdrop('#020208', { color: '#05030c', near: 16, far: 55 });
    this.setCamera([0, 3.0, 9.2], [0, 0, 0], 48);

    // Event horizon
    const horizon = new THREE.Mesh(
      new THREE.SphereGeometry(1.15, 40, 28),
      new THREE.MeshBasicMaterial({ color: 0x000000 }),
    );
    this.holeGroup.add(horizon);

    // Photon ring
    this.ring = new THREE.Mesh(
      new THREE.TorusGeometry(1.62, 0.065, 12, 120),
      new THREE.MeshBasicMaterial({ color: 0xffd9a0 }),
    );
    this.holeGroup.add(this.ring);
    const ring2 = new THREE.Mesh(
      new THREE.TorusGeometry(1.82, 0.03, 8, 120),
      new THREE.MeshBasicMaterial({ color: 0xff9a52, transparent: true, opacity: 0.7 }),
    );
    this.holeGroup.add(ring2);

    // Accretion disk (GPU particles in a thin ring with strong central attraction)
    this.disk = new ParticleField({
      count: this.count(5600), radius: 4.8, innerRadius: 1.9, distribution: 'ring', flatten: 0.045,
      colorA: 0xffb055, colorB: 0xff4fd8, size: 24, opacity: 0.95, seed: this.rng,
    });
    this.disk.uniforms.uPointer.value.set(0, 0, 0);
    this.disk.uniforms.uSpin.value = 0.3;
    this.disk.points.rotation.x = 0.16;
    this.holeGroup.add(this.disk.points);
    this.track(this.disk);

    // Lensing halo
    const tex = this.track(makeGlowTexture(64, 2.0));
    this.halo = makeGlowSprite(tex, 0xffa35c, 6.4, 0.55);
    this.halo.position.set(0, 0, -0.4);
    this.holeGroup.add(this.halo);

    // Relativistic jets
    const jetMat = new THREE.MeshBasicMaterial({ color: 0x6fb8ff, transparent: true, opacity: 0.28, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide });
    this.jetMatA = jetMat.clone();
    this.jetMatB = jetMat;
    const jetGeo = new THREE.ConeGeometry(0.75, 7.5, 18, 1, true);
    const jetUp = new THREE.Mesh(jetGeo, this.jetMatA);
    jetUp.position.y = 4.9;
    const jetDown = new THREE.Mesh(jetGeo, this.jetMatB);
    jetDown.position.y = -4.9;
    jetDown.rotation.x = Math.PI;
    this.holeGroup.add(jetUp, jetDown);

    // Background stars
    const stars = new ParticleField({ count: this.count(600), radius: 26, distribution: 'shell', colorA: 0x9fb6ff, colorB: 0xffffff, size: 12, opacity: 0.5, seed: this.rng });
    this.scene.add(stars.points);
    this.track(stars);

    this.holeGroup.rotation.z = 0.1;
    this.scene.add(this.holeGroup);
  }

  protected tick(input: ExperienceInput, dt: number): void {
    const m = this.motion;
    const energyTarget = input.expand - input.contract;
    this.energy += (energyTarget - this.energy) * Math.min(1, dt * 3);
    this.burst = Math.max(0, this.burst - dt * 1.2);

    // Attraction: fist/pinch pulls hard, palm pushes the disk outward
    let pullTarget = 0.55;
    if (input.pinch > 0.5) pullTarget = 2.4;
    else if (input.expand > 0.5) pullTarget = -1.1;
    else if (input.contract > 0.5) pullTarget = 1.5;
    if (this.burst > 0) pullTarget = 4.5 * this.burst;
    this.pull += (pullTarget - this.pull) * Math.min(1, dt * 3.2);

    this.spin += dt * (0.35 + this.pull * 0.25) * m + input.rotateDelta * 0.8;
    const u = this.disk.uniforms;
    u.uAttract.value = this.pull;
    u.uExpand.value = 1 + Math.max(0, this.energy) * 0.12;
    u.uSwirl.value = 0.25 + (input.gesture === 'circular' ? 1.4 : 0);
    u.uSpin.value = this.spin;
    u.uPointer.value.set(input.x * 2.2, input.y * 1.2, 0);
    this.disk.update(dt);

    this.holeGroup.rotation.y += input.rotateDelta * 0.4;
    this.holeGroup.rotation.x = 0.1 + Math.sin(this.time * 0.3 * m) * 0.04;

    this.ring.rotation.z = this.time * 0.4 * m;
    const ringScale = 1 + Math.sin(this.time * 2.2) * 0.015 + this.burst * 0.2;
    this.ring.scale.setScalar(ringScale);
    (this.ring.material as THREE.MeshBasicMaterial).color.setHSL(0.09, 0.9, clamp01(0.62 + this.burst * 0.35));
    this.halo.scale.setScalar(6.2 + this.burst * 3 + Math.max(0, this.energy) * 1.5);
    (this.halo.material as THREE.SpriteMaterial).opacity = 0.45 + this.burst * 0.4;

    const jet = 0.2 + Math.max(0, this.energy) * 0.25 + this.burst * 0.5 + Math.abs(this.pull) * 0.05;
    this.jetMatA.opacity = Math.min(0.8, jet);
    this.jetMatB.opacity = Math.min(0.8, jet);
    this.jetMatA.color.setHSL(0.58 - this.energy * 0.1, 0.9, 0.65);

    const release = Math.max(0, ...input.events.filter((e) => e.type === 'hold_release').map((e) => e.charge ?? 0));
    if (release > 0) {
      this.burst = release;
      this.ctx.audio.thump(0.8);
      this.ctx.audio.blip(160, 0.5, 'sawtooth', 0.04);
    }
    if (input.events.some((e) => e.type === 'confirm')) {
      this.burst = 1;
      this.ctx.audio.blip(880, 0.3, 'sine', 0.05);
    }

    this.camera.position.x = input.x * 0.5 * (input.active ? 0.6 : 0) + Math.sin(this.time * 0.07 * m) * 0.3;
    this.camera.position.y = 3.0 + input.y * 0.6 * (input.active ? 0.5 : 0);
    this.camera.position.z = 9.2 / Math.max(0.62, Math.min(1.8, input.scale));
    this.camera.lookAt(0, 0, 0);
  }
}

export default function create(ctx: ExperienceContext) {
  const xp = new BlackHole();
  xp.mount(ctx);
  return xp;
}
