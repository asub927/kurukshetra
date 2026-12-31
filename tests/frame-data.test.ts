import { describe, expect, it } from 'vitest';
import { FIGHTERS, frameData, total, type FighterId } from '../src/sim/moves.ts';

const ids = Object.keys(FIGHTERS) as FighterId[];

describe('authoritative frame data', () => {
  it('gives every move one complete integer window at 60 Hz', () => {
    for (const id of ids) {
      for (const [key, move] of Object.entries(FIGHTERS[id].moves)) {
        expect(move.id).toBe(key);
        for (const value of [move.startup, move.active, move.recovery, move.stop]) {
          expect(Number.isInteger(value)).toBe(true);
        }
        expect(move.startup).toBeGreaterThan(0);
        expect(move.active).toBeGreaterThan(0);
        expect(move.recovery).toBeGreaterThan(0);
        expect(move.stop).toBeGreaterThanOrEqual(3);
        expect(move.stop).toBeLessThanOrEqual(6);
        expect(total(move)).toBe(move.startup + move.active + move.recovery);
      }
    }
  });

  it('derives the inclusive active updates and total from the same move record', () => {
    expect(frameData(FIGHTERS.bhima.moves['light1']!)).toEqual({
      startup: 9,
      active: 3,
      recovery: 17,
      total: 29,
      activeStart: 10,
      activeEnd: 12,
      hitStop: 3,
    });

    for (const id of ids) {
      for (const move of Object.values(FIGHTERS[id].moves)) {
        const data = frameData(move);
        expect(data.activeStart).toBe(move.startup + 1);
        expect(data.activeEnd).toBe(move.startup + move.active);
        expect(data.activeEnd).toBeLessThan(data.total);
        expect(data.total).toBe(total(move));
        expect(data.hitStop).toBe(move.stop);
      }
    }
  });

  it('builds both fighters from one table without sharing mutable move records', () => {
    for (const key of Object.keys(FIGHTERS.bhima.moves)) {
      const bhima = FIGHTERS.bhima.moves[key]!;
      const duryodhana = FIGHTERS.duryodhana.moves[key]!;
      expect(duryodhana).not.toBe(bhima);
      expect(duryodhana.active).toBe(bhima.active);
      expect(duryodhana.stop).toBe(bhima.stop);
      expect(duryodhana.dmg).toBe(bhima.dmg);
      expect(duryodhana.startup).toBeLessThanOrEqual(bhima.startup);
      expect(duryodhana.recovery).toBeLessThanOrEqual(bhima.recovery);
    }
  });
});