import {
  BaseExperience, THREE, makeGlowTexture, addLightRig, addPointLight, seeded, range, clamp01,
  type ExperienceContext, type ExperienceInput,
} from './kit';

interface Firefly {
  base: THREE.Vector3;
  phase: number;
  speed: number;
  radius: number;
  target: THREE.Vector3;
}

class EnchantedForest extends BaseExperience {
  private forest = new THREE.Group();
  private fireflies!: THREE.Points;
  private flyPos!: Float32Array;
  private flies: Firefly[] = [];
  private glowLights: THREE.PointLight[] = [];
  private caps: THREE.Mesh[] = [];
  private energy = 0;
  private rng = seeded('enchanted-forest');

  protected build(): void {
    this.setBackdrop('#04100d', { color: '#051713', near: 5, far: 26 });
    this.setCamera([0, 1.9, 7.5], [0, 1.6, 0], 52);
    addLightRig(this.scene, { sky: 0x6fffd2, ground: 0x0a1f18, hemiIntensity: 0.35, keyColor: 0x9be8ff, keyIntensity: 0.9, rimColor: 0x40ffc4, rimIntensity: 1.4 });
    this.scene.fog = new THREE.FogExp2(0x051713, 0.055);

    // Forest floor
    const floor = new THREE.Mesh(
      new THREE.CircleGeometry(16, 36),
      new THREE.MeshStandardMaterial({ color: 0x0c2318, roughness: 1 }),
    );
    floor.rotation.x = -Math.PI / 2;
    this.scene.add(floor);

    // Trunks (instanced)
    const trunkCount = Math.max(14, Math.round(42 * this.mobileParticleFactor + 8));
    const trunks = new THREE.InstancedMesh(
      new THREE.CylinderGeometry(0.16, 0.3, 1, 7),
      new THREE.MeshStandardMaterial({ color: 0x1d2b26, roughness: 0.95 }),
      trunkCount,
    );
    const canopy = new THREE.InstancedMesh(
      new THREE.IcosahedronGeometry(1, 0),
      new THREE.MeshStandardMaterial({ color: 0x0f3a2c, roughness: 0.9, flatShading: true }),
      trunkCount,
    );
    const dummy = new THREE.Object3D();
    for (let i = 0; i < trunkCount; i++) {
      const a = (i / trunkCount) * Math.PI * 2 + range(this.rng, -0.25, 0.25);
      const r = range(this.rng, 3.2, 11);
      const h = range(this.rng, 4, 8.5);
      dummy.position.set(Math.cos(a) * r, h / 2, Math.sin(a) * r - 2.5);
      dummy.scale.set(1, h, 1);
      dummy.rotation.set(0, this.rng() * 3, range(this.rng, -0.05, 0.05));
      dummy.updateMatrix();
      trunks.setMatrixAt(i, dummy.matrix);
      dummy.position.y = h + 0.4;
      dummy.scale.set(range(this.rng, 1.4, 2.4), range(this.rng, 1.1, 1.8), range(this.rng, 1.4, 2.4));
      dummy.updateMatrix();
      canopy.setMatrixAt(i, dummy.matrix);
    }
    this.forest.add(trunks, canopy);

    // Glowing mushrooms and lantern plants
    const glowColors = [0x54f0d0, 0x9a8bff, 0x59c6ff, 0xa7ff7a, 0xff7ad9];
    for (let i = 0; i < 26; i++) {
      const a = range(this.rng, 0, Math.PI * 2);
      const r = range(this.rng, 1.4, 6.5);
      const group = new THREE.Group();
      group.position.set(Math.cos(a) * r, 0, Math.sin(a) * r * 0.8 - 1);
      const h = range(this.rng, 0.14, 0.4);
      const stem = new THREE.Mesh(
        new THREE.CylinderGeometry(0.025, 0.04, h, 5),
        new THREE.MeshStandardMaterial({ color: 0x8aa89a, roughness: 0.8 }),
      );
      stem.position.y = h / 2;
      group.add(stem);
      const color = glowColors[i % glowColors.length];
      const cap = new THREE.Mesh(
        new THREE.SphereGeometry(range(this.rng, 0.09, 0.2), 8, 6, 0, Math.PI * 2, 0, Math.PI / 2),
        new THREE.MeshStandardMaterial({ color, emissive: color, emissiveIntensity: 1.4, roughness: 0.4 }),
      );
      cap.position.y = h;
      group.add(cap);
      this.caps.push(cap);
      this.forest.add(group);
    }

    // Fireflies
    const flyCount = this.count(280);
    this.flyPos = new Float32Array(flyCount * 3);
    for (let i = 0; i < flyCount; i++) {
      const base = new THREE.Vector3(range(this.rng, -6, 6), range(this.rng, 0.3, 4.2), range(this.rng, -4.5, 2.5));
      const fly: Firefly = {
        base,
        phase: this.rng() * Math.PI * 2,
        speed: range(this.rng, 0.3, 0.9),
        radius: range(this.rng, 0.3, 1.1),
        target: base.clone(),
      };
      this.flies.push(fly);
      this.flyPos[i * 3] = base.x;
      this.flyPos[i * 3 + 1] = base.y;
      this.flyPos[i * 3 + 2] = base.z;
    }
    const tex = this.track(makeGlowTexture(64, 2.4));
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(this.flyPos, 3));
    this.fireflies = new THREE.Points(geo, new THREE.PointsMaterial({
      color: 0xd8ff9a, size: 0.16, map: tex, transparent: true, opacity: 0.95, depthWrite: false, blending: THREE.AdditiveBlending,
    }));
    this.fireflies.frustumCulled = false;
    this.scene.add(this.fireflies);

