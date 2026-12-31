export type FighterId = 'bhima' | 'duryodhana';
export type Guard = 'any' | 'stand' | 'crouch' | 'none';
export interface Move {
  id: string; name: string; clip: string;
  startup: number; active: number; recovery: number;
  dmg: number; stun: number; bstun: number; push: number; bpush: number;
  reach: number; y0: number; y1: number; guard: Guard;
  /** forward travel during startup, metres */ lunge: number;
  stop: number; gain: number; cost: number;
  launch?: [number, number]; knock?: boolean; forbidden?: boolean; air?: boolean; throws?: boolean; armor?: boolean; big?: boolean; /** leaping blows miss from this frame until the blow is spent */ ducks?: number;
  /** moves this one may cancel into after touching the opponent */ into: string[];
}
const m = (id: string, name: string, clip: string, o: Partial<Move>): Move => ({
  id, name, clip, startup: 9, active: 3, recovery: 16, dmg: 50, stun: 18, bstun: 11, push: 0.35, bpush: 0.3, reach: 1.55, y0: 0.9, y1: 2, guard: 'any', lunge: 0.2, stop: 4, gain: 8, cost: 0, into: [], ...o,
});

/** Frame data at 60 Hz. Hit stop runs 3 to 6 frames, 50 to 100 ms, and rises with damage. */
const BASE: Move[] = [
  m('light1', 'Mace jab', 'light1', { into: ['light2', 'heavy', 'swing', 'launch', 'rush', 'super', 'kick'], stop: 3 }),
  m('light2', 'Falling mace', 'light2', { startup: 11, dmg: 55, stun: 21, into: ['light3', 'heavy', 'swing', 'launch', 'rush', 'super'], stop: 3 }),
  m('light3', 'Closing blow', 'light3', { startup: 13, recovery: 24, dmg: 80, stun: 30, knock: true, push: 0.5, lunge: 0.4, stop: 5 }),
  m('crouch', 'Rising strike', 'low', { startup: 8, active: 5, recovery: 21, dmg: 55, reach: 1.6, y0: 0.8, y1: 3, ducks: 2, into: ['launch', 'rush', 'super'], stop: 4 }),
  m('heavy', 'Splitting blow', 'chop', { startup: 19, active: 4, recovery: 26, dmg: 125, stun: 32, bstun: 18, reach: 1.7, push: 0.6, lunge: 0.5, stop: 6, gain: 14, big: true, into: ['rush', 'super'] }),
  m('swing', 'Wheeling mace', 'side', { startup: 22, active: 4, recovery: 27, dmg: 140, stun: 34, bstun: 20, reach: 1.85, push: 1.1, bpush: 0.8, lunge: 0.55, stop: 6, gain: 14, knock: true, launch: [3.6, 2.6], big: true }),
  m('launch', 'Earth to sky', 'launch', { startup: 15, active: 4, recovery: 30, dmg: 85, stun: 40, reach: 1.5, y0: 0.7, y1: 2.9, launch: [1.0, 6.6], lunge: 0.35, stop: 6, gain: 12, big: true, into: ['rush', 'super'] }),
  m('thigh', 'Forbidden blow', 'thigh', { startup: 16, active: 4, recovery: 28, dmg: 150, stun: 40, bstun: 16, reach: 1.65, y0: 0, y1: 0.95, guard: 'crouch', lunge: 0.4, stop: 6, gain: 34, knock: true, forbidden: true, big: true }),
  m('kick', 'Lion kick', 'kick', { startup: 13, active: 4, recovery: 20, dmg: 60, stun: 22, bstun: 14, reach: 1.15, push: 1.3, bpush: 0.9, lunge: 0.45, stop: 5 }),
  m('air', 'Leaping smash', 'heavy', { startup: 9, active: 9, recovery: 12, dmg: 95, stun: 26, bstun: 15, reach: 1.45, y0: -0.5, y1: 1.7, guard: 'stand', lunge: 0, stop: 5, air: true }),
  m('throw', 'Wrestler\'s hold', 'launch', { startup: 12, active: 2, recovery: 32, dmg: 120, reach: 0.95, guard: 'none', throws: true, lunge: 0.15, stop: 5, launch: [2.4, 4.4], gain: 12 }),
  m('rush', 'Charge', 'rush', { startup: 17, active: 5, recovery: 25, dmg: 120, stun: 34, bstun: 17, reach: 1.7, lunge: 1.9, push: 0.7, knock: true, launch: [2.6, 3.8], stop: 6, gain: 0, cost: 33, armor: true, big: true }),
  m('super', '', 'heavy', { startup: 16, active: 5, recovery: 34, dmg: 310, stun: 50, bstun: 26, reach: 2.0, y0: 0, y1: 3, lunge: 1.2, push: 1, knock: true, launch: [3.4, 4.6], stop: 6, gain: 0, cost: 100, armor: true, big: true }),
];

export interface FighterDef { id: FighterId; name: string; epithet: string; walk: number; back: number; power: number; speed: number; superName: string; moves: Record<string, Move> }
function table(speed: number, superName: string): Record<string, Move> {
  const o: Record<string, Move> = {};
  for (const b of BASE) o[b.id] = { ...b, startup: Math.max(5, Math.round(b.startup / speed)), recovery: Math.round(b.recovery / speed), name: b.id === 'super' ? superName : b.name };
  return o;
}
/** Bhima is the stronger man, Duryodhana the better drilled: he practised for thirteen years. */
export const FIGHTERS: Record<FighterId, FighterDef> = {
  bhima: { id: 'bhima', name: 'BHIMA', epithet: 'Son of the Wind', walk: 1.75, back: 1.35, power: 1.15, speed: 0.95, superName: 'Fury of Vayu', moves: table(0.95, 'Fury of Vayu') },
  duryodhana: { id: 'duryodhana', name: 'DURYODHANA', epithet: 'King of the Kauravas', walk: 2.0, back: 1.6, power: 0.98, speed: 1.07, superName: 'Kaushika Leap', moves: table(1.07, 'Kaushika Leap') },
};
export const total = (k: Move): number => k.startup + k.active + k.recovery;

export interface FrameData {
  startup: number;
  active: number;
  recovery: number;
  total: number;
  /** First and last fixed update that can make contact, one-based. */
  activeStart: number;
  activeEnd: number;
  hitStop: number;
}

/** The frame contract for a move, derived from the authoritative table. */
export const frameData = (k: Move): FrameData => ({
  startup: k.startup,
  active: k.active,
  recovery: k.recovery,
  total: total(k),
  activeStart: k.startup + 1,
  activeEnd: k.startup + k.active,
  hitStop: k.stop,
});
