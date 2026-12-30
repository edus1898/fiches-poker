import type { BalanceRecommendation, Player, Seat, SeatMove, Table } from './types';

function shuffle<T>(items: T[], rng: () => number = Math.random): T[] {
  const arr = [...items];
  for (let i = arr.length - 1; i > 0; i--) {
    const j = Math.floor(rng() * (i + 1));
    [arr[i], arr[j]] = [arr[j], arr[i]];
  }
  return arr;
}

export function countTablePlayers(table: Table): number {
  return table.seats.reduce((acc, s) => acc + (s.playerId ? 1 : 0), 0);
}

export function getPlayerSeatMap(tables: Table[]): Record<string, { tableNumber: number; seatNumber: number }> {
  const map: Record<string, { tableNumber: number; seatNumber: number }> = {};
  for (const table of tables) {
    for (const seat of table.seats) {
      if (seat.playerId) {
        map[seat.playerId] = { tableNumber: table.tableNumber, seatNumber: seat.seatNumber };
      }
    }
  }
  return map;
}

/**
 * Evenly assigns active players across ceil(N / maxSeatsPerTable) tables with shuffled seats.
 */
export function assignRandomSeats(
  activePlayerIds: string[],
  maxSeatsPerTable: number,
  rng: () => number = Math.random,
): Table[] {
  const maxSeats = Math.max(2, Math.min(10, maxSeatsPerTable));
  const shuffled = shuffle(activePlayerIds, rng);

  if (shuffled.length === 0) {
    return [
      {
        id: 'table-1',
        tableNumber: 1,
        seats: Array.from({ length: maxSeats }, (_, idx) => ({ seatNumber: idx + 1, playerId: null })),
      },
    ];
  }

  const numTables = Math.ceil(shuffled.length / maxSeats);
  const tables: Table[] = Array.from({ length: numTables }, (_, tIdx) => ({
    id: `table-${tIdx + 1}`,
    tableNumber: tIdx + 1,
    seats: Array.from({ length: maxSeats }, (_, sIdx) => ({ seatNumber: sIdx + 1, playerId: null })),
  }));

  // Track shuffled open seat order per table so seats look genuinely random
  const openSeatOrders = tables.map((t) =>
    shuffle(
      t.seats.map((s) => s.seatNumber),
      rng,
    ),
  );
  const cursors = tables.map(() => 0);

  // Round-robin distribution guarantees tables differ by at most 1 player
  shuffled.forEach((pid, idx) => {
    const tIdx = idx % numTables;
    const seatNumber = openSeatOrders[tIdx][cursors[tIdx]++];
    const seat = tables[tIdx].seats.find((s) => s.seatNumber === seatNumber);
    if (seat) seat.playerId = pid;
  });

  return tables;
}

/**
 * Evenly distributes active players across ceil(N / maxSeatsPerTable) tables in order (no shuffling).
 */
export function assignSequentialSeats(
  activePlayerIds: string[],
  maxSeatsPerTable: number,
): Table[] {
  const maxSeats = Math.max(2, Math.min(10, maxSeatsPerTable));
  if (activePlayerIds.length === 0) {
    return [
      {
        id: 'table-1',
        tableNumber: 1,
        seats: Array.from({ length: maxSeats }, (_, idx) => ({ seatNumber: idx + 1, playerId: null })),
      },
    ];
  }

  const numTables = Math.ceil(activePlayerIds.length / maxSeats);
  const tables: Table[] = Array.from({ length: numTables }, (_, tIdx) => ({
    id: `table-${tIdx + 1}`,
    tableNumber: tIdx + 1,
    seats: Array.from({ length: maxSeats }, (_, sIdx) => ({ seatNumber: sIdx + 1, playerId: null })),
  }));

  activePlayerIds.forEach((pid, idx) => {
    const tIdx = Math.floor(idx / maxSeats);
    const sIdx = idx % maxSeats;
    const seat = tables[tIdx]?.seats[sIdx];
    if (seat) seat.playerId = pid;
  });

  // Balance tables so they differ by at most 1 player (round-robin if uneven)
  if (numTables > 1) {
    const counts = tables.map(countTablePlayers);
    if (Math.max(...counts) - Math.min(...counts) >= 2) {
      const balanced: Table[] = Array.from({ length: numTables }, (_, tIdx) => ({
        id: `table-${tIdx + 1}`,
        tableNumber: tIdx + 1,
        seats: Array.from({ length: maxSeats }, (_, sIdx) => ({ seatNumber: sIdx + 1, playerId: null })),
      }));
      const cursors = balanced.map(() => 0);
      activePlayerIds.forEach((pid, idx) => {
        const tIdx = idx % numTables;
        balanced[tIdx].seats[cursors[tIdx]++].playerId = pid;
      });
      return balanced;
    }
  }

  return tables;
}

