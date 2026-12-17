import {
  BaseExperience, THREE, makeGlowTexture, makeGlowSprite, seeded, range, clamp01,
  type ExperienceContext, type ExperienceInput,
} from './kit';

interface Planet {
  pivot: THREE.Group;
  mesh: THREE.Mesh;
  ring: THREE.Mesh;
  dist: number;
  speed: number;
  phase: number;
  color: number;
  radius: number;
  baseEmissive: number;
  moonPivot?: THREE.Group;
}

const PLANETS = [
  { radius: 0.085, dist: 1.95, color: 0xb8b0a4, speed: 2.1, phase: 0.4 },
  { radius: 0.14, dist: 2.55, color: 0xe8b56a, speed: 1.5, phase: 2.2 },
  { radius: 0.155, dist: 3.2, color: 0x3b82c4, speed: 1.15, phase: 4.1 },
  { radius: 0.115, dist: 3.85, color: 0xc8553a, speed: 0.9, phase: 1.2 },
  { radius: 0.34, dist: 4.75, color: 0xd9a066, speed: 0.55, phase: 5.0 },
  { radius: 0.28, dist: 5.65, color: 0xe6cf9a, speed: 0.42, phase: 3.3 },
  { radius: 0.2, dist: 6.4, color: 0x8fd4dc, speed: 0.32, phase: 0.2 },
  { radius: 0.195, dist: 7.1, color: 0x4a62d8, speed: 0.25, phase: 2.8 },
];

class SolarSystem extends BaseExperience {
  private system = new THREE.Group();
  private planets: Planet[] = [];
  private sun!: THREE.Mesh;
  private sunGlow!: THREE.Sprite;
  private elapsed = 0;
  private timeScale = 1;
  private zoom = 1;
  private rng = seeded('solar-system');

  protected build(): void {
    this.setBackdrop('#02040c', { color: '#02040c', near: 30, far: 70 });
    this.setCamera([0, 5.4, 12.5], [0, 0, 0], 48);
    this.scene.add(new THREE.AmbientLight(0x8899bb, 0.35));

    // Sun
    this.sun = new THREE.Mesh(
      new THREE.SphereGeometry(1.05, 32, 24),
      new THREE.MeshBasicMaterial({ color: 0xffcf6b }),
    );
    this.system.add(this.sun);
    const sunLight = new THREE.PointLight(0xffe0a8, 320, 60, 1.6);
    this.system.add(sunLight);
    const tex = this.track(makeGlowTexture(64, 2.0));
    this.sunGlow = makeGlowSprite(tex, 0xffb347, 7.5, 0.75);
    this.system.add(this.sunGlow);
    const sunCorona = makeGlowSprite(tex, 0xfff1c2, 3.4, 0.9);
    this.system.add(sunCorona);

    // Orbit guides + planets
    for (let i = 0; i < PLANETS.length; i++) {
      const spec = PLANETS[i];
      const guide = new THREE.Mesh(
        new THREE.RingGeometry(spec.dist - 0.012, spec.dist + 0.012, 120),
        new THREE.MeshBasicMaterial({ color: 0x9fb8ff, transparent: true, opacity: 0.16, side: THREE.DoubleSide, depthWrite: false }),
      );
      guide.rotation.x = -Math.PI / 2;
      this.system.add(guide);

      // Pivot rotates around Y; tilt gives each orbit a small inclination
      const pivot = new THREE.Group();
      pivot.rotation.x = range(this.rng, -0.06, 0.06);
      pivot.rotation.z = range(this.rng, -0.05, 0.05);
      const color = new THREE.Color(spec.color);
      const mat = new THREE.MeshStandardMaterial({
        color: spec.color, roughness: 0.75, metalness: 0.15, emissive: color, emissiveIntensity: 0.16,
      });
      const mesh = new THREE.Mesh(new THREE.SphereGeometry(spec.radius, 20, 16), mat);
      mesh.position.x = spec.dist;
      pivot.add(mesh);

      // Saturn-like rings for the 6th planet
      let ring: THREE.Mesh = new THREE.Mesh();
      if (i === 5) {
        ring = new THREE.Mesh(
          new THREE.TorusGeometry(spec.radius * 1.75, 0.035, 6, 48),
          new THREE.MeshBasicMaterial({ color: 0xf2dca8, transparent: true, opacity: 0.75 }),
        );
        ring.rotation.x = Math.PI / 2 - 0.35;
        mesh.add(ring);
      }
      if (i === 2) {
        const moonPivot = new THREE.Group();
        const moon = new THREE.Mesh(
          new THREE.SphereGeometry(0.045, 10, 8),
          new THREE.MeshStandardMaterial({ color: 0xd8d8d8, roughness: 0.9 }),
        );
        moon.position.x = 0.32;
        moonPivot.add(moon);
        mesh.add(moonPivot);
        this.planets.push({
          pivot, mesh, ring, dist: spec.dist, speed: spec.speed, phase: spec.phase, color: spec.color,
          radius: spec.radius, baseEmissive: 0.16, moonPivot,
        });
      } else {
        this.planets.push({
          pivot, mesh, ring, dist: spec.dist, speed: spec.speed, phase: spec.phase, color: spec.color,
          radius: spec.radius, baseEmissive: 0.16,
        });
      }
      this.system.add(pivot);
    }

    // Stars
    const starGeo = new THREE.BufferGeometry();
    const starCount = this.count(700);
    const starPos = new Float32Array(starCount * 3);
    for (let i = 0; i < starCount; i++) {
      const th = range(this.rng, 0, Math.PI * 2);
      const ph = range(this.rng, 0.15, 1.5);
      const r = range(this.rng, 30, 55);
      starPos[i * 3] = Math.cos(th) * Math.sin(ph) * r;
      starPos[i * 3 + 1] = Math.cos(ph) * r * 0.7;
      starPos[i * 3 + 2] = Math.sin(th) * Math.sin(ph) * r;
    }
    starGeo.setAttribute('position', new THREE.BufferAttribute(starPos, 3));
    const stars = new THREE.Points(starGeo, new THREE.PointsMaterial({
      color: 0xcfe0ff, size: 0.45, map: tex, transparent: true, opacity: 0.85, depthWrite: false, blending: THREE.AdditiveBlending,
    }));
    this.scene.add(stars);
    this.scene.add(this.system);
  }

