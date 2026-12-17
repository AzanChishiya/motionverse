import {
  BaseExperience, THREE, makeGlowTexture, makeGlowSprite, seeded, range, clamp01,
  type ExperienceContext, type ExperienceInput,
} from './kit';

type Phase = 'alive' | 'burn' | 'rebirth';

interface Particle {
  kind: 0 | 1 | 2 | 3; // wing L, wing R, body, tail
  u: number;
  v: number;
  phase: number;
  spread: number;
}

class PhoenixRebirth extends BaseExperience {
  private bird = new THREE.Group();
  private birdPoints!: THREE.Points;
  private positions!: Float32Array;
  private particles: Particle[] = [];
  private emberPos!: Float32Array;
  private embers!: THREE.Points;
  private glow!: THREE.Sprite;
  private light!: THREE.PointLight;
  private phase: Phase = 'alive';
  private phaseTime = 0;
  private aliveFor = 0;
  private implode = 1;
  private energy = 0;
  private flash = 0;
  private flapBoost = 0;
  private rng = seeded('phoenix-rebirth');
  private hue = new THREE.Color();

  protected build(): void {
    this.setBackdrop('#0a0406', { color: '#100608', near: 16, far: 44 });
    this.setCamera([0, 0.6, 10.2], [0, 0.3, 0], 48);
    this.scene.add(new THREE.HemisphereLight(0xff8a4a, 0x1a0a10, 0.55));

    const tex = this.track(makeGlowTexture(64, 2.0));
    const total = this.count(880);
    const wingCount = Math.floor(total * 0.34);
    const bodyCount = Math.floor(total * 0.12);
    const tailCount = total - wingCount * 2 - bodyCount;

    this.positions = new Float32Array(total * 3);
    const colors = new Float32Array(total * 3);
    const sizes = new Float32Array(total);
    const tmp = new THREE.Color();

    const addParticle = (p: Particle, idx: number) => {
      this.particles.push(p);
      if (p.kind === 0 || p.kind === 1) {
        // wings: gold at the shoulder -> deep orange at the tip
        tmp.setHSL(0.11 - p.u * 0.075, 1, 0.62 - p.u * 0.14);
        sizes[idx] = 1.15 - p.u * 0.45;
      } else if (p.kind === 2) {
        tmp.setHSL(0.13 - Math.max(0, p.u) * 0.05, 1, 0.7 - Math.abs(p.v) * 0.15);
        sizes[idx] = 1.35;
      } else {
        tmp.setHSL(0.03 + p.u * 0.04, 1, 0.58 - p.u * 0.1);
        sizes[idx] = 1.0 - p.u * 0.4;
      }
      colors[idx * 3] = tmp.r;
      colors[idx * 3 + 1] = tmp.g;
      colors[idx * 3 + 2] = tmp.b;
    };

    let idx = 0;
    for (let i = 0; i < wingCount; i++) {
      addParticle({ kind: 0, u: Math.pow(this.rng(), 0.75) * 0.96 + 0.04, v: this.rng() * 2 - 1, phase: this.rng() * 6.28, spread: this.rng() }, idx++);
      addParticle({ kind: 1, u: Math.pow(this.rng(), 0.75) * 0.96 + 0.04, v: this.rng() * 2 - 1, phase: this.rng() * 6.28, spread: this.rng() }, idx++);
    }
    for (let i = 0; i < bodyCount; i++) {
      addParticle({ kind: 2, u: this.rng(), v: this.rng() * 2 - 1, phase: this.rng() * 6.28, spread: this.rng() }, idx++);
    }
    for (let i = 0; i < tailCount; i++) {
      addParticle({ kind: 3, u: this.rng(), v: this.rng() * 2 - 1, phase: this.rng() * 6.28, spread: this.rng() }, idx++);
    }

    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(this.positions, 3));
    geo.setAttribute('color', new THREE.BufferAttribute(colors, 3));
    geo.setAttribute('aSize', new THREE.BufferAttribute(sizes, 1));
    this.birdPoints = new THREE.Points(geo, new THREE.PointsMaterial({
      size: 0.22, map: tex, vertexColors: true, transparent: true, opacity: 0.95, depthWrite: false, blending: THREE.AdditiveBlending, sizeAttenuation: true,
    }));
    this.birdPoints.frustumCulled = false;
    this.bird.add(this.birdPoints);
    this.scene.add(this.bird);

    // Ember pillar below / behind the bird
    const emberCount = this.count(220);
    this.emberPos = new Float32Array(emberCount * 3);
    for (let i = 0; i < emberCount; i++) {
      this.emberPos[i * 3] = range(this.rng, -3.2, 3.2);
      this.emberPos[i * 3 + 1] = range(this.rng, -3.4, 4.5);
      this.emberPos[i * 3 + 2] = range(this.rng, -2.5, 0.5);
    }
    const eg = new THREE.BufferGeometry();
    eg.setAttribute('position', new THREE.BufferAttribute(this.emberPos, 3));
    this.embers = new THREE.Points(eg, new THREE.PointsMaterial({
      color: 0xff8a3c, size: 0.11, map: tex, transparent: true, opacity: 0.75, depthWrite: false, blending: THREE.AdditiveBlending,
    }));
    this.embers.frustumCulled = false;
    this.scene.add(this.embers);

