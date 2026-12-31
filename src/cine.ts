import type { Line, Sound } from './audio/sound.ts';
import { SPEECH, SPEAKERS, isSpoken, speechLevel, type SpokenLine } from './audio/speech.ts';
import type { Art } from './render/art.ts';
import type { CastWho } from './render/cast.ts';
import { Camera } from './render/camera.ts';
import { Fx, rays } from './render/fx.ts';
import { Stage } from './render/stage.ts';
import { StoryStage } from './render/story.ts';

type C = CanvasRenderingContext2D;
export type CineKind = 'intro' | 'bhima' | 'dury';
type Caption = (s: string, who?: string) => void;
/** Middle of the frame in metres, height of the frame, and the least width that must fit on a tall phone. */
type Frame = [x: number, y: number, high: number, wide: number];
interface Shot { len: number; from: Frame; to: Frame; place: 'lake' | 'sama' | 'under'; start?: (d: Cine) => void; cues?: [number, (d: Cine) => void][]; tick?: (d: Cine, t: number, dt: number) => void; mid?: (d: Cine, c: C) => void; over?: (d: Cine, c: C) => void }

const ease = (u: number) => { const v = Math.max(0, Math.min(1, u)); return v * v * (3 - 2 * v); }, R = Math.random, INK = '#160e10';
const TEXT: Record<Line, [string, string?]> = {
  o_lake: ['The eighteenth day. The armies are gone. King Duryodhana hides beneath a lake, its waters made hard by his own power.'],
  o_call: ['“Rise, Suyodhana! You sent your brothers and your kings to die. Will you hide now, to save your own life?”', 'Yudhishthira'],
  o_rest: ['“I did not come here in fear. I was weary. I came here to rest.”', 'Duryodhana'],
  o_rise: ['The water breaks. The king rises, wounded, with his iron mace on his shoulder.'],
  o_rama: ['Balarama returns from forty-two days of pilgrimage. He taught them both the mace. Both bow to him.'],
  o_field: ['He leads them to Samantapanchaka, the altar of Brahma. Whoever falls fighting there will reach heaven.'],
  o_dare: ['“Sit, all you kings, and watch. This fight is between me and Bhima!”', 'Duryodhana'],
  o_vow: ['And Bhima has a vow to keep. To break the thigh that Duryodhana once bared to Draupadi.'],
  signal: ['Arjuna strikes his left thigh. Bhima understands the sign.'],
  broken: ['The vow is kept. The law is broken. Fierce winds rise. The earth trembles. Fire falls from the sky.'],
  e_foot: ['“Enough, Bhima! He is a king, and he is our kinsman. Do not touch him with your foot.”', 'Yudhishthira'],
  balarama: ['“No limb below the navel should be struck!”', 'Balarama'],
  held: ['Balarama lifts his plough and runs at Bhima. Krishna holds him back with both arms.'],
  e_sign: ['“Krishna! Did you think I did not see the sign? You won by a trick.”', 'Duryodhana'],
  e_heaven: ['“I ruled the wide earth, and I die in battle. Who is so fortunate as I?”', 'Duryodhana'],
  e_flowers: ['Flowers fall from the sky. The winds turn sweet, the heavens turn blue. And the victors stand ashamed.'],
  whatif: ['A tale the epic does not tell. The king stands, and the vow dies with the son of the Wind.'],
};

/** The story, played from first shot to last by complete drawn plates. */
export class Cine {
  t = 0; done = false; readonly kind: CineKind; readonly cam = new Camera(); readonly fx = new Fx(); readonly stage: Stage; readonly sound: Sound; readonly still: boolean;
  private art: Art; private caption: Caption; private i = -1; private s = 0; private next = 0; private shots: Shot[]; private flash = 0; private lost = false; private under = 0;
  readonly story: StoryStage; private underAt: { x: number; y: number; s: number } | null = null;
  private talk: { line: SpokenLine; who: CastWho; start: number } | null = null; private strideT = 0;
  get shotTime(): number { return this.s; }
  clock = 0; storm = 0; petals = 0; stark = 0; slow = 1; thrown: { x: number; y: number; vx: number; vy: number; a: number; va: number } | null = null; private bits: { x: number; y: number; z: number; p: number }[] = Array.from({ length: 90 }, () => ({ x: R(), y: R(), z: 0.5 + R() * 0.8, p: R() * 6 })); rings: { x: number; y: number; t: number }[] = [];
  constructor(kind: CineKind, art: Art, sound: Sound, caption: Caption, still: boolean, short = false) { this.kind = kind; this.art = art; this.sound = sound; this.caption = caption; this.still = still; this.cam.still = still; this.stage = new Stage(art, false); this.story = new StoryStage(art); this.shots = kind === 'intro' ? (short ? INTRO.slice(-2) : INTRO) : kind === 'bhima' ? KEPT : WHATIF; this.cut(); }
  end(): void { this.caption(''); this.sound.hush(); this.talk = null; this.done = true; while (this.i < this.shots.length - 1) this.cut(); this.s = Math.max(this.s, this.shots[this.i]!.len); this.lost = true; }

