import type { Fighter } from '../sim/fight.ts';
import type { Art } from './art.ts';
import { KEYS, poseOf, type Pose } from './pose.ts';
import { ImpactReaction } from './reaction.ts';

type C = CanvasRenderingContext2D;
const INK = '#160e10';
/** Which way the mace head travels: over the shoulder, under the hip, straight, or flat round the body. */
const PATH: Record<string, 'over' | 'under' | 'line' | 'flat'> = { light1: 'line', light2: 'over', light3: 'flat', crouch: 'under', heavy: 'over', swing: 'flat', launch: 'under', thigh: 'flat', air: 'over', rush: 'flat', super: 'over' };

export class FighterView {
  private art: Art; private id: string; private last = ''; private pop = 0; private px = 0; private py = 0; private ghosts: { n: string; x: number; y: number; face: number; p: Pose; a: number }[] = []; private gt = 0; private vx = 0; private lean = 0; private sq = 0; private sv = 0; private reaction = new ImpactReaction();
  flash = 0; rim = 0; rimCol = '#ffd34d'; private pose: Pose | null = null; x = 0; y = 0;
  constructor(art: Art, id: 'bhima' | 'dury') { this.art = art; this.id = id; }
  reset(): void { this.last = ''; this.ghosts.length = 0; this.flash = this.rim = this.vx = this.lean = this.sq = this.sv = 0; this.pose = null; this.reaction.reset(); }
  /** The pose drawn this frame, after combat pose, lean, squash, and impact reaction. */
  get currentPose(): Pose | null { return this.pose; }
  /** Add a blow in world knockback direction. Call before the frozen frame is drawn. */
  impact(worldDir: number, force: number, face: number): void { this.reaction.impact(worldDir, force, face); }
  /** Age the damped reaction in combat-pose seconds. Zero during hit-stop. */
  advanceReaction(dt: number): void { this.reaction.update(dt); }
  /** Knees give on landing, then spring back. `v` is the falling speed in metres per second. */
  land(v: number): void { this.sv = -Math.min(2.6, v * 0.3); }
  /** Remember where the fighter was, so drawing can sit between two simulation steps. */
  mark(f: Fighter): void { this.px = f.x; this.py = f.y; }

  /**
   * `dt` is cosmetic time (flash, after-images, flourish). `poseDt` is combat-pose time and is
   * zero during hit-stop; `t` is the frozen combat clock used for breathing and wobble.
   */
  update(f: Fighter, dt: number, poseDt: number, t: number, lead: number, phase: string, phaseF: number, frozen: boolean): void {
    const follow = frozen ? 1 : lead, jump = Math.abs(f.x - this.px) > 0.6; this.x = jump ? f.x : this.px + (f.x - this.px) * follow; this.y = jump ? f.y : this.py + (f.y - this.py) * follow;
    const p = this.pose = poseOf(f, t, phase, phaseF), free = f.st === 'stand' || f.st === 'walk';
    const r = this.reaction.pose(); p.dx += r.dx; p.dy += r.dy; p.rot += r.rot; p.sx *= r.sx; p.sy *= r.sy;
    // the body leans into a start and back from a stop, a few degrees at most
    this.vx += (f.vx - this.vx) * (1 - Math.exp(-poseDt * 11)); const want = free ? Math.max(-0.12, Math.min(0.12, (this.vx * 0.014 + (f.vx - this.vx) * 0.05) * f.face)) : 0; this.lean += (want - this.lean) * (1 - Math.exp(-poseDt * 20)); p.rot += this.lean;
    const sdt = Math.min(poseDt, 0.033); for (let i = 0; i < 2; i++) { this.sv += (-this.sq * 520 - this.sv * 30) * sdt / 2; this.sq += this.sv * sdt / 2; } if (free || f.st === 'crouch') { p.sy *= 1 + this.sq; p.sx *= 1 - this.sq * 0.6; }
    if (p.n !== this.last) { this.last = p.n; this.pop = f.st === 'walk' ? 0 : 1; }
    this.pop = Math.max(0, this.pop - dt * 9); this.flash = Math.max(0, this.flash - dt * 13); this.rim = Math.max(0, this.rim - dt * 1.4);
    // after-images behind the two fury moves
    const m = f.st === 'attack' ? f.move! : null; const dash = f.st === 'dash'; this.gt -= dt; if ((dash || (m && (m.id === 'rush' || m.id === 'super') && f.f <= m.startup + 2)) && this.gt <= 0 && !frozen) { this.gt = 0.035; this.ghosts.push({ n: `${this.id}_${p.n}`, x: this.x, y: this.y, face: f.face, p, a: dash ? 0.36 : 0.55 }); }
    for (const g of this.ghosts) g.a -= dt * 2.4; this.ghosts = this.ghosts.filter((g) => g.a > 0);
  }

