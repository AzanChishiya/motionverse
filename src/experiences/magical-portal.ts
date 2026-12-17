import {
  BaseExperience, THREE, addLightRig, seeded, range, clamp01,
  type ExperienceContext, type ExperienceInput,
} from './kit';

const PORTAL_VERTEX = /* glsl */ `
  varying vec2 vUv;
  void main() {
    vUv = uv;
    gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
  }
`;

const PORTAL_FRAGMENT = /* glsl */ `
  uniform float uTime;
  uniform float uHue;
  uniform float uPower;
  varying vec2 vUv;

  float hash(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
  float noise(vec2 p) {
    vec2 i = floor(p);
    vec2 f = fract(p);
    f = f * f * (3.0 - 2.0 * f);
    return mix(mix(hash(i), hash(i + vec2(1.0, 0.0)), f.x), mix(hash(i + vec2(0.0, 1.0)), hash(i + vec2(1.0, 1.0)), f.x), f.y);
  }
  float fbm(vec2 p) {
    float v = 0.0;
    float a = 0.5;
    for (int i = 0; i < 4; i++) { v += a * noise(p); p = p * 2.07 + vec2(3.1, 7.7); a *= 0.5; }
    return v;
  }

  void main() {
    vec2 p = vUv * 2.0 - 1.0;
    float r = length(p);
    if (r > 1.0) discard;
    float a = atan(p.y, p.x);
    float swirl = a + r * 4.6 - uTime * (1.1 + uPower * 1.4);
    float arms = sin(swirl * 3.0 + fbm(vec2(r * 3.0, a * 1.5) + uTime * 0.2) * 4.0);
    float n = fbm(p * 2.4 + vec2(cos(swirl), sin(swirl)) * r * 1.2 + uTime * 0.22);
    float core = smoothstep(0.34, 0.0, r);

    vec3 cyan = vec3(0.22, 0.86, 1.0);
    vec3 violet = vec3(0.62, 0.3, 1.0);
    vec3 gold = vec3(1.0, 0.82, 0.45);
    vec3 col = mix(cyan, violet, smoothstep(-0.35, 0.6, arms) * (0.35 + r * 0.65));
    col = mix(col, gold, core * 0.85 + uPower * 0.18);
    col = mix(col, col.gbr, uHue * 0.75);
    col *= 0.5 + 0.7 * n + 0.35 * arms * (1.0 - r);
    float alpha = smoothstep(1.0, 0.84, r) * (0.72 + 0.28 * n);
    gl_FragColor = vec4(col * (1.15 + uPower * 0.9), alpha);
  }
`;

interface Wave {
  mesh: THREE.Mesh;
  life: number;
}

const ORBIT_PARTICLES = 280;

class MagicalPortal extends BaseExperience {
  private portalMat!: THREE.ShaderMaterial;
  private portalGroup = new THREE.Group();
  private orbitPos!: Float32Array;
  private orbitData!: Float32Array;
  private orbitColors!: Float32Array;
  private orbitPoints!: THREE.Points;
  private waves: Wave[] = [];
  private angle = 0;
  private power = 0.35;
  private hueTarget = 0.15;
  private hue = 0.15;
  private spinOffset = 0;
  private flash = 0;
  private rng = seeded('magical-portal');

