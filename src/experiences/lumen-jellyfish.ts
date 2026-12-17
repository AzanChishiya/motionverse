import {
  BaseExperience, THREE, makeGlowTexture, makeGlowSprite, seeded, range, clamp01,
  type ExperienceContext, type ExperienceInput,
} from './kit';

interface Jelly {
  group: THREE.Group;
  bell: THREE.Mesh;
  bellMat: THREE.MeshStandardMaterial;
  inner: THREE.Mesh;
  tentacles: THREE.Mesh[];
  baseX: number;
  baseY: number;
  baseZ: number;
  phase: number;
  radius: number;
  speed: number;
  glow: number;
  hue: number;
}

class LumenJellyfish extends BaseExperience {
  private jellies: Jelly[] = [];
  private glow!: THREE.Points;
  private glowPos!: Float32Array;
  private glowSeeds!: Float32Array;
  private energy = 0;
  private rng = seeded('lumen-jellyfish');

  protected build(): void {
    this.setBackdrop('#020916', { color: '#03101f', near: 5, far: 24 });
    this.setCamera([0, 0.5, 8.6], [0, 0.4, 0], 50);
    this.scene.fog = new THREE.FogExp2(0x03101f, 0.06);
    const hemi = new THREE.HemisphereLight(0x3cc8ff, 0x0a0a2a, 0.55);
    this.scene.add(hemi);

    for (let i = 0; i < 8; i++) {
      const group = new THREE.Group();
      const hue = 0.5 + this.rng() * 0.35;
      const color = new THREE.Color().setHSL(hue % 1, 0.85, 0.62);
      const bellMat = new THREE.MeshStandardMaterial({
        color,
        emissive: color,
        emissiveIntensity: 1.1,
        roughness: 0.25,
        metalness: 0.1,
        transparent: true,
        opacity: 0.62,
        side: THREE.DoubleSide,
      });
      const bell = new THREE.Mesh(new THREE.SphereGeometry(0.56, 20, 12, 0, Math.PI * 2, 0, Math.PI / 2), bellMat);
      group.add(bell);
      const inner = new THREE.Mesh(
        new THREE.SphereGeometry(0.26, 12, 8),
        new THREE.MeshBasicMaterial({ color: new THREE.Color().setHSL((hue + 0.05) % 1, 1, 0.72), transparent: true, opacity: 0.75 }),
      );
      inner.position.y = 0.12;
      group.add(inner);
      const tentMat = new THREE.MeshBasicMaterial({ color, transparent: true, opacity: 0.5 });
      const tentacles: THREE.Mesh[] = [];
      for (let t = 0; t < 6; t++) {
        const geo = new THREE.CylinderGeometry(0.014, 0.004, 1.5, 4);
        geo.translate(0, -0.75, 0);
        const tent = new THREE.Mesh(geo, tentMat);
        const a = (t / 6) * Math.PI * 2;
        tent.position.set(Math.cos(a) * 0.3, 0, Math.sin(a) * 0.3);
        group.add(tent);
        tentacles.push(tent);
      }
      const baseX = range(this.rng, -3.6, 3.6);
      const baseY = range(this.rng, -0.9, 2.3);
      const baseZ = range(this.rng, -3.2, 0.8);
      group.position.set(baseX, baseY, baseZ);
      group.scale.setScalar(range(this.rng, 0.6, 1.25));
      this.scene.add(group);
      this.jellies.push({
        group, bell, bellMat, inner, tentacles, baseX, baseY, baseZ,
        phase: this.rng() * 6.28,
        radius: range(this.rng, 0.5, 1.5),
        speed: range(this.rng, 0.18, 0.42),
        glow: 1,
        hue,
      });
    }

    // Bioluminescent plankton
    const count = this.count(220);
    this.glowPos = new Float32Array(count * 3);
    this.glowSeeds = new Float32Array(count * 4);
    for (let i = 0; i < count; i++) {
      this.glowPos[i * 3] = range(this.rng, -6, 6);
      this.glowPos[i * 3 + 1] = range(this.rng, -2, 3.5);
      this.glowPos[i * 3 + 2] = range(this.rng, -4, 2);
      this.glowSeeds[i * 4] = this.rng() * 6.28;
      this.glowSeeds[i * 4 + 1] = range(this.rng, 0.1, 0.35);
      this.glowSeeds[i * 4 + 2] = range(this.rng, -0.2, 0.2);
      this.glowSeeds[i * 4 + 3] = range(this.rng, -0.15, 0.15);
    }
    const tex = this.track(makeGlowTexture(64, 2.4));
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(this.glowPos, 3));
    this.glow = new THREE.Points(geo, new THREE.PointsMaterial({
      color: 0x7fe8ff, size: 0.12, map: tex, transparent: true, opacity: 0.7, depthWrite: false, blending: THREE.AdditiveBlending,
    }));
    this.glow.frustumCulled = false;
    this.scene.add(this.glow);