    addPointLight(this.scene, 0x4de8c8, 28, 14, 0, 1.6, 2);
    this.glowLights.push(addPointLight(this.scene, 0x8f7dff, 20, 12, -3, 2.4, 1));
    addPointLight(this.scene, 0xb6ff8a, 16, 10, 3.2, 1.2, -1.5);

    this.scene.add(this.forest);
  }

  protected tick(input: ExperienceInput, dt: number): void {
    const m = this.motion;
    const target = input.expand - input.contract;
    this.energy += (target - this.energy) * Math.min(1, dt * 3.5);
    this.forest.rotation.y += input.rotateDelta * 0.55;

    // Interaction point in world space: x across, y up, slightly in front of the trees.
    const px = input.x * 5.5;
    const py = 1.8 + input.y * 2.2;
    const pz = 1.2;

    const pos = this.flyPos;
    const n = this.flies.length;
    for (let i = 0; i < n; i++) {
      const f = this.flies[i];
      const t = this.time * m;
      let tx = f.base.x + Math.cos(t * f.speed + f.phase) * f.radius;
      let ty = f.base.y + Math.sin(t * f.speed * 1.3 + f.phase) * f.radius * 0.55;
      let tz = f.base.z + Math.sin(t * f.speed * 0.8 + f.phase * 1.7) * f.radius;

      if (input.active) {
        const dx = px - pos[i * 3];
        const dy = py - pos[i * 3 + 1];
        const dz = pz - pos[i * 3 + 2];
        const dist = Math.hypot(dx, dy, dz) + 0.001;
        const pull = input.contract > 0.5 || input.pinch > 0.5 ? 1 : input.expand > 0.5 ? -1 : 0;
        if (pull !== 0) {
          const strength = (pull > 0 ? 1.5 : 2.2) * (input.pinch > 0.5 ? 1.7 : 1);
          tx += (dx / dist) * strength;
          ty += (dy / dist) * strength;
          tz += (dz / dist) * strength;
        }
      }
      const ease = Math.min(1, dt * (input.active ? 1.7 : 0.9));
      pos[i * 3] += (tx - pos[i * 3]) * ease;
      pos[i * 3 + 1] += (ty - pos[i * 3 + 1]) * ease;
      pos[i * 3 + 2] += (tz - pos[i * 3 + 2]) * ease;
    }
    (this.fireflies.geometry.getAttribute('position') as THREE.BufferAttribute).needsUpdate = true;

    // Mushroom caps pulse; open palm boosts, fist dims
    const pulse = 0.85 + Math.sin(this.time * 2.1) * 0.22 + Math.max(0, this.energy) * 0.6;
    for (let i = 0; i < this.caps.length; i++) {
      const mat = this.caps[i].material as THREE.MeshStandardMaterial;
      mat.emissiveIntensity = clamp01(pulse + Math.sin(this.time * 1.7 + i) * 0.18) * 2.2;
    }
    this.glowLights[0].intensity = 28 + Math.max(0, this.energy) * 40 + Math.sin(this.time * 1.5) * 5;
    (this.fireflies.material as THREE.PointsMaterial).opacity = 0.75 + 0.2 * Math.sin(this.time * 2.5) + Math.max(0, this.energy) * 0.15;

    const release = Math.max(0, ...input.events.filter((e) => e.type === 'hold_release').map((e) => e.charge ?? 0));
    if (release > 0) {
      this.energy = 1;
      this.ctx.audio.blip(660, 0.4, 'triangle', 0.06);
    }
    this.camera.position.y = 1.9 + input.elevateDelta * 2.5 + Math.sin(this.time * 0.4 * m) * 0.05;
    this.camera.lookAt(0, 1.6, 0);
  }
}

export default function create(ctx: ExperienceContext) {
  const xp = new EnchantedForest();
  xp.mount(ctx);
  return xp;
}
