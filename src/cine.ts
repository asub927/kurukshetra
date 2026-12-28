import type { Line, Sound } from './audio/sound.ts';
import type { Art, PanelId } from './render/art.ts';

type C = CanvasRenderingContext2D;
/** Framing inside a drawing: centre as shares of its width and height, and how far in. */
type View = [x: number, y: number, zoom: number];
interface Shot { p: PanelId; t: number; from: View; to: View }
interface Cue { t: number; line?: Line; text?: string; who?: string; hit?: number; conch?: number; thud?: number; hush?: boolean }
export type CineKind = 'intro' | 'bhima' | 'dury';

const SCENES: Record<CineKind, { len: number; shots: Shot[]; cues: Cue[] }> = {
  intro: {
    len: 14.5,
    shots: [{ p: 'lake', t: 0, from: [0.5, 0.52, 1], to: [0.52, 0.42, 1.42] }, { p: 'vow', t: 7.45, from: [0.52, 0.5, 1.02], to: [0.5, 0.42, 1.28] }, { p: 'hall', t: 10.3, from: [0.5, 0.36, 1.5], to: [0.5, 0.5, 1.02] }],
    cues: [{ t: 0.1, conch: 3 }, { t: 0.4, line: 'intro1', text: 'On the eighteenth day, the armies are gone. One king is left, risen from the waters of the lake.' }, { t: 7.45, thud: 0.8 }, { t: 7.6, line: 'intro2', text: 'Bhima has come to keep a vow. To break the thigh that Duryodhana once bared to Draupadi.' }],
  },
  bhima: {
    len: 19.4,
    shots: [{ p: 'signal', t: 0, from: [0.5, 0.5, 1], to: [0.7, 0.62, 1.45] }, { p: 'blow', t: 4.6, from: [0.54, 0.55, 1.7], to: [0.5, 0.5, 1.02] }, { p: 'fallen', t: 7.2, from: [0.42, 0.62, 1.35], to: [0.5, 0.5, 1.02] }, { p: 'balarama', t: 11.1, from: [0.36, 0.28, 1.9], to: [0.36, 0.34, 1.7] }, { p: 'balarama', t: 14.5, from: [0.42, 0.42, 1.3], to: [0.5, 0.5, 1.02] }],
    cues: [{ t: 0.15, line: 'signal', text: 'Arjuna strikes his own thigh. Bhima remembers.' }, { t: 1.0, thud: 0.3 }, { t: 4.4, hush: true }, { t: 4.68, hit: 1.6 }, { t: 7.2, thud: 1.3 }, { t: 7.4, line: 'broken', text: 'The vow is kept. The law is broken.' }, { t: 11.0, hush: true }, { t: 11.15, thud: 0.7 }, { t: 11.3, line: 'balarama', text: '“No limb below the navel should be struck!”', who: 'Balarama' }, { t: 14.7, line: 'held', text: 'Balarama takes up his plough. Krishna holds him back.' }],
  },
  dury: {
    len: 9.6,
    shots: [{ p: 'title', t: 0, from: [0.86, 0.34, 2.1], to: [0.84, 0.3, 2.5] }, { p: 'whatif', t: 2.0, from: [0.7, 0.4, 1.6], to: [0.5, 0.5, 1.02] }],
    cues: [{ t: 0.05, conch: 1.6 }, { t: 2.0, hit: 1.6 }, { t: 2.9, line: 'whatif', text: 'The tale could have turned here. The king stands, and the vow dies with the son of the Wind.' }],
  },
};
const ease = (u: number) => { const v = Math.max(0, Math.min(1, u)); return v * v * (3 - 2 * v); }, quick = (u: number) => 1 - (1 - Math.max(0, Math.min(1, u))) ** 4;

/** Full-screen story pages: drawn panels that slide in over each other while the camera drifts across them. */
export class Cine {
  t = 0; done = false; readonly kind: CineKind; private art: Art; private sound: Sound; private caption: (s: string, who?: string) => void; private next = 0; private flash = 0; private shake = 0; private still: boolean;
  constructor(kind: CineKind, art: Art, sound: Sound, caption: (s: string, who?: string) => void, still: boolean) { this.kind = kind; this.art = art; this.sound = sound; this.caption = caption; this.still = still; }
  end(): void { this.caption(''); this.sound.hush(); this.done = true; }
  update(dt: number): void {
    this.t += dt; this.flash = Math.max(0, this.flash - dt * 4.5); this.shake = Math.max(0, this.shake - dt * 2.4); const { cues, len } = SCENES[this.kind];
    for (let c = cues[this.next]; c && this.t >= c.t; c = cues[++this.next]) { if (c.hush) this.caption(''); if (c.line) { this.sound.say(c.line); this.caption(c.text ?? '', c.who); } if (c.conch) this.sound.conch(c.conch, 0.28); if (c.thud) this.sound.thud(c.thud); if (c.hit) { this.sound.hit(c.hit, true); this.sound.clang(1); this.sound.rumble(); this.flash = 1; this.shake = 1; } }
    if (this.t >= len) this.end();
  }
  draw(c: C, w: number, h: number): void {
    const { shots, len } = SCENES[this.kind]; let i = 0; while (i + 1 < shots.length && this.t >= shots[i + 1]!.t) i++;
    const s = shots[i]!, end = shots[i + 1]?.t ?? len, slide = i && !this.still ? quick((this.t - s.t) / 0.42) : 1, same = i > 0 && shots[i - 1]!.p === s.p;
    c.setTransform(1, 0, 0, 1, 0, 0); c.fillStyle = '#f7ead0'; c.fillRect(0, 0, w, h);
    if (slide < 1 && !same) this.panel(c, w, h, shots[i - 1]!, 1, -w * slide * 1.02); this.panel(c, w, h, s, (this.t - s.t) / (end - s.t), same ? 0 : w * (1 - slide) * 1.02);
    if (this.flash > 0 && !this.still) { c.globalAlpha = this.flash * 0.9; c.fillStyle = '#fff6d0'; c.fillRect(0, 0, w, h); c.globalAlpha = 1; }
  }
  private panel(c: C, w: number, h: number, s: Shot, u: number, ox: number): void {
    const g = Math.round(Math.min(w, h) * 0.022), lw = Math.max(3, Math.round(Math.min(w, h) * 0.006)), tall = w / h < 1.1, pw = w - g * 2, ph = tall ? Math.min(h - g * 2, pw * 1.35) : h - g * 2, x = g + ox, y = (h - ph) / 2, img = this.art.maybe(`p_${s.p}`);
    c.save(); c.beginPath(); c.rect(x, y, pw, ph); c.fillStyle = '#4a1418'; c.fill(); c.clip();
    if (img) { const e = ease(u), v = s.from.map((a, i) => a + (s.to[i]! - a) * e) as View, k = Math.max(pw / img.width, ph / img.height) * v[2], iw = img.width * k, ih = img.height * k, q = this.still ? 0 : this.shake ** 2 * h * 0.02; const px = Math.min(x, Math.max(x + pw - iw, x + pw / 2 - iw * v[0])), py = Math.min(y, Math.max(y + ph - ih, y + ph / 2 - ih * v[1])); c.drawImage(img, px + Math.sin(this.t * 71) * q, py + Math.cos(this.t * 83) * q, iw, ih); }
    c.restore(); c.strokeStyle = '#160e10'; c.lineWidth = lw; c.strokeRect(x, y, pw, ph);
  }
}
