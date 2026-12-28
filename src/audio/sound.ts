/** All music and effects are synthesised with Web Audio; only the narration is recorded. */
type Ctx = AudioContext;
const VO = ['o_lake', 'o_call', 'o_rest', 'o_rise', 'o_rama', 'o_field', 'o_dare', 'o_vow', 'signal', 'broken', 'e_foot', 'balarama', 'held', 'e_sign', 'e_heaven', 'e_flowers', 'whatif'] as const;
export type Line = (typeof VO)[number];

export class Sound {
  private c: Ctx | null = null; private master!: GainNode; private sfx!: GainNode; private mus!: GainNode; private rev!: ConvolverNode; private noise!: AudioBuffer; private vo = new Map<string, HTMLAudioElement>();
  private next = 0; private beat = 0; intensity = 0; muted = false; private droneOn = false; private playing: HTMLAudioElement | null = null;

  /** Must be called from a user gesture. */
  start(): void {
    if (this.c) { void this.c.resume(); return; }
    const c = this.c = new AudioContext(); const comp = c.createDynamicsCompressor(); comp.threshold.value = -14; comp.ratio.value = 5; comp.connect(c.destination);
    this.master = c.createGain(); this.master.gain.value = this.muted ? 0 : 0.85; this.master.connect(comp); this.sfx = c.createGain(); this.sfx.gain.value = 0.9; this.sfx.connect(this.master); this.mus = c.createGain(); this.mus.gain.value = 0.5; this.mus.connect(this.master);
    const n = this.noise = c.createBuffer(1, c.sampleRate * 2, c.sampleRate), d = n.getChannelData(0); for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
    const ir = c.createBuffer(2, c.sampleRate * 1.9, c.sampleRate); for (let ch = 0; ch < 2; ch++) { const b = ir.getChannelData(ch); for (let i = 0; i < b.length; i++) b[i] = (Math.random() * 2 - 1) * (1 - i / b.length) ** 3.2; } this.rev = c.createConvolver(); this.rev.buffer = ir; const rg = c.createGain(); rg.gain.value = 0.22; this.rev.connect(rg); rg.connect(this.master); this.sfx.connect(this.rev); this.mus.connect(this.rev);
    this.next = c.currentTime + 0.1; this.drone(); this.wind();
  }
  mute(m: boolean): void { this.muted = m; if (this.c) this.master.gain.setTargetAtTime(m ? 0 : 0.85, this.c.currentTime, 0.03); for (const a of this.vo.values()) a.muted = m; }
  suspend(p: boolean): void { if (!this.c) return; if (p) { void this.c.suspend(); this.playing?.pause(); } else { void this.c.resume(); if (this.playing && !this.playing.ended) void this.playing.play().catch(() => {}); } }
  preload(): void { for (const k of VO) { const a = new Audio(`./audio/${k}.mp3`); a.preload = 'auto'; this.vo.set(k, a); } }
  say(k: Line): void { const a = this.vo.get(k); if (!a || !this.c) return; this.playing?.pause(); a.currentTime = 0; a.muted = this.muted; a.volume = 1; this.playing = a; void a.play().catch(() => {}); const t = this.c.currentTime; this.mus.gain.cancelScheduledValues(t); this.mus.gain.setTargetAtTime(0.24, t, 0.15); this.mus.gain.setTargetAtTime(0.5, t + 5, 0.8); }
  hush(): void { this.playing?.pause(); this.playing = null; }

  private env(t: number, a: number, d: number, peak: number, to: AudioNode): GainNode { const g = this.c!.createGain(); g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(Math.max(0.0002, peak), t + a); g.gain.exponentialRampToValueAtTime(0.0001, t + a + d); g.connect(to); return g; }
  private tone(t: number, f0: number, f1: number, d: number, v: number, type: OscillatorType = 'sine', to: AudioNode = this.sfx, a = 0.002): void { const o = this.c!.createOscillator(); o.type = type; o.frequency.setValueAtTime(f0, t); o.frequency.exponentialRampToValueAtTime(Math.max(20, f1), t + d); o.connect(this.env(t, a, d, v, to)); o.start(t); o.stop(t + d + a + 0.05); }
  private hiss(t: number, d: number, v: number, f0: number, f1: number, q = 1, type: BiquadFilterType = 'bandpass', to: AudioNode = this.sfx, a = 0.002): void { const s = this.c!.createBufferSource(); s.buffer = this.noise; const f = this.c!.createBiquadFilter(); f.type = type; f.Q.value = q; f.frequency.setValueAtTime(f0, t); f.frequency.exponentialRampToValueAtTime(f1, t + d); s.connect(f); f.connect(this.env(t, a, d, v, to)); s.start(t, Math.random()); s.stop(t + d + a + 0.05); }

