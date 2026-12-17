import {
  BaseExperience, THREE, addLightRig, seeded, range, clamp, clamp01, smoothstep,
  type ExperienceContext, type ExperienceInput,
} from './kit';

const SAND_VERTEX = /* glsl */ `
  varying vec2 vPos;
  void main() {
    vPos = position.xz;
    gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
  }
`;

const SAND_FRAGMENT = /* glsl */ `
  uniform float uPhase;
  uniform vec3 uCenters[3];
  varying vec2 vPos;

  float rakeAt(vec2 p, vec2 c, float seed) {
    float d = distance(p, c);
    float rings = sin(d * 17.0 + seed) * 0.5 + 0.5;
    return rings * exp(-d * 0.26);
  }

  void main() {
    float weight = clamp(uCenters[0].z + uCenters[1].z + uCenters[2].z, 0.0, 1.4);
    float lines = sin(vPos.x * 8.5 + vPos.y * 2.2 + uPhase * 0.6) * 0.5 + 0.5;
    float rings = 0.0;
    float wsum = 0.002;
    for (int i = 0; i < 3; i++) {
      rings += rakeAt(vPos, uCenters[i].xy, uPhase + float(i) * 1.9) * uCenters[i].z;
      wsum += uCenters[i].z;
    }
    rings /= wsum;
    float pattern = mix(lines, rings, clamp(weight, 0.0, 1.0));
    vec3 sand = mix(vec3(0.27, 0.24, 0.19), vec3(0.72, 0.66, 0.53), pattern);
    sand = mix(sand, vec3(0.11, 0.1, 0.08), smoothstep(0.16, 0.02, pattern) * 0.55);
    // warm directional shading
    sand *= 0.86 + 0.2 * smoothstep(-8.0, 6.0, vPos.x - vPos.y);
    gl_FragColor = vec4(sand, 1.0);
  }
`;

interface Stone {
  group: THREE.Group;
  home: THREE.Vector3;
}

class ZenGarden extends BaseExperience {
  private garden = new THREE.Group();
  private sandMat!: THREE.ShaderMaterial;
  private stones: Stone[] = [];
  private phase = 0;
  private phaseTarget = 0;
  private heldStone: Stone | null = null;
  private cursor = new THREE.Vector2(0, 0);
  private rng = seeded('zen-garden');

  protected build(): void {
    this.setBackdrop('#17120d', { color: '#1c1610', near: 12, far: 30 });
    this.setCamera([0, 6.4, 6.8], [0, 0, -0.2], 46);
    const rig = addLightRig(this.scene, { sky: 0xffe9c9, ground: 0x2a1f15, hemiIntensity: 0.7, keyColor: 0xffd9a0, keyIntensity: 2.4, rimColor: 0x9fc3ff, rimIntensity: 0.7 });
    rig.key.position.set(-5, 9, 3);

    // Raked sand
    const sandGeo = new THREE.PlaneGeometry(13, 11, 1, 1);
    sandGeo.rotateX(-Math.PI / 2);
    this.sandMat = new THREE.ShaderMaterial({
      uniforms: {
        uPhase: { value: 0 },
        uCenters: { value: [new THREE.Vector3(0, 0, 0.9), new THREE.Vector3(-2.4, 1.4, 0.7), new THREE.Vector3(2.2, -1.6, 0.6)] },
      },
      vertexShader: SAND_VERTEX,
      fragmentShader: SAND_FRAGMENT,
    });
    const sand = new THREE.Mesh(sandGeo, this.sandMat);
    this.garden.add(sand);

    // Wooden frame
    const frameMat = new THREE.MeshStandardMaterial({ color: 0x2c1d12, roughness: 0.85 });
    const edges: Array<[number, number, number, number]> = [
      [0, -5.55, 13.4, 0.24], [0, 5.55, 13.4, 0.24], [-6.55, 0, 0.24, 11.2], [6.55, 0, 0.24, 11.2],
    ];
    for (const [x, z, w, d] of edges) {
      const bar = new THREE.Mesh(new THREE.BoxGeometry(w, 0.3, d), frameMat);
      bar.position.set(x, 0.02, z);
      this.garden.add(bar);
    }

    // Stones
    const stoneMat = new THREE.MeshStandardMaterial({ color: 0x5c5a55, roughness: 0.95, flatShading: true });
    const mossMat = new THREE.MeshStandardMaterial({ color: 0x4d7a3a, roughness: 1 });
    const placements: Array<[number, number, number]> = [[-2.4, 1.4, 0.85], [2.2, -1.6, 0.65], [-0.4, -2.8, 0.5], [3.6, 1.8, 0.42], [0.9, 0.4, 0.34]];
    for (const [x, z, s] of placements) {
      const group = new THREE.Group();
      const rock = new THREE.Mesh(new THREE.IcosahedronGeometry(s, 1), stoneMat);
      const pos = rock.geometry.getAttribute('position') as THREE.BufferAttribute;
      for (let i = 0; i < pos.count; i++) {
        const n = 1 + Math.sin(pos.getX(i) * 9 + pos.getZ(i) * 7) * 0.12;
        pos.setXYZ(i, pos.getX(i) * n, pos.getY(i) * n * 0.72, pos.getZ(i) * n);
      }
      rock.geometry.computeVertexNormals();
      rock.position.y = s * 0.5;
      group.add(rock);
      const moss = new THREE.Mesh(new THREE.SphereGeometry(s * 0.55, 8, 5, 0, Math.PI * 2, 0, Math.PI / 2), mossMat);
      moss.scale.set(1.05, 0.4, 1.05);
      moss.position.set(-s * 0.2, s * 0.82, s * 0.12);
      group.add(moss);
      group.position.set(x, 0.05, z);
      this.garden.add(group);
      this.stones.push({ group, home: new THREE.Vector3(x, 0.05, z) });
    }

    // Bonsai tree at the corner
    const bonsai = new THREE.Group();
    bonsai.position.set(-4.2, 0.05, -3.2);
    const barkMat = new THREE.MeshStandardMaterial({ color: 0x3b2616, roughness: 0.9 });
    let y = 0;
    let lean = 0;
    for (let i = 0; i < 4; i++) {
      const seg = new THREE.Mesh(new THREE.CylinderGeometry(0.11 - i * 0.018, 0.14 - i * 0.018, 0.7, 6), barkMat);
      lean += (i - 1) * 0.12;
      seg.position.set(lean, y + 0.35, 0);
      seg.rotation.z = -lean * 0.55;
      bonsai.add(seg);
      y += 0.62;
    }
    const leafMat = new THREE.MeshStandardMaterial({ color: 0x2f5c34, roughness: 0.85, flatShading: true });
    for (let i = 0; i < 5; i++) {
      const pad = new THREE.Mesh(new THREE.IcosahedronGeometry(rng(this.rng, 0.36, 0.58), 1), leafMat);
      pad.scale.y = 0.45;
      pad.position.set(lean + rng(this.rng, -0.7, 0.7), y - 0.1 + rng(this.rng, -0.15, 0.35), rng(this.rng, -0.5, 0.5));
      bonsai.add(pad);
    }
    this.garden.add(bonsai);
    this.scene.add(this.garden);
    function rng(r: () => number, a: number, b: number) { return range(r, a, b); }
  }

