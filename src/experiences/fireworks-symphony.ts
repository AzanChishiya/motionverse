import {
  BaseExperience, THREE, applyGradientEnvironment, makeGlowTexture, makeGlowSprite, seeded, range, clamp01,
  type ExperienceContext, type ExperienceInput,
} from './kit';

const COLORS = [0xff4d6d, 0xffd166, 0x4dffb8, 0x4dc3ff, 0xb84dff, 0xff8a4d, 0xfff1a8, 0xff5ec4];

const VERT = /* glsl */ `
  attribute float aAlpha;
  attribute float aSize;
  attribute vec3 aColor;
  uniform float uSize;
  uniform float uDpr;
  varying vec3 vColor;
  varying float vAlpha;
  void main() {
    vec4 mv = modelViewMatrix * vec4(position, 1.0);
    gl_Position = projectionMatrix * mv;
    float dist = max(1.0, -mv.z);
    gl_PointSize = min(72.0, aSize * uSize * uDpr / dist);
    vColor = aColor;
    vAlpha = aAlpha;
  }
`;

const FRAG = /* glsl */ `
  uniform sampler2D uMap;
  varying vec3 vColor;
  varying float vAlpha;
  void main() {
    if (vAlpha <= 0.002) discard;
    vec4 tex = texture2D(uMap, gl_PointCoord);
    gl_FragColor = vec4(vColor * (0.65 + vAlpha * 0.9), tex.a * vAlpha);
  }
`;

interface Rocket {
  x: number; y: number; z: number;
  vx: number; vy: number; vz: number;
  fuse: number; g: number;
  color: number; power: number;
  slot: number;
}

class FireworksSymphony extends BaseExperience {
  private max = 0;
  private pos!: Float32Array;
  private vel!: Float32Array;
  private life!: Float32Array;
  private maxLife!: Float32Array;
  private alpha!: Float32Array;
  private size!: Float32Array;
  private colorAttr!: Float32Array;
  private geo!: THREE.BufferGeometry;
  private uniforms!: { uSize: { value: number }; uDpr: { value: number }; uMap: { value: THREE.Texture } };
  private cursor = 0;
  private rockets: Rocket[] = [];
  private pending: Array<{ delay: number; x: number; y: number; color: number; power: number }> = [];
  private nextLaunch = 0.25;
  private flashColor = new THREE.Color(0xffffff);
  private flashStrength = 0;
  private flashLight!: THREE.PointLight;
  private reticle!: THREE.Sprite;
  private rng = seeded('fireworks-symphony');

