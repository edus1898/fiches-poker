import type { AnteType, BlindLevel, BlindPreset, ClockState } from './types';

function makeLevel(
  idx: number,
  durationMinutes: number,
  sb: number,
  bb: number,
  ante = 0,
): BlindLevel {
  return {
    id: `lvl-${idx}-${sb}-${bb}`,
    isBreak: false,
    durationMinutes,
    sb,
    bb,
    ante,
  };
}

function makeBreak(idx: number, durationMinutes = 10, colorUpChip?: number, label?: string): BlindLevel {
  return {
    id: `brk-${idx}`,
    isBreak: true,
    durationMinutes,
    sb: 0,
    bb: 0,
    ante: 0,
    colorUpChip,
    label,
  };
}

const NICE_SB_SEQUENCE = [
  25, 50, 75, 100, 150, 200, 300, 400, 500, 600, 800, 1000,
  1200, 1500, 2000, 2500, 3000, 4000, 5000, 6000, 8000, 10000,
  15000, 20000, 25000, 30000, 40000, 50000, 75000, 100000,
];

function scaleSequence(smallestChip: number): number[] {
  if (smallestChip === 25) return NICE_SB_SEQUENCE;
  const factor = smallestChip / 25;
  return NICE_SB_SEQUENCE.map((v) => {
    const raw = v * factor;
    if (smallestChip >= 100) return Math.round(raw / 100) * 100;
    if (smallestChip >= 5) return Math.round(raw / 5) * 5;
    return Math.max(smallestChip, Math.round(raw));
  }).filter((v, i, arr) => i === 0 || v > arr[i - 1]);
}

function detectColorUpDenom(
  prevSmallChips: number[],
  nextSb: number,
  removedSoFar: Set<number>,
): number | undefined {
  for (const denom of prevSmallChips) {
    if (removedSoFar.has(denom)) continue;
    // Standard color-up heuristic: when SB is at least 4x the smallest chip denomination
    // (or >= 8x for 25s with 100s in play) it's clean to race it off.
    if (nextSb >= denom * 4) {
      removedSoFar.add(denom);
      return denom;
    }
  }
  return undefined;
}

export interface GenerateBlindOptions {
  targetMinutes?: number;
  levelMinutes: number;
  startingStack: number;
  smallestChip: number;
  anteType: AnteType;
  includeBreaks: boolean;
  breakEveryLevels?: number;
  breakMinutes?: number;
  chipDenoms?: number[];
}

export function generateBlindStructure(opts: GenerateBlindOptions): BlindLevel[] {
  const {
    targetMinutes = 240,
    levelMinutes,
    startingStack,
    smallestChip = 25,
    anteType,
    includeBreaks = true,
    breakEveryLevels = 4,
    breakMinutes = 10,
    chipDenoms = [25, 100, 500, 1000, 5000],
  } = opts;

  const sortedDenoms = [...chipDenoms].sort((a, b) => a - b);
  const removableDenoms = sortedDenoms.slice(0, -1);
  const removed = new Set<number>();

  // Target ~16-20 levels so late game never runs out of blinds
  const baseLevelsCount = Math.max(14, Math.min(24, Math.ceil(targetMinutes / Math.max(5, levelMinutes)) + 4));
  const seq = scaleSequence(smallestChip);

  // Pick starting SB around ~1/200 of starting stack (100 BB) for balanced play
  const idealStartingSb = startingStack / 200;
  let startIdx = 0;
  for (let i = 0; i < seq.length; i++) {
    if (seq[i] <= idealStartingSb) startIdx = i;
    else break;
  }
  const activeSeq = seq.slice(startIdx);

  const levels: BlindLevel[] = [];
  let playableCount = 0;

  for (let i = 0; i < baseLevelsCount && i < activeSeq.length; i++) {
    const sb = activeSeq[i];
    const bb = sb * 2;
    let ante = 0;
    if (anteType === 'bba' && i >= 2) {
      ante = bb;
    } else if (anteType === 'classic' && i >= 2) {
      ante = Math.max(smallestChip, Math.round(bb / 8 / smallestChip) * smallestChip);
    }

    playableCount++;
    levels.push(makeLevel(playableCount, levelMinutes, sb, bb, ante));

    if (includeBreaks && playableCount % breakEveryLevels === 0 && i < activeSeq.length - 1) {
      const nextSb = activeSeq[i + 1];
      const colorUpChip = detectColorUpDenom(removableDenoms, nextSb, removed);
      levels.push(makeBreak(playableCount, breakMinutes, colorUpChip));
    }
  }

  return levels;
}

