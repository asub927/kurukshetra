/**
 * Code-built story drawings. Fight key art stays the model sheet; derived
 * plates and authored plates are painted into offscreen canvases once and
 * cached. No new image files are shipped.
 */
import type { Art, Pic } from './art.ts';
import { HEADS, NEW_PLATES, type CastWho, type StoryHead, type StoryPlate } from './cast.ts';

type C = CanvasRenderingContext2D;
export interface BuiltPlate {
  id: string; who: CastWho; pic: Pic;
  w: number; h: number; ax: number; base: number;
  mouth: [number, number]; shadow: [number, number];
}
interface Pt { x: number; y: number }

const RES = 1, INK = '#160e10';
const P = (x: number, y: number): Pt => ({ x, y });

function makeCanvas(w: number, h: number, scale = RES): [HTMLCanvasElement, C] {
  const cv = document.createElement('canvas'); cv.width = Math.max(1, Math.round(w * scale)); cv.height = Math.max(1, Math.round(h * scale));
  const c = cv.getContext('2d')!; c.imageSmoothingQuality = 'high'; c.scale(scale, scale); return [cv, c];
}
/** Draw a fight drawing at its full-resolution size, so edits keyed to it stay aligned on small screens. */
function drawSized(c: C, art: Art, id: string, w: number, h: number, dx = 0, dy = 0): void { c.drawImage(art.pic(id), dx, dy, w, h); }
function curveStroke(c: C, pts: Pt[], colour = INK, lw = 6): void {
  c.save(); c.strokeStyle = colour; c.lineWidth = lw; c.lineJoin = 'round'; c.lineCap = 'round'; c.beginPath(); c.moveTo(pts[0]!.x, pts[0]!.y);
  for (let i = 1; i + 2 < pts.length; i += 3) c.bezierCurveTo(pts[i]!.x, pts[i]!.y, pts[i + 1]!.x, pts[i + 1]!.y, pts[i + 2]!.x, pts[i + 2]!.y);
  c.stroke(); c.restore();
}

// ---------- Bhima, K2: one body, three expressions
const K2_W = 654, K2_H = 720;

function drawK2Body(c: C, art: Art): void {
  drawSized(c, art, 'bhima_calm', K2_W, 936, 0, 0);
}
function drawK2ShockOverlay(c: C): void {
  // Small edits over the calm head: lifted brow, wide eye, open mouth.
  c.save();
  // skin wash over the old eye and brow, keeping the local warm light
  const patch = c.createRadialGradient(313, 97, 4, 313, 97, 24);
  patch.addColorStop(0, '#d39b6b'); patch.addColorStop(0.62, '#cb9060'); patch.addColorStop(1, 'rgba(203,144,96,0)');
  c.fillStyle = patch; c.beginPath(); c.ellipse(313, 97, 25, 15, -0.08, 0, Math.PI * 2); c.fill();
  // wide eye with a small iris and taut lower lid
  c.beginPath(); c.ellipse(317, 101, 9.2, 5.6, -0.05, 0, Math.PI * 2); c.fillStyle = '#f6eedc'; c.fill();
  c.strokeStyle = '#1a110e'; c.lineWidth = 1.8; c.stroke();
  c.beginPath(); c.arc(322, 100.2, 3.0, 0, Math.PI * 2); c.fillStyle = '#1a110e'; c.fill();
  c.beginPath(); c.arc(322.8, 99.4, 0.9, 0, Math.PI * 2); c.fillStyle = '#fff'; c.fill();
  curveStroke(c, [P(294, 92), P(303, 84), P(317, 81), P(331, 87)], '#1a110e', 2.7);
  curveStroke(c, [P(302, 86), P(311, 81), P(322, 81)], '#4b2a1e', 1.2);
  curveStroke(c, [P(307, 108), P(317, 110.5), P(327, 107)], '#8e5136', 1.2);
  // open, gasping mouth shaped by the jaw beneath the moustache
  const mx = 357, my = 141;
  const mg = c.createRadialGradient(mx, my, 3, mx, my, 18);
  mg.addColorStop(0, '#d49c6b'); mg.addColorStop(0.6, '#ce9564'); mg.addColorStop(1, 'rgba(206,149,100,0)');
  c.fillStyle = mg; c.beginPath(); c.ellipse(mx, my, 19, 17, 0, 0, Math.PI * 2); c.fill();
  c.beginPath(); c.moveTo(349, 132); c.quadraticCurveTo(357, 129, 365, 133); c.quadraticCurveTo(368, 140, 364, 149); c.quadraticCurveTo(358, 156, 351, 151); c.quadraticCurveTo(345, 143, 349, 132); c.closePath();
  c.fillStyle = '#341014'; c.fill(); c.strokeStyle = '#1a110e'; c.lineWidth = 2.2; c.lineJoin = 'round'; c.stroke();
  c.save(); c.clip(); c.fillStyle = '#f6e7cb'; c.fillRect(343, 129, 27, 4.4); c.fillStyle = '#a54444'; c.beginPath(); c.ellipse(356, 150, 6, 4, 0, 0, Math.PI * 2); c.fill(); c.restore();
  c.restore();
}

