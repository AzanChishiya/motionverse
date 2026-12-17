import {
  BaseExperience, THREE, makeGlowTexture, addLightRig, seeded, range, clamp01,
  type ExperienceContext, type ExperienceInput,
} from './kit';

interface Fish {
  group: THREE.Group;
  radius: number;
  speed: number;
  phase: number;
  y: number;
  wobble: number;
}

class UnderwaterWorld extends BaseExperience {
  private fish: Fish[] = [];
  private seaweed: Array<{ mesh: THREE.Mesh; phase: number; baseRot: number }> = [];
  private bubbles!: THREE.Points;
  private bubblePos!: Float32Array;
  private bubbleSpeed!: Float32Array;
  private shafts: Array<{ mesh: THREE.Mesh; phase: number }> = [];
  private energy = 0;
  private flow = 0;
  private rng = seeded('underwater-world');

  protected build(): void {
    this.setBackdrop('#031a28', { color: '#04212f', near: 6, far: 26 });
    this.setCamera([0, 0.4, 8], [0, 0.2, 0], 52);
    addLightRig(this.scene, { sky: 0x8fe8ff, ground: 0x04202c, hemiIntensity: 0.7, keyColor: 0x9be3ff, keyIntensity: 1.8, rimColor: 0x2c7dff, rimIntensity: 1.4 });
    this.scene.fog = new THREE.FogExp2(0x04212f, 0.045);

    const floor = new THREE.Mesh(
      new THREE.PlaneGeometry(30, 30, 24, 24),
      new THREE.MeshStandardMaterial({ color: 0x0d3a44, roughness: 1 }),
    );
    floor.rotation.x = -Math.PI / 2;
    floor.position.y = -2.4;
    const posAttr = floor.geometry.getAttribute('position') as THREE.BufferAttribute;
    for (let i = 0; i < posAttr.count; i++) {
      posAttr.setZ(i, Math.sin(posAttr.getX(i) * 0.8) * Math.cos(posAttr.getY(i) * 0.7) * 0.25);
    }
    floor.geometry.computeVertexNormals();
    this.scene.add(floor);

    // Coral clusters
    const coralColors = [0xff6f91, 0xff9f43, 0x4fd1c5, 0xb388ff, 0xffd166, 0xf76f6f];
    for (let c = 0; c < 10; c++) {
      const cluster = new THREE.Group();
      const a = range(this.rng, 0, Math.PI * 2);
      const r = range(this.rng, 2.4, 7.5);
      cluster.position.set(Math.cos(a) * r, -2.4, Math.sin(a) * r * 0.6 - 1.5);
      const color = coralColors[c % coralColors.length];
      const mat = new THREE.MeshStandardMaterial({ color, roughness: 0.65, emissive: color, emissiveIntensity: 0.16 });
      for (let i = 0; i < 5; i++) {
        const h = range(this.rng, 0.7, 1.9);
        const branch = new THREE.Mesh(new THREE.ConeGeometry(range(this.rng, 0.1, 0.22), h, 6), mat);
        branch.position.set(range(this.rng, -0.5, 0.5), h / 2, range(this.rng, -0.4, 0.4));
        branch.rotation.z = range(this.rng, -0.4, 0.4);
        branch.rotation.x = range(this.rng, -0.3, 0.3);
        cluster.add(branch);
      }
      this.scene.add(cluster);
    }

    // Seaweed ribbons that sway with the current
    const weedMat = new THREE.MeshStandardMaterial({ color: 0x2a8f66, roughness: 0.75, side: THREE.DoubleSide });
    for (let i = 0; i < 14; i++) {
      const h = range(this.rng, 1.2, 3.4);
      const mesh = new THREE.Mesh(new THREE.PlaneGeometry(0.28, h, 1, 8), weedMat);
      const a = range(this.rng, 0, Math.PI * 2);
      const r = range(this.rng, 2.2, 7);
      mesh.position.set(Math.cos(a) * r, -2.4 + h / 2, Math.sin(a) * r * 0.6 - 0.8);
      mesh.rotation.y = range(this.rng, -0.6, 0.6);
      this.scene.add(mesh);
      this.seaweed.push({ mesh, phase: this.rng() * 6.28, baseRot: mesh.rotation.y });
    }

    // Fish
    const fishColors = [0x7fd8ff, 0xffc857, 0xff7e6b, 0xc5f0f5, 0x9d8cff, 0xff9ad5];
    for (let i = 0; i < 14; i++) {
      const group = new THREE.Group();
      const color = fishColors[i % fishColors.length];
      const bodyMat = new THREE.MeshStandardMaterial({ color, roughness: 0.4, metalness: 0.25, emissive: color, emissiveIntensity: 0.12 });
      const body = new THREE.Mesh(new THREE.SphereGeometry(0.22, 12, 8), bodyMat);
      body.scale.set(2.2, 0.85, 0.7);
      group.add(body);
      const tail = new THREE.Mesh(new THREE.ConeGeometry(0.22, 0.5, 5), bodyMat);
      tail.rotation.z = -Math.PI / 2;
      tail.scale.set(1, 0.3, 1);
      tail.position.x = -0.62;
      group.add(tail);
      const dorsal = new THREE.Mesh(new THREE.ConeGeometry(0.12, 0.3, 4), bodyMat);
      dorsal.position.set(-0.05, 0.22, 0);
      group.add(dorsal);
      this.scene.add(group);
      this.fish.push({
        group,
        radius: range(this.rng, 1.6, 4.6),
        speed: range(this.rng, 0.25, 0.6) * (this.rng() > 0.5 ? 1 : -1),
        phase: this.rng() * Math.PI * 2,
        y: range(this.rng, -1.4, 1.3),
        wobble: range(this.rng, 0.7, 1.6),
      });
    }

    // Bubbles rising
    const bubbleCount = this.count(170);
    this.bubblePos = new Float32Array(bubbleCount * 3);
    this.bubbleSpeed = new Float32Array(bubbleCount);
    for (let i = 0; i < bubbleCount; i++) {
      this.bubblePos[i * 3] = range(this.rng, -6, 6);
      this.bubblePos[i * 3 + 1] = range(this.rng, -2.4, 4.5);
      this.bubblePos[i * 3 + 2] = range(this.rng, -4, 2.5);
      this.bubbleSpeed[i] = range(this.rng, 0.25, 0.75);
    }
    const tex = this.track(makeGlowTexture(64, 2.6));
    const bubbleGeo = new THREE.BufferGeometry();
    bubbleGeo.setAttribute('position', new THREE.BufferAttribute(this.bubblePos, 3));
    this.bubbles = new THREE.Points(bubbleGeo, new THREE.PointsMaterial({
      color: 0xcdf6ff, size: 0.11, map: tex, transparent: true, opacity: 0.7, depthWrite: false, blending: THREE.AdditiveBlending,
    }));
    this.bubbles.frustumCulled = false;
    this.scene.add(this.bubbles);

    // Light shafts from the surface
    const shaftMat = new THREE.MeshBasicMaterial({ color: 0x8fe6ff, transparent: true, opacity: 0.07, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide });
    for (let i = 0; i < 5; i++) {
      const shaft = new THREE.Mesh(new THREE.PlaneGeometry(range(this.rng, 0.8, 1.8), 14), shaftMat.clone());
      shaft.position.set(range(this.rng, -6, 6), 3.5, range(this.rng, -4, -1));
      shaft.rotation.z = range(this.rng, -0.35, -0.15);
      shaft.rotation.y = range(this.rng, -0.4, 0.4);
      this.scene.add(shaft);
      this.shafts.push({ mesh: shaft, phase: this.rng() * 6.28 });
    }
  }

