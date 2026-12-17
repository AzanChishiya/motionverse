import {
  BaseExperience, THREE, makeGlowTexture, seeded, range, clamp01,
  type ExperienceContext, type ExperienceInput,
} from './kit';

const STAR_COUNT = 130;
const MAX_SEGMENTS = 240;

interface Star {
  pos: THREE.Vector3;
  home: THREE.Vector3;
  phase: number;
  size: number;
}

class StarConstellations extends BaseExperience {
  private stars: Star[] = [];
  private starPoints!: THREE.Points;
  private starPos!: Float32Array;
  private lines!: THREE.LineSegments;
  private linePos!: Float32Array;
  private lineGeo!: THREE.BufferGeometry;
  private handLines!: THREE.LineSegments;
  private handLinePos!: Float32Array;
  private handLineGeo!: THREE.BufferGeometry;
  private grabIndex = -1;
  private locked = false;
  private energy = 0;
  private shock = 0;
  private rng = seeded('star-constellations');

  protected build(): void {
    this.setBackdrop('#02030a', { color: '#03040e', near: 22, far: 60 });
    this.setCamera([0, 0.3, 8.8], [0, 0, 0], 50);

    this.starPos = new Float32Array(STAR_COUNT * 3);
    for (let i = 0; i < STAR_COUNT; i++) {
      const home = new THREE.Vector3(range(this.rng, -5.2, 5.2), range(this.rng, -3.1, 3.1), range(this.rng, -3.5, 1.8));
      this.stars.push({ pos: home.clone(), home, phase: this.rng() * 6.28, size: range(this.rng, 0.7, 1.8) });
      this.starPos[i * 3] = home.x;
      this.starPos[i * 3 + 1] = home.y;
      this.starPos[i * 3 + 2] = home.z;
    }
    const tex = this.track(makeGlowTexture(64, 2.0));
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(this.starPos, 3));
    this.starPoints = new THREE.Points(geo, new THREE.PointsMaterial({
      color: 0xe8f1ff, size: 0.21, map: tex, transparent: true, opacity: 0.95, depthWrite: false, blending: THREE.AdditiveBlending,
    }));
    this.starPoints.frustumCulled = false;
    this.scene.add(this.starPoints);

    // Proximity constellation lines (rebuilt every frame)
    this.linePos = new Float32Array(MAX_SEGMENTS * 6);
    this.lineGeo = new THREE.BufferGeometry();
    const lineAttr = new THREE.BufferAttribute(this.linePos, 3);
    lineAttr.setUsage(THREE.DynamicDrawUsage);
    this.lineGeo.setAttribute('position', lineAttr);
    this.lines = new THREE.LineSegments(this.lineGeo, new THREE.LineBasicMaterial({
      color: 0x7fd4ff, transparent: true, opacity: 0.5, blending: THREE.AdditiveBlending, depthWrite: false,
    }));
    this.lines.frustumCulled = false;
    this.scene.add(this.lines);