  protected build(): void {
    this.setBackdrop('#06041a', { color: '#080622', near: 16, far: 44 });
    this.setCamera([0, 2.0, 9.4], [0, 2.2, 0], 48);
    addLightRig(this.scene, { sky: 0x7f9cff, ground: 0x1a1230, hemiIntensity: 0.55, keyColor: 0xbfd8ff, keyIntensity: 1.5, rimColor: 0x8a5cff, rimIntensity: 1.4 });

    // Platform
    const floor = new THREE.Mesh(
      new THREE.CircleGeometry(8, 40),
      new THREE.MeshStandardMaterial({ color: 0x1c1a2c, roughness: 0.85 }),
    );
    floor.rotation.x = -Math.PI / 2;
    this.scene.add(floor);
    const dais = new THREE.Mesh(
      new THREE.CylinderGeometry(3.1, 3.4, 0.3, 32),
      new THREE.MeshStandardMaterial({ color: 0x2c2a44, roughness: 0.8, flatShading: true }),
    );
    dais.position.set(0, 0.1, -0.2);
    this.scene.add(dais);

    // Vortex plane
    const portalGeo = new THREE.CircleGeometry(2.1, 72);
    this.portalMat = new THREE.ShaderMaterial({
      uniforms: { uTime: { value: 0 }, uHue: { value: this.hue }, uPower: { value: 0.3 } },
      vertexShader: PORTAL_VERTEX,
      fragmentShader: PORTAL_FRAGMENT,
      transparent: true,
      depthWrite: false,
      side: THREE.DoubleSide,
    });
    const portal = new THREE.Mesh(portalGeo, this.portalMat);
    portal.position.set(0, 2.5, 0);
    this.portalGroup.add(portal);

    // Stone arch + pillars
    const stoneMat = new THREE.MeshStandardMaterial({ color: 0x55516a, roughness: 0.95, flatShading: true });
    const arch = new THREE.Mesh(new THREE.TorusGeometry(2.42, 0.34, 7, 40, Math.PI), stoneMat);
    arch.position.set(0, 2.5, 0);
    this.portalGroup.add(arch);
    for (const side of [-1, 1]) {
      const pillar = new THREE.Mesh(new THREE.CylinderGeometry(0.34, 0.42, 2.5, 9), stoneMat);
      pillar.position.set(side * 2.42, 1.25, 0);
      this.portalGroup.add(pillar);
      const capital = new THREE.Mesh(new THREE.BoxGeometry(0.95, 0.22, 0.95), stoneMat);
      capital.position.set(side * 2.42, 0.12, 0);
      this.portalGroup.add(capital);
    }
    // Glowing runes on the arch
    const runeMat = new THREE.MeshBasicMaterial({ color: 0x8fe8ff });
    for (let i = 0; i < 9; i++) {
      const a = (i / 8) * Math.PI;
      const rune = new THREE.Mesh(new THREE.OctahedronGeometry(0.09, 0), runeMat);
      rune.position.set(Math.cos(a) * 2.42, 2.5 + Math.sin(a) * 2.42, 0.34);
      rune.rotation.z = a;
      this.portalGroup.add(rune);
    }
    this.scene.add(this.portalGroup);

    // Orbiting sparks spiralling into the portal
    this.orbitPos = new Float32Array(ORBIT_PARTICLES * 3);
    this.orbitData = new Float32Array(ORBIT_PARTICLES * 4);
    this.orbitColors = new Float32Array(ORBIT_PARTICLES * 3);
    const color = new THREE.Color();
    for (let i = 0; i < ORBIT_PARTICLES; i++) {
      this.orbitData[i * 4] = this.rng() * Math.PI * 2;       // angle
      this.orbitData[i * 4 + 1] = range(this.rng, 0.4, 3.4);   // radius
      this.orbitData[i * 4 + 2] = range(this.rng, 0.5, 1.6);   // speed
      this.orbitData[i * 4 + 3] = range(this.rng, 0.25, 1.0);  // depth jitter
      color.setHSL(0.5 + this.rng() * 0.25, 0.95, 0.66);
      this.orbitColors[i * 3] = color.r;
      this.orbitColors[i * 3 + 1] = color.g;
      this.orbitColors[i * 3 + 2] = color.b;
    }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(this.orbitPos, 3));
    geo.setAttribute('color', new THREE.BufferAttribute(this.orbitColors, 3));
    this.orbitPoints = new THREE.Points(geo, new THREE.PointsMaterial({
      size: 0.13, map: this.makeDot(), vertexColors: true, transparent: true, opacity: 0.9, depthWrite: false, blending: THREE.AdditiveBlending,
    }));
    this.orbitPoints.frustumCulled = false;
    this.scene.add(this.orbitPoints);

    // Expanding pulse rings
    const waveMat = new THREE.MeshBasicMaterial({ color: 0x9fe8ff, transparent: true, opacity: 0, side: THREE.DoubleSide, blending: THREE.AdditiveBlending, depthWrite: false });
    for (let i = 0; i < 4; i++) {
      const wave = new THREE.Mesh(new THREE.RingGeometry(0.86, 1.0, 64), waveMat.clone());
      wave.position.set(0, 2.5, 0.3);
      this.scene.add(wave);
      this.waves.push({ mesh: wave, life: 0 });
    }

