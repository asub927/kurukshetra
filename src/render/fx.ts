type C = CanvasRenderingContext2D;
const INK = '#160e10', R = Math.random;
interface Bit { k: 'shard' | 'drop' | 'puff' | 'clod'; x: number; y: number; vx: number; vy: number; a: number; va: number; s: number; t: number; life: number; col: string }
interface Burst { x: number; y: number; s: number; t: number; life: number; pts: number[]; rot: number; a: string; b: string; word: string }

/** Comic effects: jagged bursts, flat dust, ink lines. Everything has a black outline like the drawings. */
export class Fx {
  private bits: Bit[] = []; private bursts: Burst[] = []; private rings: { x: number; y: number; t: number }[] = [];
  clear(): void { this.bits.length = this.bursts.length = this.rings.length = 0; }
  burst(x: number, y: number, s: number, a = '#ffc928', b = '#fffdf0', word = ''): void { const n = 11 + Math.round(s * 4); this.bursts.push({ x, y, s, t: 0, life: 0.2 + s * 0.12, pts: Array.from({ length: n * 2 }, (_, i) => (i % 2 ? 0.46 + R() * 0.12 : 0.78 + R() * 0.42)), rot: R() * 6, a, b, word }); }
  ring(x: number, y: number): void { this.rings.push({ x, y, t: 0 }); }
  sparks(x: number, y: number, dir: number, n: number, col = '#ffd34d'): void { for (let i = 0; i < n; i++) this.bits.push({ k: 'shard', x, y, vx: dir * (1 + R() * 5) + (R() - 0.5) * 3, vy: (R() - 0.25) * 6, a: R() * 6, va: 0, s: 0.05 + R() * 0.09, t: 0, life: 0.18 + R() * 0.24, col }); }
  blood(x: number, y: number, dir: number, n: number): void { for (let i = 0; i < n; i++) this.bits.push({ k: 'drop', x, y, vx: dir * (0.6 + R() * 3) + (R() - 0.5), vy: 0.6 + R() * 2.8, a: 0, va: 0, s: 0.016 + R() * 0.026, t: 0, life: 0.45 + R() * 0.3, col: '#c4161c' }); }
  /** Water or blood running off someone. */
  drip(x: number, y: number, col: string): void { this.bits.push({ k: 'drop', x, y, vx: (R() - 0.5) * 0.3, vy: 0, a: 0, va: 0, s: 0.01 + R() * 0.01, t: 0, life: 0.55, col }); }
  /** `dir` throws the dust one way, as heels do. */
  dust(x: number, n: number, p: number, dir = 0): void { for (let i = 0; i < n; i++) this.bits.push({ k: 'puff', x: x + (R() - 0.5) * 0.5 * p, y: 0.03, vx: (R() - 0.5) * 2.6 * p + dir * (0.8 + R() * 2.2), vy: 0.2 + R() * 0.7 * p, a: 0, va: 0, s: (0.03 + R() * 0.045) * (0.35 + p * 0.75), t: 0, life: 0.3 + R() * 0.3, col: R() < 0.5 ? '#e8a877' : '#d18a60' }); }
  slam(x: number, p: number): void { this.dust(x, Math.round(14 * p), 1.6 * p); for (let i = 0; i < 9 * p; i++) this.bits.push({ k: 'clod', x: x + (R() - 0.5) * 0.8, y: 0.05, vx: (R() - 0.5) * 4, vy: 1.5 + R() * 3 * p, a: R() * 6, va: (R() - 0.5) * 14, s: 0.02 + R() * 0.04, t: 0, life: 0.7, col: '#8a4632' }); }

