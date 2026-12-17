import {
  BaseExperience, THREE, makeGlowTexture, seeded, range, clamp01,
  type ExperienceContext, type ExperienceInput,
} from './kit';

const NX = 7;
const NY = 5;
const NZ = 5;
const SPACING = 0.88;
const NODE_COUNT = NX * NY * NZ;
const EDGES_PER_VERTEX = 3;
const MAX_EDGES = (NX - 1) * NY * NZ + NX * (NY - 1) * NZ + NX * NY * (NZ - 1);

class QuantumLattice extends BaseExperience {
  private lattice = new THREE.Group();
  private base!: Float32Array;
  private edges: Array<[number, number]> = [];
  private nodePos!: Float32Array;
  private nodeCol!: Float32Array;
  private linePos!: Float32Array;
  private lineCol!: Float32Array;
  private points!: THREE.Points;
  private lines!: THREE.LineSegments;
  private nodePositions: THREE.Vector3[] = [];
  private energy = 0;
  private waveAmp = 1;
  private shock = 0;
  private shockAt = -10;
  private pull = 0;
  private yaw = 0;
  private color = new THREE.Color();

  protected build(): void {
    this.setBackdrop('#030613', { color: '#040817', near: 16, far: 46 });
    this.setCamera([0, 0.8, 9.6], [0, 0, 0], 48);

    this.base = new Float32Array(NODE_COUNT * 3);
    const idxOf = (x: number, y: number, z: number) => (x * NY + y) * NZ + z;
    for (let x = 0; x < NX; x++) {
      for (let y = 0; y < NY; y++) {
        for (let z = 0; z < NZ; z++) {
          const i = idxOf(x, y, z);
          this.base[i * 3] = (x - (NX - 1) / 2) * SPACING;
          this.base[i * 3 + 1] = (y - (NY - 1) / 2) * SPACING;
          this.base[i * 3 + 2] = (z - (NZ - 1) / 2) * SPACING;
          this.nodePositions.push(new THREE.Vector3());
          if (x < NX - 1) this.edges.push([i, idxOf(x + 1, y, z)]);
          if (y < NY - 1) this.edges.push([i, idxOf(x, y + 1, z)]);
          if (z < NZ - 1) this.edges.push([i, idxOf(x, y, z + 1)]);
        }
      }
    }

    this.nodePos = new Float32Array(NODE_COUNT * 3);
    this.nodeCol = new Float32Array(NODE_COUNT * 3);
    const pointGeo = new THREE.BufferGeometry();
    pointGeo.setAttribute('position', new THREE.BufferAttribute(this.nodePos, 3));
    pointGeo.setAttribute('color', new THREE.BufferAttribute(this.nodeCol, 3));
    const tex = this.track(makeGlowTexture(64, 2.0));
    this.points = new THREE.Points(pointGeo, new THREE.PointsMaterial({
      size: 0.26, map: tex, vertexColors: true, transparent: true, opacity: 0.95, depthWrite: false, blending: THREE.AdditiveBlending,
    }));
    this.points.frustumCulled = false;
    this.lattice.add(this.points);

    this.linePos = new Float32Array(this.edges.length * 2 * 3);
    this.lineCol = new Float32Array(this.edges.length * 2 * 3);
    const lineGeo = new THREE.BufferGeometry();
    const lp = new THREE.BufferAttribute(this.linePos, 3);
    const lc = new THREE.BufferAttribute(this.lineCol, 3);
    lp.setUsage(THREE.DynamicDrawUsage);
    lc.setUsage(THREE.DynamicDrawUsage);
    lineGeo.setAttribute('position', lp);
    lineGeo.setAttribute('color', lc);
    this.lines = new THREE.LineSegments(lineGeo, new THREE.LineBasicMaterial({
      vertexColors: true, transparent: true, opacity: 0.55, blending: THREE.AdditiveBlending, depthWrite: false,
    }));
    this.lines.frustumCulled = false;
    this.lattice.add(this.lines);

    // Tiny background stars
    const rng = seeded('quantum-lattice');
    const starGeo = new THREE.BufferGeometry();
    const starCount = 260;
    const starPos = new Float32Array(starCount * 3);
    for (let i = 0; i < starCount; i++) {
      starPos[i * 3] = range(rng, -18, 18);
      starPos[i * 3 + 1] = range(rng, -10, 10);
      starPos[i * 3 + 2] = range(rng, -18, -6);
    }
    starGeo.setAttribute('position', new THREE.BufferAttribute(starPos, 3));
    this.lattice.add(new THREE.Points(starGeo, new THREE.PointsMaterial({
      color: 0x8fb0ff, size: 0.14, map: tex, transparent: true, opacity: 0.6, depthWrite: false, blending: THREE.AdditiveBlending,
    })));

    this.scene.add(this.lattice);
  }

