import {
  BaseExperience, THREE, makeGlowTexture, makeGlowSprite, seeded, range, clamp01,
  type ExperienceContext, type ExperienceInput,
} from './kit';

const TRAIL_LEN = 34;

interface Burst {
  points: THREE.Points;
  mat: THREE.PointsMaterial;
  positions: Float32Array;
  vels: Float32Array;
  life: number;
  maxLife: number;
}

class MagicalSpellcaster extends BaseExperience {
  private circle = new THREE.Group();
  private ringA!: THREE.Mesh;
  private ringB!: THREE.Mesh;
  private runes: THREE.Mesh[] = [];
  private tipGlow!: THREE.Sprite;
  private trailPts!: THREE.Points;
  private trailLine!: THREE.Line;
  private trailPos!: Float32Array;
  private trail: THREE.Vector3[] = [];
  private trailMat!: THREE.PointsMaterial;
  private bursts: Burst[] = [];
  private charge = 0;
  private cast = 0;
  private rng = seeded('magical-spellcaster');
  private texture!: THREE.Texture;

  protected build(): void {
    this.setBackdrop('#08051a', { color: '#0b0722', near: 18, far: 50 });
    this.setCamera([0, 0.6, 9.0], [0, 0.6, 0], 50);
    this.scene.add(new THREE.AmbientLight(0x8a7cff, 0.5));

    this.texture = this.track(makeGlowTexture(64, 2.0));

    // Floating spell particles
    const dustGeo = new THREE.BufferGeometry();
    const dustCount = this.count(560);
    const dustPos = new Float32Array(dustCount * 3);
    for (let i = 0; i < dustCount; i++) {
      dustPos[i * 3] = range(this.rng, -8, 8);
      dustPos[i * 3 + 1] = range(this.rng, -3, 5);
      dustPos[i * 3 + 2] = range(this.rng, -6, 2);
    }
    dustGeo.setAttribute('position', new THREE.BufferAttribute(dustPos, 3));
    this.scene.add(new THREE.Points(dustGeo, new THREE.PointsMaterial({
      color: 0xb6a4ff, size: 0.17, map: this.texture, transparent: true, opacity: 0.7, depthWrite: false, blending: THREE.AdditiveBlending,
    })));

    // Magic circle that tracks the pinch point
    const ringMat = new THREE.MeshBasicMaterial({ color: 0x9fe8ff, transparent: true, opacity: 0.8, side: THREE.DoubleSide, blending: THREE.AdditiveBlending, depthWrite: false });
    this.ringA = new THREE.Mesh(new THREE.RingGeometry(0.62, 0.68, 64), ringMat);
    this.ringB = new THREE.Mesh(new THREE.RingGeometry(0.36, 0.39, 48), ringMat.clone());
    const inner = new THREE.Mesh(new THREE.RingGeometry(0.16, 0.2, 32), new THREE.MeshBasicMaterial({ color: 0xffd28a, transparent: true, opacity: 0.85, side: THREE.DoubleSide, blending: THREE.AdditiveBlending, depthWrite: false }));
    this.circle.add(this.ringA, this.ringB, inner);
    const runeMat = new THREE.MeshBasicMaterial({ color: 0xffe6b8, transparent: true, opacity: 0.9, blending: THREE.AdditiveBlending, depthWrite: false });
    for (let i = 0; i < 6; i++) {
      const rune = new THREE.Mesh(new THREE.OctahedronGeometry(0.055, 0), runeMat);
      this.circle.add(rune);
      this.runes.push(rune);
    }
    for (let i = 0; i < 6; i++) {
      const tick = new THREE.Mesh(new THREE.PlaneGeometry(0.04, 0.18), runeMat);
      const a = (i / 6) * Math.PI * 2;
      tick.position.set(Math.cos(a) * 0.52, Math.sin(a) * 0.52, 0);
      tick.rotation.z = a + Math.PI / 2;
      this.circle.add(tick);
    }
    this.tipGlow = makeGlowSprite(this.texture, 0xbfe8ff, 1.7, 0.8);
    this.circle.add(this.tipGlow);
    // Soft arcane aura behind the circle so the scene keeps a readable focal glow at rest.
    const aura = makeGlowSprite(this.texture, 0x6a4cff, 5.4, 0.42);
    aura.position.set(0, 0, -0.4);
    this.circle.add(aura);
    const outerHalo = makeGlowSprite(this.texture, 0x3fd0ff, 2.6, 0.34);
    outerHalo.position.set(0, 0, -0.2);
    this.circle.add(outerHalo);
    this.circle.position.set(0, 0.6, 1.5);
    this.scene.add(this.circle);

    // Trail that follows the pinch point
    this.trailPos = new Float32Array(TRAIL_LEN * 3);
    for (let i = 0; i < TRAIL_LEN; i++) this.trail.push(new THREE.Vector3(0, 0.6, 1.5));
    const trailGeo = new THREE.BufferGeometry();
    trailGeo.setAttribute('position', new THREE.BufferAttribute(this.trailPos, 3));
    this.trailMat = new THREE.PointsMaterial({
      color: 0x8fe8ff, size: 0.22, map: this.texture, transparent: true, opacity: 0.9, depthWrite: false, blending: THREE.AdditiveBlending,
    });
    this.trailPts = new THREE.Points(trailGeo, this.trailMat);
    this.trailPts.frustumCulled = false;
    this.scene.add(this.trailPts);
    this.trailLine = new THREE.Line(
      trailGeo,
      new THREE.LineBasicMaterial({ color: 0xc9a8ff, transparent: true, opacity: 0.55, blending: THREE.AdditiveBlending, depthWrite: false }),
    );
    this.trailLine.frustumCulled = false;
    this.scene.add(this.trailLine);
  }