  protected tick(input: ExperienceInput, dt: number): void {
    const m = this.motion;
    const target = input.expand - input.contract;
    this.energy += (target - this.energy) * Math.min(1, dt * 3.2);
    this.flow += ((input.active ? input.x * 1.8 : Math.sin(this.time * 0.5) * 0.35) - this.flow) * Math.min(1, dt * 2);

    const px = input.x * 5.5;
    const py = 0.2 + input.y * 2.2;
    const pz = 1.6;
    const t = this.time * m;

    for (const f of this.fish) {
      const g = f.group;
      const prevX = g.position.x;
      const prevZ = g.position.z;
      const a = t * f.speed + f.phase;
      let tx = Math.cos(a) * f.radius;
      let tz = Math.sin(a * 0.85 + f.phase) * f.radius * 0.55 - 0.8;
      let ty = f.y + Math.sin(t * f.wobble + f.phase) * 0.22;

      if (input.active) {
        const dx = px - g.position.x;
        const dy = py - g.position.y;
        const dz = pz - g.position.z;
        const d = Math.hypot(dx, dy, dz) + 0.001;
        if (input.pinch > 0.5) {
          tx += (dx / d) * 2.4; ty += (dy / d) * 1.4; tz += (dz / d) * 2.4;
        } else if (input.expand > 0.5) {
          tx -= (dx / d) * 2.8; ty -= (dy / d) * 0.8; tz -= (dz / d) * 2.8;
        } else if (input.contract > 0.5) {
          tx = px + Math.cos(f.phase + t * 0.6) * (1.2 + f.radius * 0.25);
          ty = py + Math.sin(f.phase * 2 + t * 0.5) * 0.7;
          tz = pz + Math.sin(f.phase + t * 0.6) * 1.0;
        }
      }
      const ease = Math.min(1, dt * 1.6);
      g.position.x += (tx - g.position.x) * ease;
      g.position.y += (ty - g.position.y) * ease;
      g.position.z += (tz - g.position.z) * ease;
      const vx = g.position.x - prevX;
      const vz = g.position.z - prevZ;
      if (Math.hypot(vx, vz) > 0.0002) {
        const yaw = Math.atan2(-vz, vx);
        let diff = yaw - g.rotation.y;
        while (diff > Math.PI) diff -= Math.PI * 2;
        while (diff < -Math.PI) diff += Math.PI * 2;
        g.rotation.y += diff * Math.min(1, dt * 5);
      }
      g.rotation.z = Math.sin(t * f.wobble * 2 + f.phase) * 0.08;
    }

    for (const s of this.seaweed) {
      s.mesh.rotation.z = Math.sin(t * 1.1 + s.phase) * 0.14 + this.flow * 0.12;
      s.mesh.rotation.x = Math.sin(t * 0.8 + s.phase * 2) * 0.08;
    }

    const bpos = this.bubblePos;
    const n = this.bubbleSpeed.length;
    for (let i = 0; i < n; i++) {
      bpos[i * 3 + 1] += this.bubbleSpeed[i] * (1 + Math.max(0, this.energy) * 1.4) * dt;
      bpos[i * 3] += (Math.sin(this.time * 1.5 + i) * 0.12 + this.flow * 0.45) * dt;
      if (bpos[i * 3 + 1] > 5) {
        bpos[i * 3 + 1] = -2.4;
        bpos[i * 3] = range(this.rng, -6, 6);
        bpos[i * 3 + 2] = range(this.rng, -4, 2.5);
      }
    }
    (this.bubbles.geometry.getAttribute('position') as THREE.BufferAttribute).needsUpdate = true;

    for (const s of this.shafts) {
      (s.mesh.material as THREE.MeshBasicMaterial).opacity = 0.05 + Math.sin(t * 0.8 + s.phase) * 0.025 + Math.max(0, this.energy) * 0.05;
      s.mesh.rotation.z += dt * 0.05 * m;
    }

    const release = Math.max(0, ...input.events.filter((e) => e.type === 'hold_release').map((e) => e.charge ?? 0));
    if (release > 0) {
      this.ctx.audio.blip(280, 0.4, 'sine', 0.06);
    }
    void clamp01;
  }
}

export default function create(ctx: ExperienceContext) {
  const xp = new UnderwaterWorld();
  xp.mount(ctx);
  return xp;
}
