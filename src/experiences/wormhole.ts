import {
  BaseExperience, THREE, seeded, range, clamp, clamp01,
  type ExperienceContext, type ExperienceInput,
} from './kit';

const RING_COUNT = 54;
const TUNNEL_DEPTH = 64;

class Wormhole extends BaseExperience {
  private rings!: THREE.InstancedMesh;
  private ringBaseZ: number[] = [];
  private dustA!: THREE.Points;
  private dustB!: THREE.Points;
  private dustPosA!: Float32Array;
  private dustPosB!: Float32Array;
  private endGlow!: THREE.Sprite;
  private travel = 0;
  private speed = 14;
  private roll = 0;
  private scale = 1;
  private burst = 0;
  private rng = seeded('wormhole');

  protected build(): void {
    this.setBackdrop('#04030d', { color: '#04030d', near: 6, far: 60 });
    this.setCamera([0, 0, 4.6], [0, 0, -20], 68);

    const ringGeo = new THREE.TorusGeometry(2.7, 0.075, 6, 40);
    const ringMat = new THREE.MeshBasicMaterial({ color: 0xffffff });
    this.rings = new THREE.InstancedMesh(ringGeo, ringMat, RING_COUNT);
    const color = new THREE.Color();
    const palette = [0x54e8ff, 0xa46bff, 0xff5ecf, 0x6affc8, 0xffd166];
    for (let i = 0; i < RING_COUNT; i++) {
      this.ringBaseZ.push((i / RING_COUNT) * TUNNEL_DEPTH);
      this.rings.setColorAt(i, color.setHex(palette[i % palette.length]));
    }
    if (this.rings.instanceColor) this.rings.instanceColor.needsUpdate = true;
    this.rings.frustumCulled = false;
    this.scene.add(this.rings);

    // Streaming particles on the tunnel walls
    const count = this.count(420);
    this.dustPosA = new Float32Array(count * 3);
    this.dustPosB = new Float32Array(count * 3);
    for (let i = 0; i < count; i++) {
      for (const arr of [this.dustPosA, this.dustPosB]) {
        const a = this.rng() * Math.PI * 2;
        const r = range(this.rng, 2.2, 3.4);
        arr[i * 3] = Math.cos(a) * r;
        arr[i * 3 + 1] = Math.sin(a) * r;
        arr[i * 3 + 2] = -this.rng() * TUNNEL_DEPTH;
      }
    }
    const geoA = new THREE.BufferGeometry();
    geoA.setAttribute('position', new THREE.BufferAttribute(this.dustPosA, 3));
    this.dustA = new THREE.Points(geoA, new THREE.PointsMaterial({
      color: 0x7fe8ff, size: 0.09, transparent: true, opacity: 0.85, blending: THREE.AdditiveBlending, depthWrite: false, sizeAttenuation: true,
    }));
    const geoB = new THREE.BufferGeometry();
    geoB.setAttribute('position', new THREE.BufferAttribute(this.dustPosB, 3));
    this.dustB = new THREE.Points(geoB, new THREE.PointsMaterial({
      color: 0xff7ad9, size: 0.085, transparent: true, opacity: 0.85, blending: THREE.AdditiveBlending, depthWrite: false, sizeAttenuation: true,
    }));
    this.dustA.frustumCulled = false;
    this.dustB.frustumCulled = false;
    this.scene.add(this.dustA, this.dustB);

    // Bright aperture at the far end
    this.endGlow = new THREE.Sprite(new THREE.SpriteMaterial({
      color: 0xbfefff, transparent: true, opacity: 0.85, blending: THREE.AdditiveBlending, depthWrite: false,
    }));
    this.endGlow.position.set(0, 0, -TUNNEL_DEPTH + 2);
    this.endGlow.scale.setScalar(9);
    this.scene.add(this.endGlow);
  }

