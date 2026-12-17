import {
  BaseExperience, ParticleField, THREE, applyGradientEnvironment, makeGlowTexture, makeGlowSprite, seeded, range, clamp01,
  type ExperienceContext, type ExperienceInput,
} from './kit';

const FALL_VERT = /* glsl */ `
  uniform float uTime;
  varying vec2 vUv;
  void main() {
    vUv = uv;
    vec3 p = position;
    p.z += sin(p.y * 2.2 + uTime * 5.0) * 0.14 * uv.y + sin(p.x * 5.0 + uTime * 3.0) * 0.05;
    p.x += sin(p.y * 1.3 - uTime * 2.0) * 0.06;
    gl_Position = projectionMatrix * modelViewMatrix * vec4(p, 1.0);
  }
`;

const FALL_FRAG = /* glsl */ `
  uniform float uTime;
  uniform float uBright;
  uniform float uWide;
  varying vec2 vUv;
  void main() {
    float flow = vUv.y * 6.0 + uTime * (1.25 + uBright * 0.6);
    float streak = sin(vUv.x * (44.0 / uWide) + sin(flow * 1.7 + vUv.x * 9.0) * 1.4) * 0.5 + 0.5;
    streak = pow(streak, 3.0);
    float band = 0.5 + 0.5 * sin(vUv.x * 9.0 + vUv.y * 4.0 + uTime * 0.5);
    float h = fract(vUv.x * 0.95 + uTime * 0.035 + band * 0.07);
    vec3 rainbow = clamp(abs(mod(h * 6.0 + vec3(0.0, 4.0, 2.0), 6.0) - 3.0) - 1.0, 0.0, 1.0);
    vec3 water = mix(vec3(0.2, 0.5, 1.0), vec3(0.86, 0.97, 1.0), streak);
    vec3 col = mix(water, rainbow, 0.45 * (0.35 + 0.65 * band));
    col += vec3(0.35) * streak;
    float edge = smoothstep(0.0, 0.16, vUv.x) * smoothstep(1.0, 0.84, vUv.x);
    float topFade = smoothstep(1.0, 0.93, vUv.y);
    float alpha = edge * (0.34 + 0.58 * streak) * uBright * topFade;
    gl_FragColor = vec4(col * (0.9 + streak * 0.9), alpha);
  }
`;

const POOL_VERT = /* glsl */ `
  varying vec2 vUv;
  void main() {
    vUv = uv;
    gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
  }
`;

const POOL_FRAG = /* glsl */ `
  uniform float uTime;
  uniform float uBright;
  varying vec2 vUv;
  void main() {
    vec2 p = vUv * 2.0 - 1.0;
    float d = length(p);
    float ring = 0.5 + 0.5 * sin(d * 24.0 - uTime * 4.0);
    float ring2 = 0.5 + 0.5 * sin(d * 9.0 - uTime * 2.2 + 1.3);
    float fade = smoothstep(1.0, 0.2, d);
    float h = fract(d * 1.1 + atan(p.y, p.x) / 6.2831 + uTime * 0.03);
    vec3 rainbow = clamp(abs(mod(h * 6.0 + vec3(0.0, 4.0, 2.0), 6.0) - 3.0) - 1.0, 0.0, 1.0);
    vec3 col = mix(vec3(0.3, 0.65, 1.0), rainbow, 0.55 * ring2);
    float alpha = (ring * 0.35 + ring2 * 0.2 + 0.12) * fade * uBright;
    gl_FragColor = vec4(col * (0.8 + ring * 0.6), alpha);
  }
`;

class RainbowWaterfall extends BaseExperience {
  private fallMat!: THREE.ShaderMaterial;
  private poolMat!: THREE.ShaderMaterial;
  private mist!: ParticleField;
  private arcs: THREE.Mesh[] = [];
  private arcGroup = new THREE.Group();
  private world = new THREE.Group();
  private energy = 0;
  private yaw = 0;
  private rng = seeded('rainbow-waterfall');