function drawK2RageArt(c: C, art: Art): void {
  // Reframe the fight drawing's own roaring Bhima to the K2 close-up crop so
  // the head and shoulders match the calm drawing's scale.
  c.save(); c.translate(-446, 14); c.scale(1.38, 1.38); drawSized(c, art, 'bhima_roar', 965, 911, 0, 0); c.restore();
}

// ---------- Bhima, W1
function buildBhimaHit(c: C, art: Art): void {
  c.save(); c.translate(334.5, 844); c.rotate(-0.08); drawSized(c, art, 'bhima_face', 790, 824, -274.5, -824); c.restore();
}

// ---------- Duryodhana, lake bed
function drawDuryAwakeEye(c: C): void {
  // the sleeping face has a closed eye arc around (159,119); open it toward the surface
  c.save();
  const pg = c.createRadialGradient(159, 119, 2, 159, 119, 12);
  pg.addColorStop(0, '#d49e6c'); pg.addColorStop(0.65, '#cf9866'); pg.addColorStop(1, 'rgba(207,152,102,0)');
  c.fillStyle = pg; c.beginPath(); c.ellipse(159, 119, 13, 7, -0.2, 0, Math.PI * 2); c.fill();
  c.beginPath(); c.ellipse(160, 118, 8.2, 3.1, -0.2, 0, Math.PI * 2); c.fillStyle = '#f7eedc'; c.fill();
  c.strokeStyle = '#1a110e'; c.lineWidth = 1.4; c.stroke();
  c.beginPath(); c.arc(164.2, 116.8, 2.2, 0, Math.PI * 2); c.fillStyle = '#1a110e'; c.fill();
  c.beginPath(); c.arc(164.8, 116.1, 0.8, 0, Math.PI * 2); c.fillStyle = '#fff'; c.fill();
  curveStroke(c, [P(150, 123), P(157, 124), P(165, 121.5)], '#8f5135', 1.0);
  c.restore();
}
function drawProppedRage(c: C): void {
  // dury_propped 929x606: the eye sits around (265,145), mouth under the moustache at (303,179)
  c.save();
  // press the existing brow down and furrow the centre
  curveStroke(c, [P(241, 129), P(256, 120), P(274, 125), P(286, 137)], '#1a110e', 2.8);
  curveStroke(c, [P(279, 121), P(284, 129), P(285, 136)], '#1a110e', 1.5);
  // open shout below the moustache
  const mx = 303, my = 181;
  const mg = c.createRadialGradient(mx, my, 3, mx, my, 17);
  mg.addColorStop(0, '#d49b69'); mg.addColorStop(0.6, '#ce9563'); mg.addColorStop(1, 'rgba(206,149,100,0)');
  c.fillStyle = mg; c.beginPath(); c.ellipse(mx, my, 17, 16, 0, 0, Math.PI * 2); c.fill();
  c.beginPath(); c.moveTo(295, 171); c.quadraticCurveTo(303, 168, 311, 172); c.quadraticCurveTo(315, 180, 311, 189); c.quadraticCurveTo(304, 197, 297, 191); c.quadraticCurveTo(291, 182, 295, 171); c.closePath();
  c.fillStyle = '#371014'; c.fill(); c.strokeStyle = '#1a110e'; c.lineWidth = 2.2; c.lineJoin = 'round'; c.stroke();
  c.save(); c.clip(); c.fillStyle = '#f6e5c6'; c.fillRect(288, 167, 30, 5); c.fillStyle = '#a84747'; c.beginPath(); c.ellipse(303, 191, 6.5, 4, 0, 0, Math.PI * 2); c.fill(); c.restore();
  c.restore();
}

// full-body reframing for I5: all three plates share one canvas, anchor, and scale
const I5_W = 1200, I5_H = 1500, I5_FOOT = I5_H - 10, I5_TOP = 110;
function drawReframed(c: C, art: Art, id: string): void {
  const p = art.pic(id), sw = p.width, sh = p.height;
  const k = Math.min((I5_FOOT - I5_TOP) / sh, (I5_W - 40) / sw);
  const dw = sw * k, dh = sh * k, dx = (I5_W - dw) / 2, dy = I5_FOOT - dh;
  c.drawImage(p, dx, dy, dw, dh);
}

// I4: the king rises from the lake with the fight drawing's mace-on-shoulder pose
function drawFitted(c: C, art: Art, id: string, W: number, H: number): void {
  const p = art.pic(id), k = Math.min((W - 20) / p.width, (H - 20) / p.height);
  const dw = p.width * k, dh = p.height * k;
  c.drawImage(p, (W - dw) / 2, H - 10 - dh, dw, dh);
}

// ---------- built plates and heads
export class PlateBuilder {
  private art: Art; private built = new Map<string, BuiltPlate>();
  constructor(art: Art) { this.art = art; }

