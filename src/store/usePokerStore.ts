import { create } from 'zustand';
import { persist } from 'zustand/middleware';
import { createDefaultPresets, getRemainingMs } from '../engine/blinds';
import { createDefaultChipSets } from '../engine/chips';
import { calculatePayouts, computePrizePool, suggestPayoutPercentages } from '../engine/payouts';
import {
  applyMoves,
  assignRandomSeats,
  assignSequentialSeats,
  computeBalanceRecommendation,
  removePlayerFromTables,
  seatLatePlayer,
  swapSeats,
} from '../engine/seating';
import { computeCashSummary } from '../engine/settlement';
import { buildCashWhatsAppSummary, buildTournamentWhatsAppSummary } from '../engine/share';
import { generateHostToken, generateRoomCode } from '../engine/liveSync';
import type {
  AppMode,
  AppSettings,
  BlindLevel,
  BlindPreset,
  CashGameState,
  ChipSet,
  CloudRoomConfig,
  Currency,
  FriendProfile,
  LiveSyncPayload,
  MatchHistoryEntry,
  MatchHistoryPlayerResult,
  Player,
  TournamentConfig,
  TournamentState,
} from '../engine/types';

const uid = (prefix: string) => `${prefix}-${Math.random().toString(36).slice(2, 9)}-${Date.now().toString(36)}`;

function createInitialPlayers(): Player[] {
  const names = ['Marco', 'Luca', 'Giulia', 'Andrea', 'Matteo', 'Sofia', 'Davide', 'Elena'];
  const now = Date.now();
  return names.map((name, idx) => ({
    id: `p-init-${idx + 1}`,
    name,
    paid: idx < 6,
    rebuys: 0,
    addon: false,
    status: 'active',
    bountiesWon: 0,
    bountyValueWon: 0,
    joinedAt: now,
  }));
}

function createInitialTournament(presets: BlindPreset[]): TournamentState {
  const preset = presets[0];
  const players = createInitialPlayers();
  const maxSeatsPerTable = 9;
  const tables = assignRandomSeats(
    players.map((p) => p.id),
    maxSeatsPerTable,
  );
  return {
    id: uid('t'),
    createdAt: Date.now(),
    presetId: preset.id,
    config: {
      title: 'Torneo del Venerdì',
      buyIn: 20,
      rebuyCost: 20,
      rebuyAllowed: true,
      rebuyMaxLevel: 6,
      maxRebuysPerPlayer: 2,
      addonCost: 15,
      addonAllowed: true,
      addonChips: 10000,
      startingStack: preset.startingStack,
      rebuyChips: preset.startingStack,
      bountyMode: 'none',
      bountyAmount: 5,
      houseFeePerBuyIn: 0,
      anteType: preset.anteType,
      maxSeatsPerTable,
      customPayoutPercentages: [],
      payoutPlacesOverride: 0,
    },
    levels: preset.levels.map((l) => ({ ...l })),
    clock: {
      levelIndex: 0,
      isRunning: false,
      remainingMsAtAnchor: preset.levels[0].durationMinutes * 60000,
      anchorTimestamp: null,
    },
    players,
    tables,
  };
}

function createInitialCashGame(): CashGameState {
  return {
    id: uid('c'),
    title: 'Cash Game Amici',
    createdAt: Date.now(),
    blindsLabel: '0,25€ / 0,50€',
    defaultBuyIn: 25,
    chipValueRatio: 1,
    players: [
      { id: 'cp-1', name: 'Marco', buyIns: [{ id: 'bi-1', amount: 25, timestamp: Date.now(), paid: true }], isActive: true },
      { id: 'cp-2', name: 'Luca', buyIns: [{ id: 'bi-2', amount: 25, timestamp: Date.now(), paid: true }], isActive: true },
      { id: 'cp-3', name: 'Giulia', buyIns: [{ id: 'bi-3', amount: 25, timestamp: Date.now(), paid: true }], isActive: true },
      { id: 'cp-4', name: 'Andrea', buyIns: [{ id: 'bi-4', amount: 25, timestamp: Date.now(), paid: false }], isActive: true },
    ],
    settledTransferKeys: [],
    startedAt: null,
  };
}

function createInitialRoster(): FriendProfile[] {
  const names = [
    'Marco', 'Luca', 'Giulia', 'Andrea', 'Matteo', 'Sofia', 'Davide', 'Elena',
    'Federico', 'Chiara', 'Simone', 'Alessandro', 'Lorenzo', 'Sara',
  ];
  const now = Date.now();
  return names.map((name, idx) => ({
    id: `f-${idx + 1}`,
    name,
    createdAt: now,
  }));
}

interface PokerStoreState {
  mode: AppMode;
  tournament: TournamentState;
  cashGame: CashGameState;
  undoStack: TournamentState[];
  chipSets: ChipSet[];
  activeChipSetId: string;
  blindPresets: BlindPreset[];
  roster: FriendProfile[];
  history: MatchHistoryEntry[];
  settings: AppSettings;
  cloudRoom: CloudRoomConfig;

