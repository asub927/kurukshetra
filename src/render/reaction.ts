export type ReactionPart = 'head' | 'chest' | 'arm' | 'weapon';

export interface ReactionPose {
  dx: number;
  dy: number;
  rot: number;
  sx: number;
  sy: number;
}

export type Deflection = Record<ReactionPart, number>;

interface PartSpec {
  omega: number;
  zeta: number;
  delay: number;
  weight: number;
  dx: number;
  dy: number;
  rot: number;
  sy: number;
}

/**
 * A light damped bend for each part of the drawn body. Arm and weapon lag the torso in the
 * opposite direction, which reads as the mace and arm still travelling forward while the body
 * gives way. Delays are small: 0, 6, 12, and 20 ms.
 */
const PARTS: readonly { name: ReactionPart; spec: PartSpec }[] = [
  { name: 'head', spec: { omega: 27, zeta: 0.7, delay: 0, weight: 1, dx: 0.014, dy: 0.002, rot: 0.04, sy: 0 } },
  { name: 'chest', spec: { omega: 21, zeta: 0.72, delay: 0.006, weight: 0.82, dx: 0.02, dy: 0.005, rot: 0.018, sy: 0.014 } },
  { name: 'arm', spec: { omega: 31, zeta: 0.62, delay: 0.012, weight: 0.72, dx: -0.01, dy: -0.003, rot: -0.02, sy: 0 } },
  { name: 'weapon', spec: { omega: 17, zeta: 0.58, delay: 0.02, weight: 0.9, dx: -0.006, dy: 0, rot: -0.025, sy: 0 } },
];
const MAX_FORCE = 1.5;

/**
 * Pure damped regional response to a blow. It advances analytically, so the same deflection is
 * produced at any frame rate. Call `impact` at contact, before the first frozen frame is drawn.
 */
export class ImpactReaction {
  private x: number[] = PARTS.map(() => 0);
  private v: number[] = PARTS.map(() => 0);
  private delayLeft: number[] = PARTS.map(() => 0);

  reset(): void {
    for (let i = 0; i < PARTS.length; i++) this.x[i] = this.v[i] = this.delayLeft[i] = 0;
  }

  /**
   * Add a blow in local body coordinates. `worldDir` is the world-space knockback direction,
   * `force` is a non-negative impulse, and `face` is the victim's facing. A normal frontal hit
   * gives worldDir * face = -1, so the head and chest bend back while arm and weapon lag.
   */
  impact(worldDir: number, force: number, face: number): void {
    const strength = Math.min(MAX_FORCE, Math.max(0, force));
    if (strength <= 0) return;
    const dir = Math.max(-1, Math.min(1, worldDir * face));
    for (let i = 0; i < PARTS.length; i++) {
      const part = PARTS[i]!.spec;
      this.x[i] = this.x[i]! + dir * strength * part.weight;
      this.delayLeft[i] = part.delay;
    }
  }

  get deflection(): Deflection {
    return { head: this.x[0]!, chest: this.x[1]!, arm: this.x[2]!, weapon: this.x[3]! };
  }

  /** Advance by combat-pose time. Zero or negative time leaves the frozen pose untouched. */
  update(dt: number): void {
    if (!(dt > 0)) return;
    for (let i = 0; i < PARTS.length; i++) {
      const part = PARTS[i]!.spec;
      let left = dt;
      if (this.delayLeft[i]! > 0) {
        const used = Math.min(left, this.delayLeft[i]!);
        this.delayLeft[i] = this.delayLeft[i]! - used;
        left -= used;
      }
      if (!(left > 0)) continue;
      const { omega, zeta } = part, alpha = zeta * omega, wd = omega * Math.sqrt(1 - zeta * zeta);
      const x = this.x[i]!, v = this.v[i]!;
      const a = x, b = (v + alpha * x) / wd;
      const decay = Math.exp(-alpha * left), cos = Math.cos(wd * left), sin = Math.sin(wd * left);
      this.x[i] = decay * (a * cos + b * sin);
      this.v[i] = decay * ((-alpha * a + b * wd) * cos + (-alpha * b - a * wd) * sin);
    }
  }

  /** Combined small offsets, ready to add to a combat pose. */
  pose(): ReactionPose {
    let dx = 0, dy = 0, rot = 0, squash = 0;
    for (let i = 0; i < PARTS.length; i++) {
      const part = PARTS[i]!.spec, x = this.x[i]!;
      dx += x * part.dx;
      dy += x * part.dy;
      rot += x * part.rot;
      squash += x * part.sy;
    }
    return { dx, dy, rot, sx: 1 - squash * 0.55, sy: 1 + squash };
  }
}
