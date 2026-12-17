import {
  BaseExperience, THREE, makeGlowTexture, makeGlowSprite, seeded, range, clamp01,
  type ExperienceContext, type ExperienceInput,
} from './kit';

const PLASMA_VERTEX = /* glsl */ `
  uniform float uTime;
  uniform float uIntensity;
  varying vec3 vPos;
  varying vec3 vNormalV;
  varying float vNoise;

  float plasma(vec3 p, float t) {
    float v = sin(p.x * 2.2 + t) * sin(p.y * 2.7 - t * 1.3) + sin(p.z * 3.1 + t * 0.7);
    v += 0.5 * sin((p.x + p.y + p.z) * 4.5 - t * 2.0);
    return v * 0.25 + 0.5;
  }

  void main() {
    vec3 p = position;
    float n = plasma(p * 0.75, uTime * 0.9);
    vec3 displaced = p + normal * (n - 0.5) * (0.22 + uIntensity * 0.42);
    vNoise = n;
    vec4 mv = modelViewMatrix * vec4(displaced, 1.0);
    vPos = displaced;
    vNormalV = normalize(normalMatrix * normal);
    gl_Position = projectionMatrix * mv;
  }
`;

const PLASMA_FRAGMENT = /* glsl */ `
  uniform float uTime;
  uniform float uIntensity;
  varying vec3 vPos;
  varying vec3 vNormalV;
  varying float vNoise;

  float plasma(vec3 p, float t) {
    float v = sin(p.x * 2.6 + t * 0.8) * sin(p.y * 2.9 - t * 0.6) + sin(p.z * 3.3 + t * 0.9);
    v += 0.5 * sin((p.x - p.y + p.z) * 5.0 - t * 1.4);
    return v * 0.25 + 0.5;
  }

  void main() {
    float n = clamp(plasma(vPos * 1.05, uTime), 0.0, 1.0);
    float n2 = clamp(plasma(vPos * 2.1 + 3.0, uTime * 1.4), 0.0, 1.0);
    vec3 deep = vec3(0.11, 0.02, 0.24);
    vec3 hot = vec3(1.0, 0.22, 0.62);
    vec3 core = vec3(0.45, 0.9, 1.0);
    vec3 col = mix(deep, hot, smoothstep(0.25, 0.75, n));
    col = mix(col, core, smoothstep(0.62, 0.95, n * n2 + uIntensity * 0.25));
    float fresnel = pow(1.0 - max(dot(normalize(vNormalV), vec3(0.0, 0.0, 1.0)), 0.0), 2.2);
    col += vec3(0.55, 0.3, 1.0) * fresnel * 0.8;
    col *= 0.55 + uIntensity * 0.6 + n * 0.5;
    gl_FragColor = vec4(col, 1.0);
  }
`;

interface Bolt {
  line: THREE.Line;
  points: Float32Array;
  timer: number;
  interval: number;
  active: number;
}

class PlasmaStorm extends BaseExperience {
  private globe!: THREE.Mesh;
  private globeMat!: THREE.ShaderMaterial;
  private bolts: Bolt[] = [];
  private glow!: THREE.Sprite;
  private energy = 0;
  private intensity = 1;
  private flash = 0;
  private rng = seeded('plasma-storm');

  protected build(): void {
    this.setBackdrop('#05030f', { color: '#060414', near: 18, far: 50 });
    this.setCamera([0, 0, 8.2], [0, 0, 0], 50);

    const geo = new THREE.IcosahedronGeometry(2.1, 24);
    this.globeMat = new THREE.ShaderMaterial({
      uniforms: { uTime: { value: 0 }, uIntensity: { value: 1 } },
      vertexShader: PLASMA_VERTEX,
      fragmentShader: PLASMA_FRAGMENT,
    });
    this.globe = new THREE.Mesh(geo, this.globeMat);
    this.scene.add(this.globe);

    // Outer corona shell
    const corona = new THREE.Mesh(
      new THREE.SphereGeometry(2.6, 40, 28),
      new THREE.ShaderMaterial({
        uniforms: { uColor: { value: new THREE.Color(0xb45cff) }, uStrength: { value: 1 } },
        vertexShader: /* glsl */ `
          varying vec3 vN; varying vec3 vView;
          void main() {
            vec4 mv = modelViewMatrix * vec4(position, 1.0);
            vN = normalize(normalMatrix * normal);
            vView = normalize(-mv.xyz);
            gl_Position = projectionMatrix * mv;
          }
        `,
        fragmentShader: /* glsl */ `
          uniform vec3 uColor; uniform float uStrength;
          varying vec3 vN; varying vec3 vView;
          void main() {
            float rim = pow(1.0 - abs(dot(normalize(vN), normalize(vView))), 3.4);
            gl_FragColor = vec4(uColor, rim * 0.9 * uStrength);
          }
        `,
        transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.BackSide,
      }),
    );
    this.scene.add(corona);

    const tex = this.track(makeGlowTexture(64, 2.0));
    this.glow = makeGlowSprite(tex, 0xc06bff, 8.5, 0.35);
    this.glow.position.z = -1.5;
    this.scene.add(this.glow);

    // Lightning bolts: jagged line segments regenerated on a timer
    const SEG = 12;
    for (let i = 0; i < 7; i++) {
      const points = new Float32Array((SEG + 1) * 3);
      const g = new THREE.BufferGeometry();
      g.setAttribute('position', new THREE.BufferAttribute(points, 3));
      const m = new THREE.LineBasicMaterial({ color: 0xd8e6ff, transparent: true, opacity: 0.9, blending: THREE.AdditiveBlending, depthWrite: false });
      const line = new THREE.Line(g, m);
      line.frustumCulled = false;
      this.scene.add(line);
      this.bolts.push({ line, points, timer: this.rng() * 0.3, interval: range(this.rng, 0.08, 0.28), active: 0 });
    }

    // Dust particles orbiting the storm
    const starGeo = new THREE.BufferGeometry();
    const n = this.count(500);
    const arr = new Float32Array(n * 3);
    for (let i = 0; i < n; i++) {
      const th = range(this.rng, 0, Math.PI * 2);
      const ph = range(this.rng, 0.2, 1.5);
      const r = range(this.rng, 12, 26);
      arr[i * 3] = Math.cos(th) * Math.sin(ph) * r;
      arr[i * 3 + 1] = Math.cos(ph) * r * 0.7;
      arr[i * 3 + 2] = Math.sin(th) * Math.sin(ph) * r - 8;
    }
    starGeo.setAttribute('position', new THREE.BufferAttribute(arr, 3));
    this.scene.add(new THREE.Points(starGeo, new THREE.PointsMaterial({
      color: 0xd0bfff, size: 0.42, map: tex, transparent: true, opacity: 0.6, depthWrite: false, blending: THREE.AdditiveBlending,
    })));
  }

