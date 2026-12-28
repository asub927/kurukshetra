import { describe, expect, it } from 'vitest';
import { B, Fight, GRAB_HOLD, GRAB_SAFE, MAX_HP, PARRY_REST } from '../src/sim/fight.ts';
import { Bot, LEVELS } from '../src/sim/ai.ts';
import { FEEL, fr, setFeel } from '../src/sim/feel.ts';
import { FIGHTERS } from '../src/sim/moves.ts';

const ready = (gap = 1.3): Fight => { const g = new Fight(); while (g.phase === 'intro') g.step(0, 0); g.p[0].x = -gap / 2; g.p[1].x = gap / 2; g.ev = []; return g; };
const run = (g: Fight, n: number, a = 0, b = 0) => { for (let i = 0; i < n; i++) g.step(a, b); };
const tap = (g: Fight, a: number, b = 0) => { g.step(a, b); g.step(a, b); };

describe('fight', () => {
  it('lands a light hit and starts hit stop', () => { const g = ready(); tap(g, B.LIGHT); run(g, 12); expect(g.p[1].hp).toBeLessThan(MAX_HP); expect(g.ev.some((e) => e.t === 'hit')).toBe(true); });
  it('keeps hit stop between 50 and 100 ms', () => { for (const f of Object.values(FIGHTERS)) for (const m of Object.values(f.moves)) { expect(m.stop).toBeGreaterThanOrEqual(3); expect(m.stop).toBeLessThanOrEqual(6); } });
  it('chains three lights into a knockdown', () => { const g = ready(); for (let i = 0; i < 90; i++) g.step(i % 6 < 3 ? B.LIGHT : 0, 0); expect(g.ev.filter((e) => e.t === 'hit').length).toBeGreaterThanOrEqual(3); expect(['air', 'down', 'rise']).toContain(g.p[1].st); });
  it('buffers an input pressed during recovery', () => { const g = ready(4); tap(g, B.LIGHT); const m = g.p[0].move!; while (g.p[0].st === 'attack' && g.p[0].f < m.startup + m.active + m.recovery - 5) g.step(0, 0); tap(g, B.KICK); run(g, 6); expect(g.p[0].move?.id).toBe('kick'); });
  it('held guard blocks with chip only', () => { const g = ready(); run(g, 20, 0, B.GUARD); g.step(B.LIGHT, B.GUARD); run(g, 12, 0, B.GUARD); expect(g.ev.some((e) => e.t === 'block')).toBe(true); expect(MAX_HP - g.p[1].hp).toBeLessThan(10); });
  it('a guard timed to the blow parries', () => { const g = ready(); tap(g, B.HEAVY); while (g.p[0].f < g.p[0].move!.startup - 3) g.step(0, 0); run(g, 6, 0, B.GUARD); expect(g.ev.some((e) => e.t === 'parry')).toBe(true); expect(g.p[0].st).toBe('parried'); });
  it('the forbidden blow beats a standing guard, costs honour, and fails to a crouching guard', () => {
    const g = ready(); run(g, 20, 0, B.GUARD); g.step(B.D | B.HEAVY, B.GUARD); run(g, 26, 0, B.GUARD); expect(g.p[0].honour).toBe(2); expect(g.p[1].hp).toBeLessThan(MAX_HP - 100);
    const h = ready(); run(h, 20, 0, B.GUARD | B.D); h.step(B.D | B.HEAVY, B.GUARD | B.D); run(h, 26, 0, B.GUARD | B.D); expect(h.ev.some((e) => e.t === 'block')).toBe(true);
  });
  it('dishonour raises damage taken', () => { const a = ready(), b = ready(); b.p[1].honour = 0; for (const g of [a, b]) { tap(g, B.LIGHT); run(g, 12); } expect(b.p[1].hp).toBeLessThan(a.p[1].hp); });
  it('throws beat guard', () => { const g = ready(0.9); run(g, 20, B.GUARD, B.GUARD); g.step(B.GUARD | B.LIGHT, B.GUARD); run(g, 36, B.GUARD, B.GUARD); expect(g.ev.some((e) => e.t === 'throw')).toBe(true); });
  it('the charge needs meter', () => { const g = ready(3); tap(g, B.SPECIAL); expect(g.p[0].st).not.toBe('attack'); g.p[0].meter = 40; run(g, 2); tap(g, B.SPECIAL); expect(g.p[0].move?.id).toBe('rush'); expect(g.p[0].meter).toBe(7); });
  it('launcher allows a juggle', () => { const g = ready(); g.p[0].meter = 50; g.step(B.L | B.HEAVY, 0); while (g.p[1].st !== 'air') g.step(0, 0); run(g, 3); g.step(B.SPECIAL, 0); run(g, 40); expect(g.ev.filter((e) => e.t === 'hit').length).toBeGreaterThanOrEqual(2); });
  it('fighters never overlap or leave the arena', () => { const g = ready(3); const x = new Bot(0, LEVELS.legend, 3), y = new Bot(1, LEVELS.legend, 9); for (let i = 0; i < 6000 && g.phase !== 'over' && g.phase !== 'cine'; i++) { g.step(x.next(g), y.next(g)); for (const f of g.p) { expect(Math.abs(f.x)).toBeLessThanOrEqual(5.41); expect(Number.isFinite(f.y)).toBe(true); } } });
  it('the second round win opens the finisher and down+special takes it', () => { const g = ready(); g.p[0].wins = 1; g.p[1].hp = 5; tap(g, B.LIGHT); run(g, 14); expect(g.phase).toBe('finish'); run(g, 60); tap(g, B.D | B.SPECIAL); run(g, 3); expect(g.phase).toBe('cine'); });
  it('is deterministic', () => { const go = () => { const g = new Fight(), a = new Bot(0, LEVELS.warrior, 1), b = new Bot(1, LEVELS.warrior, 2); for (let i = 0; i < 4000; i++) g.step(a.next(g), b.next(g)); return JSON.stringify(g.p.map((f) => [f.x, f.hp, f.wins])); }; expect(go()).toBe(go()); });
  it('an early or held finisher press is never refused for lack of fury', () => { const g = ready(); g.p[0].wins = 1; g.p[1].hp = 5; tap(g, B.LIGHT); run(g, 14); expect(g.phase).toBe('finish'); g.ev = []; run(g, 60, B.D | B.SPECIAL); expect(g.ev.some((e) => e.t === 'nometer')).toBe(false); expect(g.phase).toBe('cine'); });
  it('bot matches finish, harder bots win more, both fighters are viable', () => {
    let hard = 0, bh = 0, n = 0, len = 0, forb = 0;
    const play = (a: Bot, b: Bot) => { const g = new Fight(); let i = 0; for (; i < 40000 && g.phase !== 'cine' && g.phase !== 'over'; i++) g.step(a.next(g), b.next(g)); forb += g.ev.filter((e) => e.t === 'forbidden').length; len += i / 60; expect(['cine', 'over']).toContain(g.phase); return g.winner; };
    for (let s = 1; s <= 30; s++) { hard += play(new Bot(0, LEVELS.novice, s), new Bot(1, LEVELS.legend, s + 50)); hard += 1 - play(new Bot(0, LEVELS.legend, s), new Bot(1, LEVELS.novice, s + 50)); }
    len = 0; forb = 0; for (let s = 1; s <= 80; s++) { n++; if (play(new Bot(0, LEVELS.warrior, s * 31), new Bot(1, LEVELS.warrior, s * 17 + 5)) === 0) bh++; }
    console.log(`legend beats novice ${hard}/60, Bhima wins ${bh}/${n}, mean match ${(len / n).toFixed(0)} s, forbidden per match ${(forb / n).toFixed(1)}`);
    expect(hard).toBeGreaterThan(48); expect(bh / n).toBeGreaterThan(0.35); expect(bh / n).toBeLessThan(0.65);
  }, 60000);
});