  whoosh(big: boolean): void { if (!this.c) return; const t = this.c.currentTime + (big ? 0.1 : 0.03); this.hiss(t, big ? 0.34 : 0.2, big ? 0.5 : 0.28, big ? 300 : 600, big ? 1300 : 1900, 1.4, 'bandpass', this.sfx, big ? 0.13 : 0.07); if (big) this.tone(t, 70, 120, 0.3, 0.16, 'sine', this.sfx, 0.12); }
  hit(p: number, bone = false): void { if (!this.c) return; const t = this.c.currentTime; const j = 0.94 + Math.random() * 0.12; this.tone(t, 150 * j, 38, 0.2 + p * 0.22, 0.8 + p * 0.3); this.tone(t, 330 * j, 70, 0.08, 0.35, 'triangle'); this.hiss(t, 0.07 + p * 0.06, 0.75, 1700 * j, 350, 0.8); this.hiss(t, 0.2 + p * 0.2, 0.3, 500, 90, 0.7, 'lowpass'); if (bone) for (let i = 0; i < 6; i++) this.hiss(t + 0.02 + i * 0.021 + Math.random() * 0.012, 0.022, 0.9, 2600 - i * 260, 1100, 3); }
  clang(p: number, parry = false): void { if (!this.c) return; const t = this.c.currentTime, b = (parry ? 760 : 420) * (0.95 + Math.random() * 0.1); [1, 1.51, 2.27, 3.06, 4.33, 5.41].forEach((r, i) => this.tone(t, b * r, b * r * 0.995, (parry ? 1.25 : 0.5) / (1 + i * 0.45), (0.2 * (0.6 + p * 0.5)) / (1 + i * 0.35), i % 2 ? 'triangle' : 'sine')); this.hiss(t, 0.05, 0.6, 5200, 2200, 1); this.tone(t, 130, 50, 0.16, 0.5); }
  step(): void { if (!this.c) return; const t = this.c.currentTime; this.hiss(t, 0.09, 0.09, 420, 140, 0.8, 'lowpass'); this.tone(t, 74, 45, 0.07, 0.1); }
  thud(p = 1): void { if (!this.c) return; const t = this.c.currentTime; this.tone(t, 88, 26, 0.45 * p, 0.95); this.hiss(t, 0.35, 0.5, 420, 70, 0.6, 'lowpass'); }
  rumble(): void { if (!this.c) return; const t = this.c.currentTime; this.tone(t, 48, 22, 2.4, 0.9, 'sine', this.sfx, 0.05); this.hiss(t, 2.6, 0.6, 200, 45, 0.5, 'lowpass', this.sfx, 0.08); }
  deny(): void { if (!this.c) return; const t = this.c.currentTime; this.tone(t, 130, 105, 0.12, 0.16, 'square'); }
  ui(ok = false): void { if (!this.c) return; const t = this.c.currentTime; this.tone(t, ok ? 392 : 294, ok ? 392 : 294, ok ? 0.5 : 0.16, 0.13, 'triangle'); if (ok) this.tone(t + 0.07, 588, 588, 0.6, 0.11, 'triangle'); }
  /** War conch: detuned saws through a moving low-pass, blown over a low B flat. */
  conch(len = 2.2, v = 0.4): void { if (!this.c) return; const c = this.c, t = c.currentTime, f = c.createBiquadFilter(); f.type = 'lowpass'; f.Q.value = 4; f.frequency.setValueAtTime(240, t); f.frequency.linearRampToValueAtTime(1150, t + 0.5); f.frequency.linearRampToValueAtTime(700, t + len); const g = c.createGain(); g.gain.setValueAtTime(0.0001, t); g.gain.linearRampToValueAtTime(v, t + 0.35); g.gain.setValueAtTime(v, t + len * 0.7); g.gain.linearRampToValueAtTime(0.0001, t + len); f.connect(g); g.connect(this.sfx); for (const [r, dt] of [[1, 0], [1.003, 5], [2.002, -4], [3, 3]] as const) { const o = c.createOscillator(); o.type = 'sawtooth'; o.detune.value = dt; o.frequency.setValueAtTime(205 * r, t); o.frequency.linearRampToValueAtTime(233 * r, t + 0.3); o.frequency.setValueAtTime(233 * r, t + len * 0.72); o.frequency.linearRampToValueAtTime(214 * r, t + len); const og = c.createGain(); og.gain.value = 0.3 / r; o.connect(og); og.connect(f); const vb = c.createOscillator(), vg = c.createGain(); vb.frequency.value = 5.2; vg.gain.value = 2.2 * r; vb.connect(vg); vg.connect(o.frequency); vb.start(t); vb.stop(t + len); o.start(t); o.stop(t + len + 0.05); } }

