import type { Art } from './art.ts';
import { LOOKS, face, type HeadMeta, type Look, type LookName } from './face.ts';

type C = CanvasRenderingContext2D;
type Pt = [number, number];
interface Part { w: number; h: number; a: Pt; b?: Pt; neck?: Pt; near?: Pt; far?: Pt; hn?: Pt; hf?: Pt }
export type Who = 'krishna' | 'arjuna' | 'yudhishthira' | 'balarama' | 'bhima' | 'dury';
export type Prop = 'bmace' | 'dmace' | 'bow' | 'plough';
export type Rig = Record<Who | 'props', Record<string, Part>>;

/** Where the body wants to be. Metres from the point between the feet, x forward, y up; angles in radians, positive tips forward. */
export interface Pose {
  /** hips, or the shift of weight for a standing onlooker */ hx: number; hy: number; lean: number; head: number;
  /** near and far hand */ nx: number; ny: number; fx: number; fy: number;
  /** near and far ankle */ anx: number; any: number; afx: number; afy: number; /** tilt of the feet */ tn: number; tf: number;
  /** angle of the thing held, 0 upright */ prop: number; /** whole body about the hips */ rot: number;
}
const REST: Pose = { hx: 0, hy: 0.88, lean: 0, head: 0, nx: -0.2, ny: 0.8, fx: 0.24, fy: 0.8, anx: -0.2, any: 0.1, afx: 0.24, afy: 0.1, tn: 0, tf: 0, prop: 0, rot: 0 };
/** Springs per second: heavy hips, quick head and hands. */
const RATE: Partial<Record<keyof Pose, number>> = { hx: 5, hy: 5.5, lean: 6, head: 8, prop: 9, rot: 5 };
const FACE_KEYS = ['open', 'squint', 'lx', 'ly', 'inner', 'brow', 'smile', 'mouth', 'teeth', 'tears'] as const;

/** A jointed figure. Set a pose, a look and somewhere to look; springs and joint maths do the rest. */
export class Puppet {
  readonly who: Who; private art: Art; private rig: Record<string, Part>; private want: Pose = { ...REST }; private at: Pose = { ...REST }; private v: Pose; private t: number; private seed: number;
  private look: Look = { ...LOOKS.calm, lx: 0, ly: 0 }; private wantLook: Look = { ...LOOKS.calm, lx: 0, ly: 0 }; private blink = 2; private glance = 0; private gx = 0; private gy = 0; private talk = 0; private fixedMouth: number | null = null;
  /** held thing, which hand, and how far along its handle the grip is (0 butt, 1 head) */ held: Prop | null = null; hand: 'n' | 'f' = 'n'; grip = 0.25; farFront = false; nearBehind = false; open = false; /** 1 bends the far elbow down, -1 lets it hang outwards; unset, it follows the height of the hand */ elbowF: number | null = null; private bend = -1; private bendN = 1; speed = 1; breath = 1; still = false;
  /** last drawn hand positions, in the figure's own metres with y up */ hands: { n: Pt; f: Pt } = { n: [0, 0], f: [0, 0] };
  /** fresh cuts on the chest and thighs, 0 to 1 */ wounds = 0; /** two open hands */ private get fig(): boolean { return !this.rig['body']; }
  constructor(art: Art, who: Who, seed = 0) { this.art = art; this.who = who; this.rig = art.rig[who]; this.v = Object.fromEntries(Object.keys(REST).map((k) => [k, 0])) as unknown as Pose; this.seed = seed; this.t = seed * 3.7; this.blink = 1 + seed * 0.9; if (this.fig) this.set({ hy: 0.97, nx: -0.26, ny: 0.8, fx: 0.32, fy: 0.84 }); }