  private spawnBurst(origin: THREE.Vector3, strength: number, hue: number): void {
    const n = Math.max(24, Math.round(90 * Math.min(1.4, strength + 0.4)));
    const positions = new Float32Array(n * 3);
    const vels = new Float32Array(n * 3);
    for (let i = 0; i < n; i++) {
      const th = this.rng() * Math.PI * 2;
      const ph = Math.acos(this.rng() * 2 - 1);
      const speed = range(this.rng, 1.2, 4.2) * (0.5 + strength);
      vels[i * 3] = Math.sin(ph) * Math.cos(th) * speed;
      vels[i * 3 + 1] = Math.cos(ph) * speed;
      vels[i * 3 + 2] = Math.sin(ph) * Math.sin(th) * speed * 0.6;
      positions[i * 3] = origin.x;
      positions[i * 3 + 1] = origin.y;
      positions[i * 3 + 2] = origin.z;
    }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(positions, 3));
    const mat = new THREE.PointsMaterial({
      color: new THREE.Color().setHSL(hue, 0.9, 0.65), size: 0.24, map: this.texture,
      transparent: true, opacity: 1, depthWrite: false, blending: THREE.AdditiveBlending,
    });
    const points = new THREE.Points(geo, mat);
    points.frustumCulled = false;
    this.scene.add(points);
    this.bursts.push({ points, mat, positions, vels, life: 1.1, maxLife: 1.1 });
    if (this.bursts.length > 10) {
      const old = this.bursts.shift();
      if (old) { this.scene.remove(old.points); old.points.geometry.dispose(); old.mat.dispose(); }
    }
  }

  protected onCleanup(): void {
    for (const b of this.bursts) {
      this.scene.remove(b.points);
      b.points.geometry.dispose();
      b.mat.dispose();
    }
    this.bursts = [];
  }

  protected tick(input: ExperienceInput, dt: number): void {
    const m = this.motion;
    const level = clamp01(0.15 + input.hold * 0.85 + this.charge * 0.4 + this.cast * 0.6);
    this.charge = Math.max(0, this.charge - dt * 0.25);
    this.cast = Math.max(0, this.cast - dt * 1.6);

    const tx = input.x * 4.4;
    const ty = 0.8 + input.y * 2.6;
    const origin = new THREE.Vector3(tx, ty, 1.4);
    this.circle.position.lerp(origin, Math.min(1, dt * 7));
    this.circle.quaternion.copy(this.camera.quaternion);

    const pinching = input.active && input.pinch > 0.5;
    this.circle.scale.setScalar(1.0 + level * 0.8 + (pinching ? 0.25 : 0));
    this.ringA.rotation.z += dt * (0.8 + level * 4) * m;
    this.ringB.rotation.z -= dt * (1.4 + level * 5) * m;
    this.runes.forEach((r, i) => {
      const a = this.time * (0.6 + level * 2) * m + (i / this.runes.length) * Math.PI * 2;
      r.position.set(Math.cos(a) * 0.86, Math.sin(a) * 0.86, 0);
      r.rotation.set(a, a * 2, 0);
      r.visible = true;
    });
    (this.ringA.material as THREE.MeshBasicMaterial).opacity = 0.5 + level * 0.45;
    (this.ringB.material as THREE.MeshBasicMaterial).opacity = 0.42 + level * 0.45;
    (this.ringA.material as THREE.MeshBasicMaterial).color.setHSL(0.52 + (1 - level) * 0.16, 0.9, 0.68);
    (this.ringB.material as THREE.MeshBasicMaterial).color.setHSL(0.48 + (1 - level) * 0.14, 0.95, 0.7);
    this.tipGlow.scale.setScalar(1.2 + level * 2.2);
    (this.tipGlow.material as THREE.SpriteMaterial).opacity = 0.5 + level * 0.45;

    // Trail: drop points at the pinch location and let old ones drift upward/fade
    const head = this.circle.position;
    if (pinching) this.charge = Math.min(1, this.charge + dt * 0.8);
    this.trail[0].lerp(head, Math.min(1, dt * 16));
    for (let i = this.trail.length - 1; i > 0; i--) {
      this.trail[i].lerp(this.trail[i - 1], Math.min(1, dt * (pinching ? 9 : 5)));
      this.trail[i].y += dt * 0.12 * m;
    }
    for (let i = 0; i < this.trail.length; i++) {
      this.trailPos[i * 3] = this.trail[i].x;
      this.trailPos[i * 3 + 1] = this.trail[i].y;
      this.trailPos[i * 3 + 2] = this.trail[i].z + Math.sin(i * 0.6 + this.time * 3) * 0.06;
    }
    (this.trailPts.geometry.getAttribute('position') as THREE.BufferAttribute).needsUpdate = true;
    this.trailMat.opacity = pinching ? 0.45 + level * 0.55 : Math.max(0.2, this.trailMat.opacity - dt * 0.9);
    this.trailPts.visible = this.trailMat.opacity > 0.05;
    (this.trailLine.material as THREE.LineBasicMaterial).opacity = this.trailMat.opacity * 0.6;

    for (const ev of input.events) {
      if (ev.type === 'hold_release') {
        this.cast = Math.max(this.cast, ev.charge ?? 0.6);
        this.spawnBurst(this.circle.position, this.cast, 0.55);
        this.ctx.audio.blip(520, 0.4, 'triangle', 0.07);
      }
      if (ev.type === 'confirm' || ev.type === 'click') {
        this.cast = 1;
        this.spawnBurst(this.circle.position, 1, 0.82);
        this.ctx.audio.blip(880, 0.35, 'sine', 0.06);
      }
      if (ev.type === 'pinch_end' && this.charge > 0.15) {
        this.spawnBurst(this.circle.position, this.charge, 0.46);
        this.charge = 0;
      }
    }

    for (let i = this.bursts.length - 1; i >= 0; i--) {
      const b = this.bursts[i];
      b.life -= dt;
      if (b.life <= 0) {
        this.scene.remove(b.points);
        b.points.geometry.dispose();
        b.mat.dispose();
        this.bursts.splice(i, 1);
        continue;
      }
      for (let j = 0; j < b.positions.length; j += 3) {
        b.positions[j] += b.vels[j] * dt;
        b.positions[j + 1] += b.vels[j + 1] * dt;
        b.positions[j + 2] += b.vels[j + 2] * dt;
        b.vels[j] *= 0.97; b.vels[j + 1] *= 0.97; b.vels[j + 2] *= 0.97;
        b.vels[j + 1] += dt * 0.4;
      }
      (b.points.geometry.getAttribute('position') as THREE.BufferAttribute).needsUpdate = true;
      b.mat.opacity = Math.pow(b.life / b.maxLife, 1.3);
      b.mat.size = 0.24 * (0.4 + b.life / b.maxLife);
    }

    this.camera.position.x = Math.sin(this.time * 0.08 * m) * 0.4;
    this.camera.position.z = 9.0 / Math.max(0.62, Math.min(1.8, input.scale));
    this.camera.lookAt(0, 0.6, 0);
    void range;
  }
}

export default function create(ctx: ExperienceContext) {
  const xp = new MagicalSpellcaster();
  xp.mount(ctx);
  return xp;
}
