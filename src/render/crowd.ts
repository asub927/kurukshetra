import type { Art } from './art.ts';
import type { LookName } from './face.ts';
import { Puppet, type Pose } from './puppet.ts';

type C = CanvasRenderingContext2D;
export type Watcher = 'krishna' | 'arjuna' | 'yudhishthira' | 'balarama';
export type Sight = 'forbidden' | 'bhimaHit' | 'duryHit' | 'parry' | 'ko' | 'signal';
interface Seat { n: Watcher; x: number; flip: boolean }
const SEATS: Seat[] = [{ n: 'arjuna', x: -2.0, flip: false }, { n: 'krishna', x: -0.72, flip: false }, { n: 'yudhishthira', x: 0.85, flip: true }, { n: 'balarama', x: 2.05, flip: true }];
interface Act { look: LookName; pose?: Partial<Pose>; hold: number; speed?: number; /** look at another onlooker instead of the fight */ at?: Watcher; beat?: boolean }

/** How each man stands when nothing is happening. */
export const STAND: Record<Watcher, Partial<Pose>> = {
  krishna: { nx: -0.27, ny: 0.8, fx: 0.3, fy: 0.82, lean: 0, hx: 0, head: 0, prop: 0 },
  arjuna: { nx: -0.36, ny: 0.86, fx: 0.32, fy: 0.8, lean: 0, hx: 0, head: 0, prop: 0.05 },
  yudhishthira: { nx: -0.24, ny: 0.8, fx: 0.3, fy: 0.84, lean: 0, hx: 0, head: 0, prop: 0 },
  balarama: { nx: -0.36, ny: 0.86, fx: 0.32, fy: 0.8, lean: 0, hx: 0, head: 0, prop: -0.08 },
};
/** Gives an onlooker his own things to hold and his own way of breathing. */
export function dress(p: Puppet): Puppet {
  if (p.who === 'arjuna') { p.held = 'bow'; p.grip = 0; } if (p.who === 'balarama') { p.held = 'plough'; p.grip = 0.42; p.breath = 1.5; } if (p.who === 'krishna') p.breath = 0.8;
  p.farFront = true; return p.set(STAND[p.who as Watcher]);
}
/** Balarama's temper, one step for each forbidden blow of the match. */
const TEMPER: Act[] = [
  { look: 'stern', pose: { lean: 0.05, head: 0.07, fx: 0.55, fy: 1.32 }, hold: 2.2 },
  { look: 'angry', pose: { lean: 0.09, hx: 0.05, nx: -0.12, ny: 1.12, prop: 0.35, fx: 0.62, fy: 1.42 }, hold: 2.8, speed: 1.3 },
  { look: 'rage', pose: { lean: 0.12, hx: 0.08, nx: -0.2, ny: 1.72, prop: 0.5, fx: 0.5, fy: 1.2 }, hold: 3.4, speed: 1.5 },
];

/** The four who watch. Each has his own face, reach and delay; none of them is a picture that swaps. */
export class Crowd {
  private men: { s: Seat; p: Puppet; act: Act | null; left: number; beat: number }[]; private queue: { t: number; n: Watcher; a: Act }[] = []; private temper = 0; private worry = 0; private t = 0;
  constructor(art: Art) { this.men = SEATS.map((s, i) => ({ s, p: dress(new Puppet(art, s.n, i + 1)), act: null, left: 0, beat: 0 })); }
  /** `fresh` also forgets the forbidden blows, for a new match. */
  calm(fresh = false): void { this.queue.length = 0; for (const m of this.men) { m.act = null; m.left = 0; } this.worry = 0; if (fresh) this.temper = 0; }
  private later(t: number, n: Watcher, a: Act): void { this.queue.push({ t: this.t + t, n, a }); }