  protected tick(input: ExperienceInput, dt: number): void {
    const m = this.motion;
    let speedTarget = 14;
    if (input.expand > 0.5) speedTarget = 34;
    else if (input.contract > 0.5) speedTarget = 3.5;
    if (this.burst > 0) speedTarget += this.burst * 55;
    this.burst = Math.max(0, this.burst - dt * 1.6);
    this.speed += (speedTarget - this.speed) * Math.min(1, dt * 2.5);
    const move = this.speed * dt * (0.55 + 0.45 * m);

    this.travel += move;
    this.roll += input.rotateDelta * 0.7 + (input.gesture === 'circular' ? dt * 1.8 : 0) + dt * 0.12 * m;
    this.scale += ((input.pinch > 0.5 ? 1.22 : 1) - this.scale) * Math.min(1, dt * 3);

    const dummy = new THREE.Object3D();
    for (let i = 0; i < RING_COUNT; i++) {
      const z = ((this.ringBaseZ[i] + this.travel) % TUNNEL_DEPTH) - TUNNEL_DEPTH + 3;
      const bend = Math.sin(z * 0.16 + this.time * 0.6 + this.roll) * 0.42;
      const bendY = Math.cos(z * 0.12 - this.time * 0.5) * 0.32;
      dummy.position.set(bend, bendY, z);
      dummy.rotation.set(0, 0, this.roll + z * 0.03);
      const pulse = 1 + Math.sin(z * 0.5 + this.time * 4) * 0.035;
      dummy.scale.setScalar(this.scale * pulse);
      dummy.updateMatrix();
      this.rings.setMatrixAt(i, dummy.matrix);
    }
    this.rings.instanceMatrix.needsUpdate = true;

    // Dust streams toward the camera along the walls
    const updateDust = (arr: Float32Array, speedMul: number) => {
      for (let i = 0; i < arr.length; i += 3) {
        let z = arr[i + 2] + move * speedMul;
        if (z > 3.5) {
          z = -TUNNEL_DEPTH + this.rng() * 4;
          const a = this.rng() * Math.PI * 2;
          const r = range(this.rng, 2.2, 3.4) * this.scale;
          arr[i] = Math.cos(a) * r;
          arr[i + 1] = Math.sin(a) * r;
        } else {
          const a = this.roll;
          const cs = Math.cos(a * 0.02), sn = Math.sin(a * 0.02);
          const x = arr[i] * cs - arr[i + 1] * sn;
          const y = arr[i] * sn + arr[i + 1] * cs;
          arr[i] = x;
          arr[i + 1] = y;
        }
        arr[i + 2] = z;
      }
    };
    updateDust(this.dustPosA, 1);
    updateDust(this.dustPosB, 0.7);
    (this.dustA.geometry.getAttribute('position') as THREE.BufferAttribute).needsUpdate = true;
    (this.dustB.geometry.getAttribute('position') as THREE.BufferAttribute).needsUpdate = true;

    this.endGlow.scale.setScalar((9 + this.burst * 10) * this.scale);
    (this.endGlow.material as THREE.SpriteMaterial).opacity = 0.65 + Math.min(0.35, this.speed / 120) + this.burst * 0.3;
    this.endGlow.position.x = Math.sin((-TUNNEL_DEPTH + 3) * 0.16 + this.time * 0.6 + this.roll) * 0.42;
    this.endGlow.position.y = Math.cos((-TUNNEL_DEPTH + 3) * 0.12 - this.time * 0.5) * 0.32;

    // Camera rolls with the tunnel and widens with speed
    this.camera.up.set(Math.sin(this.roll * 0.35), Math.cos(this.roll * 0.35), 0);
    const targetFov = 60 + clamp(this.speed, 0, 80) * 0.15;
    this.camera.fov += (targetFov - this.camera.fov) * Math.min(1, dt * 3);
    this.camera.updateProjectionMatrix();
    this.camera.position.x = input.x * 0.35 * (input.active ? 1 : 0);
    this.camera.position.y = input.y * 0.35 * (input.active ? 1 : 0);
    this.camera.lookAt(0, 0, -20);

    const release = Math.max(0, ...input.events.filter((e) => e.type === 'hold_release').map((e) => e.charge ?? 0));
    if (release > 0) {
      this.burst = release;
      this.ctx.audio.thump(0.7);
      this.ctx.audio.blip(220, 0.5, 'sawtooth', 0.04);
    }
    if (input.events.some((e) => e.type === 'confirm')) {
      this.burst = 0.7;
      this.ctx.audio.blip(660, 0.3, 'triangle', 0.05);
    }
    void clamp01;
  }
}

export default function create(ctx: ExperienceContext) {
  const xp = new Wormhole();
  xp.mount(ctx);
  return xp;
}
