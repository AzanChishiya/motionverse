import {
  BaseExperience, THREE, addLightRig, seeded, range, clamp, clamp01,
  type ExperienceContext, type ExperienceInput,
} from './kit';

const WIDTH = 9.4;
const DEPTH = 7.0;

class SandSculptor extends BaseExperience {
  private sand!: THREE.Mesh;
  private heights!: Float32Array;
  private cols = 0;
  private rows = 0;
  private cellW = 1;
  private cellD = 1;
  private colorAttr!: THREE.BufferAttribute;
  private posAttr!: THREE.BufferAttribute;
  private digCooldown = 0;
  private growCooldown = 0;
  private rng = seeded('sand-sculptor');
  private color = new THREE.Color();

  protected build(): void {
    this.setBackdrop('#141019', { color: '#1b1622', near: 12, far: 34 });
    this.setCamera([0, 5.0, 6.8], [0, 0.1, 0], 46);
    const rig = addLightRig(this.scene, { sky: 0xfff0d8, ground: 0x40342a, hemiIntensity: 0.75, keyColor: 0xffe0b0, keyIntensity: 2.6, rimColor: 0x8fb6ff, rimIntensity: 0.8 });
    rig.key.position.set(-5, 8, 5);

    const segX = this.ctx.quality.tier === 'low' ? 44 : 76;
    const segZ = this.ctx.quality.tier === 'low' ? 32 : 56;
    this.cols = segX + 1;
    this.rows = segZ + 1;
    this.cellW = WIDTH / segX;
    this.cellD = DEPTH / segZ;
    const geo = new THREE.PlaneGeometry(WIDTH, DEPTH, segX, segZ);
    geo.rotateX(-Math.PI / 2);
    this.heights = new Float32Array(this.cols * this.rows);
    for (let r = 0; r < this.rows; r++) {
      for (let c = 0; c < this.cols; c++) {
        const x = (c / segX - 0.5) * WIDTH;
        const z = (r / segZ - 0.5) * DEPTH;
        this.heights[r * this.cols + c] = 0.18 + Math.sin(x * 0.8) * Math.cos(z * 0.9) * 0.1 + range(this.rng, -0.02, 0.02);
      }
    }
    this.posAttr = geo.getAttribute('position') as THREE.BufferAttribute;
    const colors = new Float32Array(this.posAttr.count * 3);
    geo.setAttribute('color', new THREE.BufferAttribute(colors, 3));
    this.colorAttr = geo.getAttribute('color') as THREE.BufferAttribute;

    this.sand = new THREE.Mesh(geo, new THREE.MeshStandardMaterial({
      vertexColors: true, roughness: 0.95, metalness: 0.02, flatShading: false,
    }));
    this.scene.add(this.sand);

    // Wooden tray frame
    const wood = new THREE.MeshStandardMaterial({ color: 0x3a2618, roughness: 0.85 });
    const bars: Array<[number, number, number, number]> = [
      [0, -DEPTH / 2 - 0.15, WIDTH + 0.6, 0.3], [0, DEPTH / 2 + 0.15, WIDTH + 0.6, 0.3],
      [-WIDTH / 2 - 0.15, 0, 0.3, DEPTH + 0.6], [WIDTH / 2 + 0.15, 0, 0.3, DEPTH + 0.6],
    ];
    for (const [x, z, w, d] of bars) {
      const bar = new THREE.Mesh(new THREE.BoxGeometry(w, 0.42, d), wood);
      bar.position.set(x, 0.08, z);
      this.scene.add(bar);
    }

    // Bucket + spade props at the corner
    const bucket = new THREE.Mesh(
      new THREE.CylinderGeometry(0.34, 0.26, 0.5, 14, 1, true),
      new THREE.MeshStandardMaterial({ color: 0x3b82c4, roughness: 0.5, metalness: 0.4, side: THREE.DoubleSide }),
    );
    bucket.position.set(4.4, 0.25, 3.4);
    this.scene.add(bucket);
    const rim = new THREE.Mesh(new THREE.TorusGeometry(0.34, 0.03, 6, 20), new THREE.MeshStandardMaterial({ color: 0x9fc0e8, metalness: 0.7, roughness: 0.3 }));
    rim.rotation.x = Math.PI / 2;
    rim.position.set(4.4, 0.5, 3.4);
    this.scene.add(rim);
    const spadeHandle = new THREE.Mesh(new THREE.CylinderGeometry(0.035, 0.035, 1.0, 6), wood);
    spadeHandle.position.set(-4.5, 0.42, 3.5);
    spadeHandle.rotation.z = 0.9;
    this.scene.add(spadeHandle);
    const spade = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.42, 0.05), new THREE.MeshStandardMaterial({ color: 0xc0c8d4, metalness: 0.6, roughness: 0.35 }));
    spade.position.set(-4.72, 0.12, 3.5);
    spade.rotation.z = 0.9;
    this.scene.add(spade);

    // Tiny shell decorations
    for (let i = 0; i < 6; i++) {
      const shell = new THREE.Mesh(new THREE.TorusGeometry(0.09, 0.035, 5, 8, Math.PI), new THREE.MeshStandardMaterial({ color: 0xf2e2c8, roughness: 0.6 }));
      shell.position.set(range(this.rng, -3.8, 3.8), 0.22, range(this.rng, -2.8, 2.8));
      shell.rotation.set(-Math.PI / 2, 0, this.rng() * 3);
      this.scene.add(shell);
    }

    this.applyGeometry();
  }

  private heightAt(c: number, r: number): number {
    const cc = Math.max(0, Math.min(this.cols - 1, c));
    const rr = Math.max(0, Math.min(this.rows - 1, r));
    return this.heights[rr * this.cols + cc];
  }

  private applyGeometry(): void {
    const colors = this.colorAttr.array as Float32Array;
    const pos = this.posAttr;
    for (let r = 0; r < this.rows; r++) {
      for (let c = 0; c < this.cols; c++) {
        const idx = r * this.cols + c;
        const h = this.heights[idx];
        pos.setY(idx, h);
        const t = clamp01((h + 0.9) / 2.6);
        this.color.setHSL(0.095, 0.42 + t * 0.12, 0.3 + t * 0.38);
        colors[idx * 3] = this.color.r;
        colors[idx * 3 + 1] = this.color.g;
        colors[idx * 3 + 2] = this.color.b;
      }
    }
    this.posAttr.needsUpdate = true;
    this.colorAttr.needsUpdate = true;
    this.sand.geometry.computeVertexNormals();
  }

  private sculpt(wx: number, wz: number, amount: number, radius: number): void {
    const cx = Math.floor((wx / WIDTH + 0.5) * (this.cols - 1));
    const cz = Math.floor((wz / DEPTH + 0.5) * (this.rows - 1));
    const rad = Math.max(2, Math.round(radius / this.cellW));
    for (let dr = -rad; dr <= rad; dr++) {
      for (let dc = -rad; dc <= rad; dc++) {
        const c = cx + dc, r = cz + dr;
        if (c < 0 || c >= this.cols || r < 0 || r >= this.rows) continue;
        const dist = Math.hypot(dc * this.cellW, dr * this.cellD);
        if (dist > radius) continue;
        const w = Math.cos((dist / radius) * Math.PI * 0.5);
        const idx = r * this.cols + c;
        this.heights[idx] = clamp(this.heights[idx] + amount * w, -0.75, 1.75);
      }
    }
  }

  private relax(dt: number): void {
    // Light sand slumping so steep walls settle naturally
    const tmp = this.heights.slice();
    const k = Math.min(0.35, dt * 1.4);
    for (let r = 1; r < this.rows - 1; r++) {
      for (let c = 1; c < this.cols - 1; c++) {
        const idx = r * this.cols + c;
        const avg = (tmp[idx - 1] + tmp[idx + 1] + tmp[idx - this.cols] + tmp[idx + this.cols]) * 0.25;
        this.heights[idx] = tmp[idx] + (avg - tmp[idx]) * k;
      }
    }
  }

  protected tick(input: ExperienceInput, dt: number): void {
    void this.motion;
    const wx = input.x * (WIDTH * 0.44);
    const wz = -input.y * (DEPTH * 0.42);
    const active = input.active;
    const digging = input.contract > 0.5 || input.pinch > 0.5;
    const piling = input.expand > 0.5;
    this.digCooldown -= dt;

    if (active) {
      if (digging) {
        // Dig a crater: strong while pinching / fist
        this.sculpt(wx, wz, -1.6 * dt, 0.95);
      } else {
        // Default hand motion piles sand into a ridge; open palm piles faster and wider
        const mode = piling ? 1.0 : 0.55;
        this.sculpt(wx, wz, 1.15 * mode * dt, piling ? 1.15 : 0.8);
      }
    }

    // Keyboard / pointer fallback: pointer inside with button held digs, wheel raises
    if (input.pointer.down && Math.abs(input.pointer.dx) < 0.002) {
      // pointer down already counts as pinch through assembleInput, so digging is active
    }

    for (const ev of input.events) {
      if (ev.type === 'hold_release') {
        const strength = ev.charge ?? 0.6;
        this.sculpt(wx, wz, 1.6 * strength, 1.5);
        this.ctx.audio.thump(0.3);
      }
      if (ev.type === 'confirm') {
        // Smooth everything back toward the base dune
        for (let i = 0; i < this.heights.length; i++) this.heights[i] *= 0.55;
        this.ctx.audio.blip(420, 0.25, 'sine', 0.04);
      }
      if (ev.type === 'cancel') {
        for (let i = 0; i < this.heights.length; i++) this.heights[i] = 0.18;
        this.ctx.audio.blip(260, 0.25, 'triangle', 0.04);
      }
    }

    this.relax(dt);
    this.applyGeometry();

    void this.growCooldown;
    this.camera.position.x = Math.sin(this.time * 0.12) * 0.5 + input.x * 0.35 * (input.active ? 0.5 : 0);
    this.camera.position.z = 6.8 / Math.max(0.65, Math.min(1.8, input.scale));
    this.camera.position.y = 5.0 - input.y * 0.35 * (input.active ? 0.4 : 0);
    this.camera.lookAt(0, 0.1, 0);
  }
}

export default function create(ctx: ExperienceContext) {
  const xp = new SandSculptor();
  xp.mount(ctx);
  return xp;
}