describe('movement', () => {
  const dtap = (g: Fight, dir: number, gap: number) => { g.step(dir, 0); g.step(0, 0); run(g, gap - 2); g.step(dir, 0); };
  const peak = (g: Fight, held: number) => { let top = 0, n = 0; g.step(B.U, 0); run(g, held - 1, B.U); do { g.step(0, 0); top = Math.max(top, g.p[0].y); n++; } while (g.p[0].st === 'jump'); return top; };
  it('reaches full speed inside 100 ms and stops inside 80 ms', () => { const g = ready(6), full = FIGHTERS.bhima.walk * FEEL.walkScale; g.step(B.R, 0); expect(g.p[0].vx).toBeGreaterThan(0); expect(g.p[0].vx).toBeLessThan(full); run(g, 5, B.R); expect(g.p[0].vx).toBeCloseTo(full); run(g, 4); expect(g.p[0].vx).toBe(0); });
  it('dashes on a double tap just inside the window and not just outside it', () => { const w = fr(FEEL.doubleTapMs), a = ready(6), b = ready(6); dtap(a, B.R, w); dtap(b, B.R, w + 1); expect(a.p[0].st).toBe('dash'); expect(b.p[0].st).toBe('walk'); });
  it('does not dash on left then right', () => { const g = ready(6); tap(g, B.L); tap(g, B.R); run(g, 3); expect(g.ev.some((e) => e.t === 'dash')).toBe(false); });
  it('a forward dash covers about a metre and cannot be chained without a rest', () => { const g = ready(6), x = g.p[0].x; for (let i = 0; i < 20; i++) g.step(i % 4 < 2 ? B.R : 0, 0); expect(g.ev.filter((e) => e.t === 'dash').length).toBe(1); expect(g.p[0].x - x).toBeGreaterThan(0.8); expect(g.p[0].x - x).toBeLessThan(2); });
  it('a well-timed back dash slips a heavy blow, an early one does not', () => { const go = (before: number | null) => { const g = ready(1.2); g.step(0, B.HEAVY); g.step(0, B.HEAVY); const n = g.p[1].move!.startup; if (before === null) run(g, 40); else { run(g, n - before - 5); dtap(g, B.L, 3); run(g, 30); } return g.p[0].hp; }; expect(go(1)).toBe(MAX_HP); expect(go(10)).toBeLessThan(MAX_HP); expect(go(null)).toBeLessThan(MAX_HP); });
  it('a dash turns into a blow and carries its speed', () => { const go = (dash: boolean) => { const g = ready(5); if (dash) { dtap(g, B.R, 3); run(g, fr(FEEL.dashCancelMs)); } const x = g.p[0].x; tap(g, B.HEAVY); run(g, 14); expect(g.p[0].move?.id).toBe('heavy'); return g.p[0].x - x; }; expect(go(true)).toBeGreaterThan(go(false) + 0.2); });
  it('a dash never passes through the opponent', () => { const g = ready(1.2); dtap(g, B.R, 3); run(g, 12, B.R); expect(g.p[1].x - g.p[0].x).toBeGreaterThan(0.8); });
  it('a tap hops, a hold leaps to about 1.4 m', () => { const hop = peak(ready(6), 1), leap = peak(ready(6), 24); expect(leap).toBeGreaterThan(1.25); expect(leap).toBeLessThan(1.6); expect(hop).toBeLessThan(leap * 0.6); expect(hop).toBeGreaterThan(0.3); });
  it('a jump pressed just before landing still happens', () => { const g = ready(6); g.step(B.U, 0); run(g, 20, B.U); while (!(g.p[0].vy < 0 && g.p[0].y < 0.4)) g.step(0, 0); g.step(B.U, 0); run(g, 9, B.U); expect(g.ev.filter((e) => e.t === 'jump').length).toBe(2); });
  it('the newest direction wins and the older one returns', () => { const g = ready(6); run(g, 8, B.R); run(g, 8, B.R | B.L); expect(g.p[0].vx).toBeLessThan(0); run(g, 8, B.R); expect(g.p[0].vx).toBeGreaterThan(0); });
  it('light blows let you walk out early, heavy ones do not', () => { const free = (btn: number, id: string) => { const g = ready(6); tap(g, btn); const m = g.p[0].move!; expect(m.id).toBe(id); let n = 2; while (g.p[0].st === 'attack') { g.step(B.L, 0); n++; } return n - (m.startup + m.active + m.recovery); }; expect(free(B.LIGHT, 'light1')).toBeLessThan(-2); expect(free(B.HEAVY, 'heavy')).toBeGreaterThanOrEqual(0); });
  it('every pattern can be switched off', () => { setFeel(false); try { const g = ready(6); dtap(g, B.R, 3); expect(g.p[0].st).toBe('walk'); run(g, 1); expect(g.p[0].vx).toBe(0); } finally { setFeel(true); } });
});

