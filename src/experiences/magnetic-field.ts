import {
  BaseExperience, THREE, makeGlowTexture, makeGlowSprite, addLightRig, seeded, range, clamp01,
  type ExperienceContext, type ExperienceInput,
} from './kit';

interface FieldLine {
  points: THREE.Vector3[];
  line: THREE.Line;
  color: THREE.Color;
}

interface FlowParticle {
  lineIndex: number;
  u: number;
  speed: number;
  dir: number;
}

function sampleLine(points: THREE.Vector3[], u: number, out: THREE.Vector3): void {
  const f = Math.min(0.9999, Math.max(0, u)) * (points.length - 1);
  const i = Math.floor(f);
  const frac = f - i;
  out.lerpVectors(points[i], points[Math.min(points.length - 1, i + 1)], frac);
}

class MagneticField extends BaseExperience {
  private field = new THREE.Group();
  private lines: FieldLine[] = [];
  private particles: FlowParticle[] = [];
  private points!: THREE.Points;
  private pos!: Float32Array;
  private col!: Float32Array;
  private flow = 1;
  private energy = 0;
  private rng = seeded('magnetic-field');

  protected build(): void {
    this.setBackdrop('#040611', { color: '#040611', near: 18, far: 50 });
    this.setCamera([0, 1.0, 9.2], [0, 0, 0], 48);
    addLightRig(this.scene, { sky: 0x7fb8ff, ground: 0x100c2a, hemiIntensity: 0.5, keyColor: 0xbfe0ff, keyIntensity: 1.2, rimColor: 0xff6ad5, rimIntensity: 1.1 });

    const palette = [new THREE.Color(0x54d8ff), new THREE.Color(0x7a8cff), new THREE.Color(0xc06bff), new THREE.Color(0xff6ad5)];
    const Ls = [1.5, 2.3, 3.2, 4.2];
    const planes = 10;
    const thetaMin = 0.32;
    for (let li = 0; li < Ls.length; li++) {
      const L = Ls[li];
      for (let p = 0; p < planes; p++) {
        const phi = (p / planes) * Math.PI * 2 + 0.2;
        const pts: THREE.Vector3[] = [];
        const steps = 44;
        for (let s = 0; s <= steps; s++) {
          const theta = thetaMin + (s / steps) * (Math.PI - 2 * thetaMin);
          const r = L * Math.sin(theta) * Math.sin(theta);
          // Slight compression at the poles makes the dipole shape read clearly
          const x = r * Math.sin(theta) * Math.cos(phi);
          const y = r * Math.cos(theta) * 0.95;
          const z = r * Math.sin(theta) * Math.sin(phi);
          pts.push(new THREE.Vector3(x, y, z));
        }
        const color = palette[(li + Math.floor(p / 3)) % palette.length];
        const geo = new THREE.BufferGeometry().setFromPoints(pts);
        const mat = new THREE.LineBasicMaterial({ color, transparent: true, opacity: 0.42, blending: THREE.AdditiveBlending, depthWrite: false });
        const line = new THREE.Line(geo, mat);
        this.field.add(line);
        this.lines.push({ points: pts, line, color });
      }
    }

    // Charge particles flowing along the field lines
    const count = this.count(520);
    this.pos = new Float32Array(count * 3);
    this.col = new Float32Array(count * 3);
    for (let i = 0; i < count; i++) {
      const lineIndex = Math.floor(this.rng() * this.lines.length);
      const dir = this.rng() > 0.5 ? 1 : -1;
      this.particles.push({ lineIndex, u: this.rng(), speed: range(this.rng, 0.08, 0.24), dir });
      const c = this.lines[lineIndex].color;
      this.col[i * 3] = c.r;
      this.col[i * 3 + 1] = c.g;
      this.col[i * 3 + 2] = c.b;
    }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(this.pos, 3));
    geo.setAttribute('color', new THREE.BufferAttribute(this.col, 3));
    const tex = this.track(makeGlowTexture(64, 2.2));
    this.points = new THREE.Points(geo, new THREE.PointsMaterial({
      size: 0.17, map: tex, vertexColors: true, transparent: true, opacity: 0.95, depthWrite: false, blending: THREE.AdditiveBlending,
    }));
    this.points.frustumCulled = false;
    this.field.add(this.points);

