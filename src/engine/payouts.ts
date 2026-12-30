import type { TournamentConfig, Player } from './types';

export interface PayoutSlot {
  place: number;
  percentage: number;
  amount: number;
}

export interface PrizePoolSummary {
  totalBuyIns: number;
  totalRebuys: number;
  totalAddons: number;
  totalEntries: number; // initial buy-ins + rebuys
  grossPool: number;
  houseFeeTotal: number;
  bountyPool: number;
  netPrizePool: number;
}

export function computePrizePool(config: TournamentConfig, players: Player[]): PrizePoolSummary {
  const totalBuyIns = players.length;
  const totalRebuys = players.reduce((s, p) => s + p.rebuys, 0);
  const totalAddons = players.reduce((s, p) => s + (p.addon ? 1 : 0), 0);
  const totalEntries = totalBuyIns + totalRebuys;

  const grossPool =
    totalBuyIns * config.buyIn +
    totalRebuys * config.rebuyCost +
    totalAddons * config.addonCost;

  const houseFeeTotal = totalEntries * Math.max(0, config.houseFeePerBuyIn);
  const bountyPool =
    config.bountyMode !== 'none'
      ? totalBuyIns * Math.max(0, config.bountyAmount) +
        (config.bountyMode === 'progressive' ? totalRebuys * Math.max(0, config.bountyAmount) : 0)
      : 0;

  const netPrizePool = Math.max(0, grossPool - houseFeeTotal - bountyPool);

  return {
    totalBuyIns,
    totalRebuys,
    totalAddons,
    totalEntries,
    grossPool,
    houseFeeTotal,
    bountyPool,
    netPrizePool,
  };
}

/**
 * Computes exact total chips in play accounting for starting stacks, distinct rebuy chips, and add-on chips.
 */
export function computeTotalChipsInPlay(config: TournamentConfig, players: Player[]): number {
  const totalBuyIns = players.length;
  const totalRebuys = players.reduce((s, p) => s + p.rebuys, 0);
  const totalAddons = players.reduce((s, p) => s + (p.addon ? 1 : 0), 0);
  const rebuyChips = config.rebuyChips > 0 ? config.rebuyChips : config.startingStack;
  return (
    totalBuyIns * Math.max(0, config.startingStack) +
    totalRebuys * Math.max(0, rebuyChips) +
    totalAddons * Math.max(0, config.addonChips)
  );
}

/**
 * Returns clean, balanced home-game payout percentages scaling smoothly from 2 to 40+ entries.
 */
export function suggestPayoutPercentages(totalEntries: number, placesOverride = 0): number[] {
  let places = placesOverride;
  if (places <= 0) {
    if (totalEntries <= 4) places = 1;
    else if (totalEntries <= 8) places = 2;
    else if (totalEntries <= 14) places = 3;
    else if (totalEntries <= 22) places = 4;
    else if (totalEntries <= 32) places = 5;
    else if (totalEntries <= 45) places = 6;
    else places = 7;
  }

  places = Math.max(1, Math.min(places, Math.max(1, totalEntries)));

  switch (places) {
    case 1:
      return [100];
    case 2:
      return [65, 35];
    case 3:
      return [50, 30, 20];
    case 4:
      return [45, 27, 17, 11];
    case 5:
      return [40, 25, 16, 11, 8];
    case 6:
      return [36, 23, 16, 11, 8, 6];
    case 7:
    default: {
      const base = [33, 21, 15, 11, 8, 6.5, 5.5];
      if (places === 7) return base;
      // Generic smooth decay for 8+ places summing to 100
      const weights = Array.from({ length: places }, (_, i) => Math.pow(0.68, i));
      const sum = weights.reduce((a, b) => a + b, 0);
      const raw = weights.map((w) => Math.round((w / sum) * 1000) / 10);
      const diff = Math.round((100 - raw.reduce((a, b) => a + b, 0)) * 10) / 10;
      raw[0] = Math.round((raw[0] + diff) * 10) / 10;
      return raw;
    }
  }
}

/**
 * Calculates rounded payouts while strictly guaranteeing sum(amounts) === netPrizePool.
 */
export function calculatePayouts(
  netPrizePool: number,
  percentages: number[],
  roundStep = 5,
): PayoutSlot[] {
  const pool = Math.max(0, Math.round(netPrizePool * 100) / 100);
  if (percentages.length === 0 || pool === 0) {
    return percentages.map((pct, idx) => ({ place: idx + 1, percentage: pct, amount: 0 }));
  }

  const pctSum = percentages.reduce((a, b) => a + b, 0) || 100;
  const normalized = percentages.map((p) => (p / pctSum) * 100);
  const step = pool >= roundStep * percentages.length && roundStep > 1 ? roundStep : 1;

  const amounts = normalized.map((pct) => {
    const exact = (pool * pct) / 100;
    return Math.round(exact / step) * step;
  });

  // Never allow negative or zero rounding distortion to break total sum: reconcile on 1st place
  const diff = Math.round((pool - amounts.reduce((a, b) => a + b, 0)) * 100) / 100;
  amounts[0] = Math.round((amounts[0] + diff) * 100) / 100;

  // Ensure no slot went negative on weird tiny pools
  if (amounts.some((a) => a < 0)) {
    const fallback = normalized.map((pct) => Math.floor((pool * pct) / 100));
    const rem = Math.round((pool - fallback.reduce((a, b) => a + b, 0)) * 100) / 100;
    fallback[0] = Math.round((fallback[0] + rem) * 100) / 100;
    return normalized.map((pct, idx) => ({
      place: idx + 1,
      percentage: Math.round(pct * 10) / 10,
      amount: fallback[idx],
    }));
  }

  return normalized.map((pct, idx) => ({
    place: idx + 1,
    percentage: Math.round(pct * 10) / 10,
    amount: amounts[idx],
  }));
}

