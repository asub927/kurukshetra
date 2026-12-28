import type { Art } from './art.ts';
import { EDGE, type Camera } from './camera.ts';
import { Crowd } from './crowd.ts';

const LIP = 0.72, HORIZON = 1.42;
/** Two real places from the Shalya Parva: the lake where the king hid, and the ground where he fought. */
export type Place = 'lake' | 'sama';

/** The ground, back to front: sky and distance, onlookers, near earth, reeds. */
export class Stage {
  place: Place = 'sama'; /** 0 evening, 1 the clear blue of the last verse */ blue = 0; /** storm over the field */ dark = 0; readonly crowd: Crowd | null;
  private art: Art; private t = 0;
  private glints = Array.from({ length: 26 }, (_, i) => ({ x: ((i * 0.618) % 1) * 11 - 5.5, y: ((i * 0.377) % 1) ** 1.4, p: i * 1.7, w: 0.12 + ((i * 0.23) % 1) * 0.35 }));
  constructor(art: Art, watched = true) { this.art = art; this.crowd = watched ? new Crowd(art) : null; }
  update(dt: number): void { this.t += dt; }

  /** `mid` draws between the distance and the near ground. */
  back(c: CanvasRenderingContext2D, cam: Camera, mid?: () => void): void {
    const lake = this.place === 'lake', far = this.art.pic(lake ? 'far' : 'sama'), hor = lake ? 0.605 : 0.565, D = 0.22;
    // the sky layer must always cover the screen, whatever the zoom
    const yh = cam.h / 2 + (cam.y - HORIZON) * cam.s, base = cam.h / 3.25, k = Math.sqrt(Math.max(0.2, cam.s / base));
    const lipY = cam.h / 2 + (cam.y - LIP) * cam.s, travel = 2 * D * Math.max(Math.abs(cam.x), EDGE - cam.w / cam.s / 2) * cam.s + 24;
    const H = Math.max(Math.max((yh + 30) / hor, (lipY - yh + 60) / (1 - hor)) * (0.96 + 0.06 * k), ((cam.w + travel) * far.height) / far.width), W = (H * far.width) / far.height;
    c.setTransform(1, 0, 0, 1, 0, 0); c.drawImage(far, cam.w / 2 - W / 2 - cam.x * cam.s * D, yh - H * hor, W, H);
    c.fillStyle = 'rgba(255,226,190,.16)'; c.fillRect(0, 0, cam.w, cam.h);
    if (this.blue > 0) { const g = c.createLinearGradient(0, 0, 0, yh); g.addColorStop(0, '#2f6fd0'); g.addColorStop(0.75, '#7db8ee'); g.addColorStop(1, 'rgba(190,220,240,.25)'); c.globalAlpha = this.blue; c.globalCompositeOperation = 'color'; c.fillStyle = g; c.fillRect(0, 0, cam.w, yh); c.globalAlpha = this.blue * 0.42; c.globalCompositeOperation = 'source-over'; c.fillRect(0, 0, cam.w, yh); c.globalAlpha = 1; }
    if (this.dark > 0) { c.fillStyle = `rgba(38,14,44,${0.62 * this.dark})`; c.fillRect(0, 0, cam.w, cam.h); }
    // light moving on the water
    cam.world(c, 0.5); c.lineCap = 'round';
    if (lake) for (const g of this.glints) { const a = Math.sin(this.t * 1.3 + g.p); if (a < 0.1) continue; const y = HORIZON - 0.05 - g.y * 0.6; c.strokeStyle = g.x > -1.6 && g.x < 1.6 ? '#ffe2a6' : '#f39a78'; c.lineWidth = 0.006 + g.y * 0.012; c.beginPath(); c.moveTo(g.x - g.w * a, -y); c.lineTo(g.x + g.w * a, -y); c.stroke(); }
    mid?.();
    if (this.crowd) { cam.world(c, 0.94); this.crowd.draw(c, LIP - 0.06, 0.6); }
    const near = this.art.pic('near'), e = this.art.entry('near'), w = 13.4, h = w * e.h, lip = e.ax * h;
    cam.world(c); c.drawImage(near, -w / 2, -LIP - lip, w, h);
    // tall screens see past the drawing, so its last soil colour carries on, blended in over the bottom of it
    const end = -LIP - lip + h, soil = c.createLinearGradient(0, end - 0.9, 0, end - 0.02); soil.addColorStop(0, '#be654d00'); soil.addColorStop(1, '#be654d'); c.fillStyle = soil; c.fillRect(-w, end - 0.9, w * 2, 9);
    if (this.dark > 0) { c.fillStyle = `rgba(38,14,44,${0.4 * this.dark})`; c.fillRect(-w, -LIP + 0.02, w * 2, h + 8); }
  }
  front(c: CanvasRenderingContext2D, cam: Camera): void {
    cam.world(c, 1.25); const sway = Math.sin(this.t * 0.9) * 0.018;
    for (const [n, x] of [['reedL', -8.1], ['reedR', 8.1]] as const) { const e = this.art.entry(n), h = 2.1; c.save(); c.translate(x, 0.95); c.transform(1, 0, sway, 1, 0, 0); c.drawImage(this.art.pic(n), (-e.w * h) / 2, -h, e.w * h, h); c.restore(); }
  }
}
