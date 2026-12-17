import {
  BaseExperience, THREE, applyGradientEnvironment, makeGlowTexture, makeGlowSprite, seeded, range, clamp01,
  type ExperienceContext, type ExperienceInput,
} from './kit';

function triGeo(tris: number[][][]): THREE.BufferGeometry {
  const verts: number[] = [];
  for (const t of tris) for (const v of t) verts.push(v[0], v[1], v[2]);
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(verts, 3));
  geo.computeVertexNormals();
  return geo;
}

interface Crane {
  group: THREE.Group;
  leftWing: THREE.Group;
  rightWing: THREE.Group;
  neck: THREE.Group;
  phase: number;
  orbit: number;
  height: number;
  speed: number;
  scale: number;
  isHero: boolean;
}

function buildCrane(bodyColor: number, wingColor: number, scale: number): Omit<Crane, 'phase' | 'orbit' | 'height' | 'speed' | 'isHero'> {
  const group = new THREE.Group();
  const bodyMat = new THREE.MeshStandardMaterial({ color: bodyColor, roughness: 0.72, metalness: 0.05, side: THREE.DoubleSide, flatShading: true, emissive: bodyColor, emissiveIntensity: 0.06 });
  const wingMat = new THREE.MeshStandardMaterial({ color: wingColor, roughness: 0.68, metalness: 0.05, side: THREE.DoubleSide, flatShading: true, emissive: wingColor, emissiveIntensity: 0.08 });

  const nose = [0.52, 0.12, 0], tail = [-0.5, -0.02, 0], left = [-0.05, 0.22, -0.26], right = [-0.05, 0.22, 0.26];
  const top = [0.02, 0.34, 0], bottom = [0.0, -0.12, 0];
  const bodyGeo = triGeo([
    [nose, left, bottom], [nose, bottom, right], [tail, bottom, left], [tail, right, bottom],
    [nose, top, left], [nose, right, top], [tail, left, top], [tail, top, right],
  ]);
  group.add(new THREE.Mesh(bodyGeo, bodyMat));

  // Wings hinge along the body axis
  const leftWing = new THREE.Group();
  leftWing.position.set(0, 0.24, 0);
  leftWing.add(new THREE.Mesh(triGeo([[[0.16, 0, 0], [-0.28, 0, 0], [-0.08, 0, -1.35]]]), wingMat));
  const rightWing = new THREE.Group();
  rightWing.position.set(0, 0.24, 0);
  rightWing.add(new THREE.Mesh(triGeo([[[0.16, 0, 0], [-0.28, 0, 0], [-0.08, 0, 1.35]]]), wingMat));
  group.add(leftWing, rightWing);

  // Neck + head
  const neck = new THREE.Group();
  neck.position.set(0.42, 0.14, 0);
  neck.add(new THREE.Mesh(triGeo([
    [[0, 0, 0], [0.34, 0.46, 0], [0.14, 0.1, 0]],
    [[0.34, 0.46, 0], [0.62, 0.34, 0], [0.32, 0.54, 0]],
  ]), bodyMat));
  group.add(neck);

  // Tail
  const tailGroup = new THREE.Group();
  tailGroup.position.set(-0.42, -0.02, 0);
  tailGroup.add(new THREE.Mesh(triGeo([[[0, 0, 0], [-0.5, 0.42, 0], [-0.2, 0.14, 0]]]), bodyMat));
  group.add(tailGroup);

  group.scale.setScalar(scale);
  return { group, leftWing, rightWing, neck, scale };
}

class OrigamiWorld extends BaseExperience {
  private world = new THREE.Group();
  private cranes: Crane[] = [];
  private fold = 0.75;
  private roll = 0;
  private rollBoost = 0;
  private flapBoost = 0;
  private energy = 0;
  private rng = seeded('origami-world');

  protected build(): void {
    this.setBackdrop('#120e18', { color: '#17111f', near: 14, far: 38 });
    this.setCamera([0, 1.7, 10.4], [0, 1.3, 0], 46);
    const env = applyGradientEnvironment(this.scene, '#f2e6ff', '#9a86c0', '#1a1424');
    this.track(env);
    this.scene.add(new THREE.AmbientLight(0xffe8d8, 0.5));
    const key = new THREE.PointLight(0xfff0d8, 130, 34, 1.6);
    key.position.set(4, 7, 6);
    const rim = new THREE.PointLight(0xff8a9c, 90, 34, 1.6);
    rim.position.set(-5, 2, -3);
    this.scene.add(key, rim);

    // Lacquer display disc
    const disc = new THREE.Mesh(
      new THREE.CylinderGeometry(5.6, 5.9, 0.22, 48),
      new THREE.MeshStandardMaterial({ color: 0x241a2c, roughness: 0.22, metalness: 0.75, envMapIntensity: 1.1 }),
    );
    disc.position.y = -1.9;
    this.world.add(disc);
    const ring = new THREE.Mesh(
      new THREE.TorusGeometry(5.65, 0.05, 8, 80),
      new THREE.MeshStandardMaterial({ color: 0xd8b25a, metalness: 0.9, roughness: 0.25 }),
    );
    ring.rotation.x = Math.PI / 2;
    ring.position.y = -1.78;
    this.world.add(ring);

    // Hero crane
    const hero = buildCrane(0xfff2e0, 0xff6b7c, 2.15);
    hero.group.position.set(0, 1.35, 0);
    this.world.add(hero.group);
    this.cranes.push({ ...hero, phase: 0, orbit: 0, height: 1.35, speed: 0, isHero: true });

    // Escort cranes in different paper colours
    const pairs: Array<[number, number]> = [[0xfff2e0, 0x5fb8ff], [0xffe6c8, 0xffb347], [0xfff2e0, 0x9dffb0], [0xffe6f0, 0xd06bff]];
    for (let i = 0; i < 4; i++) {
      const c = buildCrane(pairs[i][0], pairs[i][1], 0.85 + this.rng() * 0.25);
      this.world.add(c.group);
      this.cranes.push({
        ...c,
        phase: (i / 4) * Math.PI * 2,
        orbit: 3.0 + i * 0.35,
        height: 0.5 + i * 0.55,
        speed: 0.35 + i * 0.07,
        isHero: false,
      });
    }

    // Floating paper strips for atmosphere
    const stripMat = new THREE.MeshStandardMaterial({ color: 0xfff2e0, roughness: 0.8, side: THREE.DoubleSide });
    for (let i = 0; i < 9; i++) {
      const strip = new THREE.Mesh(new THREE.PlaneGeometry(range(this.rng, 0.3, 0.55), range(this.rng, 0.12, 0.2)), stripMat);
      const a = this.rng() * Math.PI * 2;
      const r = range(this.rng, 3.4, 5.2);
      strip.position.set(Math.cos(a) * r, range(this.rng, -1.2, 3.6), Math.sin(a) * r * 0.7);
      strip.rotation.set(this.rng() * 3, this.rng() * 3, this.rng() * 3);
      strip.userData.phase = this.rng() * 6.28;
      strip.userData.baseY = strip.position.y;
      this.world.add(strip);
    }

    this.scene.add(this.world);
    const glow = makeGlowSprite(this.track(makeGlowTexture(64, 2.0)), 0xffb8a0, 9, 0.16);
    glow.position.set(0, 1.5, -3);
    this.scene.add(glow);
  }

