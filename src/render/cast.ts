/**
 * Cast and shot registry for the drawn story figures. Nothing in this module
 * touches the DOM, so the plate inventory and the story timing lock can be
 * checked without booting the game.
 */
export type CastWho = 'bhima' | 'dury' | 'krishna' | 'arjuna' | 'yudhishthira' | 'balarama';
export type ShotId =
  | 'I1' | 'I2' | 'I3' | 'I4' | 'I5' | 'I6' | 'I7' | 'I8' | 'I9'
  | 'K1' | 'K2' | 'K3' | 'K4' | 'K5' | 'K6' | 'K7' | 'K8' | 'K9'
  | 'W1' | 'W2';

export interface PlateSource {
  /** Logical size in world metres, copied from the fight atlas for reused art. */
  w: number;
  h: number;
  ax: number;
  /** Metres the bottom of the plate sits above the figure's feet. */
  base: number;
  /** Mouth anchor as a share of the plate, from the top left. */
  mouth: [number, number];
  /** Ground shadow radius in metres, when the plate is not a standing figure. */
  shadow?: [number, number];
}

export interface StoryPlate extends PlateSource {
  id: string;
  who: CastWho;
  kind: 'reuse' | 'new' | 'support';
  /** Fight drawing this plate is cut from or built over; `rig:<who>` for a baked support figure. */
  source?: string;
}

export interface StoryHead extends PlateSource {
  id: string;
  who: CastWho;
  /** Body plate whose canvas, anchor, and baseline this head shares. */
  body: string;
}

export interface StoryShot {
  id: ShotId;
  kind: 'intro' | 'bhima' | 'dury';
  index: number;
  len: number;
  place: 'under' | 'lake' | 'sama';
  cues: number[];
  plates: string[];
  heads?: string[];
}

/** World timings locked before the redraw. */
export const TIMING = { intro: 59.4, kept: 58.8, whatif: 10.9 } as const;

/** Fight drawings kept as the story's model sheet, plus the four walk cycles. */
export const REUSED: string[] = [
  'bhima_calm', 'bhima_idle', 'bhima_windO', 'bhima_smash', 'bhima_face', 'bhima_belly', 'bhima_flung', 'bhima_down', 'bhima_roar', 'bhima_propped',
  'dury_proud', 'dury_calm', 'dury_windO', 'dury_smash', 'dury_roar', 'dury_face', 'dury_down', 'dury_propped', 'dury_parried',
  'bhima_walkA', 'bhima_walkB', 'dury_walkA', 'dury_walkB',
];

const p = (id: string, who: CastWho, source: string, w: number, h: number, ax: number, base = 0, mouth: [number, number] = [0.5, 0.2], shadow?: [number, number]): StoryPlate => (
  { id, who, kind: 'new', source, w, h, ax, base, mouth, shadow }
);

