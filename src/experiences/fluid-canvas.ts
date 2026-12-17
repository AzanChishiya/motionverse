import {
  BaseExperience, THREE, makeGlowTexture, makeGlowSprite, seeded, range, clamp01,
  type ExperienceContext, type ExperienceInput,
} from './kit';

const W = 96;
const H = 64;
const N = W * H;

/**
 * Real-time ink painting: a CPU advection solver moves dye with a velocity field.
 * The result is uploaded to a DataTexture on a 3D canvas plane every frame.
 */
class FluidCanvas extends BaseExperience {
  private tex!: THREE.DataTexture;
  private data!: Uint8Array;
  private r = new Float32Array(N);
  private g = new Float32Array(N);
  private b = new Float32Array(N);
  private u = new Float32Array(N);
  private v = new Float32Array(N);
  private r2 = new Float32Array(N);
  private g2 = new Float32Array(N);
  private b2 = new Float32Array(N);
  private u2 = new Float32Array(N);
  private v2 = new Float32Array(N);
  private prevX = 0;
  private prevY = 0;
  private hasPrev = false;
  private hue = 0.55;
  private clearing = false;
  private idleSplat = 0.5;
  private color = new THREE.Color();
  private rng = seeded('fluid-canvas');

  protected build(): void {
    this.setBackdrop('#04050c', { color: '#05060f', near: 14, far: 34 });
    this.setCamera([0, 0.15, 8.6], [0, 0, 0], 46);

    this.data = new Uint8Array(N * 4);
    for (let i = 0; i < N; i++) this.data[i * 4 + 3] = 255;
    this.tex = new THREE.DataTexture(this.data, W, H, THREE.RGBAFormat);
    this.tex.magFilter = THREE.LinearFilter;
    this.tex.minFilter = THREE.LinearFilter;
    this.tex.colorSpace = THREE.SRGBColorSpace;
    this.tex.needsUpdate = true;
    this.track(this.tex);

    const plane = new THREE.Mesh(
      new THREE.PlaneGeometry(10.4, 6.93),
      new THREE.MeshBasicMaterial({ map: this.tex, toneMapped: false }),
    );
    this.scene.add(plane);

    // Frame
    const frameMat = new THREE.MeshStandardMaterial({ color: 0x1c2030, roughness: 0.4, metalness: 0.7 });
    const frameParts: Array<[number, number, number, number]> = [
      [0, 3.56, 10.7, 0.2], [0, -3.56, 10.7, 0.2], [-5.25, 0, 0.2, 7.3], [5.25, 0, 0.2, 7.3],
    ];
    for (const [x, y, w, h] of frameParts) {
      const bar = new THREE.Mesh(new THREE.BoxGeometry(w, h, 0.24), frameMat);
      bar.position.set(x, y, -0.16);
      this.scene.add(bar);
    }
    this.scene.add(new THREE.AmbientLight(0x9fb0ff, 0.6));
    const glow = makeGlowSprite(this.track(makeGlowTexture(64, 2.0)), 0x5f7cff, 12, 0.16);
    glow.position.set(0, 0, -1.5);
    this.scene.add(glow);

    // Seed the canvas with soft ink blooms so it never starts empty
    for (let k = 0; k < 10; k++) {
      const cx = Math.floor(range(this.rng, 10, W - 10));
      const cy = Math.floor(range(this.rng, 8, H - 8));
      this.color.setHSL(0.5 + this.rng() * 0.4, 0.85, 0.55);
      this.splat(cx, cy, 9, this.color.r * 0.85, this.color.g * 0.85, this.color.b * 0.85);
    }
    this.upload();
  }

  private splat(cx: number, cy: number, radius: number, r: number, g: number, b: number): void {
    const r2 = radius * radius;
    for (let dy = -radius; dy <= radius; dy++) {
      for (let dx = -radius; dx <= radius; dx++) {
        const x = Math.round(cx + dx), y = Math.round(cy + dy);
        if (x < 0 || x >= W || y < 0 || y >= H) continue;
        const d2 = dx * dx + dy * dy;
        if (d2 > r2) continue;
        const w = 1 - d2 / r2;
        const i = y * W + x;
        this.r[i] = Math.min(1, this.r[i] + r * w);
        this.g[i] = Math.min(1, this.g[i] + g * w);
        this.b[i] = Math.min(1, this.b[i] + b * w);
      }
    }
  }