describe('grab, parry and rising strike', () => {
  const G = B.GUARD, GL = B.GUARD | B.LIGHT;
  /** Player one grabs a guarding player two; returns on the first held frame. */
  const grip = (): Fight => { const g = ready(0.9); run(g, 20, G, G); g.step(GL, G); while (!g.clinch) g.step(G, G); return g; };
  it('every light blow is faster than a grab', () => { for (const f of Object.values(FIGHTERS)) expect(f.moves['light1']!.startup).toBeLessThan(f.moves['throw']!.startup - 2); });
  it('a light blow pressed with the grab beats it', () => { for (const flip of [false, true]) { const g = ready(0.9); run(g, 5, flip ? 0 : G, flip ? G : 0); g.step(flip ? B.LIGHT : GL, flip ? GL : B.LIGHT); run(g, 24, flip ? 0 : G, flip ? G : 0); expect(g.ev.some((e) => e.t === 'throw')).toBe(false); expect(g.p[flip ? 1 : 0].hp).toBeLessThan(MAX_HP); } });
  it('guard and light breaks a grab on the last held frame, one frame later is too late', () => { for (const [wait, free] of [[GRAB_HOLD - 2, true], [GRAB_HOLD - 1, true], [GRAB_HOLD, false]] as const) { const g = grip(); run(g, wait, G, G); g.step(G, GL); run(g, 3, G, G); expect(g.ev.some((e) => e.t === 'escape')).toBe(free); expect(g.p[1].hp === MAX_HP).toBe(free); } });
  it('holding guard alone does not break a grab', () => { const g = grip(); run(g, 20, G, G); expect(g.p[1].hp).toBeLessThan(MAX_HP); });
  it('two grabs at once cancel out', () => { const g = ready(0.9); run(g, 10, G, G); g.step(GL, GL); run(g, 30, G, G); expect(g.p.map((f) => f.hp)).toEqual([MAX_HP, MAX_HP]); expect(g.ev.filter((e) => e.t === 'escape').length).toBe(1); });
  it('nobody can be grabbed during or just after a block', () => { const g = ready(0.9); run(g, 20, 0, G); g.step(B.LIGHT, G); while (g.p[1].st !== 'block') g.step(0, G); while (g.p[1].st === 'block') g.step(0, G); expect(g.p[1].safe).toBeGreaterThanOrEqual(GRAB_SAFE - 1); });
  it('a guard press parries only after half a second without one', () => { const go = (rest: number) => { const g = ready(); const s = FIGHTERS.duryodhana.moves['heavy']!.startup; run(g, 5); const strike = PARRY_REST + 6; for (let i = 0; i < strike + 6; i++) { const at = strike - 3, first = at - rest; g.step(i === first || i >= at ? G : 0, i === strike - s || i === strike - s + 1 ? B.HEAVY : 0); } return g.ev.some((e) => e.t === 'parry'); }; expect(go(PARRY_REST)).toBe(true); expect(go(PARRY_REST - 1)).toBe(false); });
  it('a rising strike beats a leap at most timings, a standing one does not', () => {
    const wins = (btn: number) => { let w = 0; for (let d = 10; d < 40; d += 2) { const g = ready(2.4); for (let i = 0; i < 70 && g.p[0].hp === MAX_HP && g.p[1].hp === MAX_HP; i++) g.step((i < 30 ? B.R : 0) | (i < 14 ? B.U : 0) | (i >= 20 && i < 23 ? B.HEAVY : 0), i === d || i === d + 1 ? btn : 0); if (g.p[0].hp < MAX_HP) w++; } return w; };
    const rise = wins(B.D | B.LIGHT); console.log(`rising strike beats a leap at ${rise}/15 timings, jab ${wins(B.LIGHT)}/15`); expect(rise).toBeGreaterThanOrEqual(9);
  });
});

