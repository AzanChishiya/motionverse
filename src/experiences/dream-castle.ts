import {
  BaseExperience, THREE, makeGlowTexture, makeGlowSprite, seeded, range, clamp01,
  type ExperienceContext, type ExperienceInput,
} from './kit';

const FLAG_VERTEX = /* glsl */ `
  uniform float uTime;
  uniform float uFlutter;
  void main() {
    vec3 p = position;
    float w = clamp(p.x / 0.55, 0.0, 1.0);
    p.z += sin(w * 9.0 - uTime * (5.0 + uFlutter * 5.0)) * 0.1 * w * (0.5 + uFlutter);
    p.y += sin(w * 6.0 - uTime * 4.0) * 0.045 * w;
    gl_Position = projectionMatrix * modelViewMatrix * vec4(p, 1.0);
  }
`;

const FLAG_FRAGMENT = /* glsl */ `
  uniform vec3 uColor;
  void main() { gl_FragColor = vec4(uColor, 1.0); }
`;

interface Flag {
  mat: THREE.ShaderMaterial;
}

class DreamCastle extends BaseExperience {
  private kingdom = new THREE.Group();
  private flags: Flag[] = [];
  private clouds: Array<{ group: THREE.Group; speed: number; phase: number }> = [];
  private sparklePos!: Float32Array;
  private sparkleBase!: Float32Array;
  private sparkles!: THREE.Points;
  private windowMat!: THREE.MeshBasicMaterial;
  private energy = 0;
  private burst = 0;
  private lift = 0;
  private flutter = 0;
  private rng = seeded('dream-castle');

