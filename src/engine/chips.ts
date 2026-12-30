import type { ChipDenom, ChipSet } from './types';

export function createDefaultChipSets(): ChipSet[] {
  return [
    {
      id: 'set-300',
      name: 'Valigetta 300',
      denoms: [
        { id: 'c25', value: 25, label: '25', color: '#F3F4F6', stripeColor: '#374151', textColor: '#111827', ownedCount: 100 },
        { id: 'c100', value: 100, label: '100', color: '#DC2626', stripeColor: '#FEF2F2', textColor: '#FFFFFF', ownedCount: 100 },
        { id: 'c500', value: 500, label: '500', color: '#16A34A', stripeColor: '#F0FDF4', textColor: '#FFFFFF', ownedCount: 50 },
        { id: 'c1000', value: 1000, label: '1K', color: '#1D4ED8', stripeColor: '#EFF6FF', textColor: '#FFFFFF', ownedCount: 30 },
        { id: 'c5000', value: 5000, label: '5K', color: '#18181B', stripeColor: '#E8BE67', textColor: '#F7DC94', ownedCount: 20 },
      ],
    },
    {
      id: 'set-500',
      name: 'Valigetta 500',
      denoms: [
        { id: 'c25', value: 25, label: '25', color: '#F3F4F6', stripeColor: '#374151', textColor: '#111827', ownedCount: 150 },
        { id: 'c100', value: 100, label: '100', color: '#DC2626', stripeColor: '#FEF2F2', textColor: '#FFFFFF', ownedCount: 150 },
        { id: 'c500', value: 500, label: '500', color: '#16A34A', stripeColor: '#F0FDF4', textColor: '#FFFFFF', ownedCount: 100 },
        { id: 'c1000', value: 1000, label: '1K', color: '#1D4ED8', stripeColor: '#EFF6FF', textColor: '#FFFFFF', ownedCount: 50 },
        { id: 'c5000', value: 5000, label: '5K', color: '#18181B', stripeColor: '#E8BE67', textColor: '#F7DC94', ownedCount: 50 },
      ],
    },
    {
      id: 'set-1000',
      name: 'Valigetta 1000 (Pro)',
      denoms: [
        { id: 'c25', value: 25, label: '25', color: '#F3F4F6', stripeColor: '#374151', textColor: '#111827', ownedCount: 250 },
        { id: 'c100', value: 100, label: '100', color: '#DC2626', stripeColor: '#FEF2F2', textColor: '#FFFFFF', ownedCount: 250 },
        { id: 'c500', value: 500, label: '500', color: '#16A34A', stripeColor: '#F0FDF4', textColor: '#FFFFFF', ownedCount: 200 },
        { id: 'c1000', value: 1000, label: '1K', color: '#1D4ED8', stripeColor: '#EFF6FF', textColor: '#FFFFFF', ownedCount: 150 },
        { id: 'c5000', value: 5000, label: '5K', color: '#18181B', stripeColor: '#E8BE67', textColor: '#F7DC94', ownedCount: 100 },
        { id: 'c25000', value: 25000, label: '25K', color: '#7E22CE', stripeColor: '#F5F3FF', textColor: '#FFFFFF', ownedCount: 50 },
      ],
    },
  ];
}

export interface StackBreakdownRow {
  denom: ChipDenom;
  perPlayer: number;
  usedForPlayers: number;
  reservedForRebuys: number;
  remainingInBank: number;
  subtotalValue: number;
}

export interface StartingStackResult {
  rows: StackBreakdownRow[];
  stackPerPlayer: number;
  maxAffordableStack: number;
  targetStack: number;
  totalEntriesSupported: number;
  hasShortage: boolean;
  warnings: string[];
}

export interface CalculateStartingStackInput {
  chipSet: ChipSet;
  playerCount: number;
  expectedRebuys?: number;
  targetStack?: number;
}

/**
 * Computes an ergonomic, playable starting chip stack breakdown respecting physical inventory.
 * Ensures players receive plenty of low/mid denominations for betting rather than 1 giant chip.
 */
