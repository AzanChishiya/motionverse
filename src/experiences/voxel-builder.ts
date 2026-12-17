import {
  BaseExperience, THREE, applyGradientEnvironment, makeGlowTexture, makeGlowSprite, seeded, clamp01,
  type ExperienceContext, type ExperienceInput,
} from './kit';

const GRID = 9;
const CELL = 0.5;
const MAX_HEIGHT = 5;
const MAX_VOXELS = 380;
const PALETTE = [0xff6b6b, 0xffb347, 0xffe066, 0x7dffb2, 0x5fe8ff, 0x7a8cff, 0xd06bff, 0xff8ad8, 0xf2f4f8];

interface Voxel {
  col: number;
  row: number;
  level: number;
  color: number;
}

class VoxelBuilder extends BaseExperience {
  private board = new THREE.Group();
  private voxels: Voxel[] = [];
  private heights = new Int8Array(GRID * GRID);
  private mesh!: THREE.InstancedMesh;
  private ghost!: THREE.Mesh;
  private ghostMat!: THREE.MeshBasicMaterial;
  private colorIndex = 4;
  private targetCol = 4;
  private targetRow = 4;
  private removeTimer = 0;
  private yaw = 0;
  private dummy = new THREE.Object3D();
  private color = new THREE.Color();
  private rng = seeded('voxel-builder');

