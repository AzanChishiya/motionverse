import {
  BaseExperience, THREE, makeGlowTexture, makeGlowSprite, seeded, range, clamp01,
  type ExperienceContext, type ExperienceInput,
} from './kit';

const METEORS = 34;
const TRAIL = 18;
const STREAK_VERTEX = /* glsl */ `
  attribute float aAlpha;
  attribute float aSize;
  attribute vec3 aColor;
  uniform float uSize;
  uniform float uDpr;
  varying float vAlpha;
  varying vec3 vColor;
  void main() {
    vec4 mv = modelViewMatrix * vec4(position, 1.0);
    gl_Position = projectionMatrix * mv;
    gl_PointSize = aSize * uSize * uDpr / max(1.0, -mv.z);
    vAlpha = aAlpha;
    vColor = aColor;
  }
`;
const STREAK_FRAGMENT = /* glsl */ `
  uniform sampler2D uMap;
  varying float vAlpha;
  varying vec3 vColor;
  void main() {
    vec4 tex = texture2D(uMap, gl_PointCoord);
    float a = tex.a * vAlpha;
    if (a < 0.01) discard;
    gl_FragColor = vec4(vColor, a);
  }
`;

interface Meteor {
  active: boolean;
  pos: THREE.Vector3;
  vel: THREE.Vector3;
  color: THREE.Color;
  life: number;
  size: number;
}

class MeteorShower extends BaseExperience {
  private meteors: Meteor[] = [];
  private points!: THREE.Points;
  private positions!: Float32Array;
  private alphas!: Float32Array;
  private colors!: Float32Array;
  private spawnTimer = 0;
  private shower = 0;
  private energy = 0;
  private rng = seeded('meteor-shower');
  private palette = [new THREE.Color(0xfff1d0), new THREE.Color(0xffb86b), new THREE.Color(0x8fd4ff), new THREE.Color(0xff8fd0)];

