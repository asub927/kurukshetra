/**
 * Every movement number in one place. Starting values follow the Second Nature guide
 * (https://secondnature.sunilpai.dev), then tuned for two heavy men with maces.
 * The feeling to protect: heavy fighters who still answer your thumb at once.
 */
export const FEEL = {
  /** Flip a pattern off to feel what it was doing. */
  on: { ramp: true, dash: true, jump: true, carry: true, exits: true, newest: true },

  walkScale: 1.22, startMs: 80, stopMs: 55, turnBoost: 2,

  doubleTapMs: 230, dashMs: 150, dashScale: 2.9, backDashScale: 3.1, dashExitShare: 0.45, dashCancelMs: 65, dashRestMs: 130,
  /** Blows miss for this long at the start of a back dash. Late or early, it is still a hit. */
  slipMs: 130,

  jumpHeightM: 1.4, jumpRiseMs: 350, fallGravity: 1.55, hopCut: 0.45, hopMinMs: 65, hangShare: 0.15, hangGravity: 0.5, jumpSpeed: 2.7, jumpSpeedMax: 4.3, airAccel: 7,

  attackCarry: 0.55, attackDrag: 0.88, bufferMs: 150, exitAfterShare: 0.5,
};
export type Pattern = keyof typeof FEEL.on;
export const setFeel = (v: boolean): void => { for (const k of Object.keys(FEEL.on) as Pattern[]) FEEL.on[k] = v; };
/** Milliseconds to 60 Hz simulation frames. */
export const fr = (ms: number): number => Math.max(1, Math.round(ms * 0.06));
export const jumpGravity = (): number => (2 * FEEL.jumpHeightM) / (FEEL.jumpRiseMs / 1000) ** 2;
export const jumpLaunch = (): number => (2 * FEEL.jumpHeightM) / (FEEL.jumpRiseMs / 1000);