  update(dt: number): void {
    for (const b of this.bits) { b.t += dt; b.x += b.vx * dt; b.y += b.vy * dt; b.a += b.va * dt; if (b.k === 'drop' || b.k === 'clod') b.vy -= 11 * dt; else { const d = Math.exp(-dt * (b.k === 'puff' ? 5 : 6)); b.vx *= d; b.vy *= d; } if (b.y < 0.01) { b.y = 0.01; b.vx *= 0.8; } }
    this.bits = this.bits.filter((b) => b.t < b.life); for (const b of this.bursts) b.t += dt; this.bursts = this.bursts.filter((b) => b.t < b.life + (b.word ? 0.35 : 0)); for (const r of this.rings) r.t += dt; this.rings = this.rings.filter((r) => r.t < 0.3);
  }
  /** Dust sits behind the fighters. */
  under(c: C): void { for (const b of this.bits) if (b.k === 'puff') this.puff(c, b); }
  private puff(c: C, b: Bit): void { const u = b.t / b.life, r = b.s * (0.6 + 1.3 * Math.sqrt(u)) * (u > 0.6 ? 1 - (u - 0.6) / 0.42 : 1); if (r <= 0) return; c.beginPath(); for (const [x, y, q] of [[-0.9, 0, 0.62], [0, -0.4, 0.95], [0.95, 0.05, 0.55]] as const) { c.moveTo(b.x + (x + q) * r, -b.y + y * r); c.arc(b.x + x * r, -b.y + y * r, q * r, 0, 7); } c.lineWidth = 0.026; c.strokeStyle = INK; c.stroke(); c.fillStyle = b.col; c.fill(); }
  /** The big burst goes behind the fighters so their faces stay clear; a small spark marks the contact in front. */
  behind(c: C): void { for (const b of this.bursts) this.star(c, b, 1.3, true); }
  private star(c: C, b: Burst, size: number, lines: boolean): void {
      const u = b.t / b.life; if (u < 1) {
        const g = Math.min(1, 0.55 + (b.t / 0.05) * 0.45) * (u > 0.55 ? 1 - (u - 0.55) * 1.1 : 1), hole = u > 0.5 ? (u - 0.5) * 1.8 : 0; c.save(); c.translate(b.x, -b.y); c.rotate(b.rot); c.scale(size, size);
        const star = (k: number) => { c.beginPath(); b.pts.forEach((p, i) => { const a = (i / b.pts.length) * 6.2832; c.lineTo(Math.cos(a) * p * k, Math.sin(a) * p * k); }); c.closePath(); };
        c.lineJoin = 'miter'; c.miterLimit = 3; star(b.s * 0.62 * g); if (hole) { c.moveTo(b.s * 0.3 * hole, 0); c.arc(0, 0, b.s * 0.3 * hole, 0, 6.2832, true); } c.strokeStyle = INK; c.lineWidth = 0.045; c.stroke(); c.fillStyle = b.a; c.fill(); if (!hole) { star(b.s * 0.4 * g); c.fillStyle = b.b; c.fill(); }
        if (lines) { c.strokeStyle = INK; c.lineCap = 'round'; c.lineWidth = 0.022; } for (let i = 0; lines && i < 12; i++) { const a = i * 0.5236 + 0.2, r0 = b.s * (0.72 + u * 0.5 + (i % 3) * 0.06), r1 = r0 + b.s * 0.32 * (1 - u); c.beginPath(); c.moveTo(Math.cos(a) * r0, Math.sin(a) * r0); c.lineTo(Math.cos(a) * r1, Math.sin(a) * r1); c.stroke(); } c.restore();
      }
  }
  /** `top` is the highest a sound word may sit, in metres, so the health bars never cut it. */
  over(c: C, top = 9): void {
    for (const b of this.bursts) {
      this.star(c, b, 0.2 + 0.16 / Math.max(0.5, b.s), false);
      if (b.word) { const v = b.t / (b.life + 0.35), k = v < 0.12 ? 0.6 + (v / 0.12) * 0.55 : 1.15 - Math.min(0.15, (v - 0.12) * 1.2); c.save(); c.globalAlpha = v > 0.8 ? (1 - v) * 5 : 1; c.translate(b.x, -Math.min(top, b.y + 0.62 + v * 0.1)); c.rotate(-0.1); c.scale((k * b.s) / 200, (k * b.s) / 200); c.font = "400 82px 'Rozha One', serif"; c.textAlign = 'center'; c.lineJoin = 'round'; c.lineWidth = 18; c.strokeStyle = INK; c.strokeText(b.word, 0, 0); c.fillStyle = '#ffe14a'; c.fillText(b.word, 0, 0); c.restore(); }
    }
    for (const r of this.rings) { const u = r.t / 0.3; for (const [w, col] of [[0.09, INK], [0.045, '#bdf3ff']] as const) { c.beginPath(); c.arc(r.x, -r.y, 0.18 + u * 0.75, 0, 7); c.lineWidth = w * (1 - u); c.strokeStyle = col; c.stroke(); } }
    c.lineJoin = 'round';
    for (const b of this.bits) {
      if (b.k === 'puff') continue; const u = 1 - b.t / b.life; c.save(); c.translate(b.x, -b.y);
      if (b.k === 'shard') { c.rotate(-Math.atan2(b.vy, b.vx)); const l = b.s * (1 + Math.hypot(b.vx, b.vy) * 0.35), w = b.s * 0.24 * u; c.beginPath(); c.moveTo(l, 0); c.lineTo(0, w); c.lineTo(-l * 0.5, 0); c.lineTo(0, -w); c.closePath(); c.strokeStyle = INK; c.lineWidth = 0.02; c.stroke(); c.fillStyle = b.col; c.fill(); }
      else { c.rotate(b.a); c.beginPath(); if (b.k === 'drop') c.arc(0, 0, b.s, 0, 7); else c.rect(-b.s, -b.s * 0.7, b.s * 2, b.s * 1.4); c.strokeStyle = INK; c.lineWidth = b.k === 'drop' ? 0.01 : 0.018; c.stroke(); c.fillStyle = b.col; c.fill(); }
      c.restore();
    }
  }
}

/** Hand-cut wedges radiating from a point, used for fury moves and the last blow. */
export function rays(c: C, w: number, h: number, x: number, y: number, bg: string, ink: string, t: number, step = 0.05): void {
  c.setTransform(1, 0, 0, 1, 0, 0); c.fillStyle = bg; c.fillRect(0, 0, w, h); const L = Math.hypot(w, h), seed = Math.floor(t / step); c.fillStyle = ink; c.beginPath();
  for (let i = 0; i < 46; i++) { const q = Math.sin(i * 91.7 + seed * 37.1) * 43758.5, r = q - Math.floor(q), a = (i / 46) * 6.2832 + r * 0.1, s = L * (0.2 + r * 0.24), d = 0.008 + r * 0.03; c.moveTo(x + Math.cos(a) * s, y + Math.sin(a) * s); c.lineTo(x + Math.cos(a - d) * L, y + Math.sin(a - d) * L); c.lineTo(x + Math.cos(a + d) * L, y + Math.sin(a + d) * L); c.closePath(); }
  c.fill();
}