  protected build(): void {
    this.setBackdrop('#04071a', { color: '#050a1e', near: 22, far: 60 });
    this.setCamera([0, 1.0, 11.5], [0, 1.5, -2], 48);
    const env = applyGradientEnvironment(this.scene, '#1a2a5a', '#3a2a6a', '#050818');
    this.track(env);
    this.scene.add(new THREE.AmbientLight(0x36457a, 0.7));
    const moon = new THREE.DirectionalLight(0x8fa8ff, 0.55);
    moon.position.set(-4, 8, 4);
    this.scene.add(moon);
    this.flashLight = new THREE.PointLight(0xffffff, 0, 60, 1.4);
    this.flashLight.position.set(0, 4, 2);
    this.scene.add(this.flashLight);

    // Water
    const water = new THREE.Mesh(
      new THREE.PlaneGeometry(60, 40),
      new THREE.MeshStandardMaterial({ color: 0x0a1636, roughness: 0.16, metalness: 0.9, envMapIntensity: 1.5 }),
    );
    water.rotation.x = -Math.PI / 2;
    water.position.set(0, -2.2, -6);
    this.scene.add(water);

    // Skyline silhouettes with window lights
    const bMat = new THREE.MeshStandardMaterial({ color: 0x060a1c, roughness: 0.9 });
    for (let i = 0; i < 18; i++) {
      const w = range(this.rng, 0.7, 1.6);
      const h = range(this.rng, 0.8, 3.4);
      const b = new THREE.Mesh(new THREE.BoxGeometry(w, h, 1), bMat);
      b.position.set(-13 + i * 1.55 + range(this.rng, -0.4, 0.4), -2.2 + h / 2, -11 - this.rng() * 2);
      this.scene.add(b);
    }
    const glowTex = this.track(makeGlowTexture(64, 2.0));
    const winPos = new Float32Array(240 * 3);
    for (let i = 0; i < 240; i++) {
      winPos[i * 3] = range(this.rng, -12, 12);
      winPos[i * 3 + 1] = range(this.rng, -2.0, 0.9);
      winPos[i * 3 + 2] = -10.2;
    }
    const winGeo = new THREE.BufferGeometry();
    winGeo.setAttribute('position', new THREE.BufferAttribute(winPos, 3));
    const winPoints = new THREE.Points(winGeo, new THREE.PointsMaterial({
      color: 0xffc46a, size: 0.22, map: glowTex, transparent: true, opacity: 1,
      blending: THREE.AdditiveBlending, depthWrite: false, sizeAttenuation: true,
    }));
    this.scene.add(winPoints);

    // Warm city haze behind the skyline keeps the horizon readable between bursts.
    const haze = makeGlowSprite(glowTex, 0x8a5cff, 24, 0.26);
    haze.position.set(0, 1.2, -13);
    this.scene.add(haze);
    const hazeWarm = makeGlowSprite(glowTex, 0xff9a52, 14, 0.24);
    hazeWarm.position.set(0, -0.6, -9);
    this.scene.add(hazeWarm);

    // Stars
    const starPos = new Float32Array(this.count(360) * 3);
    for (let i = 0; i < starPos.length / 3; i++) {
      starPos[i * 3] = range(this.rng, -22, 22);
      starPos[i * 3 + 1] = range(this.rng, 2.5, 15);
      starPos[i * 3 + 2] = range(this.rng, -24, -8);
    }
    const starGeo = new THREE.BufferGeometry();
    starGeo.setAttribute('position', new THREE.BufferAttribute(starPos, 3));
    this.scene.add(new THREE.Points(starGeo, new THREE.PointsMaterial({
      color: 0xcfe0ff, size: 0.13, map: glowTex, transparent: true, opacity: 0.75,
      blending: THREE.AdditiveBlending, depthWrite: false, sizeAttenuation: true,
    })));

    // Particle pool
    this.max = Math.max(600, Math.min(4800, Math.round(3400 * Math.min(1.4, this.ctx.quality.particleScale))));
    const n = this.max;
    this.pos = new Float32Array(n * 3);
    this.vel = new Float32Array(n * 3);
    this.life = new Float32Array(n);
    this.maxLife = new Float32Array(n);
    this.alpha = new Float32Array(n);
    this.size = new Float32Array(n);
    this.colorAttr = new Float32Array(n * 3);
    this.geo = new THREE.BufferGeometry();
    this.geo.setAttribute('position', new THREE.BufferAttribute(this.pos, 3));
    this.geo.setAttribute('aAlpha', new THREE.BufferAttribute(this.alpha, 1));
    this.geo.setAttribute('aSize', new THREE.BufferAttribute(this.size, 1));
    this.geo.setAttribute('aColor', new THREE.BufferAttribute(this.colorAttr, 3));
    this.uniforms = {
      uSize: { value: 64 },
      uDpr: { value: typeof window !== 'undefined' ? Math.min(2, window.devicePixelRatio || 1) : 1 },
      uMap: { value: glowTex },
    };
    const mat = new THREE.ShaderMaterial({
      uniforms: this.uniforms, vertexShader: VERT, fragmentShader: FRAG,
      transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
    });
    const points = new THREE.Points(this.geo, mat);
    points.frustumCulled = false;
    this.scene.add(points);

    // Aim reticle
    this.reticle = makeGlowSprite(glowTex, 0xffd9a0, 0.6, 0.6);
    this.reticle.visible = false;
    this.scene.add(this.reticle);

    // Open with two bursts so the sky is already alive on the first frame.
    this.explode(-2.4, 3.9, -2.5, COLORS[1], 1.35);
    this.explode(2.8, 4.9, -3.5, COLORS[7], 1.25);
  }

  private alloc(color: number, size: number): number {
    for (let tries = 0; tries < this.max; tries++) {
      const i = this.cursor;
      this.cursor = (this.cursor + 1) % this.max;
      if (this.life[i] <= 0) {
        const c = new THREE.Color(color);
        this.colorAttr[i * 3] = c.r;
        this.colorAttr[i * 3 + 1] = c.g;
        this.colorAttr[i * 3 + 2] = c.b;
        this.size[i] = size;
        return i;
      }
    }
    return -1;
  }

