/**
 * Poses for the four support characters, baked once into complete 2D plates.
 * These are authoring inputs for PlateBuilder only; nothing here is drawn live.
 */
import type { LookName } from './face.ts';
import type { Pose } from './puppet.ts';

export type SupportWho = 'krishna' | 'arjuna' | 'yudhishthira' | 'balarama';

export interface SupportSpec {
  who: SupportWho;
  look: LookName;
  pose?: Partial<Pose>;
  held?: 'bow' | 'plough';
  grip?: number;
  /** Bake `#1` and `#2` talking variants for this plate. */
  speech?: boolean;
  seed?: number;
}

export const STAND: Record<SupportWho, Partial<Pose>> = {
  krishna: { nx: -0.27, ny: 0.8, fx: 0.3, fy: 0.82, lean: 0, hx: 0, head: 0, prop: 0 },
  arjuna: { nx: -0.36, ny: 0.86, fx: 0.32, fy: 0.8, lean: 0, hx: 0, head: 0, prop: 0.05 },
  yudhishthira: { nx: -0.24, ny: 0.8, fx: 0.3, fy: 0.84, lean: 0, hx: 0, head: 0, prop: 0 },
  balarama: { nx: -0.36, ny: 0.86, fx: 0.32, fy: 0.8, lean: 0, hx: 0, head: 0, prop: -0.08 },
};

const s = (who: SupportWho, look: LookName, pose: Partial<Pose> = {}, extra: Partial<SupportSpec> = {}): SupportSpec => ({
  who, look, pose, ...(who === 'arjuna' ? { held: 'bow' as const, grip: 0 } : who === 'balarama' ? { held: 'plough' as const, grip: 0.42 } : {}), ...extra,
});

