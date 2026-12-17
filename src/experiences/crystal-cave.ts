import {
  BaseExperience, THREE, makeGlowTexture, makeGlowSprite, seeded, range, clamp01, smoothstep,
  type ExperienceContext, type ExperienceInput,
} from './kit';

interface Cluster {
  group: THREE.Group;
  crystals: Array<{ mesh: THREE.Mesh; sx: number; sy: number; sz: number }>;
  mat: THREE.MeshStandardMaterial;
  glow: THREE.Sprite;
  hue: number;
  basePos: THREE.Vector3;
  phase: number;
}

class CrystalCave extends BaseExperience {
  private cave = new THREE.Group();
  private clusters: Cluster[] = [];
  private energy = 0;
  private flash = 0;
  private grabbed = -1;
  private lights: THREE.PointLight[] = [];
  private rng = seeded('crystal-cave');

  protected build(): void {
    this.setBackdrop('#05060f', { color: '#070915', near: 9, far: 30 });
    this.setCamera([0, 1.6, 10], [0, 1.1, 0], 50);
    this.scene.add(new THREE.HemisphereLight(0x6f8cff, 0x0b0a16, 0.45));

    // Cave floor
    const floor = new THREE.Mesh(
      new THREE.PlaneGeometry(30, 30),
      new THREE.MeshStandardMaterial({ color: 0x171a2a, roughness: 0.95, flatShading: true }),
    );
    floor.rotation.x = -Math.PI / 2;
    this.cave.add(floor);

    // Rock walls and ceiling stalactites framing the cave
    const rockMat = new THREE.MeshStandardMaterial({ color: 0x151826, roughness: 1, flatShading: true });
    for (let i = 0; i < 16; i++) {
      const a = (i / 16) * Math.PI * 2 + 0.2;
      const r = range(this.rng, 8.5, 12);
      const rock = new THREE.Mesh(new THREE.IcosahedronGeometry(range(this.rng, 2, 4.5), 0), rockMat);
      rock.position.set(Math.cos(a) * r, range(this.rng, -1, 5), Math.sin(a) * r - 3);
      rock.rotation.set(this.rng() * 3, this.rng() * 3, 0);
      this.cave.add(rock);
    }
    for (let i = 0; i < 12; i++) {
      const stal = new THREE.Mesh(new THREE.ConeGeometry(range(this.rng, 0.35, 0.7), range(this.rng, 1.6, 3.6), 5), rockMat);
      stal.position.set(range(this.rng, -7, 7), range(this.rng, 4.5, 5.5), range(this.rng, -6, -1));
      stal.rotation.x = Math.PI + range(this.rng, -0.15, 0.15);
      this.cave.add(stal);
    }

    // Crystal clusters
    const palette = [0x54e8ff, 0xb06bff, 0xff6ad5, 0x5cffb0, 0xffd166, 0x7a9cff];
    const tex = this.track(makeGlowTexture(64, 2.0));
    for (let c = 0; c < 13; c++) {
      const a = (c / 13) * Math.PI * 2 + 0.35;
      const radius = c === 0 ? 0 : range(this.rng, 2.0, 5.8);
      const basePos = new THREE.Vector3(Math.cos(a) * radius, 0, Math.sin(a) * radius * 0.65 - 0.8);
      const hue = palette[c % palette.length];
      const color = new THREE.Color(hue);
      const mat = new THREE.MeshStandardMaterial({
        color: hue, emissive: hue, emissiveIntensity: 0.45, metalness: 0.35, roughness: 0.12,
        transparent: true, opacity: 0.88, flatShading: true, envMapIntensity: 1.2,
      });
      const group = new THREE.Group();
      group.position.copy(basePos);
      const crystals: Cluster['crystals'] = [];
      const shardCount = 3 + Math.floor(this.rng() * 3);
      for (let s = 0; s < shardCount; s++) {
        const h = range(this.rng, 0.9, 2.4) * (c === 0 ? 1.3 : 1);
        const mesh = new THREE.Mesh(new THREE.OctahedronGeometry(1, 0), mat);
        const sx = range(this.rng, 0.16, 0.3), sz = range(this.rng, 0.16, 0.3);
        mesh.scale.set(sx, h, sz);
        mesh.position.set(range(this.rng, -0.45, 0.45), h * 0.72, range(this.rng, -0.35, 0.35));
        mesh.rotation.set(range(this.rng, -0.35, 0.35), this.rng() * Math.PI, range(this.rng, -0.35, 0.35));
        group.add(mesh);
        crystals.push({ mesh, sx, sy: h, sz });
      }
      const glow = makeGlowSprite(tex, color, 1.9, 0.4);
      glow.position.y = 0.8;
      group.add(glow);
      this.cave.add(group);
      this.clusters.push({ group, crystals, mat, glow, hue, basePos, phase: this.rng() * 6.28 });
    }

    // Coloured point lights nested among the crystals
    const lightPositions: Array<[number, number, number, number]> = [
      [0, 2.2, 1.5, 0x5fe8ff], [-3.4, 1.8, 0.4, 0xb06bff], [3.2, 1.6, 0.2, 0xff7ad5],
    ];
    for (const [x, y, z, color] of lightPositions) {
      const pl = new THREE.PointLight(color, 40, 16, 1.7);
      pl.position.set(x, y, z);
      this.cave.add(pl);
      this.lights.push(pl);
    }

    this.scene.add(this.cave);
  }