  private launch(xTarget: number, yTarget: number, color: number, power: number): void {
    const startX = xTarget * 0.45 + range(this.rng, -0.8, 0.8);
    const startZ = range(this.rng, -3.5, -0.5);
    const g = 4.5;
    const rise = Math.max(1.4, yTarget + 2.0);
    const vy = Math.sqrt(2 * g * rise);
    const fuse = vy / g;
    const slot = this.alloc(0xfff0c8, 2.4);
    if (slot < 0) return;
    this.rockets.push({
      x: startX, y: -2.0, z: startZ,
      vx: (xTarget - startX) / fuse, vy, vz: 0,
      fuse, g, color, power, slot,
    });
    this.life[slot] = 10;
    this.maxLife[slot] = 10;
    this.ctx.audio.blip(620 + this.rng() * 200, 0.4, 'sawtooth', 0.018);
  }

  private explode(x: number, y: number, z: number, color: number, power: number): void {
    const ring = this.rng() > 0.45;
    const baseCount = Math.round(170 * power);
    const count = Math.max(18, Math.round(baseCount * Math.min(1.35, this.ctx.quality.particleScale)));
    const c = new THREE.Color(color);
    let spawned = 0;
    for (let i = 0; i < count; i++) {
      const slot = this.alloc(color, 1.15 + this.rng() * 1.0);
      if (slot < 0) break;
      let dx: number, dy: number, dz: number;
      if (ring) {
        const a = (i / count) * Math.PI * 2;
        const tilt = range(this.rng, -0.18, 0.18);
        dx = Math.cos(a); dz = Math.sin(a); dy = tilt;
      } else {
        const theta = this.rng() * Math.PI * 2;
        const phi = Math.acos(2 * this.rng() - 1);
        dx = Math.sin(phi) * Math.cos(theta); dy = Math.cos(phi); dz = Math.sin(phi) * Math.sin(theta);
      }
      const speed = (2.8 + this.rng() * 3.4) * (0.75 + power * 0.4);
      this.pos[slot * 3] = x; this.pos[slot * 3 + 1] = y; this.pos[slot * 3 + 2] = z;
      this.vel[slot * 3] = dx * speed;
      this.vel[slot * 3 + 1] = dy * speed;
      this.vel[slot * 3 + 2] = dz * speed * 0.6;
      const life = 1.1 + this.rng() * 1.2;
      this.life[slot] = life;
      this.maxLife[slot] = life;
      // slight hue variation per spark
      this.colorAttr[slot * 3] = clamp01(c.r + (this.rng() - 0.5) * 0.25);
      this.colorAttr[slot * 3 + 1] = clamp01(c.g + (this.rng() - 0.5) * 0.25);
      this.colorAttr[slot * 3 + 2] = clamp01(c.b + (this.rng() - 0.5) * 0.25);
      spawned++;
    }
    if (spawned === 0) return;
    this.flashColor.setHex(color);
    this.flashStrength = Math.min(1.5, 0.5 + power * 0.5);
    this.ctx.audio.thump(Math.min(1, 0.4 + power * 0.4));
    this.ctx.audio.blip(180 + this.rng() * 160, 0.5, 'triangle', 0.03);
  }

  private launchFinale(charge: number): void {
    const n = 5 + Math.round(charge * 3);
    for (let i = 0; i < n; i++) {
      this.pending.push({
        delay: i * 0.11,
        x: range(this.rng, -6, 6),
        y: range(this.rng, 2.8, 5.6),
        color: COLORS[Math.floor(this.rng() * COLORS.length)],
        power: range(this.rng, 1.2, 1.75),
      });
    }
  }

