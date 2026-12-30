import React, { useState } from 'react';
import { X, Coffee, Play, Pause, SkipBack, SkipForward, AlertTriangle, ArrowRight } from 'lucide-react';
import {
  formatChipNumber,
  formatClock,
  getMinutesUntilNextBreak,
  getNextPlayableLevel,
  getPlayableLevelNumber,
  getRemainingMs,
} from '../engine/blinds';
import {
  calculatePayouts,
  computePrizePool,
  computeTotalChipsInPlay,
  suggestPayoutPercentages,
} from '../engine/payouts';
import { computeBalanceRecommendation, countTablePlayers } from '../engine/seating';
import { computeCashSummary } from '../engine/settlement';
import { formatMoney } from '../engine/share';
import { normalizeRoomCode } from '../engine/liveSync';
import type { AppMode, CashGameState, Currency, TournamentState } from '../engine/types';

interface TvDisplayViewProps {
  mode?: AppMode;
  tournament: TournamentState;
  cashGame?: CashGameState;
  currency: Currency;
  roundingStep: number;
  now: number;
  roomCode?: string;
  connected?: boolean;
  needsRoomCode?: boolean;
  onSubmitRoomCode?: (code: string) => void;
  onExit?: () => void;
  onToggleClock?: () => void;
  onPrevLevel?: () => void;
  onNextLevel?: () => void;
}

