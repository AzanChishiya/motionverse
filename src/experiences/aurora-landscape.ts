import {
  BaseExperience, THREE, makeGlowTexture, addLightRig, seeded, range, clamp01,
  type ExperienceContext, type ExperienceInput,
} from './kit';

const AURORA_VERTEX = /* glsl */ `
  uniform float uTime;
  uniform float uPhase;
  uniform float uSpeed;
  varying vec2 vUv;
  void main() {
    vUv = uv;
    vec3 p = position;
    float wave = sin(p.x * 0.55 + uTime * uSpeed + uPhase) * 0.7 + sin(p.x * 1.3 - uTime * uSpeed * 0.6 + uPhase) * 0.3;
    p.z += wave * (0.35 + uv.y * 1.3);
    p.y += sin(p.x * 0.42 + uTime * 0.5 + uPhase) * 0.32 + uv.y * 0.8;
    gl_Position = projectionMatrix * modelViewMatrix * vec4(p, 1.0);
  }
`;

const AURORA_FRAGMENT = /* glsl */ `
  uniform vec3 uColorA;
  uniform vec3 uColorB;
  uniform float uTime;
  uniform float uIntensity;
  varying vec2 vUv;
  void main() {
    float streak = 0.55 + 0.45 * sin(vUv.x * 34.0 + uTime * 1.2 + sin(vUv.x * 9.0) * 2.4);
    float vert = smoothstep(0.0, 0.32, vUv.y) * smoothstep(1.0, 0.4, vUv.y);
    vec3 col = mix(uColorA, uColorB, vUv.y);
    float a = streak * vert * 0.55 * uIntensity;
    gl_FragColor = vec4(col, a);
  }
`;

interface Ribbon {
  mesh: THREE.Mesh;
  mat: THREE.ShaderMaterial;
  baseY: number;
  baseZ: number;
  phase: number;
}

class AuroraLandscape extends BaseExperience {
  private ribbons: Ribbon[] = [];
  private snow!: THREE.Points;
  private snowPos!: Float32Array;
  private stars!: THREE.Points;
  private intensity = 0.8;
  private hueShift = 0;
  private rng = seeded('aurora-landscape');

  protected build(): void {
    this.setBackdrop('#03060f', { color: '#060b1a', near: 14, far: 48 });
    this.setCamera([0, 2.6, 10.5], [0, 4.2, -8], 52);
    addLightRig(this.scene, { sky: 0x9cc2ff, ground: 0x0b1226, hemiIntensity: 0.55, keyColor: 0xb8d4ff, keyIntensity: 1.2, rimColor: 0x54ffd0, rimIntensity: 0.9 });

    // Stars
    const starCount = this.count(650);
    const starPos = new Float32Array(starCount * 3);
    for (let i = 0; i < starCount; i++) {
      const theta = range(this.rng, 0, Math.PI * 2);
      const phi = range(this.rng, 0.15, 1.45);
      const r = range(this.rng, 24, 40);
      starPos[i * 3] = Math.cos(theta) * Math.sin(phi) * r * 1.4;
      starPos[i * 3 + 1] = Math.cos(phi) * r * 0.55 + 6;
      starPos[i * 3 + 2] = Math.sin(theta) * Math.sin(phi) * r - 14;
    }
    const tex = this.track(makeGlowTexture(64, 2.4));
    const starGeo = new THREE.BufferGeometry();
    starGeo.setAttribute('position', new THREE.BufferAttribute(starPos, 3));
    this.stars = new THREE.Points(starGeo, new THREE.PointsMaterial({
      color: 0xdbe8ff, size: 0.32, map: tex, transparent: true, opacity: 0.9, depthWrite: false, blending: THREE.AdditiveBlending,
    }));
    this.stars.frustumCulled = false;
    this.scene.add(this.stars);

    // Mountain silhouettes
    const mountainMat = new THREE.MeshStandardMaterial({ color: 0x0b1424, roughness: 1, flatShading: true });
    const farMat = new THREE.MeshStandardMaterial({ color: 0x13213a, roughness: 1, flatShading: true });
    for (let i = 0; i < 14; i++) {
      const h = range(this.rng, 3.5, 7.5);
      const r = range(this.rng, 2.2, 4.6);
      const m = new THREE.Mesh(new THREE.ConeGeometry(r, h, 5), i % 2 ? farMat : mountainMat);
      m.position.set(range(this.rng, -20, 20), h / 2 - 1.4, i % 2 ? -22 : -16);
      m.rotation.y = this.rng() * 3;
      this.scene.add(m);
    }

    // Snow field
    const ground = new THREE.Mesh(
      new THREE.CircleGeometry(24, 40),
      new THREE.MeshStandardMaterial({ color: 0x9fb6d8, roughness: 0.9, emissive: 0x1c2e4a, emissiveIntensity: 0.4 }),
    );
    ground.rotation.x = -Math.PI / 2;
    ground.position.y = -1.4;
    this.scene.add(ground);

    // Aurora ribbons
    const colors: Array<[number, number]> = [[0x3dffab, 0x3d8bff], [0x54ffd0, 0xb04dff], [0x45e0ff, 0x6aff9a], [0x8a6aff, 0x3dffc4]];
    for (let i = 0; i < 4; i++) {
      const geo = new THREE.PlaneGeometry(26, 3.2, 110, 12);
      const mat = new THREE.ShaderMaterial({
        uniforms: {
          uTime: { value: 0 },
          uPhase: { value: i * 1.7 + this.rng() * 2 },
          uSpeed: { value: 0.5 + this.rng() * 0.5 },
          uColorA: { value: new THREE.Color(colors[i % colors.length][0]) },
          uColorB: { value: new THREE.Color(colors[i % colors.length][1]) },
          uIntensity: { value: 0.9 },
        },
        vertexShader: AURORA_VERTEX,
        fragmentShader: AURORA_FRAGMENT,
        transparent: true,
        depthWrite: false,
        blending: THREE.AdditiveBlending,
        side: THREE.DoubleSide,
      });
      const mesh = new THREE.Mesh(geo, mat);
      const baseY = 5.2 + i * 0.9;
      const baseZ = -11 + i * 1.8;
      mesh.position.set(range(this.rng, -1.5, 1.5), baseY, baseZ);
      mesh.rotation.z = range(this.rng, -0.08, 0.08);
      this.scene.add(mesh);
      this.ribbons.push({ mesh, mat, baseY, baseZ, phase: i * 1.3 });
    }

    // Snowfall
    const snowCount = this.count(320);
    this.snowPos = new Float32Array(snowCount * 3);
    for (let i = 0; i < snowCount; i++) {
      this.snowPos[i * 3] = range(this.rng, -11, 11);
      this.snowPos[i * 3 + 1] = range(this.rng, -1, 10);
      this.snowPos[i * 3 + 2] = range(this.rng, -8, 4);
    }
    const snowGeo = new THREE.BufferGeometry();
    snowGeo.setAttribute('position', new THREE.BufferAttribute(this.snowPos, 3));
    this.snow = new THREE.Points(snowGeo, new THREE.PointsMaterial({
      color: 0xe8f1ff, size: 0.1, map: tex, transparent: true, opacity: 0.75, depthWrite: false, blending: THREE.AdditiveBlending,
    }));
    this.snow.frustumCulled = false;
    this.scene.add(this.snow);
  }

