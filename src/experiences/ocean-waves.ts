import {
  BaseExperience, THREE, makeGlowTexture, makeGlowSprite, seeded, range, clamp01,
  type ExperienceContext, type ExperienceInput,
} from './kit';

const OCEAN_VERTEX = /* glsl */ `
  uniform float uTime;
  uniform float uAmp;
  uniform vec2 uPointer;
  uniform float uPush;
  uniform float uWhirl;
  varying vec3 vNormalW;
  varying float vH;
  varying vec2 vUv;
  varying vec2 vWorld;

  float baseWave(vec2 p) {
    float h = 0.0;
    h += sin(p.x * 0.5 + uTime * 1.1) * 0.32;
    h += sin(p.y * 0.62 - uTime * 0.9 + 1.3) * 0.26;
    h += sin((p.x + p.y) * 0.9 + uTime * 1.6) * 0.14;
    h += sin((p.x - p.y * 0.7) * 1.7 - uTime * 2.0) * 0.07;
    return h;
  }

  float waveHeight(vec2 p) {
    float h = baseWave(p);
    vec3 rel = vec3(p.x - uPointer.x, 0.0, p.y - uPointer.y);
    float d = length(rel.xz);
    // ring swell pushed from the interaction point
    if (uPush > 0.001) {
      h += sin(d * 2.6 - uTime * 5.0) * exp(-d * 0.35) * uPush * 0.8;
    }
    // whirlpool dip around the pointer
    if (uWhirl > 0.001) {
      h -= exp(-d * d * 0.28) * 0.85 * uWhirl;
    }
    return h * uAmp;
  }

  void main() {
    vec3 p = position;
    vUv = uv;
    float h = waveHeight(p.xz);
    p.y += h;
    float e = 0.22;
    float hx = waveHeight(p.xz + vec2(e, 0.0)) - waveHeight(p.xz - vec2(e, 0.0));
    float hz = waveHeight(p.xz + vec2(0.0, e)) - waveHeight(p.xz - vec2(0.0, e));
    vNormalW = normalize(vec3(-hx / (2.0 * e), 1.0, -hz / (2.0 * e)));
    vH = h;
    vWorld = p.xz;
    gl_Position = projectionMatrix * modelViewMatrix * vec4(p, 1.0);
  }
`;

const OCEAN_FRAGMENT = /* glsl */ `
  uniform vec3 uDeep;
  uniform vec3 uShallow;
  uniform float uTime;
  varying vec3 vNormalW;
  varying float vH;
  varying vec2 vUv;
  varying vec2 vWorld;

  void main() {
    vec3 n = normalize(vNormalW);
    vec3 sunDir = normalize(vec3(0.35, 0.7, 0.45));
    vec3 col = mix(uDeep, uShallow, smoothstep(-0.35, 0.55, vH));
    float diff = max(dot(n, sunDir), 0.0);
    col *= 0.55 + 0.65 * diff;
    vec3 viewDir = normalize(cameraPosition - vec3(vWorld.x, vH, vWorld.y));
    vec3 halfVec = normalize(sunDir + viewDir);
    float spec = pow(max(dot(n, halfVec), 0.0), 60.0);
    col += vec3(1.0, 0.93, 0.78) * spec * 1.1;
    float foam = smoothstep(0.36, 0.62, vH + sin(vWorld.x * 6.0 + vWorld.y * 5.0 + uTime * 2.0) * 0.06);
    col = mix(col, vec3(0.9, 0.95, 1.0), foam * 0.6);
    // distant haze
    col = mix(col, vec3(0.16, 0.26, 0.38), smoothstep(10.0, 22.0, length(vWorld)));
    gl_FragColor = vec4(col, 1.0);
  }
`;

class OceanWaves extends BaseExperience {
  private oceanMat!: THREE.ShaderMaterial;
  private pointer = new THREE.Vector2(0, 0);
  private push = 0;
  private whirl = 0;
  private amp = 1;
  private pushCooldown = 0;
  private rng = seeded('ocean-waves');

