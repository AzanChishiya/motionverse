import {
  BaseExperience, THREE, addLightRig, seeded, range, clamp01,
  type ExperienceContext, type ExperienceInput,
} from './kit';

interface Butterfly {
  group: THREE.Group;
  leftWing: THREE.Mesh;
  rightWing: THREE.Mesh;
  anchor: THREE.Vector3;
  phase: number;
  speed: number;
  radius: number;
  flap: number;
  colorPhase: number;
  prev: THREE.Vector3;
}

class ButterflyGarden extends BaseExperience {
  private butterflies: Butterfly[] = [];
  private flowers: Array<{ group: THREE.Group; phase: number }> = [];
  private energy = 0;
  private excite = 0;
  private rng = seeded('butterfly-garden');

  protected build(): void {
    this.setBackdrop('#0a1512', { color: '#132a22', near: 12, far: 34 });
    this.setCamera([0, 2.6, 8], [0, 1.4, 0], 48);
    addLightRig(this.scene, { sky: 0xfff1cf, ground: 0x1b3324, hemiIntensity: 0.85, keyColor: 0xffe2a8, keyIntensity: 2.6, rimColor: 0xffa3c7, rimIntensity: 1.0 });

    const ground = new THREE.Mesh(
      new THREE.CircleGeometry(15, 40),
      new THREE.MeshStandardMaterial({ color: 0x1f4a2c, roughness: 0.95 }),
    );
    ground.rotation.x = -Math.PI / 2;
    this.scene.add(ground);

    // Flowers
    const petalColors = [0xff8fab, 0xffd166, 0xc8a2ff, 0xffffff, 0xff7b54, 0x7ee0ff];
    const flowerCount = 15;
    for (let i = 0; i < flowerCount; i++) {
      const group = new THREE.Group();
      const angle = (i / flowerCount) * Math.PI * 2 + range(this.rng, -0.3, 0.3);
      const r = range(this.rng, 1.6, 5.6);
      group.position.set(Math.cos(angle) * r, 0, Math.sin(angle) * r * 0.75 - 0.8);
      const height = range(this.rng, 0.7, 1.5);
      const stem = new THREE.Mesh(
        new THREE.CylinderGeometry(0.03, 0.045, height, 5),
        new THREE.MeshStandardMaterial({ color: 0x2f7a3e, roughness: 0.8 }),
      );
      stem.position.y = height / 2;
      group.add(stem);
      const head = new THREE.Group();
      head.position.y = height;
      const petalColor = petalColors[i % petalColors.length];
      const petalMat = new THREE.MeshStandardMaterial({ color: petalColor, roughness: 0.55, side: THREE.DoubleSide, emissive: petalColor, emissiveIntensity: 0.1 });
      const petalCount = 6;
      for (let p = 0; p < petalCount; p++) {
        const petal = new THREE.Mesh(new THREE.SphereGeometry(0.16, 8, 6), petalMat);
        const pa = (p / petalCount) * Math.PI * 2;
        petal.position.set(Math.cos(pa) * 0.17, 0, Math.sin(pa) * 0.17);
        petal.scale.set(1.15, 0.28, 0.6);
        petal.rotation.y = -pa;
        petal.rotation.z = 0.25;
        head.add(petal);
      }
      const center = new THREE.Mesh(
        new THREE.SphereGeometry(0.09, 10, 8),
        new THREE.MeshStandardMaterial({ color: 0xffc93d, emissive: 0xffa800, emissiveIntensity: 0.5, roughness: 0.4 }),
      );
      head.add(center);
      group.add(head);
      this.scene.add(group);
      this.flowers.push({ group, phase: this.rng() * 6.28 });
    }

    // Butterflies: body + two hinged wing meshes
    const wingColors = [0xff7ad9, 0x6ee7ff, 0xffd166, 0xff8a5c, 0xb18cff, 0x7dffb2, 0xffffff, 0xff5d73, 0x7ab8ff, 0xffb3ec, 0xc4ff5e];
    for (let i = 0; i < 11; i++) {
      const group = new THREE.Group();
      const color = wingColors[i % wingColors.length];
      const wingMat = new THREE.MeshStandardMaterial({ color, roughness: 0.45, side: THREE.DoubleSide, emissive: color, emissiveIntensity: 0.28 });
      const rightGeo = new THREE.CircleGeometry(0.34, 14);
      rightGeo.scale(1, 0.78, 1);
      rightGeo.translate(0.3, 0, 0);
      const rightWing = new THREE.Mesh(rightGeo, wingMat);
      const leftGeo = new THREE.CircleGeometry(0.34, 14);
      leftGeo.scale(1, 0.78, 1);
      leftGeo.translate(-0.3, 0, 0);
      const leftWing = new THREE.Mesh(leftGeo, wingMat);
      const body = new THREE.Mesh(
        new THREE.CapsuleGeometry(0.035, 0.24, 3, 6),
        new THREE.MeshStandardMaterial({ color: 0x1a1a24, roughness: 0.6 }),
      );
      body.rotation.z = Math.PI / 2;
      group.add(leftWing, rightWing, body);
      const anchor = new THREE.Vector3(range(this.rng, -3.6, 3.6), range(this.rng, 1.3, 3.2), range(this.rng, -1.6, 2.2));
      group.position.copy(anchor);
      this.scene.add(group);
      this.butterflies.push({
        group, leftWing, rightWing, anchor,
        phase: this.rng() * Math.PI * 2,
        speed: range(this.rng, 0.4, 0.95),
        radius: range(this.rng, 0.7, 1.7),
        flap: range(this.rng, 9, 14),
        colorPhase: this.rng() * 6.28,
        prev: anchor.clone(),
      });
    }
  }

