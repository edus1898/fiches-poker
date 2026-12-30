import React, { useEffect, useState } from 'react';
import {
  Play,
  Pause,
  SkipBack,
  SkipForward,
  Minus,
  Plus,
  Coffee,
  SlidersHorizontal,
  ArrowRightLeft,
  AlertTriangle,
  PlusCircle,
  Trophy,
  RotateCcw,
  Pencil,
} from 'lucide-react';
import {
  formatChipNumber,
  formatClock,
  getMinutesUntilNextBreak,
  getNextPlayableLevel,
  getPlayableLevelNumber,
  getRemainingMs,
} from '../engine/blinds';
import { computePrizePool, computeTotalChipsInPlay } from '../engine/payouts';
import { computeBalanceRecommendation } from '../engine/seating';
import { computeCashSummary } from '../engine/settlement';
import { formatMoney } from '../engine/share';
import { usePokerStore } from '../store/usePokerStore';
import { Pill } from '../components/ui';

interface TimerViewProps {
  now: number;
  onOpenStructure: () => void;
  onOpenEditTournament: () => void;
  onOpenNewMatch: () => void;
  onNavigateTables: () => void;
  onNavigatePlayers: () => void;
  onToast: (msg: string) => void;
}

export const TimerView: React.FC<TimerViewProps> = ({
  now,
  onOpenStructure,
  onOpenEditTournament,
  onOpenNewMatch,
  onNavigateTables,
  onNavigatePlayers,
  onToast,
}) => {
  const mode = usePokerStore((s) => s.mode);
  const tournament = usePokerStore((s) => s.tournament);
  const cashGame = usePokerStore((s) => s.cashGame);
  const currency = usePokerStore((s) => s.settings.currency);
  const toggleClock = usePokerStore((s) => s.toggleClock);
  const adjustClockSeconds = usePokerStore((s) => s.adjustClockSeconds);
  const nextLevel = usePokerStore((s) => s.nextLevel);
  const prevLevel = usePokerStore((s) => s.prevLevel);
  const resetCurrentLevel = usePokerStore((s) => s.resetCurrentLevel);
  const startCashSessionTimer = usePokerStore((s) => s.startCashSessionTimer);
  const resetCashSessionTimer = usePokerStore((s) => s.resetCashSessionTimer);

  const [cashElapsed, setCashElapsed] = useState(0);
  const [confirmReset, setConfirmReset] = useState(false);

  useEffect(() => {
    if (!confirmReset) return;
    const id = setTimeout(() => setConfirmReset(false), 2600);
    return () => clearTimeout(id);
  }, [confirmReset]);

  useEffect(() => {
    if (mode !== 'cash') return;
    const base = cashGame.elapsedMs ?? 0;
    const live = cashGame.startedAt ? Math.max(0, now - cashGame.startedAt) : 0;
    setCashElapsed(base + live);
  }, [mode, cashGame.startedAt, cashGame.elapsedMs, now]);

  if (mode === 'cash') {
    const summary = computeCashSummary(cashGame.players);
    const totalSecs = Math.floor(cashElapsed / 1000);
    const h = Math.floor(totalSecs / 3600);
    const m = Math.floor((totalSecs % 3600) / 60);
    const s = totalSecs % 60;
    const elapsedText = `${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;

    return (
      <div className="px-4 pt-3 pb-nav space-y-5 max-w-lg mx-auto">
        <div className="text-center space-y-1">
          <Pill tone="gold">Cash Game Live</Pill>
          <h2 className="text-xl font-bold text-[#F4F7F5] mt-2">{cashGame.title}</h2>
          <p className="text-sm text-[#94A8A1] font-medium">Bui {cashGame.blindsLabel}</p>
        </div>

        {/* Cash Timer Ring */}
        <div className="flex flex-col items-center justify-center py-4">
          <div className="w-60 h-60 rounded-full bg-[#111917] border border-[#E8BE67]/30 flex flex-col items-center justify-center shadow-[0_0_50px_rgba(232,190,103,0.12)]">
            <span className="text-[11px] uppercase tracking-[0.18em] text-[#94A8A1] font-semibold">
              {cashGame.startedAt ? 'Durata sessione' : 'Pronto al tavolo'}
            </span>
            <span className="text-4xl font-extrabold tabular-nums text-[#F4F7F5] mt-2">{elapsedText}</span>
            <span className="text-xs font-semibold text-[#E8BE67] mt-2">
              Buy-in base: {formatMoney(cashGame.defaultBuyIn, currency)}
            </span>
          </div>
        </div>

        {/* Controls */}
        <div className="flex justify-center gap-2.5">
          <button
            onClick={startCashSessionTimer}
            className={`px-7 py-3.5 rounded-2xl font-bold text-sm flex items-center gap-2 active:scale-95 transition ${
              cashGame.startedAt
                ? 'bg-[#182320] text-[#F4F7F5] border border-white/15'
                : 'bg-[#E8BE67] text-[#1D1606]'
            }`}
          >
            {cashGame.startedAt ? <Pause className="w-4 h-4" /> : <Play className="w-4 h-4" />}
            {cashGame.startedAt ? 'Pausa' : cashElapsed > 0 ? 'Riprendi' : 'Avvia Sessione'}
          </button>
          {(cashElapsed > 0 || cashGame.startedAt) && (
            <button
              onClick={() => {
                resetCashSessionTimer();
                onToast('Cronometro azzerato');
              }}
              aria-label="Azzera cronometro"
              className="px-4 py-3.5 rounded-2xl bg-[#182320] border border-white/10 text-[#94A8A1] hover:text-white active:scale-95 transition"
            >
              <RotateCcw className="w-4 h-4" />
            </button>
          )}
        </div>

        {/* 3 Metrics */}
        <div className="grid grid-cols-3 gap-2.5">
          <div className="card-glass rounded-2xl p-3.5 text-center">
            <div className="text-[10px] uppercase tracking-wider text-[#94A8A1]">Giocatori</div>
            <div className="text-xl font-extrabold tabular-nums mt-1">{cashGame.players.length}</div>
          </div>
          <div className="card-glass rounded-2xl p-3.5 text-center">
            <div className="text-[10px] uppercase tracking-wider text-[#94A8A1]">Pot al tavolo</div>
            <div className="text-xl font-extrabold tabular-nums text-[#E8BE67] mt-1">
              {formatMoney(summary.totalBuyIn, currency)}
            </div>
          </div>
          <div className="card-glass rounded-2xl p-3.5 text-center">
            <div className="text-[10px] uppercase tracking-wider text-[#94A8A1]">Contati</div>
            <div className="text-xl font-extrabold tabular-nums text-[#34D399] mt-1">
              {summary.countedPlayers}/{cashGame.players.length}
            </div>
          </div>
        </div>

        {/* Quick Actions */}
        <div className="grid grid-cols-2 gap-2.5">
          <button
            onClick={onNavigatePlayers}
            className="py-3.5 rounded-2xl bg-[#10B981] text-[#051B14] font-bold text-xs flex items-center justify-center gap-2 active:scale-95 transition"
          >
            <PlusCircle className="w-4 h-4" /> Ricariche & Conti
          </button>
          <button
            onClick={onOpenNewMatch}
            className="py-3.5 rounded-2xl bg-[#182320] border border-white/10 text-[#F4F7F5] font-bold text-xs flex items-center justify-center gap-2 active:scale-95 transition"
          >
            <Trophy className="w-4 h-4" /> Nuova Partita
          </button>
        </div>
      </div>
    );
  }

  // ---------------- TOURNAMENT MODE ----------------
  const level = tournament.levels[tournament.clock.levelIndex] ?? tournament.levels[0];
  const remainingMs = getRemainingMs(tournament.clock, now);
  const totalMs = Math.max(1000, level.durationMinutes * 60000);
  const progress = Math.max(0, Math.min(1, remainingMs / totalMs));
  const playableNum = getPlayableLevelNumber(tournament.levels, tournament.clock.levelIndex);
  const nextPlayable = getNextPlayableLevel(tournament.levels, tournament.clock.levelIndex);
  const minsToBreak = getMinutesUntilNextBreak(tournament.levels, tournament.clock, now);

  const activePlayers = tournament.players.filter((p) => p.status === 'active');
  const pool = computePrizePool(tournament.config, tournament.players);
  const totalChipsInPlay = computeTotalChipsInPlay(tournament.config, tournament.players);
  const avgStack = activePlayers.length > 0 ? Math.round(totalChipsInPlay / activePlayers.length) : 0;
  const avgBB = !level.isBreak && level.bb > 0 ? Math.round(avgStack / level.bb) : null;

  const balanceRec = computeBalanceRecommendation(
    tournament.tables,
    tournament.players,
    tournament.config.maxSeatsPerTable,
  );

  const winner = activePlayers.length === 1 && tournament.players.length > 1 ? activePlayers[0] : null;
  const rebuyClosingSoon =
    tournament.config.rebuyAllowed &&
    tournament.config.rebuyMaxLevel > 0 &&
    !level.isBreak &&
    playableNum === tournament.config.rebuyMaxLevel;

  const isAmber = remainingMs > 10000 && remainingMs <= 60000 && tournament.clock.isRunning;
  const isCrimson = remainingMs > 0 && remainingMs <= 10000 && tournament.clock.isRunning;

  const ringColor = level.isBreak
    ? '#E8BE67'
    : isCrimson
      ? '#EF4444'
      : isAmber
        ? '#F59E0B'
        : '#10B981';

  const radius = 114;
  const circ = 2 * Math.PI * radius;
  const dashOffset = circ * (1 - progress);

  return (
    <div className="px-4 pt-2 pb-nav space-y-4 max-w-lg mx-auto">
      {/* Winner Banner */}
      {winner && (
        <div className="card-gold rounded-2xl p-3.5 flex items-center gap-3">
          <Trophy className="w-7 h-7 text-[#E8BE67] shrink-0" />
          <div className="flex-1 min-w-0">
            <div className="text-[11px] uppercase tracking-wider font-bold text-[#E8BE67]">Vincitore del Torneo!</div>
            <div className="text-base font-extrabold text-white truncate">{winner.name}</div>
          </div>
          <button
            onClick={onNavigatePlayers}
            className="px-3 py-1.5 rounded-xl bg-[#E8BE67] text-[#1D1606] text-xs font-bold shrink-0"
          >
            Premi
          </button>
        </div>
      )}

      {/* Tournament Title (tap to edit) */}
      <div className="flex justify-center">
        <button
          onClick={onOpenEditTournament}
          className="inline-flex items-center gap-1.5 text-sm font-bold text-[#D1DFDA] hover:text-white active:scale-95 transition max-w-full"
        >
          <span className="truncate">{tournament.config.title}</span>
          <Pencil className="w-3 h-3 text-[#62756F] shrink-0" />
        </button>
      </div>

      {/* Level Badge */}
      <div className="flex items-center justify-center gap-2">
        {level.isBreak ? (
          <Pill tone="gold" className="text-xs px-3 py-1">
            <Coffee className="w-3.5 h-3.5" /> PAUSA {level.durationMinutes}m
          </Pill>
        ) : (
          <Pill tone="emerald" className="text-xs px-3 py-1">
            LIVELLO {playableNum} · {level.durationMinutes}m
          </Pill>
        )}
        {!level.isBreak && tournament.config.bountyMode !== 'none' && (
          <Pill tone="amber" className="text-xs px-2.5 py-1">
            🎯 {formatMoney(tournament.config.bountyAmount, currency)}
          </Pill>
        )}
      </div>

      {/* Main Countdown Circle */}
      <div className="flex flex-col items-center justify-center">
        <div
          className={`relative w-[264px] h-[264px] flex items-center justify-center rounded-full ${
            isCrimson ? 'pulse-urgent' : ''
          }`}
        >
          <svg className="w-full h-full -rotate-90" viewBox="0 0 264 264">
            <circle
              cx="132"
              cy="132"
              r={radius}
              fill="rgba(17,25,23,0.75)"
              stroke="rgba(255,255,255,0.07)"
              strokeWidth="10"
            />
            <circle
              cx="132"
              cy="132"
              r={radius}
              fill="none"
              stroke={ringColor}
              strokeWidth="10"
              strokeLinecap="round"
              strokeDasharray={circ}
              strokeDashoffset={dashOffset}
              style={{ transition: 'stroke-dashoffset 0.25s linear, stroke 0.25s ease' }}
            />
          </svg>

          <div className="absolute inset-0 flex flex-col items-center justify-center text-center px-6">
            <span
              className={`text-[60px] leading-none font-extrabold tracking-tight tabular-nums ${
                isCrimson ? 'text-[#F87171]' : isAmber ? 'text-[#FBBF24]' : level.isBreak ? 'text-[#F2D186]' : 'text-[#F4F7F5]'
              }`}
            >
              {formatClock(remainingMs)}
            </span>

            {level.isBreak ? (
              <div className="mt-3 space-y-1">
                <div className="text-sm font-bold text-[#E8BE67]">
                  {level.colorUpChip ? `Color-up fiches da ${formatChipNumber(level.colorUpChip)}` : 'Pausa relax'}
                </div>
                {nextPlayable && (
                  <div className="text-xs text-[#94A8A1] tabular-nums">
                    Ripresa: {formatChipNumber(nextPlayable.sb)} / {formatChipNumber(nextPlayable.bb)}
                    {nextPlayable.ante > 0 ? ` (${formatChipNumber(nextPlayable.ante)})` : ''}
                  </div>
                )}
              </div>
            ) : (
              <div className="mt-2.5">
                <div className="text-[28px] leading-tight font-extrabold tabular-nums text-[#F4F7F5]">
                  {formatChipNumber(level.sb)} <span className="text-[#62756F] font-normal">/</span>{' '}
                  {formatChipNumber(level.bb)}
                </div>
                {level.ante > 0 && (
                  <div className="text-xs font-bold text-[#E8BE67] mt-0.5 tabular-nums">
                    {tournament.config.anteType === 'bba' ? 'BBA' : 'Ante'} {formatChipNumber(level.ante)}
                  </div>
                )}
              </div>
            )}

            {!level.isBreak && nextPlayable && (
              <div className="mt-3 px-2.5 py-1 rounded-full bg-white/[0.06] text-[11px] text-[#94A8A1] tabular-nums">
                Poi: <span className="text-[#D1DFDA] font-semibold">{formatChipNumber(nextPlayable.sb)}/{formatChipNumber(nextPlayable.bb)}</span>
                {nextPlayable.ante > 0 ? ` (${formatChipNumber(nextPlayable.ante)})` : ''}
              </div>
            )}
          </div>
        </div>
      </div>

      {/* Tactile Transport Controls */}
      <div className="flex items-center justify-center gap-2.5">
        <button
          onClick={prevLevel}
          disabled={tournament.clock.levelIndex <= 0}
          aria-label="Livello precedente"
          className="w-12 h-12 rounded-2xl bg-[#182320] border border-white/[0.07] flex items-center justify-center text-[#D1DFDA] disabled:opacity-30 active:scale-95 transition"
        >
          <SkipBack className="w-5 h-5" />
        </button>

        <button
          onClick={() => adjustClockSeconds(-60)}
          aria-label="Meno 1 minuto"
          className="h-12 px-3 rounded-2xl bg-[#182320] border border-white/[0.07] flex items-center gap-0.5 text-xs font-bold text-[#D1DFDA] active:scale-95 transition"
        >
          <Minus className="w-3.5 h-3.5" />1m
        </button>

        <button
          onClick={toggleClock}
          aria-label={tournament.clock.isRunning ? 'Pausa' : 'Avvia'}
          className={`w-16 h-16 rounded-full flex items-center justify-center shadow-xl active:scale-95 transition ${
            tournament.clock.isRunning
              ? 'bg-[#E8BE67] text-[#1D1606]'
              : 'bg-[#10B981] text-[#051B14]'
          }`}
        >
          {tournament.clock.isRunning ? (
            <Pause className="w-7 h-7 fill-current" />
          ) : (
            <Play className="w-7 h-7 fill-current ml-0.5" />
          )}
        </button>

        <button
          onClick={() => adjustClockSeconds(60)}
          aria-label="Più 1 minuto"
          className="h-12 px-3 rounded-2xl bg-[#182320] border border-white/[0.07] flex items-center gap-0.5 text-xs font-bold text-[#D1DFDA] active:scale-95 transition"
        >
          <Plus className="w-3.5 h-3.5" />1m
        </button>

        <button
          onClick={() => nextLevel()}
          disabled={tournament.clock.levelIndex >= tournament.levels.length - 1}
          aria-label="Livello successivo"
          className="w-12 h-12 rounded-2xl bg-[#182320] border border-white/[0.07] flex items-center justify-center text-[#D1DFDA] disabled:opacity-30 active:scale-95 transition"
        >
          <SkipForward className="w-5 h-5" />
        </button>
      </div>

      {/* 4 Compact Metrics */}
      <div className="grid grid-cols-2 gap-2.5">
        <button
          onClick={onNavigatePlayers}
          className="card-glass rounded-2xl p-3 text-left active:scale-[0.98] transition"
        >
          <div className="text-[10px] uppercase tracking-wider text-[#94A8A1] font-semibold">In gioco</div>
          <div className="flex items-baseline gap-1.5 mt-0.5">
            <span className="text-xl font-extrabold tabular-nums text-[#F4F7F5]">{activePlayers.length}</span>
            <span className="text-xs text-[#62756F] tabular-nums">/ {tournament.players.length}</span>
            {pool.totalRebuys > 0 && (
              <span className="ml-auto text-[10px] font-bold text-[#E8BE67] tabular-nums">
                +{pool.totalRebuys}R
              </span>
            )}
          </div>
        </button>

        <button
          onClick={onNavigatePlayers}
          className="card-glass rounded-2xl p-3 text-left active:scale-[0.98] transition"
        >
          <div className="text-[10px] uppercase tracking-wider text-[#94A8A1] font-semibold">Montepremi</div>
          <div className="flex items-baseline gap-1.5 mt-0.5">
            <span className="text-xl font-extrabold tabular-nums text-[#E8BE67]">
              {formatMoney(pool.netPrizePool, currency)}
            </span>
            {pool.bountyPool > 0 && (
              <span className="ml-auto text-[10px] text-[#94A8A1] tabular-nums">
                +{formatMoney(pool.bountyPool, currency)}🎯
              </span>
            )}
          </div>
        </button>

        <div className="card-glass rounded-2xl p-3">
          <div className="text-[10px] uppercase tracking-wider text-[#94A8A1] font-semibold">Stack medio</div>
          <div className="flex items-baseline gap-1.5 mt-0.5">
            <span className="text-lg font-extrabold tabular-nums text-[#F4F7F5]">
              {formatChipNumber(avgStack)}
            </span>
            {avgBB !== null && (
              <span className="text-xs font-bold text-[#34D399] tabular-nums">{avgBB} BB</span>
            )}
          </div>
        </div>

        <div className="card-glass rounded-2xl p-3">
          <div className="text-[10px] uppercase tracking-wider text-[#94A8A1] font-semibold">
            {level.isBreak ? 'Stato' : 'Pausa tra'}
          </div>
          <div className="text-lg font-extrabold tabular-nums text-[#F4F7F5] mt-0.5">
            {level.isBreak ? 'In pausa' : minsToBreak !== null ? `${minsToBreak} min` : '—'}
          </div>
        </div>
      </div>

      {/* Contextual Smart Alerts (only when relevant) */}
      {balanceRec && (
        <button
          onClick={onNavigateTables}
          className="w-full rounded-2xl p-3 bg-[#F59E0B]/12 border border-[#F59E0B]/35 flex items-center gap-3 text-left active:scale-[0.99] transition"
        >
          <ArrowRightLeft className="w-5 h-5 text-[#FBBF24] shrink-0" />
          <div className="flex-1 min-w-0">
            <div className="text-xs font-bold text-[#FDE68A]">
              {balanceRec.type === 'break_table'
                ? `Chiudi il Tavolo ${balanceRec.sourceTableNumber}!`
                : 'Tavoli sbilanciati'}
            </div>
            <div className="text-[11px] text-[#FCD34D]/80 truncate">
              {balanceRec.moves.length} spostament{balanceRec.moves.length === 1 ? 'o' : 'i'} pronti da applicare
            </div>
          </div>
          <span className="text-xs font-bold text-[#FDE68A] shrink-0">Apri →</span>
        </button>
      )}

      {rebuyClosingSoon && (
        <div className="rounded-2xl p-3 bg-[#EF4444]/10 border border-[#EF4444]/30 flex items-center gap-2.5 text-xs text-[#FCA5A5]">
          <AlertTriangle className="w-4 h-4 shrink-0" />
          <span>Ultimo livello disponibile per <b>Rebuy</b>!</span>
        </div>
      )}

      {/* Clean Quick Buttons */}
      <div className="grid grid-cols-3 gap-2 pt-1">
        <button
          onClick={onOpenStructure}
          className="py-2.5 px-2 rounded-2xl bg-[#182320] border border-white/[0.07] text-[11px] font-bold text-[#D1DFDA] flex items-center justify-center gap-1.5 active:scale-95 transition"
        >
          <SlidersHorizontal className="w-3.5 h-3.5 text-[#10B981]" />
          Struttura
        </button>
        <button
          onClick={() => {
            if (!confirmReset) {
              setConfirmReset(true);
              return;
            }
            resetCurrentLevel();
            setConfirmReset(false);
            onToast('Livello riavviato');
          }}
          className={`py-2.5 px-2 rounded-2xl border text-[11px] font-bold flex items-center justify-center gap-1.5 active:scale-95 transition ${
            confirmReset
              ? 'bg-[#F59E0B]/20 border-[#F59E0B]/50 text-[#FDE68A]'
              : 'bg-[#182320] border-white/[0.07] text-[#D1DFDA]'
          }`}
        >
          <RotateCcw className={`w-3.5 h-3.5 ${confirmReset ? 'text-[#FBBF24]' : 'text-[#94A8A1]'}`} />
          {confirmReset ? 'Conferma?' : 'Reset liv.'}
        </button>
        <button
          onClick={onOpenNewMatch}
          className="py-2.5 px-2 rounded-2xl bg-[#182320] border border-white/[0.07] text-[11px] font-bold text-[#D1DFDA] flex items-center justify-center gap-1.5 active:scale-95 transition"
        >
          <PlusCircle className="w-3.5 h-3.5 text-[#E8BE67]" />
          Nuovo
        </button>
      </div>
    </div>
  );
};
