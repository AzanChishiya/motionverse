import {
  BaseExperience, THREE, makeGlowTexture, makeGlowSprite, addLightRig, seeded, range, clamp01,
  type ExperienceContext, type ExperienceInput,
} from './kit';

class ChristmasWonderland extends BaseExperience {
  private tree = new THREE.Group();
  private snow!: THREE.Points;
  private snowPos!: Float32Array;
  private snowVel!: Float32Array;
  private star!: THREE.Mesh;
  private starGlow!: THREE.Sprite;
  private ornamentMat!: THREE.MeshBasicMaterial;
  private energy = 0;
  private wind = 0;
  private flash = 0;
  private burst = 0;
  private rng = seeded('christmas-wonderland');

  protected build(): void {
    this.setBackdrop('#060a16', { color: '#060a16', near: 9, far: 30 });
    this.setCamera([0, 2.4, 8.6], [0, 2.4, 0], 48);
    const rig = addLightRig(this.scene, { sky: 0x9db8ff, ground: 0x1a2030, hemiIntensity: 0.5, keyColor: 0xfff1d6, keyIntensity: 2.2, rimColor: 0x5f8dff, rimIntensity: 1.8 });
    rig.key.position.set(5, 9, 6);

    // Snow-covered ground
    const ground = new THREE.Mesh(
      new THREE.CircleGeometry(14, 48),
      new THREE.MeshStandardMaterial({ color: 0x9fb6d8, roughness: 0.85, metalness: 0.02 }),
    );
    ground.rotation.x = -Math.PI / 2;
    this.scene.add(ground);

    // Tree: trunk + four layered cones
    const trunk = new THREE.Mesh(
      new THREE.CylinderGeometry(0.26, 0.34, 1.1, 12),
      new THREE.MeshStandardMaterial({ color: 0x4a2f1b, roughness: 0.9 }),
    );
    trunk.position.y = 0.55;
    this.tree.add(trunk);
    const leafMat = new THREE.MeshStandardMaterial({ color: 0x14532d, roughness: 0.75, metalness: 0.05, flatShading: true });
    const layers = [
      { r: 2.25, h: 2.0, y: 1.9 }, { r: 1.85, h: 1.8, y: 2.9 }, { r: 1.45, h: 1.7, y: 3.85 }, { r: 1.0, h: 1.5, y: 4.75 },
    ];
    for (const l of layers) {
      const cone = new THREE.Mesh(new THREE.ConeGeometry(l.r, l.h, 12, 3), leafMat);
      cone.position.y = l.y;
      this.tree.add(cone);
    }

    // Ornaments on the cone surfaces (instanced, glowing)
    const ornCount = Math.max(18, Math.round(64 * Math.min(1.2, this.ctx.quality.particleScale + 0.25)));
    const ornGeo = new THREE.IcosahedronGeometry(0.115, 1);
    this.ornamentMat = new THREE.MeshBasicMaterial({ color: 0xffffff });
    const ornaments = new THREE.InstancedMesh(ornGeo, this.ornamentMat, ornCount);
    const palette = [0xff4d4d, 0xffd166, 0x6ee7ff, 0xff8ad8, 0x9bff8a, 0xffffff];
    const dummy = new THREE.Object3D();
    const color = new THREE.Color();
    for (let i = 0; i < ornCount; i++) {
      const layer = layers[Math.floor(this.rng() * layers.length)];
      const a = this.rng() * Math.PI * 2;
      const t = 0.25 + this.rng() * 0.6;
      const radius = layer.r * (1 - t) + 0.04;
      dummy.position.set(Math.cos(a) * radius, layer.y - layer.h / 2 + t * layer.h * 0.92, Math.sin(a) * radius);
      dummy.scale.setScalar(0.75 + this.rng() * 0.6);
      dummy.updateMatrix();
      ornaments.setMatrixAt(i, dummy.matrix);
      ornaments.setColorAt(i, color.setHex(palette[Math.floor(this.rng() * palette.length)]));
    }
    ornaments.instanceMatrix.needsUpdate = true;
    if (ornaments.instanceColor) ornaments.instanceColor.needsUpdate = true;
    this.tree.add(ornaments);

    // Star topper with glow
    const starMat = new THREE.MeshBasicMaterial({ color: 0xffe28a });
    this.star = new THREE.Mesh(new THREE.OctahedronGeometry(0.34, 0), starMat);
    this.star.scale.set(1, 1.35, 0.45);
    this.star.position.y = 5.75;
    const tex = this.track(makeGlowTexture(64, 2.0));
    this.starGlow = makeGlowSprite(tex, 0xffd27a, 3.2, 0.65);
    this.star.add(this.starGlow);
    this.tree.add(this.star);

    // Presents around the trunk
    const presentColors = [0xb91c1c, 0x1d4ed8, 0xf59e0b, 0x7c3aed, 0x0e7490, 0xbe185d];
    for (let i = 0; i < 7; i++) {
      const a = (i / 7) * Math.PI * 2 + 0.4;
      const r = 1.7 + this.rng() * 0.8;
      const w = 0.45 + this.rng() * 0.4;
      const h = 0.3 + this.rng() * 0.35;
      const d = 0.45 + this.rng() * 0.35;
      const box = new THREE.Mesh(
        new THREE.BoxGeometry(w, h, d),
        new THREE.MeshStandardMaterial({ color: presentColors[i % presentColors.length], roughness: 0.55 }),
      );
      box.position.set(Math.cos(a) * r, h / 2, Math.sin(a) * r);
      box.rotation.y = this.rng() * Math.PI;
      const ribbonMat = new THREE.MeshStandardMaterial({ color: 0xffe9a8, roughness: 0.3, metalness: 0.5 });
      const ribbonA = new THREE.Mesh(new THREE.BoxGeometry(w * 1.02, h * 1.02, d * 0.16), ribbonMat);
      const ribbonB = new THREE.Mesh(new THREE.BoxGeometry(w * 0.16, h * 1.02, d * 1.02), ribbonMat);
      box.add(ribbonA, ribbonB);
      this.tree.add(box);
    }
    this.scene.add(this.tree);

    // Snow particles
    const snowCount = this.count(900);
    this.snowPos = new Float32Array(snowCount * 3);
    this.snowVel = new Float32Array(snowCount * 3);
    for (let i = 0; i < snowCount; i++) {
      this.snowPos[i * 3] = range(this.rng, -8, 8);
      this.snowPos[i * 3 + 1] = range(this.rng, -1, 10);
      this.snowPos[i * 3 + 2] = range(this.rng, -7, 4);
      this.snowVel[i * 3] = range(this.rng, -0.15, 0.15);
      this.snowVel[i * 3 + 1] = range(this.rng, 0.45, 1.3);
      this.snowVel[i * 3 + 2] = range(this.rng, -0.1, 0.1);
    }
    const snowGeo = new THREE.BufferGeometry();
    snowGeo.setAttribute('position', new THREE.BufferAttribute(this.snowPos, 3));
    this.snow = new THREE.Points(snowGeo, new THREE.PointsMaterial({
      color: 0xeaf4ff, size: 0.075, map: tex, transparent: true, opacity: 0.9, depthWrite: false, blending: THREE.AdditiveBlending,
    }));
    this.snow.frustumCulled = false;
    this.scene.add(this.snow);
  }