    this.glow = makeGlowSprite(tex, 0xffa040, 6, 0.45);
    this.glow.position.set(0, 0.2, -1.2);
    this.scene.add(this.glow);
    this.light = new THREE.PointLight(0xff8a3c, 50, 20, 1.7);
    this.light.position.set(0, 0.6, 2);
    this.scene.add(this.light);

    // Stars
    const sg = new THREE.BufferGeometry();
    const sn = this.count(380);
    const sa = new Float32Array(sn * 3);
    for (let i = 0; i < sn; i++) {
      sa[i * 3] = range(this.rng, -22, 22);
      sa[i * 3 + 1] = range(this.rng, 2, 16);
      sa[i * 3 + 2] = range(this.rng, -24, -8);
    }
    sg.setAttribute('position', new THREE.BufferAttribute(sa, 3));
    this.scene.add(new THREE.Points(sg, new THREE.PointsMaterial({
      color: 0xffc8a0, size: 0.32, map: tex, transparent: true, opacity: 0.5, depthWrite: false, blending: THREE.AdditiveBlending,
    })));
  }

  private beginRebirth(): void {
    if (this.phase === 'alive') {
      this.phase = 'burn';
      this.phaseTime = 0;
      this.ctx.audio.thump(0.5);
      this.ctx.audio.blip(520, 0.5, 'triangle', 0.05);
    }
  }

  protected tick(input: ExperienceInput, dt: number): void {
    const m = this.motion;
    const target = input.expand - input.contract;
    this.energy += (target - this.energy) * Math.min(1, dt * 3);
    this.flash = Math.max(0, this.flash - dt * 1.4);
    this.flapBoost = Math.max(0, this.flapBoost - dt * 1.1);
    this.phaseTime += dt;
    this.aliveFor += dt;

    for (const ev of input.events) {
      if (ev.type === 'hold_release' || ev.type === 'confirm') this.beginRebirth();
    }
    if (this.phase === 'alive' && this.aliveFor > 26) this.beginRebirth();

    let implodeTarget = 1;
    if (this.phase === 'alive') {
      implodeTarget = 1;
    } else if (this.phase === 'burn') {
      implodeTarget = Math.max(0.04, 1 - this.phaseTime / 1.25);
      if (this.phaseTime > 1.25) {
        this.phase = 'rebirth';
        this.phaseTime = 0;
        this.flash = 1;
        this.ctx.audio.thump(0.9);
        this.ctx.audio.blip(880, 0.5, 'triangle', 0.06);
      }
    } else {
      const t = Math.min(1, this.phaseTime / 1.1);
      implodeTarget = 0.04 + (1 - Math.pow(1 - t, 3)) * 0.96 + Math.sin(t * Math.PI) * 0.35;
      if (this.phaseTime > 1.1) {
        this.phase = 'alive';
        this.aliveFor = 0;
        this.phaseTime = 0;
      }
    }
    this.implode += (implodeTarget - this.implode) * Math.min(1, dt * 9);

    const t = this.time;
    const wingSpan = (1 + Math.max(0, this.energy) * 0.35 + this.flash * 0.35) * (0.35 + 0.65 * this.implode);
    const flapSpeed = (4.2 + Math.max(0, this.energy) * 2.2 + this.flapBoost * 3 + this.flash * 3) * m;
    const flap = Math.sin(t * flapSpeed) * 0.85;
    const lift = 1 + Math.max(0, this.energy) * 0.35 - (input.contract > 0.5 ? 0.3 : 0) + this.flash * 0.4;
    const shrink = this.implode;
    const spin = this.phase === 'burn' ? this.phaseTime * 7.5 : this.phase === 'rebirth' ? this.phaseTime * 2.5 : 0;

    const pos = this.positions;
    for (let i = 0; i < this.particles.length; i++) {
      const p = this.particles[i];
      let x = 0, y = 0, z = 0;
      if (p.kind === 0 || p.kind === 1) {
        const side = p.kind === 0 ? -1 : 1;
        const span = p.u * wingSpan;
        x = side * (0.25 + span * 4.3);
        const chord = p.v * (0.55 + p.u * 1.0);
        z = chord - p.u * 0.35 + Math.sin(t * 2 + p.phase) * 0.05;
        y = 0.45 + Math.sin(p.u * 1.25) * 0.95
          + Math.sin(flap + p.u * 1.5) * (0.38 + p.u * 0.85) * lift
          + Math.sin(t * 3.5 + p.phase) * 0.05;
        x += Math.sin(t * 2.2 + p.phase) * 0.08 * p.u;
      } else if (p.kind === 2) {
        const u = p.u * 2 - 1;
        x = Math.sin(u * 2.4) * 0.16;
        y = -0.5 + p.u * 2.0 + Math.sin(flap * 0.5) * 0.1;
        z = 0.2 + p.v * (0.28 * (1 - Math.abs(u) * 0.55));
        // head crest
        if (p.u > 0.88) x += (p.v > 0 ? 1 : -1) * 0.15 * (p.u - 0.88) * 6;
      } else {
        const u = p.u;
        z = -0.35 - u * 2.2;
        x = Math.sin(u * 5.5 + p.phase) * (0.22 + u * 0.9) * (0.4 + 0.6 * shrink) + p.spread * 0.18;
        y = -0.35 - u * 2.5 + Math.sin(flap + u * 3.2 + p.phase) * 0.45 * (0.4 + 0.6 * shrink);
      }
      // Collapse toward the centre while burning
      const k = shrink;
      const ang = spin * (0.6 + p.spread * 0.6);
      const cs = Math.cos(ang), sn = Math.sin(ang);
      let px = x * k, py = y * k, pz = z * k;
      const rx = px * cs - pz * sn;
      const rz = px * sn + pz * cs;
      pos[i * 3] = rx;
      pos[i * 3 + 1] = py + Math.sin(t * 1.4) * 0.05;
      pos[i * 3 + 2] = rz;
    }
    (this.birdPoints.geometry.getAttribute('position') as THREE.BufferAttribute).needsUpdate = true;
    (this.birdPoints.material as THREE.PointsMaterial).size = 0.2 + this.flash * 0.12 + Math.max(0, this.energy) * 0.03;
    (this.birdPoints.material as THREE.PointsMaterial).opacity = this.phase === 'burn' ? 0.35 + this.implode * 0.6 : 0.95;

    // Bird position: hover, follow hand gently, rotate with the scene
    const tx = input.active ? input.x * 1.6 : 0;
    const ty = input.active ? input.y * 0.9 + 0.4 : 0.4 + Math.sin(t * 0.9 * m) * 0.25;
    this.bird.position.x += (tx - this.bird.position.x) * Math.min(1, dt * 2.2);
    this.bird.position.y += (ty - this.bird.position.y) * Math.min(1, dt * 2.2) - 0.05;
    this.bird.rotation.y += input.rotateDelta * 0.45 + (this.phase === 'burn' ? dt * 4 : 0);
    this.bird.rotation.z = Math.sin(t * 0.8 * m) * 0.06 + (this.phase === 'burn' ? Math.sin(t * 22) * 0.08 * this.implode : 0);

    // Embers
    const ep = this.emberPos;
    for (let i = 0; i < ep.length; i += 3) {
      ep[i + 1] += dt * (0.8 + Math.max(0, this.energy) * 1.6 + this.flash * 2.4) * (0.4 + 0.6 * m);
      ep[i] += Math.sin(t * 1.3 + i) * 0.2 * dt;
      if (ep[i + 1] > 5.2) {
        ep[i + 1] = -3.4;
        ep[i] = range(this.rng, -3.0, 3.0);
        ep[i + 2] = range(this.rng, -2.4, 0.5);
      }
    }
    (this.embers.geometry.getAttribute('position') as THREE.BufferAttribute).needsUpdate = true;
    (this.embers.material as THREE.PointsMaterial).opacity = 0.45 + Math.max(0, this.energy) * 0.35 + this.flash * 0.25;

    this.glow.position.set(this.bird.position.x, this.bird.position.y + 0.3, -1.2);
    this.glow.scale.setScalar(5.2 + this.flash * 6 + this.implode * 1.8 + Math.sin(t * 3) * 0.25 - (this.phase === 'burn' ? 4.2 * (1 - this.implode) : 0));
    (this.glow.material as THREE.SpriteMaterial).opacity = 0.3 + this.flash * 0.4 + (this.phase === 'burn' ? 0.25 * (1 - this.implode) : 0.15);
    this.hue.setHSL(0.07 + this.flash * 0.06, 0.95, 0.56);
    (this.glow.material as THREE.SpriteMaterial).color.copy(this.hue);
    this.light.position.set(this.bird.position.x, this.bird.position.y + 0.4, 2);
    this.light.intensity = 40 + Math.max(0, this.energy) * 45 + this.flash * 110;

    this.camera.position.x = Math.sin(t * 0.06 * m) * 0.6;
    this.camera.position.y = 0.6 + input.y * 0.35 * (input.active ? 0.4 : 0);
    this.camera.position.z = 10.2 / Math.max(0.62, Math.min(1.8, input.scale));
    this.camera.lookAt(0, 0.3, 0);
    void clamp01;
  }
}

export default function create(ctx: ExperienceContext) {
  const xp = new PhoenixRebirth();
  xp.mount(ctx);
  return xp;
}
