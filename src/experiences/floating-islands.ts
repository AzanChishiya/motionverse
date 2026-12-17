import {
  BaseExperience, THREE, makeGlowTexture, makeGlowSprite, addLightRig, seeded, range, clamp,
  type ExperienceContext, type ExperienceInput,
} from './kit';

interface Island {
  group: THREE.Group;
  basePos: THREE.Vector3;
  phase: number;
  radius: number;
  angle: number;
  waterfallStart: THREE.Vector3;
}

interface Cloud {
  group: THREE.Group;
  speed: number;
  phase: number;
}

class FloatingIslands extends BaseExperience {
  private islands: Island[] = [];
  private clouds: Cloud[] = [];
  private fall!: THREE.Points;
  private fallPos!: Float32Array;
  private fallAge!: Float32Array;
  private spread = 1;
  private bounce = 0;
  private lift = 0;
  private rng = seeded('floating-islands');

  protected build(): void {
    this.setBackdrop('#101a2b', { color: '#1b2c44', near: 18, far: 55 });
    this.setCamera([0, 2.2, 10.5], [0, 1.4, 0], 48);
    addLightRig(this.scene, { sky: 0xd8ecff, ground: 0x2c3850, hemiIntensity: 0.85, keyColor: 0xfff3d6, keyIntensity: 2.6, rimColor: 0x7fb6ff, rimIntensity: 1.1 });

    const rockMat = new THREE.MeshStandardMaterial({ color: 0x5a5148, roughness: 1, flatShading: true });
    const grassMat = new THREE.MeshStandardMaterial({ color: 0x3f8a48, roughness: 0.9, flatShading: true });
    const trunkMat = new THREE.MeshStandardMaterial({ color: 0x4a3220, roughness: 0.9 });
    const leafMat = new THREE.MeshStandardMaterial({ color: 0x2d7a44, roughness: 0.85, flatShading: true });

    const specs = [
      { x: 0, y: 1.4, z: 0, r: 1.7, trees: 5 },
      { x: -3.4, y: 2.6, z: -1.6, r: 1.1, trees: 3 },
      { x: 3.2, y: 0.7, z: -1.2, r: 1.25, trees: 4 },
      { x: 1.8, y: 3.9, z: -3, r: 0.75, trees: 2 },
      { x: -1.9, y: 0.2, z: 1.4, r: 0.65, trees: 2 },
    ];
    for (let s = 0; s < specs.length; s++) {
      const spec = specs[s];
      const group = new THREE.Group();
      const baseY = spec.y;
      group.position.set(spec.x, baseY, spec.z);

      // Rocky underside: inverted cone with jittered vertices
      const rockGeo = new THREE.ConeGeometry(spec.r, spec.r * 1.9, 7, 3);
      rockGeo.rotateX(Math.PI);
      const posAttr = rockGeo.getAttribute('position') as THREE.BufferAttribute;
      for (let i = 0; i < posAttr.count; i++) {
        const n = 1 + Math.sin(posAttr.getX(i) * 4 + posAttr.getZ(i) * 5 + s) * 0.16;
        posAttr.setX(i, posAttr.getX(i) * n);
        posAttr.setZ(i, posAttr.getZ(i) * n);
      }
      rockGeo.computeVertexNormals();
      const rock = new THREE.Mesh(rockGeo, rockMat);
      rock.position.y = -spec.r * 0.95 + 0.12;
      group.add(rock);

      const top = new THREE.Mesh(new THREE.CylinderGeometry(spec.r * 1.04, spec.r * 0.98, 0.24, 9), grassMat);
      top.position.y = 0.02;
      group.add(top);

      // Trees
      for (let t = 0; t < spec.trees; t++) {
        const a = range(this.rng, 0, Math.PI * 2);
        const rr = range(this.rng, 0.15, spec.r * 0.7);
        const h = range(this.rng, 0.8, 1.5) * (spec.r / 1.4);
        const trunk = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.075, h * 0.5, 5), trunkMat);
        trunk.position.set(Math.cos(a) * rr, h * 0.25 + 0.1, Math.sin(a) * rr);
        group.add(trunk);
        const crown = new THREE.Mesh(new THREE.ConeGeometry(h * 0.34, h * 0.85, 6), leafMat);
        crown.position.set(trunk.position.x, h * 0.8 + 0.1, trunk.position.z);
        group.add(crown);
      }

      // Waterfall emitter at the island edge
      if (s < 3) {
        const start = new THREE.Vector3(spec.x + spec.r * 0.7, baseY + 0.12, spec.z + 0.4);
        group.userData.fallStart = start;
      }

