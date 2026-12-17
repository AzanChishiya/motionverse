import {
  BaseExperience, THREE, makeGlowTexture, makeGlowSprite, seeded, range, clamp01,
  type ExperienceContext, type ExperienceInput,
} from './kit';

const EGG_VERTEX = /* glsl */ `
  varying vec3 vPos;
  varying vec3 vN;
  void main() {
    vPos = position;
    vN = normalize(normalMatrix * normal);
    gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
  }
`;

const EGG_FRAGMENT = /* glsl */ `
  uniform float uTime;
  uniform float uGlow;
  uniform float uCrack;
  varying vec3 vPos;
  varying vec3 vN;

  void main() {
    float bands = abs(sin(vPos.y * 4.2 + sin(vPos.x * 3.0) * 1.3));
    float web = abs(sin(vPos.x * 6.0 + sin(vPos.z * 5.0 + vPos.y * 2.0) * 1.6));
    float web2 = abs(sin(vPos.z * 7.0 + sin(vPos.x * 4.0 - vPos.y * 3.0) * 1.4));
    float crack = smoothstep(0.15, 0.0, min(web, web2)) * smoothstep(0.5, 0.95, bands + uCrack * 0.45);

    vec3 base = mix(vec3(0.06, 0.045, 0.11), vec3(0.17, 0.1, 0.24), vPos.y * 0.3 + 0.5);
    float light = 0.42 + 0.6 * max(dot(normalize(vN), normalize(vec3(0.35, 0.7, 0.62))), 0.0);
    vec3 col = base * light;
    vec3 ember = mix(vec3(1.0, 0.32, 0.06), vec3(1.0, 0.82, 0.38), uGlow);
    col += ember * crack * (0.3 + uGlow * 2.4) * (0.65 + 0.35 * sin(uTime * 3.0 + vPos.y * 6.0));
    col += ember * uGlow * 0.12 * smoothstep(0.15, 1.0, vPos.y + 0.55);
    gl_FragColor = vec4(col, 1.0);
  }
`;

const BURST = 150;

class DragonEgg extends BaseExperience {
  private eggGroup = new THREE.Group();
  private eggMat!: THREE.ShaderMaterial;
  private glow!: THREE.Sprite;
  private light!: THREE.PointLight;
  private emberPos!: Float32Array;
  private embers!: THREE.Points;
  private burstPos!: Float32Array;
  private burstVel!: Float32Array;
  private burst!: THREE.Points;
  private burstMat!: THREE.PointsMaterial;
  private burstLife = 0;
  private warmth = 0;
  private flash = 0;
  private shake = 0;
  private rng = seeded('dragon-egg');