  // ---------- what the scenes can ask for
  say(k: Line): void {
    this.sound.say(k); this.caption(...TEXT[k]);
    this.talk = isSpoken(k) ? { line: k, who: SPEAKERS[k], start: this.clock } : null;
    if (!this.talk) this.clearTalk();
  }
  hush(): void { this.caption(''); this.talk = null; this.clearTalk(); }
  private clearTalk(): void { for (const who of ['dury', 'yudhishthira', 'balarama'] as const) this.story.setTalk(who, 0); }
  /** Places a drawn story plate. */
  act(id: string, o: Parameters<StoryStage['show']>[1] = {}) { return this.story.show(id, o); }
  /** Swaps the drawing in place, keeping the figure where it stands. */
  pose(id: string): void { this.story.swap(id); }
  underPlace(x: number, y: number, s = 1): void { this.underAt = { x, y, s }; }
  bang(p: number): void { this.sound.hit(p, true); this.sound.clang(1); this.sound.rumble(); this.flash = 1; this.cam.shake(1); }
  /** Footfalls for a walking plate, without any live rig. */
  walkSound(dt: number, on: boolean, rate = 3.4): void { if (!on) { this.strideT = 0; return; } this.strideT += dt * rate; if (this.strideT >= 1) { this.strideT -= 1; this.sound.step(); } }
  private cut(): void { this.i++; this.s = 0; this.next = 0; this.slow = 1; this.thrown = null; this.rings.length = 0; this.talk = null; this.strideT = 0; this.story.hide(); this.underAt = null; const s = this.shots[this.i]!; this.stage.place = s.place === 'under' ? 'lake' : s.place; s.start?.(this); this.frame(0); }

  update(dt: number): void {
    this.t += dt; this.clock += dt; const s = this.shots[this.i]!; this.s += dt; this.flash = Math.max(0, this.flash - dt * 4.5); this.stark = Math.max(0, this.stark - dt); for (let q = s.cues?.[this.next]; q && this.s >= q[0]; q = s.cues?.[++this.next]) q[1](this);
    this.move(dt * this.slow); if (this.s >= s.len) { if (this.i < this.shots.length - 1) this.cut(); else this.end(); }
  }
  /** Keeps the last shot alive behind the result. */
  idle(dt: number): void { this.clock += dt; if (this.cam.w > this.cam.h) this.pan += (-1.25 - this.pan) * (1 - Math.exp(-dt * 2)); this.s += dt; this.move(dt); }
  private move(dt: number): void {
    const s = this.shots[this.i]!; s.tick?.(this, this.s, dt); this.stage.update(dt); this.story.update(dt * this.slow); this.tickTalk(); this.fx.update(dt); this.under += dt;
    if (this.thrown) { const h = this.thrown; h.x += h.vx * dt; h.y += h.vy * dt; h.a += h.va * dt; if (h.y < 0.12) { h.y = 0.12; h.vx *= 0.9; h.va = 0; h.a += (Math.PI / 2 + Math.round((h.a - Math.PI / 2) / Math.PI) * Math.PI - h.a) * Math.min(1, dt * 14); h.vy = 0; } else h.vy -= 3 * dt; }
    for (const r of this.rings) r.t += dt; this.frame(this.s / s.len); this.cam.tick(dt);
  }
  private tickTalk(): void {
    if (!this.talk) return;
    const q = this.talk, t = this.clock - q.start, dur = SPEECH[q.line].length / 20;
    this.story.setTalk(q.who, speechLevel(q.line, t));
    if (t >= dur) { this.talk = null; this.clearTalk(); }
  }
  private frame(u: number): void {
    const s = this.shots[this.i]!, k = this.still ? 1 : ease(u), f = s.from.map((a, i) => a + (s.to[i]! - a) * k) as Frame; const { cam } = this; cam.s = Math.min(cam.h / (f[2] * 1.12), cam.w / f[3]); cam.x = f[0] + this.pan; cam.y = f[1] - 0.075 * f[2] - (cam.w / cam.h < 0.9 ? 0.1 * (cam.h / cam.s - f[2]) : 0); /* room for the caption */ if (s.place === 'under') this.zoom = f;
  }
  /** slides the scene aside for the result */ private pan = 0;
  private zoom: Frame = [0, 0, 1, 1];