    // Stars
    const starGeo = new THREE.BufferGeometry();
    const n = this.count(420);
    const arr = new Float32Array(n * 3);
    for (let i = 0; i < n; i++) {
      arr[i * 3] = range(this.rng, -22, 22);
      arr[i * 3 + 1] = range(this.rng, 1, 18);
      arr[i * 3 + 2] = range(this.rng, -26, -10);
    }
    starGeo.setAttribute('position', new THREE.BufferAttribute(arr, 3));
    this.scene.add(new THREE.Points(starGeo, new THREE.PointsMaterial({
      color: 0xcfe0ff, size: 0.4, map: this.makeDot(), transparent: true, opacity: 0.7, depthWrite: false, blending: THREE.AdditiveBlending,
    })));
  }

  private makeDot(): THREE.Texture {
    const size = 32;
    const data = new Uint8Array(size * size * 4);
    const c = (size - 1) / 2;
    for (let y = 0; y < size; y++) {
      for (let x = 0; x < size; x++) {
        const d = Math.hypot((x - c) / c, (y - c) / c);
        const a = Math.max(0, 1 - d);
        const i = (y * size + x) * 4;
        data[i] = 255; data[i + 1] = 255; data[i + 2] = 255; data[i + 3] = Math.round(Math.pow(a, 2) * 255);
      }
    }
    const tex = new THREE.DataTexture(data, size, size, THREE.RGBAFormat);
    tex.needsUpdate = true;
    tex.magFilter = THREE.LinearFilter;
    tex.minFilter = THREE.LinearFilter;
    return this.track(tex);
  }

  private pulse(): void {
    const wave = this.waves.find((w) => w.life <= 0) ?? this.waves[0];
    wave.life = 1;
  }

  protected tick(input: ExperienceInput, dt: number): void {
    const m = this.motion;
    this.flash = Math.max(0, this.flash - dt * 1.7);
    // Power grows with open palm and hold charge
    const powerTarget = 0.35 + (input.expand > 0.5 ? 0.7 : 0) - (input.contract > 0.5 ? 0.25 : 0) + input.hold * 0.5 + this.flash * 1.1;
    this.power += (powerTarget - this.power) * Math.min(1, dt * 3.5);
    if (input.active) this.hueTarget = clamp01(0.5 + input.y * 0.45 + input.x * 0.1);
    this.hue += (this.hueTarget - this.hue) * Math.min(1, dt * 2);

    this.portalMat.uniforms.uTime.value = this.time * m;
    this.portalMat.uniforms.uHue.value = this.hue;
    this.portalMat.uniforms.uPower.value = this.power;

    const sizeTarget = 1 + (input.expand > 0.5 ? 0.16 : 0) - (input.contract > 0.5 ? 0.12 : 0) + this.flash * 0.25 + (input.pinch > 0.5 ? 0.1 : 0);
    this.portalGroup.scale.setScalar(1 + (sizeTarget - 1) * Math.min(1, 1));
    this.portalGroup.rotation.y = input.rotateDelta * 0.4 + Math.sin(this.time * 0.2 * m) * 0.12;
    this.portalGroup.rotation.z = Math.sin(this.time * 0.3 * m) * 0.02;

    // Spark stream spiralling inward
    this.spinOffset += input.rotateDelta * 0.5 + (input.gesture === 'circular' ? dt * 1.8 : 0);
    const pos = this.orbitPos;
    const data = this.orbitData;
    const flow = 0.7 + this.power * 1.1;
    for (let i = 0; i < ORBIT_PARTICLES; i++) {
      const i4 = i * 4;
      data[i4] += dt * data[i4 + 2] * flow;
      data[i4 + 1] -= dt * (0.16 + this.power * 0.18);
      if (data[i4 + 1] < 0.16) {
        data[i4 + 1] = range(this.rng, 2.2, 3.6);
        data[i4] = this.rng() * Math.PI * 2;
        data[i4 + 3] = range(this.rng, 0.25, 1.3);
      }
      const a = data[i4] + this.spinOffset;
      const r = data[i4 + 1];
      pos[i * 3] = Math.cos(a) * r;
      pos[i * 3 + 1] = 2.5 + Math.sin(a) * r;
      pos[i * 3 + 2] = data[i4 + 3] * 1.2 - 0.4 + Math.sin(a * 2 + i) * 0.2;
    }
    (this.orbitPoints.geometry.getAttribute('position') as THREE.BufferAttribute).needsUpdate = true;
    (this.orbitPoints.material as THREE.PointsMaterial).size = 0.12 + this.power * 0.05 + this.flash * 0.08;

    for (const w of this.waves) {
      if (w.life <= 0) { w.mesh.visible = false; continue; }
      w.life -= dt * 1.25;
      w.mesh.visible = true;
      const s = 0.4 + (1 - w.life) * 3.2;
      w.mesh.scale.setScalar(s);
      (w.mesh.material as THREE.MeshBasicMaterial).opacity = Math.max(0, w.life) * 0.7;
      (w.mesh.material as THREE.MeshBasicMaterial).color.setHSL(0.55 + this.hue * 0.3, 0.9, 0.68);
    }

    for (const ev of input.events) {
      if (ev.type === 'hold_release' || ev.type === 'confirm' || ev.type === 'point_start' || ev.type === 'click') {
        this.flash = 1;
        this.pulse();
        this.ctx.audio.blip(ev.type === 'confirm' ? 900 : 420 + this.hue * 400, 0.4, 'triangle', 0.06);
      }
    }

    this.camera.position.x = Math.sin(this.time * 0.07 * m) * 0.5 + input.x * 0.5 * (input.active ? 0.4 : 0);
    this.camera.position.y = 2.0 + input.y * 0.4 * (input.active ? 0.4 : 0);
    this.camera.position.z = 9.4 / Math.max(0.62, Math.min(1.8, input.scale));
    this.camera.lookAt(0, 2.2, 0);
  }
}

export default function create(ctx: ExperienceContext) {
  const xp = new MagicalPortal();
  xp.mount(ctx);
  return xp;
}
