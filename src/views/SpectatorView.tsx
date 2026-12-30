import React, { useMemo, useState } from 'react';
import { Search, Wifi, WifiOff, ArrowRight } from 'lucide-react';
import { formatChipNumber, formatClock, getNextPlayableLevel, getPlayableLevelNumber, getRemainingMs } from '../engine/blinds';
import { calculatePayouts, computePrizePool, suggestPayoutPercentages } from '../engine/payouts';
import { getPlayerSeatMap } from '../engine/seating';
import { computeCashSummary } from '../engine/settlement';
import { formatMoney } from '../engine/share';
import { normalizeRoomCode } from '../engine/liveSync';
import { Pill } from '../components/ui';
import type { LiveSyncPayload } from '../engine/types';

interface SpectatorViewProps {
  payload: LiveSyncPayload | null;
  connected: boolean;
  now: number;
  roomCode?: string;
  needsRoomCode?: boolean;
  onSubmitRoomCode?: (code: string) => void;
}

export const SpectatorView: React.FC<SpectatorViewProps> = ({
  payload,
  connected,
  now,
  roomCode,
  needsRoomCode = false,
  onSubmitRoomCode,
}) => {
  const [nameQuery, setNameQuery] = useState('');
  const [codeInput, setCodeInput] = useState('');

  const tournament = payload?.tournament;
  const cashGame = payload?.cashGame;
  const currency = payload?.currency ?? '€';
  const mode = payload?.mode ?? 'tournament';

  const seatMap = useMemo(
    () => (tournament ? getPlayerSeatMap(tournament.tables) : {}),
    [tournament],
  );

  if (needsRoomCode) {
    return (
      <div className="min-h-screen felt-bg flex flex-col items-center justify-center p-6 text-center">
        <div className="w-full max-w-xs card-glass rounded-3xl p-6 space-y-4">
          <img src={`${import.meta.env.BASE_URL}icon.svg`} alt="" className="w-14 h-14 rounded-2xl mx-auto" />
          <div>
            <h1 className="text-xl font-extrabold">Fiches Live</h1>
            <p className="text-xs text-[#94A8A1] mt-1">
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
            className="w-full bg-black/40 border border-white/15 rounded-2xl px-4 py-3 text-center text-xl font-black tracking-[0.2em] uppercase text-[#F7DC94]"
          />
          <button
            onClick={() => codeInput.length >= 4 && onSubmitRoomCode?.(codeInput)}
            disabled={codeInput.length < 4}
            className="w-full py-3 rounded-2xl bg-[#10B981] text-[#051B14] font-bold text-sm flex items-center justify-center gap-1.5 disabled:opacity-40"
          >
            Entra nella Stanza <ArrowRight className="w-4 h-4" />
          </button>
        </div>
      </div>
    );
  }

  if (!payload || !tournament) {
    return (
      <div className="min-h-screen felt-bg flex flex-col items-center justify-center p-6 text-center space-y-3">
        <img src={`${import.meta.env.BASE_URL}icon.svg`} alt="" className="w-16 h-16 rounded-2xl" />
        <h1 className="text-xl font-extrabold">Fiches Live</h1>
        {roomCode && <Pill tone="gold">Stanza {roomCode}</Pill>}
        <p className="text-sm text-[#94A8A1] max-w-xs">
          In attesa che l&apos;host invii i dati della partita...
        </p>
      </div>
    );
  }

  // ---------------- CASH GAME SPECTATOR ----------------
  if (mode === 'cash' && cashGame) {
    const summary = computeCashSummary(cashGame.players);
    const base = cashGame.elapsedMs ?? 0;
    const live = cashGame.startedAt ? Math.max(0, now - cashGame.startedAt) : 0;
    const totalSecs = Math.floor((base + live) / 1000);
    const hh = String(Math.floor(totalSecs / 3600)).padStart(2, '0');
    const mm = String(Math.floor((totalSecs % 3600) / 60)).padStart(2, '0');
    const ss = String(totalSecs % 60).padStart(2, '0');

    return (
      <div className="min-h-screen felt-bg px-4 pt-5 pb-10 max-w-lg mx-auto space-y-4">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-2.5 min-w-0">
            <img src={`${import.meta.env.BASE_URL}icon.svg`} alt="" className="w-8 h-8 rounded-xl" />
            <div className="min-w-0">
              <h1 className="text-base font-extrabold leading-tight truncate">{cashGame.title}</h1>
              <span className="text-[11px] text-[#94A8A1]">
                Cash Game · Bui {cashGame.blindsLabel}{roomCode ? ` · ${roomCode}` : ''}
              </span>
            </div>
          </div>
          <Pill tone={connected ? 'emerald' : 'amber'}>
            {connected ? <Wifi className="w-3 h-3" /> : <WifiOff className="w-3 h-3" />}
            {connected ? 'Live' : 'Riconnessione'}
          </Pill>
        </div>

        <div className="card-gold rounded-3xl p-5 text-center space-y-1.5">
          <Pill tone="gold">Pot Totale</Pill>
          <div className="text-4xl font-extrabold tabular-nums text-white">
            {formatMoney(summary.totalBuyIn, currency)}
          </div>
          <div className="text-sm font-bold text-[#F7DC94] tabular-nums">
            {hh}:{mm}:{ss} · {cashGame.players.length} giocatori
          </div>
        </div>

        <div className="card-glass rounded-2xl p-4 space-y-2">
          <div className="text-xs font-bold text-[#F2D186]">Buy-in al Tavolo</div>
          {[...summary.balances]
            .sort((a, b) => b.totalBuyIn - a.totalBuyIn)
            .map((b) => (
              <div key={b.playerId} className="flex justify-between text-xs py-1.5 border-b border-white/[0.05] last:border-0">
                <span className="font-bold">{b.name}</span>
                <span className="font-bold tabular-nums text-[#F7DC94]">
                  {formatMoney(b.totalBuyIn, currency)}
                </span>
              </div>
            ))}
        </div>
      </div>
    );
  }

  // ---------------- TOURNAMENT SPECTATOR ----------------
  const level = tournament.levels[tournament.clock.levelIndex] ?? tournament.levels[0];
  const remainingMs = getRemainingMs(tournament.clock, now);
  const playableNum = getPlayableLevelNumber(tournament.levels, tournament.clock.levelIndex);
  const nextPlayable = getNextPlayableLevel(tournament.levels, tournament.clock.levelIndex);
  const activePlayers = tournament.players.filter((p) => p.status === 'active');
  const pool = computePrizePool(tournament.config, tournament.players);
  const pcts =
    tournament.config.customPayoutPercentages.length > 0
      ? tournament.config.customPayoutPercentages
      : suggestPayoutPercentages(pool.totalEntries, tournament.config.payoutPlacesOverride);
  const roundingStep = payload?.roundingStep ?? 5;
  const payouts = calculatePayouts(pool.netPrizePool, pcts, roundingStep);

  const q = nameQuery.trim().toLowerCase();
  const matchedPlayers = q
    ? tournament.players.filter((p) => p.name.toLowerCase().includes(q))
    : [];

  return (
    <div className="min-h-screen felt-bg px-4 pt-5 pb-10 max-w-lg mx-auto space-y-4">
      <div className="flex items-center justify-between">
        <div className="flex items-center gap-2.5 min-w-0">
          <img src={`${import.meta.env.BASE_URL}icon.svg`} alt="" className="w-8 h-8 rounded-xl" />
          <div className="min-w-0">
            <h1 className="text-base font-extrabold leading-tight truncate">{tournament.config.title}</h1>
            <span className="text-[11px] text-[#94A8A1]">
              Vista Spettatore{roomCode ? ` · Stanza ${roomCode}` : ''}
            </span>
          </div>
        </div>
        <Pill tone={connected ? 'emerald' : 'amber'}>
          {connected ? <Wifi className="w-3 h-3" /> : <WifiOff className="w-3 h-3" />}
          {connected ? 'Live' : 'Riconnessione'}
        </Pill>
      </div>

      {/* Live Clock Card */}
      <div className="card-gold rounded-3xl p-5 text-center space-y-2">
        <Pill tone={level.isBreak ? 'gold' : 'emerald'}>
          {level.isBreak ? 'PAUSA' : `LIVELLO ${playableNum}`}
        </Pill>
        <div className="text-6xl font-extrabold tabular-nums text-white">{formatClock(remainingMs)}</div>
        {level.isBreak ? (
          <div className="text-lg font-bold text-[#F7DC94]">
            {level.colorUpChip ? `Color-up ${formatChipNumber(level.colorUpChip)}` : 'Pausa relax'}
          </div>
        ) : (
          <div className="text-2xl font-extrabold tabular-nums">
            {formatChipNumber(level.sb)} / {formatChipNumber(level.bb)}
            {level.ante > 0 && (
              <span className="text-base text-[#E8BE67] ml-2">({formatChipNumber(level.ante)})</span>
            )}
          </div>
        )}
        {nextPlayable && (
          <div className="text-xs text-[#94A8A1] tabular-nums">
            Poi: {formatChipNumber(nextPlayable.sb)} / {formatChipNumber(nextPlayable.bb)}
          </div>
        )}
      </div>

      {/* Stats */}
      <div className="grid grid-cols-2 gap-2.5">
        <div className="card-glass rounded-2xl p-3 text-center">
          <div className="text-[10px] uppercase text-[#94A8A1]">In gioco</div>
          <div className="text-xl font-extrabold tabular-nums mt-0.5">
            {activePlayers.length}/{tournament.players.length}
          </div>
        </div>
        <div className="card-glass rounded-2xl p-3 text-center">
          <div className="text-[10px] uppercase text-[#94A8A1]">Montepremi</div>
          <div className="text-xl font-extrabold tabular-nums text-[#E8BE67] mt-0.5">
            {formatMoney(pool.netPrizePool, currency)}
          </div>
        </div>
      </div>

      {/* Find my seat */}
      <div className="card-glass rounded-2xl p-4 space-y-2.5">
        <div className="text-xs font-bold">Trova il tuo tavolo</div>
        <div className="relative">
          <Search className="w-4 h-4 text-[#62756F] absolute left-3 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            placeholder="Scrivi il tuo nome..."
            value={nameQuery}
            onChange={(e) => setNameQuery(e.target.value)}
            className="w-full bg-black/30 border border-white/10 rounded-xl pl-9 pr-3 py-2 text-sm"
          />
        </div>
        {matchedPlayers.map((p) => {
          const seat = seatMap[p.id];
          return (
            <div key={p.id} className="flex items-center justify-between bg-black/30 rounded-xl px-3 py-2 text-xs">
              <span className="font-bold">{p.name}</span>
              {p.status === 'active' && seat ? (
                <Pill tone="emerald">
                  Tavolo {seat.tableNumber} · Posto {seat.seatNumber}
                </Pill>
              ) : (
                <Pill tone="neutral">Eliminato ({p.finishPlace}°)</Pill>
              )}
            </div>
          );
        })}
      </div>

      {/* Payouts */}
      <div className="card-glass rounded-2xl p-4 space-y-2">
        <div className="text-xs font-bold text-[#F2D186]">Premi</div>
        {payouts.map((s) => (
          <div key={s.place} className="flex justify-between text-xs py-1 border-b border-white/[0.05] last:border-0">
            <span>{s.place}° posto</span>
            <span className="font-bold tabular-nums text-[#F7DC94]">{formatMoney(s.amount, currency)}</span>
          </div>
        ))}
      </div>
    </div>
  );
};