export function calculateStartingStacks(input: CalculateStartingStackInput): StartingStackResult {
  const { chipSet, playerCount, expectedRebuys = 0, targetStack } = input;
  const players = Math.max(1, playerCount);
  const rebuys = Math.max(0, expectedRebuys);
  const totalStacksNeeded = players + rebuys;

  const sorted = [...chipSet.denoms]
    .filter((d) => d.value > 0 && d.ownedCount >= 0)
    .sort((a, b) => a.value - b.value);

  const totalInventoryValue = sorted.reduce((sum, d) => sum + d.value * d.ownedCount, 0);
  const rawMaxPerStack = Math.floor(totalInventoryValue / totalStacksNeeded);

  // Round max affordable stack to a clean poker number
  const maxAffordableStack =
    rawMaxPerStack >= 5000
      ? Math.floor(rawMaxPerStack / 1000) * 1000
      : rawMaxPerStack >= 1000
        ? Math.floor(rawMaxPerStack / 500) * 500
        : rawMaxPerStack >= 100
          ? Math.floor(rawMaxPerStack / 100) * 100
          : rawMaxPerStack;

  const chosenTarget = targetStack && targetStack > 0 ? targetStack : Math.min(10000, maxAffordableStack);

  const runAllocation = (forceHigh: Array<{ id: string; count: number }>): { map: Map<string, number>; sum: number; score: number } => {
    const map = new Map<string, number>();
    for (const d of sorted) map.set(d.id, 0);
    let rem = chosenTarget;

    // Apply any forced high-value chips first
    for (const fh of forceHigh) {
      const d = sorted.find((x) => x.id === fh.id);
      if (!d) continue;
      const maxPerStack = Math.floor(d.ownedCount / totalStacksNeeded);
      const take = Math.min(fh.count, maxPerStack, Math.floor(rem / d.value));
      if (take > 0) {
        map.set(d.id, take);
        rem -= take * d.value;
      }
    }

    // Step 1: Give baseline playable counts of lower denominations (for smooth blind play)
    const idealBaseCounts = [8, 8, 6, 4, 2, 1];
    for (let i = 0; i < sorted.length; i++) {
      const d = sorted[i];
      const existing = map.get(d.id) ?? 0;
      const maxPerStack = Math.floor(d.ownedCount / totalStacksNeeded);
      if (maxPerStack <= existing) continue;
      const ideal = Math.max(0, (idealBaseCounts[i] ?? 2) - existing);
      const fitInTarget = Math.floor(rem / d.value);
      if (fitInTarget <= 0 || ideal <= 0) continue;

      let take = Math.min(ideal, maxPerStack - existing, fitInTarget);
      if (i === 0 && sorted.length > 1 && sorted[1].value % d.value === 0) {
        const group = sorted[1].value / d.value;
        if (take >= group) take = Math.floor(take / group) * group;
      }
      if (take > 0) {
        map.set(d.id, existing + take);
        rem -= take * d.value;
      }
    }

    // Step 2: Fill remaining target greedily from largest to smallest
    for (let i = sorted.length - 1; i >= 0; i--) {
      const d = sorted[i];
      const current = map.get(d.id) ?? 0;
      const maxPerStack = Math.floor(d.ownedCount / totalStacksNeeded);
      const avail = Math.max(0, maxPerStack - current);
      const add = Math.min(avail, Math.floor(rem / d.value));
      if (add > 0) {
        map.set(d.id, current + add);
        rem -= add * d.value;
      }
    }

    // Step 3: If still short, top up with smallest-to-largest available
    if (rem > 0) {
      for (let i = 0; i < sorted.length; i++) {
        const d = sorted[i];
        const current = map.get(d.id) ?? 0;
        const maxPerStack = Math.floor(d.ownedCount / totalStacksNeeded);
        const avail = Math.max(0, maxPerStack - current);
        const add = Math.min(avail, Math.floor(rem / d.value));
        if (add > 0) {
          map.set(d.id, current + add);
          rem -= add * d.value;
        }
      }
    }

    const sum = sorted.reduce((acc, d) => acc + (map.get(d.id) ?? 0) * d.value, 0);
    // Favor playable lower-denom chips (more chips of smallest 2 denoms) when tied on total sum
    const playabilityScore = (map.get(sorted[0]?.id ?? '') ?? 0) * 2 + (map.get(sorted[1]?.id ?? '') ?? 0) * 2 + (map.get(sorted[2]?.id ?? '') ?? 0);
    return { map, sum, score: playabilityScore };
  };

  let best = runAllocation([]);
  if (best.sum < chosenTarget) {
    // Try reserving 1..3 of the higher denominations that fit within chosenTarget
    for (let i = sorted.length - 1; i >= 1; i--) {
      const d = sorted[i];
      const maxTake = Math.min(3, Math.floor(d.ownedCount / totalStacksNeeded), Math.floor(chosenTarget / d.value));
      for (let k = 1; k <= maxTake; k++) {
        const candidate = runAllocation([{ id: d.id, count: k }]);
        if (
          candidate.sum > best.sum ||
          (candidate.sum === best.sum && candidate.score > best.score)
        ) {
          best = candidate;
        }
      }
    }
  }
  const alloc = best.map;

  const rows: StackBreakdownRow[] = sorted.map((d) => {
    const perPlayer = alloc.get(d.id) ?? 0;
    const usedForPlayers = perPlayer * players;
    const reservedForRebuys = perPlayer * rebuys;
    const remainingInBank = Math.max(0, d.ownedCount - usedForPlayers - reservedForRebuys);
    return {
      denom: d,
      perPlayer,
      usedForPlayers,
      reservedForRebuys,
      remainingInBank,
      subtotalValue: perPlayer * d.value,
    };
  });

  const stackPerPlayer = rows.reduce((sum, r) => sum + r.subtotalValue, 0);
  const warnings: string[] = [];
  let hasShortage = false;

  if (stackPerPlayer < chosenTarget) {
    hasShortage = true;
    warnings.push(
      `La valigetta non basta per ${chosenTarget.toLocaleString('it-IT')} fiches a testa con ${players} giocatori${rebuys > 0 ? ` + ${rebuys} rebuy` : ''}. Massimo sostenibile: ${stackPerPlayer.toLocaleString('it-IT')}.`,
    );
  }

  if (stackPerPlayer === 0) {
    warnings.push('Nessuna fiche disponibile in numero sufficiente: aggiungi fiches o riduci i giocatori/rebuy.');
  } else {
    const lowRow = rows[0];
    if (lowRow && lowRow.perPlayer < 4 && players >= 8) {
      warnings.push(
        `Poche fiches da ${lowRow.denom.label} per giocatore (${lowRow.perPlayer}): valuta di partire direttamente da bui più alti o aggiungere un color-up.`,
      );
    }
  }

  return {
    rows,
    stackPerPlayer,
    maxAffordableStack,
    targetStack: chosenTarget,
    totalEntriesSupported: totalStacksNeeded,
    hasShortage,
    warnings,
  };
}

