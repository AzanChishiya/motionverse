import {
  BaseExperience, THREE, ParticleField, makeGlowTexture, makeGlowSprite, seeded, range, clamp01,
  type ExperienceContext, type ExperienceInput,
} from './kit';

interface Ring {
  group: THREE.Group;
  mesh: THREE.Mesh;
  speed: number;
}

class EnergyOrb extends BaseExperience {
  private orbGroup = new THREE.Group();
  private core!: THREE.Mesh;
  private coreMat!: THREE.MeshStandardMaterial;
  private wire!: THREE.Mesh;
  private glow!: THREE.Sprite;
  private rings: Ring[] = [];
  private stream!: ParticleField;
  private satellites!: THREE.InstancedMesh;
  private charge = 0;
  private burst = 0;
  private energy = 0;
  private swirl = 0;
  private rng = seeded('energy-orb');

  protected build(): void {
    this.setBackdrop('#03050f', { color: '#040615', near: 18, far: 50 });
    this.setCamera([0, 0, 9.2], [0, 0, 0], 48);
    this.scene.add(new THREE.AmbientLight(0x6f9cff, 0.35));
    const pl = new THREE.PointLight(0x6fe8ff, 80, 20, 1.6);
    pl.position.set(0, 0, 2);
    this.scene.add(pl);

    this.coreMat = new THREE.MeshStandardMaterial({
      color: 0x8fe8ff, emissive: 0x38bdf8, emissiveIntensity: 1.4, roughness: 0.18, metalness: 0.55,
    });
    this.core = new THREE.Mesh(new THREE.IcosahedronGeometry(0.82, 4), this.coreMat);
    this.orbGroup.add(this.core);

    this.wire = new THREE.Mesh(
      new THREE.IcosahedronGeometry(0.86, 2),
      new THREE.MeshBasicMaterial({ color: 0xaef2ff, wireframe: true, transparent: true, opacity: 0.28 }),
    );
    this.orbGroup.add(this.wire);

    const tex = this.track(makeGlowTexture(64, 2.0));
    this.glow = makeGlowSprite(tex, 0x5fd8ff, 5.2, 0.7);
    this.orbGroup.add(this.glow);

    const ringColors = [0x5fe8ff, 0xb06bff, 0xffd166];
    for (let i = 0; i < 3; i++) {
      const group = new THREE.Group();
      group.rotation.set(i === 1 ? 1.1 : 0.4 * i, i * 0.8, i === 2 ? 0.9 : 0);
      const mesh = new THREE.Mesh(
        new THREE.TorusGeometry(1.5 + i * 0.38, 0.028, 8, 96),
        new THREE.MeshBasicMaterial({ color: ringColors[i] }),
      );
      group.add(mesh);
      this.orbGroup.add(group);
      this.rings.push({ group, mesh, speed: 0.7 - i * 0.16 });
    }

    // Satellite beads orbiting the orb
    const SAT = 9;
    this.satellites = new THREE.InstancedMesh(
      new THREE.SphereGeometry(0.075, 10, 8),
      new THREE.MeshBasicMaterial({ color: 0xffffff }),
      SAT,
    );
    const color = new THREE.Color();
    for (let i = 0; i < SAT; i++) this.satellites.setColorAt(i, color.setHex(ringColors[i % 3]));
    if (this.satellites.instanceColor) this.satellites.instanceColor.needsUpdate = true;
    this.satellites.frustumCulled = false;
    this.orbGroup.add(this.satellites);

    this.stream = new ParticleField({
      count: this.count(2400), radius: 5.0, innerRadius: 1.2, distribution: 'shell',
      colorA: 0x6fe8ff, colorB: 0xb06bff, size: 20, opacity: 0.9, seed: this.rng,
    });
    this.scene.add(this.stream.points);
    this.track(this.stream);
    this.scene.add(this.orbGroup);
  }