  protected build(): void {
    this.setBackdrop('#060814', { color: '#080b1c', near: 16, far: 40 });
    this.setCamera([0, 5.6, 7.4], [0, 0.8, 0], 46);
    const env = applyGradientEnvironment(this.scene, '#dbe8ff', '#7a8fc0', '#101828');
    this.track(env);
    this.scene.add(new THREE.AmbientLight(0xbfd0ff, 0.45));
    const key = new THREE.PointLight(0xffffff, 120, 30, 1.6);
    key.position.set(4, 7, 5);
    const rim = new THREE.PointLight(0x6f8cff, 90, 30, 1.6);
    rim.position.set(-5, 3, -4);
    this.scene.add(key, rim);

    // Base plate + grid
    const plate = new THREE.Mesh(
      new THREE.BoxGeometry(GRID * CELL + 0.5, 0.14, GRID * CELL + 0.5),
      new THREE.MeshStandardMaterial({ color: 0x141a32, roughness: 0.5, metalness: 0.5 }),
    );
    plate.position.y = -0.08;
    this.board.add(plate);
    const grid = new THREE.GridHelper(GRID * CELL, GRID, 0x6f8cff, 0x2a3560);
    grid.position.y = 0.002;
    (grid.material as THREE.Material).transparent = true;
    (grid.material as THREE.Material).opacity = 0.55;
    this.board.add(grid);

    // Voxel instances
    const geo = new THREE.BoxGeometry(CELL * 0.92, CELL * 0.92, CELL * 0.92);
    const mat = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.42, metalness: 0.12, envMapIntensity: 1.1 });
    this.mesh = new THREE.InstancedMesh(geo, mat, MAX_VOXELS);
    this.mesh.count = 0;
    this.mesh.frustumCulled = false;
    this.board.add(this.mesh);

    // Ghost preview cube
    this.ghostMat = new THREE.MeshBasicMaterial({ color: PALETTE[this.colorIndex], transparent: true, opacity: 0.35 });
    this.ghost = new THREE.Mesh(new THREE.BoxGeometry(CELL * 0.98, CELL * 0.98, CELL * 0.98), this.ghostMat);
    this.board.add(this.ghost);

    // Starter arrangement so the board is not empty
    this.placeAt(4, 4, 4);
    this.placeAt(3, 4, 5);
    this.placeAt(5, 4, 5);
    this.placeAt(4, 3, 5);
    this.placeAt(4, 5, 6);
    this.placeAt(4, 4, 4);

    this.scene.add(this.board);
    const glow = makeGlowSprite(this.track(makeGlowTexture(64, 2.0)), 0x5f7cff, 11, 0.14);
    glow.position.set(0, 1, -4);
    this.scene.add(glow);
  }

  private cellIndex(col: number, row: number): number {
    return row * GRID + col;
  }

  private worldOf(col: number, row: number, level: number): [number, number, number] {
    return [
      (col - (GRID - 1) / 2) * CELL,
      level * CELL + CELL / 2,
      (row - (GRID - 1) / 2) * CELL,
    ];
  }

  private writeInstance(index: number): void {
    const v = this.voxels[index];
    const [x, y, z] = this.worldOf(v.col, v.row, v.level);
    this.dummy.position.set(x, y, z);
    this.dummy.rotation.set(0, 0, 0);
    this.dummy.scale.setScalar(1);
    this.dummy.updateMatrix();
    this.mesh.setMatrixAt(index, this.dummy.matrix);
    this.mesh.setColorAt(index, this.color.setHex(PALETTE[v.color % PALETTE.length]));
    this.mesh.instanceMatrix.needsUpdate = true;
    if (this.mesh.instanceColor) this.mesh.instanceColor.needsUpdate = true;
  }

  private placeAt(col: number, row: number, colorIndex: number): boolean {
    if (col < 0 || col >= GRID || row < 0 || row >= GRID) return false;
    const ci = this.cellIndex(col, row);
    if (this.heights[ci] >= MAX_HEIGHT || this.voxels.length >= MAX_VOXELS) return false;
    const level = this.heights[ci];
    this.heights[ci] = level + 1;
    this.voxels.push({ col, row, level, color: colorIndex });
    this.mesh.count = this.voxels.length;
    this.writeInstance(this.voxels.length - 1);
    return true;
  }

  private removeTop(col: number, row: number): boolean {
    if (col < 0 || col >= GRID || row < 0 || row >= GRID) return false;
    const ci = this.cellIndex(col, row);
    if (this.heights[ci] <= 0) return false;
    const level = this.heights[ci] - 1;
    const idx = this.voxels.findIndex((v) => v.col === col && v.row === row && v.level === level);
    if (idx < 0) return false;
    const last = this.voxels.length - 1;
    if (idx !== last) {
      this.voxels[idx] = this.voxels[last];
      this.writeInstance(idx);
    }
    this.voxels.pop();
    this.heights[ci] = level;
    this.mesh.count = this.voxels.length;
    return true;
  }

  protected tick(input: ExperienceInput, dt: number): void {
    const m = this.motion;
    this.yaw += input.rotateDelta * 0.6;
    this.board.rotation.y = this.yaw;

    // Map the pointer/hand into board-local grid coordinates
    const wx = input.x * 3.6;
    const wz = -input.y * 2.7;
    const cos = Math.cos(-this.yaw), sin = Math.sin(-this.yaw);
    const lx = wx * cos - wz * sin;
    const lz = wx * sin + wz * cos;
    const col = Math.max(0, Math.min(GRID - 1, Math.round(lx / CELL + (GRID - 1) / 2)));
    const row = Math.max(0, Math.min(GRID - 1, Math.round(lz / CELL + (GRID - 1) / 2)));
    this.targetCol = col;
    this.targetRow = row;
    const level = this.heights[this.cellIndex(col, row)];
    const [gx, gy, gz] = this.worldOf(col, row, Math.min(MAX_HEIGHT - 1, level));
    this.ghost.position.set(gx, gy, gz);
    this.ghost.visible = input.active && level < MAX_HEIGHT;
    this.ghostMat.color.setHex(PALETTE[this.colorIndex]);
    this.ghostMat.opacity = 0.28 + Math.sin(this.time * 5) * 0.1;
    this.ghost.rotation.y = Math.sin(this.time * 2) * 0.08;

    // Place blocks
    for (const ev of input.events) {
      if (ev.type === 'click' || ev.type === 'pinch_start' || ev.type === 'confirm') {
        if (this.placeAt(col, row, this.colorIndex)) {
          this.ctx.audio.blip(420 + level * 70, 0.12, 'triangle', 0.05);
        }
      }
      if (ev.type === 'cancel') {
        if (this.removeTop(col, row)) this.ctx.audio.blip(240, 0.12, 'sine', 0.05);
      }
      if (ev.type === 'hold_release') {
        // Charged hold drops a small tower
        const n = 1 + Math.round((ev.charge ?? 0.5) * 2);
        for (let i = 0; i < n; i++) this.placeAt(col, row, this.colorIndex);
        this.ctx.audio.blip(560, 0.2, 'triangle', 0.05);
      }
      if (ev.type === 'gesture_start' && ev.gesture === 'open_palm') {
        this.colorIndex = (this.colorIndex + 1) % PALETTE.length;
        this.ctx.audio.blip(720, 0.1, 'sine', 0.04);
      }
    }

    // Holding a fist removes blocks steadily
    if (input.contract > 0.5 && input.active) {
      this.removeTimer -= dt;
      if (this.removeTimer <= 0) {
        this.removeTimer = 0.22;
        if (this.removeTop(col, row)) this.ctx.audio.blip(220, 0.1, 'sine', 0.04);
      }
    } else {
      this.removeTimer = 0;
    }

    // Gentle idle spin when nobody touches the scene
    if (!input.active && input.rotateDelta === 0) this.yaw += dt * 0.05 * m;

    this.camera.position.x = Math.sin(this.time * 0.06 * m) * 0.6 + input.x * 0.4 * (input.active ? 0.3 : 0);
    this.camera.position.z = 7.4 / Math.max(0.65, Math.min(1.8, input.scale));
    this.camera.lookAt(0, 0.8, 0);
    void clamp01;
    void this.rng;
  }
}

export default function create(ctx: ExperienceContext) {
  const xp = new VoxelBuilder();
  xp.mount(ctx);
  return xp;
}