/**
 * Seats a late-registering or re-entering player into the open seat of the smallest table.
 * Opens a new table if all existing tables are full.
 */
export function seatLatePlayer(
  tables: Table[],
  playerId: string,
  maxSeatsPerTable: number,
  rng: () => number = Math.random,
): Table[] {
  const maxSeats = Math.max(2, Math.min(10, maxSeatsPerTable));
  const cloned: Table[] = tables.map((t) => ({
    ...t,
    seats: t.seats.map((s) => ({ ...s })),
  }));

  // Avoid duplicate seating
  for (const t of cloned) {
    if (t.seats.some((s) => s.playerId === playerId)) return cloned;
  }

  // Sort tables by player count ascending
  const withOpenSeats = cloned
    .filter((t) => t.seats.some((s) => s.playerId === null))
    .sort((a, b) => countTablePlayers(a) - countTablePlayers(b));

  if (withOpenSeats.length === 0) {
    const nextNum = cloned.reduce((max, t) => Math.max(max, t.tableNumber), 0) + 1;
    const newSeats: Seat[] = Array.from({ length: maxSeats }, (_, idx) => ({
      seatNumber: idx + 1,
      playerId: null,
    }));
    const randomSeatIdx = Math.floor(rng() * maxSeats);
    newSeats[randomSeatIdx].playerId = playerId;
    cloned.push({ id: `table-${nextNum}`, tableNumber: nextNum, seats: newSeats });
    return cloned;
  }

  const target = withOpenSeats[0];
  const openSeats = target.seats.filter((s) => s.playerId === null);
  const chosen = openSeats[Math.floor(rng() * openSeats.length)];
  chosen.playerId = playerId;
  return cloned;
}

/**
 * Removes a player from any seat (e.g. when eliminated or deleted).
 * Drops completely empty tables only if other tables remain.
 */
export function removePlayerFromTables(tables: Table[], playerId: string): Table[] {
  const updated = tables.map((t) => ({
    ...t,
    seats: t.seats.map((s) => (s.playerId === playerId ? { ...s, playerId: null } : { ...s })),
  }));

  const nonEmpty = updated.filter((t) => countTablePlayers(t) > 0);
  if (nonEmpty.length === 0) return updated.slice(0, 1);
  return nonEmpty;
}

/**
 * Re-checks active tables and proposes either a full table break or a 1+ player balance move.
 * Returns null if tables are already balanced.
 */