  get(id: string): BuiltPlate {
    const hit = this.built.get(id); if (hit) return hit;
    const p = this.build(id); this.built.set(id, p); return p;
  }
  private meta(id: string): StoryPlate | StoryHead {
    const n = NEW_PLATES.find((q) => q.id === id); if (n) return n;
    const h = HEADS.find((q) => q.id === id); if (h) return h;
    throw new Error(`unknown story plate ${id}`);
  }
  private finish(id: string, cv: HTMLCanvasElement, m: StoryPlate | StoryHead): BuiltPlate {
    return { id, who: m.who, pic: cv, w: m.w, h: m.h, ax: m.ax, base: m.base, mouth: m.mouth, shadow: 'shadow' in m && m.shadow ? m.shadow : [0.5, 0.075] };
  }
  private build(id: string): BuiltPlate {
    const m = this.meta(id);
    const cv = this.paint(id); return this.finish(id, cv, m);
  }
  private paint(id: string): HTMLCanvasElement {
    const art = this.art;
    switch (id) {
      case 'bhima_k2_worry': { const [cv, c] = makeCanvas(K2_W, K2_H); drawK2Body(c, art); return cv; }
      case 'bhima_k2_shock': { const [cv, c] = makeCanvas(K2_W, K2_H); drawK2Body(c, art); drawK2ShockOverlay(c); return cv; }
      case 'bhima_k2_rage': { const [cv, c] = makeCanvas(K2_W, K2_H); drawK2RageArt(c, art); return cv; }
      case 'bhima_k2_shock_head': { const [cv, c] = makeCanvas(K2_W, K2_H); drawK2ShockOverlay(c); return cv; }
      case 'bhima_k2_rage_head': { const [cv, c] = makeCanvas(K2_W, K2_H); drawK2RageArt(c, art); return cv; }
      case 'bhima_w1_hit': { const [cv, c] = makeCanvas(930, 914); buildBhimaHit(c, art); return cv; }
      case 'bhima_w1_fall': { const [cv, c] = makeCanvas(1084, 461); drawSized(c, art, 'bhima_down', 1084, 461, 0, 0); return cv; }
      case 'dury_i1_asleep': { const [cv, c] = makeCanvas(1078, 386); drawSized(c, art, 'dury_down', 1078, 386, 0, 0); return cv; }
      case 'dury_i1_awake': { const [cv, c] = makeCanvas(1078, 386); drawSized(c, art, 'dury_down', 1078, 386, 0, 0); drawDuryAwakeEye(c); return cv; }
      case 'dury_i1_awake_head': { const [cv, c] = makeCanvas(1078, 386); drawDuryAwakeEye(c); return cv; }
      case 'dury_i3_propped': { const [cv, c] = makeCanvas(929, 606); drawSized(c, art, 'dury_propped', 929, 606, 0, 0); return cv; }
      case 'dury_i3_rage': { const [cv, c] = makeCanvas(929, 606); drawSized(c, art, 'dury_propped', 929, 606, 0, 0); drawProppedRage(c); return cv; }
      case 'dury_i3_rage_head': { const [cv, c] = makeCanvas(929, 606); drawProppedRage(c); return cv; }
      case 'dury_i4_break': { const [cv, c] = makeCanvas(860, 880); drawFitted(c, art, 'dury_rising', 860, 880); return cv; }
      case 'dury_i4_stand': { const [cv, c] = makeCanvas(860, 1400); drawFitted(c, art, 'dury_proud', 860, 1400); return cv; }
      case 'dury_i5_shore': { const [cv, c] = makeCanvas(I5_W, I5_H); drawReframed(c, art, 'dury_face'); return cv; }
      case 'dury_i5_fury': { const [cv, c] = makeCanvas(I5_W, I5_H); drawReframed(c, art, 'dury_windO'); return cv; }
      case 'dury_i5_rage': { const [cv, c] = makeCanvas(I5_W, I5_H); drawReframed(c, art, 'dury_roar'); return cv; }
      default: throw new Error(`no builder for ${id}`);
    }
  }

  /** A fight drawing used straight from the atlas. */
  reuse(id: string): BuiltPlate {
    const hit = this.built.get(id); if (hit) return hit;
    if (!this.art.has(id)) throw new Error(`missing fight plate ${id}`);
    const e = this.art.entry(id), pic = this.art.pic(id);
    const low = id.endsWith('_down') || id.endsWith('_propped') || id.endsWith('_flung');
    const p: BuiltPlate = { id, who: id.startsWith('bhima') ? 'bhima' : 'dury', pic, w: e.w, h: e.h, ax: e.ax, base: 0, mouth: [0.3, 0.25], shadow: low ? [0.88, 0.075] : [0.48, 0.07] };
    this.built.set(id, p); return p;
  }
  /** Any plate id from the registry, whether authored or reused. */
  any(id: string): BuiltPlate {
    if (NEW_PLATES.some((p) => p.id === id) || HEADS.some((h) => h.id === id)) return this.get(id);
    return this.reuse(id);
  }
}