/** New story plates cut from, redrawn over, or reframed from the fight drawings. */
export const NEW_PLATES: StoryPlate[] = [
  p('bhima_k2_worry', 'bhima', 'bhima_calm', 1.3358, 1.4706, 0.5573, 0.4412, [0.5, 0.16], [0.5, 0.07]),
  p('bhima_k2_shock', 'bhima', 'bhima_calm', 1.3358, 1.4706, 0.5573, 0.4412, [0.5, 0.16], [0.5, 0.07]),
  p('bhima_k2_rage', 'bhima', 'bhima_calm', 1.3358, 1.4706, 0.5573, 0.4412, [0.5, 0.16], [0.5, 0.07]),
  p('bhima_w1_hit', 'bhima', 'bhima_face', 2.018, 1.983, 0.3597, 0.0434, [0.25, 0.2], [0.55, 0.07]),
  p('bhima_w1_fall', 'bhima', 'bhima_down', 2.053, 0.8731, 0.4871, 0, [0.2, 0.28], [0.92, 0.075]),
  p('bhima_stand', 'bhima', 'bhima_calm', 1.3358, 1.9118, 0.5573, 0, [0.56, 0.145], [0.46, 0.07]),
  p('bhima_stand_angry', 'bhima', 'bhima_calm', 1.3358, 1.9118, 0.5573, 0, [0.56, 0.145], [0.46, 0.07]),
  p('bhima_stand_worry', 'bhima', 'bhima_calm', 1.3358, 1.9118, 0.5573, 0, [0.56, 0.145], [0.46, 0.07]),
  p('bhima_stand_shock', 'bhima', 'bhima_calm', 1.3358, 1.9118, 0.5573, 0, [0.56, 0.145], [0.46, 0.07]),
  p('bhima_stand_shame', 'bhima', 'bhima_calm', 1.3358, 1.9118, 0.5573, 0, [0.56, 0.145], [0.46, 0.07]),
  p('bhima_roar_nomace', 'bhima', 'bhima_roar', 1.971, 1.8607, 0.6694, 0, [0.62, 0.14], [0.55, 0.075]),
  p('dury_i1_asleep', 'dury', 'dury_down', 2.1187, 0.7586, 0.5168, 0, [0.185, 0.28], [0.82, 0.065]),
  p('dury_i1_awake', 'dury', 'dury_down', 2.1187, 0.7586, 0.5168, 0, [0.185, 0.28], [0.82, 0.065]),
  p('dury_i3_propped', 'dury', 'dury_propped', 1.9953, 1.3015, 0.4363, 0, [0.315, 0.25], [0.72, 0.06]),
  p('dury_i3_rage', 'dury', 'dury_propped', 1.9953, 1.3015, 0.4363, 0, [0.315, 0.25], [0.72, 0.06]),
  p('dury_i4_break', 'dury', 'dury_rising', 1.29, 1.322, 0.5, 0, [0.5, 0.14], [0.48, 0.07]),
  p('dury_i4_stand', 'dury', 'dury_proud', 1.29, 2.06, 0.5, 0, [0.5, 0.1], [0.5, 0.07]),
  p('dury_i5_shore', 'dury', 'dury_face', 2.0, 2.5, 0.5, 0, [0.52, 0.14], [0.6, 0.075]),
  p('dury_i5_fury', 'dury', 'dury_windO', 2.0, 2.5, 0.5, 0, [0.54, 0.15], [0.6, 0.075]),
  p('dury_i5_rage', 'dury', 'dury_roar', 2.0, 2.5, 0.5, 0, [0.54, 0.15], [0.6, 0.075]),
  p('dury_smile', 'dury', 'dury_propped', 1.9953, 1.3015, 0.4363, 0, [0.315, 0.25], [0.72, 0.06]),
];

/** Four pre-drawn expression heads, each aligned to its body plate. */
export const HEADS: StoryHead[] = [
  { id: 'bhima_k2_shock_head', who: 'bhima', body: 'bhima_k2_worry', w: 1.3358, h: 1.4706, ax: 0.5573, base: 0.4412, mouth: [0.5, 0.16] },
  { id: 'bhima_k2_rage_head', who: 'bhima', body: 'bhima_k2_worry', w: 1.3358, h: 1.4706, ax: 0.5573, base: 0.4412, mouth: [0.5, 0.16] },
  { id: 'dury_i1_awake_head', who: 'dury', body: 'dury_i1_asleep', w: 2.1187, h: 0.7586, ax: 0.5168, base: 0, mouth: [0.185, 0.28] },
  { id: 'dury_i3_rage_head', who: 'dury', body: 'dury_i3_propped', w: 1.9953, h: 1.3015, ax: 0.4363, base: 0, mouth: [0.315, 0.25] },
];

/** Complete support-cast plates baked from their single-piece rigs. */
export const SUPPORT_IDS = [
  'krishna_calm', 'krishna_smile', 'krishna_stern', 'krishna_worry', 'krishna_listen', 'krishna_shame', 'krishna_brace', 'krishna_restrain',
  'arjuna_calm', 'arjuna_stern', 'arjuna_worry', 'arjuna_shock', 'arjuna_shock_raise', 'arjuna_signal_raise', 'arjuna_signal_slap', 'arjuna_grief', 'arjuna_shame',
  'yudhi_calm', 'yudhi_worry', 'yudhi_grief', 'yudhi_shock', 'yudhi_shame', 'yudhi_call_point', 'yudhi_call_command', 'yudhi_scorn', 'yudhi_rebuke_point', 'yudhi_rebuke_command',
  'balarama_smile', 'balarama_worry', 'balarama_stand', 'balarama_accuse', 'balarama_rage', 'balarama_lunge', 'balarama_held', 'balarama_grief', 'balarama_turn', 'balarama_walkA', 'balarama_walkB',
] as const;