  private drone(): void {
    if (this.droneOn) return; this.droneOn = true; const pluck = (i: number) => { if (!this.c) return; const c = this.c, t = c.currentTime + 0.05, f = [87.3, 116.5, 116.5, 58.27][i % 4]!, g = this.env(t, 0.03, 3.4, 0.09, this.mus), lp = c.createBiquadFilter(); lp.type = 'bandpass'; lp.Q.value = 2.2; lp.frequency.setValueAtTime(f * 3, t); lp.frequency.exponentialRampToValueAtTime(f * 13, t + 1.1); lp.frequency.exponentialRampToValueAtTime(f * 4, t + 3.2); lp.connect(g); for (const d of [-3, 4]) { const o = c.createOscillator(); o.type = 'sawtooth'; o.frequency.value = f; o.detune.value = d; o.connect(lp); o.start(t); o.stop(t + 3.6); } setTimeout(() => pluck(i + 1), 840); }; pluck(0);
  }
  private wind(): void { const c = this.c!, s = c.createBufferSource(); s.buffer = this.noise; s.loop = true; const f = c.createBiquadFilter(); f.type = 'lowpass'; f.frequency.value = 330; const g = c.createGain(); g.gain.value = 0.05; const l = c.createOscillator(), lg = c.createGain(); l.frequency.value = 0.13; lg.gain.value = 0.025; l.connect(lg); lg.connect(g.gain); l.start(); s.connect(f); f.connect(g); g.connect(this.master); s.start(); }
  private dhol(t: number, v: number, lo: boolean): void { if (lo) { this.tone(t, 128, 52, 0.3, 0.75 * v, 'sine', this.mus); this.hiss(t, 0.04, 0.22 * v, 900, 300, 0.8, 'bandpass', this.mus); } else { this.tone(t, 330, 255, 0.09, 0.26 * v, 'triangle', this.mus); this.hiss(t, 0.045, 0.26 * v, 2600, 1500, 1.4, 'bandpass', this.mus); } }
  private horn(t: number, f: number, d: number, v: number): void { const c = this.c!, lp = c.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.setValueAtTime(260, t); lp.frequency.linearRampToValueAtTime(820, t + d * 0.4); lp.frequency.linearRampToValueAtTime(260, t + d); const g = c.createGain(); g.gain.setValueAtTime(0.0001, t); g.gain.linearRampToValueAtTime(v, t + 0.12); g.gain.linearRampToValueAtTime(0.0001, t + d); lp.connect(g); g.connect(this.mus); for (const k of [0.5, 1, 1.004]) { const o = c.createOscillator(); o.type = 'sawtooth'; o.frequency.value = f * k; o.connect(lp); o.start(t); o.stop(t + d + 0.02); } }

  /** Looks ahead and schedules a 16-step drum cycle whose density follows the fight. */
  tick(): void {
    if (!this.c || this.c.state !== 'running') return; const c = this.c, I = this.intensity, bpm = 92 + I * 34, st = 60 / bpm / 4; if (this.next < c.currentTime - 0.3) this.next = c.currentTime + 0.05;
    while (this.next < c.currentTime + 0.14) {
      const b = this.beat % 16, bar = Math.floor(this.beat / 16), t = this.next + (b % 2 ? st * 0.08 : 0);
      if (I > 0.05) { const lo = [1, 0, 0, 0.5, 0, 0, 0.8, 0, 0.9, 0, 0, 0.4, 0, 0.7, 0, 0][b]!, hi = [0, 0, 0.5, 0, 0.9, 0, 0.3, 0.4, 0, 0, 0.6, 0, 0.9, 0, 0.5, 0.6][b]!; if (lo > 0 && lo > 0.95 - I) this.dhol(t, lo * (0.55 + I * 0.45), true); if (hi > 0 && hi > 0.95 - I * 0.95) this.dhol(t, hi * (0.35 + I * 0.5), false); if (I > 0.6 && bar % 4 === 3 && b > 9) this.dhol(t + st / 2, 0.35, b % 3 === 0); }
      if (I > 0.35 && b === 0 && bar % 2 === 0) { const f = [116.5, 123.5, 116.5, 98][(bar / 2) % 4]!; this.horn(t, f, st * 26, 0.1 + I * 0.07); }
      if (I > 0.7 && b === 8 && bar % 2) this.horn(t, 174.6, st * 6, 0.1);
      this.next += st; this.beat++;
    }
  }
}
