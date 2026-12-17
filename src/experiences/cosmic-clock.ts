import {
  BaseExperience, THREE, makeGlowTexture, makeGlowSprite, addLightRig, seeded, range, clamp01,
  type ExperienceContext, type ExperienceInput,
} from './kit';

class CosmicClock extends BaseExperience {
  private clock = new THREE.Group();
  private hourHand!: THREE.Group;
  private minuteHand!: THREE.Group;
  private secondHand!: THREE.Group;
  private outerRing!: THREE.Group;
  private orrery = new THREE.Group();
  private planets: Array<{ pivot: THREE.Group; speed: number }> = [];
  private baseSeconds = 0;
  private elapsed = 0;
  private timeScale = 1;
  private tickedSecond = -1;
  private flash = 0;
  private rng = seeded('cosmic-clock');

  protected build(): void {
    this.setBackdrop('#050817', { color: '#060b1d', near: 18, far: 55 });
    this.setCamera([0, 0, 10.5], [0, 0, 0], 46);
    addLightRig(this.scene, { sky: 0xbfd8ff, ground: 0x1a2440, hemiIntensity: 0.55, keyColor: 0xfff0d0, keyIntensity: 1.8, rimColor: 0x7a9cff, rimIntensity: 1.2 });
    const now = new Date();
    this.baseSeconds = now.getHours() * 3600 + now.getMinutes() * 60 + now.getSeconds() + now.getMilliseconds() / 1000;

    const gold = new THREE.MeshStandardMaterial({ color: 0xd8b25a, roughness: 0.3, metalness: 0.85, emissive: 0x6b4d16, emissiveIntensity: 0.35 });
    const silver = new THREE.MeshStandardMaterial({ color: 0xb8c4d8, roughness: 0.35, metalness: 0.8, emissive: 0x2a3550, emissiveIntensity: 0.3 });
    const darkBlue = new THREE.MeshStandardMaterial({ color: 0x18243f, roughness: 0.6, metalness: 0.4 });

    // Clock face plate
    const plate = new THREE.Mesh(new THREE.CylinderGeometry(3.3, 3.3, 0.12, 64), darkBlue);
    plate.rotation.x = Math.PI / 2;
    this.clock.add(plate);
    const plateGlow = new THREE.Mesh(
      new THREE.RingGeometry(2.45, 3.2, 64),
      new THREE.MeshBasicMaterial({ color: 0x3a5fa8, transparent: true, opacity: 0.5, side: THREE.DoubleSide }),
    );
    plateGlow.position.z = 0.08;
    this.clock.add(plateGlow);

    // Concentric rings
    const ringRadii = [3.55, 3.05, 2.5, 1.9];
    ringRadii.forEach((r, i) => {
      const torus = new THREE.Mesh(new THREE.TorusGeometry(r, 0.045, 8, 110), i % 2 ? silver : gold);
      this.clock.add(torus);
    });

    // 12 hour markers + 60 minute ticks
    for (let i = 0; i < 12; i++) {
      const a = (i / 12) * Math.PI * 2;
      const marker = new THREE.Mesh(new THREE.OctahedronGeometry(i % 3 === 0 ? 0.15 : 0.1, 0), gold);
      marker.position.set(Math.cos(a) * 2.95, Math.sin(a) * 2.95, 0.16);
      marker.rotation.z = a + Math.PI / 2;
      this.clock.add(marker);
    }
    const tickGeo = new THREE.BoxGeometry(0.03, 0.16, 0.04);
    const ticks = new THREE.InstancedMesh(tickGeo, silver, 60);
    const dummy = new THREE.Object3D();
    for (let i = 0; i < 60; i++) {
      const a = (i / 60) * Math.PI * 2;
      dummy.position.set(Math.cos(a) * 3.27, Math.sin(a) * 3.27, 0.12);
      dummy.rotation.z = a - Math.PI / 2;
      dummy.scale.y = i % 5 === 0 ? 1.6 : 0.8;
      dummy.updateMatrix();
      ticks.setMatrixAt(i, dummy.matrix);
    }
    this.clock.add(ticks);

    // Zodiac ring with 12 orbiting gems (rotates slowly)
    this.outerRing = new THREE.Group();
    const zodiacColors = [0xff7a7a, 0xffb86b, 0xffe07a, 0x9dff8a, 0x6affd0, 0x6ad8ff, 0x8fa8ff, 0xc49dff, 0xff8ae0, 0xff9fc4, 0xffd0a8, 0xe8f1ff];
    for (let i = 0; i < 12; i++) {
      const a = (i / 12) * Math.PI * 2;
      const gem = new THREE.Mesh(
        new THREE.IcosahedronGeometry(0.13, 0),
        new THREE.MeshStandardMaterial({ color: zodiacColors[i], emissive: zodiacColors[i], emissiveIntensity: 0.9, roughness: 0.3 }),
      );
      gem.position.set(Math.cos(a) * 3.55, Math.sin(a) * 3.55, 0.12);
      this.outerRing.add(gem);
    }
    this.outerRing.position.z = 0.1;
    this.clock.add(this.outerRing);

    // Clock hands
    const handGeo = new THREE.BoxGeometry(0.14, 1.6, 0.08);
    handGeo.translate(0, 0.8, 0);
    this.hourHand = new THREE.Group();
    const hourMesh = new THREE.Mesh(handGeo, gold);
    hourMesh.scale.set(1.3, 0.95, 1);
    this.hourHand.add(hourMesh);
    this.hourHand.position.z = 0.28;
    const minGeo = new THREE.BoxGeometry(0.09, 2.2, 0.07);
    minGeo.translate(0, 1.1, 0);
    this.minuteHand = new THREE.Group();
    this.minuteHand.add(new THREE.Mesh(minGeo, silver));
    this.minuteHand.position.z = 0.36;
    const secGeo = new THREE.BoxGeometry(0.035, 2.45, 0.05);
    secGeo.translate(0, 1.22, 0);
    this.secondHand = new THREE.Group();
    this.secondHand.add(new THREE.Mesh(secGeo, new THREE.MeshBasicMaterial({ color: 0xff8a5c })));
    this.secondHand.position.z = 0.44;
    this.clock.add(this.hourHand, this.minuteHand, this.secondHand);
    const hub = new THREE.Mesh(new THREE.SphereGeometry(0.22, 16, 12), gold);
    hub.position.z = 0.5;
    this.clock.add(hub);

    // Orrery of planets orbiting the clock (in the plane behind it, slightly tilted)
    const planetSpecs = [
      { radius: 5.8, size: 0.2, color: 0x9fb6ff, speed: 0.55 },
      { radius: 6.6, size: 0.28, color: 0xffb86b, speed: 0.4 },
      { radius: 7.5, size: 0.24, color: 0x7ae0ff, speed: 0.3 },
      { radius: 8.3, size: 0.34, color: 0xff8ad8, speed: 0.22 },
      { radius: 9.1, size: 0.26, color: 0xc6a8ff, speed: 0.16 },
    ];
    for (const spec of planetSpecs) {
      const orbit = new THREE.Mesh(
        new THREE.RingGeometry(spec.radius - 0.02, spec.radius + 0.02, 140),
        new THREE.MeshBasicMaterial({ color: 0x7a9cff, transparent: true, opacity: 0.16, side: THREE.DoubleSide, depthWrite: false }),
      );
      orbit.rotation.x = Math.PI / 2;
      this.orrery.add(orbit);
      const pivot = new THREE.Group();
      const planet = new THREE.Mesh(
        new THREE.SphereGeometry(spec.size, 18, 14),
        new THREE.MeshStandardMaterial({ color: spec.color, emissive: spec.color, emissiveIntensity: 0.5, roughness: 0.4 }),
      );
      planet.position.x = spec.radius;
      pivot.add(planet);
      pivot.rotation.y = this.rng() * Math.PI * 2;
      this.orrery.add(pivot);
      this.planets.push({ pivot, speed: spec.speed });
    }
    this.orrery.rotation.x = 0.45;
    this.orrery.rotation.y = 0.12;
    this.orrery.position.z = -1.8;
    this.clock.add(this.orrery);

    this.clock.rotation.x = -0.14;
    this.clock.rotation.y = 0.1;
    this.scene.add(this.clock);

    // Stars + central glow
    const tex = this.track(makeGlowTexture(64, 2.0));
    const starGeo = new THREE.BufferGeometry();
    const n = this.count(650);
    const arr = new Float32Array(n * 3);
    for (let i = 0; i < n; i++) {
      arr[i * 3] = range(this.rng, -30, 30);
      arr[i * 3 + 1] = range(this.rng, -20, 20);
      arr[i * 3 + 2] = range(this.rng, -30, -8);
    }
    starGeo.setAttribute('position', new THREE.BufferAttribute(arr, 3));
    this.scene.add(new THREE.Points(starGeo, new THREE.PointsMaterial({
      color: 0xcfe0ff, size: 0.5, map: tex, transparent: true, opacity: 0.8, depthWrite: false, blending: THREE.AdditiveBlending,
    })));

    const glow = makeGlowSprite(tex, 0x7fb0ff, 9, 0.25);
    glow.position.z = -2.5;
    this.clock.add(glow);
  }