  // ---------- drawing
  draw(c: C, w: number, h: number): void {
    if (this.cam.w !== w || this.cam.h !== h) { this.cam.resize(w, h); this.frame(this.s / this.shots[this.i]!.len); } const s = this.shots[this.i]!; if (this.stark > 0 && !this.still) { rays(c, w, h, w * 0.5, h * 0.5, '#ffd23a', '#fff3b8', this.clock); this.cam.world(c); this.people(c, false); } else if (s.place === 'under') this.drawUnder(c, w, h); else {
      this.stage.dark = this.storm; this.stage.back(c, this.cam, s.mid ? () => s.mid!(this, c) : undefined); if (this.storm > 0) this.omens(c, w, h); this.cam.world(c); this.people(c, true); this.fx.under(c); this.fx.behind(c); this.fx.over(c); s.over?.(this, c); if (this.storm > 0) this.gale(c, w, h); if (this.petals > 0) this.flowers(c, w, h);
    }
    c.setTransform(1, 0, 0, 1, 0, 0); if (this.flash > 0 && !this.still) { c.globalAlpha = this.flash * 0.8; c.fillStyle = '#fff6d0'; c.fillRect(0, 0, w, h); c.globalAlpha = 1; }
    // a short dip through ink when the place changes, a plain cut otherwise
    const prev = this.shots[this.i - 1], fade = this.lost ? 0 : !prev || prev.place !== s.place ? 1 - Math.min(1, this.s / 0.45) : 0, out = this.shots[this.i + 1], close = out && out.place !== s.place ? Math.max(0, 1 - (s.len - this.s) / 0.35) : 0, dim = Math.max(fade, close); if (dim > 0) { c.globalAlpha = dim; c.fillStyle = INK; c.fillRect(0, 0, w, h); c.globalAlpha = 1; }
  }
  private people(c: C, shade: boolean): void {
    this.story.draw(c, { shade });
    if (this.thrown) { const h = this.thrown, e = this.art.rig.props['bmace']!; c.save(); c.translate(h.x, -h.y); c.rotate(h.a); c.drawImage(this.art.pic('rig_props_bmace'), -e.a[0], -(e.a[1] + e.b![1]) / 2, e.w, e.h); c.restore(); }
  }
  /** The lake bed. The frame here is in shares of the drawing: x, y, and how much of its height shows. */
  private drawUnder(c: C, w: number, h: number): void {
    const p = this.art.pic('under'), f = this.zoom, k = Math.max(h / (p.height * f[2]), w / p.width), S = this.still ? 0 : this.cam.trauma ** 2 * h * 0.012, W = p.width * k, H = p.height * k, x = Math.min(0, Math.max(w - W, w / 2 - W * f[0])) + Math.sin(this.clock * 70) * S, y = Math.min(0, Math.max(h - H * 1.16, h / 2 - H * f[1])) + Math.cos(this.clock * 83) * S, t = this.under;
    c.setTransform(1, 0, 0, 1, 0, 0); c.fillStyle = '#071519'; c.fillRect(0, 0, w, h); c.drawImage(p, x, y, W, H); { const g = c.createLinearGradient(0, y + H * 0.93, 0, y + H); g.addColorStop(0, 'rgba(7,21,25,0)'); g.addColorStop(1, '#071519'); c.fillStyle = g; c.fillRect(0, y + H * 0.93, w, H * 0.075); } const u = H * 0.265; let mouth: [number, number] = [w * 0.5, h * 0.5]; if (this.story.active && this.underAt) { const at = this.underAt, a = this.story.first!, p2 = a.plate, unit = u * at.s; let ox = x + W * at.x; const oy = y + H * at.y; if (w / h < 0.75) { const sgn = a.flip ? -1 : 1, l = ox + unit * (a.x + sgn * a.s * -p2.w * p2.ax), r = ox + unit * (a.x + sgn * a.s * p2.w * (1 - p2.ax)), left = Math.min(l, r), right = Math.max(l, r), pad = Math.max(8, w * 0.025); if (right - left <= w - 2 * pad) { if (left < pad) ox += pad - left; else if (right > w - pad) ox -= right - (w - pad); } else if (!a.flip) ox += pad - left; else ox -= right - (w - pad); } c.setTransform(1, 0, 0, 1, 0, 0); c.fillStyle = 'rgba(8,30,36,.45)'; c.beginPath(); c.ellipse(ox, oy + 0.03 * unit, 0.9 * unit, 0.07 * unit, -0.05, 0, 7); c.fill(); this.story.draw(c, { ox, oy, unit, shade: false }); mouth = this.story.mouthAt({ ox, oy, unit }) ?? [ox, oy]; }
    // everything under water takes the colour of the water; light slides over it
    c.setTransform(1, 0, 0, 1, 0, 0); c.fillStyle = 'rgba(22,92,104,.24)'; c.fillRect(0, 0, w, h); c.globalCompositeOperation = 'screen'; for (let i = 0; i < 5; i++) { const q = x + W * (0.2 + i * 0.15 + Math.sin(t * 0.32 + i * 2) * 0.03), a = 0.07 + 0.05 * Math.sin(t * 0.9 + i * 1.7); const g = c.createLinearGradient(0, y + H * 0.16, 0, y + H * 0.88); g.addColorStop(0, `rgba(255,214,170,${a})`); g.addColorStop(1, 'rgba(255,214,170,0)'); c.fillStyle = g; c.beginPath(); c.moveTo(q, y + H * 0.16); c.lineTo(q + W * 0.045, y + H * 0.16); c.lineTo(q + W * (0.03 + (i - 2) * 0.05), y + H); c.lineTo(q + W * (-0.07 + (i - 2) * 0.05), y + H); c.fill(); } c.globalCompositeOperation = 'source-over';
    // the hardened surface: a net of light that never breaks into waves
    c.lineJoin = 'round'; for (let j = 0; j < 3; j++) { c.strokeStyle = `rgba(255,240,210,${0.3 - j * 0.07})`; c.lineWidth = H * 0.0022; c.beginPath(); for (let i = 0; i <= 26; i++) c.lineTo(x + (W * i) / 26, y + H * (0.05 + j * 0.055 + Math.sin(i * 2.3 + j * 4 + t * 0.7) * 0.014)); c.stroke(); }
    // breath: small bubbles from the mouth
    for (let i = 0; i < 9; i++) { const v = (t * 0.24 + i / 9) % 1, r = H * (0.0035 + (i % 3) * 0.002) * (0.6 + v); c.globalAlpha = Math.min(1, v * 8) * (1 - v); c.fillStyle = 'rgba(210,245,245,.35)'; c.strokeStyle = '#e8ffff'; c.lineWidth = H * 0.0016; c.beginPath(); c.arc(mouth[0] + Math.sin(t * 2 + i * 2) * H * 0.012 * (0.3 + v), mouth[1] - v * H * 0.6, r, 0, 7); c.fill(); c.stroke(); } c.globalAlpha = 1;
    this.shots[this.i]!.over?.(this, c);
  }
  /** Meteors and thunder, as the epic lists them. */
  private omens(c: C, w: number, h: number): void {
    c.setTransform(1, 0, 0, 1, 0, 0); for (let i = 0; i < 4; i++) { const cyc = (this.clock * 0.55 + i * 0.29) % 1.15, n = Math.floor(this.clock * 0.55 + i * 0.29), q = Math.sin(n * 71.3 + i * 17) * 0.5 + 0.5, u = cyc / 0.6; if (u > 1) continue; const x = w * (0.15 + q * 0.9) - u * w * 0.3, y = h * (-0.05 + u * 0.5), L = h * 0.42, a = this.storm * Math.min(1, (1 - u) * 3); c.globalAlpha = a; for (const [k, col] of [[1, INK], [0.72, '#ff8a2a'], [0.4, '#fff1b0']] as const) { const r = h * 0.024 * k; c.fillStyle = col; c.beginPath(); c.arc(x, y, r, -0.6, 2.6); c.lineTo(x + L * 0.6 * k, y - L * k); c.closePath(); c.fill(); } } c.globalAlpha = 1;
    const z = (this.clock * 0.42) % 1, n = Math.floor(this.clock * 0.42); if (z < 0.09) { let x = w * (0.2 + 0.6 * Math.abs(Math.sin(n * 12.7))), y = 0; c.beginPath(); c.moveTo(x, y); for (let i = 1; i < 8; i++) { x += Math.sin(n * 9 + i * 5.1) * h * 0.05; y += h * 0.055; c.lineTo(x, y); } c.lineJoin = 'miter'; c.strokeStyle = INK; c.lineWidth = h * 0.016; c.stroke(); c.strokeStyle = '#fffbe0'; c.lineWidth = h * 0.008; c.stroke(); if (!this.still && z < 0.04) { c.fillStyle = 'rgba(255,240,220,.28)'; c.fillRect(0, 0, w, h); } }
  }
  /** Dust on the wind, in front of everyone. */
  private gale(c: C, w: number, h: number): void { c.setTransform(1, 0, 0, 1, 0, 0); c.lineCap = 'round'; for (const b of this.bits.slice(0, 46)) { const x = ((b.x + this.clock * 0.75 * b.z) % 1.3) * w - w * 0.15, y = h * (0.3 + b.y * 0.7) + Math.sin(this.clock * 3 + b.p) * h * 0.012, L = h * 0.07 * b.z; c.globalAlpha = 0.5 * this.storm; c.strokeStyle = b.p > 3 ? '#e8b48a' : '#a85f43'; c.lineWidth = h * 0.0045 * b.z; c.beginPath(); c.moveTo(x, y); c.quadraticCurveTo(x + L * 0.5, y - L * 0.12, x + L, y); c.stroke(); } c.globalAlpha = 1; }
  private flowers(c: C, w: number, h: number): void {
    c.setTransform(1, 0, 0, 1, 0, 0); for (const b of this.bits) { const y = ((b.y + this.clock * 0.085 * b.z) % 1.1) * h * 1.05 - h * 0.05, x = ((b.x + Math.sin(this.clock * 0.7 + b.p) * 0.02 + this.clock * 0.012) % 1) * w, r = h * 0.0105 * b.z; if (b.x > this.petals) continue; c.save(); c.translate(x, y); c.rotate(this.clock * (0.6 + b.z) + b.p); c.scale(1, 0.55 + 0.4 * Math.sin(this.clock * 2 + b.p)); c.fillStyle = ['#fff6ea', '#ffb7c6', '#ffd75a'][Math.floor(b.p) % 3]!; c.strokeStyle = INK; c.lineWidth = r * 0.24; for (let i = 0; i < 5; i++) { c.beginPath(); c.ellipse(Math.cos(i * 1.257) * r * 0.62, Math.sin(i * 1.257) * r * 0.62, r * 0.62, r * 0.42, i * 1.257, 0, 7); c.stroke(); c.fill(); } c.fillStyle = '#e89a1c'; c.beginPath(); c.arc(0, 0, r * 0.3, 0, 7); c.fill(); c.restore(); }
  }
}

