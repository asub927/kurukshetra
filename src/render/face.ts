/** Faces drawn in code over a blank drawn head: eyes that look, lids, brows and a mouth, all free to move at once. */
type C = CanvasRenderingContext2D;
const INK = '#160e10';

/** Every number eases on its own, so one look melts into the next. */
export interface Look {
  /** 0 shut, 1 open, 1.3 wide */ open: number; /** lower lid pushed up */ squint: number; /** where the eyes point, -1 to 1 */ lx: number; ly: number;
  /** inner end of the brow up (grief) or down (anger) */ inner: number; /** whole brow up or down */ brow: number;
  /** corners of the mouth up or down */ smile: number; /** how far the mouth is open */ mouth: number; /** clenched teeth */ teeth: number; /** wet eyes */ tears: number;
}
export const LOOKS = {
  calm: { open: 0.92, squint: 0, inner: 0, brow: 0, smile: 0.1, mouth: 0, teeth: 0, tears: 0 },
  smile: { open: 0.86, squint: 0.35, inner: 0.1, brow: 0.2, smile: 0.8, mouth: 0, teeth: 0, tears: 0 },
  stern: { open: 0.8, squint: 0.3, inner: -0.6, brow: -0.25, smile: -0.35, mouth: 0, teeth: 0, tears: 0 },
  angry: { open: 1.05, squint: 0.35, inner: -1, brow: -0.35, smile: -0.7, mouth: 0.25, teeth: 1, tears: 0 },
  rage: { open: 1.25, squint: 0.1, inner: -1.15, brow: -0.2, smile: -0.4, mouth: 1, teeth: 0.4, tears: 0 },
  worry: { open: 1, squint: 0, inner: 0.75, brow: 0.2, smile: -0.4, mouth: 0, teeth: 0, tears: 0 },
  grief: { open: 0.55, squint: 0.35, inner: 1.1, brow: 0.1, smile: -0.9, mouth: 0.2, teeth: 0, tears: 1 },
  shock: { open: 1.35, squint: 0, inner: 0.5, brow: 0.8, smile: -0.2, mouth: 0.6, teeth: 0, tears: 0 },
  pain: { open: 0.22, squint: 0.8, inner: -0.5, brow: -0.4, smile: -0.8, mouth: 0.5, teeth: 1, tears: 0 },
  shut: { open: 0, squint: 0, inner: 0.1, brow: 0, smile: 0, mouth: 0, teeth: 0, tears: 0 },
  shame: { open: 0.16, squint: 0.1, inner: 0.55, brow: 0.2, smile: -0.65, mouth: 0, teeth: 0, tears: 0 },
  scorn: { open: 0.7, squint: 0.3, inner: -0.5, brow: 0.25, smile: 0.55, mouth: 0, teeth: 0, tears: 0 },
} as const satisfies Record<string, Omit<Look, 'lx' | 'ly'>>;
export type LookName = keyof typeof LOOKS;
export interface HeadMeta { w: number; h: number; a: [number, number]; eyes: [number, number, number][]; brow: number; mouth: [number, number, number]; tash: number; hair: string; skin: string; lash: number }

