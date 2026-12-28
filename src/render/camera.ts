import { ARENA } from '../sim/fight.ts';

export const EDGE = ARENA + 1.05;
/** Side-on camera. x and y are the point at the middle of the screen in metres, s is pixels per metre. */
export class Camera {
  x = 0; y = 1.15; s = 200; w = 1280; h = 720; trauma = 0; still = false;
  private t = 0; private ox = 0; private oy = 0; private roll = 0;

  resize(w: number, h: number): void { this.w = w; this.h = h; }
  shake(a: number): void { this.trauma = Math.min(1, this.trauma + a); }
  /** Frames both fighters, or closes in on a point when `zoom` is above zero. */
  follow(dt: number, ax: number, bx: number, top: number, zoom: number, zx: number, zy: number): void {
    const gap = Math.abs(ax - bx), tall = this.w / this.h < 1.25;
    const wide = Math.max(gap + (tall ? 1.9 : 2.9), 0), need = Math.max(2.95 + Math.max(0, top - 0.5) * 0.35, (wide * this.h) / this.w);
    const s0 = this.h / Math.min(need, tall ? 99 : 6.2), z = Math.min(1, zoom), s = s0 * (1 + 0.42 * z);
    const viewH = this.h / s, floor = tall ? 0.36 : 0.15;
    let x = (ax + bx) / 2, y = viewH * (0.5 - floor) + Math.max(0, top - 0.5) * 0.3; x += (zx - x) * z * 0.7; y += (zy - y) * z * 0.45;
    const k = 1 - Math.exp(-dt * (z > 0 ? 14 : 7)); this.s += (s - this.s) * k; this.x += (x - this.x) * k; this.y += (y - this.y) * k; this.clamp();
  }
  private clamp(): void { const half = this.w / this.s / 2, lim = Math.max(0, EDGE - half); this.x = Math.max(-lim, Math.min(lim, this.x)); }
  snap(ax: number, bx: number): void { this.s = 1; this.follow(99, ax, bx, 0, 0, 0, 0); }
  tick(dt: number): void {
    this.t += dt; this.trauma = Math.max(0, this.trauma - dt * 2); const a = this.still ? 0 : this.trauma ** 2, n = (k: number) => Math.sin(this.t * 61 + k * 7) * 0.6 + Math.sin(this.t * 97 + k * 13) * 0.4;
    this.ox = n(1) * a * 0.13; this.oy = n(2) * a * 0.11; this.roll = n(3) * a * 0.012;
  }
  /** Draws in world metres with y pointing up. `depth` below 1 moves less than the fighters. */
  world(c: CanvasRenderingContext2D, depth = 1): void {
    c.setTransform(1, 0, 0, 1, this.w / 2, this.h / 2); c.rotate(this.roll); c.scale(this.s, this.s); c.translate(-(this.x + this.ox) * depth, this.y + this.oy);
  }
}
