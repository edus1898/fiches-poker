import { describe, expect, it } from 'vitest';
import {
  calculateChipChop,
  calculateICM,
  calculatePayouts,
  computeTotalChipsInPlay,
  suggestPayoutPercentages,
} from '../payouts';
import type { Player, TournamentConfig } from '../types';

describe('payouts & ICM engine', () => {
  it.each([123, 250, 333, 470, 815, 1000])(
    'strictly preserves netPrizePool=%i after rounding',
    (pool) => {
      const pcts = suggestPayoutPercentages(18);
      const slots = calculatePayouts(pool, pcts, 5);
      const sum = slots.reduce((s, x) => s + x.amount, 0);
      expect(sum).toBe(pool);
      expect(slots.every((s) => s.amount >= 0)).toBe(true);
    },
  );

  it('scales paid places from small to large tournaments', () => {
    expect(suggestPayoutPercentages(6).length).toBe(2);
    expect(suggestPayoutPercentages(10).length).toBe(3);
    expect(suggestPayoutPercentages(20).length).toBe(4);
    expect(suggestPayoutPercentages(30).length).toBe(5);
  });

  it('computes exact Malmuth-Harville ICM equity summing to total pool', () => {
    const payouts = [500, 300, 200];
    const players = [
      { playerId: '1', name: 'Leader', chips: 60000 },
      { playerId: '2', name: 'Mid', chips: 30000 },
      { playerId: '3', name: 'Short', chips: 10000 },
    ];
    const icm = calculateICM(payouts, players);
    const total = Math.round(icm.reduce((s, r) => s + r.amount, 0) * 100) / 100;
    expect(total).toBe(1000);
    // Fundamental ICM property: chip leader equity < pure chip chop equity when payouts are flat-ish
    const chop = calculateChipChop(1000, players);
    expect(icm[0].amount).toBeLessThan(chop[0].amount);
    expect(icm[2].amount).toBeGreaterThan(chop[2].amount);
  });

  it('chip chop strictly sums to prize pool', () => {
    const res = calculateChipChop(333, [
      { playerId: '1', name: 'A', chips: 11111 },
      { playerId: '2', name: 'B', chips: 22222 },
      { playerId: '3', name: 'C', chips: 33333 },
    ]);
    const total = Math.round(res.reduce((s, r) => s + r.amount, 0) * 100) / 100;
    expect(total).toBe(333);
  });

  it('computes total chips in play including distinct rebuyChips and addonChips', () => {
    const config = {
      startingStack: 10000,
      rebuyChips: 12000,
      addonChips: 15000,
    } as TournamentConfig;
    const players: Player[] = [
      { id: '1', name: 'A', paid: true, rebuys: 2, addon: true, status: 'active', bountiesWon: 0, bountyValueWon: 0, joinedAt: 0 },
      { id: '2', name: 'B', paid: true, rebuys: 0, addon: false, status: 'active', bountiesWon: 0, bountyValueWon: 0, joinedAt: 0 },
    ];
    // 2*10000 + 2*12000 + 1*15000 = 59000
    expect(computeTotalChipsInPlay(config, players)).toBe(59000);
  });
});
