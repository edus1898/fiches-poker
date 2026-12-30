import { describe, expect, it } from 'vitest';
import { calculateColorUp, calculateStartingStacks, createDefaultChipSets } from '../chips';

describe('chips engine', () => {
  it('allocates exact starting stack without exceeding physical inventory', () => {
    const set500 = createDefaultChipSets().find((c) => c.id === 'set-500')!;
    const res = calculateStartingStacks({
      chipSet: set500,
      playerCount: 10,
      expectedRebuys: 2,
      targetStack: 10000,
    });

    expect(res.stackPerPlayer).toBe(10000);
    expect(res.hasShortage).toBe(false);
    for (const row of res.rows) {
      expect(row.usedForPlayers + row.reservedForRebuys + row.remainingInBank).toBe(row.denom.ownedCount);
      expect(row.remainingInBank).toBeGreaterThanOrEqual(0);
    }
  });

  it('warns on shortage for large fields with small chip case', () => {
    const set300 = createDefaultChipSets().find((c) => c.id === 'set-300')!;
    const res = calculateStartingStacks({
      chipSet: set300,
      playerCount: 30,
      expectedRebuys: 5,
      targetStack: 10000,
    });

    expect(res.hasShortage).toBe(true);
    expect(res.warnings.length).toBeGreaterThan(0);
    expect(res.stackPerPlayer).toBeLessThan(10000);
  });

  it('calculates color-up replacement chips cleanly', () => {
    const set500 = createDefaultChipSets().find((c) => c.id === 'set-500')!;
    const plan = calculateColorUp({
      chipSet: set500,
      activePlayers: 10,
      chipToRemoveValue: 25,
      estimatedChipsPerPlayer: 8,
    });
    expect(plan).not.toBeNull();
    expect(plan?.totalChipsInPlay).toBe(80);
    expect(plan?.totalValueInPlay).toBe(2000);
    expect(plan?.canCoverWithBank).toBe(true);
    expect(plan?.replacementBreakdown.reduce((s, r) => s + r.value, 0)).toBe(2000);
  });
});