  protected build(): void {
    this.setBackdrop('#03050f', { color: '#040612', near: 20, far: 60 });
    this.setCamera([0, 1.6, 10], [0, 2.2, -6], 52);

    // Stars
    const tex = this.track(makeGlowTexture(64, 2.2));
    const starGeo = new THREE.BufferGeometry();
    this.scene.add(new THREE.AmbientLight(0x283a66, 0.9));
    const moonlight = new THREE.DirectionalLight(0x9fb6ff, 1.1);
    moonlight.position.set(-9, 7.5, -20);
    this.scene.add(moonlight);
    const n = this.count(720);
    const starPos = new Float32Array(n * 3);
    for (let i = 0; i < n; i++) {
      starPos[i * 3] = range(this.rng, -22, 22);
      starPos[i * 3 + 1] = range(this.rng, 1, 16);
      starPos[i * 3 + 2] = range(this.rng, -28, -12);
    }
    starGeo.setAttribute('position', new THREE.BufferAttribute(starPos, 3));
    this.scene.add(new THREE.Points(starGeo, new THREE.PointsMaterial({
      color: 0xd8e6ff, size: 0.55, map: tex, transparent: true, opacity: 0.95, depthWrite: false, blending: THREE.AdditiveBlending,
    })));

    // Horizon mountains
    const hillMat = new THREE.MeshStandardMaterial({ color: 0x16243f, roughness: 1, flatShading: true });
    for (let i = 0; i < 9; i++) {
      const h = range(this.rng, 1.4, 3.6);
      const m = new THREE.Mesh(new THREE.ConeGeometry(range(this.rng, 2, 4), h, 5), hillMat);
      m.position.set(range(this.rng, -16, 16), h / 2 - 3.2, -11);
      this.scene.add(m);
    }
    const ground = new THREE.Mesh(
      new THREE.PlaneGeometry(60, 30),
      new THREE.MeshStandardMaterial({ color: 0x0c1426, roughness: 1 }),
    );
    ground.rotation.x = -Math.PI / 2;
    ground.position.set(0, -3.3, -10);
    this.scene.add(ground);

    const moon = new THREE.Mesh(
      new THREE.SphereGeometry(1.1, 24, 16),
      new THREE.MeshBasicMaterial({ color: 0xe8eefc }),
    );
    moon.position.set(-9, 7.5, -20);
    this.scene.add(moon);
    const moonGlow = makeGlowSprite(tex, 0xbfd4ff, 8.5, 0.55);
    moonGlow.position.set(-9, 7.5, -21);
    this.scene.add(moonGlow);

    // Streak particle system: each meteor is a chain of TRAIL points
    const total = METEORS * TRAIL;
    this.positions = new Float32Array(total * 3);
    this.alphas = new Float32Array(total);
    const sizes = new Float32Array(total);
    this.colors = new Float32Array(total * 3);
    for (let m = 0; m < METEORS; m++) {
      for (let j = 0; j < TRAIL; j++) {
        const idx = m * TRAIL + j;
        sizes[idx] = 1 - (j / TRAIL) * 0.45;
        this.positions[idx * 3 + 2] = -99;
      }
      this.meteors.push({
        active: false,
        pos: new THREE.Vector3(),
        vel: new THREE.Vector3(),
        color: this.palette[0],
        life: 0,
        size: 1,
      });
    }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(this.positions, 3));
    geo.setAttribute('aAlpha', new THREE.BufferAttribute(this.alphas, 1));
    geo.setAttribute('aSize', new THREE.BufferAttribute(sizes, 1));
    geo.setAttribute('aColor', new THREE.BufferAttribute(this.colors, 3));
    const mat = new THREE.ShaderMaterial({
      uniforms: {
        uMap: { value: tex },
        uSize: { value: 120 },
        uDpr: { value: typeof window !== 'undefined' ? Math.min(2, window.devicePixelRatio || 1) : 1 },
      },
      vertexShader: STREAK_VERTEX,
      fragmentShader: STREAK_FRAGMENT,
      transparent: true,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
    });
    this.points = new THREE.Points(geo, mat);
    this.points.frustumCulled = false;
    this.scene.add(this.points);
    // Start with two meteors already in the sky (upper-left quadrant, moving into view).
    for (const mm of this.meteors.slice(0, 2)) {
      const i = this.meteors.indexOf(mm);
      mm.active = true;
      mm.pos.set(4 + i * 4, 8.5 - i * 1.5, -4 - i * 2);
      mm.vel.set(-4.2 - i, -8.2 - i, 0.4);
      mm.color = this.palette[i + 1];
      mm.life = 2.0;
      mm.size = 1.6 - i * 0.2;
    }
  }

  private spawn(x?: number, y?: number, z?: number, big = false): void {
    const m = this.meteors.find((mm) => !mm.active);
    if (!m) return;
    m.active = true;
    if (x !== undefined && y !== undefined) {
      const a = this.rng() * Math.PI * 2;
      const speed = range(this.rng, 4, 9) * (big ? 1.4 : 1);
      m.pos.set(x, y, z ?? -2);
      m.vel.set(Math.cos(a) * speed, Math.sin(a) * speed + (big ? 1.5 : 0), range(this.rng, -2, 1));
    } else {
      m.pos.set(range(this.rng, -12, 12), range(this.rng, 8, 13), range(this.rng, -10, 2));
      m.vel.set(-range(this.rng, 2, 6), -range(this.rng, 7, 12), range(this.rng, -1, 2));
    }
    m.color = this.palette[Math.floor(this.rng() * this.palette.length)];
    m.life = big ? 2.6 : range(this.rng, 1.6, 2.4);
    m.size = big ? 2.2 : range(this.rng, 1.2, 1.7);
  }

  protected tick(input: ExperienceInput, dt: number): void {
    const m = this.motion;
    const target = input.expand - input.contract;
    this.energy += (target - this.energy) * Math.min(1, dt * 3);
    this.shower = Math.max(0, this.shower - dt);

    // Ambient meteor spawns
    this.spawnTimer -= dt;
    if (this.spawnTimer <= 0) {
      this.spawnTimer = range(this.rng, 0.28, 0.7) * (this.shower > 0 ? 0.3 : 1);
      this.spawn();
    }
    if (this.shower > 0 && Math.random() < dt * 8) this.spawn();
    if (input.expand > 0.5 && Math.random() < dt * 5) this.spawn(undefined, undefined, undefined, true);

    const wx = input.x * 6;
    const wy = 2.4 + input.y * 2.6;

    // Finger points spawn bursts at the hand position; pinch pulls meteors toward the hand
    for (const ev of input.events) {
      if (ev.type === 'point_start' || ev.type === 'click') {
        for (let i = 0; i < 3; i++) this.spawn(wx, wy, -1.5, true);
        this.ctx.audio.blip(760, 0.16, 'triangle', 0.05);
      }
      if (ev.type === 'hold_release') {
        for (let i = 0; i < 6; i++) this.spawn(wx, wy, -1.5, true);
        this.shower = 1.5;
        this.ctx.audio.thump(0.6);
      }
      if (ev.type === 'confirm') {
        this.shower = 2;
        this.ctx.audio.blip(920, 0.3, 'sine', 0.06);
      }
    }

    const grav = 2.4;
    for (let mIdx = 0; mIdx < this.meteors.length; mIdx++) {
      const meteor = this.meteors[mIdx];
      if (meteor.active) {
        if (input.active && input.pinch > 0.5) {
          const dx = wx - meteor.pos.x;
          const dy = wy - meteor.pos.y;
          const dz = -1 - meteor.pos.z;
          const d = Math.hypot(dx, dy, dz) + 0.5;
          meteor.vel.x += (dx / d) * 9 * dt;
          meteor.vel.y += (dy / d) * 9 * dt;
          meteor.vel.z += (dz / d) * 9 * dt;
        }
        meteor.pos.x += meteor.vel.x * dt;
        meteor.pos.y += meteor.vel.y * dt - grav * dt * dt * 8;
        meteor.pos.z += meteor.vel.z * dt;
        meteor.life -= dt;
        if (meteor.life <= 0 || meteor.pos.y < -5) meteor.active = false;
      }

      // Write trail points
      for (let j = 0; j < TRAIL; j++) {
        const idx = mIdx * TRAIL + j;
        if (!meteor.active) {
          this.alphas[idx] = 0;
          continue;
        }
        const back = j * 0.032;
        this.positions[idx * 3] = meteor.pos.x - meteor.vel.x * back;
        this.positions[idx * 3 + 1] = meteor.pos.y - meteor.vel.y * back;
        this.positions[idx * 3 + 2] = meteor.pos.z - meteor.vel.z * back;
        this.alphas[idx] = Math.pow(1 - j / TRAIL, 1.1) * clamp01(meteor.life * 2) * meteor.size;
        this.colors[idx * 3] = meteor.color.r;
        this.colors[idx * 3 + 1] = meteor.color.g;
        this.colors[idx * 3 + 2] = meteor.color.b;
      }
    }
    const geo = this.points.geometry;
    (geo.getAttribute('position') as THREE.BufferAttribute).needsUpdate = true;
    (geo.getAttribute('aAlpha') as THREE.BufferAttribute).needsUpdate = true;
    (geo.getAttribute('aColor') as THREE.BufferAttribute).needsUpdate = true;

    this.camera.position.x = input.x * 0.6 * (input.active ? 0.5 : 0) + Math.sin(this.time * 0.08 * m) * 0.4;
    this.camera.position.y = 1.6 + input.y * 0.4 * (input.active ? 0.5 : 0);
    this.camera.lookAt(0, 2.4, -6);
    this.camera.rotation.z += input.rotateDelta * 0.15;
  }
}

export default function create(ctx: ExperienceContext) {
  const xp = new MeteorShower();
  xp.mount(ctx);
  return xp;
}