    // A soft halo for atmosphere
    const halo = makeGlowSprite(tex, 0x2a8cff, 10, 0.22);
    halo.position.set(0, 1, -5);
    this.scene.add(halo);
  }

  protected tick(input: ExperienceInput, dt: number): void {
    const m = this.motion;
    const target = input.expand - input.contract;
    this.energy += (target - this.energy) * Math.min(1, dt * 3);
    if (input.events.some((e) => e.type === 'hold_release' || e.type === 'confirm')) {
      this.energy = 1.2;
      this.ctx.audio.blip(520, 0.4, 'sine', 0.05);
    }
    const t = this.time * m;
    const px = input.x * 4.5;
    const py = 0.6 + input.y * 2.2;
    const pz = 1.6;

    for (const j of this.jellies) {
      const g = j.group;
      let tx = j.baseX + Math.cos(t * j.speed + j.phase) * j.radius;
      let ty = j.baseY + Math.sin(t * j.speed * 1.3 + j.phase) * 0.45 + this.energy * 0.5;
      let tz = j.baseZ + Math.sin(t * j.speed * 0.8 + j.phase * 1.6) * j.radius * 0.7;

      if (input.active) {
        const dx = px - g.position.x;
        const dy = py - g.position.y;
        const dz = pz - g.position.z;
        const d = Math.hypot(dx, dy, dz) + 0.001;
        if (input.pinch > 0.5) {
          tx = px + Math.cos(j.phase) * 1.1;
          ty = py + Math.sin(j.phase) * 0.5;
          tz = pz + Math.sin(j.phase) * 0.8;
        } else if (input.expand > 0.5) {
          tx -= (dx / d) * 1.8;
          ty += 0.4;
          tz -= (dz / d) * 1.8;
        } else if (input.contract > 0.5) {
          tx = px * 0.35 + Math.cos(j.phase) * 0.7;
          ty = py + 0.3 + Math.sin(j.phase) * 0.5;
          tz = pz * 0.35 + Math.sin(j.phase) * 0.6;
        }
      }
      const ease = Math.min(1, dt * 1.25);
      g.position.x += (tx - g.position.x) * ease;
      g.position.y += (ty - g.position.y) * ease;
      g.position.z += (tz - g.position.z) * ease;

      // Bell pulse + trailing tentacles
      const pulse = Math.sin(this.time * (2.1 + j.speed * 2) + j.phase);
      j.bell.scale.set(1 + pulse * 0.09, 1 - pulse * 0.07, 1 + pulse * 0.09);
      j.inner.scale.setScalar(1 + pulse * 0.2);
      for (let ti = 0; ti < j.tentacles.length; ti++) {
        const tent = j.tentacles[ti];
        tent.rotation.x = Math.sin(this.time * 1.4 + j.phase + ti) * 0.28;
        tent.rotation.z = Math.cos(this.time * 1.2 + j.phase + ti * 0.7) * 0.22;
        const len = 0.85 + Math.sin(this.time * 1.7 + ti + j.phase) * 0.3;
        tent.scale.y = len;
      }
      const glowTarget = 0.9 + Math.max(0, this.energy) * 1.1 + pulse * 0.15 + (input.pinch > 0.5 ? 0.5 : 0);
      j.glow += (glowTarget - j.glow) * Math.min(1, dt * 3);
      j.bellMat.emissiveIntensity = Math.max(0.2, j.glow);
      (j.inner.material as THREE.MeshBasicMaterial).opacity = clamp01(0.55 + j.glow * 0.2);
    }

    // Plankton drift
    const pos = this.glowPos;
    const seeds = this.glowSeeds;
    const n = pos.length / 3;
    for (let i = 0; i < n; i++) {
      const i4 = i * 4;
      const baseX = Math.sin(t * seeds[i4 + 1] + seeds[i4]) * 1.2;
      const baseY = Math.sin(t * seeds[i4 + 1] * 0.8 + seeds[i4] * 2) * 0.8;
      let x = pos[i * 3] + (baseX * 0.002 + seeds[i4 + 2] * 0.04 * m);
      let y = pos[i * 3 + 1] + (baseY * 0.002 + seeds[i4 + 3] * 0.02 + Math.max(0, this.energy) * 0.06) * m;
      if (input.active && input.pinch > 0.5) {
        x += (px - x) * dt * 0.25;
        y += (py - y) * dt * 0.25;
      }
      if (x > 6.2) x = -6.2;
      if (x < -6.2) x = 6.2;
      if (y > 3.8) y = -2;
      if (y < -2.2) y = 3.6;
      pos[i * 3] = x;
      pos[i * 3 + 1] = y;
      void seeds[i4 + 3];
    }
    (this.glow.geometry.getAttribute('position') as THREE.BufferAttribute).needsUpdate = true;
    (this.glow.material as THREE.PointsMaterial).opacity = 0.55 + Math.max(0, this.energy) * 0.35;

    this.camera.position.x = input.x * 0.4 * (input.active ? 0.5 : 0) + Math.sin(t * 0.1) * 0.3;
    this.camera.position.y = 0.5 + input.y * 0.4;
    this.camera.lookAt(0, 0.4, 0);
  }
}

export default function create(ctx: ExperienceContext) {
  const xp = new LumenJellyfish();
  xp.mount(ctx);
  return xp;
}