  update(input: ExperienceInput, dt: number): void {
    super.update(input, dt);
  }

  protected tick(input: ExperienceInput, dt: number): void {
    const m = this.motion;
    // Smooth expand/contract pressure
    const target = input.expand - input.contract;
    this.energy += (target - this.energy) * Math.min(1, dt * 4);
    const windTarget = input.active ? input.x * 2.2 : 0;
    this.wind += (windTarget - this.wind) * Math.min(1, dt * 3);
    this.flash = Math.max(0, this.flash - dt * 1.8);
    this.burst = Math.max(0, this.burst - dt * 0.9);
    const release = Math.max(0, ...input.events.filter((e) => e.type === 'hold_release').map((e) => e.charge ?? 0));
    if (release > 0) {
      this.burst = Math.max(this.burst, release);
      this.flash = 1;
      this.ctx.audio.blip(880, 0.25, 'triangle', 0.1);
    }
    if (input.events.some((e) => e.type === 'confirm')) {
      this.flash = 1;
      this.ctx.audio.blip(1320, 0.3, 'sine', 0.09);
    }

    this.tree.rotation.y += input.rotateDelta * 0.8 + dt * 0.16 * m - this.energy * dt * 0.25;
    this.star.rotation.y += dt * (0.9 + this.flash * 4 + this.energy * 1.5) * m;
    this.star.position.y = 5.75 + Math.sin(this.time * 1.6) * 0.08 * m;
    const glowScale = 3.0 + this.flash * 2.2 + Math.max(0, this.energy) * 1.2;
    this.starGlow.scale.setScalar(glowScale);
    this.starGlow.material.opacity = 0.55 + this.flash * 0.4;

    // Snow falls, drifts with wind, and gusts outward when energy is positive.
    const pos = this.snowPos;
    const vel = this.snowVel;
    const n = pos.length / 3;
    const scatter = Math.max(0, this.energy) * 1.6 + this.burst * 3.2;
    for (let i = 0; i < n; i++) {
      const i3 = i * 3;
      pos[i3] += (vel[i3] + this.wind) * dt;
      pos[i3 + 1] -= vel[i3 + 1] * dt * (1 - Math.min(0.55, scatter * 0.12));
      pos[i3 + 2] += vel[i3 + 2] * dt;
      if (scatter > 0.01) {
        pos[i3] += (pos[i3] > 0 ? 1 : -1) * scatter * dt * 0.5;
        pos[i3 + 1] += scatter * dt * 0.22;
      }
      if (pos[i3 + 1] < -0.1) {
        pos[i3] = range(this.rng, -8, 8);
        pos[i3 + 1] = range(this.rng, 8, 11);
        pos[i3 + 2] = range(this.rng, -7, 4);
      }
      if (pos[i3] > 9) pos[i3] = -9;
      if (pos[i3] < -9) pos[i3] = 9;
    }
    (this.snow.geometry.getAttribute('position') as THREE.BufferAttribute).needsUpdate = true;

    // Ornament brightness reacts to palm and star flash
    const glow = clamp01(0.75 + Math.max(0, this.energy) * 0.35 + this.flash * 0.5 + Math.sin(this.time * 2.2) * 0.08);
    this.ornamentMat.color.setRGB(glow, glow, glow);
    void this.mobileParticleFactor;
  }
}

export default function create(ctx: ExperienceContext) {
  const xp = new ChristmasWonderland();
  xp.mount(ctx);
  return xp;
}