const supportWho = (id: string): CastWho => id.startsWith('krishna') ? 'krishna' : id.startsWith('arjuna') ? 'arjuna' : id.startsWith('yudhi') ? 'yudhishthira' : 'balarama';
export const SUPPORT_PLATES: StoryPlate[] = SUPPORT_IDS.map((id) => ({
  id, who: supportWho(id), kind: 'support', source: `rig:${supportWho(id)}`,
  w: 3.2, h: 2.6, ax: 0.5, base: 0, mouth: [0.66, 0.25], shadow: [0.48, 0.07],
}));

export const HEAD_IDS = new Set(HEADS.map((h) => h.id));
export const REUSED_IDS = new Set(REUSED);
export const NEW_IDS = new Set(NEW_PLATES.map((p) => p.id));
export const SUPPORT_SET = new Set<string>(SUPPORT_IDS);
export const PLATE_IDS = new Set([...REUSED_IDS, ...NEW_IDS, ...SUPPORT_SET, ...HEAD_IDS]);

/** Every story shot, on the drawn plate stage. */
export const STORY_SHOTS: StoryShot[] = [
  { id: 'I1', kind: 'intro', index: 0, len: 9, place: 'under', cues: [0.4, 6.6], plates: ['dury_i1_asleep', 'dury_i1_awake'], heads: ['dury_i1_awake_head'] },
  { id: 'I2', kind: 'intro', index: 1, len: 8.6, place: 'lake', cues: [0.35, 1.9, 5.2], plates: ['yudhi_call_point', 'yudhi_call_command', 'yudhi_scorn', 'krishna_calm', 'krishna_smile', 'arjuna_stern', 'bhima_stand'] },
  { id: 'I3', kind: 'intro', index: 2, len: 6.6, place: 'under', cues: [0.15, 0.45, 2.9, 5.6], plates: ['dury_i1_asleep', 'dury_i3_propped', 'dury_i3_rage'], heads: ['dury_i3_rage_head'] },
  { id: 'I4', kind: 'intro', index: 3, len: 3.1, place: 'lake', cues: [0.05, 0.35, 0.95], plates: ['dury_i4_break', 'dury_i4_stand'] },
  { id: 'I5', kind: 'intro', index: 4, len: 4.3, place: 'lake', cues: [0.5, 2.6], plates: ['dury_i5_shore', 'dury_i5_fury', 'dury_i5_rage'] },
  { id: 'I6', kind: 'intro', index: 5, len: 7, place: 'lake', cues: [0.3, 1.5, 3.6, 4, 6.1], plates: ['balarama_walkA', 'balarama_walkB', 'balarama_smile', 'balarama_worry', 'bhima_stand', 'dury_calm'] },
  { id: 'I7', kind: 'intro', index: 6, len: 7, place: 'sama', cues: [0.4, 4.5], plates: ['bhima_walkA', 'bhima_walkB', 'bhima_calm', 'dury_walkA', 'dury_walkB', 'dury_calm'] },
  { id: 'I8', kind: 'intro', index: 7, len: 7.2, place: 'sama', cues: [0.3, 3.2, 6.3], plates: ['bhima_stand', 'dury_proud', 'dury_calm'] },
  { id: 'I9', kind: 'intro', index: 8, len: 6.6, place: 'sama', cues: [0.3, 1.6, 3.3, 4.6, 5.4], plates: ['bhima_idle', 'bhima_windO', 'bhima_smash', 'dury_proud'] },
  { id: 'K1', kind: 'bhima', index: 0, len: 3.3, place: 'sama', cues: [0.15, 0.75, 1.26, 2.21], plates: ['krishna_calm', 'krishna_smile', 'arjuna_worry', 'arjuna_stern', 'arjuna_signal_raise', 'arjuna_signal_slap'] },
  { id: 'K2', kind: 'bhima', index: 1, len: 1.7, place: 'sama', cues: [0.4, 0.95], plates: ['bhima_k2_worry', 'bhima_k2_shock', 'bhima_k2_rage'], heads: ['bhima_k2_shock_head', 'bhima_k2_rage_head'] },
  { id: 'K3', kind: 'bhima', index: 2, len: 3.4, place: 'sama', cues: [0.3, 0.5, 0.66, 1.24, 1.5, 1.95, 2.3], plates: ['bhima_windO', 'bhima_smash', 'bhima_roar_nomace', 'dury_calm', 'dury_windO', 'dury_parried', 'dury_down'] },
  { id: 'K4', kind: 'bhima', index: 3, len: 10, place: 'sama', cues: [0.2, 0.8, 2.2, 3.6, 5.4, 7.4, 9.4], plates: ['dury_down', 'bhima_roar_nomace', 'bhima_stand', 'bhima_stand_shock', 'krishna_stern', 'arjuna_shock', 'arjuna_shock_raise', 'yudhi_shock', 'yudhi_worry'] },
  { id: 'K5', kind: 'bhima', index: 4, len: 7.4, place: 'sama', cues: [0.35, 0.95, 1.3, 2.9, 4.9, 7.1], plates: ['yudhi_grief', 'yudhi_rebuke_point', 'yudhi_rebuke_command', 'dury_i1_asleep', 'bhima_stand_angry', 'bhima_stand', 'bhima_stand_worry'] },
  { id: 'K6', kind: 'bhima', index: 5, len: 3, place: 'sama', cues: [0.15], plates: ['balarama_accuse', 'balarama_rage'] },
  { id: 'K7', kind: 'bhima', index: 6, len: 7.4, place: 'sama', cues: [0.1, 0.55, 0.82, 3.3, 4.7, 5.7], plates: ['bhima_stand_worry', 'balarama_lunge', 'balarama_held', 'balarama_grief', 'balarama_turn', 'balarama_walkA', 'balarama_walkB', 'krishna_stern', 'krishna_brace', 'krishna_restrain', 'krishna_worry'] },
  { id: 'K8', kind: 'bhima', index: 7, len: 12.2, place: 'sama', cues: [0.2, 1.1, 3.4, 6.1, 9.4], plates: ['dury_i1_asleep', 'dury_i3_propped', 'dury_i3_rage', 'dury_smile', 'krishna_listen', 'krishna_smile', 'krishna_calm'] },
  { id: 'K9', kind: 'bhima', index: 8, len: 10.4, place: 'sama', cues: [0.3, 3.2, 6.2, 6.7, 7, 9.9], plates: ['arjuna_worry', 'arjuna_shock', 'arjuna_shame', 'bhima_stand_worry', 'bhima_stand_shock', 'bhima_stand_shame', 'dury_i3_propped', 'dury_smile', 'yudhi_grief', 'yudhi_shock', 'yudhi_shame', 'krishna_calm', 'krishna_shame'] },
  { id: 'W1', kind: 'dury', index: 0, len: 2.3, place: 'sama', cues: [0.35, 0.85, 1.02, 1.3, 1.7], plates: ['dury_windO', 'dury_smash', 'bhima_calm', 'bhima_w1_hit', 'bhima_w1_fall'] },
  { id: 'W2', kind: 'dury', index: 1, len: 8.6, place: 'sama', cues: [0.4, 1.6, 2.6, 3.4, 4.6, 6.6, 8.1], plates: ['bhima_down', 'dury_calm', 'dury_roar', 'dury_proud', 'arjuna_shock', 'arjuna_grief', 'yudhi_grief', 'yudhi_shame', 'krishna_stern', 'krishna_shame'] },
];

export const STORY_SHOT_BY_PLACE: Record<string, ShotId> = Object.fromEntries(STORY_SHOTS.map((s) => [`${s.kind}:${s.index}`, s.id]));