  // Global actions
  setMode: (mode: AppMode) => void;
  updateSettings: (patch: Partial<AppSettings>) => void;
  setCloudRoomActive: (active: boolean) => void;
  regenerateCloudRoom: () => void;
  undoTournament: () => void;
  getLivePayload: () => LiveSyncPayload;

  // Tournament Clock actions
  toggleClock: () => void;
  pauseClock: () => void;
  adjustClockSeconds: (deltaSeconds: number) => void;
  setClockLevel: (levelIndex: number, autoStart?: boolean) => void;
  nextLevel: (autoStart?: boolean) => void;
  prevLevel: () => void;
  resetCurrentLevel: () => void;

  // Tournament Config & Structure
  updateTournamentConfig: (patch: Partial<TournamentConfig>) => void;
  setTournamentLevels: (levels: BlindLevel[], presetId?: string, resetClock?: boolean) => void;
  saveCustomPreset: (name: string, description: string, levels: BlindLevel[], startingStack: number) => void;
  deleteCustomPreset: (id: string) => void;
  startNewTournament: (opts: {
    config: TournamentConfig;
    levels: BlindLevel[];
    presetId?: string;
    playerNames: string[];
    autoDrawSeats: boolean;
  }) => void;
  archiveCurrentTournament: () => MatchHistoryEntry | null;

  // Tournament Players
  addTournamentPlayers: (names: string[], markPaid?: boolean) => void;
  togglePlayerPaid: (playerId: string) => void;
  addRebuy: (playerId: string) => void;
  removeRebuy: (playerId: string) => void;
  toggleAddon: (playerId: string) => void;
  eliminatePlayer: (playerId: string, killerId?: string) => void;
  reenterPlayer: (playerId: string, addAsRebuy?: boolean) => void;
  updatePlayerChips: (playerId: string, chips: number | undefined) => void;
  updatePlayerNotes: (playerId: string, notes: string) => void;
  removeTournamentPlayer: (playerId: string) => void;

  // Tournament Tables
  redrawAllSeats: () => void;
  applyBalanceRecommendation: () => void;
  swapTableSeats: (
    from: { tableNumber: number; seatNumber: number },
    to: { tableNumber: number; seatNumber: number },
  ) => void;
  setMaxSeatsPerTable: (maxSeats: number) => void;

  // Cash Game
  startNewCashGame: (opts: { title: string; blindsLabel: string; defaultBuyIn: number; playerNames: string[] }) => void;
  updateCashMeta: (patch: Partial<Pick<CashGameState, 'title' | 'blindsLabel' | 'defaultBuyIn' | 'chipValueRatio'>>) => void;
  addCashPlayers: (names: string[]) => void;
  addCashBuyIn: (playerId: string, amount?: number, paid?: boolean) => void;
  removeLastCashBuyIn: (playerId: string) => void;
  toggleCashBuyInPaid: (playerId: string, buyInId: string) => void;
  setCashOut: (playerId: string, amount: number | undefined) => void;
  removeCashPlayer: (playerId: string) => void;
  toggleTransferSettled: (key: string) => void;
  startCashSessionTimer: () => void;
  resetCashSessionTimer: () => void;
  drawCashSeats: () => void;
  archiveCurrentCashGame: () => MatchHistoryEntry | null;

  // Chips
  setActiveChipSet: (id: string) => void;
  updateChipSet: (chipSet: ChipSet) => void;
  addChipSet: (name: string) => void;
  deleteChipSet: (id: string) => void;

  // Roster & History
  addFriend: (name: string, nickname?: string) => void;
  removeFriend: (id: string) => void;
  deleteHistoryEntry: (id: string) => void;

  // Backup
  exportBackupJson: () => string;
  importBackupJson: (json: string) => { ok: boolean; error?: string };
}

const defaultPresets = createDefaultPresets();
const defaultChipSets = createDefaultChipSets();

const MAX_UNDO = 20;

function cloneTournament(t: TournamentState): TournamentState {
  return {
    ...t,
    config: {
      ...t.config,
      customPayoutPercentages: [...t.config.customPayoutPercentages],
    },
    levels: t.levels.map((l) => ({ ...l })),
    clock: { ...t.clock },
    players: t.players.map((p) => ({ ...p })),
    tables: t.tables.map((tb) => ({
      ...tb,
      seats: tb.seats.map((s) => ({ ...s })),
    })),
  };
}

