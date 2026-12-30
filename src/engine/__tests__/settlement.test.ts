import { describe, expect, it } from 'vitest';
import { calculateMinimumTransfers, computeCashSummary } from '../settlement';
import type { CashPlayer } from '../types';

describe('cash settlement engine', () => {
  it('computes minimum transfers and zeroes out every player balance', () => {
    const balances = [
      { playerId: 'a', name: 'A', net: 75 },
      { playerId: 'b', name: 'B', net: 25 },
      { playerId: 'c', name: 'C', net: -40 },
      { playerId: 'd', name: 'D', net: -60 },
    ];
    const transfers = calculateMinimumTransfers(balances);
    expect(transfers.length).toBeLessThanOrEqual(3);

    const ledger = new Map(balances.map((b) => [b.playerId, b.net]));
    for (const tr of transfers) {
      ledger.set(tr.fromId, (ledger.get(tr.fromId) ?? 0) + tr.amount);
      ledger.set(tr.toId, (ledger.get(tr.toId) ?? 0) - tr.amount);
    }
    for (const val of ledger.values()) {
      expect(Math.abs(val)).toBeLessThan(0.01);
    }
  });

  it('detects bank discrepancies accurately', () => {
    const players: CashPlayer[] = [
      { id: '1', name: 'Marco', buyIns: [{ id: 'b1', amount: 25, timestamp: 0, paid: true }], cashOut: 40, isActive: true },
      { id: '2', name: 'Luca', buyIns: [{ id: 'b2', amount: 25, timestamp: 0, paid: true }], cashOut: 5, isActive: true },
    ];
    const summary = computeCashSummary(players);
    expect(summary.totalBuyIn).toBe(50);
    expect(summary.totalCashOut).toBe(45);
    expect(summary.discrepancy).toBe(-5);
    expect(summary.allCounted).toBe(true);
  });
});