  protected build(): void {
    this.setBackdrop('#050a18', { color: '#071026', near: 16, far: 42 });
    this.setCamera([0, 1.6, 11.8], [0, 1.5, 0], 46);
    const env = applyGradientEnvironment(this.scene, '#8fd0ff', '#3a4f9a', '#070c1c');
    this.track(env);
    this.scene.add(new THREE.AmbientLight(0x8fb4ff, 0.6));
    const moon = new THREE.DirectionalLight(0xd8e8ff, 0.9);
    moon.position.set(-4, 9, 6);
    this.scene.add(moon);
    const glowLight = new THREE.PointLight(0x7fc8ff, 70, 26, 1.7);
    glowLight.position.set(0, 2.5, 3.5);
    this.scene.add(glowLight);
    this.scene.add(this.world);

    // Rock cliffs
    const rockMat = new THREE.MeshStandardMaterial({ color: 0x1a2436, roughness: 0.92, metalness: 0.05 });
    const mossMat = new THREE.MeshStandardMaterial({ color: 0x1f5a48, roughness: 0.9 });
    const cliffDefs: Array<[number, number, number, number, number, number]> = [
      [-3.2, 2.2, -0.8, 2.6, 7.2, 2.4], [3.2, 2.0, -0.8, 2.6, 6.8, 2.4], [0, 5.6, -1.2, 4.2, 1.0, 2.6],
      [-4.6, 0.2, 0.2, 1.6, 3.4, 2.0], [4.6, 0.0, 0.2, 1.6, 3.0, 2.0],
    ];
    for (const [x, y, z, w, h, d] of cliffDefs) {
      const rock = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), rockMat);
      rock.position.set(x, y, z);
      rock.rotation.y = range(this.rng, -0.15, 0.15);
      this.world.add(rock);
      const cap = new THREE.Mesh(new THREE.BoxGeometry(w * 1.02, 0.24, d * 1.02), mossMat);
      cap.position.set(x, y + h / 2 + 0.1, z);
      this.world.add(cap);
    }
    // Base rocks
    for (let i = 0; i < 9; i++) {
      const r = range(this.rng, 0.5, 1.2);
      const rock = new THREE.Mesh(new THREE.DodecahedronGeometry(r, 0), rockMat);
      const side = i % 2 === 0 ? -1 : 1;
      rock.position.set(side * range(this.rng, 2.6, 5.2), -2.3 + r * 0.4, range(this.rng, -1.5, 1.6));
      rock.rotation.set(this.rng() * 3, this.rng() * 3, this.rng() * 3);
      this.world.add(rock);
    }

    // Waterfall sheet
    this.fallMat = new THREE.ShaderMaterial({
      uniforms: { uTime: { value: 0 }, uBright: { value: 1 }, uWide: { value: 1 } },
      vertexShader: FALL_VERT, fragmentShader: FALL_FRAG,
      transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide,
    });
    const fall = new THREE.Mesh(new THREE.PlaneGeometry(3.6, 8.6, 24, 60), this.fallMat);
    fall.position.set(0, 1.5, 0.25);
    this.world.add(fall);

    // Glowing pool with ripples
    this.poolMat = new THREE.ShaderMaterial({
      uniforms: { uTime: { value: 0 }, uBright: { value: 1 } },
      vertexShader: POOL_VERT, fragmentShader: POOL_FRAG,
      transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide,
    });
    const pool = new THREE.Mesh(new THREE.CircleGeometry(4.6, 56), this.poolMat);
    pool.rotation.x = -Math.PI / 2;
    pool.position.set(0, -2.35, 0.6);
    pool.scale.set(1.15, 0.85, 1);
    this.world.add(pool);
    const basin = new THREE.Mesh(
      new THREE.CircleGeometry(5.0, 48),
      new THREE.MeshStandardMaterial({ color: 0x0b1830, roughness: 0.12, metalness: 0.8, envMapIntensity: 1.4 }),
    );
    basin.rotation.x = -Math.PI / 2;
    basin.position.set(0, -2.45, 0.6);
    basin.scale.set(1.15, 0.85, 1);
    this.world.add(basin);

    // Rainbow arcs
    const arcColors = [0xff4d5e, 0xff9a3c, 0xffe14d, 0x5dff8a, 0x4db8ff, 0x9a6bff];
    arcColors.forEach((color, i) => {
      const radius = 4.5 - i * 0.17;
      const geo = new THREE.TorusGeometry(radius, 0.085, 8, 72, Math.PI * 0.94);
      const mat = new THREE.MeshBasicMaterial({
        color, transparent: true, opacity: 0.5, blending: THREE.AdditiveBlending, depthWrite: false, toneMapped: false,
      });
      const arc = new THREE.Mesh(geo, mat);
      arc.rotation.z = Math.PI * 0.03;
      this.arcGroup.add(arc);
      this.arcs.push(arc);
    });
    this.arcGroup.position.set(0, -1.7, -0.9);
    this.world.add(this.arcGroup);

    // Mist particles at the base
    this.mist = new ParticleField({
      count: this.count(520),
      radius: 3.4,
      innerRadius: 0.6,
      distribution: 'box',
      colorA: 0x9fdcff,
      colorB: 0xffffff,
      size: 34,
      opacity: 0.55,
      seed: this.rng,
    });
    this.mist.points.position.set(0, -1.5, 1.2);
    this.mist.points.scale.set(1.15, 0.55, 0.7);
    this.scene.add(this.mist.points);

    // Top glow
    const glowTex = this.track(makeGlowTexture(64, 2.0));
    const topGlow = makeGlowSprite(glowTex, 0xbfe8ff, 6.5, 0.3);
    topGlow.position.set(0, 5.2, -0.6);
    this.world.add(topGlow);
    const bottomGlow = makeGlowSprite(glowTex, 0x7fb8ff, 8, 0.22);
    bottomGlow.position.set(0, -1.6, 0.8);
    this.world.add(bottomGlow);
    // Distant stars
    const starPos = new Float32Array(this.count(200) * 3);
    for (let i = 0; i < starPos.length / 3; i++) {
      starPos[i * 3] = range(this.rng, -18, 18);
      starPos[i * 3 + 1] = range(this.rng, 3, 13);
      starPos[i * 3 + 2] = range(this.rng, -16, -8);
    }
    const starGeo = new THREE.BufferGeometry();
    starGeo.setAttribute('position', new THREE.BufferAttribute(starPos, 3));
    this.scene.add(new THREE.Points(starGeo, new THREE.PointsMaterial({
      color: 0xbfd8ff, size: 0.14, map: glowTex, transparent: true, opacity: 0.7,
      blending: THREE.AdditiveBlending, depthWrite: false, sizeAttenuation: true,
    })));
  }

  protected tick(input: ExperienceInput, dt: number): void {
    const m = this.motion;
    this.yaw += input.rotateDelta * 0.55;
    this.energy = Math.max(0, this.energy - dt * 1.1);

    for (const ev of input.events) {
      if (ev.type === 'confirm') {
        this.energy = 1;
        this.ctx.audio.blip(700, 0.35, 'sine', 0.05);
        this.ctx.audio.thump(0.4);
      }
      if (ev.type === 'hold_release') {
        this.energy = Math.max(this.energy, 0.5 + 0.5 * (ev.charge ?? 0.5));
        this.ctx.audio.blip(920, 0.4, 'triangle', 0.05);
      }
    }

    let brightTarget = 0.9;
    if (input.expand > 0.5) brightTarget = 1.5;
    else if (input.contract > 0.5) brightTarget = 0.55;
    brightTarget += input.hold * 0.55 + this.energy * 0.6;
    const bright = clamp01(brightTarget * 0.8);
    const t = this.time;

    this.fallMat.uniforms.uTime.value = t;
    this.fallMat.uniforms.uBright.value = 0.55 + bright * 0.75;
    this.fallMat.uniforms.uWide.value = 1 + input.expand * 0.35 - input.contract * 0.15;
    this.poolMat.uniforms.uTime.value = t;
    this.poolMat.uniforms.uBright.value = 0.45 + bright * 0.8 + this.energy * 0.5;

    this.world.rotation.y = this.yaw;

    // Rainbow arcs shimmer and rise with energy
    this.arcGroup.position.y = -1.7 + this.energy * 0.45 + Math.sin(t * 0.9 * m) * 0.08;
    this.arcGroup.scale.setScalar(1 + this.energy * 0.08 + input.hold * 0.06);
    for (let i = 0; i < this.arcs.length; i++) {
      const arc = this.arcs[i];
      const mat = arc.material as THREE.MeshBasicMaterial;
      mat.opacity = (0.22 + bright * 0.4) * (0.75 + 0.25 * Math.sin(t * 1.6 * m + i * 0.7)) + this.energy * 0.25;
    }

    // Mist rises, swirls with the hand and bursts on confirm
    this.mist.update(dt);
    const u = this.mist.uniforms;
    u.uPointer.value.set(input.x * 2.8, input.y * 1.6 - 0.8, 0);
    u.uAttract.value = -input.expand * 0.9 + input.contract * 0.45 + this.energy * 0.9;
    u.uSwirl.value = Math.sin(t * 0.6 * m) * 0.6 + input.rotateDelta * 30 + this.energy * 2.4;
    u.uExpand.value = 1 + input.expand * 0.3 + this.energy * 0.45 - input.contract * 0.2;
    u.uSize.value = 34 + bright * 14;
    u.uOpacity.value = 0.4 + bright * 0.35;

    // Waterfall scale breathes
    this.camera.position.set(
      Math.sin(t * 0.06 * m) * 1.2 + (input.active ? input.x * 0.7 : 0),
      1.6 + (input.active ? input.y * 0.5 : 0) + input.elevateDelta * 2,
      11.8 / Math.max(0.62, Math.min(1.9, input.scale)),
    );
    this.camera.lookAt(0, 1.4, 0);
  }
}

export default function create(ctx: ExperienceContext) {
  const xp = new RainbowWaterfall();
  xp.mount(ctx);
  return xp;
}
