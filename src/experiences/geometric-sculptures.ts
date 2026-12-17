import {
  BaseExperience, THREE, applyGradientEnvironment, makeGlowTexture, makeGlowSprite, seeded, range, clamp01,
  type ExperienceContext, type ExperienceInput,
} from './kit';

const LAYOUTS = ['orbit', 'helix', 'lattice'] as const;

interface Piece {
  mesh: THREE.Mesh;
  phase: number;
  spin: THREE.Vector3;
  target: THREE.Vector3;
  homeScale: number;
}

class GeometricSculptures extends BaseExperience {
  private group = new THREE.Group();
  private pieces: Piece[] = [];
  private layoutIndex = 0;
  private energy = 0;
  private burst = 0;
  private selected = -1;
  private rng = seeded('geometric-sculptures');

  protected build(): void {
    this.setBackdrop('#0a0b14', { color: '#0b0c17', near: 16, far: 40 });
    this.setCamera([0, 1.4, 10], [0, 0.4, 0], 48);
    const env = applyGradientEnvironment(this.scene, '#e8eeff', '#8295c8', '#141a2c');
    this.track(env);
    this.scene.add(new THREE.AmbientLight(0xbfd0ff, 0.3));
    const key = new THREE.PointLight(0xffe2b8, 140, 30, 1.6);
    key.position.set(4, 5, 6);
    const rim = new THREE.PointLight(0x7a8cff, 120, 30, 1.6);
    rim.position.set(-5, -2, 4);
    this.scene.add(key, rim);

    const gold = new THREE.MeshStandardMaterial({ color: 0xe8c27a, metalness: 0.9, roughness: 0.2, envMapIntensity: 1.3 });
    const teal = new THREE.MeshStandardMaterial({ color: 0x4fd8d0, metalness: 0.75, roughness: 0.18, envMapIntensity: 1.3 });
    const magenta = new THREE.MeshStandardMaterial({ color: 0xd05aa8, metalness: 0.8, roughness: 0.22, envMapIntensity: 1.3 });
    const ivory = new THREE.MeshStandardMaterial({ color: 0xe8ecf5, metalness: 0.85, roughness: 0.15, envMapIntensity: 1.4 });
    const mats = [gold, teal, magenta, ivory];
    const geos = [
      new THREE.OctahedronGeometry(0.5, 0),
      new THREE.IcosahedronGeometry(0.52, 0),
      new THREE.TetrahedronGeometry(0.62, 0),
      new THREE.BoxGeometry(0.62, 0.62, 0.62),
      new THREE.DodecahedronGeometry(0.48, 0),
      new THREE.TorusKnotGeometry(0.34, 0.12, 64, 8),
    ];

    const count = 21;
    for (let i = 0; i < count; i++) {
      const geo = geos[i % geos.length];
      const mesh = new THREE.Mesh(geo, mats[i % mats.length]);
      const piece: Piece = {
        mesh,
        phase: this.rng() * Math.PI * 2,
        spin: new THREE.Vector3(range(this.rng, -0.7, 0.7), range(this.rng, -0.9, 0.9), range(this.rng, -0.5, 0.5)),
        target: new THREE.Vector3(),
        homeScale: range(this.rng, 0.85, 1.4),
      };
      mesh.scale.setScalar(piece.homeScale);
      this.pieces.push(piece);
      this.group.add(mesh);
    }
    this.computeTargets();
    this.pieces.forEach((p) => p.mesh.position.copy(p.target));
    this.scene.add(this.group);

    const glow = makeGlowSprite(this.track(makeGlowTexture(64, 2.0)), 0x7a9cff, 8, 0.16);
    glow.position.z = -3;
    this.scene.add(glow);
  }

