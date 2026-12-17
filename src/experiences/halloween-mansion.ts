import {
  BaseExperience, THREE, applyGradientEnvironment, makeGlowTexture, makeGlowSprite, seeded, range, clamp01,
  type ExperienceContext, type ExperienceInput,
} from './kit';

interface Bat {
  group: THREE.Group;
  left: THREE.Mesh;
  right: THREE.Mesh;
  angle: number;
  radius: number;
  y: number;
  speed: number;
  phase: number;
}

function wingGeo(sign: number): THREE.BufferGeometry {
  const geo = new THREE.BufferGeometry();
  const v = [0, 0, 0, sign * 0.46, 0.08, 0, sign * 0.34, -0.12, 0, sign * 0.46, 0.08, 0, sign * 0.8, 0.02, 0, sign * 0.34, -0.12, 0];
  geo.setAttribute('position', new THREE.Float32BufferAttribute(v, 3));
  geo.computeVertexNormals();
  return geo;
}

class HalloweenMansion extends BaseExperience {
  private world = new THREE.Group();
  private bats: Bat[] = [];
  private ghosts: THREE.Sprite[] = [];
  private windows: THREE.Mesh[] = [];
  private moonHalo!: THREE.Sprite;
  private moon!: THREE.Mesh;
  private fog!: THREE.Fog;
  private flash = 0;
  private scatter = 0;
  private glow = 1;
  private lightningBolt: THREE.Line | null = null;
  private boltLife = 0;
  private yaw = 0.25;
  private camY = 2.6;
  private rng = seeded('halloween-mansion');