  protected tick(input: ExperienceInput, dt: number): void {
    const m = this.motion;
    const target = input.expand - input.contract;
    this.energy += (target - this.energy) * Math.min(1, dt * 3.5);
    this.excite = Math.max(0, this.excite - dt * 0.8);
    if (input.events.some((e) => e.type === 'hold_release' || e.type === 'confirm')) {
      this.excite = 1;
      this.ctx.audio.blip(720, 0.2, 'triangle', 0.05);
    }

    const px = input.x * 5;
    const py = 1.9 + input.y * 2.0;
    const pz = 1.4;
    const t = this.time * m;

    for (const b of this.butterflies) {
      const p = b.group.position;
      let tx = b.anchor.x + Math.cos(t * b.speed + b.phase) * b.radius;
      let ty = b.anchor.y + Math.sin(t * b.speed * 1.7 + b.phase) * 0.42;
      let tz = b.anchor.z + Math.sin(t * b.speed * 0.9 + b.phase * 1.4) * b.radius * 0.8;

      if (input.active) {
        const dx = px - p.x;
        const dy = py - p.y;
        const dz = pz - p.z;
        const dist = Math.hypot(dx, dy, dz) + 0.001;
        if (input.pinch > 0.5) {
          // Land on the fingers
          tx = px + Math.cos(b.phase) * 0.35;
          ty = py + 0.18 + Math.sin(b.phase) * 0.1;
          tz = pz + Math.sin(b.phase) * 0.3;
        } else if (input.expand > 0.5) {
          tx = p.x - (dx / dist) * 2.6;
          ty = p.y + 0.6;
          tz = p.z - (dz / dist) * 2.6;
        } else if (input.contract > 0.5) {
          tx = px + (dx / dist) * 0.9 - (dx / dist) * 0.9;
          ty = py + Math.sin(b.phase) * 0.5;
          tz = pz + Math.sin(b.phase) * 0.6;
        }
      }
      const ease = Math.min(1, dt * (input.active ? 2.6 : 1.1));
      p.x += (tx - p.x) * ease;
      p.y += (ty - p.y) * ease;
      p.z += (tz - p.z) * ease;

      // Face travel direction
      const vx = p.x - b.prev.x;
      const vz = p.z - b.prev.z;
      if (Math.hypot(vx, vz) > 0.0003) {
        const yaw = Math.atan2(-vz, vx);
        let diff = yaw - b.group.rotation.y;
        while (diff > Math.PI) diff -= Math.PI * 2;
        while (diff < -Math.PI) diff += Math.PI * 2;
        b.group.rotation.y += diff * Math.min(1, dt * 5);
      }
      b.prev.copy(p);

      // Wing flap: faster when excited or moving quickly
      const speed = Math.hypot(vx, vz) / Math.max(0.008, dt);
      const rate = b.flap * (1 + clamp01(speed * 0.5) + this.excite * 1.5);
      const flap = Math.sin(this.time * rate + b.phase) * 0.95 + 0.15;
      b.rightWing.rotation.y = flap * 0.9;
      b.leftWing.rotation.y = -flap * 0.9;
      b.group.rotation.z = Math.sin(this.time * 2 + b.phase) * 0.12;
    }

    for (const f of this.flowers) {
      f.group.rotation.z = Math.sin(t * 0.9 + f.phase) * 0.06;
      f.group.scale.setScalar(1 + Math.max(0, this.energy) * 0.08);
    }

    // Camera sways gently; handles camera zoom via scale
    this.camera.position.x = Math.sin(t * 0.12) * 0.4;
    this.camera.position.y = 2.6 + input.elevateDelta * 2;
    this.camera.position.z = 8 / Math.max(0.6, Math.min(1.8, input.scale));
    this.camera.lookAt(0, 1.4, 0);
  }
}

export default function create(ctx: ExperienceContext) {
  const xp = new ButterflyGarden();
  xp.mount(ctx);
  return xp;
}