  private computeTargets(): void {
    const layout = LAYOUTS[this.layoutIndex];
    this.pieces.forEach((p, i) => {
      const n = this.pieces.length;
      if (layout === 'orbit') {
        const ring = i % 3;
        const a = (i / n) * Math.PI * 2 + ring * 0.5;
        const radius = 2.0 + ring * 1.1;
        p.target.set(Math.cos(a) * radius, Math.sin(a * 1.5) * 0.9 + (ring - 1) * 0.7, Math.sin(a) * radius * 0.55);
      } else if (layout === 'helix') {
        const t = i / (n - 1);
        const a = t * Math.PI * 3.6;
        p.target.set(Math.cos(a) * 2.1, (t - 0.5) * 5.2, Math.sin(a) * 2.1);
      } else {
        const col = i % 3;
        const row = Math.floor(i / 3) % 3;
        const depth = Math.floor(i / 9);
        p.target.set((col - 1) * 1.75, (row - 1) * 1.75, (depth - 1) * 1.9);
      }
    });
  }

  protected tick(input: ExperienceInput, dt: number): void {
    const m = this.motion;
    const target = input.expand - input.contract;
    this.energy += (target - this.energy) * Math.min(1, dt * 3);
    this.burst = Math.max(0, this.burst - dt * 1.3);

    const pointer = new THREE.Vector3(input.x * 4.2, input.y * 2.8 + 0.4, 1.6);

    // Grab the piece nearest to the hand while pinching
    if (input.pinch > 0.5 && input.active) {
      if (this.selected < 0) {
        let best = 1.6;
        this.pieces.forEach((p, i) => {
          const d = p.mesh.position.distanceTo(pointer);
          if (d < best) { best = d; this.selected = i; }
        });
        if (this.selected >= 0) this.ctx.audio.blip(620, 0.1, 'triangle', 0.04);
      }
    } else {
      this.selected = -1;
    }

    for (const ev of input.events) {
      if (ev.type === 'confirm') {
        this.layoutIndex = (this.layoutIndex + 1) % LAYOUTS.length;
        this.computeTargets();
        this.ctx.audio.blip(520 + this.layoutIndex * 120, 0.25, 'triangle', 0.05);
      }
      if (ev.type === 'hold_release') {
        this.burst = ev.charge ?? 0.7;
        this.ctx.audio.thump(0.5);
      }
    }

    this.group.rotation.y += input.rotateDelta * 0.7 + dt * 0.12 * m;
    this.group.rotation.x = Math.sin(this.time * 0.25 * m) * 0.08 + input.y * 0.12 * (input.active ? 0.5 : 0);
    const spread = 1 + Math.max(0, this.energy) * 0.2 + this.burst * 0.28;

    this.pieces.forEach((p, i) => {
      const isSelected = i === this.selected;
      const targetPos = isSelected
        ? pointer.clone()
        : p.target.clone().multiplyScalar(spread);
      if (!isSelected) {
        targetPos.x += Math.sin(this.time * 0.7 * m + p.phase) * 0.1;
        targetPos.y += Math.cos(this.time * 0.6 * m + p.phase * 1.3) * 0.1;
      }
      p.mesh.position.lerp(targetPos, Math.min(1, dt * (isSelected ? 14 : 3.2)));
      p.mesh.rotation.x += p.spin.x * dt * (1 + this.burst * 3) * m;
      p.mesh.rotation.y += p.spin.y * dt * (1 + this.burst * 3) * m;
      p.mesh.rotation.z += p.spin.z * dt * m;
      const scaleTarget = p.homeScale * (isSelected ? 1.55 : 1) * (1 + this.burst * 0.25);
      p.mesh.scale.setScalar(p.mesh.scale.x + (scaleTarget - p.mesh.scale.x) * Math.min(1, dt * 6));
    });

    this.camera.position.x = Math.sin(this.time * 0.08 * m) * 1.2;
    this.camera.position.y = 1.4 + input.y * 0.5 * (input.active ? 0.5 : 0);
    this.camera.position.z = 10 / Math.max(0.62, Math.min(1.8, input.scale));
    this.camera.lookAt(0, 0.4, 0);
    void clamp01;
  }
}

export default function create(ctx: ExperienceContext) {
  const xp = new GeometricSculptures();
  xp.mount(ctx);
  return xp;
}
