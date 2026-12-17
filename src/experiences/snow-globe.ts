import {
  BaseExperience, THREE, applyGradientEnvironment, makeGlowTexture, makeGlowSprite, seeded, range, clamp01,
  type ExperienceContext, type ExperienceInput,
} from './kit';

class SnowGlobe extends BaseExperience {
  private globe = new THREE.Group();
  private flakeGeo!: THREE.BufferGeometry;
  private flakePos!: Float32Array;
  private flakeR = new Float32Array(0);
  private flakeA = new Float32Array(0);
  private flakeY = new Float32Array(0);
  private flakePhase = new Float32Array(0);
  private flakeCount = 0;
  private swirl = 0;
  private shake = 0;
  private tilt = 0;
  private yaw = 0;
  private sparkles: THREE.Sprite[] = [];
  private houseGlow!: THREE.PointLight;
  private rng = seeded('snow-globe');

  protected build(): void {
    this.setBackdrop('#0a1224', { color: '#0d1730', near: 14, far: 36 });
    this.setCamera([0, 1.1, 8.0], [0, 0.55, 0], 44);
    const env = applyGradientEnvironment(this.scene, '#cfe4ff', '#5f7fb8', '#0a1020');
    this.track(env);
    this.scene.add(new THREE.AmbientLight(0xa8c0ff, 0.6));
    const key = new THREE.PointLight(0xfff0d8, 80, 20, 1.7);
    key.position.set(3, 5, 5);
    const rim = new THREE.PointLight(0x6fa8ff, 60, 20, 1.7);
    rim.position.set(-4, 2, -3);
    this.scene.add(key, rim);

    this.scene.add(this.globe);
    this.globe.position.y = 0.55;

    // Base
    const wood = new THREE.MeshStandardMaterial({ color: 0x3a2418, roughness: 0.42, metalness: 0.35, envMapIntensity: 1.2 });
    const base = new THREE.Mesh(new THREE.CylinderGeometry(2.35, 2.75, 0.62, 48), wood);
    base.position.y = -2.32;
    const lip = new THREE.Mesh(new THREE.CylinderGeometry(2.42, 2.42, 0.14, 48), wood);
    lip.position.y = -1.98;
    const gold = new THREE.Mesh(
      new THREE.TorusGeometry(2.45, 0.07, 10, 64),
      new THREE.MeshStandardMaterial({ color: 0xd9b25f, roughness: 0.28, metalness: 0.95 }),
    );
    gold.rotation.x = Math.PI / 2;
    gold.position.y = -1.9;
    this.globe.add(base, lip, gold);

    // Inner snow mound
    const snowMat = new THREE.MeshStandardMaterial({ color: 0xf2f7ff, roughness: 0.85, emissive: 0x223355, emissiveIntensity: 0.25 });
    const mound = new THREE.Mesh(new THREE.SphereGeometry(1.85, 32, 16), snowMat);
    mound.scale.set(1, 0.32, 1);
    mound.position.y = -1.25;
    this.globe.add(mound);

    // Pine trees
    const pineMat = new THREE.MeshStandardMaterial({ color: 0x1f6b4a, roughness: 0.85 });
    const trunkMat = new THREE.MeshStandardMaterial({ color: 0x4a3020, roughness: 0.9 });
    const capMat = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.8, emissive: 0x334466, emissiveIntensity: 0.3 });
    const treeDefs: Array<[number, number, number]> = [
      [-1.0, 0.1, 0.85], [-0.55, -0.5, 0.7], [1.05, 0.25, 0.95], [0.7, -0.55, 0.62], [0.2, 0.75, 0.55],
    ];
    for (const [x, z, s] of treeDefs) {
      const tree = new THREE.Group();
      const trunk = new THREE.Mesh(new THREE.CylinderGeometry(0.05 * s, 0.07 * s, 0.2 * s, 6), trunkMat);
      trunk.position.y = 0.1 * s;
      tree.add(trunk);
      for (let l = 0; l < 3; l++) {
        const cone = new THREE.Mesh(new THREE.ConeGeometry((0.28 - l * 0.06) * s, 0.36 * s, 8), l === 2 ? capMat : pineMat);
        cone.position.y = (0.28 + l * 0.2) * s;
        tree.add(cone);
      }
      tree.position.set(x, -0.86, z);
      this.globe.add(tree);
    }

    // Tiny cabin
    const cabin = new THREE.Group();
    const cabinWall = new THREE.Mesh(
      new THREE.BoxGeometry(0.52, 0.36, 0.42),
      new THREE.MeshStandardMaterial({ color: 0x8a3a2a, roughness: 0.8 }),
    );
    cabinWall.position.y = 0.18;
    const roof = new THREE.Mesh(
      new THREE.ConeGeometry(0.46, 0.32, 4),
      new THREE.MeshStandardMaterial({ color: 0xf2f7ff, roughness: 0.8, emissive: 0x334466, emissiveIntensity: 0.3 }),
    );
    roof.position.y = 0.52;
    roof.rotation.y = Math.PI / 4;
    const win = new THREE.Mesh(
      new THREE.PlaneGeometry(0.13, 0.13),
      new THREE.MeshBasicMaterial({ color: 0xffd27a, toneMapped: false }),
    );
    win.position.set(0.1, 0.2, 0.215);
    const chim = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.18, 0.08), new THREE.MeshStandardMaterial({ color: 0x5a3020, roughness: 0.9 }));
    chim.position.set(-0.14, 0.6, 0);
    cabin.add(cabinWall, roof, win, chim);
    cabin.position.set(-0.15, -0.82, -0.65);
    cabin.rotation.y = 0.3;
    this.globe.add(cabin);
    this.houseGlow = new THREE.PointLight(0xffb45a, 4, 3.2, 2);
    this.houseGlow.position.set(-0.15, -0.35, -0.2);
    this.globe.add(this.houseGlow);

    // Snowman
    const snowman = new THREE.Group();
    const sm = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.7, emissive: 0x223355, emissiveIntensity: 0.2 });
    const b1 = new THREE.Mesh(new THREE.SphereGeometry(0.2, 16, 12), sm);
    const b2 = new THREE.Mesh(new THREE.SphereGeometry(0.15, 16, 12), sm);
    b2.position.y = 0.26;
    const b3 = new THREE.Mesh(new THREE.SphereGeometry(0.11, 16, 12), sm);
    b3.position.y = 0.47;
    const nose = new THREE.Mesh(new THREE.ConeGeometry(0.03, 0.14, 8), new THREE.MeshStandardMaterial({ color: 0xff8a2a, roughness: 0.6 }));
    nose.rotation.x = Math.PI / 2;
    nose.position.set(0, 0.47, 0.16);
    const hat = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.08, 0.14, 12), new THREE.MeshStandardMaterial({ color: 0x1a1a26, roughness: 0.7 }));
    hat.position.y = 0.6;
    snowman.add(b1, b2, b3, nose, hat);
    snowman.position.set(0.75, -0.78, 0.55);
    snowman.rotation.y = -0.5;
    this.globe.add(snowman);

    // Glass shell
    const glass = new THREE.Mesh(
      new THREE.SphereGeometry(2.08, 48, 36),
      new THREE.MeshPhysicalMaterial({
        color: 0xcfe6ff, roughness: 0.04, metalness: 0, transparent: true, opacity: 0.16,
        envMapIntensity: 2.2, depthWrite: false, clearcoat: 1, clearcoatRoughness: 0.05,
      }),
    );
    glass.position.y = 0.02;
    glass.renderOrder = 5;
    this.globe.add(glass);
    const rimRing = new THREE.Mesh(
      new THREE.TorusGeometry(2.09, 0.025, 8, 80),
      new THREE.MeshBasicMaterial({ color: 0xbfe0ff, transparent: true, opacity: 0.4 }),
    );
    rimRing.rotation.x = Math.PI * 0.32;
    rimRing.position.y = 0.02;
    this.globe.add(rimRing);

    // Snowflakes (CPU swirl inside the globe)
    this.flakeCount = Math.max(60, Math.round(460 * Math.min(1.3, this.ctx.quality.particleScale)));
    const n = this.flakeCount;
    this.flakePos = new Float32Array(n * 3);
    this.flakeR = new Float32Array(n);
    this.flakeA = new Float32Array(n);
    this.flakeY = new Float32Array(n);
    this.flakePhase = new Float32Array(n);
    for (let i = 0; i < n; i++) {
      this.flakeR[i] = Math.sqrt(this.rng()) * 0.95;
      this.flakeA[i] = this.rng() * Math.PI * 2;
      this.flakeY[i] = range(this.rng, -1.15, 1.55);
      this.flakePhase[i] = this.rng() * 6.28;
      this.writeFlake(i);
    }
    this.flakeGeo = new THREE.BufferGeometry();
    this.flakeGeo.setAttribute('position', new THREE.BufferAttribute(this.flakePos, 3));
    const flakeTex = this.track(makeGlowTexture(48, 2.4));
    const flakeMat = new THREE.PointsMaterial({
      color: 0xffffff, size: 0.085, map: flakeTex, transparent: true, opacity: 0.95,
      blending: THREE.AdditiveBlending, depthWrite: false, sizeAttenuation: true,
    });
    const flakes = new THREE.Points(this.flakeGeo, flakeMat);
    flakes.frustumCulled = false;
    flakes.renderOrder = 4;
    this.globe.add(flakes);

    // Warm fairy lights around the base
    const glowTex = this.track(makeGlowTexture(64, 2.0));
    for (let i = 0; i < 10; i++) {
      const a = (i / 10) * Math.PI * 2;
      const s = makeGlowSprite(glowTex, i % 2 === 0 ? 0xffc46a : 0xff8a8a, 0.42, 0.85);
      s.position.set(Math.cos(a) * 2.55, -2.05, Math.sin(a) * 2.55);
      s.userData.phase = i * 0.7;
      this.scene.add(s);
      this.sparkles.push(s);
    }
    // Outer room glow
    const backGlow = makeGlowSprite(glowTex, 0x4f7cff, 14, 0.16);
    backGlow.position.set(0, 0.5, -5);
    this.scene.add(backGlow);
  }

  private writeFlake(i: number): void {
    const y = this.flakeY[i];
    const maxR = Math.sqrt(Math.max(0.05, 1.95 * 1.95 - y * y * 1.15)) * this.flakeR[i];
    this.flakePos[i * 3] = Math.cos(this.flakeA[i]) * maxR;
    this.flakePos[i * 3 + 1] = y;
    this.flakePos[i * 3 + 2] = Math.sin(this.flakeA[i]) * maxR;
  }

  protected tick(input: ExperienceInput, dt: number): void {
    const m = this.motion;
    this.yaw += input.rotateDelta * 0.8;
    this.tilt += (input.active ? input.x * 0.12 : 0) - this.tilt * Math.min(1, dt * 3);
    this.shake = Math.max(0, this.shake - dt * 1.6);

    for (const ev of input.events) {
      if (ev.type === 'confirm' || ev.type === 'click') {
        this.shake = 1;
        this.ctx.audio.blip(760, 0.2, 'triangle', 0.05);
        this.ctx.audio.blip(520, 0.3, 'sine', 0.04);
      }
      if (ev.type === 'hold_release') {
        this.shake = Math.max(this.shake, 0.5 + 0.5 * (ev.charge ?? 0.5));
        this.ctx.audio.blip(880, 0.35, 'sine', 0.05);
      }
    }

    // Swirl builds up when the globe is shaken, when the palm is open, or when pinched
    let swirlTarget = 0.25;
    if (input.expand > 0.5) swirlTarget = 2.2;
    else if (input.contract > 0.5) swirlTarget = 0.9;
    else if (input.pinch > 0.5) swirlTarget = 1.6;
    swirlTarget += this.shake * 6;
    this.swirl += (swirlTarget - this.swirl) * Math.min(1, dt * 3);

    const n = this.flakeCount;
    const t = this.time;
    for (let i = 0; i < n; i++) {
      const r = this.flakeR[i];
      // Inner flakes orbit faster than outer ones
      const speed = (this.swirl * 1.8 + 0.15) / (0.35 + r * 1.4);
      this.flakeA[i] += speed * dt * m;
      let y = this.flakeY[i];
      const settle = input.contract > 0.5 ? 1.9 : input.expand > 0.5 ? -0.9 : 0.18;
      y -= settle * (0.55 + r * 0.6) * dt * (1 + this.shake * 2);
      y += Math.sin(t * 2.2 + this.flakePhase[i]) * 0.05 * dt;
      if (y < -1.18) y = 1.55;
      if (y > 1.6) y = -1.1;
      this.flakeY[i] = y;
      this.writeFlake(i);
    }
    this.flakeGeo.attributes.position.needsUpdate = true;

    // Globe transforms: shake jitter + tilt toward the hand
    this.globe.rotation.y = this.yaw + Math.sin(t * 0.22 * m) * 0.12;
    this.globe.rotation.z = this.tilt + Math.sin(t * 34) * 0.07 * this.shake;
    this.globe.rotation.x = Math.cos(t * 41) * 0.03 * this.shake;
    this.globe.position.x = Math.sin(t * 39) * 0.04 * this.shake;

    this.houseGlow.intensity = 3.5 + Math.sin(t * 5) * 0.8 + input.hold * 6;
    for (const s of this.sparkles) {
      const ph = s.userData.phase as number;
      (s.material as THREE.SpriteMaterial).opacity = 0.55 + Math.sin(t * 3 + ph) * 0.3;
    }

    const zoom = Math.max(0.6, Math.min(1.9, input.scale));
    this.camera.position.set(
      Math.sin(t * 0.07 * m) * 0.7 + (input.active ? input.x * 0.5 : 0),
      1.1 + (input.active ? input.y * 0.35 : 0),
      8.0 / zoom,
    );
    this.camera.lookAt(0, 0.6, 0);
    void clamp01;
  }
}

export default function create(ctx: ExperienceContext) {
  const xp = new SnowGlobe();
  xp.mount(ctx);
  return xp;
}