describe('no single tactic wins', () => {
  type Play = (g: Fight, i: number) => number;
  const fw = (g: Fight) => (g.p[0].face > 0 ? B.R : B.L), bk = (g: Fight) => (g.p[0].face > 0 ? B.L : B.R), gap = (g: Fight) => Math.abs(g.p[0].x - g.p[1].x);
  const mash = (btn: number, dir: (g: Fight) => number, range: number, every = 12, on = 5): Play => (g, i) => (gap(g) > range ? fw(g) : dir(g) | (i % every < on ? btn : 0));
  const parries = (every: number, on: number): Play => { let n = 0; return (g, i) => { n = g.p[1].st === 'parried' ? n + 1 : 0; return n > 15 ? (gap(g) > 1.6 ? fw(g) : bk(g) | (i % 8 < 4 ? B.HEAVY : 0)) : i % every < on ? B.GUARD : 0; }; };
  const T: Record<string, () => Play> = {
    'grab 5/s': () => mash(B.LIGHT, () => B.GUARD, 1.05), 'grab 10/s': () => mash(B.LIGHT, () => B.GUARD, 1.05, 6, 3), 'grab 3/s': () => mash(B.LIGHT, () => B.GUARD, 1.05, 20, 6),
    'light 5/s': () => mash(B.LIGHT, () => 0, 1.4), 'light 10/s': () => mash(B.LIGHT, () => 0, 1.4, 6, 3), 'rising 5/s': () => mash(B.LIGHT, () => B.D, 1.6), heavy: () => mash(B.HEAVY, () => 0, 1.9), wheel: () => mash(B.HEAVY, fw, 2.1), launcher: () => mash(B.HEAVY, bk, 1.6), forbidden: () => mash(B.HEAVY, () => B.D, 1.8), kick: () => mash(B.KICK, () => 0, 1.3),
    leap: () => (g, i) => (gap(g) > 2.6 ? fw(g) : fw(g) | (i % 44 < 14 ? B.U : 0) | (i % 44 > 17 && i % 44 < 21 ? B.HEAVY : 0)), 'guard taps 5/s': () => parries(12, 8), 'guard taps 7/s': () => parries(9, 8),
  };
  it('repeating one thing loses to a warrior more often than not, and to a legend most of the time', () => {
    const N = 80, bad: string[] = [], rows: string[] = [];
    for (const [name, make] of Object.entries(T)) { const pct = (['novice', 'warrior', 'legend'] as const).map((lv) => { let w = 0; for (let k = 0; k < N; k++) { const p = make(), g = new Fight(k % 2 ? 'bhima' : 'duryodhana', k % 2 ? 'duryodhana' : 'bhima'), b = new Bot(1, LEVELS[lv], k * 41 + 9); for (let i = 0; i < 30000 && g.phase !== 'cine' && g.phase !== 'over'; i++) g.step(g.phase === 'finish' ? (i % 10 < 4 ? B.D | B.SPECIAL : 0) : p(g, i), b.next(g)); if (g.winner === 0) w++; } return Math.round((w / N) * 100); }); rows.push(`${name}: ${pct.join(' / ')}`); if (pct[1]! > 50 || pct[2]! > 30) bad.push(rows.at(-1)!); }
    console.log(`wins % against novice / warrior / legend\n${rows.join('\n')}`); expect(bad).toEqual([]);
  }, 120000);
});
