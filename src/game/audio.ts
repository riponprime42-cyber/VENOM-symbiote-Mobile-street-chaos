// Tiny WebAudio synth: all SFX and ambient drones are generated at runtime (no asset downloads).

export type Sfx =
  | "ui" | "eat" | "lash" | "leap" | "claw" | "slam" | "hit" | "transform" | "coin" | "siren"
  | "shot" | "roar" | "boom" | "crash" | "power" | "knull" | "whoosh" | "heartbeat" | "mission" | "hurt";

class AudioFx {
  private ctx: AudioContext | null = null;
  private master: GainNode | null = null;
  private drone: { o1: OscillatorNode; o2: OscillatorNode; g: GainNode; lfo: OscillatorNode } | null = null;
  muted = false;

  init() {
    if (this.ctx) {
      void this.ctx.resume();
      return;
    }
    try {
      const AC = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      this.ctx = new AC();
      this.master = this.ctx.createGain();
      this.master.gain.value = this.muted ? 0 : 0.5;
      this.master.connect(this.ctx.destination);
    } catch {
      this.ctx = null;
    }
  }

  setMuted(m: boolean) {
    this.muted = m;
    if (this.master) this.master.gain.value = m ? 0 : 0.5;
  }

  private tone(f: number, dur: number, type: OscillatorType, vol: number, slide?: number, delay = 0) {
    if (!this.ctx || !this.master) return;
    const t = this.ctx.currentTime + delay;
    const o = this.ctx.createOscillator();
    const g = this.ctx.createGain();
    o.type = type;
    o.frequency.setValueAtTime(f, t);
    if (slide) o.frequency.exponentialRampToValueAtTime(Math.max(20, slide), t + dur);
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(vol, t + 0.015);
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    o.connect(g).connect(this.master);
    o.start(t);
    o.stop(t + dur + 0.05);
  }

  private noise(dur: number, vol: number, freq: number, delay = 0) {
    if (!this.ctx || !this.master) return;
    const t = this.ctx.currentTime + delay;
    const len = Math.floor(this.ctx.sampleRate * dur);
    const buf = this.ctx.createBuffer(1, len, this.ctx.sampleRate);
    const d = buf.getChannelData(0);
    for (let i = 0; i < len; i++) d[i] = (Math.random() * 2 - 1) * (1 - i / len);
    const s = this.ctx.createBufferSource();
    s.buffer = buf;
    const f = this.ctx.createBiquadFilter();
    f.type = "lowpass";
    f.frequency.value = freq;
    const g = this.ctx.createGain();
    g.gain.value = vol;
    s.connect(f).connect(g).connect(this.master);
    s.start(t);
  }

  sfx(name: Sfx) {
    if (!this.ctx || this.muted) return;
    switch (name) {
      case "ui": this.tone(660, 0.07, "square", 0.08); break;
      case "eat": this.tone(180, 0.35, "sawtooth", 0.2, 50); this.noise(0.35, 0.25, 900); break;
      case "lash": this.tone(900, 0.25, "sawtooth", 0.1, 120); this.noise(0.15, 0.15, 3000); break;
      case "leap": this.tone(140, 0.3, "triangle", 0.2, 520); this.noise(0.2, 0.12, 1800); break;
      case "claw": this.noise(0.14, 0.3, 4500); this.tone(300, 0.1, "square", 0.08, 90); break;
      case "slam": this.tone(90, 0.5, "sine", 0.5, 30); this.noise(0.4, 0.35, 700); break;
      case "hit": this.tone(120, 0.12, "square", 0.15, 60); this.noise(0.1, 0.2, 1200); break;
      case "hurt": this.tone(220, 0.18, "sawtooth", 0.15, 80); break;
      case "transform": this.tone(220, 0.8, "sawtooth", 0.25, 40); this.noise(0.7, 0.3, 1400); this.tone(60, 0.9, "sine", 0.4, 30); break;
      case "coin": this.tone(988, 0.1, "square", 0.1); this.tone(1319, 0.25, "square", 0.1, undefined, 0.09); break;
      case "mission": [523, 659, 784, 1047].forEach((f, i) => this.tone(f, 0.25, "triangle", 0.15, undefined, i * 0.12)); break;
      case "siren": this.tone(700, 0.3, "sine", 0.05, 950); this.tone(950, 0.3, "sine", 0.05, 700, 0.3); break;
      case "shot": this.noise(0.1, 0.25, 2500); this.tone(200, 0.08, "square", 0.08, 60); break;
      case "roar": this.tone(110, 1.2, "sawtooth", 0.3, 55); this.tone(165, 1.2, "square", 0.1, 70); this.noise(1.0, 0.25, 900); break;
      case "boom": this.tone(70, 0.9, "sine", 0.6, 25); this.noise(0.8, 0.5, 500); break;
      case "crash": this.tone(60, 1.6, "sine", 0.7, 20); this.noise(1.6, 0.6, 900); break;
      case "power": this.tone(80, 2.2, "sawtooth", 0.25, 700); this.noise(2, 0.2, 2500); break;
      case "knull": this.tone(45, 3.5, "sawtooth", 0.35, 38); this.tone(67, 3.5, "sine", 0.3, 50); this.noise(2.5, 0.2, 300); break;
      case "whoosh": this.noise(1.2, 0.3, 1600); this.tone(100, 1.2, "triangle", 0.12, 600); break;
      case "heartbeat": this.tone(60, 0.18, "sine", 0.5, 40); this.tone(55, 0.2, "sine", 0.4, 38, 0.22); break;
    }
  }

  /** Ambient dark drone; mode changes pitch/intensity. */
  music(mode: "off" | "calm" | "city" | "boss" | "space" | "world") {
    if (!this.ctx || !this.master) return;
    if (!this.drone) {
      const o1 = this.ctx.createOscillator();
      const o2 = this.ctx.createOscillator();
      const lfo = this.ctx.createOscillator();
      const lg = this.ctx.createGain();
      const g = this.ctx.createGain();
      o1.type = "sawtooth";
      o2.type = "triangle";
      lfo.frequency.value = 0.2;
      lg.gain.value = 6;
      lfo.connect(lg).connect(o1.frequency);
      const f = this.ctx.createBiquadFilter();
      f.type = "lowpass";
      f.frequency.value = 300;
      g.gain.value = 0;
      o1.connect(f);
      o2.connect(f);
      f.connect(g).connect(this.master);
      o1.start();
      o2.start();
      lfo.start();
      this.drone = { o1, o2, g, lfo };
    }
    const d = this.drone;
    const t = this.ctx.currentTime;
    const cfg = {
      off: [55, 82, 0, 0.2],
      calm: [55, 82.4, 0.05, 0.15],
      city: [49, 73.4, 0.06, 0.3],
      boss: [41.2, 61.7, 0.1, 1.2],
      space: [65.4, 98, 0.07, 0.1],
      world: [36.7, 55, 0.12, 0.5],
    }[mode];
    d.o1.frequency.setTargetAtTime(cfg[0], t, 0.8);
    d.o2.frequency.setTargetAtTime(cfg[1], t, 0.8);
    d.g.gain.setTargetAtTime(cfg[2], t, 0.8);
    d.lfo.frequency.setTargetAtTime(cfg[3], t, 0.8);
  }

  stop() {
    this.music("off");
  }
}

export const audio = new AudioFx();