export const usePokerStore = create<PokerStoreState>()(
  persist(
    (set, get) => {
      const pushUndo = (state: PokerStoreState): TournamentState[] => {
        const snapshot = cloneTournament(state.tournament);
        return [...state.undoStack.slice(-(MAX_UNDO - 1)), snapshot];
      };

      return {
        mode: 'tournament',
        tournament: createInitialTournament(defaultPresets),
        cashGame: createInitialCashGame(),
        undoStack: [],
        chipSets: defaultChipSets,
        activeChipSetId: defaultChipSets[1].id, // Valigetta 500
        blindPresets: defaultPresets,
        roster: createInitialRoster(),
        history: [],
        settings: {
          language: 'it',
          currency: '€' as Currency,
          soundEnabled: true,
          voiceEnabled: false,
          warningSeconds: 60,
          countdownTicks: true,
          wakeLockEnabled: true,
          roundingStep: 5,
        },
        cloudRoom: {
          code: generateRoomCode(6),
          hostToken: generateHostToken(),
          active: false,
        },

        setMode: (mode) => set({ mode }),

        updateSettings: (patch) => set((s) => ({ settings: { ...s.settings, ...patch } })),

        setCloudRoomActive: (active) =>
          set((s) => ({
            cloudRoom: { ...s.cloudRoom, active },
          })),

        regenerateCloudRoom: () =>
          set((s) => ({
            cloudRoom: {
              code: generateRoomCode(6),
              hostToken: generateHostToken(),
              active: s.cloudRoom.active,
            },
          })),

        undoTournament: () =>
          set((s) => {
            if (s.undoStack.length === 0) return s;
            const prev = s.undoStack[s.undoStack.length - 1];
            return {
              tournament: prev,
              undoStack: s.undoStack.slice(0, -1),
            };
          }),

        getLivePayload: () => {
          const s = get();
          return {
            updatedAt: Date.now(),
            mode: s.mode,
            currency: s.settings.currency,
            language: s.settings.language,
            roundingStep: s.settings.roundingStep,
            tournament: s.tournament,
            cashGame: s.cashGame,
          };
        },

        // ---------------- Clock ----------------
        toggleClock: () =>
          set((s) => {
            const clock = s.tournament.clock;
            const now = Date.now();
            if (clock.isRunning) {
              const rem = getRemainingMs(clock, now);
              return {
                tournament: {
                  ...s.tournament,
                  clock: { ...clock, isRunning: false, remainingMsAtAnchor: rem, anchorTimestamp: null },
                },
              };
            }
            const startRem =
              clock.remainingMsAtAnchor > 0
                ? clock.remainingMsAtAnchor
                : (s.tournament.levels[clock.levelIndex]?.durationMinutes ?? 15) * 60000;
            return {
              tournament: {
                ...s.tournament,
                clock: { ...clock, isRunning: true, remainingMsAtAnchor: startRem, anchorTimestamp: now },
              },
            };
          }),

        pauseClock: () =>
          set((s) => {
            const clock = s.tournament.clock;
            if (!clock.isRunning) return s;
            const rem = getRemainingMs(clock, Date.now());
            return {
              tournament: {
                ...s.tournament,
                clock: { ...clock, isRunning: false, remainingMsAtAnchor: rem, anchorTimestamp: null },
              },
            };
          }),

        adjustClockSeconds: (deltaSeconds) =>
          set((s) => {
            const clock = s.tournament.clock;
            const now = Date.now();
            const currentRem = getRemainingMs(clock, now);
            const nextRem = Math.max(0, currentRem + deltaSeconds * 1000);
            return {
              tournament: {
                ...s.tournament,
                clock: {
                  ...clock,
                  remainingMsAtAnchor: nextRem,
                  anchorTimestamp: clock.isRunning ? now : null,
                },
              },
            };
          }),

        setClockLevel: (levelIndex, autoStart) =>
          set((s) => {
            const clamped = Math.max(0, Math.min(s.tournament.levels.length - 1, levelIndex));
            const lvl = s.tournament.levels[clamped];
            const running = autoStart !== undefined ? autoStart : s.tournament.clock.isRunning;
            const now = Date.now();
            return {
              tournament: {
                ...s.tournament,
                clock: {
                  levelIndex: clamped,
                  isRunning: running,
                  remainingMsAtAnchor: lvl.durationMinutes * 60000,
                  anchorTimestamp: running ? now : null,
                },
              },
            };
          }),

        nextLevel: (autoStart) => {
          const s = get();
          if (s.tournament.clock.levelIndex >= s.tournament.levels.length - 1) return;
          get().setClockLevel(s.tournament.clock.levelIndex + 1, autoStart);
        },

        prevLevel: () => {
          const s = get();
          if (s.tournament.clock.levelIndex <= 0) return;
          get().setClockLevel(s.tournament.clock.levelIndex - 1);
        },

        resetCurrentLevel: () => {
          const s = get();
          const lvl = s.tournament.levels[s.tournament.clock.levelIndex];
          if (!lvl) return;
          set({
            tournament: {
              ...s.tournament,
              clock: {
                ...s.tournament.clock,
                remainingMsAtAnchor: lvl.durationMinutes * 60000,
                anchorTimestamp: s.tournament.clock.isRunning ? Date.now() : null,
              },
            },
          });
        },

        // ---------------- Config & Structure ----------------
        updateTournamentConfig: (patch) =>
          set((s) => {
            const nextConfig = { ...s.tournament.config, ...patch };
            return {
              tournament: {
                ...s.tournament,
                config: nextConfig,
              },
            };
          }),

        setTournamentLevels: (levels, presetId, resetClock = false) =>
          set((s) => {
            if (levels.length === 0) return s;
            const prevIdx = s.tournament.clock.levelIndex;
            const idx = Math.min(prevIdx, levels.length - 1);
            const prevLvl = s.tournament.levels[idx];
            const nextLvl = levels[idx];
            const durationChanged = !prevLvl || prevLvl.durationMinutes !== nextLvl.durationMinutes;
            const shouldResetClock = resetClock || idx !== prevIdx || durationChanged;
            const now = Date.now();
            return {
              undoStack: pushUndo(s),
              tournament: {
                ...s.tournament,
                presetId: presetId ?? s.tournament.presetId,
                levels: levels.map((l) => ({ ...l })),
                clock: shouldResetClock
                  ? {
                      ...s.tournament.clock,
                      levelIndex: idx,
                      remainingMsAtAnchor: nextLvl.durationMinutes * 60000,
                      anchorTimestamp: s.tournament.clock.isRunning ? now : null,
                    }
                  : { ...s.tournament.clock },
              },
            };
          }),

        saveCustomPreset: (name, description, levels, startingStack) =>
          set((s) => ({
            blindPresets: [
              ...s.blindPresets,
              {
                id: uid('preset'),
                name: name.trim() || 'Struttura Custom',
                description: description.trim() || `${levels.filter((l) => !l.isBreak).length} livelli`,
                startingStack,
                anteType: s.tournament.config.anteType,
                levels: levels.map((l) => ({ ...l })),
                isCustom: true,
              },
            ],
          })),

        deleteCustomPreset: (id) =>
          set((s) => ({
            blindPresets: s.blindPresets.filter((p) => p.id !== id || !p.isCustom),
          })),

        startNewTournament: ({ config, levels, presetId, playerNames, autoDrawSeats }) =>
          set((s) => {
            const now = Date.now();
            const cleanNames = playerNames.map((n) => n.trim()).filter(Boolean);
            const players: Player[] = cleanNames.map((name) => ({
              id: uid('p'),
              name,
              paid: false,
              rebuys: 0,
              addon: false,
              status: 'active',
              bountiesWon: 0,
              bountyValueWon: 0,
              joinedAt: now,
            }));

            const tables = autoDrawSeats
              ? assignRandomSeats(
                  players.map((p) => p.id),
                  config.maxSeatsPerTable,
                )
              : assignSequentialSeats(
                  players.map((p) => p.id),
                  config.maxSeatsPerTable,
                );

            const existingRosterLower = new Set(s.roster.map((r) => r.name.toLowerCase()));
            const newFriends: FriendProfile[] = [];
            for (const name of cleanNames) {
              if (!existingRosterLower.has(name.toLowerCase())) {
                existingRosterLower.add(name.toLowerCase());
                newFriends.push({ id: uid('f'), name, createdAt: now });
              }
            }

            return {
              mode: 'tournament',
              undoStack: [],
              roster: newFriends.length > 0 ? [...s.roster, ...newFriends] : s.roster,
              tournament: {
                id: uid('t'),
                createdAt: now,
                presetId,
                config: { ...config },
                levels: levels.map((l) => ({ ...l })),
                clock: {
                  levelIndex: 0,
                  isRunning: false,
                  remainingMsAtAnchor: (levels[0]?.durationMinutes ?? 15) * 60000,
                  anchorTimestamp: null,
                },
                players,
                tables,
              },
            };
          }),

        archiveCurrentTournament: () => {
          const s = get();
          const t = s.tournament;
          if (t.players.length === 0) return null;
          const pool = computePrizePool(t.config, t.players);
          const pcts =
            t.config.customPayoutPercentages.length > 0
              ? t.config.customPayoutPercentages
              : suggestPayoutPercentages(pool.totalEntries, t.config.payoutPlacesOverride);
          const payouts = calculatePayouts(pool.netPrizePool, pcts, s.settings.roundingStep);

          const activePlayers = t.players.filter((p) => p.status === 'active');
          const results: MatchHistoryPlayerResult[] = t.players.map((p) => {
            const place = p.finishPlace ?? (activePlayers.length === 1 && p.status === 'active' ? 1 : activePlayers.length || t.players.length);
            const payout = payouts.find((x) => x.place === place)?.amount ?? 0;
            const buyInTotal =
              t.config.buyIn +
              p.rebuys * t.config.rebuyCost +
              (p.addon ? t.config.addonCost : 0);
            const points = Math.max(1, t.players.length - place + 1 + (place === 1 ? 5 : place === 2 ? 3 : place === 3 ? 1 : 0));
            const net = Math.round((payout + p.bountyValueWon - buyInTotal) * 100) / 100;
            return {
              name: p.name,
              place,
              buyInTotal,
              payout,
              bounties: p.bountiesWon,
              bountyValue: p.bountyValueWon,
              net,
              points,
            };
          });

          results.sort((a, b) => a.place - b.place);
          const entry: MatchHistoryEntry = {
            id: uid('h'),
            type: 'tournament',
            title: t.config.title,
            date: Date.now(),
            playerCount: t.players.length,
            totalPot: pool.grossPool,
            currency: s.settings.currency,
            results,
            summaryText: buildTournamentWhatsAppSummary(t, s.settings.currency, s.settings.roundingStep),
          };

          set({
            history: [entry, ...s.history],
            tournament: { ...t, completedAt: Date.now() },
          });
          return entry;
        },

        // ---------------- Tournament Players ----------------
        addTournamentPlayers: (names, markPaid = false) =>
          set((s) => {
            const seen = new Set(s.tournament.players.map((p) => p.name.trim().toLowerCase()));
            const clean: string[] = [];
            for (const raw of names) {
              const trimmed = raw.trim();
              if (!trimmed) continue;
              const lower = trimmed.toLowerCase();
              if (seen.has(lower)) continue;
              seen.add(lower);
              clean.push(trimmed);
            }
            if (clean.length === 0) return s;
            const now = Date.now();
            const newPlayers: Player[] = clean.map((name) => ({
              id: uid('p'),
              name,
              paid: markPaid,
              rebuys: 0,
              addon: false,
              status: 'active',
              bountiesWon: 0,
              bountyValueWon: 0,
              joinedAt: now,
            }));

            let nextTables = s.tournament.tables;
            for (const p of newPlayers) {
              nextTables = seatLatePlayer(nextTables, p.id, s.tournament.config.maxSeatsPerTable);
            }

            const existingRosterLower = new Set(s.roster.map((r) => r.name.toLowerCase()));
            const newFriends: FriendProfile[] = [];
            for (const name of clean) {
              if (!existingRosterLower.has(name.toLowerCase())) {
                existingRosterLower.add(name.toLowerCase());
                newFriends.push({ id: uid('f'), name, createdAt: now });
              }
            }

            return {
              undoStack: pushUndo(s),
              roster: newFriends.length > 0 ? [...s.roster, ...newFriends] : s.roster,
              tournament: {
                ...s.tournament,
                players: [...s.tournament.players, ...newPlayers],
                tables: nextTables,
              },
            };
          }),

        togglePlayerPaid: (playerId) =>
          set((s) => ({
            tournament: {
              ...s.tournament,
              players: s.tournament.players.map((p) => (p.id === playerId ? { ...p, paid: !p.paid } : p)),
            },
          })),

        addRebuy: (playerId) =>
          set((s) => ({
            undoStack: pushUndo(s),
            tournament: {
              ...s.tournament,
              players: s.tournament.players.map((p) =>
                p.id === playerId ? { ...p, rebuys: p.rebuys + 1 } : p,
              ),
            },
          })),

        removeRebuy: (playerId) =>
          set((s) => ({
            undoStack: pushUndo(s),
            tournament: {
              ...s.tournament,
              players: s.tournament.players.map((p) =>
                p.id === playerId ? { ...p, rebuys: Math.max(0, p.rebuys - 1) } : p,
              ),
            },
          })),

        toggleAddon: (playerId) =>
          set((s) => ({
            undoStack: pushUndo(s),
            tournament: {
              ...s.tournament,
              players: s.tournament.players.map((p) =>
                p.id === playerId ? { ...p, addon: !p.addon } : p,
              ),
            },
          })),

        eliminatePlayer: (playerId, killerId) =>
          set((s) => {
            const target = s.tournament.players.find((p) => p.id === playerId);
            if (!target || target.status === 'eliminated') return s;

            const activeCountBefore = s.tournament.players.filter((p) => p.status === 'active').length;
            const finishPlace = activeCountBefore;
            const bountyAmount =
              s.tournament.config.bountyMode !== 'none' ? s.tournament.config.bountyAmount : 0;

            let updatedPlayers = s.tournament.players.map((p) => {
              if (p.id === playerId) {
                return {
                  ...p,
                  status: 'eliminated' as const,
                  finishPlace,
                  eliminatedAt: Date.now(),
                  eliminatedById: killerId,
                };
              }
              if (killerId && p.id === killerId) {
                return {
                  ...p,
                  bountiesWon: p.bountiesWon + 1,
                  bountyValueWon: Math.round((p.bountyValueWon + bountyAmount) * 100) / 100,
                };
              }
              return p;
            });

            // Auto-crown the winner if 1 active player remains!
            const remaining = updatedPlayers.filter((p) => p.status === 'active');
            if (remaining.length === 1) {
              const winnerId = remaining[0].id;
              updatedPlayers = updatedPlayers.map((p) =>
                p.id === winnerId ? { ...p, finishPlace: 1 } : p,
              );
            }

            const nextTables = removePlayerFromTables(s.tournament.tables, playerId);

            return {
              undoStack: pushUndo(s),
              tournament: {
                ...s.tournament,
                players: updatedPlayers,
                tables: nextTables,
              },
            };
          }),

        reenterPlayer: (playerId, addAsRebuy = true) =>
          set((s) => {
            const target = s.tournament.players.find((p) => p.id === playerId);
            if (!target) return s;

            const prevKillerId = target.eliminatedById;
            const bountyAmount =
              s.tournament.config.bountyMode !== 'none' ? s.tournament.config.bountyAmount : 0;

            const updatedPlayers = s.tournament.players.map((p) => {
              if (p.id === playerId) {
                return {
                  ...p,
                  status: 'active' as const,
                  finishPlace: undefined,
                  eliminatedAt: undefined,
                  eliminatedById: undefined,
                  rebuys: addAsRebuy ? p.rebuys + 1 : p.rebuys,
                };
              }
              // Revert accidental bounty attribution only if restoring without rebuy
              if (!addAsRebuy && prevKillerId && p.id === prevKillerId) {
                return {
                  ...p,
                  bountiesWon: Math.max(0, p.bountiesWon - 1),
                  bountyValueWon: Math.max(0, Math.round((p.bountyValueWon - bountyAmount) * 100) / 100),
                };
              }
              // Clear auto-assigned 1st place if another player comes back in
              if (p.status === 'active' && p.finishPlace === 1) {
                return { ...p, finishPlace: undefined };
              }
              return p;
            });

            const nextTables = seatLatePlayer(
              s.tournament.tables,
              playerId,
              s.tournament.config.maxSeatsPerTable,
            );

            return {
              undoStack: pushUndo(s),
              tournament: {
                ...s.tournament,
                players: updatedPlayers,
                tables: nextTables,
              },
            };
          }),

        updatePlayerChips: (playerId, chips) =>
          set((s) => ({
            tournament: {
              ...s.tournament,
              players: s.tournament.players.map((p) =>
                p.id === playerId ? { ...p, currentChips: chips } : p,
              ),
            },
          })),

        updatePlayerNotes: (playerId, notes) =>
          set((s) => ({
            tournament: {
              ...s.tournament,
              players: s.tournament.players.map((p) => (p.id === playerId ? { ...p, notes } : p)),
            },
          })),

        removeTournamentPlayer: (playerId) =>
          set((s) => ({
            undoStack: pushUndo(s),
            tournament: {
              ...s.tournament,
              players: s.tournament.players.filter((p) => p.id !== playerId),
              tables: removePlayerFromTables(s.tournament.tables, playerId),
            },
          })),

        // ---------------- Tables ----------------
        redrawAllSeats: () =>
          set((s) => {
            const activeIds = s.tournament.players.filter((p) => p.status === 'active').map((p) => p.id);
            return {
              undoStack: pushUndo(s),
              tournament: {
                ...s.tournament,
                tables: assignRandomSeats(activeIds, s.tournament.config.maxSeatsPerTable),
              },
            };
          }),

        applyBalanceRecommendation: () =>
          set((s) => {
            const rec = computeBalanceRecommendation(
              s.tournament.tables,
              s.tournament.players,
              s.tournament.config.maxSeatsPerTable,
            );
            if (!rec) return s;
            return {
              undoStack: pushUndo(s),
              tournament: {
                ...s.tournament,
                tables: applyMoves(s.tournament.tables, rec.moves),
              },
            };
          }),

        swapTableSeats: (from, to) =>
          set((s) => ({
            undoStack: pushUndo(s),
            tournament: {
              ...s.tournament,
              tables: swapSeats(s.tournament.tables, from, to),
            },
          })),

        setMaxSeatsPerTable: (maxSeats) =>
          set((s) => {
            const clamped = Math.max(4, Math.min(10, maxSeats));
            const activeIds = s.tournament.players.filter((p) => p.status === 'active').map((p) => p.id);
            return {
              undoStack: pushUndo(s),
              tournament: {
                ...s.tournament,
                config: { ...s.tournament.config, maxSeatsPerTable: clamped },
                tables: assignRandomSeats(activeIds, clamped),
              },
            };
          }),

        // ---------------- Cash Game ----------------
        startNewCashGame: ({ title, blindsLabel, defaultBuyIn, playerNames }) =>
          set((s) => {
            const now = Date.now();
            const clean = playerNames.map((n) => n.trim()).filter(Boolean);
            return {
              mode: 'cash',
              cashGame: {
                id: uid('c'),
                title: title.trim() || 'Cash Game Amici',
                createdAt: now,
                blindsLabel: blindsLabel.trim() || '0,25€ / 0,50€',
                defaultBuyIn: Math.max(1, defaultBuyIn),
                chipValueRatio: 1,
                players: clean.map((name) => ({
                  id: uid('cp'),
                  name,
                  buyIns: [{ id: uid('bi'), amount: Math.max(1, defaultBuyIn), timestamp: now, paid: true }],
                  isActive: true,
                })),
                settledTransferKeys: [],
                startedAt: now,
                elapsedMs: 0,
              },
            };
          }),

        updateCashMeta: (patch) =>
          set((s) => ({
            cashGame: { ...s.cashGame, ...patch },
          })),

        addCashPlayers: (names) =>
          set((s) => {
            const now = Date.now();
            const seen = new Set(s.cashGame.players.map((p) => p.name.trim().toLowerCase()));
            const clean: string[] = [];
            for (const raw of names) {
              const trimmed = raw.trim();
              if (!trimmed) continue;
              const lower = trimmed.toLowerCase();
              if (seen.has(lower)) continue;
              seen.add(lower);
              clean.push(trimmed);
            }
            if (clean.length === 0) return s;
            const added = clean.map((name) => ({
              id: uid('cp'),
              name,
              buyIns: [{ id: uid('bi'), amount: s.cashGame.defaultBuyIn, timestamp: now, paid: false }],
              isActive: true,
            }));
            return {
              cashGame: {
                ...s.cashGame,
                players: [...s.cashGame.players, ...added],
              },
            };
          }),

        addCashBuyIn: (playerId, amount, paid = false) =>
          set((s) => ({
            cashGame: {
              ...s.cashGame,
              players: s.cashGame.players.map((p) =>
                p.id === playerId
                  ? {
                      ...p,
                      buyIns: [
                        ...p.buyIns,
                        {
                          id: uid('bi'),
                          amount: Math.max(0.5, amount ?? s.cashGame.defaultBuyIn),
                          timestamp: Date.now(),
                          paid,
                        },
                      ],
                    }
                  : p,
              ),
            },
          })),

        removeLastCashBuyIn: (playerId) =>
          set((s) => ({
            cashGame: {
              ...s.cashGame,
              players: s.cashGame.players.map((p) =>
                p.id === playerId && p.buyIns.length > 0
                  ? { ...p, buyIns: p.buyIns.slice(0, -1) }
                  : p,
              ),
            },
          })),

        toggleCashBuyInPaid: (playerId, buyInId) =>
          set((s) => ({
            cashGame: {
              ...s.cashGame,
              players: s.cashGame.players.map((p) =>
                p.id === playerId
                  ? {
                      ...p,
                      buyIns: p.buyIns.map((b) => (b.id === buyInId ? { ...b, paid: !b.paid } : b)),
                    }
                  : p,
              ),
            },
          })),

        setCashOut: (playerId, amount) =>
          set((s) => ({
            cashGame: {
              ...s.cashGame,
              players: s.cashGame.players.map((p) =>
                p.id === playerId ? { ...p, cashOut: amount } : p,
              ),
            },
          })),

        removeCashPlayer: (playerId) =>
          set((s) => ({
            cashGame: {
              ...s.cashGame,
              players: s.cashGame.players.filter((p) => p.id !== playerId),
            },
          })),

        toggleTransferSettled: (key) =>
          set((s) => {
            const exists = s.cashGame.settledTransferKeys.includes(key);
            return {
              cashGame: {
                ...s.cashGame,
                settledTransferKeys: exists
                  ? s.cashGame.settledTransferKeys.filter((k) => k !== key)
                  : [...s.cashGame.settledTransferKeys, key],
              },
            };
          }),

        startCashSessionTimer: () =>
          set((s) => {
            const c = s.cashGame;
            const now = Date.now();
            if (c.startedAt) {
              const added = Math.max(0, now - c.startedAt);
              return {
                cashGame: {
                  ...c,
                  startedAt: null,
                  elapsedMs: (c.elapsedMs ?? 0) + added,
                },
              };
            }
            return {
              cashGame: {
                ...c,
                startedAt: now,
                elapsedMs: c.elapsedMs ?? 0,
              },
            };
          }),

        resetCashSessionTimer: () =>
          set((s) => ({
            cashGame: {
              ...s.cashGame,
              startedAt: null,
              elapsedMs: 0,
            },
          })),

        drawCashSeats: () =>
          set((s) => ({
            cashGame: {
              ...s.cashGame,
              tables: assignRandomSeats(
                s.cashGame.players.map((p) => p.id),
                Math.max(9, s.cashGame.players.length <= 10 ? s.cashGame.players.length : 9),
              ),
            },
          })),

        archiveCurrentCashGame: () => {
          const s = get();
          const c = s.cashGame;
          if (c.players.length === 0) return null;
          const summary = computeCashSummary(c.players);
          const sorted = [...summary.balances].sort((a, b) => b.net - a.net);
          const entry: MatchHistoryEntry = {
            id: uid('h'),
            type: 'cash',
            title: c.title,
            date: Date.now(),
            playerCount: c.players.length,
            totalPot: summary.totalBuyIn,
            currency: s.settings.currency,
            results: sorted.map((b, idx) => ({
              name: b.name,
              place: idx + 1,
              buyInTotal: b.totalBuyIn,
              payout: b.cashOut,
              bounties: 0,
              bountyValue: 0,
              net: b.net,
              points: b.net > 0 ? 3 : 1,
            })),
            summaryText: buildCashWhatsAppSummary(c, s.settings.currency),
          };
          set({
            history: [entry, ...s.history],
            cashGame: { ...c, completedAt: Date.now() },
          });
          return entry;
        },

        // ---------------- Chips ----------------
        setActiveChipSet: (id) => set({ activeChipSetId: id }),
        updateChipSet: (chipSet) =>
          set((s) => ({
            chipSets: s.chipSets.map((cs) => (cs.id === chipSet.id ? chipSet : cs)),
          })),
        addChipSet: (name) =>
          set((s) => {
            const newSet: ChipSet = {
              id: uid('set'),
              name: name.trim() || 'Nuova Valigetta',
              denoms: s.chipSets[0].denoms.map((d) => ({ ...d, id: uid('d') })),
            };
            return {
              chipSets: [...s.chipSets, newSet],
              activeChipSetId: newSet.id,
            };
          }),
        deleteChipSet: (id) =>
          set((s) => {
            if (s.chipSets.length <= 1) return s;
            const filtered = s.chipSets.filter((c) => c.id !== id);
            return {
              chipSets: filtered,
              activeChipSetId: s.activeChipSetId === id ? filtered[0].id : s.activeChipSetId,
            };
          }),

        // ---------------- Roster & History ----------------
        addFriend: (name, nickname) =>
          set((s) => {
            const clean = name.trim();
            if (!clean) return s;
            if (s.roster.some((r) => r.name.toLowerCase() === clean.toLowerCase())) return s;
            return {
              roster: [...s.roster, { id: uid('f'), name: clean, nickname: nickname?.trim() || undefined, createdAt: Date.now() }],
            };
          }),
        removeFriend: (id) => set((s) => ({ roster: s.roster.filter((r) => r.id !== id) })),
        deleteHistoryEntry: (id) => set((s) => ({ history: s.history.filter((h) => h.id !== id) })),

        // ---------------- Backup ----------------
        exportBackupJson: () => {
          const s = get();
          return JSON.stringify(
            {
              version: 1,
              exportedAt: Date.now(),
              mode: s.mode,
              tournament: s.tournament,
              cashGame: s.cashGame,
              chipSets: s.chipSets,
              activeChipSetId: s.activeChipSetId,
              blindPresets: s.blindPresets,
              roster: s.roster,
              history: s.history,
              settings: s.settings,
            },
            null,
            2,
          );
        },

        importBackupJson: (json) => {
          try {
            const data = JSON.parse(json) as Partial<PokerStoreState>;
            if (!data.tournament || !data.cashGame) {
              return { ok: false, error: 'File di backup non valido.' };
            }
            set({
              mode: data.mode ?? 'tournament',
              tournament: data.tournament,
              cashGame: data.cashGame,
              chipSets: Array.isArray(data.chipSets) && data.chipSets.length > 0 ? data.chipSets : get().chipSets,
              activeChipSetId: data.activeChipSetId ?? get().activeChipSetId,
              blindPresets: Array.isArray(data.blindPresets) && data.blindPresets.length > 0 ? data.blindPresets : get().blindPresets,
              roster: Array.isArray(data.roster) ? data.roster : get().roster,
              history: Array.isArray(data.history) ? data.history : get().history,
              settings: data.settings ? { ...get().settings, ...data.settings } : get().settings,
              undoStack: [],
            });
            return { ok: true };
          } catch {
            return { ok: false, error: 'Impossibile leggere il file JSON.' };
          }
        },
      };
    },
    {
      name: 'fiches-poker-v1',
      partialize: (s) => ({
        mode: s.mode,
        tournament: s.tournament,
        cashGame: s.cashGame,
        chipSets: s.chipSets,
        activeChipSetId: s.activeChipSetId,
        blindPresets: s.blindPresets,
        roster: s.roster,
        history: s.history,
        settings: s.settings,
        cloudRoom: s.cloudRoom,
      }),
    },
  ),
);