  protected tick(input: ExperienceInput, dt: number): void {
    const m = this.motion;
    const target = input.expand > 0.5 ? 1.5 : input.contract > 0.5 ? 0.4 : 0.85;
    this.intensity += (target - this.intensity) * Math.min(1, dt * 2.5);
    if (input.active) this.hueShift += (input.y * 0.35 - this.hueShift) * Math.min(1, dt * 2.5);
    const release = Math.max(0, ...input.events.filter((e) => e.type === 'hold_release').map((e) => e.charge ?? 0));
    if (release > 0) {
      this.intensity = 2;
      this.ctx.audio.blip(740, 0.45, 'sine', 0.05);
    }

    for (let i = 0; i < this.ribbons.length; i++) {
      const r = this.ribbons[i];
      r.mat.uniforms.uTime.value = this.time * m;
      r.mat.uniforms.uIntensity.value = this.intensity + Math.sin(this.time * 0.8 + r.phase) * 0.12;
      const hue = 0.38 + this.hueShift + i * 0.085;
      (r.mat.uniforms.uColorA.value as THREE.Color).setHSL((hue + 1) % 1, 0.9, 0.55);
      (r.mat.uniforms.uColorB.value as THREE.Color).setHSL((hue + 0.22) % 1, 0.95, 0.6);
      r.mesh.position.x += (input.x * 1.8 * (input.active ? 1 : 0) - r.mesh.position.x) * Math.min(1, dt * 1.2) * 0.6;
      r.mesh.position.y = r.baseY + input.y * 0.7 * (input.active ? 1 : 0);
      r.mesh.rotation.y = Math.sin(this.time * 0.14 * m + i) * 0.09;
    }

    const pos = this.snowPos;
    for (let i = 0; i < pos.length; i += 3) {
      pos[i] += (Math.sin(this.time * 0.5 + i) * 0.25 + input.x * 0.9 * (input.active ? 1 : 0)) * dt;
      pos[i + 1] -= (0.55 + (i % 5) * 0.08) * dt * (1 + Math.max(0, this.intensity - 0.9) * 0.5);
      if (pos[i + 1] < -1.4) {
        pos[i + 1] = 10;
        pos[i] = range(this.rng, -11, 11);
      }
    }
    (this.snow.geometry.getAttribute('position') as THREE.BufferAttribute).needsUpdate = true;

    this.camera.position.x = Math.sin(this.time * 0.08 * m) * 0.6 - input.x * 0.5 * (input.active ? 0.5 : 0);
    this.camera.position.y = 2.6 + input.y * 0.5 * (input.active ? 0.5 : 0);
    this.camera.lookAt(0, 4.2 + input.y * 0.6, -8);
    void clamp01;
  }
}

export default function create(ctx: ExperienceContext) {
  const xp = new AuroraLandscape();
  xp.mount(ctx);
  return xp;
}