      this.scene.add(group);
      const angle = Math.atan2(spec.z, spec.x);
      this.islands.push({
        group,
        basePos: new THREE.Vector3(spec.x, baseY, spec.z),
        phase: this.rng() * 6.28,
        radius: Math.hypot(spec.x, spec.z),
        angle,
        waterfallStart: (group.userData.fallStart as THREE.Vector3) ?? new THREE.Vector3(spec.x, baseY, spec.z),
      });
    }

    // Clouds
    const cloudMat = new THREE.MeshStandardMaterial({ color: 0xf2f6ff, roughness: 1, transparent: true, opacity: 0.82 });
    for (let i = 0; i < 9; i++) {
      const group = new THREE.Group();
      for (let p = 0; p < 4; p++) {
        const puff = new THREE.Mesh(new THREE.SphereGeometry(range(this.rng, 0.45, 0.9), 10, 8), cloudMat);
        puff.position.set(p * 0.62 - 0.9 + range(this.rng, -0.15, 0.15), range(this.rng, -0.1, 0.2), range(this.rng, -0.3, 0.3));
        puff.scale.y = 0.6;
        group.add(puff);
      }
      group.position.set(range(this.rng, -10, 10), range(this.rng, -2.5, 5.5), range(this.rng, -12, -3));
      group.scale.setScalar(range(this.rng, 0.8, 1.7));
      this.scene.add(group);
      this.clouds.push({ group, speed: range(this.rng, 0.25, 0.6), phase: this.rng() * 6.28 });
    }

    // Sun
    const tex = this.track(makeGlowTexture(64, 2.0));
    const sun = makeGlowSprite(tex, 0xffe6b0, 7, 0.85);
    sun.position.set(-8, 7, -16);
    this.scene.add(sun);

    // Waterfall particles
    const fallCount = this.count(150);
    this.fallPos = new Float32Array(fallCount * 3);
    this.fallAge = new Float32Array(fallCount);
    for (let i = 0; i < fallCount; i++) {
      this.fallAge[i] = this.rng() * 1.6;
    }
    const fallGeo = new THREE.BufferGeometry();
    fallGeo.setAttribute('position', new THREE.BufferAttribute(this.fallPos, 3));
    this.fall = new THREE.Points(fallGeo, new THREE.PointsMaterial({
      color: 0xcfeaff, size: 0.12, map: tex, transparent: true, opacity: 0.85, depthWrite: false, blending: THREE.AdditiveBlending,
    }));
    this.fall.frustumCulled = false;
    this.scene.add(this.fall);
  }

  protected tick(input: ExperienceInput, dt: number): void {
    const m = this.motion;
    const target = input.expand - input.contract;
    this.spread += (target - this.spread) * Math.min(1, dt * 2.5);
    this.bounce = Math.max(0, this.bounce - dt * 1.4);
    this.lift += input.elevateDelta * 0.8;
    this.lift = clamp(this.lift, -1.2, 1.8);
    if (input.events.some((e) => e.type === 'hold_release' || e.type === 'confirm')) {
      this.bounce = 1;
      this.ctx.audio.thump(0.5);
    }

    // Islands spread apart on open palm and gather on fist.
    const spreadFactor = clamp(1 + this.spread * 0.42, 0.55, 1.75);
    const fallStarts: THREE.Vector3[] = [];
    for (const isl of this.islands) {
      const g = isl.group;
      const tx = isl.basePos.x * spreadFactor;
      const tz = isl.basePos.z * spreadFactor - 0.2;
      const bob = Math.sin(this.time * 0.65 * m + isl.phase) * 0.28;
      g.position.x += (tx - g.position.x) * Math.min(1, dt * 2);
      g.position.z += (tz - g.position.z) * Math.min(1, dt * 2);
      g.position.y = isl.basePos.y * (1 - this.spread * 0.12) + bob + this.lift + this.bounce * 0.8 * Math.sin(isl.phase + 2);
      g.rotation.y += input.rotateDelta * 0.5 + dt * 0.08 * m;
      g.rotation.z = Math.sin(this.time * 0.5 * m + isl.phase) * 0.035;
      if (g.userData.fallStart) {
        const s = g.userData.fallStart as THREE.Vector3;
        fallStarts.push(new THREE.Vector3(g.position.x + (s.x - isl.basePos.x) * 0.7, g.position.y + 0.05, g.position.z + (s.z - isl.basePos.z) * 0.7));
      }
    }

    // Waterfall particles: fall from each island edge and fade below.
    const pos = this.fallPos;
    const ages = this.fallAge;
    const count = ages.length;
    const emitters = fallStarts.length;
    for (let i = 0; i < count; i++) {
      ages[i] += dt;
      if (ages[i] > 1.7) ages[i] = 0;
      const emitter = fallStarts[i % Math.max(1, emitters)];
      if (!emitter) continue;
      const i3 = i * 3;
      const age = ages[i];
      pos[i3] = emitter.x + Math.sin(i * 3.1 + age * 2) * 0.04 + age * 0.16;
      pos[i3 + 1] = emitter.y - age * age * 1.4 - age * 0.5;
      pos[i3 + 2] = emitter.z + Math.cos(i * 1.7 + age * 2) * 0.04;
    }
    (this.fall.geometry.getAttribute('position') as THREE.BufferAttribute).needsUpdate = true;

    for (const c of this.clouds) {
      c.group.position.x += c.speed * dt * (0.5 + Math.max(0, this.spread) * 0.8);
      if (c.group.position.x > 11) c.group.position.x = -11;
      c.group.position.y += Math.sin(this.time * 0.3 * m + c.phase) * 0.0015;
    }

    this.camera.position.y = 2.2 + this.lift * 0.6;
    this.camera.position.z = 10.5 / clamp(input.scale, 0.6, 1.9);
    this.camera.lookAt(0, 1.4 + this.lift * 0.4, 0);
  }
}

export default function create(ctx: ExperienceContext) {
  const xp = new FloatingIslands();
  xp.mount(ctx);
  return xp;
}