// ---------- the opening: Shalya Parva, sections 30 to 34 and 55

const INTRO: Shot[] = [
  { place: 'under', len: 9, from: [0.5, 0.6, 1, 0], to: [0.46, 0.86, 0.56, 0], start: (d) => { d.underPlace(0.51, 0.835); d.act('dury_i1_asleep', { x: 0, y: 0, sway: 0.006, bob: 0.008 }); d.sound.conch(3, 0.16); }, cues: [[0.4, (d) => d.say('o_lake')], [6.6, (d) => d.pose('dury_i1_awake')]] },
  { place: 'lake', len: 8.6, from: [-0.35, 1.0, 2.7, 2.5], to: [0.35, 1.32, 1.5, 1.35], start: (d) => { d.act('arjuna_stern', { x: -1.55, sway: 0.008, bob: 0.006 }); d.act('bhima_stand', { x: -2.35, sway: 0.006, bob: 0.006 }); d.act('krishna_calm', { x: -0.62, sway: 0.008, bob: 0.006 }); d.act('yudhi_call_point', { x: 0.4, sway: 0.006, bob: 0.006 }); }, cues: [[0.35, (d) => { d.say('o_call'); d.rings.push({ x: 1.3, y: 1.05, t: 0 }); }], [1.9, (d) => d.pose('yudhi_call_command')], [5.2, (d) => { d.pose('yudhi_scorn'); d.pose('krishna_smile'); }]], mid: ripples },
  { place: 'under', len: 6.6, from: [0.52, 0.83, 0.6, 0], to: [0.52, 0.73, 0.44, 0], start: (d) => { d.underPlace(0.5, 0.89); d.act('dury_i1_asleep', { x: 0, y: 0, sway: 0.006, bob: 0.008 }); }, cues: [[0.15, (d) => d.pose('dury_i3_propped')], [0.45, (d) => d.say('o_rest')], [2.9, () => {}], [5.6, (d) => { d.pose('dury_i3_rage'); d.cam.shake(0.8); d.sound.rumble(); }]] },
  { place: 'lake', len: 3.1, from: [0.3, 1.25, 1.9, 1.9], to: [0.3, 1.35, 1.6, 1.6], cues: [[0.05, (d) => d.sound.rumble()], [0.35, (d) => d.say('o_rise')], [0.95, (d) => { d.pose('dury_i4_stand'); d.sound.thud(1.4); d.sound.clang(0.5); d.cam.shake(0.9); }]], start: (d) => { d.act('dury_i4_break', { x: 0.3, y: -9, s: 0.62 }); d.rings.push({ x: 0.3, y: 0.98, t: 0 }, { x: 0.3, y: 0.98, t: -0.4 }, { x: 0.3, y: 0.98, t: -0.8 }); }, mid: rising },
  { place: 'lake', len: 4.3, from: [0.12, 1.16, 2.15, 2.05], to: [0.12, 1.36, 1.58, 2.0], start: (d) => { d.act('dury_i5_shore', { x: 0, y: 0, s: 1, sway: 0.007, bob: 0.005 }); }, cues: [[0.5, (d) => d.pose('dury_i5_fury')], [2.6, (d) => d.pose('dury_i5_rage')]], tick: (d, _t, dt) => { const a = d.story.get('dury'); if (a && R() < dt * 16) d.fx.drip(a.x - 0.25 + R() * 0.55, 0.5 + R() * 0.9, R() < 0.16 ? '#c4161c' : '#bfeaf0'); } },
  { place: 'lake', len: 7, from: [0.5, 1.12, 2.1, 2.0], to: [0.1, 1.12, 2.35, 2.35], start: (d) => { d.act('balarama_walkA', { x: 2.1, flip: true, vx: -0.75, sway: 0.008, bob: 0.008 }); d.act('bhima_stand', { x: -0.95, sway: 0.006, bob: 0.006 }); d.act('dury_calm', { x: -0.12, sway: 0.007, bob: 0.006 }); }, cues: [[0.3, (d) => d.say('o_rama')], [1.5, (d) => { d.act('balarama_stand', { x: 0.975, flip: true, vx: 0 }); }], [3.6, () => {}], [4, (d) => d.pose('balarama_smile')], [6.1, (d) => d.pose('balarama_worry')]], tick: (d, t, dt) => { if (t < 1.5) { const id = Math.floor(t * 3.4) % 2 ? 'balarama_walkB' : 'balarama_walkA'; if (d.story.get('balarama')?.id !== id) d.pose(id); d.walkSound(dt, true, 3.4); } else d.walkSound(dt, false); } },
  { place: 'sama', len: 7, from: [-0.4, 2.35, 3.1, 2.6], to: [0, 1.2, 3.0, 3.3], start: (d) => { d.act('bhima_walkA', { x: -3.9, vx: 0.72, sway: 0.008, bob: 0.008 }); d.act('dury_walkA', { x: 3.9, flip: true, vx: -0.72, sway: 0.008, bob: 0.008 }); d.sound.conch(2.6, 0.2); }, cues: [[0.4, (d) => d.say('o_field')], [4.5, (d) => { d.act('bhima_calm', { vx: 0 }); d.act('dury_calm', { vx: 0 }); }]], tick: (d, t, dt) => { if (t < 4.5) { const flip = Math.floor(t * 3.4) % 2; const b = flip ? 'bhima_walkB' : 'bhima_walkA', q = flip ? 'dury_walkB' : 'dury_walkA'; if (d.story.get('bhima')?.id !== b) d.pose(b); if (d.story.get('dury')?.id !== q) d.pose(q); d.walkSound(dt, true, 3.4); } else d.walkSound(dt, false); } },
  { place: 'sama', len: 7.2, from: [0.75, 1.1, 2.1, 1.7], to: [0.8, 1.42, 1.3, 1.1], start: (d) => { d.act('bhima_stand', { x: -1.15, sway: 0.006, bob: 0.006 }); d.act('dury_proud', { x: 0.95, flip: true, sway: 0.007, bob: 0.006 }); }, cues: [[0.3, (d) => d.say('o_dare')], [3.2, (d) => d.pose('dury_calm')], [6.3, (d) => d.pose('dury_proud')]] },
  { place: 'sama', len: 6.6, from: [-0.95, 1.42, 1.25, 1.05], to: [0, 1.1, 2.95, 3.5], start: (d) => { d.act('dury_proud', { x: 1.15, flip: true, sway: 0.007, bob: 0.006 }); d.act('bhima_idle', { x: -1.15, sway: 0.006, bob: 0.006 }); }, cues: [[0.3, (d) => d.say('o_vow')], [1.6, () => {}], [3.3, (d) => d.pose('bhima_windO')], [4.6, (d) => { d.pose('bhima_smash'); d.sound.whoosh(true); d.fx.dust(-1.1, 8, 0.8); }], [5.4, (d) => { d.hush(); d.sound.thud(0.8); }]] },
];