    // Lines from the hand to the closest stars
    this.handLinePos = new Float32Array(8 * 6);
    this.handLineGeo = new THREE.BufferGeometry();
    const handAttr = new THREE.BufferAttribute(this.handLinePos, 3);
    handAttr.setUsage(THREE.DynamicDrawUsage);
    this.handLineGeo.setAttribute('position', handAttr);
    this.handLines = new THREE.LineSegments(this.handLineGeo, new THREE.LineBasicMaterial({
      color: 0xffd28a, transparent: true, opacity: 0.85, blending: THREE.AdditiveBlending, depthWrite: false,
    }));
    this.handLines.frustumCulled = false;
    this.scene.add(this.handLines);
  }

  protected tick(input: ExperienceInput, dt: number): void {
    const m = this.motion;
    const target = input.expand - input.contract;
    this.energy += (target - this.energy) * Math.min(1, dt * 3);
    this.shock = Math.max(0, this.shock - dt * 1.1);

    const wx = input.x * 4.8;
    const wy = input.y * 2.9;
    const pointer = new THREE.Vector3(wx, wy, 0.8);
    const t = this.time;
    const spread = 1 + this.energy * 0.22 + this.shock * 0.35;

    // Grab/release the nearest star
    if (input.pinch > 0.5 && input.active) {
      if (this.grabIndex < 0) {
        let best = 1.4;
        for (let i = 0; i < this.stars.length; i++) {
          const d = this.stars[i].pos.distanceTo(pointer);
          if (d < best) { best = d; this.grabIndex = i; }
        }
        if (this.grabIndex >= 0) this.ctx.audio.blip(620, 0.12, 'sine', 0.05);
      }
    } else {
      this.grabIndex = -1;
    }

    const release = Math.max(0, ...input.events.filter((e) => e.type === 'hold_release').map((e) => e.charge ?? 0));
    if (release > 0) {
      this.shock = release;
      this.ctx.audio.blip(880, 0.35, 'triangle', 0.06);
    }
    if (input.events.some((e) => e.type === 'confirm')) {
      this.locked = !this.locked;
      this.ctx.audio.blip(this.locked ? 700 : 420, 0.2, 'triangle', 0.05);
    }

    for (let i = 0; i < this.stars.length; i++) {
      const s = this.stars[i];
      const targetPos = new THREE.Vector3(
        s.home.x * spread,
        s.home.y * spread,
        s.home.z * spread,
      );
      targetPos.x += Math.sin(t * 0.4 * m + s.phase) * 0.08;
      targetPos.y += Math.cos(t * 0.35 * m + s.phase * 1.4) * 0.08;

      if (input.active && i !== this.grabIndex) {
        const d = s.pos.distanceTo(pointer);
        const influence = clamp01(1 - d / 2.6);
        if (input.contract > 0.5 || input.pinch > 0.5) {
          targetPos.lerp(pointer, influence * 0.55);
        } else if (input.expand > 0.5) {
          const away = s.pos.clone().sub(pointer).normalize().multiplyScalar(influence * 1.4);
          targetPos.add(away);
        }
      }
      if (i === this.grabIndex) {
        targetPos.copy(pointer);
      }
      const ease = Math.min(1, dt * (i === this.grabIndex ? 12 : 2.4));
      s.pos.x += (targetPos.x - s.pos.x) * ease;
      s.pos.y += (targetPos.y - s.pos.y) * ease;
      s.pos.z += (targetPos.z - s.pos.z) * ease;
      this.starPos[i * 3] = s.pos.x;
      this.starPos[i * 3 + 1] = s.pos.y;
      this.starPos[i * 3 + 2] = s.pos.z;
    }
    (this.starPoints.geometry.getAttribute('position') as THREE.BufferAttribute).needsUpdate = true;

    // Rebuild constellation lines from spatial proximity
    if (!this.locked) {
      let seg = 0;
      const threshold = 1.25 * spread;
      for (let i = 0; i < this.stars.length && seg < MAX_SEGMENTS; i++) {
        for (let j = i + 1; j < this.stars.length && seg < MAX_SEGMENTS; j++) {
          const a = this.stars[i].pos;
          const b = this.stars[j].pos;
          const d = a.distanceTo(b);
          if (d > 0.25 && d < threshold) {
            const o = seg * 6;
            this.linePos[o] = a.x; this.linePos[o + 1] = a.y; this.linePos[o + 2] = a.z;
            this.linePos[o + 3] = b.x; this.linePos[o + 4] = b.y; this.linePos[o + 5] = b.z;
            seg++;
          }
        }
      }
      this.lineGeo.setDrawRange(0, seg * 2);
      (this.lineGeo.getAttribute('position') as THREE.BufferAttribute).needsUpdate = true;
    }
    (this.lines.material as THREE.LineBasicMaterial).opacity = 0.42 + Math.sin(t * 1.8) * 0.08 + this.shock * 0.3;

    // Hand links to the 8 nearest stars
    let links = 0;
    if (input.active) {
      const nearest = this.stars
        .map((s, i) => ({ i, d: s.pos.distanceTo(pointer) }))
        .sort((a, b) => a.d - b.d)
        .slice(0, 8);
      for (const n of nearest) {
        const s = this.stars[n.i].pos;
        const o = links * 6;
        this.handLinePos[o] = pointer.x; this.handLinePos[o + 1] = pointer.y; this.handLinePos[o + 2] = pointer.z;
        this.handLinePos[o + 3] = s.x; this.handLinePos[o + 4] = s.y; this.handLinePos[o + 5] = s.z;
        links++;
      }
    }
    this.handLineGeo.setDrawRange(0, links * 2);
    (this.handLineGeo.getAttribute('position') as THREE.BufferAttribute).needsUpdate = true;

    // Gently rotate the whole sky
    const rot = input.rotateDelta * 0.4;
    if (rot !== 0) {
      const cos = Math.cos(rot), sin = Math.sin(rot);
      for (const s of this.stars) {
        const x = s.pos.x * cos + s.pos.z * sin;
        const z = -s.pos.x * sin + s.pos.z * cos;
        s.pos.x = x; s.pos.z = z;
        const hx = s.home.x, hz = s.home.z;
        s.home.x = hx * cos + hz * sin;
        s.home.z = -hx * sin + hz * cos;
      }
    }
    this.camera.position.z = 8.8 / Math.max(0.65, Math.min(1.8, input.scale));
  }
}

export default function create(ctx: ExperienceContext) {
  const xp = new StarConstellations();
  xp.mount(ctx);
  return xp;
}