  protected tick(input: ExperienceInput, dt: number): void {
    const m = this.motion;
    const target = input.expand - input.contract;
    this.energy += (target - this.energy) * Math.min(1, dt * 3.2);
    this.rollBoost = Math.max(0, this.rollBoost - dt * 1.2);
    this.flapBoost = Math.max(0, this.flapBoost - dt * 1.1);
    this.roll += dt * this.rollBoost * 9;

    // Fold state: palm spreads the wings, fist folds them shut
    let foldTarget = 0.78;
    if (input.expand > 0.5) foldTarget = 1;
    else if (input.contract > 0.5) foldTarget = 0.12;
    else if (input.pinch > 0.5) foldTarget = 0.5;
    this.fold += (foldTarget - this.fold) * Math.min(1, dt * 3.2);

    for (const ev of input.events) {
      if (ev.type === 'confirm') {
        this.rollBoost = 1;
        this.ctx.audio.blip(620, 0.25, 'triangle', 0.05);
      }
      if (ev.type === 'hold_release') {
        this.flapBoost = 1;
        this.ctx.audio.blip(480, 0.35, 'sine', 0.05);
      }
    }

    this.world.rotation.y += input.rotateDelta * 0.6 + dt * 0.06 * m;
    const t = this.time;
    const orbitScale = 1 + Math.max(0, this.energy) * 0.25 + this.flapBoost * 0.35;

    for (const c of this.cranes) {
      const g = c.group;
      if (c.isHero) {
        const tx = input.active ? input.x * 1.4 : 0;
        const ty = 1.35 + Math.sin(t * 1.1 * m) * 0.16 + Math.max(0, this.energy) * 0.55 + input.y * 0.6 * (input.active ? 0.6 : 0);
        g.position.x += (tx - g.position.x) * Math.min(1, dt * 2.4);
        g.position.y += (ty - g.position.y) * Math.min(1, dt * 2.4);
        g.rotation.y = (input.active ? input.x * 0.7 : Math.sin(t * 0.4 * m) * 0.35) + this.roll;
        g.rotation.x = -input.y * 0.25 * (input.active ? 1 : 0);
        g.rotation.z = Math.sin(t * 0.7 * m) * 0.05;
      } else {
        const a = t * c.speed * m + c.phase;
        const r = c.orbit * orbitScale;
        g.position.set(Math.cos(a) * r, c.height + Math.sin(t * 1.3 + c.phase) * 0.35 + Math.max(0, this.energy) * 0.4, Math.sin(a) * r * 0.72);
        g.rotation.y = -a + Math.PI / 2 + this.roll * 0.5;
        g.rotation.z = Math.sin(t * 1.6 + c.phase) * 0.12;
      }

      const flapSpeed = (3.2 + Math.max(0, this.energy) * 2 + this.flapBoost * 3.5) * m;
      const flap = Math.sin(t * flapSpeed + c.phase) * 0.55;
      const angle = -0.95 + this.fold * (1.15 + flap);
      c.leftWing.rotation.x = angle;
      c.rightWing.rotation.x = -angle;
      c.neck.rotation.z = this.fold * 0.18 + Math.sin(t * 2 + c.phase) * 0.05;
    }

    // Floating strips drift upward and tumble
    for (const child of this.world.children) {
      if (child.userData.phase === undefined) continue;
      const phase = child.userData.phase as number;
      child.position.y = (child.userData.baseY as number) + Math.sin(t * 0.8 * m + phase) * 0.4;
      child.rotation.x += dt * 0.4 * m;
      child.rotation.y += dt * 0.3 * m;
    }

    this.camera.position.x = Math.sin(t * 0.07 * m) * 0.8 + input.x * 0.4 * (input.active ? 0.4 : 0);
    this.camera.position.y = 1.7 + input.y * 0.4 * (input.active ? 0.4 : 0);
    this.camera.position.z = 10.4 / Math.max(0.62, Math.min(1.8, input.scale));
    this.camera.lookAt(0, 1.3, 0);
    void clamp01;
  }
}

export default function create(ctx: ExperienceContext) {
  const xp = new OrigamiWorld();
  xp.mount(ctx);
  return xp;
}
