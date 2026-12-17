import {
  BaseExperience, THREE, makeGlowTexture, makeGlowSprite, seeded, range, clamp, clamp01,
  type ExperienceContext, type ExperienceInput,
} from './kit';

const PLANET_VERTEX = /* glsl */ `
  uniform float uAmplitude;
  uniform float uFrequency;
  uniform float uSeed;
  varying vec3 vPosW;
  varying vec3 vNormalW;
  varying float vElev;

  vec3 mod289(vec3 x) { return x - floor(x * (1.0 / 289.0)) * 289.0; }
  vec4 mod289(vec4 x) { return x - floor(x * (1.0 / 289.0)) * 289.0; }
  vec4 permute(vec4 x) { return mod289(((x * 34.0) + 1.0) * x); }
  vec4 taylorInvSqrt(vec4 r) { return 1.79284291400159 - 0.85373472095314 * r; }
  float snoise(vec3 v) {
    const vec2 C = vec2(1.0 / 6.0, 1.0 / 3.0);
    const vec4 D = vec4(0.0, 0.5, 1.0, 2.0);
    vec3 i = floor(v + dot(v, C.yyy));
    vec3 x0 = v - i + dot(i, C.xxx);
    vec3 g = step(x0.yzx, x0.xyz);
    vec3 l = 1.0 - g;
    vec3 i1 = min(g.xyz, l.zxy);
    vec3 i2 = max(g.xyz, l.zxy);
    vec3 x1 = x0 - i1 + C.xxx;
    vec3 x2 = x0 - i2 + C.yyy;
    vec3 x3 = x0 - D.yyy;
    i = mod289(i);
    vec4 p = permute(permute(permute(i.z + vec4(0.0, i1.z, i2.z, 1.0)) + i.y + vec4(0.0, i1.y, i2.y, 1.0)) + i.x + vec4(0.0, i1.x, i2.x, 1.0));
    float n_ = 0.142857142857;
    vec3 ns = n_ * D.wyz - D.xzx;
    vec4 j = p - 49.0 * floor(p * ns.z * ns.z);
    vec4 x_ = floor(j * ns.z);
    vec4 y_ = floor(j - 7.0 * x_);
    vec4 x = x_ * ns.x + ns.yyyy;
    vec4 y = y_ * ns.x + ns.yyyy;
    vec4 h = 1.0 - abs(x) - abs(y);
    vec4 b0 = vec4(x.xy, y.xy);
    vec4 b1 = vec4(x.zw, y.zw);
    vec4 s0 = floor(b0) * 2.0 + 1.0;
    vec4 s1 = floor(b1) * 2.0 + 1.0;
    vec4 sh = -step(h, vec4(0.0));
    vec4 a0 = b0.xzyw + s0.xzyw * sh.xxyy;
    vec4 a1 = b1.xzyw + s1.xzyw * sh.zzww;
    vec3 p0 = vec3(a0.xy, h.x);
    vec3 p1 = vec3(a0.zw, h.y);
    vec3 p2 = vec3(a1.xy, h.z);
    vec3 p3 = vec3(a1.zw, h.w);
    vec4 norm = taylorInvSqrt(vec4(dot(p0, p0), dot(p1, p1), dot(p2, p2), dot(p3, p3)));
    p0 *= norm.x; p1 *= norm.y; p2 *= norm.z; p3 *= norm.w;
    vec4 m = max(0.6 - vec4(dot(x0, x0), dot(x1, x1), dot(x2, x2), dot(x3, x3)), 0.0);
    m = m * m;
    return 42.0 * dot(m * m, vec4(dot(p0, x0), dot(p1, x1), dot(p2, x2), dot(p3, x3)));
  }

  float terrain(vec3 dir) {
    float n = snoise(dir * uFrequency + vec3(uSeed)) * 0.65 + snoise(dir * uFrequency * 2.3 + vec3(uSeed * 1.7)) * 0.35;
    return smoothstep(-0.35, 0.55, n);
  }

  vec3 displace(vec3 dir, out float elev) {
    elev = terrain(dir);
    float h = (elev - 0.45) * uAmplitude;
    return dir * (2.0 + h);
  }

  void main() {
    vec3 d = normalize(position);
    vec3 up = abs(d.y) < 0.95 ? vec3(0.0, 1.0, 0.0) : vec3(1.0, 0.0, 0.0);
    vec3 t1 = normalize(cross(d, up));
    vec3 t2 = cross(d, t1);
    float e = 0.02;
    float el0; float el1; float el2;
    vec3 p0 = displace(d, el0);
    vec3 p1 = displace(normalize(d + t1 * e), el1);
    vec3 p2 = displace(normalize(d + t2 * e), el2);
    vec3 nrm = normalize(cross(p1 - p0, p2 - p0));
    if (dot(nrm, d) < 0.0) nrm = -nrm;
    vElev = el0;
    vec4 world = modelMatrix * vec4(p0, 1.0);
    vPosW = world.xyz;
    vNormalW = normalize(mat3(modelMatrix) * nrm);
    gl_Position = projectionMatrix * viewMatrix * world;
  }
`;

