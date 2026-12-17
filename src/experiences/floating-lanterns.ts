import {
  BaseExperience, THREE, makeGlowTexture, makeGlowSprite, seeded, range, clamp01,
  type ExperienceContext, type ExperienceInput,
} from './kit';

interface Lantern {
  group: THREE.Group;
  bodyMat: THREE.MeshStandardMaterial;
  glow: THREE.Sprite;
  x: number;
  z: number;
  y: number;
  speed: number;
  phase: number;
  sway: number;
  hue: number;
  size: number;
}

class FloatingLanterns extends BaseExperience {
  private lanterns: Lantern[] = [];
  private world = new THREE.Group();
  private energy = 0;
  private flash = 0;
  private grabbed = -1;
  private rng = seeded('floating-lanterns');

  protected build(): void {
    this.setBackdrop('#070a1a', { color: '#0a1024', near: 12, far: 40 });
    this.setCamera([0, 1.4, 9.6], [0, 1.0, 0], 48);

    // Water plane with a dim metallic sheen
    const water = new THREE.Mesh(
      new THREE.PlaneGeometry(34, 30),
      new THREE.MeshStandardMaterial({ color: 0x0a1830, roughness: 0.25, metalness: 0.75, envMapIntensity: 0.6 }),
    );
    water.rotation.x = -Math.PI / 2;
    water.position.y = -3.0;
    this.world.add(water);
    this.world.add(new THREE.HemisphereLight(0x36457a, 0x0a0d18, 0.55));
    const moonLight = new THREE.DirectionalLight(0xbfd0ff, 1.2);
    moonLight.position.set(-4, 8, 4);
    this.world.add(moonLight);

    const tex = this.track(makeGlowTexture(64, 2.0));
    const count = Math.max(14, Math.round(30 * Math.min(1.25, this.ctx.quality.particleScale + 0.35)));
    for (let i = 0; i < count; i++) {
      const group = new THREE.Group();
      const hue = 0.05 + this.rng() * 0.09;
      const size = range(this.rng, 0.8, 1.25);
      const color = new THREE.Color().setHSL(hue, 0.95, 0.55);
      const bodyMat = new THREE.MeshStandardMaterial({
        color, emissive: color, emissiveIntensity: 1.5, roughness: 0.85, transparent: true, opacity: 0.94,
      });
      const body = new THREE.Mesh(new THREE.SphereGeometry(0.3, 14, 10), bodyMat);
      body.scale.set(0.92, 1.22, 0.92);
      group.add(body);
      const rimMat = new THREE.MeshStandardMaterial({ color: 0x2a1508, roughness: 0.7 });
      const top = new THREE.Mesh(new THREE.CylinderGeometry(0.17, 0.21, 0.07, 10), rimMat);
      top.position.y = 0.33;
      const bottom = new THREE.Mesh(new THREE.CylinderGeometry(0.2, 0.16, 0.06, 10), rimMat);
      bottom.position.y = -0.34;
      group.add(top, bottom);
      const glow = makeGlowSprite(tex, color, 1.8, 0.55);
      group.add(glow);
      group.scale.setScalar(size);
      const x = range(this.rng, -5.2, 5.2);
      const z = range(this.rng, -5.2, 2.2);
      const y = range(this.rng, -2.4, 5.4);
      group.position.set(x, y, z);
      this.world.add(group);
      this.lanterns.push({
        group, bodyMat, glow, x, z, y, speed: range(this.rng, 0.18, 0.5), phase: this.rng() * 6.28,
        sway: range(this.rng, 0.25, 0.7), hue, size,
      });
    }

    // Moon + stars
    const moon = makeGlowSprite(tex, 0xdfe8ff, 7, 0.8);
    moon.position.set(-7, 6, -14);
    this.world.add(moon);
    const moonDisc = new THREE.Mesh(new THREE.SphereGeometry(1.0, 24, 16), new THREE.MeshBasicMaterial({ color: 0xe8eeff }));
    moonDisc.position.set(-7, 6, -15);
    this.world.add(moonDisc);

    const starGeo = new THREE.BufferGeometry();
    const n = this.count(420);
    const arr = new Float32Array(n * 3);
    for (let i = 0; i < n; i++) {
      arr[i * 3] = range(this.rng, -24, 24);
      arr[i * 3 + 1] = range(this.rng, 1, 16);
      arr[i * 3 + 2] = range(this.rng, -24, -10);
    }
    starGeo.setAttribute('position', new THREE.BufferAttribute(arr, 3));
    this.world.add(new THREE.Points(starGeo, new THREE.PointsMaterial({
      color: 0xcfe0ff, size: 0.3, map: tex, transparent: true, opacity: 0.75, depthWrite: false, blending: THREE.AdditiveBlending,
    })));

    // Distant silhouettes
    const hillMat = new THREE.MeshBasicMaterial({ color: 0x0d1730 });
    for (let i = 0; i < 7; i++) {
      const hill = new THREE.Mesh(new THREE.ConeGeometry(range(this.rng, 2, 4), range(this.rng, 1.5, 3.4), 5), hillMat);
      hill.position.set(range(this.rng, -18, 18), range(this.rng, -2.2, -1.2), -14);
      this.world.add(hill);
    }
    this.scene.add(this.world);
  }