  shadow(c: C): void {
    const wide = this.last === 'down' || this.last === 'propped' ? 1.05 : 0.62, k = Math.max(0.45, 1 - this.y * 0.32); c.fillStyle = 'rgba(48,14,20,.62)'; c.beginPath(); c.ellipse(this.x, 0.015, wide * k, 0.085 * k, 0, 0, 7); c.fill();
    c.strokeStyle = 'rgba(30,8,14,.7)'; c.lineWidth = 0.012; c.lineCap = 'round'; for (let i = -2; i < 3; i++) { const x = this.x + (i * 0.2 + 0.06) * k * (wide / 0.62), l = (0.3 - Math.abs(i) * 0.05) * k; c.beginPath(); c.moveTo(x - l / 2, 0.075 * k + (i & 1) * 0.02); c.lineTo(x + l / 2, 0.075 * k + (i & 1) * 0.02); c.stroke(); }
  }
  private put(c: C, pic: CanvasImageSource, n: string, x: number, y: number, face: number, p: Pose, ox = 0, oy = 0, pop = 0): void {
    const e = this.art.entry(n); c.save(); c.translate(x + p.dx * face + ox, -(y + p.dy) + oy + 0.03); c.scale(face * p.sx * (1 + pop * 0.035), p.sy * (1 - pop * 0.04)); const mid = p.n === 'flung' ? e.h / 2 : 0;
    c.translate(0, -mid); c.rotate(p.rot); c.drawImage(pic, -e.w * e.ax, -e.h + mid, e.w, e.h); c.restore();
  }
  draw(c: C, f: Fighter, jitter: number, t: number): void {
    const p = this.pose; if (!p) return; const n = `${this.id}_${p.n}`, full = f.meter >= 100 && f.st !== 'dizzy', col = this.rim > 0.05 ? this.rimCol : '#ffd34d';
    for (const g of this.ghosts) { c.globalAlpha = g.a; this.put(c, this.art.tint(g.n, this.id === 'bhima' ? '#ff8a1f' : '#b0318f'), g.n, g.x, g.y, g.face, g.p); } c.globalAlpha = 1;
    const x = this.x + jitter;
    if (full || this.rim > 0.05) { const r = this.rim > 0.05 ? 0.045 * Math.min(1, this.rim * 1.5) : 0.018 + 0.008 * Math.sin(t * 7), pic = this.art.tint(n, col); for (let i = 0; i < 8; i++) this.put(c, pic, n, x, this.y, f.face, p, Math.cos(i * 0.785) * r, Math.sin(i * 0.785) * r, this.pop); }
    this.put(c, this.art.pic(n), n, x, this.y, f.face, p, 0, 0, this.pop);
    if (this.flash > 0) { c.globalAlpha = Math.min(1, this.flash) * 0.8; this.put(c, this.art.tint(n, '#fff6d8'), n, x, this.y, f.face, p, 0, 0, this.pop); c.globalAlpha = 1; }
    if (f.st === 'dizzy') this.stars(c, x + 0.12 * f.face, 1.98, t);
  }
  /** Where the mace head or the foot is at the moment of the blow, kept on the near side of the target. */
  contact(f: Fighter, target: number, x: number, y: number): [number, number] {
    const m = f.move, k = m && KEYS[m.id]; if (!m || !k || m.throws) return [x, y]; const e = this.art.entry(`${this.id}_${k[1]}`), q: [number, number] = m.id === 'kick' ? [e.w * (1 - e.ax) - 0.1, 1.02] : m.id === 'super' || m.id === 'heavy' ? [0.9, 1.3] : e.m ?? [0.8, 1.2];
    const gap = Math.abs(target - f.x); return [f.x + f.face * Math.max(0.62, Math.min(q[0] + 0.1, gap + 0.1)), Math.max(0.35, f.y + q[1])];
  }
  silhouette(c: C, f: Fighter, col: string): void { const p = this.pose; if (p) { const n = `${this.id}_${p.n}`; this.put(c, this.art.tint(n, col), n, this.x, this.y, f.face, p); } }
  private stars(c: C, x: number, y: number, t: number): void {
    for (let i = 0; i < 4; i++) { const a = t * 3.2 + i * 1.571, s = 0.055 + 0.018 * Math.sin(a); c.save(); c.translate(x + Math.cos(a) * 0.32, -y + Math.sin(a) * 0.08); c.rotate(a); c.beginPath(); for (let k = 0; k < 10; k++) { const r = k % 2 ? s * 0.45 : s; c.lineTo(Math.cos(k * 0.628) * r, Math.sin(k * 0.628) * r); } c.closePath(); c.fillStyle = '#ffd34d'; c.strokeStyle = INK; c.lineWidth = 0.014; c.lineJoin = 'round'; c.stroke(); c.fill(); c.restore(); }
  }

