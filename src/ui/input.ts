import { B } from '../sim/fight.ts';
const P1: Record<string, number> = { KeyA: B.L, KeyD: B.R, KeyW: B.U, KeyS: B.D, KeyJ: B.LIGHT, KeyK: B.HEAVY, KeyL: B.KICK, KeyI: B.GUARD, Space: B.GUARD, KeyU: B.SPECIAL };
const P2: Record<string, number> = { ArrowLeft: B.L, ArrowRight: B.R, ArrowUp: B.U, ArrowDown: B.D, Numpad1: B.LIGHT, Numpad2: B.HEAVY, Numpad3: B.KICK, Numpad0: B.GUARD, Numpad5: B.SPECIAL, Comma: B.LIGHT, Period: B.HEAVY, Slash: B.KICK, ShiftRight: B.GUARD, Quote: B.SPECIAL };

export class Input {
  private keys = new Set<string>(); touch = 0; touchTap = 0; solo = true; onKey: (code: string) => boolean = () => false; onPad: (code: string) => void = () => {}; private padPrev = 0; private stick = [0, 0];
  /** Presses shorter than one frame still count. */ private tapped = new Set<string>();
  constructor() {
    addEventListener('keydown', (e) => { if (e.metaKey || e.ctrlKey || e.altKey) return; const game = e.code in P1 || e.code in P2 || ['Enter', 'Escape'].includes(e.code); if (game) e.preventDefault(); if (!e.repeat) { if (this.onKey(e.code)) return; this.keys.add(e.code); this.tapped.add(e.code); } });
    addEventListener('keyup', (e) => this.keys.delete(e.code)); addEventListener('blur', () => this.clear());
  }
  clear(): void { this.keys.clear(); this.tapped.clear(); this.touch = this.touchTap = 0; }
  private pad(i: number): number {
    const p = navigator.getGamepads?.()[i]; if (!p) return 0; const b = (n: number) => p.buttons[n]?.pressed, ax = p.axes[0] ?? 0, ay = p.axes[1] ?? 0; let m = 0;
    // the stick lets go later than it catches, so a shaky thumb cannot fake a double tap
    const was = this.stick[i]!, now = ax < (was < 0 ? -0.35 : -0.55) ? -1 : ax > (was > 0 ? 0.35 : 0.55) ? 1 : 0; this.stick[i] = now;
    if (b(14) || now < 0) m |= B.L; if (b(15) || now > 0) m |= B.R; if (b(12) || ay < -0.6) m |= B.U; if (b(13) || ay > 0.6) m |= B.D; if (b(2)) m |= B.LIGHT; if (b(3)) m |= B.HEAVY; if (b(0)) m |= B.KICK; if (b(7) || b(5)) m |= B.GUARD; if (b(1)) m |= B.SPECIAL; return m;
  }
  poll(): void { const m = this.pad(0) | this.pad(1), p = navigator.getGamepads?.()[0], d = m & ~this.padPrev; this.padPrev = m; if (d & B.U) this.onPad('ArrowUp'); if (d & B.D) this.onPad('ArrowDown'); if (d & B.L) this.onPad('ArrowLeft'); if (d & B.R) this.onPad('ArrowRight'); if (d & B.KICK) this.onPad('Enter'); if (d & B.SPECIAL) this.onPad('Escape'); void p; }
  masks(): [number, number] {
    let a = this.touch | this.touchTap | this.pad(0), b = this.pad(1); const all = new Set([...this.keys, ...this.tapped]); this.tapped.clear(); this.touchTap = 0;
    for (const k of all) { if (P1[k]) a |= P1[k]!; if (P2[k]) { if (this.solo) a |= P2[k]!; else b |= P2[k]!; } } return [a, b];
  }
}
export function touchPads(root: HTMLElement, input: Input): HTMLElement {
  const w = document.createElement('div'); w.id = 'pads'; const add = (t: string, m: number, s: string) => { const b = document.createElement('button'); b.textContent = t; b.style.cssText = s; b.setAttribute('aria-label', t); const up = () => { input.touch &= ~m; b.classList.remove('h'); }; b.addEventListener('pointerdown', (e) => { e.preventDefault(); b.setPointerCapture(e.pointerId); input.touch |= m; input.touchTap |= m; b.classList.add('h'); }); b.addEventListener('pointerup', up); b.addEventListener('pointercancel', up); w.append(b); };
  // The four arrows act as one pad: slide the thumb between them, or rest between two for a diagonal.
  const dirs: [string, number, string][] = [['◀', B.L, 'left:18px;bottom:88px'], ['▶', B.R, 'left:138px;bottom:88px'], ['▲', B.U, 'left:78px;bottom:142px'], ['▼', B.D, 'left:78px;bottom:46px']], all = B.L | B.R | B.U | B.D, keys = new Map<number, HTMLElement>();
  let thumb = -1; const set = (m: number) => { input.touchTap |= m & ~input.touch; input.touch = (input.touch & ~all) | m; for (const [k, el] of keys) el.classList.toggle('h', !!(m & k)); };
  const aim = (e: PointerEvent) => { const l = keys.get(B.L)!.getBoundingClientRect(), r = keys.get(B.R)!.getBoundingClientRect(), dx = e.clientX - (l.left + r.right) / 2, dy = e.clientY - (l.top + l.bottom) / 2, d = Math.hypot(dx, dy); set(d < 12 ? 0 : (dx < -d * 0.42 ? B.L : dx > d * 0.42 ? B.R : 0) | (dy < -d * 0.42 ? B.U : dy > d * 0.42 ? B.D : 0)); };
  for (const [t, m, s] of dirs) { const b = document.createElement('button'), up = (e: PointerEvent) => { if (e.pointerId === thumb) { thumb = -1; set(0); } }; b.textContent = t; b.style.cssText = s; b.setAttribute('aria-label', { [B.L]: 'Left', [B.R]: 'Right', [B.U]: 'Jump', [B.D]: 'Crouch' }[m]!); keys.set(m, b); b.addEventListener('pointerdown', (e) => { e.preventDefault(); if (thumb >= 0 && thumb !== e.pointerId) keys.forEach((k) => { if (k.hasPointerCapture(thumb)) k.releasePointerCapture(thumb); }); thumb = e.pointerId; b.setPointerCapture(e.pointerId); aim(e); }); b.addEventListener('pointermove', (e) => { if (e.pointerId === thumb) aim(e); }); b.addEventListener('pointerup', up); b.addEventListener('pointercancel', up); w.append(b); }
  add('Light', B.LIGHT, 'right:142px;bottom:52px'); add('Heavy', B.HEAVY, 'right:80px;bottom:52px'); add('Kick', B.KICK, 'right:18px;bottom:76px'); add('Guard', B.GUARD, 'right:112px;bottom:118px'); add('Fury', B.SPECIAL, 'right:46px;bottom:140px'); root.append(w); return w;
}