/** Drawn in the head's own space: metres from the top left of the head drawing, facing right. */
export function face(c: C, m: HeadMeta, f: Look, t: number): void {
  c.lineCap = 'round'; c.lineJoin = 'round';
  m.eyes.forEach(([ex, ey, w], i) => {
    // the eye further round the head is narrower, so its brow is shorter too
    const far = i === 1, big = m.eyes[0]![2], h = big * 0.62, open = Math.max(0, f.open), up = h * open, low = h * (0.5 - f.squint * 0.42) * Math.min(1, open * 1.6), n = far ? -1 : 1, slant = f.inner * big * 0.1, lw = big * 0.17;
    // n points from the nose outward along the face; outer corner sits a touch higher
    const ox = ex - n * w, ix = ex + n * w, oy = ey - big * 0.1, iy = ey + big * 0.08 - slant * 0.4;
    const lid = () => { c.moveTo(ox, oy); c.quadraticCurveTo(ex - n * w * 0.1, ey - up * 1.75 + (open < 0.12 ? h * 0.75 : 0), ix, iy); };
    if (open > 0.12) {
      c.save(); c.beginPath(); lid(); c.quadraticCurveTo(ex, ey + low * 1.9, ox, oy); c.closePath(); c.fillStyle = '#fffaf0'; c.fill(); c.clip();
      const r = h * 0.74, px = ex + f.lx * w * 0.42 + (far ? 0 : w * 0.06), py = ey - h * 0.1 + f.ly * h * 0.34; c.fillStyle = '#3a1c10'; c.beginPath(); c.arc(px, py, r, 0, 7); c.fill(); c.fillStyle = '#0d0708'; c.beginPath(); c.arc(px, py, r * 0.55, 0, 7); c.fill(); c.fillStyle = '#fff'; c.beginPath(); c.arc(px - r * 0.3, py - r * 0.38, r * 0.27, 0, 7); c.fill();
      if (f.tears > 0.05) { c.globalAlpha = f.tears * 0.8; c.fillStyle = '#d9f1ff'; c.fillRect(ex - w, ey + low * 0.5, w * 2, h * 0.3); c.globalAlpha = 1; }
      // shade under the lid
      c.strokeStyle = 'rgba(60,20,20,.28)'; c.lineWidth = lw * 2; c.beginPath(); lid(); c.stroke(); c.restore();
      c.strokeStyle = INK; c.lineWidth = lw * 0.42; c.beginPath(); c.moveTo(ox + n * w * 0.25, oy + low * 0.75); c.quadraticCurveTo(ex, ey + low * 1.75, ix, iy); c.stroke();
    }
    c.strokeStyle = INK; c.lineWidth = lw * (open < 0.12 ? 0.8 : 1.15); c.beginPath(); lid(); c.stroke();
    if (m.lash || open < 0.12) { c.lineWidth = lw * 0.6; c.beginPath(); c.moveTo(ox, oy); c.lineTo(ox - n * w * 0.24, oy - h * (open < 0.12 ? -0.05 : 0.22)); c.stroke(); }
    if (open > 0.4) { c.strokeStyle = 'rgba(40,14,14,.55)'; c.lineWidth = lw * 0.36; c.beginPath(); c.moveTo(ox + n * w * 0.1, oy - up * 0.75); c.quadraticCurveTo(ex, ey - up * 1.55 - h * 0.18, ix - n * w * 0.3, iy - up * 0.95); c.stroke(); }
    // brow: thick by the nose, thin at the temple
    const by = ey + m.brow - f.brow * big * 0.34, bi = by - f.inner * big * 0.36 + big * 0.08, bo = by + f.inner * big * 0.12 + big * 0.02, x0 = ex + n * w * 1.12, x1 = ex - n * w * 1.32, th = big * (m.lash ? 0.2 : 0.29), arch = by - big * 0.26;
    c.fillStyle = m.hair; c.strokeStyle = m.hair; c.lineWidth = lw * 0.25; c.beginPath(); c.moveTo(x0, bi + th * 0.55); c.quadraticCurveTo(x0 + n * th * 0.35, bi, x0, bi - th * 0.55); c.quadraticCurveTo(ex - n * w * 0.35, arch - th * 0.7, x1, bo); c.quadraticCurveTo(ex - n * w * 0.35, arch + th * 0.75, x0, bi + th * 0.55); c.closePath(); c.fill(); c.stroke();
    // a crease between the brows when angry
    if (!far && f.inner < -0.35) { c.strokeStyle = INK; c.globalAlpha = Math.min(1, (-f.inner - 0.35) * 1.6); c.lineWidth = lw * 0.5; c.beginPath(); c.moveTo(x0 + n * big * 0.2, bi - big * 0.22); c.lineTo(x0 + n * big * 0.14, bi + big * 0.2); c.stroke(); c.globalAlpha = 1; }
    if (f.tears > 0.4) { const u = (t * 0.42 + i * 0.45) % 1, ty = ey + low + u * big * 3; c.globalAlpha = Math.min(1, (1 - u) * 2.5) * f.tears; c.fillStyle = '#cfeeff'; c.strokeStyle = 'rgba(30,50,80,.75)'; c.lineWidth = lw * 0.28; const r = big * 0.15; c.beginPath(); c.moveTo(ex, ty - r * 2.1); c.quadraticCurveTo(ex + r * 1.3, ty, ex, ty + r); c.quadraticCurveTo(ex - r * 1.3, ty, ex, ty - r * 2.1); c.fill(); c.stroke(); c.globalAlpha = 1; }
  });
  const [mx, my] = m.mouth, mw = m.mouth[2] * (m.tash ? 1.25 : 1.4), op = Math.max(0, f.mouth), curve = f.smile * mw * 0.42, half = mw * (1 + f.smile * 0.12 - op * 0.12);
  if (op > 0.06) {
    const d = mw * 1.65 * op, top = () => { c.moveTo(mx - half, my - curve); c.quadraticCurveTo(mx, my - mw * 0.12 + curve * 0.4, mx + half * 0.8, my - curve); };
    c.save(); c.beginPath(); top(); c.quadraticCurveTo(mx + half * 0.55, my + d, mx - half * 0.05, my + d); c.quadraticCurveTo(mx - half * 0.7, my + d, mx - half, my - curve); c.closePath(); c.fillStyle = '#4a0d14'; c.fill(); c.save(); c.clip();
    c.fillStyle = '#b8433f'; c.beginPath(); c.ellipse(mx - half * 0.05, my + d * 1.02, half * 0.6, d * 0.42, 0, 0, 7); c.fill(); c.fillStyle = '#fff8ea'; c.fillRect(mx - half, my - mw * 0.4, half * 2, mw * (0.62 + f.teeth * 0.1)); if (f.teeth > 0.3) { c.globalAlpha = f.teeth; c.fillRect(mx - half, my + d * 0.42, half * 2, d); c.strokeStyle = INK; c.lineWidth = mw * 0.045; for (let i = -3; i < 4; i++) { c.beginPath(); c.moveTo(mx + i * mw * 0.27, my - mw * 0.3); c.lineTo(mx + i * mw * 0.25, my + d); c.stroke(); } c.beginPath(); c.moveTo(mx - half, my + d * 0.42); c.lineTo(mx + half, my + d * 0.4); c.stroke(); c.globalAlpha = 1; }
    c.restore(); c.strokeStyle = INK; c.lineWidth = mw * 0.13; c.stroke(); c.restore();
  } else {
    c.strokeStyle = INK; c.lineWidth = mw * 0.14; c.beginPath(); c.moveTo(mx - half, my - curve); c.quadraticCurveTo(mx, my + curve * 0.75, mx + half * 0.8, my - curve); c.stroke();
    c.lineWidth = mw * 0.075; c.globalAlpha = 0.6; c.beginPath(); c.moveTo(mx - half * 0.4, my + mw * 0.42); c.quadraticCurveTo(mx, my + mw * 0.54, mx + half * 0.35, my + mw * 0.4); c.stroke(); c.globalAlpha = 1;
  }
}
