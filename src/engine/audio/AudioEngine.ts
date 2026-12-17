export type SoundProfile = 'none' | 'ambient' | 'water' | 'forest' | 'space' | 'magic' | 'fire';

interface ProfileConfig {
  noiseFreq: number;
  noiseQ: number;
  noiseGain: number;
  padFreqs: number[];
  padGain: number;
  lfoRate: number;
}

const PROFILES: Record<SoundProfile, ProfileConfig> = {
  none: { noiseFreq: 320, noiseQ: 0.5, noiseGain: 0, padFreqs: [], padGain: 0, lfoRate: 0.08 },
  ambient: { noiseFreq: 480, noiseQ: 0.6, noiseGain: 0.05, padFreqs: [110], padGain: 0.025, lfoRate: 0.1 },
  water: { noiseFreq: 620, noiseQ: 0.9, noiseGain: 0.07, padFreqs: [98], padGain: 0.02, lfoRate: 0.18 },
  forest: { noiseFreq: 880, noiseQ: 0.7, noiseGain: 0.045, padFreqs: [146.8, 220], padGain: 0.022, lfoRate: 0.12 },
  space: { noiseFreq: 260, noiseQ: 0.4, noiseGain: 0.035, padFreqs: [55, 82.4, 110.3], padGain: 0.03, lfoRate: 0.06 },
  magic: { noiseFreq: 1400, noiseQ: 1.2, noiseGain: 0.03, padFreqs: [220, 329.6, 440], padGain: 0.02, lfoRate: 0.2 },
  fire: { noiseFreq: 380, noiseQ: 0.5, noiseGain: 0.075, padFreqs: [65], padGain: 0.02, lfoRate: 0.35 },
};

/**
 * Fully procedural WebAudio sound engine. Nothing is created until the user enables sound
 * (a user gesture), so browser autoplay rules are respected.
 */
export class AudioEngine {
  private ctx: AudioContext | null = null;
  private master: GainNode | null = null;
  private ambientNodes: AudioNode[] = [];
  private ambientGain: GainNode | null = null;
  private enabled = false;
  private volume = 0.6;
  private profile: SoundProfile = 'none';
  private lastBlip = 0;

  get isEnabled(): boolean {
    return this.enabled;
  }

  get soundProfile(): SoundProfile {
    return this.profile;
  }

  setEnabled(on: boolean): void {
    if (on === this.enabled) return;
    this.enabled = on;
    if (on) {
      if (!this.ensure()) { this.enabled = false; return; }
      this.rebuildAmbient();
    } else {
      this.stopAmbient();
    }
  }

  setVolume(v: number): void {
    this.volume = Math.min(1, Math.max(0, v));
    if (this.master && this.ctx) {
      this.master.gain.setTargetAtTime(this.volume * 0.9, this.ctx.currentTime, 0.05);
    }
  }

  setSoundProfile(profile: SoundProfile): void {
    if (this.profile === profile) return;
    this.profile = profile;
    if (this.enabled) this.rebuildAmbient();
  }