  protected tick(input: ExperienceInput, dt: number): void {
    const m = this.motion;
    const energyTarget = input.expand - input.contract;
    this.energy += (energyTarget - this.energy) * Math.min(1, dt * 3);
    this.burst = Math.max(0, this.burst - dt * 1.3);

    // Charge while holding a fist, pinch or hold; discharge with an open palm.
    const charging = input.active && (input.contract > 0.5 || input.pinch > 0.5 || input.hold > 0.05);
    if (charging) {
      this.charge = Math.min(1, this.charge + dt * (0.55 + input.hold * 1.4 + input.pinch * 0.3));
    } else {
      this.charge = Math.max(0, this.charge - dt * 0.1);
    }
    if (input.expand > 0.5 && input.active && this.charge > 0.2) {
      this.burst = Math.max(this.burst, this.charge);
      this.charge = 0;
      this.ctx.audio.thump(this.burst);
      this.ctx.audio.blip(700, 0.4, 'triangle', 0.06);
    }
    for (const ev of input.events) {
      if (ev.type === 'hold_release') {
        this.burst = Math.max(this.burst, Math.max(ev.charge ?? 0, this.charge));
        this.charge = 0;
        this.ctx.audio.thump(0.7);
      }
      if (ev.type === 'confirm') {
        this.burst = 1;
        this.charge = 0;
        this.ctx.audio.blip(980, 0.3, 'sine', 0.05);
      }
    }

    // Orb follows the hand smoothly
    const tx = input.active ? input.x * 1.5 : 0;
    const ty = input.active ? input.y * 0.95 : 0;
    this.orbGroup.position.x += (tx - this.orbGroup.position.x) * Math.min(1, dt * 2.6);
    this.orbGroup.position.y += (ty - this.orbGroup.position.y) * Math.min(1, dt * 2.6);

    const pulse = 1 + Math.sin(this.time * 3) * 0.03 + this.charge * 0.42 + this.burst * 0.6;
    this.orbGroup.scale.setScalar(pulse);
    this.core.rotation.y += dt * (0.4 + this.charge * 2.4 + this.burst * 4) * m + input.rotateDelta * 0.6;
    this.core.rotation.x += dt * 0.18 * m;
    this.wire.rotation.y -= dt * (0.7 + this.charge * 1.6) * m;
    this.coreMat.emissiveIntensity = 1.1 + this.charge * 1.8 + this.burst * 2.2;
    this.coreMat.emissive.setHSL(0.55 - this.charge * 0.12 + this.burst * 0.06, 0.95, 0.55);
    this.wire.scale.setScalar(1 + this.charge * 0.22 + this.burst * 0.3);
    (this.wire.material as THREE.MeshBasicMaterial).opacity = 0.2 + this.charge * 0.35 + this.burst * 0.4;

    for (let i = 0; i < this.rings.length; i++) {
      const r = this.rings[i];
      r.group.rotation.z += dt * r.speed * (0.5 + this.charge * 3.5 + this.burst * 4) * m;
      r.group.rotation.y += dt * r.speed * 0.3 * (1 + this.burst * 2) * m;
      r.mesh.scale.setScalar(1 + this.charge * 0.16 + this.burst * 0.4);
    }

    const dummy = new THREE.Object3D();
    for (let i = 0; i < 9; i++) {
      const a = this.time * (0.8 + i * 0.07) * (1 + this.charge * 2 + this.burst * 2) + (i / 9) * Math.PI * 2;
      const rad = 1.9 + Math.sin(a * 2 + i) * 0.3 + this.burst * 1.4;
      dummy.position.set(Math.cos(a) * rad, Math.sin(a * 1.4 + i) * 0.8, Math.sin(a) * rad * 0.55);
      dummy.rotation.set(a, a * 2, 0);
      dummy.scale.setScalar(1 + this.charge * 0.4 + this.burst * 0.5);
      dummy.updateMatrix();
      this.satellites.setMatrixAt(i, dummy.matrix);
    }
    this.satellites.instanceMatrix.needsUpdate = true;

    // Particle streams: orbit the orb, pull in while charging and explode on discharge
    this.glow.scale.setScalar(4.6 + this.charge * 2 + this.burst * 4 + Math.sin(this.time * 2.6) * 0.15);
    (this.glow.material as THREE.SpriteMaterial).opacity = 0.55 + this.charge * 0.3 + this.burst * 0.25;
    (this.glow.material as THREE.SpriteMaterial).color.setHSL(0.55 - this.charge * 0.1 + this.burst * 0.05, 0.9, 0.62);

    const swirlTarget = this.charge * 1.8 + this.burst * 2 + (input.gesture === 'circular' ? 1.5 : 0) + 0.15;
    this.swirl += (swirlTarget - this.swirl) * Math.min(1, dt * 4);
    const u = this.stream.uniforms;
    u.uPointer.value.copy(this.orbGroup.position);
    u.uSpin.value = (u.uSpin.value as number) + input.rotateDelta * 0.6 + dt * 0.1 * m;
    u.uAttract.value = 0.5 + this.charge * 2.6 - this.burst * 1.2;
    u.uSwirl.value = this.swirl;
    u.uExpand.value = 1 + this.energy * 0.1 + this.burst * 0.65 - this.charge * 0.14;
    this.stream.update(dt);

    this.camera.position.z = 9.2 / Math.max(0.62, Math.min(1.8, input.scale));
    this.camera.lookAt(0, 0, 0);
    void clamp01;
    void range;
  }
}

export default function create(ctx: ExperienceContext) {
  const xp = new EnergyOrb();
  xp.mount(ctx);
  return xp;
}