    // Magnet poles
    const north = new THREE.Mesh(
      new THREE.SphereGeometry(0.32, 20, 14),
      new THREE.MeshBasicMaterial({ color: 0xff5a6e }),
    );
    north.position.y = 0.55;
    const south = new THREE.Mesh(
      new THREE.SphereGeometry(0.32, 20, 14),
      new THREE.MeshBasicMaterial({ color: 0x5a9cff }),
    );
    south.position.y = -0.55;
    this.field.add(north, south);
    const haloN = makeGlowSprite(tex, 0xff5a6e, 2.0, 0.7);
    haloN.position.y = 0.55;
    const haloS = makeGlowSprite(tex, 0x5a9cff, 2.0, 0.7);
    haloS.position.y = -0.55;
    this.field.add(haloN, haloS);
    this.scene.add(this.field);
  }

  protected tick(input: ExperienceInput, dt: number): void {
    const m = this.motion;
    const target = input.expand - input.contract;
    this.energy += (target - this.energy) * Math.min(1, dt * 3);
    this.flow += ((1 + Math.max(0, this.energy) * 2.6 + (input.pinch > 0.5 ? 2 : 0)) - this.flow) * Math.min(1, dt * 3);

    // The field tilts toward the hand like a compass needle
    const tiltY = input.active ? input.x * 0.8 : 0;
    const tiltX = input.active ? -input.y * 0.6 : 0;
    this.field.rotation.y += (tiltY + Math.sin(this.time * 0.15 * m) * 0.15 - this.field.rotation.y) * Math.min(1, dt * 2.4) + input.rotateDelta * 0.5;
    this.field.rotation.x += (tiltX - this.field.rotation.x) * Math.min(1, dt * 2.4);
    this.field.rotation.z = Math.sin(this.time * 0.2 * m) * 0.08;

    const tmp = new THREE.Vector3();
    for (let i = 0; i < this.particles.length; i++) {
      const p = this.particles[i];
      p.u += p.speed * this.flow * p.dir * dt;
      if (p.u > 1) p.u -= 1;
      if (p.u < 0) p.u += 1;
      const line = this.lines[p.lineIndex];
      sampleLine(line.points, p.u, tmp);
      // Particles pulse outward slightly on expansion
      const squeeze = 1 - Math.max(0, this.energy) * 0.08;
      this.pos[i * 3] = tmp.x * squeeze;
      this.pos[i * 3 + 1] = tmp.y;
      this.pos[i * 3 + 2] = tmp.z * squeeze;
    }
    const geo = this.points.geometry;
    (geo.getAttribute('position') as THREE.BufferAttribute).needsUpdate = true;

    // Line brightness reacts to the hand and palm state
    const glow = clue(0.38 + Math.max(0, this.energy) * 0.35 + (input.pinch > 0.5 ? 0.25 : 0));
    for (const l of this.lines) {
      (l.line.material as THREE.LineBasicMaterial).opacity = glow;
    }

    const release = Math.max(0, ...input.events.filter((e) => e.type === 'hold_release').map((e) => e.charge ?? 0));
    if (release > 0) {
      this.flow = 6;
      this.ctx.audio.blip(300, 0.3, 'sine', 0.06);
    }
    if (input.events.some((e) => e.type === 'confirm')) {
      this.flow = 5;
      this.ctx.audio.blip(780, 0.25, 'triangle', 0.05);
    }

    this.camera.position.z = 9.2 / Math.max(0.62, Math.min(1.8, input.scale));
    this.camera.position.x = Math.sin(this.time * 0.07 * m) * 0.6;
    this.camera.position.y = 1.0 + input.y * 0.4 * (input.active ? 0.4 : 0);
    this.camera.lookAt(0, 0, 0);
    void clamp01;
    void range;
  }
}

function clue(v: number): number {
  return Math.min(0.9, Math.max(0.15, v));
}

export default function create(ctx: ExperienceContext) {
  const xp = new MagneticField();
  xp.mount(ctx);
  return xp;
}
