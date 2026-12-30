import { describe, expect, it } from 'vitest';
import {
  applyMoves,
  assignRandomSeats,
  assignSequentialSeats,
  computeBalanceRecommendation,
  countTablePlayers,
  removePlayerFromTables,
  seatLatePlayer,
} from '../seating';
import type { Player } from '../types';

function makePlayers(count: number): Player[] {
  return Array.from({ length: count }, (_, i) => ({
    id: `p${i + 1}`,
    name: `Player ${i + 1}`,
    paid: true,
    rebuys: 0,
    addon: false,
    status: 'active',
    bountiesWon: 0,
    bountyValueWon: 0,
    joinedAt: 0,
  }));
}

describe('seating engine', () => {
  it.each([5, 12, 20, 30])('distributes %i players evenly across tables', (n) => {
    const players = makePlayers(n);
    const maxSeats = 9;
    const tables = assignRandomSeats(players.map((p) => p.id), maxSeats, () => 0.42);
    expect(tables.length).toBe(Math.ceil(n / maxSeats));

    const counts = tables.map(countTablePlayers);
    expect(counts.reduce((a, b) => a + b, 0)).toBe(n);
    expect(Math.max(...counts) - Math.min(...counts)).toBeLessThanOrEqual(1);
    expect(computeBalanceRecommendation(tables, players, maxSeats)).toBeNull();
  });

  it('seats late player on the smallest table', () => {
    const players = makePlayers(11);
    const maxSeats = 9;
    let tables = assignRandomSeats(players.map((p) => p.id), maxSeats, () => 0.3);
    expect(tables.map(countTablePlayers).sort()).toEqual([5, 6]);

    tables = seatLatePlayer(tables, 'p12', maxSeats, () => 0.1);
    expect(tables.map(countTablePlayers).sort()).toEqual([6, 6]);
  });

  it('recommends a balance move when table counts differ by >= 2', () => {
    const players = makePlayers(12);
    const maxSeats = 9;
    // 8 on T1, 4 on T2 -> cannot break (12 > 9), must balance to 6/6
    const tables = [
      {
        id: 't1',
        tableNumber: 1,
        seats: Array.from({ length: 9 }, (_, i) => ({ seatNumber: i + 1, playerId: i < 8 ? `p${i + 1}` : null })),
      },
      {
        id: 't2',
        tableNumber: 2,
        seats: Array.from({ length: 9 }, (_, i) => ({ seatNumber: i + 1, playerId: i < 4 ? `p${i + 9}` : null })),
      },
    ];

    const rec = computeBalanceRecommendation(tables, players, maxSeats);
    expect(rec).not.toBeNull();
    expect(rec?.type).toBe('balance_move');
    expect(rec?.moves.length).toBe(2);

    const balanced = applyMoves(tables, rec!.moves);
    expect(balanced.map(countTablePlayers)).toEqual([6, 6]);
  });

  it('recommends breaking a table down to Final Table when players fit', () => {
    const players = makePlayers(10);
    let tables = assignRandomSeats(players.map((p) => p.id), 9, () => 0.5);
    // Eliminate one player -> 9 left across 2 tables -> should break to 1 Final Table!
    tables = removePlayerFromTables(tables, 'p1');
    const rec = computeBalanceRecommendation(tables, players, 9);
    expect(rec).not.toBeNull();
    expect(rec?.type).toBe('break_table');

    const finalTables = applyMoves(tables, rec!.moves);
    expect(finalTables.length).toBe(1);
    expect(countTablePlayers(finalTables[0])).toBe(9);
  });

  it.each([10, 20, 30])('assigns %i players sequentially across balanced tables', (n) => {
    const players = makePlayers(n);
    const tables = assignSequentialSeats(players.map((p) => p.id), 9);
    expect(tables.length).toBe(Math.ceil(n / 9));
    const counts = tables.map(countTablePlayers);
    expect(counts.reduce((a, b) => a + b, 0)).toBe(n);
    expect(Math.max(...counts) - Math.min(...counts)).toBeLessThanOrEqual(1);
  });
});