  protected tick(input: ExperienceInput, dt: number): void {
    const m = this.motion;
    let scaleTarget = 1;
    if (input.expand > 0.5) scaleTarget = 90;
    else if (input.contract > 0.5) scaleTarget = 0;
    if (input.hold > 0.1) scaleTarget = Math.max(0, scaleTarget * (1 - input.hold));
    this.timeScale += (scaleTarget - this.timeScale) * Math.min(1, dt * 3.5);
    this.elapsed += dt * this.timeScale;
    this.flash = Math.max(0, this.flash - dt * 1.6);

    const total = this.baseSeconds + this.elapsed;
    const seconds = total % 60;
    const minutes = (total / 60) % 60;
    const hours = (total / 3600) % 12;
    // Clock hands rotate clockwise; in three.js positive Z rotation is counter-clockwise, so negate.
    this.secondHand.rotation.z = -(seconds / 60) * Math.PI * 2;
    this.minuteHand.rotation.z = -(minutes / 60) * Math.PI * 2;
    this.hourHand.rotation.z = -(hours / 12) * Math.PI * 2;
    this.outerRing.rotation.z = -this.elapsed * 0.02 * m;
    this.clock.rotation.y += input.rotateDelta * 0.6 + dt * 0.05 * m;
    this.clock.rotation.x = -0.14 + input.y * 0.16 * (input.active ? 1 : 0);
    this.clock.rotation.z = input.x * 0.08 * (input.active ? 1 : 0);

    for (const ev of input.events) {
      if (ev.type === 'confirm') {
        // Snap back to the real current time
        const now = new Date();
        this.baseSeconds = now.getHours() * 3600 + now.getMinutes() * 60 + now.getSeconds();
        this.elapsed = 0;
        this.timeScale = 1;
        this.flash = 1;
        this.ctx.audio.blip(880, 0.25, 'sine', 0.05);
      }
      if (ev.type === 'hold_release') {
        this.elapsed += 3600;
        this.flash = 1;
        this.ctx.audio.blip(660, 0.35, 'triangle', 0.05);
      }
    }

    for (let i = 0; i < this.planets.length; i++) {
      this.planets[i].pivot.rotation.y = this.planets[i].speed * this.elapsed * 0.12 + i * 1.3;
    }
    const sec = Math.floor(total);
    if (sec !== this.tickedSecond) {
      this.tickedSecond = sec;
      if (this.timeScale > 0.2 && this.timeScale < 5) this.ctx.audio.blip(1180, 0.05, 'sine', 0.02);
    }

    this.secondHand.scale.setScalar(1 + this.flash * 0.2);
    this.camera.position.z = 10.5 / Math.max(0.62, Math.min(1.8, input.scale));
    this.camera.position.x = input.x * 0.5 * (input.active ? 0.4 : 0);
    this.camera.position.y = input.y * 0.4 * (input.active ? 0.4 : 0);
    this.camera.lookAt(0, 0, 0);
    void clamp01;
  }
}

export default function create(ctx: ExperienceContext) {
  const xp = new CosmicClock();
  xp.mount(ctx);
  return xp;
}
