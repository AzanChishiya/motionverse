import {
  BaseExperience, THREE, seeded, range, clamp01,
  type ExperienceContext, type ExperienceInput,
} from './kit';

const RINGS = 50;
const DEPTH = 70;

class InfiniteTunnel extends BaseExperience {
  private rings!: THREE.InstancedMesh;
  private ringBaseZ: number[] = [];
  private shapes!: THREE.InstancedMesh;
  private shapeBase: Array<{ x: number; y: number; z: number; rot: number; scale: number }> = [];
  private farGlow!: THREE.Sprite;
  private travel = 0;
  private speed = 12;
  private bank = 0;
  private zoom = 1;
  private flash = 0;
  private rng = seeded('infinite-tunnel');

  protected build(): void {
    this.setBackdrop('#03050f', { color: '#040713', near: 5, far: 75 });
    this.setCamera([0, 0, 5.2], [0, 0, -20], 70);

    // Diamond frames (4-sided torus) racing toward the camera
    const ringGeo = new THREE.TorusGeometry(2.5, 0.1, 4, 4);
    const ringMat = new THREE.MeshBasicMaterial({ color: 0xffffff });
    this.rings = new THREE.InstancedMesh(ringGeo, ringMat, RINGS);
    const palette = [0x5fe8ff, 0xffd166, 0xa46bff, 0x5cffb0, 0xff6ad5];
    const color = new THREE.Color();
    for (let i = 0; i < RINGS; i++) {
      this.ringBaseZ.push((i / RINGS) * DEPTH);
      this.rings.setColorAt(i, color.setHex(palette[i % palette.length]));
    }
    if (this.rings.instanceColor) this.rings.instanceColor.needsUpdate = true;
    this.rings.frustumCulled = false;
    this.scene.add(this.rings);

    // Floating octahedra along the tunnel walls
    const SHAPES = 16;
    this.shapes = new THREE.InstancedMesh(
      new THREE.OctahedronGeometry(0.22, 0),
      new THREE.MeshBasicMaterial({ color: 0xffffff }),
      SHAPES,
    );
    for (let i = 0; i < SHAPES; i++) {
      const a = (i / SHAPES) * Math.PI * 2;
      this.shapeBase.push({ x: Math.cos(a) * 1.55, y: Math.sin(a) * 1.55, z: (i / SHAPES) * DEPTH, rot: this.rng() * 6, scale: range(this.rng, 0.6, 1.4) });
      this.shapes.setColorAt(i, color.setHex(palette[(i + 2) % palette.length]));
    }
    if (this.shapes.instanceColor) this.shapes.instanceColor.needsUpdate = true;
    this.shapes.frustumCulled = false;
    this.scene.add(this.shapes);

    // Light at the end of the tunnel
    this.farGlow = new THREE.Sprite(new THREE.SpriteMaterial({ color: 0xbfe8ff, transparent: true, opacity: 0.85, blending: THREE.AdditiveBlending, depthWrite: false }));
    this.farGlow.position.set(0, 0, -DEPTH + 4);
    this.farGlow.scale.setScalar(12);
    this.scene.add(this.farGlow);
  }

  protected tick(input: ExperienceInput, dt: number): void {
    const m = this.motion;
    let speedTarget = 12;
    if (input.expand > 0.5) speedTarget = 32;
    else if (input.contract > 0.5) speedTarget = 3.5;
    if (this.flash > 0) speedTarget += this.flash * 40;
    this.speed += (speedTarget - this.speed) * Math.min(1, dt * 2.6);
    const move = this.speed * dt * (0.6 + 0.4 * m);
    this.travel += move;
    this.flash = Math.max(0, this.flash - dt * 1.5);
    this.bank += input.rotateDelta * 0.6 + (input.gesture === 'circular' ? dt * 1.4 : 0);
    this.zoom += ((input.pinch > 0.5 ? 0.72 : 1) - this.zoom) * Math.min(1, dt * 3);

    const dummy = new THREE.Object3D();
    for (let i = 0; i < RINGS; i++) {
      const z = ((this.ringBaseZ[i] + this.travel) % DEPTH) - DEPTH + 4;
      const wobble = Math.sin(z * 0.14 + this.time * 0.5);
      dummy.position.set(wobble * 0.3, Math.cos(z * 0.11 - this.time * 0.4) * 0.24, z);
      dummy.rotation.set(0, 0, z * 0.025 + this.bank + Math.floor((this.travel / 8 + i) % 2) * Math.PI * 0.25);
      const s = this.zoom * (1 + Math.sin(this.travel * 0.08 + i * 0.7) * 0.13);
      dummy.scale.set(s * (1 + 0.15 * wobble), s, s);
      dummy.updateMatrix();
      this.rings.setMatrixAt(i, dummy.matrix);
    }
    this.rings.instanceMatrix.needsUpdate = true;

    for (let i = 0; i < this.shapeBase.length; i++) {
      const b = this.shapeBase[i];
      const z = ((b.z + this.travel * 0.8) % DEPTH) - DEPTH + 4;
      const a = b.rot + this.travel * 0.05;
      dummy.position.set(Math.cos(a) * 1.5 * this.zoom, Math.sin(a) * 1.5 * this.zoom, z);
      dummy.rotation.set(a, a * 1.3, 0);
      dummy.scale.setScalar(b.scale * this.zoom * (1 + this.flash * 0.6));
      dummy.updateMatrix();
      this.shapes.setMatrixAt(i, dummy.matrix);
    }
    this.shapes.instanceMatrix.needsUpdate = true;

    const targetFov = 66 + Math.min(70, this.speed) * 0.18;
    this.camera.fov += (targetFov - this.camera.fov) * Math.min(1, dt * 3);
    this.camera.updateProjectionMatrix();
    this.camera.up.set(Math.sin(this.bank * 0.4), Math.cos(this.bank * 0.4), 0);
    this.camera.position.set(input.x * 0.3 * (input.active ? 1 : 0), input.y * 0.3 * (input.active ? 1 : 0), 5.2);
    this.camera.lookAt(0, 0, -20);
    this.farGlow.scale.setScalar(11 + this.flash * 12);
    (this.farGlow.material as THREE.SpriteMaterial).opacity = 0.65 + this.flash * 0.35;

    for (const ev of input.events) {
      if (ev.type === 'hold_release' || ev.type === 'confirm') {
        this.flash = ev.type === 'confirm' ? 0.7 : ev.charge ?? 0.7;
        this.ctx.audio.blip(ev.type === 'confirm' ? 900 : 300, 0.35, 'triangle', 0.05);
      }
    }
    void clamp01;
  }
}

export default function create(ctx: ExperienceContext) {
  const xp = new InfiniteTunnel();
  xp.mount(ctx);
  return xp;
}