  protected tick(input: ExperienceInput, dt: number): void {
    const m = this.motion;
    // Cursor on the sand: hand position or pointer
    const wx = input.x * 4.6;
    const wz = -input.y * 3.8;
    this.cursor.x += (wx - this.cursor.x) * Math.min(1, dt * 6);
    this.cursor.y += (wz - this.cursor.y) * Math.min(1, dt * 6);

    // Open palm re-rakes the pattern
    if (input.expand > 0.5 && input.active) {
      this.phaseTarget += dt * 1.1;
    }
    if (input.events.some((e) => e.type === 'hold_release' || e.type === 'confirm')) {
      this.phaseTarget += 2.4;
      this.ctx.audio.blip(420, 0.22, 'sine', 0.05);
    }
    this.phase += (this.phaseTarget - this.phase) * Math.min(1, dt * 2.5);
    this.sandMat.uniforms.uPhase.value = this.phase;
    const centers = this.sandMat.uniforms.uCenters.value as THREE.Vector3[];
    centers[0].set(this.cursor.x, this.cursor.y, input.active ? 1.0 : 0.55);

    // Pinch grabs the nearest stone and drags it across the sand.
    if (this.heldStone) {
      if (input.pinch > 0.5 && input.active) {
        const g = this.heldStone.group;
        g.position.x += (this.cursor.x - g.position.x) * Math.min(1, dt * 9);
        g.position.z += (this.cursor.y - g.position.z) * Math.min(1, dt * 9);
        g.position.y = 0.14 + Math.sin(this.time * 6) * 0.02;
        g.rotation.y += input.rotateDelta * 0.6;
      } else {
        this.heldStone.group.position.y = 0.05;
        this.heldStone = null;
      }
    } else if (input.pinch > 0.5 && input.active) {
      let best: Stone | null = null;
      let bestDist = 1.4;
      for (const s of this.stones) {
        const d = Math.hypot(s.group.position.x - this.cursor.x, s.group.position.z - this.cursor.y);
        if (d < bestDist) { best = s; bestDist = d; }
      }
      if (best) {
        this.heldStone = best;
        this.ctx.audio.blip(300, 0.1, 'triangle', 0.04);
      }
    }
    void m;
    void clamp01;
    void smoothstep;
    void clamp;

    if (this.stones.length > 1) {
      centers[1].set(this.stones[0].group.position.x, this.stones[0].group.position.z, 0.75);
      centers[2].set(this.stones[1].group.position.x, this.stones[1].group.position.z, 0.65);
    }
    this.garden.rotation.y += input.rotateDelta * 0.35;
    this.garden.rotation.y = clamp(this.garden.rotation.y, -0.55, 0.55);
    this.camera.position.y = 6.4 + input.elevateDelta * 2.5;
    this.camera.lookAt(0, 0, -0.2);
  }
}

export default function create(ctx: ExperienceContext) {
  const xp = new ZenGarden();
  xp.mount(ctx);
  return xp;
}