  get now(): Readonly<Pose> { return this.at; }
  pose(p: Partial<Pose>, speed = 1): this { Object.assign(this.want, p); this.speed = speed; return this; }
  /** Jump straight to the pose, for a cut. */
  set(p: Partial<Pose>): this { Object.assign(this.want, p); Object.assign(this.at, this.want); for (const k in this.v) this.v[k as keyof Pose] = 0; this.bend = this.want.fy > 1 || this.want.fx > 0.44 ? 1 : -1; this.bendN = this.want.ny > 1.48 ? -1 : 1; return this; }
  feel(n: LookName, now = false): this { Object.assign(this.wantLook, LOOKS[n]); if (now) Object.assign(this.look, LOOKS[n]); return this; }
  /** Point the eyes; x forward, y down. */
  eyes(x: number, y: number): this { this.wantLook.lx = Math.max(-1, Math.min(1, x)); this.wantLook.ly = Math.max(-1, Math.min(1, y)); return this; }
  speak(seconds: number): this { this.talk = seconds; return this; }
  /** Offline plate baking: freeze the springs and face at their targets. */
  snap(): this { Object.assign(this.at, this.want); Object.assign(this.look, this.wantLook); for (const k in this.v) this.v[k as keyof Pose] = 0; this.bend = this.elbowF ?? (this.want.fy > 1.0 || this.want.fx > 0.44 ? 1 : -1); this.bendN = this.want.ny > 1.48 ? -1 : 1; this.gx = this.gy = 0; this.glance = 999; this.blink = 999; this.talk = 0; return this; }
  /** Offline plate baking: hold a mouth opening instead of animating one. */
  setMouth(v: number | null): this { this.fixedMouth = v; return this; }

  update(dt: number): void {
    this.t += dt; const n = Math.max(1, Math.ceil(dt / 0.009)), h = dt / n;
    for (const k of Object.keys(this.at) as (keyof Pose)[]) { const w = (RATE[k] ?? 7) * this.speed * 1.6, z = 1.7; for (let i = 0; i < n; i++) { this.v[k] += ((this.want[k] - this.at[k]) * w * w - this.v[k] * z * w) * h; this.at[k] += this.v[k] * h; } }
    { const w = this.elbowF ?? (this.want.fy > 1.0 || this.want.fx > 0.44 ? 1 : -1); this.bend += (w - this.bend) * (1 - Math.exp(-dt * 11)); this.bendN += ((this.want.ny > 1.48 ? -1 : 1) - this.bendN) * (1 - Math.exp(-dt * 11)); }
    // eyes flick, faces follow: quick eyes, slower brows and mouth
    if ((this.glance -= dt) < 0) { this.glance = 0.7 + ((Math.sin(this.t * 12.9 + this.seed) + 1) / 2) * 2.2; this.gx = Math.sin(this.t * 7.7) * 0.13; this.gy = Math.sin(this.t * 5.3) * 0.1; }
    this.blink -= dt; if (this.blink < -0.16) this.blink = 1.6 + ((Math.sin(this.t * 9.1 + this.seed * 2) + 1) / 2) * 3.4; this.talk = Math.max(0, this.talk - dt);
    for (const k of FACE_KEYS) { const w = this.wantLook[k] + (k === 'lx' ? this.gx : k === 'ly' ? this.gy : 0); this.look[k] += (w - this.look[k]) * (1 - Math.exp(-dt * (k === 'lx' || k === 'ly' ? 22 : k === 'open' ? 12 : 6.5))); }
  }