  protected tick(input: ExperienceInput, dt: number): void {
    const m = this.motion;
    // Time control: palm speeds orbits up, fist nearly freezes them, hold freezes entirely
    let scaleTarget = 1;
    if (input.expand > 0.5) scaleTarget = 4;
    else if (input.contract > 0.5) scaleTarget = 0.08;
    if (input.hold > 0.15) scaleTarget *= 1 - Math.min(0.9, input.hold);
    this.timeScale += (scaleTarget - this.timeScale) * Math.min(1, dt * 3);
    this.elapsed += dt * this.timeScale;

    this.system.rotation.y += input.rotateDelta * 0.6;
    const zoomTarget = clamp01(input.scale) * 18 + 7;
    this.zoom += (zoomTarget - this.zoom) * Math.min(1, dt * 2);

    for (let i = 0; i < this.planets.length; i++) {
      const p = this.planets[i];
      p.pivot.rotation.y = p.phase + this.elapsed * p.speed * 0.55;
      p.mesh.rotation.y += dt * (0.5 + p.speed) * m;
      if (p.moonPivot) p.moonPivot.rotation.y = this.elapsed * 4.2;

      // Hover highlight: the planet closest to the hand position glows and swells
      const world = new THREE.Vector3().setFromMatrixPosition(p.mesh.matrixWorld);
      const hover = input.active ? clamp01(1 - Math.hypot(world.x - input.x * 5.5, world.y - input.y * 3) / 1.6) : 0;
      const mat = p.mesh.material as THREE.MeshStandardMaterial;
      mat.emissiveIntensity = p.baseEmissive + hover * 1.1;
      p.mesh.scale.setScalar(1 + hover * 0.35);
      if (p.ring.geometry.type === 'TorusGeometry') {
        (p.ring.material as THREE.MeshBasicMaterial).opacity = 0.6 + hover * 0.4;
      }
    }

    this.sun.rotation.y += dt * 0.12 * m;
    this.sunGlow.scale.setScalar(7.2 + Math.sin(this.time * 1.4) * 0.25 + (input.expand > 0.5 ? 1 : 0) * 0.8);
    (this.sunGlow.material as THREE.SpriteMaterial).opacity = 0.65 + Math.max(0, input.expand) * 0.25;

    for (const ev of input.events) {
      if (ev.type === 'hold_release') {
        this.timeScale = 5;
        this.ctx.audio.blip(980, 0.4, 'sine', 0.05);
      }
      if (ev.type === 'confirm') {
        this.timeScale = 1;
        this.ctx.audio.blip(660, 0.2, 'triangle', 0.05);
      }
    }

    this.camera.position.z = this.zoom;
    this.camera.position.y = this.zoom * 0.42 + input.y * 0.8 * (input.active ? 0.4 : 0);
    this.camera.lookAt(0, 0, 0);
  }
}

export default function create(ctx: ExperienceContext) {
  const xp = new SolarSystem();
  xp.mount(ctx);
  return xp;
}