export const SUPPORT: Record<string, SupportSpec> = {
  // Krishna
  krishna_calm: s('krishna', 'calm', {}, { seed: 1 }),
  krishna_smile: s('krishna', 'smile', { head: 0.05 }, { seed: 1 }),
  krishna_stern: s('krishna', 'stern', { head: 0.04 }, { seed: 1 }),
  krishna_worry: s('krishna', 'worry', { head: 0.06 }, { seed: 1 }),
  krishna_listen: s('krishna', 'calm', { head: 0.08 }, { seed: 1 }),
  krishna_shame: s('krishna', 'shame', { head: 0.14, lean: 0.02 }, { seed: 1 }),
  krishna_brace: s('krishna', 'stern', { fx: 0.6, fy: 1.26, nx: 0.36, ny: 1.12, lean: 0.06 }, { seed: 1 }),
  krishna_restrain: s('krishna', 'stern', { fx: 0.72, fy: 1.18, nx: 0.55, ny: 1.16, lean: 0.12 }, { seed: 1 }),

  // Arjuna, bow in his near hand
  arjuna_calm: s('arjuna', 'calm', {}, { seed: 2 }),
  arjuna_stern: s('arjuna', 'stern', { lean: 0.03 }, { seed: 2 }),
  arjuna_worry: s('arjuna', 'worry', { head: 0.04 }, { seed: 2 }),
  arjuna_shock: s('arjuna', 'shock', { lean: -0.03 }, { seed: 2 }),
  arjuna_shock_raise: s('arjuna', 'shock', { fx: 0.3, fy: 1.62, lean: -0.08 }, { seed: 2 }),
  arjuna_signal_raise: s('arjuna', 'stern', { fx: 0.5, fy: 1.26, lean: 0.05, head: 0.04 }, { seed: 2 }),
  arjuna_signal_slap: s('arjuna', 'stern', { fx: 0.15, fy: 0.72, lean: 0.05, head: 0.04 }, { seed: 2 }),
  arjuna_grief: s('arjuna', 'grief', { lean: 0.06, head: 0.16 }, { seed: 2 }),
  arjuna_shame: s('arjuna', 'shame', { lean: 0.05, head: 0.18 }, { seed: 2 }),

  // Yudhishthira
  yudhi_calm: s('yudhishthira', 'calm', {}, { seed: 3 }),
  yudhi_worry: s('yudhishthira', 'worry', { nx: 0.04, ny: 1.26, head: 0.08, lean: 0.03 }, { seed: 3 }),
  yudhi_grief: s('yudhishthira', 'grief', { nx: 0.06, ny: 1.18, head: 0.12, lean: 0.04 }, { seed: 3 }),
  yudhi_shock: s('yudhishthira', 'shock', { lean: -0.04, nx: 0.05, ny: 1.18, fx: 0.4, fy: 1.2 }, { seed: 3 }),
  yudhi_shame: s('yudhishthira', 'shame', { head: 0.16, lean: 0.04 }, { seed: 3 }),
  yudhi_call_point: s('yudhishthira', 'angry', { fx: 0.68, fy: 1.42, lean: 0.06, head: 0.05 }, { seed: 3, speech: true }),
  yudhi_call_command: s('yudhishthira', 'angry', { fx: 0.52, fy: 1.12, nx: 0.1, ny: 1.05 }, { seed: 3, speech: true }),
  yudhi_scorn: s('yudhishthira', 'scorn', { fx: 0.6, fy: 1.28, nx: -0.24, ny: 0.85, lean: 0.03 }, { seed: 3, speech: true }),
  yudhi_rebuke_point: s('yudhishthira', 'angry', { fx: 0.66, fy: 1.36, nx: -0.05, ny: 1.2, lean: 0.12, hx: 0.08 }, { seed: 3, speech: true }),
  yudhi_rebuke_command: s('yudhishthira', 'stern', { fx: 0.55, fy: 1.12, nx: 0.08, ny: 1.32, lean: 0.07 }, { seed: 3, speech: true }),

  // Balarama, plough in his near hand
  balarama_smile: s('balarama', 'smile', { fx: 0.5, fy: 1.42, head: 0.08 }, { seed: 4 }),
  balarama_worry: s('balarama', 'worry', { head: 0.08, lean: 0.03 }, { seed: 4 }),
  balarama_stand: s('balarama', 'stern', { lean: 0.04 }, { seed: 4 }),
  balarama_accuse: s('balarama', 'angry', { nx: -0.12, ny: 1.32, prop: 0.35, fx: 0.56, fy: 1.38, lean: 0.08, head: 0.05 }, { seed: 4, speech: true }),
  balarama_rage: s('balarama', 'rage', { nx: -0.22, ny: 1.68, prop: 0.45, fx: 0.55, fy: 1.38, lean: 0.12, head: 0.06 }, { seed: 4, speech: true }),
  balarama_lunge: s('balarama', 'rage', { nx: 0.32, ny: 1.5, prop: 0.82, fx: 0.5, fy: 1.22, lean: 0.2, head: 0.04, hx: 0.04 }, { seed: 4 }),
  balarama_held: s('balarama', 'rage', { nx: 0.5, ny: 1.34, prop: 0.95, fx: 0.46, fy: 1.16, lean: -0.08, head: 0.02, hx: -0.04 }, { seed: 4 }),
  balarama_grief: s('balarama', 'grief', { nx: -0.34, ny: 1.0, prop: -0.05, lean: 0.02, fx: 0.32, fy: 0.9, head: 0.16 }, { seed: 4 }),
  balarama_turn: s('balarama', 'stern', { lean: 0.06, head: 0.04 }, { seed: 4 }),
  balarama_walkA: s('balarama', 'stern', { anx: -0.18, any: 0.22, afx: 0.26, afy: 0.08, lean: 0.06 }, { seed: 4 }),
  balarama_walkB: s('balarama', 'stern', { anx: -0.18, any: 0.08, afx: 0.26, afy: 0.22, lean: 0.06 }, { seed: 4 }),
};