const PLANET_FRAGMENT = /* glsl */ `
  uniform vec3 uOcean;
  uniform vec3 uLand;
  uniform vec3 uHigh;
  uniform vec3 uAtmo;
  uniform vec3 uSunDir;
  uniform float uSeaLevel;
  varying vec3 vPosW;
  varying vec3 vNormalW;
  varying float vElev;

  void main() {
    vec3 n = normalize(vNormalW);
    float sun = max(dot(n, normalize(uSunDir)), 0.0);
    float landMask = smoothstep(uSeaLevel - 0.03, uSeaLevel + 0.03, vElev);
    vec3 ocean = mix(uOcean * 0.4, uOcean, 0.35 + 0.65 * sun);
    vec3 land = mix(uLand, uHigh, smoothstep(0.66, 0.94, vElev));
    vec3 col = mix(ocean, land, landMask) * (0.32 + 0.85 * sun);
    vec3 viewDir = normalize(cameraPosition - vPosW);
    float rim = pow(1.0 - max(dot(n, viewDir), 0.0), 3.0);
    col += uAtmo * rim * (0.35 + 0.65 * landMask);
    float night = smoothstep(0.25, 0.0, sun);
    col += vec3(0.9, 0.75, 0.45) * night * landMask * 0.05;
    gl_FragColor = vec4(col, 1.0);
  }
`;

class PlanetSculptor extends BaseExperience {
  private planetMat!: THREE.ShaderMaterial;
  private atmoMat!: THREE.ShaderMaterial;
  private planetGroup = new THREE.Group();
  private sunDir!: THREE.Object3D;
  private amplitude = 0.6;
  private seaLevel = 0.42;
  private seed = 1.3;
  private freq = 2.1;
  private flash = 0;
  private rng = seeded('planet-sculptor');

  protected build(): void {
    this.setBackdrop('#03050d', { color: '#03050d', near: 20, far: 60 });
    this.setCamera([0, 1.2, 7.4], [0, 0, 0], 46);

    const geo = new THREE.IcosahedronGeometry(2.0, 5);
    this.planetMat = new THREE.ShaderMaterial({
      uniforms: {
        uAmplitude: { value: this.amplitude },
        uFrequency: { value: this.freq },
        uSeed: { value: this.seed },
        uOcean: { value: new THREE.Color(0x1d4ed8) },
        uLand: { value: new THREE.Color(0x3f8f4a) },
        uHigh: { value: new THREE.Color(0xd9d2c0) },
        uAtmo: { value: new THREE.Color(0x7cc4ff) },
        uSunDir: { value: new THREE.Vector3(5, 3, 4) },
        uSeaLevel: { value: this.seaLevel },
      },
      vertexShader: PLANET_VERTEX,
      fragmentShader: PLANET_FRAGMENT,
    });
    const planet = new THREE.Mesh(geo, this.planetMat);
    this.planetGroup.add(planet);

    // Atmosphere shell (fresnel glow)
    const atmoGeo = new THREE.SphereGeometry(2.34, 48, 32);
    this.atmoMat = new THREE.ShaderMaterial({
      uniforms: { uColor: { value: new THREE.Color(0x6cb8ff) }, uStrength: { value: 1 } },
      vertexShader: /* glsl */ `
        varying vec3 vN;
        varying vec3 vView;
        void main() {
          vec4 mv = modelViewMatrix * vec4(position, 1.0);
          vN = normalize(normalMatrix * normal);
          vView = normalize(-mv.xyz);
          gl_Position = projectionMatrix * mv;
        }
      `,
      fragmentShader: /* glsl */ `
        uniform vec3 uColor;
        uniform float uStrength;
        varying vec3 vN;
        varying vec3 vView;
        void main() {
          float rim = pow(1.0 - abs(dot(normalize(vN), normalize(vView))), 3.2);
          gl_FragColor = vec4(uColor, rim * 0.85 * uStrength);
        }
      `,
      transparent: true,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
      side: THREE.BackSide,
    });
    this.planetGroup.add(new THREE.Mesh(atmoGeo, this.atmoMat));

    // Orbit ring + tiny moon
    const ring = new THREE.Mesh(
      new THREE.TorusGeometry(2.95, 0.014, 6, 120),
      new THREE.MeshBasicMaterial({ color: 0xa9c6ff, transparent: true, opacity: 0.35 }),
    );
    ring.rotation.x = Math.PI / 2 + 0.22;
    this.planetGroup.add(ring);
    const moon = new THREE.Mesh(
      new THREE.IcosahedronGeometry(0.12, 1),
      new THREE.MeshStandardMaterial({ color: 0xc8c8d0, roughness: 0.9, emissive: 0x333344, emissiveIntensity: 0.3 }),
    );
    moon.position.set(3.1, 0.5, 0);
    this.planetGroup.add(moon);

    this.scene.add(this.planetGroup);

    // Stars
    const tex = this.track(makeGlowTexture(64, 2.2));
    const starGeo = new THREE.BufferGeometry();
    const n = this.count(700);
    const arr = new Float32Array(n * 3);
    for (let i = 0; i < n; i++) {
      const th = range(this.rng, 0, Math.PI * 2);
      const ph = range(this.rng, 0.2, 1.5);
      const r = range(this.rng, 24, 45);
      arr[i * 3] = Math.cos(th) * Math.sin(ph) * r;
      arr[i * 3 + 1] = Math.cos(ph) * r * 0.7;
      arr[i * 3 + 2] = Math.sin(th) * Math.sin(ph) * r - 8;
    }
    starGeo.setAttribute('position', new THREE.BufferAttribute(arr, 3));
    this.scene.add(new THREE.Points(starGeo, new THREE.PointsMaterial({
      color: 0xbfd4ff, size: 0.42, map: tex, transparent: true, opacity: 0.8, depthWrite: false, blending: THREE.AdditiveBlending,
    })));

    const sun = makeGlowSprite(tex, 0xffe9b8, 4.5, 0.9);
    sun.position.set(8, 5, -6);
    this.scene.add(sun);
    this.sunDir = sun;
  }