  protected tick(input: ExperienceInput, dt: number): void {
    const m = this.motion;
    const target = input.expand - input.contract;
    this.energy += (target - this.energy) * Math.min(1, dt * 3);
    this.shock = Math.max(0, this.shock - dt * 0.85);
    this.pull += ((input.pinch > 0.5 && input.active ? 1 : 0) - this.pull) * Math.min(1, dt * 4);
    this.waveAmp += ((1 + Math.max(0, this.energy) * 0.9) - this.waveAmp) * Math.min(1, dt * 3);
    this.yaw += input.rotateDelta * 0.6 + dt * 0.06 * m;
    this.lattice.rotation.y = this.yaw;
    this.lattice.rotation.x = 0.32 + input.y * 0.2 * (input.active ? 0.5 : 0);
    this.lattice.scale.setScalar(1 + Math.max(0, this.energy) * 0.1 + this.shock * 0.12);

    const px = input.x * 4.2;
    const py = input.y * 2.6;
    const pz = 0.6;
    const t = this.time * m;
    const shockT = this.time - this.shockAt;

    for (let i = 0; i < NODE_COUNT; i++) {
      const bx = this.base[i * 3], by = this.base[i * 3 + 1], bz = this.base[i * 3 + 2];
      let h = Math.sin(bx * 1.35 + t * 1.7) * Math.cos(bz * 1.3 - t * 1.0) * 0.3 * this.waveAmp;
      if (input.active) {
        const dx = bx - px, dy = by - py, dz = bz - pz;
        const d = Math.hypot(dx, dy, dz);
        h += Math.sin(d * 2.1 - t * 4.6) * 0.4 * Math.exp(-d * 0.24) * this.waveAmp;
      }
      if (this.shock > 0.01) {
        const d = Math.hypot(bx, by, bz);
        h += Math.sin(d * 2.4 - shockT * 8) * Math.exp(-d * 0.2) * this.shock * 0.7;
      }
      let x = bx, y = by + h, z = bz;
      if (this.pull > 0.01) {
        const dx = px - x, dy = py - y, dz = pz - z;
        const d = Math.hypot(dx, dy, dz) + 0.001;
        const inf = clamp01(1 - d / 6.5) * 0.55 * this.pull;
        x += dx * inf; y += dy * inf; z += dz * inf;
      }
      this.nodePositions[i].set(x, y, z);
      this.nodePos[i * 3] = x; this.nodePos[i * 3 + 1] = y; this.nodePos[i * 3 + 2] = z;

      const elev = clamp01(0.5 + h * 0.9);
      this.color.setHSL(0.52 + elev * 0.22, 0.95, 0.5 + elev * 0.25);
      this.nodeCol[i * 3] = this.color.r;
      this.nodeCol[i * 3 + 1] = this.color.g;
      this.nodeCol[i * 3 + 2] = this.color.b;
    }

    for (let e = 0; e < this.edges.length; e++) {
      const [a, b] = this.edges[e];
      const o = e * 6;
      const pa = this.nodePositions[a], pb = this.nodePositions[b];
      this.linePos[o] = pa.x; this.linePos[o + 1] = pa.y; this.linePos[o + 2] = pa.z;
      this.linePos[o + 3] = pb.x; this.linePos[o + 4] = pb.y; this.linePos[o + 5] = pb.z;
      this.lineCol[o] = this.nodeCol[a * 3]; this.lineCol[o + 1] = this.nodeCol[a * 3 + 1]; this.lineCol[o + 2] = this.nodeCol[a * 3 + 2];
      this.lineCol[o + 3] = this.nodeCol[b * 3]; this.lineCol[o + 4] = this.nodeCol[b * 3 + 1]; this.lineCol[o + 5] = this.nodeCol[b * 3 + 2];
    }
    const pg = this.points.geometry;
    (pg.getAttribute('position') as THREE.BufferAttribute).needsUpdate = true;
    (pg.getAttribute('color') as THREE.BufferAttribute).needsUpdate = true;
    const lg = this.lines.geometry;
    (lg.getAttribute('position') as THREE.BufferAttribute).needsUpdate = true;
    (lg.getAttribute('color') as THREE.BufferAttribute).needsUpdate = true;
    (this.lines.material as THREE.LineBasicMaterial).opacity = 0.45 + this.shock * 0.3 + this.pull * 0.2;

    for (const ev of input.events) {
      if (ev.type === 'hold_release' || ev.type === 'confirm') {
        this.shock = ev.type === 'confirm' ? 0.7 : ev.charge ?? 0.7;
        this.shockAt = this.time;
        this.ctx.audio.blip(ev.type === 'confirm' ? 820 : 320, 0.35, 'sine', 0.05);
      }
    }

    this.camera.position.z = 9.6 / Math.max(0.62, Math.min(1.8, input.scale));
    this.camera.position.x = Math.sin(t * 0.1) * 0.5;
    this.camera.position.y = 0.8 + Math.cos(t * 0.08) * 0.3;
    this.camera.lookAt(0, 0, 0);
    void EDGES_PER_VERTEX;
    void MAX_EDGES;
  }
}

export default function create(ctx: ExperienceContext) {
  const xp = new QuantumLattice();
  xp.mount(ctx);
  return xp;
}