// ---------- the ending the epic tells: sections 58 to 61
const KEPT: Shot[] = [
  { place: 'sama', len: 3.3, from: [-0.1, 1.15, 2.0, 1.75], to: [0.1, 1.16, 1.85, 1.6], start: (d) => { d.storm = d.petals = d.stage.blue = 0; d.act('krishna_calm', { x: -0.62, sway: 0.008, bob: 0.006 }); d.act('arjuna_worry', { x: 0.32, sway: 0.008, bob: 0.006 }); d.sound.rumble(); }, cues: [[0.15, (d) => { d.say('signal'); d.pose('krishna_smile'); }], [0.75, (d) => d.pose('arjuna_stern')], [1.26, (d) => { d.sound.thud(0.4); d.fx.burst(0.5, 0.72, 0.16); }], [2.21, (d) => { d.sound.thud(0.5); d.fx.burst(0.5, 0.72, 0.2); }]], tick: (d, t) => { if (t > 0.75) { const u = (t - 0.75) % 0.95, id = u > 0.38 && u < 0.62 ? 'arjuna_signal_slap' : 'arjuna_signal_raise'; if (d.story.get('arjuna')?.id !== id) d.pose(id); } } },
  { place: 'sama', len: 1.7, from: [0.05, 1.5, 0.95, 0.85], to: [0.08, 1.56, 0.62, 0.62], start: (d) => { d.act('bhima_k2_worry', { x: 0, y: 0, s: 1, sway: 0.004, bob: 0.005 }); }, cues: [[0.4, (d) => d.pose('bhima_k2_shock')], [0.95, (d) => { d.pose('bhima_k2_rage'); d.hush(); }]] },
  { place: 'sama', len: 3.4, from: [0, 1.2, 2.7, 3.2], to: [0.25, 1.0, 2.3, 3.2], start: (d) => { d.act('bhima_windO', { x: -1.25, sway: 0.006, bob: 0.006 }); d.act('dury_calm', { x: 1.05, flip: true, sway: 0.006, bob: 0.006 }); d.sound.whoosh(true); },
    cues: [[0.3, (d) => { d.pose('dury_windO'); d.sound.whoosh(false); d.fx.dust(1.05, 8, 0.9); }], [0.5, (d) => d.pose('bhima_smash')], [0.66, (d) => { d.pose('bhima_roar_nomace'); d.thrown = { x: -0.5, y: 1.05, vx: 5.4, vy: 0.5, a: 1.4, va: 13 }; d.slow = 0.42; d.sound.whoosh(true); }], [1.24, (d) => { d.slow = 0.12; d.stark = 0.2; d.bang(1.6); d.fx.burst(0.98, 0.95, 1.3, '#ffc928', '#fffdf0', 'धड़ाम!'); d.fx.slam(1.0, 0.8); d.fx.blood(0.98, 0.95, 1, 16); d.thrown = { x: 0.6, y: 0.95, vx: -1.2, vy: 1.4, a: 1.2, va: -7 }; d.pose('dury_parried'); }], [1.5, (d) => (d.slow = 0.7)], [1.95, (d) => { d.slow = 1; d.act('dury_down', { x: 1.05, flip: false }); }], [2.3, (d) => { d.sound.thud(1.4); d.fx.slam(1.15, 1); d.cam.shake(0.8); }]],
    tick: (d, t) => { d.storm = Math.max(0, (t - 1.8) * 0.5); } },
  { place: 'sama', len: 10, from: [0.1, 0.9, 2.3, 2.9], to: [0, 1.5, 3.7, 5.1], start: (d) => { d.storm = 0.85; d.thrown = { x: -0.15, y: 0.1, vx: 0, vy: 0, a: 1.5, va: 0 }; d.act('krishna_stern', { x: -2.35, sway: 0.008, bob: 0.006 }); d.act('arjuna_shock', { x: -1.75, sway: 0.008, bob: 0.006 }); d.act('yudhi_shock', { x: 2.55, flip: true, sway: 0.008, bob: 0.006 }); d.act('dury_down', { x: 1.0, flip: true }); d.act('bhima_roar_nomace', { x: -0.75, sway: 0.007, bob: 0.007 }); d.sound.rumble(); },
    cues: [[0.2, (d) => d.say('broken')], [0.8, (d) => d.pose('bhima_stand')], [2.2, (d) => d.pose('yudhi_worry')], [3.6, (d) => { d.cam.shake(0.8); d.sound.rumble(); d.pose('arjuna_shock_raise'); }], [5.4, (d) => { d.cam.shake(0.9); d.sound.thud(1.3); d.pose('krishna_worry'); d.pose('yudhi_shock'); d.pose('bhima_stand_shock'); }], [7.4, (d) => { d.cam.shake(0.9); d.sound.rumble(); }], [9.4, (d) => d.hush()]] },
  { place: 'sama', len: 7.4, from: [0.45, 0.9, 2.35, 3.1], to: [0.6, 0.92, 2.2, 2.9], start: (d) => { d.storm = 0.45; d.act('yudhi_grief', { x: 1.75, flip: true, sway: 0.008, bob: 0.006 }); d.act('dury_i1_asleep', { x: 0.92 }); d.act('bhima_stand_angry', { x: -0.42, sway: 0.007, bob: 0.006 }); },
    cues: [[0.35, () => {}], [0.95, (d) => d.sound.thud(0.5)], [1.3, (d) => { d.say('e_foot'); d.pose('yudhi_rebuke_point'); }], [2.9, (d) => { d.pose('yudhi_rebuke_command'); d.pose('bhima_stand'); }], [4.9, (d) => d.pose('bhima_stand_worry')], [7.1, (d) => d.hush()]] },
  { place: 'sama', len: 3, from: [0.05, 1.5, 1.6, 1.25], to: [0.05, 1.62, 1.25, 1.05], start: (d) => { d.storm = 0.35; d.act('balarama_accuse', { x: 0.1, flip: true, s: 1.05, sway: 0.006, bob: 0.005 }); }, cues: [[0.15, (d) => { d.say('balarama'); d.pose('balarama_rage'); d.cam.shake(0.4); }]] },
  { place: 'sama', len: 7.4, from: [0.55, 1.25, 1.95, 2.0], to: [0.2, 1.3, 1.75, 1.8], start: (d) => { d.storm = 0.25; d.act('bhima_stand_worry', { x: -1.05, sway: 0.006, bob: 0.006 }); d.act('balarama_lunge', { x: 2.2, flip: true, vx: -1.78, sway: 0.004, bob: 0.004 }); d.act('krishna_stern', { x: -0.35, sway: 0.008, bob: 0.006 }); },
    cues: [[0.1, (d) => d.say('held')], [0.55, (d) => { d.story.set('krishna', { vx: 0.5 }); d.pose('krishna_brace'); }], [0.82, (d) => { d.act('balarama_held', { x: 0.74, flip: true, vx: 0 }); d.story.set('krishna', { vx: 0, x: 0.02 }); d.sound.thud(0.8); d.cam.shake(0.5); d.fx.dust(0.4, 8, 0.8); }], [3.3, () => {}], [4.7, (d) => d.act('balarama_grief', { x: 0.74, flip: true })], [5.7, (d) => { d.act('balarama_turn', { flip: false, vx: 0.85 }); d.pose('krishna_worry'); d.hush(); }]],
    tick: (d, t, dt) => { if (t > 0.82 && t < 4.7) { const k = Math.max(0, 1 - (t - 0.82) / 4); d.story.set('balarama', { x: 0.74 + Math.sin(t * 7) * 0.03 * k }); d.story.set('krishna', { x: 0.02 + Math.sin(t * 7) * 0.02 * k }); } else if (t > 5.7) { const id = Math.floor((t - 5.7) * 3.2) % 2 ? 'balarama_walkB' : 'balarama_walkA'; if (d.story.get('balarama')?.id !== id) d.pose(id); d.walkSound(dt, true, 3.4); } else d.walkSound(dt, false); } },
  { place: 'sama', len: 12.2, from: [0.25, 1.05, 2.35, 2.5], to: [-0.72, 0.62, 1.2, 1.2], start: (d) => { d.storm = 0.12; d.act('krishna_listen', { x: 1.15, flip: true, sway: 0.008, bob: 0.006 }); d.act('dury_i1_asleep', { x: -0.15 }); },
    cues: [[0.2, (d) => { d.pose('dury_i3_propped'); d.sound.thud(0.2); }], [1.1, (d) => { d.say('e_sign'); d.pose('dury_i3_rage'); }], [3.4, (d) => d.pose('krishna_smile')], [6.1, (d) => { d.say('e_heaven'); d.pose('dury_i3_propped'); }], [9.4, (d) => { d.pose('dury_smile'); d.pose('krishna_calm'); }]], tick: (d, t) => { d.storm = Math.max(0, 0.12 - t * 0.02); } },
  { place: 'sama', len: 10.4, from: [0, 0.95, 2.2, 2.6], to: [0.2, 1.55, 3.5, 4.9], start: (d) => { d.storm = 0; d.act('arjuna_worry', { x: -1.75, sway: 0.008, bob: 0.006 }); d.act('krishna_calm', { x: 1.65, flip: true, sway: 0.008, bob: 0.006 }); d.act('yudhi_grief', { x: 2.35, flip: true, sway: 0.008, bob: 0.006 }); d.act('bhima_stand_worry', { x: -1.0, sway: 0.007, bob: 0.006 }); d.act('dury_i3_propped', { x: 0.35 }); },
    cues: [[0.3, (d) => d.say('e_flowers')], [3.2, (d) => { d.pose('arjuna_shock'); d.pose('bhima_stand_shock'); d.pose('yudhi_shock'); }], [6.2, (d) => { d.pose('arjuna_shame'); d.pose('dury_smile'); }], [6.7, (d) => d.pose('bhima_stand_shame')], [7, (d) => { d.pose('yudhi_shame'); d.pose('krishna_shame'); }], [9.9, (d) => d.hush()]], tick: (d, t) => { d.stage.blue = Math.min(1, t / 4.5); d.petals = Math.min(1, t / 3); } },
];

