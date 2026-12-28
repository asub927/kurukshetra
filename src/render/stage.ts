import type { Art } from './art.ts';
import type { Camera } from './camera.ts';

const LIP = 0.72, HORIZON = 1.42;
type Name = 'krishna' | 'arjuna' | 'yudhishthira' | 'balarama';
const CROWD: { n: Name; x: number; flip: boolean }[] = [{ n: 'arjuna', x: -2.7, flip: false }, { n: 'krishna', x: -0.62, flip: false }, { n: 'yudhishthira', x: 0.78, flip: true }, { n: 'balarama', x: 3.05, flip: true }];

/** The bank of the lake at dusk, back to front: sky and water, onlookers, bank, reeds. */
export class Stage {
  private art: Art; private react = new Map<Name, number>(); private pop = new Map<Name, number>(); private t = 0;
  private glints = Array.from({ length: 26 }, (_, i) => ({ x: ((i * 0.618) % 1) * 11 - 5.5, y: ((i * 0.377) % 1) ** 1.4, p: i * 1.7, w: 0.12 + ((i * 0.23) % 1) * 0.35 }));
  constructor(art: Art) { this.art = art; }

  /** Swaps an onlooker to the second drawing for a while. */
  stir(n: Name, seconds: number): void { if ((this.react.get(n) ?? 0) <= 0) this.pop.set(n, 1); this.react.set(n, Math.max(this.react.get(n) ?? 0, seconds)); }
  calm(): void { this.react.clear(); }
  update(dt: number): void {
    this.t += dt; for (const [k, v] of this.react) { if (v > 0 && v - dt <= 0) this.pop.set(k, 1); this.react.set(k, v - dt); } for (const [k, v] of this.pop) this.pop.set(k, Math.max(0, v - dt * 5));
  }

  back(c: CanvasRenderingContext2D, cam: Camera): void {
    const far = this.art.pic('far'), hor = 0.605, D = 0.22;
    // the sky layer must always cover the screen, whatever the zoom
    const yh = cam.h / 2 + (cam.y - HORIZON) * cam.s, base = cam.h / 3.25, k = Math.sqrt(Math.max(0.2, cam.s / base));
    const lipY = cam.h / 2 + (cam.y - LIP) * cam.s, travel = 4 * D * cam.s;
    const H = Math.max((yh + 30) / hor, (lipY - yh + 60) / (1 - hor), ((cam.w + travel) * far.height) / far.width) * (0.96 + 0.06 * k), W = (H * far.width) / far.height;
    c.setTransform(1, 0, 0, 1, 0, 0); c.drawImage(far, cam.w / 2 - W / 2 - cam.x * cam.s * D, yh - H * hor, W, H);
    c.fillStyle = 'rgba(255,226,190,.16)'; c.fillRect(0, 0, cam.w, cam.h);
    // light moving on the water
    cam.world(c, 0.5); c.lineCap = 'round';
    for (const g of this.glints) { const a = Math.sin(this.t * 1.3 + g.p); if (a < 0.1) continue; const y = HORIZON - 0.05 - g.y * 0.6; c.strokeStyle = g.x > -1.6 && g.x < 1.6 ? '#ffe2a6' : '#f39a78'; c.lineWidth = 0.006 + g.y * 0.012; c.beginPath(); c.moveTo(g.x - g.w * a, -y); c.lineTo(g.x + g.w * a, -y); c.stroke(); }
    // onlookers stand behind the grass on the bank
    cam.world(c, 0.94);
    for (const o of CROWD) {
      const on = (this.react.get(o.n) ?? 0) > 0, n = `${o.n}_${on ? 'b' : 'a'}`, e = this.art.entry(n), p = this.pop.get(o.n) ?? 0, br = Math.sin(this.t * 1.7 + o.x * 3) * 0.006, sc = 0.6;
      const rage = on && o.n === 'balarama' ? Math.sin(this.t * 26) * 0.008 : 0;
      c.save(); c.translate(o.x + rage, -(LIP - 0.06)); c.scale((o.flip ? -1 : 1) * sc * (1 + p * 0.06 - br), sc * (1 - p * 0.08 + br)); c.drawImage(this.art.pic(n), -e.w * e.ax, -e.h, e.w, e.h);
      // evening haze keeps them behind the duel
      c.globalAlpha = 0.3; c.drawImage(this.art.tint(n, '#f3a27f'), -e.w * e.ax, -e.h, e.w, e.h); c.restore();
    }
    const near = this.art.pic('near'), e = this.art.entry('near'), w = 13.4, h = w * e.h, lip = e.ax * h;
    cam.world(c); c.drawImage(near, -w / 2, -LIP - lip, w, h);
  }
  front(c: CanvasRenderingContext2D, cam: Camera): void {
    cam.world(c, 1.25); const sway = Math.sin(this.t * 0.9) * 0.018;
    for (const [n, x] of [['reedL', -8.1], ['reedR', 8.1]] as const) { const e = this.art.entry(n), h = 2.1; c.save(); c.translate(x, 0.95); c.transform(1, 0, sway, 1, 0, 0); c.drawImage(this.art.pic(n), (-e.w * h) / 2, -h, e.w * h, h); c.restore(); }
  }
}
