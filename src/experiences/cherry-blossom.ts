import {
  BaseExperience, THREE, applyGradientEnvironment, makeGlowTexture, makeGlowSprite, seeded, range, clamp01,
  type ExperienceContext, type ExperienceInput,
} from './kit';

const PETAL_COUNT = 620;

class CherryBlossom extends BaseExperience {
  private petals!: THREE.InstancedMesh;
  private px = new Float32Array(PETAL_COUNT);
  private py = new Float32Array(PETAL_COUNT);
  private pz = new Float32Array(PETAL_COUNT);
  private vy = new Float32Array(PETAL_COUNT);
  private phase = new Float32Array(PETAL_COUNT);
  private spin = new Float32Array(PETAL_COUNT);
  private dummy = new THREE.Object3D();
  private trees: THREE.Group[] = [];
  private wind = 0;
  private gust = 0;
  private yaw = 0.18;
  private rng = seeded('cherry-blossom');

  protected build(): void {
    this.setBackdrop('#fbe6ef', { color: '#f7dbe8', near: 18, far: 44 });
    this.setCamera([1.2, 2.4, 9.4], [0, 1.6, 0], 46);
    const env = applyGradientEnvironment(this.scene, '#ffe4f0', '#ffc4d8', '#8a6a7a');
    this.track(env);
    this.scene.add(new THREE.AmbientLight(0xffe8f0, 0.85));
    const sun = new THREE.DirectionalLight(0xfff2e0, 1.15);
    sun.position.set(5, 9, 6);
    this.scene.add(sun);
    const fill = new THREE.PointLight(0xffa8c8, 40, 24, 1.8);
    fill.position.set(-4, 3, 4);
    this.scene.add(fill);

    // Ground
    const ground = new THREE.Mesh(
      new THREE.CircleGeometry(22, 48),
      new THREE.MeshStandardMaterial({ color: 0x6f8f6a, roughness: 0.95 }),
    );
    ground.rotation.x = -Math.PI / 2;
    this.scene.add(ground);
    // Petal carpet patches
    const patchMat = new THREE.MeshStandardMaterial({ color: 0xffc4da, roughness: 1, transparent: true, opacity: 0.75 });
    for (let i = 0; i < 9; i++) {
      const patch = new THREE.Mesh(new THREE.CircleGeometry(range(this.rng, 0.5, 1.3), 16), patchMat);
      patch.rotation.x = -Math.PI / 2;
      patch.position.set(range(this.rng, -5, 5), 0.012 + i * 0.001, range(this.rng, -3, 3));
      this.scene.add(patch);
    }

    // Pond
    const pond = new THREE.Mesh(
      new THREE.CircleGeometry(2.3, 40),
      new THREE.MeshStandardMaterial({ color: 0x7fd0e8, roughness: 0.08, metalness: 0.55, envMapIntensity: 1.5 }),
    );
    pond.rotation.x = -Math.PI / 2;
    pond.scale.set(1.35, 1, 0.85);
    pond.position.set(-2.6, 0.03, 1.2);
    this.scene.add(pond);
    const pondRim = new THREE.Mesh(
      new THREE.TorusGeometry(1, 0.14, 8, 48),
      new THREE.MeshStandardMaterial({ color: 0x5a6a5a, roughness: 0.9 }),
    );
    pondRim.rotation.x = Math.PI / 2;
    pondRim.scale.set(3.1, 1.9, 1);
    pondRim.position.set(-2.6, 0.06, 1.2);
    this.scene.add(pondRim);

    // Torii gate
    const red = new THREE.MeshStandardMaterial({ color: 0xd8433a, roughness: 0.55, metalness: 0.1 });
    const dark = new THREE.MeshStandardMaterial({ color: 0x2a1a18, roughness: 0.7 });
    const torii = new THREE.Group();
    for (const sx of [-1, 1]) {
      const pillar = new THREE.Mesh(new THREE.CylinderGeometry(0.14, 0.17, 3.4, 12), red);
      pillar.position.set(sx * 1.55, 1.7, 0);
      torii.add(pillar);
    }
    const topBar = new THREE.Mesh(new THREE.BoxGeometry(4.3, 0.24, 0.34), red);
    topBar.position.y = 3.45;
    const capBar = new THREE.Mesh(new THREE.BoxGeometry(4.7, 0.16, 0.44), dark);
    capBar.position.y = 3.66;
    const midBar = new THREE.Mesh(new THREE.BoxGeometry(3.6, 0.18, 0.24), red);
    midBar.position.y = 2.85;
    torii.add(topBar, capBar, midBar);
    torii.position.set(0.4, 0, -3.2);
    torii.rotation.y = -0.12;
    this.scene.add(torii);

    // Cherry trees
    const trunkMat = new THREE.MeshStandardMaterial({ color: 0x3a2420, roughness: 0.88 });
    const canopyColors = [0xffb7d0, 0xffc9de, 0xf79ec0, 0xffdbe8, 0xf58fb4];
    const canopyMats = canopyColors.map((c) => new THREE.MeshStandardMaterial({ color: c, roughness: 0.8, emissive: c, emissiveIntensity: 0.1 }));
    const treePos: Array<[number, number, number, number]> = [
      [-3.9, -1.2, 1.15, 0], [3.6, -1.6, 1.05, 1], [4.6, 1.8, 0.9, 2], [-4.4, 2.4, 0.85, 3], [0.8, -4.4, 1.0, 4],
    ];
    treePos.forEach(([x, z, s, matIdx], ti) => {
      const tree = new THREE.Group();
      const trunk = new THREE.Mesh(new THREE.CylinderGeometry(0.14 * s, 0.24 * s, 2.4 * s, 9), trunkMat);
      trunk.position.y = 1.2 * s;
      trunk.rotation.z = range(this.rng, -0.12, 0.12);
      tree.add(trunk);
      for (let b = 0; b < 3; b++) {
        const branch = new THREE.Mesh(new THREE.CylinderGeometry(0.05 * s, 0.1 * s, 1.5 * s, 7), trunkMat);
        branch.position.set(0, (1.9 + b * 0.18) * s, 0);
        branch.rotation.z = (b - 1) * 0.75 + range(this.rng, -0.15, 0.15);
        branch.rotation.y = ti + b * 1.7;
        branch.translateY(0.7 * s);
        tree.add(branch);
      }
      for (let c = 0; c < 9; c++) {
        const blob = new THREE.Mesh(
          new THREE.IcosahedronGeometry(range(this.rng, 0.55, 0.95) * s, 1),
          canopyMats[(matIdx + c) % canopyMats.length],
        );
        const a = (c / 9) * Math.PI * 2 + this.rng();
        const r = range(this.rng, 0.2, 1.35) * s;
        blob.position.set(Math.cos(a) * r, (2.9 + range(this.rng, -0.35, 0.7)) * s, Math.sin(a) * r);
        blob.rotation.set(this.rng() * 3, this.rng() * 3, 0);
        blob.userData.phase = this.rng() * 6.28;
        blob.userData.baseY = blob.position.y;
        tree.add(blob);
      }
      tree.position.set(x, 0, z);
      this.scene.add(tree);
      this.trees.push(tree);
    });

    // Distant hills
    const hillMat = new THREE.MeshStandardMaterial({ color: 0x9cb8a0, roughness: 1 });
    for (let i = 0; i < 4; i++) {
      const hill = new THREE.Mesh(new THREE.SphereGeometry(range(this.rng, 5, 8), 20, 12), hillMat);
      hill.position.set(-14 + i * 9 + range(this.rng, -2, 2), -1.5, -18 - i * 2);
      hill.scale.y = 0.55;
      this.scene.add(hill);
    }

    // Sun disc + halo
    const glowTex = this.track(makeGlowTexture(64, 2.0));
    const sunDisc = new THREE.Mesh(new THREE.CircleGeometry(1.4, 32), new THREE.MeshBasicMaterial({ color: 0xfff4d8, toneMapped: false }));
    sunDisc.position.set(6.5, 6.2, -16);
    this.scene.add(sunDisc);
    const sunHalo = makeGlowSprite(glowTex, 0xffe0c8, 11, 0.35);
    sunHalo.position.set(6.5, 6.2, -16.5);
    this.scene.add(sunHalo);

    // Instanced petals
    const petalGeo = new THREE.PlaneGeometry(0.11, 0.075);
    const petalMat = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.6, side: THREE.DoubleSide, emissive: 0xffa8c8, emissiveIntensity: 0.18 });
    this.petals = new THREE.InstancedMesh(petalGeo, petalMat, PETAL_COUNT);
    this.petals.frustumCulled = false;
    const col = new THREE.Color();
    for (let i = 0; i < PETAL_COUNT; i++) {
      this.px[i] = range(this.rng, -8, 8);
      this.py[i] = range(this.rng, -2, 7);
      this.pz[i] = range(this.rng, -5, 4);
      this.vy[i] = range(this.rng, 0.28, 0.7);
      this.phase[i] = this.rng() * 6.28;
      this.spin[i] = range(this.rng, 0.6, 2.2) * (this.rng() > 0.5 ? 1 : -1);
      col.setHex(canopyColors[i % canopyColors.length]).offsetHSL(0, 0, (this.rng() - 0.5) * 0.08);
      this.petals.setColorAt(i, col);
    }
    if (this.petals.instanceColor) this.petals.instanceColor.needsUpdate = true;
    this.scene.add(this.petals);
  }

  private respawn(i: number, top: boolean): void {
    this.px[i] = range(this.rng, -9, 9);
    this.pz[i] = range(this.rng, -6, 4.5);
    this.py[i] = top ? range(this.rng, 5.5, 7.5) : range(this.rng, 0, 7.5);
  }

  protected tick(input: ExperienceInput, dt: number): void {
    const m = this.motion;
    this.yaw += input.rotateDelta * 0.5;
    this.gust = Math.max(0, this.gust - dt * 0.7);

    for (const ev of input.events) {
      if (ev.type === 'confirm') {
        this.gust = 1;
        this.ctx.audio.blip(660, 0.3, 'sine', 0.05);
        this.ctx.audio.blip(880, 0.4, 'triangle', 0.03);
      }
      if (ev.type === 'hold_release') {
        this.gust = Math.max(this.gust, 0.7 * (ev.charge ?? 0.6) + 0.3);
        this.ctx.audio.blip(520, 0.4, 'sine', 0.05);
      }
    }

    // Wind from horizontal hand motion and expand/contract pressure
    const windTarget = input.active ? input.x * 2.2 + input.rotateDelta * 6 : 0;
    this.wind += (windTarget - this.wind) * Math.min(1, dt * 2.2);
    const gustStrength = this.gust;
    const t = this.time;
    const grab = input.pinch; // pinching gathers petals around the hand
    const gx = input.x * 6.5;
    const gy = input.y * 3.5 + 1.5;

    for (let i = 0; i < PETAL_COUNT; i++) {
      // Only a high-quality slice of petals is actually rendered on low tiers
      let x = this.px[i], y = this.py[i], z = this.pz[i];
      const fall = this.vy[i] * (0.55 + input.contract * 1.6) * (1 + gustStrength * 0.8);
      y -= fall * dt * (input.expand > 0.5 ? 0.25 : 1);
      if (input.expand > 0.5) y += (0.9 + Math.sin(t * 2 + this.phase[i]) * 0.4) * dt;
      x += (this.wind * (0.6 + 0.4 * Math.sin(t * 1.4 + this.phase[i])) + gustStrength * 4.5 * Math.cos(this.phase[i])) * dt * m;
      z += (Math.sin(t * 1.1 + this.phase[i]) * 0.45 + gustStrength * 2.5 * Math.sin(this.phase[i] * 2)) * dt * m;
      y += Math.cos(t * 1.7 + this.phase[i]) * 0.18 * dt;

      if (grab > 0.25) {
        const dx = gx - x, dy = gy - y, dz = z * 0.8;
        const d = Math.hypot(dx, dy, dz) + 0.001;
        const pull = grab * 3.2 * dt / (0.6 + d * 0.25);
        x += (dx / d) * pull * 2.2;
        y += (dy / d) * pull * 2.2;
        z -= (dz / d) * pull * 0.9;
      }

      if (y < -0.4 || x < -11 || x > 11 || Math.abs(z) > 8) {
        this.respawn(i, true);
        x = this.px[i]; y = this.py[i]; z = this.pz[i];
      } else {
        this.px[i] = x; this.py[i] = y; this.pz[i] = z;
      }

      if (i < this.renderCount()) {
        this.dummy.position.set(x, y, z);
        this.dummy.rotation.set(
          t * this.spin[i] + this.phase[i],
          this.phase[i] + t * this.spin[i] * 0.6,
          Math.sin(t * 2.2 + this.phase[i]) * 0.9,
        );
        this.dummy.scale.setScalar(0.75 + (i % 5) * 0.12);
        this.dummy.updateMatrix();
        this.petals.setMatrixAt(i, this.dummy.matrix);
      }
    }
    this.petals.count = this.renderCount();
    this.petals.instanceMatrix.needsUpdate = true;

    // Canopy sway
    for (const tree of this.trees) {
      tree.rotation.z = Math.sin(t * 0.9 * m + tree.position.x) * 0.018 + this.wind * 0.012;
      for (const child of tree.children) {
        if (child.userData.phase === undefined) continue;
        const ph = child.userData.phase as number;
        child.position.y = (child.userData.baseY as number) + Math.sin(t * 1.3 * m + ph) * 0.05;
        child.rotation.y += dt * 0.15 * m;
      }
    }

    const radius = 9.6 / Math.max(0.62, Math.min(1.9, input.scale));
    this.camera.position.set(Math.sin(this.yaw) * radius * 0.35 + 1.0, 2.4 + input.elevateDelta * 2 + (input.active ? input.y * 0.35 : 0), Math.cos(this.yaw) * radius);
    this.camera.lookAt(0, 1.7, 0);
    void clamp01;
  }

  private renderCount(): number {
    return Math.max(40, Math.round(PETAL_COUNT * Math.min(1, this.ctx.quality.particleScale)));
  }
}

export default function create(ctx: ExperienceContext) {
  const xp = new CherryBlossom();
  xp.mount(ctx);
  return xp;
}