// ---------- a what if, and labelled as one: the epic never lets Duryodhana win
const WHATIF: Shot[] = [
  { place: 'sama', len: 2.3, from: [0, 1.15, 2.7, 2.7], to: [-0.2, 1.0, 2.1, 2.3], start: (d) => { d.act('bhima_calm', { x: -0.75, y: 0, s: 1, sway: 0.006, bob: 0.006 }); d.act('dury_windO', { x: 0.85, y: 0, s: 1, flip: true, sway: 0.006, bob: 0.006 }); d.sound.conch(1.4, 0.2); }, cues: [[0.35, (d) => { d.story.set('dury', { vx: -1.1 }); d.sound.whoosh(true); }], [0.85, (d) => { d.story.set('dury', { vx: 0 }); d.pose('dury_smash'); }], [1.02, (d) => { d.slow = 0.25; d.stark = 0.16; d.bang(1.6); d.fx.burst(-0.55, 1.35, 1.2, '#ffc928', '#fffdf0', 'धड़ाम!'); d.pose('bhima_w1_hit'); }], [1.3, (d) => d.pose('bhima_w1_fall')], [1.7, (d) => { d.slow = 1; d.sound.thud(1.3); d.fx.slam(-0.9, 1); }]], tick: (d, t) => { if (t >= 1.45) d.slow = 1; } },
  { place: 'sama', len: 8.6, from: [0.2, 1.05, 2.1, 2.2], to: [0, 1.35, 3.2, 4.8], start: (d) => { d.act('krishna_stern', { x: -2.35, sway: 0.008, bob: 0.006 }); d.act('arjuna_shock', { x: -1.65, sway: 0.008, bob: 0.006 }); d.act('yudhi_grief', { x: 2.15, flip: true, sway: 0.008, bob: 0.006 }); d.act('bhima_down', { x: -0.55 }); d.act('dury_calm', { x: 0.75, flip: true, sway: 0.007, bob: 0.006 }); }, cues: [[0.4, (d) => d.say('whatif')], [1.6, (d) => d.pose('dury_roar')], [2.6, (d) => { d.pose('arjuna_grief'); d.sound.conch(2.4, 0.2); }], [3.4, (d) => d.pose('yudhi_shame')], [4.6, (d) => d.pose('krishna_shame')], [6.6, (d) => d.pose('dury_proud')], [8.1, (d) => d.hush()]] },
];