  protected tick(input: ExperienceInput, dt: number): void {
    const m = this.motion;
    // Terrain amplitude: palm raises mountains, fist flattens the crust
    let ampTarget = 0.6;
    if (input.expand > 0.5) ampTarget = 1.35;
    else if (input.contract > 0.5) ampTarget = 0.22;
    this.amplitude += (ampTarget - this.amplitude) * Math.min(1, dt * 2.5);

    // Raising the hand lowers sea level (more land), lowering it floods the planet
    const seaTarget = input.active ? clamp(0.42 + input.y * 0.22, 0.18, 0.68) : 0.42;
    this.seaLevel += (seaTarget - this.seaLevel) * Math.min(1, dt * 2.5);

    this.flash = Math.max(0, this.flash - dt * 1.4);
    const u = this.planetMat.uniforms;
    u.uAmplitude.value = this.amplitude + this.flash * 0.2;
    u.uSeaLevel.value = this.seaLevel;
    u.uSeed.value = this.seed - this.flash * 0.25;
    u.uFrequency.value = this.freq;
    u.uSunDir.value.set(5 + input.x * 3 * (input.active ? 0.4 : 0), 3 + input.y * 2 * (input.active ? 0.4 : 0), 4);

    this.planetGroup.rotation.y += input.rotateDelta * 0.7 + dt * 0.1 * m;
    this.planetGroup.rotation.x = clamp(this.planetGroup.rotation.x + input.elevateDelta * 0.25, -0.6, 0.6);
    this.atmoMat.uniforms.uStrength.value = 0.9 + Math.max(0, this.amplitude - 0.6) * 0.5 + this.flash * 0.8;
    (this.atmoMat.uniforms.uColor.value as THREE.Color).setHSL(0.58 - this.amplitude * 0.08, 0.85, 0.62);

    for (const ev of input.events) {
      if (ev.type === 'confirm' || ev.type === 'hold_release') {
        this.seed = range(this.rng, 0, 40);
        this.freq = range(this.rng, 1.6, 2.8);
        this.flash = 1;
        this.ctx.audio.blip(360 + this.seed * 6, 0.35, 'triangle', 0.06);
      }
    }
    void clamp01;

    this.camera.position.z = 7.4 / Math.max(0.62, Math.min(1.8, input.scale));
    this.camera.position.x = Math.sin(this.time * 0.06 * m) * 0.4;
    this.camera.lookAt(0, 0, 0);
  }
}

export default function create(ctx: ExperienceContext) {
  const xp = new PlanetSculptor();
  xp.mount(ctx);
  return xp;
}