  /** The inked stroke a mace leaves between the wind-up and the blow. */
  swoosh(c: C, f: Fighter): void {
    const m = f.st === 'attack' ? f.move! : null; if (!m) return; const path = PATH[m.id], u = (f.f - m.startup + 1.6) / 9.6; if (!path || u <= 0 || u >= 1) return;
    const [w, h] = KEYS[m.id]!, a = this.art.entry(`${this.id}_${w}`).m, b = this.art.entry(`${this.id}_${h}`).m; if (!b) return;
    const fill = m.forbidden ? '#e5261b' : m.id === 'super' ? '#ff9d1e' : this.id === 'bhima' ? '#ffd45a' : '#f6e9ff', edge = m.forbidden ? '#ffb199' : '#fffbe9';
    const head = Math.min(1, u * 2.8), tail = Math.max(0, (u - 0.18) / 0.82) ** 0.8; if (tail >= head) return;
    c.save(); c.translate(this.x + 0.13 * f.face, -this.y); c.scale(f.face, 1); c.lineJoin = 'round';
    if (path === 'line' || !a) { const x1 = b[0], x0 = x1 - 1.15; for (let i = -2; i < 3; i++) { const y = -b[1] + i * 0.075, l = 1 - Math.abs(i) * 0.22, sx = x0 + (x1 - x0) * tail + (1 - l) * 0.35, ex = x0 + (x1 - x0) * head - 0.12; if (ex <= sx) continue; this.blade(c, sx, y, ex, y, 0.034 * l, i ? fill : edge); } c.restore(); return; }
    // walk round the shoulder in polar steps, from the wind-up to the blow
    const cx = 0.02, cy = path === 'under' ? 1.05 : path === 'over' ? 1.15 : 1.02, pol = (q: [number, number]): [number, number] => [Math.atan2(q[1] - cy, q[0] - cx), Math.hypot(q[0] - cx, q[1] - cy)];
    let [a0, r0] = pol(a); r0 = Math.min(r0, 1.2); const [a1, r1] = pol(b); if (path === 'over') { while (a0 < a1) a0 += 6.2832; } else { while (a0 > a1) a0 -= 6.2832; if (path === 'flat' && a1 - a0 < 1) a0 -= 6.2832; }
    const flat = path === 'flat' ? 0.34 : 1, at = (v: number, off: number): [number, number] => { const g = a0 + (a1 - a0) * v, r = (r0 + (r1 - r0) * v) + off, lift = path === 'flat' ? (1 - v) * 0.0 + (b[1] - cy) * v - Math.sin(g) * r * flat * v : 0; return [cx + Math.cos(g) * r, -(cy + Math.sin(g) * r * flat + lift)]; };
    const N = 22, ribbon = (o: number, i: number, k0: number, k1: number) => { c.beginPath(); for (let s = 0; s <= N; s++) { const v = k0 + ((k1 - k0) * s) / N, q = at(v, o * (s / N) ** 0.7); s ? c.lineTo(q[0], q[1]) : c.moveTo(q[0], q[1]); } for (let s = N; s >= 0; s--) { const v = k0 + ((k1 - k0) * s) / N, q = at(v, i * (s / N) ** 0.7); c.lineTo(q[0], q[1]); } c.closePath(); };
    const wd = m.big ? 1.25 : 0.9, thin = 1 - Math.max(0, u - 0.45) * 1.3; if (thin <= 0) { c.restore(); return; }
    ribbon(0.15 * wd * thin, -0.21 * wd * thin, tail, head); c.fillStyle = fill; c.strokeStyle = INK; c.lineWidth = 0.03; c.stroke(); c.fill();
    ribbon(0.08 * wd * thin, -0.03 * wd * thin, tail + (head - tail) * 0.25, head); c.fillStyle = edge; c.fill();
    c.strokeStyle = INK; c.lineWidth = 0.013; for (const o of [-0.1, -0.15]) { c.beginPath(); for (let s = 0; s <= 12; s++) { const v = tail + (head - tail) * (0.35 + 0.55 * (s / 12)), q = at(v, o * wd * thin); s ? c.lineTo(q[0], q[1]) : c.moveTo(q[0], q[1]); } c.stroke(); }
    c.restore();
  }
  private blade(c: C, x0: number, y0: number, x1: number, y1: number, w: number, fill: string): void { c.beginPath(); c.moveTo(x0, y0); c.lineTo(x1 - 0.1, y1 - w); c.lineTo(x1, y1); c.lineTo(x1 - 0.1, y1 + w); c.closePath(); c.strokeStyle = INK; c.lineWidth = 0.022; c.stroke(); c.fillStyle = fill; c.fill(); }
}