function ripples(d: Cine, c: C): void {
  d.cam.world(c, 0.9); c.lineCap = 'round'; for (const r of d.rings) for (let i = 0; i < 3; i++) { const u = (((r.t - i * 0.5) * 0.45) % 1.3 + 0) / 1; if (r.t - i * 0.5 < 0 || u > 1) continue; c.globalAlpha = 1 - u; for (const [w, col] of [[0.03, '#1d4a50'], [0.014, '#ffe2b4']] as const) { c.strokeStyle = col; c.lineWidth = w; c.beginPath(); c.ellipse(r.x, -r.y, 0.08 + u * 0.75, 0.018 + u * 0.13, 0, 0, 7); c.stroke(); } } c.globalAlpha = 1;
}
/** He breaks the surface: the waters lift, crack and fall away from him. */
function rising(d: Cine, c: C): void {
  ripples(d, c); const a = d.story.get('dury'), mx = a?.x ?? 0.3, sc = a?.s ?? 0.62, t = d.shotTime, u = Math.max(0, t - 0.95), y = 0.98, up = ease(u / 1.0); d.cam.world(c, 0.9);
  if (t < 0.95) { const k = Math.max(0, t - 0.25) / 0.7; for (let i = 0; i < 9; i++) { const ang = i * 0.698 + 0.3, L = 0.6 * k * (0.6 + ((i * 37) % 10) / 16); for (const [w, col] of [[0.034, '#14383e'], [0.014, '#fff3cf']] as const) { c.strokeStyle = col; c.lineWidth = w; c.lineJoin = 'miter'; c.beginPath(); c.moveTo(mx, -y); c.lineTo(mx + Math.cos(ang) * L * 0.5 + 0.03, -y + Math.sin(ang) * L * 0.1 - 0.012); c.lineTo(mx + Math.cos(ang) * L, -y + Math.sin(ang) * L * 0.22); c.stroke(); } } return; }
  const sheet = (k: number, col: string, z: number) => { const H = 0.95 * k * Math.sin(Math.min(1, u / 1.15) * Math.PI) ** 0.7 * z; if (H < 0.01 || u > 1.15) return; const W = 0.42 + u * 0.35; c.beginPath(); c.moveTo(mx - W, -y + 0.05); for (let i = 0; i <= 12; i++) { const q = i / 12, h = H * (0.35 + 0.65 * Math.abs(Math.sin(i * 2.4 + 1))) * (0.5 + Math.abs(q - 0.5) * 1.3); c.quadraticCurveTo(mx - W + (q - 0.04) * W * 2, -y - h, mx - W + (q + 0.02) * W * 2 * 0.98, -y - h * 0.3); } c.lineTo(mx + W, -y + 0.05); c.closePath(); c.lineJoin = 'round'; c.strokeStyle = INK; c.lineWidth = 0.022; c.stroke(); c.fillStyle = col; c.fill(); };
  sheet(1.15, '#2f7f86', 1); c.save(); c.beginPath(); c.rect(mx - 3, -y - 4, 6, 4.02); c.clip();
  d.story.drawAt(c, a?.plate ?? 'dury_i4_stand', { x: mx, y: y - 1.02 + up * 0.62, s: sc, flip: false, head: null, vx: 0, sway: 0, bob: 0 });
  c.restore(); sheet(0.62, '#bfe9e4', 1); c.fillStyle = '#e9fffb'; c.strokeStyle = INK; c.lineWidth = 0.008; for (let i = 0; i < 26; i++) { const ang = (i * 2.399) % 3.14, v = 1.2 + ((i * 7) % 10) / 6, px = mx + Math.cos(ang) * v * 0.55 * u, h = Math.sin(ang) * v * u - 2.2 * u * u; if (h < 0) continue; c.beginPath(); c.arc(px, -y - h, 0.012 + (i % 4) * 0.006, 0, 7); c.stroke(); c.fill(); }
}
