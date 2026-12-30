import { describe, expect, it } from 'vitest';
import {
  formatClock,
  generateBlindStructure,
  getMinutesUntilNextBreak,
  getPlayableLevelNumber,
  getRemainingMs,
} from '../blinds';

describe('blinds engine', () => {
  it('generates progressive blind structure with breaks and color-up tags', () => {
    const levels = generateBlindStructure({
      targetMinutes: 240,
      levelMinutes: 15,
      startingStack: 10000,
      smallestChip: 25,
      anteType: 'bba',
      includeBreaks: true,
      breakEveryLevels: 4,
      breakMinutes: 10,
      chipDenoms: [25, 100, 500, 1000, 5000],
    });

    const playable = levels.filter((l) => !l.isBreak);
    const breaks = levels.filter((l) => l.isBreak);

    expect(playable.length).toBeGreaterThanOrEqual(14);
    expect(breaks.length).toBeGreaterThanOrEqual(2);
    // Monotonically increasing blinds
    for (let i = 1; i < playable.length; i++) {
      expect(playable[i].sb).toBeGreaterThan(playable[i - 1].sb);
      expect(playable[i].bb).toBe(playable[i].sb * 2);
    }
    // BBA kicks in by level 3
    expect(playable[0].ante).toBe(0);
    expect(playable[2].ante).toBe(playable[2].bb);
    // At least one break triggers color-up for 25 chips
    expect(breaks.some((b) => b.colorUpChip === 25)).toBe(true);
  });

  it('computes drift-free remaining ms using anchor timestamp', () => {
    const base = 1_700_000_000_000;
    const runningClock = {
      levelIndex: 0,
      isRunning: true,
      remainingMsAtAnchor: 900_000, // 15 min
      anchorTimestamp: base,
    };
    expect(getRemainingMs(runningClock, base + 125_000)).toBe(775_000);
    expect(getRemainingMs(runningClock, base + 1_000_000)).toBe(0);

    const pausedClock = {
      levelIndex: 0,
      isRunning: false,
      remainingMsAtAnchor: 400_000,
      anchorTimestamp: null,
    };
    expect(getRemainingMs(pausedClock, base + 999_999)).toBe(400_000);
  });

  it('formats clock and computes playable level index & minutes until break', () => {
    expect(formatClock(90_000)).toBe('01:30');
    expect(formatClock(5_100)).toBe('00:06');
    expect(formatClock(0)).toBe('00:00');

    const levels = generateBlindStructure({
      targetMinutes: 180,
      levelMinutes: 15,
      startingStack: 10000,
      smallestChip: 25,
      anteType: 'none',
      includeBreaks: true,
      breakEveryLevels: 4,
    });
    expect(getPlayableLevelNumber(levels, 4)).toBe(0); // break
    expect(getPlayableLevelNumber(levels, 5)).toBe(5);
    const mins = getMinutesUntilNextBreak(
      levels,
      { levelIndex: 0, isRunning: false, remainingMsAtAnchor: 15 * 60000, anchorTimestamp: null },
      Date.now(),
    );
    expect(mins).toBe(60);
  });
});