  protected tick(input: ExperienceInput, dt: number): void {
    const m = this.motion;
    // Auto show
    this.nextLaunch -= dt;
    if (this.nextLaunch <= 0) {
      this.nextLaunch = range(this.rng, 0.55, 1.0);
      const col = COLORS[Math.floor(this.rng() * COLORS.length)];
      this.launch(range(this.rng, -6.5, 6.5), range(this.rng, 1.8, 4.8), col, 1);
    }
    for (let i = this.pending.length - 1; i >= 0; i--) {
      const p = this.pending[i];
      p.delay -= dt;
      if (p.delay <= 0) {
        this.launch(p.x, p.y, p.color, p.power);
        this.pending.splice(i, 1);
      }
    }

    for (const ev of input.events) {
      const ex = ev.x ?? input.x;
      const ey = ev.y ?? input.y;
      if (ev.type === 'confirm') {
        this.launch(ex * 6.5, ey * 3.6 + 2.8, COLORS[Math.floor(this.rng() * COLORS.length)], 1.5);
      }
      if (ev.type === 'click') {
        this.launch(ex * 6.5, ey * 3.4 + 2.4, COLORS[Math.floor(this.rng() * COLORS.length)], 1.25);
      }
      if (ev.type === 'hold_release') {
        this.launchFinale(ev.charge ?? 0.6);
      }
      if (ev.type === 'gesture_start' && ev.gesture === 'open_palm') {
        // Palm burst: detonate everything in flight right away
        for (const r of this.rockets) if (r.fuse > 0.08) r.fuse = 0.02;
      }
    }

    // Rockets
    for (let i = this.rockets.length - 1; i >= 0; i--) {
      const r = this.rockets[i];
      r.vy -= r.g * dt;
      r.x += r.vx * dt; r.y += r.vy * dt; r.z += r.vz * dt;
      r.fuse -= dt;
      if (r.slot >= 0) {
        this.life[r.slot] = 5;
        this.maxLife[r.slot] = 5;
        this.pos[r.slot * 3] = r.x;
        this.pos[r.slot * 3 + 1] = r.y;
        this.pos[r.slot * 3 + 2] = r.z;
      }
      if (r.fuse <= 0) {
        if (r.slot >= 0) this.life[r.slot] = 0;
        this.explode(r.x, r.y, r.z, r.color, r.power);
        this.rockets.splice(i, 1);
      }
    }

    // Particles
    const drag = Math.max(0, 1 - 1.25 * dt);
    const t = this.time;
    for (let i = 0; i < this.max; i++) {
      if (this.life[i] <= 0) {
        if (this.alpha[i] !== 0) this.alpha[i] = 0;
        continue;
      }
      if (this.life[i] > 6) continue; // rocket slot, driven by its rocket
      this.life[i] -= dt;
      const k = i * 3;
      this.vel[k] *= drag;
      this.vel[k + 1] = this.vel[k + 1] * drag - 2.6 * dt;
      this.vel[k + 2] *= drag;
      this.pos[k] += this.vel[k] * dt;
      this.pos[k + 1] += this.vel[k + 1] * dt;
      this.pos[k + 2] += this.vel[k + 2] * dt;
      if (this.life[i] <= 0) {
        this.alpha[i] = 0;
      } else {
        const n = this.life[i] / this.maxLife[i];
        const twinkle = 0.72 + 0.28 * Math.sin(t * 26 + i * 1.37);
        this.alpha[i] = clamp01(n * 1.4) * twinkle;
      }
    }
    (this.geo.attributes.position as THREE.BufferAttribute).needsUpdate = true;
    (this.geo.attributes.aAlpha as THREE.BufferAttribute).needsUpdate = true;
    (this.geo.attributes.aSize as THREE.BufferAttribute).needsUpdate = true;
    (this.geo.attributes.aColor as THREE.BufferAttribute).needsUpdate = true;

    // Explosion flash light fades out
    this.flashStrength = Math.max(0, this.flashStrength - dt * 3.2);
    this.flashLight.color.copy(this.flashColor);
    this.flashLight.intensity = this.flashStrength * 420;

    // Aim reticle while holding a charge
    const aiming = input.active && input.hold > 0.04;
    this.reticle.visible = aiming;
    if (aiming) {
      this.reticle.position.set(input.x * 6.5, input.y * 3.6 + 2.8, -2);
      this.reticle.scale.setScalar(0.5 + input.hold * 1.6 + Math.sin(t * 9) * 0.08);
      (this.reticle.material as THREE.SpriteMaterial).opacity = 0.35 + input.hold * 0.5;
    }

    // Water shimmer and camera
    this.camera.position.set(
      Math.sin(t * 0.06 * m) * 1.0 + (input.active ? input.x * 0.6 : 0),
      1.0 + (input.active ? input.y * 0.45 : 0),
      11.5 / Math.max(0.62, Math.min(1.9, input.scale)),
    );
    this.camera.lookAt(0, 1.5, -2);
  }
}

export default function create(ctx: ExperienceContext) {
  const xp = new FireworksSymphony();
  xp.mount(ctx);
  return xp;
}