  protected build(): void {
    this.setBackdrop('#08040c', { color: '#0b0512', near: 10, far: 30 });
    this.setCamera([0, 1.3, 7.4], [0, 1.1, 0], 48);
    this.scene.add(new THREE.HemisphereLight(0x7a5c9c, 0x140a12, 0.5));
    const tex = this.track(makeGlowTexture(64, 2.0));

    // Ground + nest rocks
    const ground = new THREE.Mesh(
      new THREE.CircleGeometry(9, 40),
      new THREE.MeshStandardMaterial({ color: 0x1c1420, roughness: 1 }),
    );
    ground.rotation.x = -Math.PI / 2;
    this.scene.add(ground);
    const nest = new THREE.InstancedMesh(
      new THREE.IcosahedronGeometry(0.34, 0),
      new THREE.MeshStandardMaterial({ color: 0x3a2a24, roughness: 0.95, flatShading: true }),
      16,
    );
    const dummy = new THREE.Object3D();
    for (let i = 0; i < 16; i++) {
      const a = (i / 16) * Math.PI * 2;
      dummy.position.set(Math.cos(a) * 1.45, 0.16 + Math.sin(i * 2.3) * 0.06, Math.sin(a) * 1.2);
      dummy.rotation.set(this.rng() * 3, this.rng() * 3, 0);
      dummy.scale.setScalar(range(this.rng, 0.7, 1.3));
      dummy.updateMatrix();
      nest.setMatrixAt(i, dummy.matrix);
    }
    this.scene.add(nest);

    // The egg
    this.eggMat = new THREE.ShaderMaterial({
      uniforms: { uTime: { value: 0 }, uGlow: { value: 0.1 }, uCrack: { value: 0 } },
      vertexShader: EGG_VERTEX,
      fragmentShader: EGG_FRAGMENT,
    });
    const egg = new THREE.Mesh(new THREE.SphereGeometry(1, 44, 32), this.eggMat);
    egg.scale.set(0.88, 1.24, 0.88);
    egg.position.y = 1.1;
    this.eggGroup.add(egg);
    this.scene.add(this.eggGroup);

    // Warm glow + light
    this.glow = makeGlowSprite(tex, 0xff7a2e, 3.6, 0.3);
    this.glow.position.set(0, 1.2, -0.4);
    this.scene.add(this.glow);
    this.light = new THREE.PointLight(0xff7a2e, 12, 12, 1.7);
    this.light.position.set(0, 1.6, 1.2);
    this.scene.add(this.light);

    // Rising embers
    const emberCount = this.count(150);
    this.emberPos = new Float32Array(emberCount * 3);
    for (let i = 0; i < emberCount; i++) {
      const a = this.rng() * Math.PI * 2;
      const r = range(this.rng, 0.5, 2.2);
      this.emberPos[i * 3] = Math.cos(a) * r;
      this.emberPos[i * 3 + 1] = range(this.rng, 0, 4.2);
      this.emberPos[i * 3 + 2] = Math.sin(a) * r * 0.7;
    }
    const emberGeo = new THREE.BufferGeometry();
    emberGeo.setAttribute('position', new THREE.BufferAttribute(this.emberPos, 3));
    this.embers = new THREE.Points(emberGeo, new THREE.PointsMaterial({
      color: 0xffa04a, size: 0.1, map: tex, transparent: true, opacity: 0.8, depthWrite: false, blending: THREE.AdditiveBlending,
    }));
    this.embers.frustumCulled = false;
    this.scene.add(this.embers);

    // One-shot hatch burst
    this.burstPos = new Float32Array(BURST * 3);
    this.burstVel = new Float32Array(BURST * 3);
    const burstGeo = new THREE.BufferGeometry();
    burstGeo.setAttribute('position', new THREE.BufferAttribute(this.burstPos, 3));
    this.burstMat = new THREE.PointsMaterial({
      color: 0xffd28a, size: 0.24, map: tex, transparent: true, opacity: 0, depthWrite: false, blending: THREE.AdditiveBlending,
    });
    this.burst = new THREE.Points(burstGeo, this.burstMat);
    this.burst.frustumCulled = false;
    this.scene.add(this.burst);
  }

  private hatch(strength: number): void {
    this.burstLife = 1;
    this.flash = 1;
    this.warmth = 0;
    for (let i = 0; i < BURST; i++) {
      this.burstPos[i * 3] = range(this.rng, -0.3, 0.3);
      this.burstPos[i * 3 + 1] = 1.1 + range(this.rng, -0.3, 0.3);
      this.burstPos[i * 3 + 2] = range(this.rng, -0.3, 0.3);
      const th = this.rng() * Math.PI * 2;
      const ph = Math.acos(this.rng() * 2 - 1);
      const speed = range(this.rng, 1.5, 5.5) * (0.6 + strength);
      this.burstVel[i * 3] = Math.sin(ph) * Math.cos(th) * speed;
      this.burstVel[i * 3 + 1] = Math.cos(ph) * speed + 1.4;
      this.burstVel[i * 3 + 2] = Math.sin(ph) * Math.sin(th) * speed;
    }
    (this.burst.geometry.getAttribute('position') as THREE.BufferAttribute).needsUpdate = true;
    this.shake = 1;
    this.ctx.audio.thump(0.9);
    this.ctx.audio.blip(360, 0.5, 'sawtooth', 0.05);
  }