  protected build(): void {
    this.setBackdrop('#0a1b2c', { color: '#16304a', near: 16, far: 46 });
    this.setCamera([0, 3.6, 9.5], [0, 0.2, -2], 50);

    const geo = new THREE.PlaneGeometry(36, 36, 100, 100);
    geo.rotateX(-Math.PI / 2);
    geo.translate(0, 0, -8);
    this.oceanMat = new THREE.ShaderMaterial({
      uniforms: {
        uTime: { value: 0 },
        uAmp: { value: 1 },
        uPointer: { value: this.pointer },
        uPush: { value: 0 },
        uWhirl: { value: 0 },
        uDeep: { value: new THREE.Color(0x05223a) },
        uShallow: { value: new THREE.Color(0x1d7d97) },
      },
      vertexShader: OCEAN_VERTEX,
      fragmentShader: OCEAN_FRAGMENT,
    });
    const ocean = new THREE.Mesh(geo, this.oceanMat);
    this.scene.add(ocean);

    // Low sun at the horizon
    const tex = this.track(makeGlowTexture(64, 2.0));
    const sun = makeGlowSprite(tex, 0xffd9a0, 9, 0.9);
    sun.position.set(5.5, 4.2, -24);
    this.scene.add(sun);
    const sunCore = new THREE.Mesh(
      new THREE.SphereGeometry(1.4, 20, 14),
      new THREE.MeshBasicMaterial({ color: 0xffe9c4 }),
    );
    sunCore.position.set(5.5, 4.0, -25);
    this.scene.add(sunCore);

    // Distant clouds on the horizon
    const cloudMat = new THREE.MeshBasicMaterial({ color: 0x33465e, transparent: true, opacity: 0.6 });
    for (let i = 0; i < 8; i++) {
      const cloud = new THREE.Mesh(new THREE.SphereGeometry(range(this.rng, 1.4, 2.8), 10, 6), cloudMat);
      cloud.position.set(range(this.rng, -16, 16), range(this.rng, 4.5, 7), -24);
      cloud.scale.y = 0.28;
      cloud.scale.x *= 2.2;
      this.scene.add(cloud);
    }
  }

  protected tick(input: ExperienceInput, dt: number): void {
    const m = this.motion;
    const mat = this.oceanMat;
    mat.uniforms.uTime.value = this.time * m;

    // Interaction point on world XZ
    const tx = input.x * 7;
    const tz = -input.y * 4 - 1.5;
    this.pointer.x += (tx - this.pointer.x) * Math.min(1, dt * 4);
    this.pointer.y += (tz - this.pointer.y) * Math.min(1, dt * 4);

    // Palm pushes a swell ring; pinch creates a whirlpool; fist calms the sea
    this.pushCooldown -= dt;
    if (input.active && input.expand > 0.5 && this.pushCooldown <= 0) {
      this.push = 1;
      this.pushCooldown = 0.75;
      this.ctx.audio.blip(180, 0.3, 'sine', 0.05);
    }
    if (input.pinch > 0.5 && input.active) this.whirl = Math.min(1, this.whirl + dt * 3.5);
    else this.whirl = Math.max(0, this.whirl - dt * 1.8);
    this.push = Math.max(0, this.push - dt * 0.75);

    const ampTarget = input.contract > 0.5 ? 0.45 : input.active ? 1.1 : 0.95;
    this.amp += (ampTarget - this.amp) * Math.min(1, dt * 2);
    mat.uniforms.uAmp.value = this.amp;
    mat.uniforms.uPush.value = this.push;
    mat.uniforms.uWhirl.value = this.whirl;

    const release = Math.max(0, ...input.events.filter((e) => e.type === 'hold_release').map((e) => e.charge ?? 0));
    if (release > 0) {
      this.push = 1.4;
      this.ctx.audio.thump(0.4);
    }

    // Camera: orbit with rotation, rise with elevation, zoom with scale
    const yaw = Math.sin(this.time * 0.06 * m) * 0.12;
    this.camera.position.x = Math.sin(yaw + input.x * 0.15) * 8;
    this.camera.position.z = 9.5 / Math.max(0.6, Math.min(1.8, input.scale));
    this.camera.position.y = 3.6 + input.y * 0.6;
    this.camera.rotation.y = input.rotateDelta * 0.25;
    this.camera.lookAt(0, 0.2, -2);
    void clamp01;
  }
}

export default function create(ctx: ExperienceContext) {
  const xp = new OceanWaves();
  xp.mount(ctx);
  return xp;
}