  /** Draws at the current origin, facing right. `haze` washes the drawings with evening light. */
  draw(c: C, haze = false): void {
    const p = this.at, r = this.rig, br = this.still ? 0 : Math.sin(this.t * 1.75 + this.seed) * 0.006 * this.breath, body = r['body'];
    const img = (n: string, who: string = this.who) => this.art.part(`rig_${who}_${n}`, haze);
    const turn = (q: Pt, a: number, o: Pt): Pt => { const s = Math.sin(a), k = Math.cos(a), x = q[0] - o[0], y = q[1] - o[1]; return [o[0] + x * k - y * s, o[1] + x * s + y * k]; };
    /** Places a part with its joint at `at`, turned by `a` (canvas sense). */
    const put = (n: string, at: Pt, a: number, sx = 1, sy = 1, who: string = this.who) => { const e = this.art.rig[who as Who]![n]!; c.save(); c.translate(at[0], at[1]); c.rotate(a); c.scale(sx, sy); c.drawImage(img(n, who), -e.a[0], -e.a[1], e.w, e.h); c.restore(); };
    const len = (e: Part) => Math.hypot(e.b![0] - e.a[0], e.b![1] - e.a[1]), rest = (e: Part) => Math.atan2(e.b![1] - e.a[1], e.b![0] - e.a[0]);
    /** Two bones from `s` to `t`; `side` picks which way the joint bends. */
    const reach = (s: Pt, t: Pt, u: Part, l: Part, side: number): { a: number; b: number; mid: Pt; end: Pt } => {
      const l1 = len(u), l2 = len(l), dx = t[0] - s[0], dy = t[1] - s[1], d = Math.min(l1 + l2 - 0.004, Math.max(Math.abs(l1 - l2) + 0.03, Math.hypot(dx, dy))), base = Math.atan2(dy, dx), k = Math.acos(Math.max(-1, Math.min(1, (l1 * l1 + d * d - l2 * l2) / (2 * l1 * d)))), a = base + k * side, mid: Pt = [s[0] + Math.cos(a) * l1, s[1] + Math.sin(a) * l1], end: Pt = [s[0] + Math.cos(base) * d, s[1] + Math.sin(base) * d];
      return { a: a - rest(u), b: Math.atan2(end[1] - mid[1], end[0] - mid[0]) - rest(l), mid, end };
    };
    c.save(); let neck: Pt, near: Pt, far: Pt, trunk: () => void, tip = p.lean; const hip: Pt = [p.hx, -p.hy]; if (p.rot) { c.translate(hip[0], hip[1]); c.rotate(p.rot); c.translate(-hip[0], -hip[1]); }
    if (body) {
      // a standing onlooker sways as one piece: more at the shoulders, none at the feet
      const H = body.a[1], sh = p.lean + p.hx * 0.5, at = (q: Pt): Pt => { const y = (q[1] - body.a[1]) * (1 + br), u = -y / H; return [q[0] - body.a[0] + sh * u * u * H * 0.8, y + Math.abs(p.lean) * 0.12 * u]; }; neck = at(body.neck!); near = at(body.near!); far = at(body.far!); tip = p.lean * 0.7;
      trunk = () => { const pic = img('body'), N = haze ? 5 : 14, W = pic.width, S = pic.height / N; for (let i = 0; i < N; i++) { const y0 = (body.h * i) / N, y1 = (body.h * (i + 1)) / N, a = at([0, y0]), b = at([0, y1]), k = (b[0] - a[0]) / (b[1] - a[1]); c.save(); c.transform(1, 0, k, 1, a[0] - k * a[1], 0); c.drawImage(pic, 0, i * S, W, Math.min(S + 2, pic.height - i * S), 0, a[1], body.w, ((b[1] - a[1]) * Math.min(S + 2, pic.height - i * S)) / S); c.restore(); } };
    } else {
      const T = r['torso']!, Hp = r['hips']!, w: Pt = [hip[0], hip[1]], on = (q: Pt): Pt => turn([w[0] + (q[0] - T.a[0]), w[1] + (q[1] - T.a[1]) * (1 + br * 1.6)], p.lean, w); neck = on(T.neck!); near = on(T.near!); far = on(T.far!);
      const hl = p.lean * 0.3, joint = (q: Pt): Pt => turn([w[0] + q[0] - Hp.a[0], w[1] + q[1] - Hp.a[1] - 0.03], hl, w), leg = (h: Pt, t: Pt, u: string, l: string, foot: number) => { const k = reach(h, t, r[u]!, r[l]!, -1); put(l, k.mid, k.b + foot); put(u, h, k.a); };
      trunk = () => { leg(joint(Hp.hf!), [p.afx, -p.afy], 'tf', 'sf', p.tf); leg(joint(Hp.hn!), [p.anx, -p.any], 'tn', 'sn', p.tn); put('hips', [w[0], w[1] - 0.03], hl); put('torso', w, p.lean, 1, 1 + br * 1.6); if (this.wounds) cuts(c, w, p.lean, this.wounds); };
    }
    const pr = this.held, prop = (at: Pt) => { if (!pr) return; const e = this.art.rig.props[pr]!; const g: Pt = [e.a[0] + (e.b![0] - e.a[0]) * this.grip, e.a[1] + (e.b![1] - e.a[1]) * this.grip]; c.save(); c.translate(at[0], at[1]); c.rotate(p.prop); c.drawImage(this.art.part(`rig_props_${pr}`, haze), -g[0], -g[1], e.w, e.h); c.restore(); };
    const fig = !body, arm = (n: boolean) => {
      const u = r[n ? 'un' : 'uf']!, ln = fig ? (n ? (this.held && this.hand === 'n' ? 'fist' : this.open ? 'open' : 'fist') : this.held && this.hand === 'f' ? 'fist' : 'open') : n ? 'fn' : 'ff', k = reach(n ? near : far, n ? [p.nx, -p.ny - br] : [p.fx, -p.fy - br], u, r[ln]!, n ? this.bendN : this.bend), mine = pr && this.hand === (n ? 'n' : 'f');
      this.hands[n ? 'n' : 'f'] = [k.end[0], -k.end[1]]; put(n ? 'un' : 'uf', n ? near : far, k.a); if (mine) prop(k.end); put(ln, k.mid, k.b);
    };
    const head = () => {
      const e = r['head'] as unknown as HeadMeta, f = { ...this.look }; if (this.blink < 0 && f.open > 0.3) f.open *= Math.min(1, Math.abs(this.blink + 0.08) / 0.08); if (this.fixedMouth !== null) f.mouth = this.fixedMouth; else if (this.talk > 0) f.mouth = Math.max(f.mouth * 0.4, 0) + (0.16 + 0.5 * Math.abs(Math.sin(this.t * 11) * Math.sin(this.t * 6.3 + 1))) * (f.mouth > 0.5 ? 1.2 : 0.8);
      c.save(); c.translate(neck[0], neck[1]); c.rotate(tip * 0.55 + p.head); c.translate(-e.a[0], -e.a[1]); c.drawImage(img('head'), 0, 0, e.w, e.h); face(c, e, f, this.t); c.restore();
    };
    if (!this.farFront) arm(false); if (this.nearBehind) arm(true); trunk(); head(); if (this.farFront) arm(false); if (!this.nearBehind) arm(true); c.restore();
  }
}
/** Cuts drawn over the chest in the torso's own space. */
function cuts(c: C, at: Pt, a: number, k: number): void {
  c.save(); c.translate(at[0], at[1]); c.rotate(a); c.lineCap = 'round'; for (const [x, y, dx, dy] of [[-0.07, -0.26, 0.1, 0.05], [0.09, -0.2, 0.08, -0.05], [-0.02, -0.12, 0.09, 0.03], [-0.1, -0.17, 0.04, 0.06]] as const) for (const [w, col] of [[0.022, '#5e0d12'], [0.013, '#d2222a']] as const) { c.globalAlpha = k; c.strokeStyle = col; c.lineWidth = w; c.beginPath(); c.moveTo(x, y); c.quadraticCurveTo(x + dx * 0.5, y + dy * 0.2, x + dx, y + dy); c.stroke(); c.beginPath(); c.lineWidth = w * 0.7; c.moveTo(x + dx * 0.4, y + dy * 0.4); c.lineTo(x + dx * 0.42, y + dy * 0.4 + 0.045); c.stroke(); }
  c.restore();
}
/** Turns a point given flat on the ground into the figure's own space when the whole body is tipped by `rot` about the hips. */
export function tipped(hx: number, hy: number, rot: number, x: number, y: number): Pt { const dx = x - hx, dy = -(y - hy), k = Math.cos(-rot), s = Math.sin(-rot); return [hx + dx * k - dy * s, hy - (dx * s + dy * k)]; }