  protected build(): void {
    this.setBackdrop('#070a1e', { color: '#0b1030', near: 16, far: 44 });
    this.setCamera([0, 2.6, 11.5], [0, 2.1, 0], 46);
    this.scene.add(new THREE.HemisphereLight(0x9fb6ff, 0x1a1830, 0.75));
    const moon = new THREE.DirectionalLight(0xd8e2ff, 1.7);
    moon.position.set(-6, 9, 6);
    this.scene.add(moon);

    const stone = new THREE.MeshStandardMaterial({ color: 0xcfc6e0, roughness: 0.82 });
    const stoneDark = new THREE.MeshStandardMaterial({ color: 0x9a91b8, roughness: 0.85 });
    const roofRose = new THREE.MeshStandardMaterial({ color: 0xc25a8a, roughness: 0.55, metalness: 0.15 });
    const roofBlue = new THREE.MeshStandardMaterial({ color: 0x4f6bd8, roughness: 0.5, metalness: 0.2 });
    const roofGold = new THREE.MeshStandardMaterial({ color: 0xe8b84a, roughness: 0.35, metalness: 0.55 });
    const rock = new THREE.MeshStandardMaterial({ color: 0x4a4462, roughness: 1, flatShading: true });
    const grass = new THREE.MeshStandardMaterial({ color: 0x3f8a62, roughness: 0.9, flatShading: true });

    // Floating island base
    const underside = new THREE.Mesh(new THREE.ConeGeometry(3.2, 4.4, 9, 3), rock);
    underside.rotation.x = Math.PI;
    underside.position.y = -2.25;
    this.kingdom.add(underside);
    const lawn = new THREE.Mesh(new THREE.CylinderGeometry(3.25, 3.05, 0.34, 10), grass);
    lawn.position.y = -0.12;
    this.kingdom.add(lawn);

    // Castle keep + tall inner tower
    const keep = new THREE.Mesh(new THREE.BoxGeometry(1.9, 1.5, 1.5), stone);
    keep.position.set(0, 0.85, 0);
    this.kingdom.add(keep);
    const upper = new THREE.Mesh(new THREE.BoxGeometry(1.05, 1.4, 1.0), stone);
    upper.position.set(-0.15, 2.25, -0.1);
    this.kingdom.add(upper);
    const upperRoof = new THREE.Mesh(new THREE.ConeGeometry(0.92, 1.15, 4), roofBlue);
    upperRoof.rotation.y = Math.PI / 4;
    upperRoof.position.set(-0.15, 3.52, -0.1);
    this.kingdom.add(upperRoof);

    // Corner towers
    const towerSpots: Array<[number, number, number, typeof roofRose]> = [
      [-1.1, 0.7, 0.72, roofRose], [1.1, 0.7, 0.72, roofRose], [-1.05, 0.7, -0.72, roofBlue], [1.05, 0.7, -0.72, roofBlue],
    ];
    for (const [tx, ty, tz, roofMat] of towerSpots) {
      const tower = new THREE.Mesh(new THREE.CylinderGeometry(0.34, 0.4, 2.3, 10), i2(tx) % 2 === 0 ? stone : stoneDark);
      tower.position.set(tx, ty + 1.0, tz);
      this.kingdom.add(tower);
      const roof = new THREE.Mesh(new THREE.ConeGeometry(0.52, 1.05, 10), roofMat);
      roof.position.set(tx, ty + 1.0 + 1.15 + 0.5, tz);
      this.kingdom.add(roof);
    }

    // Central spire
    const spire = new THREE.Mesh(new THREE.CylinderGeometry(0.17, 0.24, 1.9, 8), stone);
    spire.position.set(0.42, 2.9, 0.15);
    this.kingdom.add(spire);
    const spireRoof = new THREE.Mesh(new THREE.ConeGeometry(0.38, 1.25, 8), roofGold);
    spireRoof.position.set(0.42, 4.42, 0.15);
    this.kingdom.add(spireRoof);
    const finial = new THREE.Mesh(new THREE.SphereGeometry(0.09, 10, 8), roofGold);
    finial.position.set(0.42, 5.1, 0.15);
    this.kingdom.add(finial);

    // Gatehouse door
    const door = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.62, 0.12), new THREE.MeshStandardMaterial({ color: 0x3a2418, roughness: 0.7 }));
    door.position.set(0, 0.46, 0.77);
    this.kingdom.add(door);

    // Glowing windows
    this.windowMat = new THREE.MeshBasicMaterial({ color: 0xffd98a });
    const winGeo = new THREE.PlaneGeometry(0.13, 0.24);
    const winPositions: Array<[number, number, number, number]> = [
      [-0.55, 1.05, 0.76, 0], [0.55, 1.05, 0.76, 0], [-0.55, 0.65, 0.76, 0], [0.55, 0.65, 0.76, 0],
      [-0.15, 2.35, 0.41, 0], [-0.15, 2.95, 0.41, 0], [0.42, 3.0, 0.39, 0],
      [-1.1, 1.6, 1.08, 0], [-1.1, 2.3, 1.08, 0], [1.1, 1.6, 1.08, 0], [1.1, 2.3, 1.08, 0],
    ];
    for (const [wx, wy, wz] of winPositions) {
      const win = new THREE.Mesh(winGeo, this.windowMat);
      win.position.set(wx, wy, wz);
      if (Math.abs(wz) < 0.5) win.rotation.y = 0;
      this.kingdom.add(win);
    }

    // Flags on the tall roofs
    const flagGeo = new THREE.PlaneGeometry(0.55, 0.3, 10, 2);
    flagGeo.translate(0.275, 0, 0);
    const flagSpots: Array<[number, number, number, number]> = [
      [0.42, 5.18, 0.15, 0xffcf6b], [-0.15, 4.12, -0.1, 0xff8fb8], [-1.1, 4.25, 0.72, 0xff8fb8], [1.1, 4.25, 0.72, 0x8fb6ff],
    ];
    for (const [fx, fy, fz, color] of flagSpots) {
      const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.018, 0.018, 0.75, 5), roofGold);
      pole.position.set(fx, fy + 0.32, fz);
      this.kingdom.add(pole);
      const mat = new THREE.ShaderMaterial({
        uniforms: { uTime: { value: 0 }, uFlutter: { value: 0 }, uColor: { value: new THREE.Color(color) } },
        vertexShader: FLAG_VERTEX,
        fragmentShader: FLAG_FRAGMENT,
        side: THREE.DoubleSide,
      });
      const flag = new THREE.Mesh(flagGeo, mat);
      flag.position.set(fx, fy + 0.56, fz);
      this.kingdom.add(flag);
      this.flags.push({ mat });
    }

    // Cloud bed below the island
    const cloudMat = new THREE.MeshStandardMaterial({ color: 0xd8e2ff, roughness: 1, transparent: true, opacity: 0.72 });
    for (let i = 0; i < 13; i++) {
      const group = new THREE.Group();
      for (let p = 0; p < 4; p++) {
        const puff = new THREE.Mesh(new THREE.SphereGeometry(range(this.rng, 0.5, 1.0), 10, 7), cloudMat);
        puff.position.set(p * 0.75 - 1.1, range(this.rng, -0.15, 0.2), range(this.rng, -0.35, 0.35));
        puff.scale.y = 0.55;
        group.add(puff);
      }
      group.position.set(range(this.rng, -8, 8), range(this.rng, -4.4, -2.8), range(this.rng, -4.5, 2.5));
      group.scale.setScalar(range(this.rng, 0.75, 1.6));
      this.scene.add(group);
      this.clouds.push({ group, speed: range(this.rng, 0.18, 0.45), phase: this.rng() * 6.28 });
    }

    // Stars + moon
    const tex = this.track(makeGlowTexture(64, 2.0));
    const starGeo = new THREE.BufferGeometry();
    const sn = this.count(520);
    const sa = new Float32Array(sn * 3);
    for (let i = 0; i < sn; i++) {
      sa[i * 3] = range(this.rng, -26, 26);
      sa[i * 3 + 1] = range(this.rng, 0, 16);
      sa[i * 3 + 2] = range(this.rng, -28, -10);
    }
    starGeo.setAttribute('position', new THREE.BufferAttribute(sa, 3));
    this.scene.add(new THREE.Points(starGeo, new THREE.PointsMaterial({
      color: 0xdfe8ff, size: 0.34, map: tex, transparent: true, opacity: 0.75, depthWrite: false, blending: THREE.AdditiveBlending,
    })));
    const moonGlow = makeGlowSprite(tex, 0xdfe8ff, 7.5, 0.75);
    moonGlow.position.set(-7.5, 7.0, -15);
    this.scene.add(moonGlow);
    const moonDisc = new THREE.Mesh(new THREE.SphereGeometry(1.05, 24, 16), new THREE.MeshBasicMaterial({ color: 0xe8eeff }));
    moonDisc.position.set(-7.5, 7.0, -16);
    this.scene.add(moonDisc);

    // Sparkles orbiting the castle
    const spCount = this.count(150);
    this.sparklePos = new Float32Array(spCount * 3);
    this.sparkleBase = new Float32Array(spCount * 4);
    for (let i = 0; i < spCount; i++) {
      this.sparkleBase[i * 4] = this.rng() * Math.PI * 2;
      this.sparkleBase[i * 4 + 1] = range(this.rng, 1.6, 4.0);
      this.sparkleBase[i * 4 + 2] = range(this.rng, 0.2, 5.2);
      this.sparkleBase[i * 4 + 3] = range(this.rng, 0.25, 0.9);
    }
    const spGeo = new THREE.BufferGeometry();
    spGeo.setAttribute('position', new THREE.BufferAttribute(this.sparklePos, 3));
    this.sparkles = new THREE.Points(spGeo, new THREE.PointsMaterial({
      color: 0xffe6b0, size: 0.13, map: tex, transparent: true, opacity: 0.85, depthWrite: false, blending: THREE.AdditiveBlending,
    }));
    this.sparkles.frustumCulled = false;
    this.kingdom.add(this.sparkles);

    this.scene.add(this.kingdom);
    function i2(v: number): number { return Math.round(Math.abs(v) * 10); }
  }

  protected tick(input: ExperienceInput, dt: number): void {
    const m = this.motion;
    const target = input.expand - input.contract;
    this.energy += (target - this.energy) * Math.min(1, dt * 3);
    this.burst = Math.max(0, this.burst - dt * 1.2);
    this.lift += input.elevateDelta * 1.1;
    this.lift = Math.min(1.6, Math.max(-0.6, this.lift));
    this.flutter += ((Math.max(0, this.energy) + this.burst + (input.pinch > 0.5 ? 0.6 : 0)) - this.flutter) * Math.min(1, dt * 3);

    const release = Math.max(0, ...input.events.filter((e) => e.type === 'hold_release').map((e) => e.charge ?? 0));
    if (release > 0) {
      this.burst = release;
      this.ctx.audio.blip(780, 0.45, 'triangle', 0.05);
    }
    if (input.events.some((e) => e.type === 'confirm' || e.type === 'click')) {
      this.burst = Math.max(this.burst, 0.6);
      this.ctx.audio.blip(980, 0.3, 'sine', 0.05);
    }

    // Castle rises with palm / elevation, descends into the clouds with a fist
    const yTarget = 1.4 + this.lift * 0.9 + this.energy * 0.85 + this.burst * 0.6 + Math.sin(this.time * 0.6 * m) * 0.12;
    this.kingdom.position.y += (yTarget - this.kingdom.position.y) * Math.min(1, dt * 2.6);
    this.kingdom.position.x = (input.active ? input.x * 0.4 : 0) + Math.sin(this.time * 0.25 * m) * 0.15;
    this.kingdom.rotation.y += input.rotateDelta * 0.6 + dt * 0.08 * m;
    this.kingdom.rotation.z = Math.sin(this.time * 0.4 * m) * 0.025;

    for (const f of this.flags) {
      f.mat.uniforms.uTime.value = this.time;
      f.mat.uniforms.uFlutter.value = 0.4 + this.flutter;
    }
    const winGlow = 0.78 + Math.sin(this.time * 2.5) * 0.08 + this.burst * 0.4 + Math.max(0, this.energy) * 0.2;
    this.windowMat.color.setRGB(1, 0.82 * Math.min(1, winGlow + 0.1), 0.5 * Math.min(1, winGlow));

    // Sparkles orbit and burst outward on release
    const pos = this.sparklePos;
    const base = this.sparkleBase;
    for (let i = 0; i < base.length / 4; i++) {
      const i4 = i * 4;
      const a = base[i4] + this.time * base[i4 + 3] * m;
      const r = base[i4 + 1] + this.burst * 1.8 + Math.max(0, this.energy) * 0.5;
      pos[i * 3] = Math.cos(a) * r;
      pos[i * 3 + 1] = base[i4 + 2] + Math.sin(a * 1.7 + i) * 0.6 + this.burst * 1.2;
      pos[i * 3 + 2] = Math.sin(a) * r * 0.6;
    }
    (this.sparkles.geometry.getAttribute('position') as THREE.BufferAttribute).needsUpdate = true;
    (this.sparkles.material as THREE.PointsMaterial).opacity = 0.65 + Math.max(0, this.energy) * 0.25 + this.burst * 0.3;

    for (const c of this.clouds) {
      c.group.position.x += c.speed * dt * (0.4 + 0.6 * m);
      if (c.group.position.x > 9) c.group.position.x = -9;
      c.group.position.y = -3.6 + Math.sin(this.time * 0.3 * m + c.phase) * 0.15;
    }

    this.camera.position.x = Math.sin(this.time * 0.07 * m) * 0.9 + input.x * 0.5 * (input.active ? 0.4 : 0);
    this.camera.position.y = 2.6 + input.y * 0.5 * (input.active ? 0.4 : 0) + this.lift * 0.4;
    this.camera.position.z = 11.5 / Math.max(0.62, Math.min(1.8, input.scale));
    this.camera.lookAt(0, 2.3, 0);
    void clamp01;
  }
}

export default function create(ctx: ExperienceContext) {
  const xp = new DreamCastle();
  xp.mount(ctx);
  return xp;
}