  protected tick(input: ExperienceInput, dt: number): void {
    const m = this.motion;
    const target = input.expand - input.contract;
    this.energy += (target - this.energy) * Math.min(1, dt * 3);
    this.flash = Math.max(0, this.flash - dt * 1.3);
    this.world.rotation.y += input.rotateDelta * 0.5;

    const px = input.x * 4.6;
    const py = 1.4 + input.y * 2.6;

    // Pinch grabs the closest lantern
    if (input.pinch > 0.5 && input.active) {
      if (this.grabbed < 0) {
        let best = 2.0;
        this.lanterns.forEach((l, i) => {
          const d = Math.hypot(l.group.position.x - px, l.group.position.y - py);
          if (d < best) { best = d; this.grabbed = i; }
        });
        if (this.grabbed >= 0) this.ctx.audio.blip(620, 0.12, 'sine', 0.05);
      }
    } else {
      this.grabbed = -1;
    }

    const release = Math.max(0, ...input.events.filter((e) => e.type === 'hold_release').map((e) => e.charge ?? 0));
    if (release > 0) {
      this.flash = release;
      this.ctx.audio.thump(0.4);
      this.ctx.audio.blip(760, 0.4, 'triangle', 0.05);
    }
    if (input.events.some((e) => e.type === 'confirm')) {
      this.flash = Math.max(this.flash, 0.6);
    }

    const liftMul = 1 + Math.max(0, this.energy) * 2.4 + this.flash * 1.5 + (input.contract > 0.5 ? -0.6 : 0);
    for (let i = 0; i < this.lanterns.length; i++) {
      const l = this.lanterns[i];
      const g = l.group;
      const t = this.time * m;
      if (i === this.grabbed) {
        g.position.x += (px - g.position.x) * Math.min(1, dt * 8);
        g.position.y += (py - g.position.y) * Math.min(1, dt * 8);
        g.position.z += (1.2 - g.position.z) * Math.min(1, dt * 3);
      } else {
        g.position.y += l.speed * liftMul * dt * (0.35 + 0.65 * m);
        if (g.position.y > 6.2) {
          g.position.y = -2.6;
          g.position.x = range(this.rng, -5.2, 5.2);
          g.position.z = range(this.rng, -5.2, 2.2);
        }
        g.position.x += Math.sin(t * 0.5 + l.phase) * l.sway * dt * 0.35 + (input.active ? input.x * 0.4 * dt : 0);
        g.position.z += Math.cos(t * 0.4 + l.phase) * l.sway * dt * 0.22;
      }
      const glow = 1.1 + Math.sin(t * 2.2 + l.phase) * 0.25 + Math.max(0, this.energy) * 0.7 + this.flash * 0.9;
      l.bodyMat.emissiveIntensity = glow;
      l.bodyMat.emissive.setHSL(l.hue + Math.max(0, this.energy) * 0.03, 0.95, 0.55);
      l.glow.scale.setScalar((1.7 + Math.max(0, this.energy) * 0.8 + this.flash * 1.2) * l.size);
      (l.glow.material as THREE.SpriteMaterial).opacity = 0.45 + this.flash * 0.25;
      g.rotation.y = Math.sin(t * 0.6 + l.phase) * 0.25;
      g.rotation.z = Math.sin(t * 0.8 + l.phase) * 0.05;
    }

    this.camera.position.x = -input.x * 0.5 * (input.active ? 0.4 : 0) + Math.sin(this.time * 0.07 * m) * 0.5;
    this.camera.position.y = 1.4 + input.y * 0.5 * (input.active ? 0.4 : 0);
    this.camera.position.z = 9.6 / Math.max(0.62, Math.min(1.8, input.scale));
    this.camera.lookAt(0, 1.0 + Math.max(0, this.energy) * 0.4, 0);
    void clamp01;
  }
}

export default function create(ctx: ExperienceContext) {
  const xp = new FloatingLanterns();
  xp.mount(ctx);
  return xp;
}