  see(s: Sight): void {
    const L = (t: number, n: Watcher, a: Act) => this.later(t, n, a);
    if (s === 'forbidden') {
      L(0.12, 'balarama', TEMPER[Math.min(this.temper, 2)]!); this.temper++;
      L(0.3, 'yudhishthira', { look: 'worry', pose: { nx: 0.08, ny: 1.36, head: 0.1, lean: 0.03 }, hold: 2.2 }); L(0.55, 'arjuna', { look: 'worry', at: 'krishna', pose: { head: -0.03 }, hold: 1.5 }); L(0.8, 'krishna', { look: 'smile', at: 'balarama', pose: { fx: 0.4, fy: 1.12 }, hold: 1.8 });
    } else if (s === 'bhimaHit') {
      L(0.08, 'yudhishthira', { look: 'shock', pose: { lean: -0.06, nx: 0.05, ny: 1.18, fx: 0.4, fy: 1.2 }, hold: 1.2, speed: 1.6 }); L(0.2, 'arjuna', { look: 'angry', pose: { lean: 0.08, hx: 0.04, fx: 0.42, fy: 1.1 }, hold: 1.3 }); L(0.5, 'krishna', { look: 'stern', pose: { head: 0.05 }, hold: 1.4 }); L(0.35, 'balarama', { look: 'smile', pose: { head: 0.09 }, hold: 1.1 });
    } else if (s === 'duryHit') {
      L(0.12, 'arjuna', { look: 'smile', pose: { fx: 0.34, fy: 1.55, lean: -0.03 }, hold: 1.1, speed: 1.5 }); L(0.3, 'yudhishthira', { look: 'worry', pose: { head: 0.05 }, hold: 1 }); L(0.4, 'krishna', { look: 'smile', hold: 1.3 }); L(0.2, 'balarama', { look: 'worry', pose: { lean: 0.05 }, hold: 1.1 });
    } else if (s === 'parry') { L(0.15, 'balarama', { look: 'smile', pose: { head: 0.1, fx: 0.42, fy: 1.1 }, hold: 1.2 }); L(0.25, 'arjuna', { look: 'shock', pose: { lean: 0.05 }, hold: 0.7 });
    } else if (s === 'ko') {
      L(0.1, 'yudhishthira', { look: 'grief', pose: { nx: 0.1, ny: 1.42, head: 0.14, lean: 0.04 }, hold: 3 }); L(0.2, 'arjuna', { look: 'shock', pose: { lean: 0.08, hx: 0.04 }, hold: 1.6 }); L(0.4, 'balarama', { look: 'stern', pose: { lean: 0.04 }, hold: 2.4 }); L(0.9, 'krishna', { look: 'calm', pose: { head: 0.06 }, hold: 2 });
    } else {
      L(0, 'krishna', { look: 'smile', at: 'arjuna', pose: { head: -0.05, fx: 0.34, fy: 1.02 }, hold: 5 }); L(0.35, 'arjuna', { look: 'stern', pose: { lean: 0.05, head: 0.05 }, hold: 5, beat: true }); L(0.2, 'yudhishthira', { look: 'worry', pose: { nx: 0.06, ny: 1.3 }, hold: 5 }); L(1.2, 'balarama', { look: 'stern', at: 'arjuna', pose: { lean: 0.06 }, hold: 4 });
    }
  }

  /** `ax`, `bx` are the fighters; `danger` runs from 0 to 1 as somebody nears defeat. */
  update(dt: number, ax: number, bx: number, danger: number): void {
    this.t += dt; this.worry += (danger - this.worry) * (1 - Math.exp(-dt)); this.queue = this.queue.filter((q) => { if (q.t > this.t) return true; const m = this.men.find((o) => o.s.n === q.n)!; m.act = q.a; m.left = q.a.hold; m.beat = 0; return false; });
    for (const m of this.men) {
      const { s, p } = m, side = s.flip ? -1 : 1, target = m.act?.at ? SEATS.find((q) => q.n === m.act!.at)!.x : (ax + bx) / 2, dx = (target - s.x) * side, look = Math.max(-0.95, Math.min(0.95, dx * 0.5)); if (m.act && (m.left -= dt) <= 0) m.act = null;
      const w = this.worry, rest: LookName = s.n === 'yudhishthira' ? (w > 0.35 ? 'worry' : 'calm') : s.n === 'balarama' ? (this.temper > 1 ? 'angry' : this.temper ? 'stern' : 'calm') : s.n === 'arjuna' ? (w > 0.55 ? 'stern' : 'calm') : 'calm';
      // weight shifts from foot to foot, each at his own pace, and everyone turns a little after the fighters
      const sway = Math.sin(this.t * (0.37 + s.x * 0.021) + s.x * 5), idle: Partial<Pose> = { ...STAND[s.n], hx: sway * 0.022, lean: 0.015 * sway + (s.n === 'yudhishthira' ? 0.03 * w : 0), head: Math.max(-0.05, Math.min(0.07, dx * 0.025)) + sway * 0.012 };
      if (s.n === 'yudhishthira' && w > 0.5) { idle.nx = 0.02; idle.ny = 1.12; idle.fx = 0.24; idle.fy = 1.06; } p.pose({ ...idle, ...m.act?.pose }, m.act?.speed ?? 0.8); p.feel(m.act?.look ?? rest).eyes(look, 0.25);
      if (m.act?.beat) { m.beat += dt; p.pose(slap(m.beat), 2.2); } p.update(dt);
    }
  }
  draw(c: C, y: number, scale: number): void { for (const { s, p } of this.men) { c.save(); c.translate(s.x, -y); c.scale(s.flip ? -scale : scale, scale); p.draw(c, true); c.restore(); } }
}
/** Arjuna's open hand on his own left thigh, again and again. */
export function slap(t: number): Partial<Pose> { const u = t % 0.95; return u > 0.38 && u < 0.62 ? { fx: 0.15, fy: 0.72 } : { fx: 0.5, fy: 1.26 }; }