  private regenerateBolt(b: Bolt, pointer: THREE.Vector3, wild: boolean): void {
    const start = new THREE.Vector3(range(this.rng, -2.6, 2.6), range(this.rng, -2.2, 2.2), range(this.rng, -0.5, 2));
    const end = wild && this.rng() > 0.4
      ? pointer.clone().add(new THREE.Vector3(range(this.rng, -1.2, 1.2), range(this.rng, -1.2, 1.2), range(this.rng, -1, 1)))
      : new THREE.Vector3(range(this.rng, -3.4, 3.4), range(this.rng, -3.0, 3.0), range(this.rng, -1.5, 2.5));
    const SEG = 12;
    for (let s = 0; s <= SEG; s++) {
      const t = s / SEG;
      const jag = Math.sin(t * Math.PI) * 0.9;
      b.points[s * 3] = start.x + (end.x - start.x) * t + range(this.rng, -jag, jag) * 0.5;
      b.points[s * 3 + 1] = start.y + (end.y - start.y) * t + range(this.rng, -jag, jag) * 0.5;
      b.points[s * 3 + 2] = start.z + (end.z - start.z) * t + range(this.rng, -jag, jag) * 0.3;
    }
    (b.line.geometry.getAttribute('position') as THREE.BufferAttribute).needsUpdate = true;
    b.interval = range(this.rng, 0.05, wild ? 0.12 : 0.3);
    b.timer = b.interval;
    b.active = 1;
  }

  protected tick(input: ExperienceInput, dt: number): void {
    const m = this.motion;
    const target = input.expand - input.contract;
    this.energy += (target - this.energy) * Math.min(1, dt * 3);
    this.flash = Math.max(0, this.flash - dt * 2.2);
    const intensityTarget = clamp01(0.8 + Math.max(0, this.energy) * 0.5 + (input.pinch > 0.5 ? 0.35 : 0) + this.flash * 1.2);
    this.intensity += (intensityTarget - this.intensity) * Math.min(1, dt * 4);

    this.globeMat.uniforms.uTime.value = this.time * (0.8 + this.intensity * 0.9) * m;
    this.globeMat.uniforms.uIntensity.value = this.intensity;
    this.globe.rotation.y += input.rotateDelta * 0.8 + dt * 0.2 * m;
    this.globe.rotation.x = input.y * 0.3 * (input.active ? 1 : 0) + Math.sin(this.time * 0.4 * m) * 0.1;
    this.globe.scale.setScalar(1 + this.flash * 0.12 + Math.max(0, this.energy) * 0.08);

    this.glow.scale.setScalar(8.2 + this.intensity * 2 + this.flash * 4);
    (this.glow.material as THREE.SpriteMaterial).opacity = 0.28 + this.intensity * 0.2 + this.flash * 0.25;
    (this.glow.material as THREE.SpriteMaterial).color.setHSL(0.78 - this.intensity * 0.12, 0.9, 0.62);

    const pointer = new THREE.Vector3(input.x * 3.2, input.y * 2.2, 1.6);
    let wild = this.flash > 0.1 || input.expand > 0.5 || (input.pinch > 0.5 && input.active);
    for (const b of this.bolts) {
      b.timer -= dt;
      if (b.timer <= 0) {
        const spawnChance = wild ? 0.85 : 0.42;
        if (this.rng() < spawnChance) this.regenerateBolt(b, pointer, wild);
        else {
          b.timer = range(this.rng, 0.1, 0.4);
          b.active = 0;
        }
      }
      b.active = Math.max(0, b.active - dt * 3.5);
      (b.line.material as THREE.LineBasicMaterial).opacity = b.active * (0.5 + this.intensity * 0.5);
      b.line.visible = b.active > 0.02;
    }

    for (const ev of input.events) {
      if (ev.type === 'hold_release' || ev.type === 'confirm') {
        this.flash = 1;
        for (const b of this.bolts) this.regenerateBolt(b, pointer, true);
        this.ctx.audio.blip(ev.type === 'confirm' ? 980 : 240, 0.3, 'sawtooth', 0.05);
      }
    }

    this.camera.position.x = Math.sin(this.time * 0.1 * m) * 0.7 + input.x * 0.35 * (input.active ? 0.4 : 0);
    this.camera.position.y = Math.cos(this.time * 0.08 * m) * 0.4 + input.y * 0.35 * (input.active ? 0.4 : 0);
    this.camera.position.z = 8.2 / Math.max(0.62, Math.min(1.8, input.scale));
    this.camera.lookAt(0, 0, 0);
  }
}

export default function create(ctx: ExperienceContext) {
  const xp = new PlasmaStorm();
  xp.mount(ctx);
  return xp;
}
