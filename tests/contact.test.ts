import { describe, expect, it } from 'vitest';
import { B, BODY, Fight, MAX_HP } from '../src/sim/fight.ts';
import { findContact } from '../src/sim/contact.ts';
import { FIGHTERS, type FighterId, type Move } from '../src/sim/moves.ts';

const ids: FighterId[] = ['bhima', 'duryodhana'];

function ready(attacker: 0 | 1, gap = 1.3, crouch = false): Fight {
  const g = new Fight();
  while (g.phase === 'intro') g.step(0, 0);
  const f = g.p[attacker];
  const d = g.p[1 - attacker];
  f.x = attacker === 0 ? -gap / 2 : gap / 2;
  d.x = -f.x;
  f.face = attacker === 0 ? 1 : -1;
  d.face = attacker === 0 ? -1 : 1;
  f.y = d.y = 0;
  f.vx = d.vx = 0;
  f.vy = d.vy = 0;
  f.st = 'stand';
  f.move = null;
  f.f = 0;
  f.touched = false;
  d.st = crouch ? 'crouch' : 'stand';
  d.held = crouch ? B.D : 0;
  d.safe = 0;
  d.hp = MAX_HP;
  g.ev = [];
  return g;
}

function arm(g: Fight, attacker: 0 | 1, move: Move, frame = move.startup): void {
  const f = g.p[attacker];
  f.st = 'attack';
  f.move = move;
  f.f = frame;
  f.touched = false;
  f.armorUsed = false;
  if (move.air) {
    f.y = 2;
    f.vy = 0;
  }
}

function input(attacker: 0 | 1, crouch = false): [number, number] {
  return attacker === 0 ? [0, crouch ? B.D : 0] : [crouch ? B.D : 0, 0];
}

function step(g: Fight, attacker: 0 | 1, crouch = false): void {
  g.step(...input(attacker, crouch));
}

function active(g: Fight, attacker: 0 | 1) {
  const f = g.p[attacker];
  const d = g.p[1 - attacker];
  return { f, d, hit: findContact(f, d, BODY) };
}

describe('contact geometry', () => {
  it('is active only inside the move window on both sides', () => {
    for (const attacker of [0, 1] as const) {
      const move = FIGHTERS[ids[attacker]!].moves['light1']!;
      for (const frame of [move.startup - 1, move.startup, move.startup + move.active + 1]) {
        const g = ready(attacker);
        arm(g, attacker, move, frame);
        const { hit } = active(g, attacker);
        expect(hit).toBeNull();
      }

      const g = ready(attacker);
      arm(g, attacker, move, move.startup + 1);
      const { f, d, hit } = active(g, attacker);
      expect(hit).not.toBeNull();
      expect(hit!.direction).toBe(f.face);
      expect(hit!.x).toBeCloseTo(d.x - f.face * BODY * 0.6);
      expect(hit!.y).toBeGreaterThanOrEqual(Math.max(f.y + move.y0, d.y));
      expect(hit!.y).toBeLessThanOrEqual(Math.min(f.y + move.y1, d.y + 1.85));
    }
  });

  it('reports the target surface for near and maximum horizontal reach', () => {
    for (const attacker of [0, 1] as const) {
      const move = FIGHTERS[ids[attacker]!].moves['heavy']!;
      for (const gap of [BODY * 2 + 0.1, move.reach + BODY * 0.6 - 0.01]) {
        const g = ready(attacker, gap);
        arm(g, attacker, move, move.startup + 1);
        const { f, d, hit } = active(g, attacker);
        expect(hit).not.toBeNull();
        expect(hit!.x).toBeCloseTo(d.x - f.face * BODY * 0.6);
      }
    }
  });

  it('whiffs beyond horizontal or vertical reach', () => {
    const attacker = 0;
    const move = FIGHTERS.bhima.moves['heavy']!;
    const far = ready(attacker, move.reach + BODY * 0.6 + 0.2);
    arm(far, attacker, move, move.startup + 1);
    expect(active(far, attacker).hit).toBeNull();

    const high = ready(attacker);
    arm(high, attacker, move, move.startup + 1);
    high.p[1].y = 4;
    expect(active(high, attacker).hit).toBeNull();
  });

  it('resolves one contact for every move and both fighters', () => {
    for (const attacker of [0, 1] as const) {
      for (const move of Object.values(FIGHTERS[ids[attacker]!].moves)) {
        const gap = Math.max(BODY * 2 + 0.1, Math.min(1.3, move.reach));
        const g = ready(attacker, gap);
        arm(g, attacker, move);
        step(g, attacker);

        expect(g.p[attacker].touched, `${ids[attacker]} ${move.id}`).toBe(true);
        if (move.throws) {
          expect(g.clinch, `${ids[attacker]} ${move.id}`).not.toBeNull();
          expect(g.ev.some((e) => e.t === 'grab')).toBe(true);
        } else {
          const event = g.ev.find((e) => e.t === 'hit');
          expect(event, `${ids[attacker]} ${move.id}`).toBeDefined();
          if (event?.t === 'hit') {
            expect(event.move.id).toBe(move.id);
            expect(Number.isFinite(event.x)).toBe(true);
            expect(Number.isFinite(event.y)).toBe(true);
            expect(event.x).toBeCloseTo(g.p[1 - attacker].x - g.p[attacker].face * BODY * 0.6);
          }
          expect(g.hitstop).toBe(move.stop);
        }
      }
    }
  });

  it('never resolves the same attack twice', () => {
    const g = ready(0);
    const move = FIGHTERS.bhima.moves['light1']!;
    arm(g, 0, move);
    step(g, 0);
    expect(g.ev.filter((e) => e.t === 'hit')).toHaveLength(1);

    g.ev = [];
    for (let i = 0; i < 50; i++) step(g, 0);
    expect(g.ev.some((e) => e.t === 'hit')).toBe(false);
  });

  it('lets simultaneous blows resolve on the same fixed update', () => {
    const g = ready(0);
    arm(g, 0, FIGHTERS.bhima.moves['light1']!);
    arm(g, 1, FIGHTERS.duryodhana.moves['light1']!);
    step(g, 0);

    expect(g.ev.filter((e) => e.t === 'hit')).toHaveLength(2);
    expect(g.p[0].hp).toBeLessThan(MAX_HP);
    expect(g.p[1].hp).toBeLessThan(MAX_HP);
  });

  it('uses the crouched hurtbox without moving the target anchor outside it', () => {
    const g = ready(0, 1.3, true);
    const move = FIGHTERS.bhima.moves['light1']!;
    arm(g, 0, move, move.startup + 1);
    const { f, d, hit } = active(g, 0);
    expect(hit).not.toBeNull();
    expect(hit!.y).toBeGreaterThanOrEqual(Math.max(f.y + move.y0, d.y));
    expect(hit!.y).toBeLessThanOrEqual(Math.min(f.y + move.y1, d.y + 1.35));
  });
});