  private ensure(): boolean {
    if (typeof window === 'undefined') return false;
    if (!this.ctx) {
      const Ctor = window.AudioContext ?? (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
      if (!Ctor) return false;
      try {
        this.ctx = new Ctor();
        this.master = this.ctx.createGain();
        this.master.gain.value = this.volume * 0.9;
        this.master.connect(this.ctx.destination);
      } catch {
        return false;
      }
    }
    if (this.ctx.state === 'suspended') {
      void this.ctx.resume().catch(() => undefined);
    }
    return true;
  }

  private stopAmbient(): void {
    for (const node of this.ambientNodes) {
      try {
        if ('stop' in node && typeof (node as OscillatorNode).stop === 'function') (node as OscillatorNode).stop();
        node.disconnect();
      } catch { /* ignore */ }
    }
    this.ambientNodes = [];
    if (this.ambientGain) {
      try { this.ambientGain.disconnect(); } catch { /* ignore */ }
      this.ambientGain = null;
    }
  }

  private rebuildAmbient(): void {
    this.stopAmbient();
    const ctx = this.ctx;
    const master = this.master;
    if (!ctx || !master) return;
    const cfg = PROFILES[this.profile];
    if (!cfg || (cfg.noiseGain === 0 && cfg.padGain === 0)) return;

    const bus = ctx.createGain();
    bus.gain.value = 0.0001;
    bus.gain.setTargetAtTime(1, ctx.currentTime, 1.2);
    bus.connect(master);
    this.ambientGain = bus;
    this.ambientNodes.push(bus);

    if (cfg.noiseGain > 0) {
      const seconds = 2;
      const buffer = ctx.createBuffer(1, Math.floor(ctx.sampleRate * seconds), ctx.sampleRate);
      const data = buffer.getChannelData(0);
      for (let i = 0; i < data.length; i++) data[i] = Math.random() * 2 - 1;
      const src = ctx.createBufferSource();
      src.buffer = buffer;
      src.loop = true;
      const filter = ctx.createBiquadFilter();
      filter.type = 'bandpass';
      filter.frequency.value = cfg.noiseFreq;
      filter.Q.value = cfg.noiseQ;
      const gain = ctx.createGain();
      gain.gain.value = cfg.noiseGain;
      src.connect(filter).connect(gain).connect(bus);
      src.start();
      this.ambientNodes.push(src, filter, gain);
    }

    for (const freq of cfg.padFreqs) {
      const osc = ctx.createOscillator();
      osc.type = 'sine';
      osc.frequency.value = freq;
      const lfo = ctx.createOscillator();
      lfo.frequency.value = cfg.lfoRate + Math.random() * 0.05;
      const lfoGain = ctx.createGain();
      lfoGain.gain.value = cfg.padGain * 0.6;
      const oscGain = ctx.createGain();
      oscGain.gain.value = cfg.padGain;
      lfo.connect(lfoGain).connect(oscGain.gain);
      osc.connect(oscGain).connect(bus);
      osc.start();
      lfo.start();
      this.ambientNodes.push(osc, lfo, lfoGain, oscGain);
    }
  }

  /** Short interaction tone. Silently ignored when sound is disabled or audio is unavailable. */
  blip(freq = 520, duration = 0.12, type: OscillatorType = 'sine', gain = 0.08): void {
    if (!this.enabled) return;
    const ctx = this.ctx;
    const master = this.master;
    if (!ctx || !master) return;
    const now = ctx.currentTime;
    if (now - this.lastBlip < 0.03) return;
    this.lastBlip = now;
    const osc = ctx.createOscillator();
    const env = ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, now);
    osc.frequency.exponentialRampToValueAtTime(Math.max(40, freq * 0.7), now + duration);
    env.gain.setValueAtTime(0.0001, now);
    env.gain.exponentialRampToValueAtTime(Math.max(0.0002, gain), now + 0.012);
    env.gain.exponentialRampToValueAtTime(0.0001, now + duration);
    osc.connect(env).connect(master);
    osc.start(now);
    osc.stop(now + duration + 0.05);
  }

  /** Low impact sound for releases, bursts and fireworks. */
  thump(strength = 0.6): void {
    if (!this.enabled) return;
    const ctx = this.ctx;
    const master = this.master;
    if (!ctx || !master) return;
    const now = ctx.currentTime;
    const osc = ctx.createOscillator();
    const env = ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(140, now);
    osc.frequency.exponentialRampToValueAtTime(42, now + 0.22);
    env.gain.setValueAtTime(0.0001, now);
    env.gain.exponentialRampToValueAtTime(Math.min(0.35, 0.22 * strength), now + 0.01);
    env.gain.exponentialRampToValueAtTime(0.0001, now + 0.3);
    osc.connect(env).connect(master);
    osc.start(now);
    osc.stop(now + 0.35);
  }

  dispose(): void {
    this.stopAmbient();
    try {
      this.master?.disconnect();
      if (this.ctx && this.ctx.state !== 'closed') void this.ctx.close().catch(() => undefined);
    } catch { /* ignore */ }
    this.ctx = null;
    this.master = null;
    this.enabled = false;
  }
}
