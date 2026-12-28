import type { Fight } from '../sim/fight.ts';
const el = <T extends HTMLElement = HTMLElement>(tag: string, cls = '', html = ''): T => { const e = document.createElement(tag) as T; if (cls) e.className = cls; if (html) e.innerHTML = html; return e; };
export const DEV: Record<string, string> = { bhima: 'भीम', duryodhana: 'दुर्योधन' };

export interface Item { label: string; note?: () => string; act: () => void }
export class Menu {
  readonly root: HTMLElement; private items: Item[]; private b: HTMLButtonElement[] = []; i = 0; private onMove: () => void;
  constructor(root: HTMLElement, items: Item[], onMove: () => void) { this.root = root; this.items = items; this.onMove = onMove; items.forEach((it, i) => { const b = el<HTMLButtonElement>('button'); b.addEventListener('pointerenter', () => this.select(i)); b.addEventListener('click', () => { this.select(i); it.act(); this.draw(); }); root.append(b); this.b.push(b); }); this.draw(); }
  select(i: number): void { i = (i + this.items.length) % this.items.length; if (i !== this.i) { this.i = i; this.onMove(); } this.draw(); }
  draw(): void { this.b.forEach((b, i) => { b.classList.toggle('on', i === this.i); const it = this.items[i]!; b.innerHTML = it.label + (it.note ? `<small>${it.note()}</small>` : ''); }); }
  go(): void { this.items[this.i]!.act(); this.draw(); }
}

export class Hud {
  readonly root: HTMLElement; readonly hud = el('div', 'off'); readonly cap = el('div'); readonly bars = el('div', 'bars'); readonly skip = el<HTMLButtonElement>('button', '', 'Skip'); private shoutEl = el('div'); private clock = el('div'); private s: { hp: HTMLElement; v: HTMLElement; g: HTMLElement; pips: HTMLElement[]; wins: HTMLElement[]; fury: HTMLElement; fi: HTMLElement; ft: HTMLElement; combo: HTMLElement; note: HTMLElement; face: HTMLElement; nm: HTMLElement }[] = []; private last = '';
  constructor(root: HTMLElement) {
    this.root = root; this.hud.id = 'hud'; this.cap.id = 'cap'; this.cap.setAttribute('aria-live', 'polite'); this.shoutEl.id = 'shout'; this.clock.id = 'clock'; this.skip.id = 'skip'; this.skip.hidden = true; this.bars.style.cssText = 'position:absolute;inset:0;overflow:hidden';
    for (const r of ['', ' r']) {
      const a = el('div', 'side' + r, '<div class="face"></div><div class="hp"><i class="g"></i><i class="v"></i></div><div class="nm"></div><div class="pips"><u></u><u></u><u></u><span>Honour</span><div class="wins"><s></s><s></s></div></div>'), f = el('div', 'fury' + r, '<span></span><div><i></i></div>'), c = el('div', 'combo' + r), n = el('div', 'note' + r); this.hud.append(a, f, c, n); const q = (s: string) => a.querySelector<HTMLElement>(s)!;
      this.s.push({ hp: q('.hp'), v: q('.v'), g: q('.g'), pips: [...a.querySelectorAll<HTMLElement>('u')], wins: [...a.querySelectorAll<HTMLElement>('.wins s')], fury: f, fi: f.querySelector('i')!, ft: f.querySelector('span')!, combo: c, note: n, face: q('.face'), nm: q('.nm') });
    }
    this.hud.append(this.clock); root.append(this.bars, this.hud, this.shoutEl, this.cap, this.skip);
  }
  names(g: Fight, faces: Record<string, string>): void { g.p.forEach((f, i) => { const s = this.s[i]!; s.nm.innerHTML = `<b>${f.def.name}</b><em lang="sa">${DEV[f.def.id]}</em>`; s.face.style.backgroundImage = `url(${faces[f.def.id]})`; s.face.style.transform = i ? 'scaleX(-1)' : ''; }); this.last = ''; }
  show(on: boolean): void { this.hud.classList.toggle('off', !on); }
  update(g: Fight): void {
    const k = g.p.map((f) => [f.hp, Math.round(f.ghost), Math.round(f.meter), f.honour, f.wins, f.combo > 0]).join() + Math.ceil(g.time); if (k === this.last) return; this.last = k; this.clock.textContent = String(Math.ceil(g.time));
    g.p.forEach((f, i) => { const s = this.s[i]!; if (!f.combo) s.combo.classList.remove('on'); s.v.style.transform = `scaleX(${f.hp / 1000})`; s.g.style.transform = `scaleX(${f.ghost / 1000})`; s.hp.classList.toggle('low', f.hp < 300); s.pips.forEach((p, j) => p.classList.toggle('x', j >= f.honour)); s.wins.forEach((p, j) => p.classList.toggle('y', j < f.wins)); s.fi.style.transform = `scaleX(${f.meter / 100})`; s.fury.classList.toggle('full', f.meter >= 100); s.ft.textContent = f.meter >= 100 ? f.def.superName : 'Fury'; });
  }
  combo(i: number, n: number, dmg: number): void { const c = this.s[i]!.combo; if (n < 2) { c.classList.remove('on'); return; } c.innerHTML = `<b>${n} hits</b><span>${dmg} damage</span>`; c.classList.add('on'); }
  note(i: number, t: string, bad = false): void { const n = this.s[i]!.note; n.textContent = t; n.classList.remove('on'); void n.offsetWidth; n.classList.toggle('bad', bad); n.classList.add('on'); }
  shout(t: string, sub = '', d = 1.2): void { const s = this.shoutEl; s.innerHTML = t + (sub ? `<small>${sub}</small>` : ''); s.classList.remove('on'); void s.offsetWidth; s.style.setProperty('--d', `${d}s`); s.classList.add('on'); }
  quiet(): void { this.shoutEl.classList.remove('on'); }
  caption(t: string, who = ''): void { this.cap.innerHTML = t ? (who ? `<b>${who}</b>` : '') + t : ''; }
  letterbox(on: boolean): void { this.bars.classList.toggle('on', on); this.skip.hidden = !on; }
}

export function pane(id: string, html: string): HTMLElement { const p = el('div', 'pane', html); p.id = id; p.hidden = true; return p; }