  protected tick(input: ExperienceInput, dt: number): void {
    const m = this.motion;
    // Fist / pinch warms the egg; palm cools it. A charged hold hatches it.
    const warming = input.active && (input.contract > 0.5 || input.pinch > 0.5 || input.hold > 0.05);
    if (warming) this.warmth = Math.min(1, this.warmth + dt * (0.42 + input.hold * 0.9 + input.pinch * 0.2));
    else if (input.expand > 0.5 && input.active) this.warmth = Math.max(0, this.warmth - dt * 0.5);
    else this.warmth = Math.max(0, this.warmth - dt * 0.08);
    this.flash = Math.max(0, this.flash - dt * 1.6);
    this.shake = Math.max(0, this.shake - dt * 1.5);

    if (input.expand > 0.5 && input.active && this.warmth > 0.72) this.hatch(this.warmth);
    for (const ev of input.events) {
      if (ev.type === 'hold_release' && this.warmth > 0.25) this.hatch(this.warmth);
      if (ev.type === 'confirm' && this.warmth > 0.15) this.hatch(0.7);
      if (ev.type === 'hold_release' || ev.type === 'confirm') void ev;
    }

    const glow = Math.min(1.25, this.warmth * 0.95 + this.flash * 1.4 + Math.sin(this.time * 2.4) * 0.04);
    this.eggMat.uniforms.uTime.value = this.time * m;
    this.eggMat.uniforms.uGlow.value = glow;
    this.eggMat.uniforms.uCrack.value = this.warmth;
    const beat = 1 + Math.sin(this.time * (2.2 + this.warmth * 5)) * (0.015 + this.warmth * 0.03) + this.shake * 0.06;
    this.eggGroup.scale.setScalar(beat);
    this.eggGroup.rotation.z = Math.sin(this.time * 34) * 0.018 * (this.warmth + this.shake);
    this.eggGroup.rotation.y += input.rotateDelta * 0.7 + dt * 0.08 * m;
    this.eggGroup.position.x = input.x * 0.35 * (input.active ? 0.4 : 0);

    this.glow.scale.setScalar(2.8 + glow * 3.2 + this.flash * 4);
    (this.glow.material as THREE.SpriteMaterial).opacity = 0.2 + glow * 0.45;
    this.light.intensity = 10 + glow * 65 + this.flash * 80;
    this.light.color.setHSL(0.07 - this.warmth * 0.035 + this.flash * 0.05, 0.95, 0.56);

    // Embers rise faster as the egg heats
    const pos = this.emberPos;
    for (let i = 0; i < pos.length; i += 3) {
      pos[i + 1] += dt * (0.55 + this.warmth * 1.8 + this.flash * 2.2) * (0.5 + 0.5 * m);
      pos[i] += Math.sin(this.time * 1.4 + i) * 0.15 * dt;
      if (pos[i + 1] > 4.4) {
        const a = this.rng() * Math.PI * 2;
        const r = range(this.rng, 0.4, 2.0);
        pos[i] = Math.cos(a) * r;
        pos[i + 1] = 0.05;
        pos[i + 2] = Math.sin(a) * r * 0.7;
      }
    }
    (this.embers.geometry.getAttribute('position') as THREE.BufferAttribute).needsUpdate = true;
    (this.embers.material as THREE.PointsMaterial).opacity = 0.45 + this.warmth * 0.4 + this.flash * 0.15;

    // Hatch burst
    if (this.burstLife > 0) {
      this.burstLife -= dt * 0.85;
      this.burstLife = Math.max(0, this.burstLife);
      for (let i = 0; i < BURST; i++) {
        const i3 = i * 3;
        this.burstPos[i3] += this.burstVel[i3] * dt;
        this.burstPos[i3 + 1] += this.burstVel[i3 + 1] * dt;
        this.burstPos[i3 + 2] += this.burstVel[i3 + 2] * dt;
        this.burstVel[i3 + 1] -= 3.4 * dt;
        this.burstVel[i3] *= 0.985; this.burstVel[i3 + 2] *= 0.985;
      }
      (this.burst.geometry.getAttribute('position') as THREE.BufferAttribute).needsUpdate = true;
      this.burstMat.opacity = Math.pow(this.burstLife, 1.2);
      this.burstMat.size = 0.26 * (0.5 + this.burstLife);
    } else {
      this.burstMat.opacity = 0;
    }

    this.camera.position.x = Math.sin(this.time * 0.08 * m) * 0.4 + input.x * 0.4 * (input.active ? 0.4 : 0);
    this.camera.position.y = 1.3 + input.y * 0.35 * (input.active ? 0.5 : 0);
    this.camera.position.z = 7.4 / Math.max(0.62, Math.min(1.8, input.scale));
    this.camera.lookAt(0, 1.1, 0);
    void clamp01;
  }
}

export default function create(ctx: ExperienceContext) {
  const xp = new DragonEgg();
  xp.mount(ctx);
  return xp;
}
