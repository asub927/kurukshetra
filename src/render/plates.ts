/**
 * Code-built story drawings. Fight key art stays the model sheet; derived
 * plates and authored plates are painted into offscreen canvases once and
 * cached. No new image files are shipped.
 */
import type { Art, Pic } from './art.ts';
import {
  HEADS, NEW_PLATES, SUPPORT_PLATES, type CastWho, type StoryHead, type StoryPlate,
} from './cast.ts';
import { Puppet } from './puppet.ts';
import { STAND, SUPPORT, type SupportSpec } from './story-poses.ts';

type C = CanvasRenderingContext2D;
export interface BuiltPlate {
  id: string; who: CastWho; pic: Pic;
  w: number; h: number; ax: number; base: number;
  mouth: [number, number]; shadow: [number, number];
}
interface Pt { x: number; y: number }

const RES = 1, INK = '#160e10', TAU = Math.PI * 2;
const P = (x: number, y: number): Pt => ({ x, y });
const SUPPORT_RES = 420, SUPPORT_W = 3.2, SUPPORT_H = 2.6;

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
function erase(c: C, draw: (q: CanvasPath) => void): void {
  c.save(); c.globalCompositeOperation = 'destination-out'; c.fillStyle = '#000'; c.beginPath(); draw(c); c.fill(); c.restore();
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

// ---------- Bhima, standing without the mace
const B_CALM_W = 654, B_CALM_H = 936, B_ROAR_W = 965, B_ROAR_H = 911;

function eraseCalmMace(c: C): void {
  erase(c, (q) => {
    q.moveTo(430, 556); q.lineTo(472, 545); q.lineTo(574, 694); q.lineTo(528, 724); q.closePath();
    q.arc(560, 800, 104, 0, TAU);
    q.rect(510, 860, 130, 75);
  });
}
function eraseRoarMace(c: C): void {
  // bhima_roar 965x911: mace head on the viewer's left, handle through the fist.
  erase(c, (q) => { q.rect(0, 250, 265, 250); q.rect(336, 340, 114, 100); });
}
/** Calm Bhima's face, repainted with one of a few held expressions. */
function bhimaFace(c: C, kind: 'calm' | 'angry' | 'worry' | 'shock' | 'shame'): void {
  const ex = 327, ey = 97, mx = 361, my = 135;
  c.save();
  if (kind === 'shock') {
    const wash = c.createRadialGradient(ex, ey, 4, ex, ey, 25);
    wash.addColorStop(0, '#d39b6b'); wash.addColorStop(0.62, '#cb9060'); wash.addColorStop(1, 'rgba(203,144,96,0)');
    c.fillStyle = wash; c.beginPath(); c.ellipse(ex, ey, 24, 15, -0.06, 0, TAU); c.fill();
    c.beginPath(); c.ellipse(ex + 3, ey + 2, 9.2, 5.8, -0.05, 0, TAU); c.fillStyle = '#f6eedc'; c.fill();
    c.strokeStyle = '#1a110e'; c.lineWidth = 1.9; c.stroke();
    c.beginPath(); c.arc(ex + 8, ey + 1.5, 3.0, 0, TAU); c.fillStyle = '#1a110e'; c.fill();
    c.beginPath(); c.arc(ex + 8.8, ey + 0.7, 0.9, 0, TAU); c.fillStyle = '#fff'; c.fill();
    curveStroke(c, [P(305, 90), P(315, 82), P(327, 80), P(340, 86)], '#1a110e', 2.7);
    curveStroke(c, [P(313, 105), P(323, 107.5), P(333, 104)], '#8e5136', 1.2);
    const mg = c.createRadialGradient(mx, my, 3, mx, my, 19);
    mg.addColorStop(0, '#d49c6b'); mg.addColorStop(0.6, '#ce9564'); mg.addColorStop(1, 'rgba(206,149,100,0)');
    c.fillStyle = mg; c.beginPath(); c.ellipse(mx, my, 19, 15, 0, 0, TAU); c.fill();
    c.beginPath(); c.moveTo(mx - 8, my - 6); c.quadraticCurveTo(mx, my - 9, mx + 8, my - 5); c.quadraticCurveTo(mx + 11, my + 2, mx + 7, my + 11); c.quadraticCurveTo(mx, my + 17, mx - 7, my + 11); c.quadraticCurveTo(mx - 11, my + 3, mx - 8, my - 6); c.closePath();
    c.fillStyle = '#341014'; c.fill(); c.strokeStyle = '#1a110e'; c.lineWidth = 2.2; c.stroke();
    c.save(); c.clip(); c.fillStyle = '#f6e7cb'; c.fillRect(mx - 13, my - 9, 27, 4.4); c.fillStyle = '#a54444'; c.beginPath(); c.ellipse(mx, my + 12, 6, 4, 0, 0, TAU); c.fill(); c.restore();
  } else if (kind === 'angry') {
    curveStroke(c, [P(306, 86), P(318, 92), P(334, 96), P(343, 95)], '#1a110e', 4.2);
    curveStroke(c, [P(341, 98), P(351, 90), P(361, 87)], '#1a110e', 3.4);
    curveStroke(c, [P(346, 137), P(358, 139), P(372, 136)], '#1a110e', 2.4);
    curveStroke(c, [P(350, 143), P(359, 140), P(368, 142)], '#8a4a34', 1.2);
  } else if (kind === 'worry') {
    curveStroke(c, [P(307, 91), P(318, 88), P(331, 92), P(340, 96)], '#1a110e', 3.2);
    curveStroke(c, [P(345, 137), P(358, 133), P(372, 136)], '#1a110e', 2.1);
  } else if (kind === 'shame') {
    const wash = c.createRadialGradient(ex, ey, 2, ex, ey, 19);
    wash.addColorStop(0, '#d39b6b'); wash.addColorStop(0.65, '#cb9060'); wash.addColorStop(1, 'rgba(203,144,96,0)');
    c.fillStyle = wash; c.beginPath(); c.ellipse(ex, ey, 19, 11, -0.06, 0, TAU); c.fill();
    curveStroke(c, [P(315, 99), P(327, 103), P(339, 99)], '#1a110e', 2.3);
    curveStroke(c, [P(348, 138), P(360, 134), P(372, 137)], '#1a110e', 2.1);
  }
  c.restore();
}
function drawBhimaStand(c: C, art: Art, kind: 'calm' | 'angry' | 'worry' | 'shock' | 'shame'): void {
  drawSized(c, art, 'bhima_calm', B_CALM_W, B_CALM_H, 0, 0);
  eraseCalmMace(c);
  bhimaFace(c, kind);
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
/** A held, drawn mouth over a fight face, keyed to that drawing's own pixels. */
function drawTalkMouth(c: C, x: number, y: number, w: number, level: 1 | 2): void {
  const h = w * (level === 1 ? 0.24 : 0.56);
  c.save();
  const g = c.createRadialGradient(x, y, 2, x, y, w * 0.85);
  g.addColorStop(0, '#d49a69'); g.addColorStop(0.66, '#cd9462'); g.addColorStop(1, 'rgba(205,148,98,0)');
  c.fillStyle = g; c.beginPath(); c.ellipse(x, y, w * 0.86, w * 0.43, 0, 0, TAU); c.fill();
  c.beginPath(); c.moveTo(x - w * 0.48, y - h * 0.3); c.quadraticCurveTo(x, y - h * 0.55, x + w * 0.44, y - h * 0.28);
  c.quadraticCurveTo(x + w * 0.42, y + h * 0.72, x, y + h); c.quadraticCurveTo(x - w * 0.42, y + h * 0.7, x - w * 0.48, y - h * 0.3); c.closePath();
  c.fillStyle = '#361014'; c.fill(); c.strokeStyle = '#1a110e'; c.lineWidth = Math.max(1.4, w * 0.075); c.lineJoin = 'round'; c.stroke();
  if (level === 2) { c.save(); c.clip(); c.fillStyle = '#f5e4c8'; c.fillRect(x - w * 0.45, y - h * 0.4, w * 0.9, h * 0.28); c.fillStyle = '#a54444'; c.beginPath(); c.ellipse(x, y + h * 0.72, w * 0.26, h * 0.3, 0, 0, TAU); c.fill(); c.restore(); }
  c.restore();
}
function drawProppedRage(c: C): void {
  // dury_propped 929x606: the eye sits around (262,134), mouth under the moustache at (290,175)
  c.save();
  curveStroke(c, [P(239, 128), P(253, 120), P(270, 124), P(282, 135)], '#1a110e', 2.8);
  curveStroke(c, [P(277, 122), P(281, 128), P(283, 135)], '#1a110e', 1.5);
  drawTalkMouth(c, 290, 176, 26, 2);
  c.restore();
}
function drawDurySmile(c: C): void {
  // Closed eyes and a quiet smile turn the propped face toward peace.
  c.save();
  const ex = 261, ey = 133;
  const pg = c.createRadialGradient(ex, ey, 2, ex, ey, 18);
  pg.addColorStop(0, '#d49e6c'); pg.addColorStop(0.65, '#cf9866'); pg.addColorStop(1, 'rgba(207,152,102,0)');
  c.fillStyle = pg; c.beginPath(); c.ellipse(ex, ey, 17, 9, -0.18, 0, TAU); c.fill();
  curveStroke(c, [P(ex - 10, ey + 1), P(ex, ey + 4), P(ex + 11, ey - 1)], '#1a110e', 2.0);
  const mx = 290, my = 176;
  const mg = c.createRadialGradient(mx, my, 2, mx, my, 15);
  mg.addColorStop(0, '#d49b69'); mg.addColorStop(0.65, '#ce9563'); mg.addColorStop(1, 'rgba(206,149,100,0)');
  c.fillStyle = mg; c.beginPath(); c.ellipse(mx, my, 15, 9, 0, 0, TAU); c.fill();
  curveStroke(c, [P(mx - 10, my - 1), P(mx, my + 4), P(mx + 11, my - 2)], '#1a110e', 1.9);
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

// ---------- support cast, baked once from their single-piece rigs
function bakeSupport(art: Art, spec: SupportSpec, mouth: number | null): HTMLCanvasElement {
  const [cv, c] = makeCanvas(SUPPORT_W, SUPPORT_H, SUPPORT_RES);
  const p = new Puppet(art, spec.who, spec.seed ?? 1);
  if (spec.held) p.held = spec.held;
  if (spec.grip !== undefined) p.grip = spec.grip;
  p.farFront = true; p.still = true; p.breath = 1;
  p.set({ ...STAND[spec.who], ...spec.pose });
  p.feel(spec.look, true);
  p.eyes(0.35, 0.08);
  p.setMouth(mouth);
  p.snap();
  // makeCanvas already scales logical metres by SUPPORT_RES.
  c.save(); c.translate(SUPPORT_W * 0.5, SUPPORT_H);
  p.draw(c);
  c.restore();
  return cv;
}

/** Which source drawings can carry pre-drawn talking mouths, and where those mouths sit. */
const TALK_BASE: Record<string, { x: number; y: number; w: number }> = {
  dury_proud: { x: 320, y: 193, w: 38 },
  dury_calm: { x: 332, y: 161, w: 21 },
  dury_i3_propped: { x: 290, y: 176, w: 24 },
  dury_i3_rage: { x: 290, y: 176, w: 26 },
  dury_smile: { x: 290, y: 176, w: 23 },
};

// ---------- built plates and heads
export class PlateBuilder {
  private static shared = new WeakMap<Art, Map<string, BuiltPlate>>();
  private art: Art; private built: Map<string, BuiltPlate>;
  constructor(art: Art) {
    this.art = art;
    let m = PlateBuilder.shared.get(art); if (!m) { m = new Map(); PlateBuilder.shared.set(art, m); } this.built = m;
  }

  get(id: string): BuiltPlate {
    const hit = this.built.get(id); if (hit) return hit;
    const p = this.build(id); this.built.set(id, p); return p;
  }
  private meta(id: string): StoryPlate | StoryHead {
    const n = NEW_PLATES.find((q) => q.id === id); if (n) return n;
    const s = SUPPORT_PLATES.find((q) => q.id === id); if (s) return s;
    const h = HEADS.find((q) => q.id === id); if (h) return h;
    throw new Error(`unknown story plate ${id}`);
  }
  private finish(id: string, cv: HTMLCanvasElement, m: StoryPlate | StoryHead): BuiltPlate {
    return { id, who: m.who, pic: cv, w: m.w, h: m.h, ax: m.ax, base: m.base, mouth: m.mouth, shadow: 'shadow' in m && m.shadow ? m.shadow : [0.5, 0.075] };
  }
  private build(id: string): BuiltPlate {
    const m = this.meta(id);
    if ('kind' in m && m.kind === 'support') {
      const spec = SUPPORT[id]!;
      return this.finish(id, bakeSupport(this.art, spec, 0), m);
    }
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
      case 'bhima_stand': { const [cv, c] = makeCanvas(B_CALM_W, B_CALM_H); drawBhimaStand(c, art, 'calm'); return cv; }
      case 'bhima_stand_angry': { const [cv, c] = makeCanvas(B_CALM_W, B_CALM_H); drawBhimaStand(c, art, 'angry'); return cv; }
      case 'bhima_stand_worry': { const [cv, c] = makeCanvas(B_CALM_W, B_CALM_H); drawBhimaStand(c, art, 'worry'); return cv; }
      case 'bhima_stand_shock': { const [cv, c] = makeCanvas(B_CALM_W, B_CALM_H); drawBhimaStand(c, art, 'shock'); return cv; }
      case 'bhima_stand_shame': { const [cv, c] = makeCanvas(B_CALM_W, B_CALM_H); drawBhimaStand(c, art, 'shame'); return cv; }
      case 'bhima_roar_nomace': { const [cv, c] = makeCanvas(B_ROAR_W, B_ROAR_H); drawSized(c, art, 'bhima_roar', B_ROAR_W, B_ROAR_H, 0, 0); eraseRoarMace(c); return cv; }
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
      case 'dury_smile': { const [cv, c] = makeCanvas(929, 606); drawSized(c, art, 'dury_propped', 929, 606, 0, 0); drawDurySmile(c); return cv; }
      default: throw new Error(`no builder for ${id}`);
    }
  }

  /** A fight drawing used straight from the atlas. */
  reuse(id: string): BuiltPlate {
    const hit = this.built.get(id); if (hit) return hit;
    if (!this.art.has(id)) throw new Error(`missing fight plate ${id}`);
    const e = this.art.entry(id), pic = this.art.pic(id);
    const low = id.endsWith('_down') || id.endsWith('_propped') || id.endsWith('_flung');
    const p: BuiltPlate = { id, who: id.startsWith('bhima') ? 'bhima' : id.startsWith('dury') ? 'dury' : supportWhoFrom(id), pic, w: e.w, h: e.h, ax: e.ax, base: 0, mouth: [0.3, 0.25], shadow: low ? [0.88, 0.075] : [0.48, 0.07] };
    this.built.set(id, p); return p;
  }
  /** Any plate id from the registry, whether authored or reused. */
  any(id: string): BuiltPlate {
    if (NEW_PLATES.some((p) => p.id === id) || SUPPORT_PLATES.some((p) => p.id === id) || HEADS.some((h) => h.id === id)) return this.get(id);
    return this.reuse(id);
  }
  /** A speaking variant (`1` small, `2` wide) where the plate has one, else the base plate. */
  talk(id: string, level: 0 | 1 | 2 = 0): BuiltPlate {
    if (!level) return this.any(id);
    const key = `${id}#${level}`;
    const hit = this.built.get(key); if (hit) return hit;
    const base = this.any(id);
    const spec = SUPPORT[id];
    if (spec?.speech) {
      const m = this.meta(id);
      const p = this.finish(key, bakeSupport(this.art, spec, level === 1 ? 0.32 : 0.78), m);
      this.built.set(key, p); return p;
    }
    const mouth = TALK_BASE[id];
    if (!mouth) return base;
    const [cv, c] = makeCanvas(base.pic.width, base.pic.height);
    c.drawImage(base.pic, 0, 0);
    drawTalkMouth(c, mouth.x, mouth.y, mouth.w, level);
    const p: BuiltPlate = { ...base, id: key, pic: cv };
    this.built.set(key, p); return p;
  }
}

function supportWhoFrom(id: string): CastWho {
  if (id.startsWith('krishna')) return 'krishna';
  if (id.startsWith('arjuna')) return 'arjuna';
  if (id.startsWith('yudhi')) return 'yudhishthira';
  return 'balarama';
}
