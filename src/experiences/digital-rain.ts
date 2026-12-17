import {
  BaseExperience, THREE, seeded, range, clamp01,
  type ExperienceContext, type ExperienceInput,
} from './kit';

interface Column {
  x: number;
  z: number;
  speed: number;
  offset: number;
  accent: boolean;
}

const GLYPHS = 11;
const SPAN = 15;
const STEP = 0.44;

class DigitalRain extends BaseExperience {
  private mesh!: THREE.InstancedMesh;
  private columns: Column[] = [];
  private dummy = new THREE.Object3D();
  private color = new THREE.Color();
  private timeScale = 1;
  private flow = 0;
  private flash = 0;
  private rain = 0;
  private rng = seeded('digital-rain');
  private green = new THREE.Color(0x35ff8a);
  private dark = new THREE.Color(0x043b20);
  private headCol = new THREE.Color(0xd8ffe8);
  private gold = new THREE.Color(0xffc857);
  private darkGold = new THREE.Color(0x5a3b05);

  protected build(): void {
    this.setBackdrop('#010805', { color: '#010805', near: 9, far: 26 });
    this.setCamera([0, 0.3, 10.6], [0, 0, 0], 50);

    const colsX = 13;
    const colsZ = 3;
    for (let ix = 0; ix < colsX; ix++) {
      for (let iz = 0; iz < colsZ; iz++) {
        this.columns.push({
          x: (ix - (colsX - 1) / 2) * 0.92 + range(this.rng, -0.1, 0.1),
          z: (iz - 1) * 1.3 - 0.4,
          speed: range(this.rng, 1.8, 4.2),
          offset: this.rng() * SPAN,
          accent: (ix * 3 + iz) % 7 === 0,
        });
      }
    }
    const total = this.columns.length * GLYPHS;
    const geo = new THREE.BoxGeometry(0.17, 0.31, 0.17);
    const mat = new THREE.MeshBasicMaterial({ color: 0xffffff });
    this.mesh = new THREE.InstancedMesh(geo, mat, total);
    this.mesh.frustumCulled = false;
    this.scene.add(this.mesh);

    // Dark reflective floor
    const floor = new THREE.Mesh(
      new THREE.PlaneGeometry(26, 16),
      new THREE.MeshStandardMaterial({ color: 0x04140c, metalness: 0.8, roughness: 0.3 }),
    );
    floor.rotation.x = -Math.PI / 2;
    floor.position.set(0, -5.2, -1);
    this.scene.add(floor);
    this.scene.add(new THREE.AmbientLight(0x2a8f5c, 0.5));
    this.scene.add(new THREE.PointLight(0x3cff9a, 40, 18, 1.6).translateY(2));
  }

  protected tick(input: ExperienceInput, dt: number): void {
    const m = this.motion;
    // Time dilation: pinch slows the rain, palm accelerates it, fist dims it
    let scaleTarget = 1;
    if (input.pinch > 0.5 && input.active) scaleTarget = 0.08;
    else if (input.expand > 0.5) scaleTarget = 2.8;
    else if (input.contract > 0.5) scaleTarget = 0.35;
    if (this.flash > 0.1) scaleTarget += this.flash * 2;
    this.timeScale += (scaleTarget - this.timeScale) * Math.min(1, dt * 4);
    this.rain += dt * this.timeScale;
    this.flash = Math.max(0, this.flash - dt * 1.7);

    const px = input.x * 4.8;
    const pushStrength = input.active ? (0.55 + input.expand * 1.2) : 0;
    const brightness = input.contract > 0.5 ? 0.45 : 1 + this.flash * 0.6 + (input.expand > 0.5 ? 0.25 : 0);
    const t = this.time;

    for (let c = 0; c < this.columns.length; c++) {
      const col = this.columns[c];
      const dx = col.x - px;
      const dist = Math.abs(dx);
      const push = input.active ? Math.sign(dx || 1) * Math.exp(-dist * dist * 1.1) * pushStrength : 0;
      const x = col.x + push * 1.4;
      const headY = SPAN / 2 - ((this.rain * col.speed + col.offset) % SPAN);
      const speedBoost = input.active ? 1 + Math.exp(-dist * dist) * 1.2 : 1;

      for (let g = 0; g < GLYPHS; g++) {
        const idx = c * GLYPHS + g;
        let y = headY + g * STEP * speedBoost;
        y = ((y + SPAN / 2) % SPAN + SPAN) % SPAN - SPAN / 2;
        const flicker = 0.55 + 0.45 * Math.abs(Math.sin(t * 5 + idx * 2.3 + g));
        this.dummy.position.set(x + Math.sin(g * 1.3 + t * 0.8 + idx) * 0.025, y, col.z);
        this.dummy.rotation.set(0, Math.sin(t * 1.5 + idx) * 0.3, 0);
        this.dummy.scale.set(flicker, 1, 1);
        this.dummy.updateMatrix();
        this.mesh.setMatrixAt(idx, this.dummy.matrix);

        const fade = g === 0 ? 1 : Math.pow(Math.max(0, 1 - g / GLYPHS), 1.5) * 0.72;
        const nearBoost = input.active ? Math.exp(-dist * dist) * 0.4 : 0;
        const dim = clamp01(brightness * (0.55 + 0.45 * fade) + nearBoost * fade);
        if (g === 0) {
          if (col.accent) this.color.copy(this.gold).lerp(this.headCol, 0.55 * brightness);
          else this.color.copy(this.green).lerp(this.headCol, 0.6 * brightness);
        } else {
          const base = col.accent ? this.darkGold : this.dark;
          const bright = col.accent ? this.gold : this.green;
          this.color.copy(base).lerp(bright, clamp01(fade * 1.25 * brightness));
        }
        this.color.multiplyScalar(dim);
        this.mesh.setColorAt(idx, this.color);
      }
    }
    this.mesh.instanceMatrix.needsUpdate = true;
    if (this.mesh.instanceColor) this.mesh.instanceColor.needsUpdate = true;
    void m;

    for (const ev of input.events) {
      if (ev.type === 'hold_release' || ev.type === 'confirm') {
        this.flash = 1;
        this.ctx.audio.blip(ev.type === 'confirm' ? 660 : 260, 0.35, 'square', 0.03);
      }
    }

    this.camera.rotation.y += input.rotateDelta * 0.35;
    this.camera.rotation.x = -input.y * 0.12 * (input.active ? 1 : 0);
    this.camera.position.z = 10.6 / Math.max(0.62, Math.min(1.8, input.scale));
    this.camera.lookAt(0, 0, 0);
  }
}

export default function create(ctx: ExperienceContext) {
  const xp = new DigitalRain();
  xp.mount(ctx);
  return xp;
}