  private upload(): void {
    const d = this.data;
    // Faint indigo paper tone so the dark frame is visible as a canvas instead of pure black.
    const pr = 12, pg = 16, pb = 38;
    for (let i = 0; i < N; i++) {
      d[i * 4] = Math.min(255, pr + Math.round(this.r[i] * 255));
      d[i * 4 + 1] = Math.min(255, pg + Math.round(this.g[i] * 255));
      d[i * 4 + 2] = Math.min(255, pb + Math.round(this.b[i] * 255));
    }
    this.tex.needsUpdate = true;
  }

  private sample(arr: Float32Array, x: number, y: number): number {
    const cx = Math.max(0, Math.min(W - 1.001, x));
    const cy = Math.max(0, Math.min(H - 1.001, y));
    const x0 = Math.floor(cx), y0 = Math.floor(cy);
    const fx = cx - x0, fy = cy - y0;
    const i00 = y0 * W + x0;
    const i10 = i00 + 1;
    const i01 = i00 + W;
    const i11 = i01 + 1;
    return (arr[i00] * (1 - fx) + arr[i10] * fx) * (1 - fy) + (arr[i01] * (1 - fx) + arr[i11] * fx) * fy;
  }

  protected tick(input: ExperienceInput, dt: number): void {
    const step = Math.min(0.033, Math.max(0.008, dt));
    const px = clamp01((input.x + 1) / 2) * (W - 1);
    const py = clamp01((input.y + 1) / 2) * (H - 1);
    const t = this.time;

    // Hue drifts over time and with the hand's vertical position
    this.hue = (this.hue + step * 0.03 + (input.active ? input.y * step * 0.08 : 0)) % 1;
    this.color.setHSL(this.hue, 0.9, 0.56);

    if (input.active) {
      const dx = this.hasPrev ? px - this.prevX : 0;
      const dy = this.hasPrev ? py - this.prevY : 0;
      const strength = input.pinch > 0.5 ? 1.5 : input.expand > 0.5 ? 1.1 : 0.75;
      const radius = input.pinch > 0.5 ? 5 : input.expand > 0.5 ? 7 : 4;
      this.splat(Math.round(px), Math.round(py), radius, this.color.r * 0.22 * strength, this.color.g * 0.22 * strength, this.color.b * 0.22 * strength);
      // Inject velocity from pointer motion plus a gentle vortex
      const ci = Math.round(py) * W + Math.round(px);
      for (let oy = -4; oy <= 4; oy++) {
        for (let ox = -4; ox <= 4; ox++) {
          const x = Math.round(px + ox), y = Math.round(py + oy);
          if (x < 0 || x >= W || y < 0 || y >= H) continue;
          const i = y * W + x;
          const fall = Math.exp(-(ox * ox + oy * oy) * 0.08);
          this.u[i] += (dx * 3.2 - oy * 0.9) * fall * strength;
          this.v[i] += (dy * 3.2 + ox * 0.9) * fall * strength;
        }
      }
      void ci;
      this.prevX = px;
      this.prevY = py;
      this.hasPrev = true;
    } else {
      this.hasPrev = false;
    }

    for (const ev of input.events) {
      if (ev.type === 'hold_release' || ev.type === 'confirm') {
        const strength = ev.type === 'confirm' ? 1 : ev.charge ?? 0.6;
        const cx = Math.round(px), cy = Math.round(py);
        this.color.setHSL((this.hue + 0.25) % 1, 0.95, 0.6);
        this.splat(cx, cy, Math.round(6 + strength * 6), this.color.r * 0.5, this.color.g * 0.5, this.color.b * 0.5);
        for (let oy = -8; oy <= 8; oy++) {
          for (let ox = -8; ox <= 8; ox++) {
            const x = cx + ox, y = cy + oy;
            if (x < 0 || x >= W || y < 0 || y >= H) continue;
            const d = Math.hypot(ox, oy) + 0.5;
            const i = y * W + x;
            this.u[i] += (ox / d) * 26 * strength;
            this.v[i] += (oy / d) * 26 * strength;
          }
        }
        this.ctx.audio.blip(ev.type === 'confirm' ? 780 : 420, 0.3, 'sine', 0.05);
      }
      if (ev.type === 'cancel') {
        this.clearing = true;
        this.ctx.audio.blip(240, 0.25, 'triangle', 0.04);
      }
    }

    // Slow ambient ink blooms painted by the "brush" when nobody is interacting.
    this.idleSplat -= step;
    if (this.idleSplat <= 0 && !input.active) {
      this.idleSplat = range(this.rng, 0.7, 1.3);
      const cx = Math.floor(range(this.rng, 10, W - 10));
      const cy = Math.floor(range(this.rng, 8, H - 8));
      this.color.setHSL((this.hue + this.rng() * 0.5) % 1, 0.9, 0.58);
      const rad = Math.round(range(this.rng, 4, 7));
      this.splat(cx, cy, rad, this.color.r * 0.42, this.color.g * 0.42, this.color.b * 0.42);
      for (let oy = -rad; oy <= rad; oy++) {
        for (let ox = -rad; ox <= rad; ox++) {
          const x = cx + ox, y = cy + oy;
          if (x < 0 || x >= W || y < 0 || y >= H) continue;
          const d = Math.hypot(ox, oy) + 0.5;
          const i = y * W + x;
          this.u[i] += (ox / d) * 9;
          this.v[i] += (oy / d) * 9;
        }
      }
    }

    // Ambient curl-like drift keeps the ink alive even without input
    for (let y = 0; y < H; y++) {
      for (let x = 0; x < W; x++) {
        const i = y * W + x;
        this.u[i] += (Math.sin(y * 0.16 + t * 0.7) * 0.6 + Math.cos(x * 0.13 - t * 0.5) * 0.4) * step * 5;
        this.v[i] += (Math.sin(x * 0.15 + t * 0.6) * 0.6 - Math.cos(y * 0.12 - t * 0.4) * 0.3) * step * 5;
      }
    }

    // Semi-Lagrangian advection of dye and velocity
    const decay = this.clearing ? 0.86 : 0.9992;
    const velDecay = 0.975;
    for (let y = 0; y < H; y++) {
      for (let x = 0; x < W; x++) {
        const i = y * W + x;
        const vx = this.u[i], vy = this.v[i];
        const sx = x - vx * step;
        const sy = y - vy * step;
        this.r2[i] = this.sample(this.r, sx, sy) * decay;
        this.g2[i] = this.sample(this.g, sx, sy) * decay;
        this.b2[i] = this.sample(this.b, sx, sy) * decay;
        this.u2[i] = this.sample(this.u, sx, sy) * velDecay;
        this.v2[i] = this.sample(this.v, sx, sy) * velDecay;
      }
    }
    [this.r, this.r2] = [this.r2, this.r];
    [this.g, this.g2] = [this.g2, this.g];
    [this.b, this.b2] = [this.b2, this.b];
    [this.u, this.u2] = [this.u2, this.u];
    [this.v, this.v2] = [this.v2, this.v];

    if (this.clearing) {
      let max = 0;
      for (let i = 0; i < N; i++) max = Math.max(max, this.r[i], this.g[i], this.b[i]);
      if (max < 0.02) {
        this.r.fill(0); this.g.fill(0); this.b.fill(0);
        this.clearing = false;
      }
    }
    this.upload();

    this.camera.position.x = Math.sin(t * 0.08) * 0.35 + input.x * 0.25 * (input.active ? 0.4 : 0);
    this.camera.position.y = 0.15 + input.y * 0.2 * (input.active ? 0.4 : 0);
    this.camera.position.z = 8.6 / Math.max(0.62, Math.min(1.8, input.scale));
    this.camera.lookAt(0, 0, 0);
  }
}

export default function create(ctx: ExperienceContext) {
  const xp = new FluidCanvas();
  xp.mount(ctx);
  return xp;
}
