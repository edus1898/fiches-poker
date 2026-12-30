export type Language = 'it' | 'en';
export type Currency = '€' | '$' | '£' | 'CHF';
export type AppMode = 'tournament' | 'cash';
export type MainTab = 'timer' | 'players' | 'tables' | 'chips' | 'league';
export type AnteType = 'none' | 'bba' | 'classic';
export type BountyMode = 'none' | 'fixed' | 'progressive';

export interface BlindLevel {
  id: string;
  isBreak: boolean;
  label?: string;
  durationMinutes: number;
  sb: number;
  bb: number;
  ante: number;
  /** Optional chip denomination recommended to color-up during this break */
  colorUpChip?: number;
}

export interface BlindPreset {
  id: string;
  name: string;
  description: string;
  startingStack: number;
  anteType: AnteType;
  levels: BlindLevel[];
  isCustom?: boolean;
}

export interface ClockState {
  levelIndex: number;
  isRunning: boolean;
  /** Remaining ms frozen at anchorTimestamp (or current remaining ms when paused) */
  remainingMsAtAnchor: number;
  /** Date.now() timestamp when clock was started/updated; null when paused */
  anchorTimestamp: number | null;
}

export interface Player {
  id: string;
  name: string;
  nickname?: string;
  /** Whether buy-in has been paid */
  paid: boolean;
  /** Number of rebuys taken (0 = initial buy-in only) */
  rebuys: number;
  /** Whether add-on was taken */
  addon: boolean;
  /** Active or eliminated */
  status: 'active' | 'eliminated';
  /** Finishing position (1 = winner, N = first out) */
  finishPlace?: number;
  /** Timestamp when eliminated */
  eliminatedAt?: number;
  /** ID of player who knocked this player out */
  eliminatedById?: string;
  /** Count of knockouts achieved */
  bountiesWon: number;
  /** Cash/value accumulated from bounties (for progressive/fixed bounty tracking) */
  bountyValueWon: number;
  /** Optional manual chip stack override for ICM/Chip Chop */
  currentChips?: number;
  /** Timestamp joined */
  joinedAt: number;
  /** Notes (e.g. dietary, owes €20, etc.) */
  notes?: string;
}

export interface Seat {
  seatNumber: number; // 1-indexed
  playerId: string | null;
}

export interface Table {
  id: string;
  tableNumber: number; // 1-indexed
  seats: Seat[];
}

export interface SeatMove {
  playerId: string;
  playerName: string;
  fromTable: number;
  fromSeat: number;
  toTable: number;
  toSeat: number;
}

export interface BalanceRecommendation {
  type: 'break_table' | 'balance_move';
  sourceTableNumber?: number;
  moves: SeatMove[];
}

export interface TournamentConfig {
  title: string;
  buyIn: number;
  rebuyCost: number;
  rebuyAllowed: boolean;
  rebuyMaxLevel: number; // 1-indexed blind level number (0 = unlimited)
  maxRebuysPerPlayer: number; // 0 = unlimited
  addonCost: number;
  addonAllowed: boolean;
  addonChips: number;
  startingStack: number;
  rebuyChips: number;
  bountyMode: BountyMode;
  bountyAmount: number;
  /** Fixed fee/rake/food pool subtracted per entry (buy-in + rebuy) */
  houseFeePerBuyIn: number;
  anteType: AnteType;
  maxSeatsPerTable: number;
  /** Custom payout percentages (e.g. [50, 30, 20]); empty = auto-suggest */
  customPayoutPercentages: number[];
  /** Number of paid places override (0 = auto) */
  payoutPlacesOverride: number;
}

export interface TournamentState {
  id: string;
  createdAt: number;
  completedAt?: number;
  config: TournamentConfig;
  levels: BlindLevel[];
  clock: ClockState;
  players: Player[];
  tables: Table[];
  /** Custom preset ID if selected */
  presetId?: string;
}

export interface CashBuyIn {
  id: string;
  amount: number;
  timestamp: number;
  paid: boolean;
}

export interface CashPlayer {
  id: string;
  name: string;
  buyIns: CashBuyIn[];
  /** Final cash-out amount in currency (undefined if still playing / not counted) */
  cashOut?: number;
  isActive: boolean;
}

export interface CashGameState {
  id: string;
  title: string;
  createdAt: number;
  completedAt?: number;
  blindsLabel: string;
  defaultBuyIn: number;
  chipValueRatio?: number; // currency value of 1 chip unit if using cash chips
  players: CashPlayer[];
  /** Settled transfer keys ("fromId->toId") */
  settledTransferKeys: string[];
  startedAt: number | null;
  /** Accumulated session duration in ms when paused */
  elapsedMs?: number;
  /** Optional seated table layout for cash game */
  tables?: Table[];
}

export interface ChipDenom {
  id: string;
  value: number;
  label: string;
  color: string;
  stripeColor: string;
  textColor: string;
  ownedCount: number;
}

export interface ChipSet {
  id: string;
  name: string;
  denoms: ChipDenom[];
}

export interface FriendProfile {
  id: string;
  name: string;
  nickname?: string;
  defaultBuyInPaid?: boolean;
  createdAt: number;
}

export interface MatchHistoryPlayerResult {
  name: string;
  place: number;
  buyInTotal: number;
  payout: number;
  bounties: number;
  bountyValue: number;
  net: number;
  points: number;
}

export interface MatchHistoryEntry {
  id: string;
  type: AppMode;
  title: string;
  date: number;
  playerCount: number;
  totalPot: number;
  currency: Currency;
  results: MatchHistoryPlayerResult[];
  summaryText: string;
}

export interface AppSettings {
  language: Language;
  currency: Currency;
  soundEnabled: boolean;
  voiceEnabled: boolean;
  warningSeconds: number;
  countdownTicks: boolean;
  wakeLockEnabled: boolean;
  roundingStep: number;
}

export interface CloudRoomConfig {
  code: string;
  hostToken: string;
  active: boolean;
}

export interface LiveSyncPayload {
  updatedAt: number;
  mode: AppMode;
  currency: Currency;
  language: Language;
  roundingStep?: number;
  tournament: TournamentState;
  cashGame: CashGameState;
}