export interface DealResult {
  playerId: string;
  name: string;
  chips: number;
  amount: number;
  chipSharePct: number;
}

/**
 * Simple proportional Chip Chop deal. Strictly sums to prizePool.
 */
export function calculateChipChop(
  prizePool: number,
  entries: Array<{ playerId: string; name: string; chips: number }>,
): DealResult[] {
  const positive = entries.map((e) => ({ ...e, chips: Math.max(0, e.chips) }));
  const totalChips = positive.reduce((s, e) => s + e.chips, 0);
  if (positive.length === 0 || totalChips === 0 || prizePool <= 0) {
    return positive.map((e) => ({ ...e, amount: 0, chipSharePct: 0 }));
  }

  const results = positive.map((e) => {
    const share = e.chips / totalChips;
    return {
      ...e,
      chipSharePct: Math.round(share * 1000) / 10,
      amount: Math.round(prizePool * share * 100) / 100,
    };
  });

  // Reconcile rounding pennies on the chip leader
  const leaderIdx = results.reduce((best, cur, idx, arr) => (cur.chips > arr[best].chips ? idx : best), 0);
  const diff = Math.round((prizePool - results.reduce((s, r) => s + r.amount, 0)) * 100) / 100;
  results[leaderIdx].amount = Math.round((results[leaderIdx].amount + diff) * 100) / 100;
  return results;
}

/**
 * Malmuth-Harville Independent Chip Model (ICM) equity calculator.
 * Exact recursive for up to 8 players; Monte Carlo (20,000 samples) for >8 players.
 */
export function calculateICM(
  payoutAmounts: number[],
  entries: Array<{ playerId: string; name: string; chips: number }>,
): DealResult[] {
  const n = entries.length;
  const totalChips = entries.reduce((s, e) => s + Math.max(0, e.chips), 0);
  const totalPool = payoutAmounts.reduce((s, a) => s + a, 0);
  if (n === 0 || totalChips === 0 || totalPool <= 0) {
    return entries.map((e) => ({ ...e, amount: 0, chipSharePct: 0 }));
  }

  const prizes = Array.from({ length: n }, (_, i) => payoutAmounts[i] ?? 0);
  const ev = new Array<number>(n).fill(0);
  const stacks = entries.map((e) => Math.max(0, e.chips));

  const activeIndices = stacks.map((s, i) => (s > 0 ? i : -1)).filter((i) => i >= 0);

  const lastPaidIdx = (() => {
    for (let i = prizes.length - 1; i >= 0; i--) {
      if (prizes[i] > 0) return i;
    }
    return -1;
  })();

  if (activeIndices.length <= 8) {
    // Exact Malmuth-Harville recursion
    const maxDepth = Math.min(activeIndices.length, lastPaidIdx + 1);

    function recurse(depth: number, remaining: number[], remTotal: number, prob: number) {
      if (depth >= maxDepth || remTotal <= 0) return;
      const prize = prizes[depth];
      for (let i = 0; i < remaining.length; i++) {
        const idx = remaining[i];
        const p = stacks[idx] / remTotal;
        const branchProb = prob * p;
        if (prize > 0) {
          ev[idx] += branchProb * prize;
        }
        if (depth + 1 < maxDepth) {
          const nextRemaining = remaining.slice(0, i).concat(remaining.slice(i + 1));
          recurse(depth + 1, nextRemaining, remTotal - stacks[idx], branchProb);
        }
      }
    }

    recurse(0, activeIndices, totalChips, 1);
  } else {
    // Deterministic seeded Monte Carlo for large fields (keeps calculations snappy on phone)
    const iterations = 15000;
    let seed = 42;
    const rand = () => {
      seed = (seed * 1664525 + 1013904223) >>> 0;
      return seed / 4294967296;
    };
    const paidCount = Math.min(activeIndices.length, lastPaidIdx + 1);

    for (let it = 0; it < iterations; it++) {
      const pool = [...activeIndices];
      let remTotal = totalChips;
      for (let place = 0; place < paidCount; place++) {
        let r = rand() * remTotal;
        let pickPos = pool.length - 1;
        for (let i = 0; i < pool.length; i++) {
          r -= stacks[pool[i]];
          if (r <= 0) {
            pickPos = i;
            break;
          }
        }
        const winnerIdx = pool[pickPos];
        ev[winnerIdx] += prizes[place];
        remTotal -= stacks[winnerIdx];
        pool.splice(pickPos, 1);
      }
    }
    for (let i = 0; i < n; i++) ev[i] /= iterations;
  }

  const results: DealResult[] = entries.map((e, i) => ({
    playerId: e.playerId,
    name: e.name,
    chips: stacks[i],
    chipSharePct: Math.round((stacks[i] / totalChips) * 1000) / 10,
    amount: Math.round(ev[i] * 100) / 100,
  }));

  // Reconcile cents so deal matches exact pool sum
  const leaderIdx = results.reduce((best, cur, idx, arr) => (cur.chips > arr[best].chips ? idx : best), 0);
  const diff = Math.round((totalPool - results.reduce((s, r) => s + r.amount, 0)) * 100) / 100;
  results[leaderIdx].amount = Math.round((results[leaderIdx].amount + diff) * 100) / 100;

  return results;
}