export function createDefaultPresets(): BlindPreset[] {
  return [
    {
      id: 'standard-15',
      name: 'Standard Amici',
      description: '15 min · 10.000 fiches · BBA dal liv. 3',
      startingStack: 10000,
      anteType: 'bba',
      levels: generateBlindStructure({
        targetMinutes: 240,
        levelMinutes: 15,
        startingStack: 10000,
        smallestChip: 25,
        anteType: 'bba',
        includeBreaks: true,
        breakEveryLevels: 4,
        breakMinutes: 10,
      }),
    },
    {
      id: 'turbo-10',
      name: 'Turbo Serale',
      description: '10 min · 5.000 fiches · Veloce (~2h)',
      startingStack: 5000,
      anteType: 'bba',
      levels: generateBlindStructure({
        targetMinutes: 150,
        levelMinutes: 10,
        startingStack: 5000,
        smallestChip: 25,
        anteType: 'bba',
        includeBreaks: true,
        breakEveryLevels: 5,
        breakMinutes: 8,
      }),
    },
    {
      id: 'deepstack-20',
      name: 'Deepstack Weekend',
      description: '20 min · 20.000 fiches · Gioco profondo',
      startingStack: 20000,
      anteType: 'bba',
      levels: generateBlindStructure({
        targetMinutes: 340,
        levelMinutes: 20,
        startingStack: 20000,
        smallestChip: 25,
        anteType: 'bba',
        includeBreaks: true,
        breakEveryLevels: 4,
        breakMinutes: 12,
      }),
    },
    {
      id: 'bounty-12',
      name: 'Bounty Express',
      description: '12 min · 10.000 fiches · Taglia knockout',
      startingStack: 10000,
      anteType: 'bba',
      levels: generateBlindStructure({
        targetMinutes: 200,
        levelMinutes: 12,
        startingStack: 10000,
        smallestChip: 25,
        anteType: 'bba',
        includeBreaks: true,
        breakEveryLevels: 4,
        breakMinutes: 10,
      }),
    },
  ];
}

/**
 * Returns the 1-indexed playable blind level number (ignoring breaks), or 0 for a break.
 */
export function getPlayableLevelNumber(levels: BlindLevel[], index: number): number {
  const lvl = levels[index];
  if (!lvl || lvl.isBreak) return 0;
  let count = 0;
  for (let i = 0; i <= index; i++) {
    if (!levels[i]?.isBreak) count++;
  }
  return count;
}

/**
 * Drift-free remaining milliseconds calculator.
 * Uses anchorTimestamp so locked/backgrounded mobile tabs stay perfectly accurate.
 */
export function getRemainingMs(clock: ClockState, now = Date.now()): number {
  if (!clock.isRunning || clock.anchorTimestamp === null) {
    return Math.max(0, clock.remainingMsAtAnchor);
  }
  const elapsed = Math.max(0, now - clock.anchorTimestamp);
  return Math.max(0, clock.remainingMsAtAnchor - elapsed);
}

/**
 * Minutes until the next scheduled break starting from current level state.
 * Returns null if currently on break or no upcoming breaks exist.
 */
export function getMinutesUntilNextBreak(
  levels: BlindLevel[],
  clock: ClockState,
  now = Date.now(),
): number | null {
  const current = levels[clock.levelIndex];
  if (!current || current.isBreak) return null;
  let totalMs = getRemainingMs(clock, now);
  for (let i = clock.levelIndex + 1; i < levels.length; i++) {
    if (levels[i].isBreak) {
      return Math.ceil(totalMs / 60000);
    }
    totalMs += levels[i].durationMinutes * 60000;
  }
  return null;
}

/**
 * Finds the next non-break level after the given index.
 */
export function getNextPlayableLevel(levels: BlindLevel[], currentIndex: number): BlindLevel | null {
  for (let i = currentIndex + 1; i < levels.length; i++) {
    if (!levels[i].isBreak) return levels[i];
  }
  return null;
}

export function formatClock(ms: number): string {
  const totalSeconds = Math.ceil(Math.max(0, ms) / 1000);
  const mins = Math.floor(totalSeconds / 60);
  const secs = totalSeconds % 60;
  return `${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
}

export function formatChipNumber(value: number): string {
  if (value >= 1_000_000) {
    const m = value / 1_000_000;
    return `${Number.isInteger(m) ? m : m.toFixed(1)}M`;
  }
  if (value >= 10_000) {
    const k = value / 1000;
    return `${Number.isInteger(k) ? k : k.toFixed(1)}k`;
  }
  return value.toLocaleString('it-IT');
}