export function computeBalanceRecommendation(
  tables: Table[],
  players: Player[],
  maxSeatsPerTable: number,
): BalanceRecommendation | null {
  const activeTables = tables.filter((t) => countTablePlayers(t) > 0);
  if (activeTables.length <= 1) return null;

  const playerMap = new Map(players.map((p) => [p.id, p]));
  const getName = (pid: string) => playerMap.get(pid)?.name ?? 'Giocatore';

  const totalSeated = activeTables.reduce((acc, t) => acc + countTablePlayers(t), 0);
  const maxSeats = Math.max(2, maxSeatsPerTable);

  // Priority 1: Table break if all remaining players fit on (openTables - 1) tables
  if (totalSeated <= (activeTables.length - 1) * maxSeats) {
    const sortedAsc = [...activeTables].sort((a, b) => {
      const diff = countTablePlayers(a) - countTablePlayers(b);
      return diff !== 0 ? diff : b.tableNumber - a.tableNumber; // break highest-numbered on tie
    });
    const tableToBreak = sortedAsc[0];
    const remainingTables = sortedAsc.slice(1).map((t) => ({
      tableNumber: t.tableNumber,
      openSeats: t.seats.filter((s) => s.playerId === null).map((s) => s.seatNumber),
      count: countTablePlayers(t),
    }));

    const moves: SeatMove[] = [];
    const playersToMove = tableToBreak.seats.filter((s) => s.playerId !== null);

    for (const srcSeat of playersToMove) {
      // Pick remaining table with fewest players that still has an open seat
      remainingTables.sort((a, b) => a.count - b.count);
      const target = remainingTables.find((t) => t.openSeats.length > 0);
      if (!target || !srcSeat.playerId) break;
      const toSeat = target.openSeats.shift()!;
      target.count++;
      moves.push({
        playerId: srcSeat.playerId,
        playerName: getName(srcSeat.playerId),
        fromTable: tableToBreak.tableNumber,
        fromSeat: srcSeat.seatNumber,
        toTable: target.tableNumber,
        toSeat,
      });
    }

    if (moves.length > 0) {
      return {
        type: 'break_table',
        sourceTableNumber: tableToBreak.tableNumber,
        moves,
      };
    }
  }

  // Priority 2: Balance move if max table count - min table count >= 2
  const sim = activeTables.map((t) => ({
    tableNumber: t.tableNumber,
    occupied: t.seats.filter((s) => s.playerId !== null).map((s) => ({ ...s })),
    open: t.seats.filter((s) => s.playerId === null).map((s) => s.seatNumber),
  }));

  const moves: SeatMove[] = [];
  let safety = 0;
  while (safety++ < 50) {
    sim.sort((a, b) => a.occupied.length - b.occupied.length);
    const smallest = sim[0];
    const largest = sim[sim.length - 1];
    if (largest.occupied.length - smallest.occupied.length < 2) break;
    if (smallest.open.length === 0 || largest.occupied.length === 0) break;

    const movingSeat = largest.occupied.pop()!;
    const destSeat = smallest.open.shift()!;
    if (!movingSeat.playerId) break;

    smallest.occupied.push({ seatNumber: destSeat, playerId: movingSeat.playerId });
    moves.push({
      playerId: movingSeat.playerId,
      playerName: getName(movingSeat.playerId),
      fromTable: largest.tableNumber,
      fromSeat: movingSeat.seatNumber,
      toTable: smallest.tableNumber,
      toSeat: destSeat,
    });
  }

  if (moves.length === 0) return null;
  return { type: 'balance_move', moves };
}

/**
 * Applies a list of seat moves atomically and removes any emptied tables.
 */
export function applyMoves(tables: Table[], moves: SeatMove[]): Table[] {
  const cloned: Table[] = tables.map((t) => ({
    ...t,
    seats: t.seats.map((s) => ({ ...s })),
  }));

  for (const m of moves) {
    const srcTable = cloned.find((t) => t.tableNumber === m.fromTable);
    const dstTable = cloned.find((t) => t.tableNumber === m.toTable);
    if (!srcTable || !dstTable) continue;
    const srcSeat = srcTable.seats.find((s) => s.seatNumber === m.fromSeat);
    const dstSeat = dstTable.seats.find((s) => s.seatNumber === m.toSeat);
    if (!srcSeat || !dstSeat) continue;
    if (srcSeat.playerId !== m.playerId) continue;
    srcSeat.playerId = null;
    dstSeat.playerId = m.playerId;
  }

  const nonEmpty = cloned.filter((t) => countTablePlayers(t) > 0);
  return nonEmpty.length > 0 ? nonEmpty : cloned.slice(0, 1);
}

/**
 * Swaps two seat positions (supports moving a player to an empty seat or swapping two players).
 */
export function swapSeats(
  tables: Table[],
  from: { tableNumber: number; seatNumber: number },
  to: { tableNumber: number; seatNumber: number },
): Table[] {
  const cloned: Table[] = tables.map((t) => ({
    ...t,
    seats: t.seats.map((s) => ({ ...s })),
  }));
  const tA = cloned.find((t) => t.tableNumber === from.tableNumber);
  const tB = cloned.find((t) => t.tableNumber === to.tableNumber);
  if (!tA || !tB) return cloned;
  const sA = tA.seats.find((s) => s.seatNumber === from.seatNumber);
  const sB = tB.seats.find((s) => s.seatNumber === to.seatNumber);
  if (!sA || !sB) return cloned;
  const tmp = sA.playerId;
  sA.playerId = sB.playerId;
  sB.playerId = tmp;
  const nonEmpty = cloned.filter((t) => countTablePlayers(t) > 0);
  return nonEmpty.length > 0 ? nonEmpty : cloned.slice(0, 1);
}