export const TvDisplayView: React.FC<TvDisplayViewProps> = ({
  mode = 'tournament',
  tournament,
  cashGame,
  currency,
  roundingStep,
  now,
  roomCode,
  connected,
  needsRoomCode = false,
  onSubmitRoomCode,
  onExit,
  onToggleClock,
  onPrevLevel,
  onNextLevel,
}) => {
  const [codeInput, setCodeInput] = useState('');

  if (needsRoomCode) {
    return (
      <div className="fixed inset-0 z-50 felt-bg text-[#F4F7F5] flex flex-col items-center justify-center p-6">
        <div className="w-full max-w-sm card-glass rounded-3xl p-7 text-center space-y-5">
          <img src={`${import.meta.env.BASE_URL}icon.svg`} alt="" className="w-16 h-16 rounded-2xl mx-auto" />
          <div>
            <h1 className="text-2xl font-extrabold text-[#F7DC94]">Fiches Display TV</h1>
            <p className="text-sm text-[#94A8A1] mt-1">
              Inserisci il codice stanza mostrato sul telefono dell&apos;host.
            </p>
          </div>
          <input
            type="text"
            autoCapitalize="characters"
            placeholder="ES. K7M9PX"
            value={codeInput}
            onChange={(e) => setCodeInput(normalizeRoomCode(e.target.value))}
            onKeyDown={(e) => {
              if (e.key === 'Enter' && codeInput.length >= 4) onSubmitRoomCode?.(codeInput);
            }}
            className="w-full bg-black/40 border border-white/15 rounded-2xl px-4 py-3.5 text-center text-2xl font-black tracking-[0.22em] uppercase text-[#F7DC94]"
          />
          <button
            onClick={() => codeInput.length >= 4 && onSubmitRoomCode?.(codeInput)}
            disabled={codeInput.length < 4}
            className="w-full py-3.5 rounded-2xl bg-[#E8BE67] text-[#1D1606] font-bold text-sm flex items-center justify-center gap-2 disabled:opacity-40"
          >
            Collega TV <ArrowRight className="w-4 h-4" />
          </button>
        </div>
      </div>
    );
  }
  // ---------------- CASH GAME TV DISPLAY ----------------
  if (mode === 'cash' && cashGame) {
    const summary = computeCashSummary(cashGame.players);
    const base = cashGame.elapsedMs ?? 0;
    const live = cashGame.startedAt ? Math.max(0, now - cashGame.startedAt) : 0;
    const totalSecs = Math.floor((base + live) / 1000);
    const hh = String(Math.floor(totalSecs / 3600)).padStart(2, '0');
    const mm = String(Math.floor((totalSecs % 3600) / 60)).padStart(2, '0');
    const ss = String(totalSecs % 60).padStart(2, '0');
    const sorted = [...summary.balances].sort((a, b) => b.totalBuyIn - a.totalBuyIn);

    return (
      <div className="fixed inset-0 z-50 felt-bg text-[#F4F7F5] flex flex-col justify-between p-5 sm:p-8 overflow-y-auto">
        <div className="flex items-center justify-between gap-4">
          <div className="flex items-center gap-3 min-w-0">
            <img src={`${import.meta.env.BASE_URL}icon.svg`} alt="" className="w-9 h-9 rounded-xl" />
            <div className="min-w-0">
              <h1 className="text-lg sm:text-2xl font-extrabold truncate text-[#F7DC94]">{cashGame.title}</h1>
              <div className="text-xs sm:text-sm text-[#94A8A1]">
                Cash Game · Bui {cashGame.blindsLabel} · Buy-in {formatMoney(cashGame.defaultBuyIn, currency)}
              </div>
            </div>
          </div>
          <div className="flex items-center gap-3">
            <div className="px-4 py-1.5 rounded-full text-xs sm:text-sm font-extrabold uppercase tracking-wider border bg-[#E8BE67]/20 border-[#E8BE67]/50 text-[#F7DC94]">
              CASH LIVE
            </div>
            {onExit && (
              <button
                onClick={onExit}
                aria-label="Esci da TV Mode"
                className="p-2.5 rounded-full bg-white/10 hover:bg-white/20 transition"
              >
                <X className="w-5 h-5" />
              </button>
            )}
          </div>
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-center my-auto py-4">
          <div className="lg:col-span-6 text-center space-y-3">
            <div className="text-xs uppercase tracking-[0.2em] text-[#94A8A1] font-bold">
              {cashGame.startedAt ? 'Sessione in corso' : 'Sessione in pausa'}
            </div>
            <div className="text-[clamp(3.6rem,14vw,8.5rem)] leading-none font-extrabold tracking-tight tabular-nums text-white">
              {hh}:{mm}:{ss}
            </div>
            <div className="text-2xl sm:text-4xl font-extrabold text-[#E8BE67] tabular-nums">
              Pot: {formatMoney(summary.totalBuyIn, currency)}
            </div>
            <div className="text-sm sm:text-lg text-[#94A8A1]">
              Bui <span className="text-white font-bold">{cashGame.blindsLabel}</span> · {cashGame.players.length} giocatori
            </div>
          </div>

          <div className="lg:col-span-6 card-gold rounded-3xl p-5 space-y-2.5">
            <div className="text-xs uppercase tracking-wider text-[#F2D186] font-bold">Buy-in al Tavolo</div>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
              {sorted.map((b) => (
                <div key={b.playerId} className="flex items-center justify-between bg-black/30 rounded-xl px-3.5 py-2.5">
                  <span className="text-sm font-bold truncate">{b.name}</span>
                  <span className="text-sm font-extrabold tabular-nums text-[#F7DC94]">
                    {formatMoney(b.totalBuyIn, currency)}
                  </span>
                </div>
              ))}
            </div>
          </div>
        </div>

        <div className="flex items-center justify-between text-xs text-[#62756F]">
          <span>{cashGame.startedAt ? '● LIVE' : '❚❚ IN PAUSA'}</span>
          <span>Fiches — Live Poker</span>
        </div>
      </div>
    );
  }

  // ---------------- TOURNAMENT TV DISPLAY ----------------
  const level = tournament.levels[tournament.clock.levelIndex] ?? tournament.levels[0];
  const remainingMs = getRemainingMs(tournament.clock, now);
  const totalMs = Math.max(1000, level.durationMinutes * 60000);
  const pct = Math.max(0, Math.min(100, (remainingMs / totalMs) * 100));
  const playableNum = getPlayableLevelNumber(tournament.levels, tournament.clock.levelIndex);
  const nextPlayable = getNextPlayableLevel(tournament.levels, tournament.clock.levelIndex);
  const minsToBreak = getMinutesUntilNextBreak(tournament.levels, tournament.clock, now);

  const activePlayers = tournament.players.filter((p) => p.status === 'active');
  const pool = computePrizePool(tournament.config, tournament.players);
  const totalChips = computeTotalChipsInPlay(tournament.config, tournament.players);
  const avgStack = activePlayers.length > 0 ? Math.round(totalChips / activePlayers.length) : 0;
  const avgBB = !level.isBreak && level.bb > 0 ? Math.round(avgStack / level.bb) : null;

  const balanceRec = computeBalanceRecommendation(
    tournament.tables,
    tournament.players,
    tournament.config.maxSeatsPerTable,
  );

  const payoutPcts =
    tournament.config.customPayoutPercentages.length > 0
      ? tournament.config.customPayoutPercentages
      : suggestPayoutPercentages(pool.totalEntries, tournament.config.payoutPlacesOverride);
  const payouts = calculatePayouts(pool.netPrizePool, payoutPcts, roundingStep);

  const isUrgent = remainingMs > 0 && remainingMs <= 10000 && tournament.clock.isRunning;
  const isWarn = remainingMs > 10000 && remainingMs <= 60000 && tournament.clock.isRunning;

  return (
    <div className="fixed inset-0 z-50 felt-bg text-[#F4F7F5] flex flex-col justify-between p-5 sm:p-8 overflow-y-auto">
      {/* Header */}
      <div className="flex items-center justify-between gap-4">
        <div className="flex items-center gap-3 min-w-0">
          <img src={`${import.meta.env.BASE_URL}icon.svg`} alt="" className="w-9 h-9 rounded-xl" />
          <div className="min-w-0">
            <h1 className="text-lg sm:text-2xl font-extrabold truncate text-[#F7DC94]">
              {tournament.config.title}
            </h1>
            <div className="text-xs sm:text-sm text-[#94A8A1]">
              {tournament.tables.length} tavol{tournament.tables.length === 1 ? 'o' : 'i'} · Buy-in{' '}
              {formatMoney(tournament.config.buyIn, currency)}
            </div>
          </div>
        </div>
        <div className="flex items-center gap-3">
          <div
            className={`px-4 py-1.5 rounded-full text-xs sm:text-sm font-extrabold uppercase tracking-wider border ${
              level.isBreak
                ? 'bg-[#E8BE67]/20 border-[#E8BE67]/50 text-[#F7DC94]'
                : 'bg-[#10B981]/20 border-[#10B981]/50 text-[#34D399]'
            }`}
          >
            {level.isBreak ? 'PAUSA' : `LIVELLO ${playableNum}`}
          </div>
          {onExit && (
            <button
              onClick={onExit}
              aria-label="Esci da TV Mode"
              className="p-2.5 rounded-full bg-white/10 hover:bg-white/20 transition"
            >
              <X className="w-5 h-5" />
            </button>
          )}
        </div>
      </div>

      {/* Main Content */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-center my-auto py-4">
        {/* Left Stats */}
        <div className="lg:col-span-3 grid grid-cols-2 lg:grid-cols-1 gap-3">
          <div className="card-glass rounded-3xl p-4 sm:p-5">
            <div className="text-xs uppercase tracking-wider text-[#94A8A1] font-semibold">Giocatori</div>
            <div className="text-3xl sm:text-5xl font-extrabold tabular-nums mt-1">
              {activePlayers.length}
              <span className="text-xl sm:text-2xl text-[#62756F]"> / {tournament.players.length}</span>
            </div>
          </div>
          <div className="card-glass rounded-3xl p-4 sm:p-5">
            <div className="text-xs uppercase tracking-wider text-[#94A8A1] font-semibold">Stack Medio</div>
            <div className="text-2xl sm:text-4xl font-extrabold tabular-nums mt-1">
              {formatChipNumber(avgStack)}
            </div>
            {avgBB !== null && (
              <div className="text-sm sm:text-base font-bold text-[#34D399] tabular-nums">{avgBB} BB</div>
            )}
          </div>
          <div className="card-glass rounded-3xl p-4 sm:p-5 col-span-2 lg:col-span-1">
            <div className="text-xs uppercase tracking-wider text-[#94A8A1] font-semibold">Prossima Pausa</div>
            <div className="text-2xl sm:text-3xl font-extrabold tabular-nums text-[#F2D186] mt-1">
              {level.isBreak ? 'In corso' : minsToBreak !== null ? `tra ${minsToBreak} min` : '—'}
            </div>
          </div>
        </div>

        {/* Center Massive Clock */}
        <div className="lg:col-span-6 text-center space-y-4">
          <div
            className={`text-[clamp(4.5rem,18vw,11rem)] leading-none font-extrabold tracking-tight tabular-nums ${
              isUrgent ? 'text-[#EF4444]' : isWarn ? 'text-[#F59E0B]' : level.isBreak ? 'text-[#E8BE67]' : 'text-white'
            }`}
          >
            {formatClock(remainingMs)}
          </div>

          <div className="w-full max-w-xl mx-auto h-3 rounded-full bg-white/10 overflow-hidden">
            <div
              className="h-full rounded-full transition-all duration-300"
              style={{
                width: `${pct}%`,
                backgroundColor: level.isBreak ? '#E8BE67' : isUrgent ? '#EF4444' : isWarn ? '#F59E0B' : '#10B981',
              }}
            />
          </div>

          {level.isBreak ? (
            <div className="flex items-center justify-center gap-3 text-2xl sm:text-4xl font-extrabold text-[#F7DC94]">
              <Coffee className="w-8 h-8" />
              {level.colorUpChip ? `COLOR-UP ${formatChipNumber(level.colorUpChip)}` : 'PAUSA RELAX'}
            </div>
          ) : (
            <div className="space-y-1">
              <div className="text-4xl sm:text-6xl font-extrabold tabular-nums">
                {formatChipNumber(level.sb)} <span className="text-[#62756F]">/</span>{' '}
                {formatChipNumber(level.bb)}
              </div>
              {level.ante > 0 && (
                <div className="text-lg sm:text-2xl font-bold text-[#E8BE67] tabular-nums">
                  {tournament.config.anteType === 'bba' ? 'BIG BLIND ANTE' : 'ANTE'}{' '}
                  {formatChipNumber(level.ante)}
                </div>
              )}
            </div>
          )}

          {nextPlayable && (
            <div className="text-sm sm:text-lg text-[#94A8A1] tabular-nums pt-2">
              Prossimo livello:{' '}
              <span className="text-white font-bold">
                {formatChipNumber(nextPlayable.sb)} / {formatChipNumber(nextPlayable.bb)}
              </span>
              {nextPlayable.ante > 0 ? ` (${formatChipNumber(nextPlayable.ante)})` : ''}
            </div>
          )}

          {/* Host Discrete Controls */}
          {onToggleClock && (
            <div className="flex items-center justify-center gap-3 pt-2">
              <button
                onClick={onPrevLevel}
                disabled={tournament.clock.levelIndex <= 0}
                className="p-2.5 rounded-full bg-white/10 text-white disabled:opacity-30 active:scale-95 transition"
                aria-label="Livello precedente"
              >
                <SkipBack className="w-4 h-4" />
              </button>
              <button
                onClick={onToggleClock}
                className={`px-5 py-2.5 rounded-full text-xs font-extrabold flex items-center gap-1.5 active:scale-95 transition ${
                  tournament.clock.isRunning ? 'bg-[#E8BE67] text-[#1D1606]' : 'bg-[#10B981] text-[#051B14]'
                }`}
              >
                {tournament.clock.isRunning ? <Pause className="w-4 h-4 fill-current" /> : <Play className="w-4 h-4 fill-current" />}
                {tournament.clock.isRunning ? 'PAUSA' : 'AVVIA'}
              </button>
              <button
                onClick={onNextLevel}
                disabled={tournament.clock.levelIndex >= tournament.levels.length - 1}
                className="p-2.5 rounded-full bg-white/10 text-white disabled:opacity-30 active:scale-95 transition"
                aria-label="Livello successivo"
              >
                <SkipForward className="w-4 h-4" />
              </button>
            </div>
          )}
        </div>

        {/* Right Payouts */}
        <div className="lg:col-span-3 card-gold rounded-3xl p-4 sm:p-5 space-y-3">
          <div>
            <div className="text-xs uppercase tracking-wider text-[#F2D186] font-bold">Montepremi</div>
            <div className="text-3xl sm:text-4xl font-extrabold tabular-nums text-white mt-0.5">
              {formatMoney(pool.netPrizePool, currency)}
            </div>
            {pool.bountyPool > 0 && (
              <div className="text-xs text-[#E8BE67] mt-0.5 tabular-nums">
                + {formatMoney(pool.bountyPool, currency)} pool taglie 🎯
              </div>
            )}
          </div>
          <div className="space-y-1.5 border-t border-white/10 pt-3">
            {payouts.map((slot) => (
              <div key={slot.place} className="flex items-center justify-between text-sm sm:text-base">
                <span className="text-[#D1DFDA] font-semibold">{slot.place}° posto</span>
                <span className="font-extrabold tabular-nums text-[#F7DC94]">
                  {formatMoney(slot.amount, currency)}
                </span>
              </div>
            ))}
          </div>
        </div>
      </div>

      {/* Footer with table status */}
      <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-[#94A8A1]">
        <div className="flex items-center gap-3">
          <span className={tournament.clock.isRunning ? 'text-[#34D399] font-bold' : 'text-[#62756F]'}>
            {tournament.clock.isRunning ? '● LIVE' : '❚❚ IN PAUSA'}
          </span>
          <span className="tabular-nums text-[#C8D6D1]">
            {tournament.tables.map((tb) => `T${tb.tableNumber}: ${countTablePlayers(tb)}`).join(' · ')}
          </span>
          {balanceRec && (
            <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-[#F59E0B]/20 text-[#FDE68A] font-bold">
              <AlertTriangle className="w-3 h-3" />
              {balanceRec.type === 'break_table'
                ? `Chiudi T${balanceRec.sourceTableNumber}`
                : 'Bilancia tavoli'}
            </span>
          )}
        </div>
        <span className="text-[#62756F]">
          {roomCode ? `Stanza ${roomCode}${connected === false ? ' (riconnessione...)' : ''} · ` : ''}Fiches — Live Poker
        </span>
      </div>
    </div>
  );
};
