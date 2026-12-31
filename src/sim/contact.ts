import type { Fighter } from './fight.ts';
import { FEEL, fr } from './feel.ts';

export interface Contact {
  /** Point on the target hurtbox, in metres. */
  x: number;
  y: number;
  /** Direction the blow travels. */
  direction: 1 | -1;
}

/**
 * Pure active-frame and hitbox test shared by the simulation and its tests.
 * Horizontal reach uses the target's near surface; vertical contact uses the
 * overlap between the move's strike band and the target's current hurtbox.
 */
export function findContact(a: Fighter, d: Fighter, body: number): Contact | null {
  const mv = a.move;
  if (a.st !== 'attack' || !mv || a.touched || a.f <= mv.startup || a.f > mv.startup + mv.active) return null;
  if (d.st === 'down' || d.st === 'rise' || (mv.throws && (d.st === 'jump' || d.st === 'air' || d.st === 'hit' || d.st === 'block' || d.safe > 0 || d.y > 0.1))) return null;
  if (mv.air && d.move?.ducks && d.f >= d.move.ducks && d.f <= d.move.startup + d.move.active) return null;
  if (d.st === 'dash' && d.walkDir < 0 && d.f <= fr(FEEL.slipMs)) return null;

  const dx = (d.x - a.x) * a.face;
  if (dx < -0.35 || dx > mv.reach + body * 0.6) return null;
  const top = d.y + (d.st === 'crouch' ? 1.35 : d.st === 'air' ? 1.2 : 1.85);
  const y0 = a.y + mv.y0;
  const y1 = a.y + mv.y1;
  if (y1 < d.y || y0 > top) return null;

  const low = Math.max(y0, d.y);
  const high = Math.min(y1, top);
  const anchor = mv.forbidden ? 0.75 : d.y + (d.st === 'crouch' ? 1.1 : 1.45);
  return {
    x: d.x - a.face * body * 0.6,
    y: Math.max(low, Math.min(high, anchor)),
    direction: a.face,
  };
}