export interface ColorUpPlan {
  chipToRemove: ChipDenom;
  totalChipsInPlay: number;
  totalValueInPlay: number;
  replacementBreakdown: Array<{ denom: ChipDenom; count: number; value: number }>;
  canCoverWithBank: boolean;
  shortfallValue: number;
}

/**
 * Estimates how many higher-denomination chips are required from the bank
 * to color-up (race off) a lower denomination across remaining active players.
 */
export function calculateColorUp(input: {
  chipSet: ChipSet;
  activePlayers: number;
  chipToRemoveValue: number;
  estimatedChipsPerPlayer?: number;
  startingStackResult?: StartingStackResult;
}): ColorUpPlan | null {
  const { chipSet, activePlayers, chipToRemoveValue, estimatedChipsPerPlayer = 8, startingStackResult } = input;
  const sorted = [...chipSet.denoms].sort((a, b) => a.value - b.value);
  const chipToRemove = sorted.find((d) => d.value === chipToRemoveValue);
  if (!chipToRemove) return null;

  const row = startingStackResult?.rows.find((r) => r.denom.value === chipToRemoveValue);
  const totalChipsInPlay = row
    ? row.usedForPlayers + row.reservedForRebuys
    : Math.max(0, activePlayers) * estimatedChipsPerPlayer;
  const totalValueInPlay = totalChipsInPlay * chipToRemove.value;

  const higher = sorted.filter((d) => d.value > chipToRemove.value).reverse();
  let remaining = totalValueInPlay;
  const replacementBreakdown: Array<{ denom: ChipDenom; count: number; value: number }> = [];

  for (const d of higher) {
    if (remaining <= 0) break;
    const bankAvail = startingStackResult?.rows.find((r) => r.denom.id === d.id)?.remainingInBank ?? d.ownedCount;
    if (bankAvail <= 0) continue;
    const needed = Math.floor(remaining / d.value);
    const take = Math.min(needed, bankAvail);
    if (take > 0) {
      replacementBreakdown.push({ denom: d, count: take, value: take * d.value });
      remaining -= take * d.value;
    }
  }

  return {
    chipToRemove,
    totalChipsInPlay,
    totalValueInPlay,
    replacementBreakdown,
    canCoverWithBank: remaining <= 0,
    shortfallValue: Math.max(0, remaining),
  };
}