  protected build(): void {
    this.setBackdrop('#090514', { color: '#0b0618', near: 10, far: 30 });
    this.fog = this.scene.fog as THREE.Fog;
    this.setCamera([2.4, 2.6, 9.4], [0, 1.6, 0], 46);
    const env = applyGradientEnvironment(this.scene, '#2a1a4a', '#5a2d6e', '#080410');
    this.track(env);

    // Ground
    const ground = new THREE.Mesh(
      new THREE.CircleGeometry(16, 40),
      new THREE.MeshStandardMaterial({ color: 0x0d1614, roughness: 0.95, metalness: 0 }),
    );
    ground.rotation.x = -Math.PI / 2;
    ground.position.y = -0.02;
    this.world.add(ground);
    for (let i = 0; i < 5; i++) {
      const mound = new THREE.Mesh(
        new THREE.SphereGeometry(range(this.rng, 1.2, 2.4), 16, 10),
        new THREE.MeshStandardMaterial({ color: 0x0b1a16, roughness: 1 }),
      );
      mound.position.set(range(this.rng, -7, 7), -0.7, range(this.rng, -6, -2.5));
      mound.scale.y = 0.5;
      this.world.add(mound);
    }

    // Mansion
    const wallMat = new THREE.MeshStandardMaterial({ color: 0x1c152b, roughness: 0.9 });
    const roofMat = new THREE.MeshStandardMaterial({ color: 0x0f0a1c, roughness: 0.85 });
    const keep = new THREE.Mesh(new THREE.BoxGeometry(2.6, 1.7, 1.8), wallMat);
    keep.position.set(0, 0.85, 0);
    const keepRoof = new THREE.Mesh(new THREE.ConeGeometry(2.0, 1.5, 4), roofMat);
    keepRoof.position.set(0, 2.45, 0);
    keepRoof.rotation.y = Math.PI / 4;
    this.world.add(keep, keepRoof);

    const towerSpecs: Array<[number, number, number, number]> = [
      [-1.35, 2.9, 0.78, 0.25], [1.35, 2.5, 0.68, -0.1], [-0.55, 3.5, 0.5, -0.35],
    ];
    towerSpecs.forEach(([x, h, w, z], i) => {
      const tower = new THREE.Mesh(new THREE.BoxGeometry(w, h, w), wallMat);
      tower.position.set(x, h / 2, z);
      const roof = new THREE.Mesh(new THREE.ConeGeometry(w * 0.82, 1.25, 4), roofMat);
      roof.position.set(x, h + 0.62, z);
      roof.rotation.y = Math.PI / 4 + i * 0.2;
      this.world.add(tower, roof);
    });

    // Glowing windows
    const winGeo = new THREE.PlaneGeometry(0.24, 0.36);
    const winPos: Array<[number, number, number]> = [
      [-0.75, 1.0, 0.91], [0, 1.2, 0.91], [0.75, 1.0, 0.91], [-1.35, 1.8, 0.65], [1.35, 1.5, 0.25],
    ];
    for (const [x, y, z] of winPos) {
      const w = new THREE.Mesh(winGeo, new THREE.MeshBasicMaterial({ color: 0xffb347, toneMapped: false }));
      w.position.set(x, y, z);
      this.world.add(w);
      this.windows.push(w);
    }
    // Door
    const door = new THREE.Mesh(
      new THREE.BoxGeometry(0.42, 0.72, 0.06),
      new THREE.MeshStandardMaterial({ color: 0x090612, roughness: 0.6 }),
    );
    door.position.set(0, 0.38, 0.92);
    this.world.add(door);

    // Bare trees
    const treeMat = new THREE.MeshStandardMaterial({ color: 0x0a0714, roughness: 1 });
    for (let i = 0; i < 5; i++) {
      const h = range(this.rng, 1.6, 2.8);
      const tree = new THREE.Group();
      const trunk = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.11, h, 6), treeMat);
      trunk.position.y = h / 2;
      tree.add(trunk);
      for (let b = 0; b < 4; b++) {
        const bl = range(this.rng, 0.5, 1.0);
        const branch = new THREE.Mesh(new THREE.CylinderGeometry(0.02, 0.05, bl, 5), treeMat);
        branch.position.y = h * range(this.rng, 0.55, 0.95);
        branch.rotation.z = range(this.rng, -1.1, 1.1);
        branch.rotation.y = this.rng() * Math.PI * 2;
        branch.translateY(bl / 2);
        tree.add(branch);
      }
      const side = i % 2 === 0 ? -1 : 1;
      tree.position.set(side * range(this.rng, 2.8, 5.5), 0, range(this.rng, -3.5, 1.5));
      tree.rotation.y = this.rng() * 3;
      this.world.add(tree);
    }

    // Jack-o'-lanterns
    const pumpkinMat = new THREE.MeshStandardMaterial({ color: 0xff7a1a, roughness: 0.6, emissive: 0xff5a00, emissiveIntensity: 0.35 });
    const stemMat = new THREE.MeshStandardMaterial({ color: 0x2a4a1a, roughness: 0.9 });
    for (let i = 0; i < 6; i++) {
      const r = range(this.rng, 0.18, 0.3);
      const p = new THREE.Mesh(new THREE.SphereGeometry(r, 14, 10), pumpkinMat);
      p.scale.set(1.15, 0.82, 1.15);
      p.position.set(range(this.rng, -2.6, 2.6), r * 0.75, range(this.rng, 1.6, 3.2));
      const stem = new THREE.Mesh(new THREE.CylinderGeometry(0.025, 0.04, 0.12, 5), stemMat);
      stem.position.set(p.position.x, r * 1.55, p.position.z);
      stem.rotation.z = range(this.rng, -0.3, 0.3);
      this.world.add(p, stem);
    }

    // Moon
    const moonTex = this.track(makeGlowTexture(64, 2.0));
    this.moon = new THREE.Mesh(
      new THREE.SphereGeometry(0.85, 28, 20),
      new THREE.MeshBasicMaterial({ color: 0xfff0c2, toneMapped: false }),
    );
    this.moon.position.set(-4.4, 4.6, -7);
    this.moonHalo = makeGlowSprite(moonTex, 0xffe6a8, 7.5, 0.32);
    this.moonHalo.position.copy(this.moon.position);
    this.moonHalo.position.z -= 0.4;
    this.world.add(this.moon, this.moonHalo);

    // Bats
    const batMat = new THREE.MeshBasicMaterial({ color: 0x09060f, side: THREE.DoubleSide });
    for (let i = 0; i < 12; i++) {
      const g = new THREE.Group();
      const body = new THREE.Mesh(new THREE.SphereGeometry(0.09, 8, 6), batMat);
      body.scale.set(0.8, 1, 1.3);
      const left = new THREE.Mesh(wingGeo(-1), batMat);
      const right = new THREE.Mesh(wingGeo(1), batMat);
      g.add(body, left, right);
      const s = range(this.rng, 0.75, 1.15);
      g.scale.setScalar(s);
      this.world.add(g);
      this.bats.push({
        group: g, left, right,
        angle: this.rng() * Math.PI * 2,
        radius: range(this.rng, 2.2, 5.2),
        y: range(this.rng, 2.2, 4.6),
        speed: range(this.rng, 0.5, 1.0) * (this.rng() > 0.5 ? 1 : -1),
        phase: this.rng() * 6.28,
      });
    }

    // Ghost wisps
    for (let i = 0; i < 5; i++) {
      const ghost = makeGlowSprite(moonTex, 0xd8e6ff, range(this.rng, 0.5, 0.9), 0.3);
      ghost.position.set(range(this.rng, -4, 4), range(this.rng, 0.8, 2.6), range(this.rng, 1.5, 3.5));
      ghost.userData.phase = this.rng() * 6.28;
      ghost.userData.baseX = ghost.position.x;
      this.world.add(ghost);
      this.ghosts.push(ghost);
    }

    this.scene.add(this.world);
    this.scene.add(new THREE.AmbientLight(0x6a5a9a, 0.55));
    const moonLight = new THREE.DirectionalLight(0xb8c4ff, 0.7);
    moonLight.position.set(-4, 7, -4);
    this.scene.add(moonLight);
    const warm = new THREE.PointLight(0xff9a3c, 40, 14, 1.8);
    warm.position.set(0, 1.1, 2.0);
    this.scene.add(warm);
  }

  private triggerLightning(): void {
    this.flash = 1;
    this.boltLife = 0.22;
    if (this.lightningBolt) {
      this.scene.remove(this.lightningBolt);
      this.lightningBolt.geometry.dispose();
      this.lightningBolt = null;
    }
    const pts: THREE.Vector3[] = [];
    let x = range(this.rng, -5, 5), y = 8, z = -5;
    for (let i = 0; i < 8; i++) {
      pts.push(new THREE.Vector3(x, y, z));
      x += range(this.rng, -0.9, 0.9);
      y -= range(this.rng, 0.7, 1.2);
      z += range(this.rng, -0.3, 0.3);
    }
    const geo = new THREE.BufferGeometry().setFromPoints(pts);
    const mat = new THREE.LineBasicMaterial({ color: 0xdfe8ff, transparent: true, opacity: 1 });
    this.lightningBolt = new THREE.Line(geo, mat);
    this.scene.add(this.lightningBolt);
  }

  protected tick(input: ExperienceInput, dt: number): void {
    const m = this.motion;
    this.yaw += input.rotateDelta * 0.7;
    this.camY = Math.max(1.3, Math.min(6.5, this.camY + input.elevateDelta * 3.5));
    this.flash = Math.max(0, this.flash - dt * 2.6);
    this.scatter = Math.max(0, this.scatter - dt * 0.55);
    this.boltLife = Math.max(0, this.boltLife - dt);
    if (this.lightningBolt) {
      const mat = this.lightningBolt.material as THREE.LineBasicMaterial;
      mat.opacity = clamp01(this.boltLife / 0.22);
      if (this.boltLife <= 0) {
        this.scene.remove(this.lightningBolt);
        this.lightningBolt.geometry.dispose();
        mat.dispose();
        this.lightningBolt = null;
      }
    }

    for (const ev of input.events) {
      if (ev.type === 'confirm') {
        this.triggerLightning();
        this.scatter = 1;
        this.ctx.audio.thump(0.9);
        this.ctx.audio.blip(180, 0.4, 'sawtooth', 0.05);
      }
      if (ev.type === 'hold_release') {
        this.flash = Math.max(this.flash, 0.75 * (ev.charge ?? 0.6));
        this.scatter = Math.max(this.scatter, 0.8);
        this.ctx.audio.thump(0.7);
      }
      if (ev.type === 'cancel') {
        this.glow = 0.3;
        this.ctx.audio.blip(140, 0.25, 'triangle', 0.05);
      }
    }

    // Window glow follows palm (bright) and fist (dim)
    let glowTarget = 1;
    if (input.expand > 0.5) glowTarget = 1.8;
    else if (input.contract > 0.5) glowTarget = 0.3;
    glowTarget += input.hold * 0.4;
    this.glow += (glowTarget - this.glow) * Math.min(1, dt * 3.5);
    const g = this.glow * (1 + this.flash * 1.5 + input.hold * 0.4);
    const wc = new THREE.Color(0xff8a2a).lerp(new THREE.Color(0xfff0a0), clamp01((g - 0.6) / 1.6));
    for (const w of this.windows) {
      (w.material as THREE.MeshBasicMaterial).color.copy(wc);
      w.scale.setScalar(1 + Math.sin(this.time * 7 + w.position.x * 3) * 0.04 + input.hold * 0.15);
    }

    // Fog breathes with the fist
    const fogNear = 8.5 - input.contract * 4.5 - input.hold * 1.5;
    this.fog.near += (fogNear - this.fog.near) * Math.min(1, dt * 2);
    this.fog.far = 30 - input.contract * 9;

    // Moon halo pulses with the hold charge
    const haloScale = 7.5 + Math.sin(this.time * 1.2 * m) * 0.5 + input.hold * 5 + this.flash * 4;
    this.moonHalo.scale.setScalar(haloScale);
    (this.moonHalo.material as THREE.SpriteMaterial).opacity = 0.28 + input.hold * 0.3 + this.flash * 0.4;
    this.moon.rotation.y += dt * 0.05;

    // Bats scatter on lightning, then regroup
    for (const b of this.bats) {
      b.angle += b.speed * (0.6 + this.scatter * 1.6) * dt * m;
      const r = b.radius * (1 + this.scatter * 0.55);
      b.group.position.set(Math.cos(b.angle) * r, b.y + Math.sin(this.time * 2.4 + b.phase) * 0.35 + this.scatter * 1.6, Math.sin(b.angle) * r * 0.7 - 1);
      b.group.rotation.y = -b.angle + Math.PI / 2;
      const flap = Math.sin(this.time * (14 + this.scatter * 10) + b.phase) * 0.75;
      b.left.rotation.z = -flap;
      b.right.rotation.z = flap;
    }

    for (const gh of this.ghosts) {
      const ph = gh.userData.phase as number;
      gh.position.x = (gh.userData.baseX as number) + Math.sin(this.time * 0.4 * m + ph) * 1.2;
      gh.position.y += Math.sin(this.time * 1.1 + ph) * dt * 0.25;
      (gh.material as THREE.SpriteMaterial).opacity = 0.22 + Math.sin(this.time * 2 + ph) * 0.08;
    }

    // Lightning brightens the whole frame through the backdrop colour
    const bg = new THREE.Color(0x090514).lerp(new THREE.Color(0x9aa8e8), this.flash * 0.55);
    (this.scene.background as THREE.Color).copy(bg);

    const radius = 9.6 / Math.max(0.6, Math.min(1.9, input.scale));
    const camX = Math.sin(this.yaw) * radius + (input.active ? input.x * 0.4 : 0);
    const camZ = Math.cos(this.yaw) * radius;
    this.camera.position.set(camX, this.camY, camZ);
    this.camera.lookAt(0, 1.6 + (input.active ? input.y * 0.4 : 0), 0);
  }
}

export default function create(ctx: ExperienceContext) {
  const xp = new HalloweenMansion();
  xp.mount(ctx);
  return xp;
}