  protected tick(input: ExperienceInput, dt: number): void {
    const m = this.motion;
    const target = input.expand - input.contract;
    this.energy += (target - this.energy) * Math.min(1, dt * 3);
    this.flash = Math.max(0, this.flash - dt * 1.5);
    this.cave.rotation.y += input.rotateDelta * 0.45;

    const px = input.x * 5.0;
    const py = 1.6 + input.y * 2.4;
    const pz = 1.4;

    // Grab the nearest crystal cluster with a pinch
    if (input.pinch > 0.5 && input.active) {
      if (this.grabbed < 0) {
        let best = 2.2;
        this.clusters.forEach((c, i) => {
          const d = Math.hypot(c.group.position.x - px, c.group.position.z - pz);
          if (d < best) { best = d; this.grabbed = i; }
        });
        if (this.grabbed >= 0) this.ctx.audio.blip(720, 0.12, 'triangle', 0.05);
      }
    } else {
      this.grabbed = -1;
    }

    for (const ev of input.events) {
      if (ev.type === 'hold_release' || ev.type === 'confirm') {
        this.flash = Math.max(this.flash, ev.type === 'confirm' ? 0.8 : ev.charge ?? 0.7);
        this.ctx.audio.blip(ev.type === 'confirm' ? 1040 : 560, 0.45, 'sine', 0.06);
      }
    }

    const growth = 1 + Math.max(0, this.energy) * 0.28 + this.flash * 0.25;
    for (let i = 0; i < this.clusters.length; i++) {
      const c = this.clusters[i];
      let hover = 0;
      if (i === this.grabbed) {
        const g = c.group;
        g.position.x += (px - g.position.x) * Math.min(1, dt * 7);
        g.position.z += (pz - g.position.z) * Math.min(1, dt * 7);
        g.position.y = 0.9 + Math.sin(this.time * 3 + c.phase) * 0.12;
        hover = 1;
      } else {
        const g = c.group;
        g.position.x += (c.basePos.x - g.position.x) * Math.min(1, dt * 2.5);
        g.position.z += (c.basePos.z - g.position.z) * Math.min(1, dt * 2.5);
        g.position.y += (0 - g.position.y) * Math.min(1, dt * 2.5);
        if (input.active) {
          const d = Math.hypot(c.basePos.x - px, c.basePos.z - pz);
          hover = smoothstep(2.4, 0.4, d) * (0.55 + 0.45 * Math.sin(this.time * 4 + c.phase) * 0.5 + 0.45);
        }
      }
      const pulse = 0.8 + Math.sin(this.time * 2.2 * m + c.phase) * 0.2;
      c.mat.emissiveIntensity = 0.35 + Math.max(0, this.energy) * 0.8 + this.flash * 1.3 + hover * 0.9 + pulse * 0.15;
      (c.glow.material as THREE.SpriteMaterial).opacity = 0.28 + hover * 0.4 + this.flash * 0.35 + Math.max(0, this.energy) * 0.2;
      c.glow.scale.setScalar((1.7 + hover * 1.1 + this.flash * 1.4) * growth);
      const shimmer = growth * (i === this.grabbed ? 1.12 : 1) * (1 + hover * 0.12);
      for (const shard of c.crystals) {
        shard.mesh.scale.set(shard.sx * shimmer, shard.sy * shimmer, shard.sz * shimmer);
      }
      c.group.rotation.y = Math.sin(this.time * 0.3 * m + c.phase) * 0.12;
      c.group.scale.setScalar(1 + (i === this.grabbed ? 0.12 : 0));
    }

    for (let i = 0; i < this.lights.length; i++) {
      const l = this.lights[i];
      l.intensity = 34 + Math.max(0, this.energy) * 50 + this.flash * 80 + Math.sin(this.time * 1.8 + i * 2) * 8;
    }

    this.camera.position.x = Math.sin(this.time * 0.07 * m) * 0.7 + input.x * 0.4 * (input.active ? 0.4 : 0);
    this.camera.position.y = 1.6 + input.y * 0.4 * (input.active ? 0.4 : 0);
    this.camera.position.z = 10 / Math.max(0.62, Math.min(1.8, input.scale));
    this.camera.lookAt(0, 1.1, 0);
    void clamp01;
    void range;
  }
}

export default function create(ctx: ExperienceContext) {
  const xp = new CrystalCave();
  xp.mount(ctx);
  return xp;
}
