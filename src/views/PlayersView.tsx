import React, { useMemo, useState } from 'react';
import {
  Search,
  UserPlus,
  Check,
  Skull,
  RefreshCw,
  Trash2,
  Share2,
  Calculator,
  AlertTriangle,
  Plus,
  Minus,
  Coins,
  Archive,
} from 'lucide-react';
import {
  calculateChipChop,
  calculateICM,
  calculatePayouts,
  computePrizePool,
  computeTotalChipsInPlay,
  suggestPayoutPercentages,
} from '../engine/payouts';
import { getPlayerSeatMap } from '../engine/seating';
import { computeCashSummary, getPlayerTotalBuyIn } from '../engine/settlement';
import { buildCashWhatsAppSummary, buildTournamentWhatsAppSummary, formatMoney } from '../engine/share';
import { formatChipNumber, getPlayableLevelNumber } from '../engine/blinds';
import { usePokerStore } from '../store/usePokerStore';
import { BottomSheet, InitialsAvatar, Pill, copyText } from '../components/ui';
import { PokerChip } from '../components/PokerChip';
import type { CashPlayer, Player } from '../engine/types';

interface PlayersViewProps {
  onToast: (msg: string) => void;
}

export const PlayersView: React.FC<PlayersViewProps> = ({ onToast }) => {
  const mode = usePokerStore((s) => s.mode);
  if (mode === 'cash') {
    return <CashPlayersView onToast={onToast} />;
  }
  return <TournamentPlayersView onToast={onToast} />;
};

// =========================================================================
// TOURNAMENT PLAYERS + PAYOUTS / ICM
// =========================================================================
const TournamentPlayersView: React.FC<{ onToast: (msg: string) => void }> = ({ onToast }) => {
  const tournament = usePokerStore((s) => s.tournament);
  const roster = usePokerStore((s) => s.roster);
  const currency = usePokerStore((s) => s.settings.currency);
  const roundingStep = usePokerStore((s) => s.settings.roundingStep);

  const addTournamentPlayers = usePokerStore((s) => s.addTournamentPlayers);
  const togglePlayerPaid = usePokerStore((s) => s.togglePlayerPaid);
  const addRebuy = usePokerStore((s) => s.addRebuy);
  const removeRebuy = usePokerStore((s) => s.removeRebuy);
  const toggleAddon = usePokerStore((s) => s.toggleAddon);
  const eliminatePlayer = usePokerStore((s) => s.eliminatePlayer);
  const reenterPlayer = usePokerStore((s) => s.reenterPlayer);
  const updatePlayerChips = usePokerStore((s) => s.updatePlayerChips);
  const updatePlayerNotes = usePokerStore((s) => s.updatePlayerNotes);
  const removeTournamentPlayer = usePokerStore((s) => s.removeTournamentPlayer);
  const updateTournamentConfig = usePokerStore((s) => s.updateTournamentConfig);
  const archiveCurrentTournament = usePokerStore((s) => s.archiveCurrentTournament);

  const [subTab, setSubTab] = useState<'list' | 'payouts'>('list');
  const [filter, setFilter] = useState<'all' | 'active' | 'eliminated' | 'unpaid'>('all');
  const [query, setQuery] = useState('');

  // Add sheet
  const [addOpen, setAddOpen] = useState(false);
  const [addMode, setAddMode] = useState<'roster' | 'single' | 'paste'>('roster');
  const [singleName, setSingleName] = useState('');
  const [pasteText, setPasteText] = useState('');
  const [rosterPick, setRosterPick] = useState<string[]>([]);
  const [markNewPaid, setMarkNewPaid] = useState(true);

  // Selected player action sheet
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [killerPickerOpen, setKillerPickerOpen] = useState(false);
  const [selectedKillerId, setSelectedKillerId] = useState<string>('');

  // Deal calculator
  const [dealType, setDealType] = useState<'none' | 'icm' | 'chop'>('none');

  const seatMap = useMemo(() => getPlayerSeatMap(tournament.tables), [tournament.tables]);
  const pool = useMemo(
    () => computePrizePool(tournament.config, tournament.players),
    [tournament.config, tournament.players],
  );
  const percentages =
    tournament.config.customPayoutPercentages.length > 0
      ? tournament.config.customPayoutPercentages
      : suggestPayoutPercentages(pool.totalEntries, tournament.config.payoutPlacesOverride);
  const payouts = calculatePayouts(pool.netPrizePool, percentages, roundingStep);

  const activePlayers = tournament.players.filter((p) => p.status === 'active');
  const selectedPlayer: Player | undefined = tournament.players.find((p) => p.id === selectedId);
  const existingNamesLower = new Set(tournament.players.map((p) => p.name.toLowerCase()));
  const availableRoster = roster.filter((f) => !existingNamesLower.has(f.name.toLowerCase()));

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    return [...tournament.players]
      .filter((p) => {
        if (filter === 'active' && p.status !== 'active') return false;
        if (filter === 'eliminated' && p.status !== 'eliminated') return false;
        if (filter === 'unpaid' && p.paid) return false;
        if (q && !p.name.toLowerCase().includes(q)) return false;
        return true;
      })
      .sort((a, b) => {
        if (a.status !== b.status) return a.status === 'active' ? -1 : 1;
        if (a.status === 'eliminated') return (a.finishPlace ?? 999) - (b.finishPlace ?? 999);
        return a.name.localeCompare(b.name, 'it');
      });
  }, [tournament.players, filter, query]);

  const totalChipsInPlay = computeTotalChipsInPlay(tournament.config, tournament.players);
  const avgStack = activePlayers.length > 0 ? Math.round(totalChipsInPlay / activePlayers.length) : 0;
  const currentPlayableLevel = getPlayableLevelNumber(
    tournament.levels,
    tournament.clock.levelIndex,
  );
  const isPastRebuyLevel =
    tournament.config.rebuyMaxLevel > 0 &&
    currentPlayableLevel > tournament.config.rebuyMaxLevel;
  const customPctSum =
    tournament.config.customPayoutPercentages.length > 0
      ? Math.round(tournament.config.customPayoutPercentages.reduce((a, b) => a + b, 0) * 10) / 10
      : 100;

  const dealEntries = activePlayers.map((p) => ({
    playerId: p.id,
    name: p.name,
    chips: p.currentChips ?? avgStack,
  }));
  const dealResults =
    dealType === 'icm'
      ? calculateICM(
          payouts.map((x) => x.amount),
          dealEntries,
        )
      : dealType === 'chop'
        ? calculateChipChop(pool.netPrizePool, dealEntries)
        : [];

  const handleConfirmAdd = () => {
    let names: string[] = [];
    if (addMode === 'single') names = [singleName];
    else if (addMode === 'roster') names = rosterPick;
    else {
      names = pasteText
        .split(/[\n,;]+/)
        .map((s) => s.replace(/^\d+[.)\-\s]+/, '').trim())
        .filter(Boolean);
    }
    if (names.length === 0) return;
    addTournamentPlayers(names, markNewPaid);
    onToast(`Aggiunt${names.length === 1 ? 'o 1 giocatore' : `i ${names.length} giocatori`}`);
    setSingleName('');
    setPasteText('');
    setRosterPick([]);
    setAddOpen(false);
  };

  return (
    <div className="px-4 pt-2 pb-nav space-y-3.5 max-w-lg mx-auto">
      {/* Sub-tab switch */}
      <div className="grid grid-cols-2 gap-1.5 p-1 rounded-2xl bg-[#182320]">
        <button
          onClick={() => setSubTab('list')}
          className={`py-2 rounded-xl text-xs font-bold transition ${
            subTab === 'list' ? 'bg-[#10B981] text-[#051B14]' : 'text-[#94A8A1]'
          }`}
        >
          Giocatori ({activePlayers.length}/{tournament.players.length})
        </button>
        <button
          onClick={() => setSubTab('payouts')}
          className={`py-2 rounded-xl text-xs font-bold transition ${
            subTab === 'payouts' ? 'bg-[#E8BE67] text-[#1D1606]' : 'text-[#94A8A1]'
          }`}
        >
          Premi & Deal ({formatMoney(pool.netPrizePool, currency)})
        </button>
      </div>

      {subTab === 'list' ? (
        <>
          {/* Search + Add */}
          <div className="flex gap-2">
            <div className="relative flex-1">
              <Search className="w-4 h-4 text-[#62756F] absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                placeholder="Cerca giocatore..."
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                className="w-full bg-[#182320] border border-white/[0.08] rounded-2xl pl-9 pr-3 py-2.5 text-sm placeholder:text-[#62756F]"
              />
            </div>
            <button
              onClick={() => setAddOpen(true)}
              className="px-4 rounded-2xl bg-[#10B981] text-[#051B14] font-bold text-xs flex items-center gap-1.5 shrink-0 active:scale-95 transition"
            >
              <UserPlus className="w-4 h-4" /> Aggiungi
            </button>
          </div>

          {/* Filter Pills */}
          <div className="flex gap-1.5 overflow-x-auto no-scrollbar">
            {[
              { id: 'all', label: `Tutti (${tournament.players.length})` },
              { id: 'active', label: `In gioco (${activePlayers.length})` },
              {
                id: 'eliminated',
                label: `Eliminati (${tournament.players.length - activePlayers.length})`,
              },
              {
                id: 'unpaid',
                label: `Da pagare (${tournament.players.filter((p) => !p.paid).length})`,
              },
            ].map((f) => (
              <button
                key={f.id}
                onClick={() => setFilter(f.id as typeof filter)}
                className={`px-3 py-1.5 rounded-full text-[11px] font-semibold border whitespace-nowrap transition ${
                  filter === f.id
                    ? 'bg-white/15 border-white/25 text-white'
                    : 'bg-white/[0.04] border-white/[0.06] text-[#94A8A1]'
                }`}
              >
                {f.label}
              </button>
            ))}
          </div>

          {/* Player List */}
          <div className="space-y-2">
            {filtered.map((p) => {
              const seat = seatMap[p.id];
              const isOut = p.status === 'eliminated';
              const isWinner = !isOut && p.finishPlace === 1;
              return (
                <div
                  key={p.id}
                  onClick={() => {
                    setSelectedId(p.id);
                    setKillerPickerOpen(false);
                    setSelectedKillerId('');
                  }}
                  className={`rounded-2xl p-3 border flex items-center gap-3 active:scale-[0.99] transition cursor-pointer ${
                    isWinner
                      ? 'card-gold'
                      : isOut
                        ? 'bg-[#111917]/50 border-white/[0.04] opacity-70'
                        : 'card-glass'
                  }`}
                >
                  <InitialsAvatar name={p.name} muted={isOut} gold={isWinner} />
                  <div className="flex-1 min-w-0">
                    <div className="flex items-center gap-1.5">
                      <span className={`text-sm font-bold truncate ${isOut ? 'line-through text-[#94A8A1]' : 'text-[#F4F7F5]'}`}>
                        {p.name}
                      </span>
                      {isWinner && <Pill tone="gold">1° 🏆</Pill>}
                      {isOut && p.finishPlace && <Pill tone="neutral">{p.finishPlace}°</Pill>}
                    </div>
                    <div className="flex flex-wrap items-center gap-1.5 mt-1">
                      {!isOut && seat && (
                        <span className="text-[11px] text-[#94A8A1] font-medium tabular-nums">
                          T{seat.tableNumber} · P{seat.seatNumber}
                        </span>
                      )}
                      {p.rebuys > 0 && <Pill tone="amber">R{p.rebuys}</Pill>}
                      {p.addon && <Pill tone="blue">Add-on</Pill>}
                      {p.bountiesWon > 0 && <Pill tone="gold">🎯 {p.bountiesWon}</Pill>}
                    </div>
                  </div>
                  <button
                    onClick={(e) => {
                      e.stopPropagation();
                      togglePlayerPaid(p.id);
                    }}
                    className={`px-2.5 py-1 rounded-full text-[11px] font-bold border shrink-0 transition ${
                      p.paid
                        ? 'bg-[#10B981]/15 border-[#10B981]/35 text-[#34D399]'
                        : 'bg-[#EF4444]/15 border-[#EF4444]/35 text-[#F87171]'
                    }`}
                  >
                    {p.paid ? 'Pagato' : 'Da pagare'}
                  </button>
                </div>
              );
            })}
            {filtered.length === 0 && (
              <div className="text-center py-10 text-xs text-[#62756F]">
                Nessun giocatore trovato.
              </div>
            )}
          </div>
        </>
      ) : (
        /* ---------------- PAYOUTS & DEAL ---------------- */
        <div className="space-y-4">
          <div className="card-gold rounded-2xl p-4 space-y-2">
            <div className="flex items-baseline justify-between">
              <span className="text-xs font-semibold text-[#F2D186] uppercase tracking-wider">Montepremi Netto</span>
              <span className="text-2xl font-extrabold tabular-nums text-[#F4F7F5]">
                {formatMoney(pool.netPrizePool, currency)}
              </span>
            </div>
            <div className="grid grid-cols-3 gap-2 pt-2 border-t border-white/10 text-[11px]">
              <div>
                <div className="text-[#94A8A1]">Ingressi</div>
                <div className="font-bold tabular-nums">{pool.totalBuyIns} + {pool.totalRebuys}R</div>
              </div>
              <div>
                <div className="text-[#94A8A1]">Add-on</div>
                <div className="font-bold tabular-nums">{pool.totalAddons}</div>
              </div>
              <div className="text-right">
                <div className="text-[#94A8A1]">Taglie / Cassa</div>
                <div className="font-bold tabular-nums">
                  {formatMoney(pool.bountyPool, currency)} / {formatMoney(pool.houseFeeTotal, currency)}
                </div>
              </div>
            </div>
          </div>

          {/* Paid places selector */}
          <div className="flex items-center justify-between px-1">
            <div className="flex items-center gap-2">
              <span className="text-xs font-bold text-[#D1DFDA]">Posizioni a premio</span>
              {tournament.config.customPayoutPercentages.length > 0 && (
                <button
                  onClick={() => updateTournamentConfig({ customPayoutPercentages: [] })}
                  className="text-[10px] font-bold text-[#34D399] bg-[#10B981]/15 px-2 py-0.5 rounded-full"
                >
                  Auto
                </button>
              )}
            </div>
            <div className="flex items-center gap-2">
              <button
                onClick={() =>
                  updateTournamentConfig({
                    payoutPlacesOverride: Math.max(1, payouts.length - 1),
                    customPayoutPercentages: [],
                  })
                }
                className="w-8 h-8 rounded-xl bg-[#182320] flex items-center justify-center active:scale-95"
              >
                <Minus className="w-3.5 h-3.5" />
              </button>
              <span className="w-6 text-center font-bold tabular-nums">{payouts.length}</span>
              <button
                onClick={() =>
                  updateTournamentConfig({
                    payoutPlacesOverride: Math.min(Math.max(1, pool.totalEntries), payouts.length + 1),
                    customPayoutPercentages: [],
                  })
                }
                className="w-8 h-8 rounded-xl bg-[#182320] flex items-center justify-center active:scale-95"
              >
                <Plus className="w-3.5 h-3.5" />
              </button>
            </div>
          </div>

          {/* Payout ladder with inline % editing */}
          <div className="space-y-2">
            {payouts.map((slot, idx) => {
              const medal = slot.place === 1 ? '🥇' : slot.place === 2 ? '🥈' : slot.place === 3 ? '🥉' : `${slot.place}°`;
              const displayPct =
                tournament.config.customPayoutPercentages[idx] ?? slot.percentage;
              return (
                <div
                  key={slot.place}
                  className="card-glass rounded-2xl px-4 py-2.5 flex items-center justify-between gap-2"
                >
                  <div className="flex items-center gap-2.5">
                    <span className="text-base font-bold w-7">{medal}</span>
                    <div className="flex items-center gap-1">
                      <input
                        type="number"
                        min={0}
                        max={100}
                        step={0.5}
                        value={displayPct}
                        onChange={(e) => {
                          const base =
                            tournament.config.customPayoutPercentages.length === payouts.length
                              ? [...tournament.config.customPayoutPercentages]
                              : payouts.map((p) => p.percentage);
                          base[idx] = Math.max(0, Math.min(100, Number(e.target.value) || 0));
                          updateTournamentConfig({ customPayoutPercentages: base });
                        }}
                        className="w-16 bg-black/30 border border-white/10 rounded-lg px-2 py-1 text-xs font-semibold text-right tabular-nums text-[#D1DFDA]"
                      />
                      <span className="text-[11px] text-[#94A8A1]">%</span>
                    </div>
                  </div>
                  <span className="text-lg font-extrabold tabular-nums text-[#E8BE67]">
                    {formatMoney(slot.amount, currency)}
                  </span>
                </div>
              );
            })}
            {tournament.config.customPayoutPercentages.length > 0 && Math.abs(customPctSum - 100) > 0.1 && (
              <div className="text-[11px] text-[#FBBF24] text-right px-1 tabular-nums">
                Totale %: {customPctSum}% (normalizzato automaticamente a 100%)
              </div>
            )}
          </div>

          {/* Deal / ICM Calculator */}
          {activePlayers.length >= 2 && (
            <div className="card-glass rounded-2xl p-4 space-y-3">
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-2 text-xs font-bold text-[#F4F7F5]">
                  <Calculator className="w-4 h-4 text-[#10B981]" />
                  Calcolatore Deal Tavolo Finale
                </div>
                <div className="flex gap-1">
                  {(['none', 'icm', 'chop'] as const).map((dt) => (
                    <button
                      key={dt}
                      onClick={() => setDealType(dt)}
                      className={`px-2.5 py-1 rounded-lg text-[10px] font-bold uppercase ${
                        dealType === dt ? 'bg-[#10B981] text-[#051B14]' : 'bg-white/[0.06] text-[#94A8A1]'
                      }`}
                    >
                      {dt === 'none' ? 'Off' : dt === 'icm' ? 'ICM' : 'Chop'}
                    </button>
                  ))}
                </div>
              </div>

              {dealType !== 'none' && (
                <div className="space-y-2">
                  <p className="text-[11px] text-[#94A8A1]">
                    Inserisci gli stack dei giocatori rimasti ({dealType === 'icm' ? 'Malmuth-Harville ICM' : 'Chip Chop proporzionale'}):
                  </p>
                  {activePlayers.map((p) => {
                    const res = dealResults.find((d) => d.playerId === p.id);
                    return (
                      <div key={p.id} className="flex items-center gap-2 bg-black/25 rounded-xl px-3 py-2">
                        <span className="text-xs font-bold flex-1 truncate">{p.name}</span>
                        <input
                          type="number"
                          value={p.currentChips ?? avgStack}
                          onChange={(e) =>
                            updatePlayerChips(p.id, Math.max(0, Number(e.target.value) || 0))
                          }
                          className="w-24 bg-[#182320] border border-white/10 rounded-lg px-2 py-1 text-xs text-right tabular-nums"
                        />
                        <span className="w-16 text-right text-xs font-extrabold text-[#34D399] tabular-nums">
                          {formatMoney(res?.amount ?? 0, currency)}
                        </span>
                      </div>
                    );
                  })}
                  <div className="text-[10px] text-[#62756F] text-right tabular-nums">
                    Fiches totali: {formatChipNumber(dealEntries.reduce((s, e) => s + e.chips, 0))} (attese{' '}
                    {formatChipNumber(totalChipsInPlay)})
                  </div>
                </div>
              )}
            </div>
          )}

          {/* Share & Archive */}
          <div className="grid grid-cols-2 gap-2.5">
            <button
              onClick={async () => {
                const text = buildTournamentWhatsAppSummary(tournament, currency, roundingStep);
                const ok = await copyText(text);
                if (ok) onToast('Riepilogo copiato per WhatsApp!');
              }}
              className="py-3 rounded-2xl bg-[#10B981] text-[#051B14] font-bold text-xs flex items-center justify-center gap-1.5 active:scale-95"
            >
              <Share2 className="w-4 h-4" /> WhatsApp
            </button>
            <button
              onClick={() => {
                const saved = archiveCurrentTournament();
                if (saved) onToast('Salvato nello Storico & Classifica!');
              }}
              className="py-3 rounded-2xl bg-[#182320] border border-white/10 text-[#F4F7F5] font-bold text-xs flex items-center justify-center gap-1.5 active:scale-95"
            >
              <Archive className="w-4 h-4 text-[#E8BE67]" /> Salva Lega
            </button>
          </div>
        </div>
      )}

      {/* ---------------- ADD PLAYER SHEET ---------------- */}
      <BottomSheet open={addOpen} onClose={() => setAddOpen(false)} title="Aggiungi Giocatori">
        <div className="space-y-4">
          <div className="grid grid-cols-3 gap-1.5 p-1 rounded-2xl bg-[#182320]">
            {[
              { id: 'roster', label: 'Rubrica' },
              { id: 'single', label: 'Singolo' },
              { id: 'paste', label: 'Incolla lista' },
            ].map((m) => (
              <button
                key={m.id}
                onClick={() => setAddMode(m.id as typeof addMode)}
                className={`py-2 rounded-xl text-xs font-bold ${
                  addMode === m.id ? 'bg-[#10B981] text-[#051B14]' : 'text-[#94A8A1]'
                }`}
              >
                {m.label}
              </button>
            ))}
          </div>

          {addMode === 'roster' && (
            <div className="flex flex-wrap gap-1.5 max-h-48 overflow-y-auto">
              {availableRoster.map((f) => {
                const picked = rosterPick.includes(f.name);
                return (
                  <button
                    key={f.id}
                    onClick={() =>
                      setRosterPick((prev) =>
                        picked ? prev.filter((x) => x !== f.name) : [...prev, f.name],
                      )
                    }
                    className={`px-3 py-2 rounded-full text-xs font-semibold flex items-center gap-1 border ${
                      picked
                        ? 'bg-[#10B981]/20 border-[#10B981]/50 text-[#E6FFF5]'
                        : 'bg-white/[0.04] border-white/[0.08] text-[#94A8A1]'
                    }`}
                  >
                    {picked && <Check className="w-3.5 h-3.5 text-[#34D399]" />}
                    {f.name}
                  </button>
                );
              })}
              {availableRoster.length === 0 && (
                <p className="text-xs text-[#62756F]">Tutti gli amici della rubrica sono già in partita!</p>
              )}
            </div>
          )}

          {addMode === 'single' && (
            <input
              type="text"
              autoFocus
              placeholder="Nome del giocatore..."
              value={singleName}
              onChange={(e) => setSingleName(e.target.value)}
              onKeyDown={(e) => e.key === 'Enter' && handleConfirmAdd()}
              className="w-full bg-[#182320] border border-white/10 rounded-xl px-4 py-3 text-sm font-semibold"
            />
          )}

          {addMode === 'paste' && (
            <textarea
              rows={5}
              placeholder={'Incolla da WhatsApp:\n1. Federico\n2. Chiara\n3. Simone'}
              value={pasteText}
              onChange={(e) => setPasteText(e.target.value)}
              className="w-full bg-[#182320] border border-white/10 rounded-xl px-3.5 py-3 text-xs"
            />
          )}

          <label className="flex items-center justify-between px-3 py-2 rounded-xl bg-white/[0.04]">
            <span className="text-xs text-[#C8D6D1]">Segna subito come già pagato</span>
            <input
              type="checkbox"
              checked={markNewPaid}
              onChange={(e) => setMarkNewPaid(e.target.checked)}
              className="accent-[#10B981] w-4 h-4"
            />
          </label>

          <button
            onClick={handleConfirmAdd}
            className="w-full py-3.5 rounded-2xl bg-[#10B981] text-[#051B14] font-bold text-sm active:scale-[0.98]"
          >
            Conferma & Assegna Posto
          </button>
        </div>
      </BottomSheet>

      {/* ---------------- PLAYER ACTION SHEET ---------------- */}
      <BottomSheet
        open={Boolean(selectedPlayer)}
        onClose={() => setSelectedId(null)}
        title={selectedPlayer?.name ?? ''}
        subtitle={
          selectedPlayer
            ? selectedPlayer.status === 'active'
              ? seatMap[selectedPlayer.id]
                ? `Tavolo ${seatMap[selectedPlayer.id].tableNumber} · Posto ${seatMap[selectedPlayer.id].seatNumber}`
                : 'In gioco'
              : `Eliminato · ${selectedPlayer.finishPlace ?? '-'}° posto`
            : ''
        }
      >
        {selectedPlayer && (
          <div className="space-y-3">
            {/* Invested summary */}
            <div className="flex items-center justify-between px-3 py-2 rounded-xl bg-black/25 border border-white/[0.06] text-xs">
              <span className="text-[#94A8A1]">Totale investito</span>
              <span className="font-extrabold tabular-nums text-[#E8BE67]">
                {formatMoney(
                  tournament.config.buyIn +
                    selectedPlayer.rebuys * tournament.config.rebuyCost +
                    (selectedPlayer.addon ? tournament.config.addonCost : 0),
                  currency,
                )}
              </span>
            </div>

            {/* Paid + Rebuys + Addon */}
            <div className="grid grid-cols-2 gap-2">
              <button
                onClick={() => togglePlayerPaid(selectedPlayer.id)}
                className={`py-3 rounded-2xl text-xs font-bold border ${
                  selectedPlayer.paid
                    ? 'bg-[#10B981]/15 border-[#10B981]/40 text-[#34D399]'
                    : 'bg-[#EF4444]/15 border-[#EF4444]/40 text-[#F87171]'
                }`}
              >
                {selectedPlayer.paid ? '✓ Buy-in Pagato' : 'Segna Pagato'}
              </button>
              <button
                onClick={() => toggleAddon(selectedPlayer.id)}
                className={`py-3 rounded-2xl text-xs font-bold border ${
                  selectedPlayer.addon
                    ? 'bg-[#3B82F6]/20 border-[#3B82F6]/40 text-[#60A5FA]'
                    : 'bg-[#182320] border-white/10 text-[#D1DFDA]'
                }`}
              >
                {selectedPlayer.addon ? '✓ Add-on Preso' : `+ Add-on (${formatMoney(tournament.config.addonCost, currency)})`}
              </button>
            </div>

            <div className="flex items-center justify-between p-3 rounded-2xl bg-[#182320] border border-white/[0.07]">
              <div>
                <div className="flex items-center gap-1.5">
                  <span className="text-xs font-bold">Rebuy effettuati</span>
                  {isPastRebuyLevel && (
                    <Pill tone="amber">Oltre liv. {tournament.config.rebuyMaxLevel}</Pill>
                  )}
                </div>
                <div className="text-[11px] text-[#94A8A1]">
                  {formatMoney(tournament.config.rebuyCost, currency)} cad.
                </div>
              </div>
              <div className="flex items-center gap-3">
                <button
                  onClick={() => removeRebuy(selectedPlayer.id)}
                  disabled={selectedPlayer.rebuys <= 0}
                  className="w-9 h-9 rounded-xl bg-white/[0.07] flex items-center justify-center disabled:opacity-30"
                >
                  <Minus className="w-4 h-4" />
                </button>
                <span className="text-lg font-extrabold tabular-nums w-6 text-center">
                  {selectedPlayer.rebuys}
                </span>
                <button
                  onClick={() => {
                    addRebuy(selectedPlayer.id);
                    onToast(`+1 Rebuy a ${selectedPlayer.name}`);
                  }}
                  className="w-9 h-9 rounded-xl bg-[#E8BE67] text-[#1D1606] flex items-center justify-center"
                >
                  <Plus className="w-4 h-4" />
                </button>
              </div>
            </div>

            {/* Editable player note */}
            <label className="block space-y-1">
              <span className="text-[11px] text-[#94A8A1] px-1">Note (es. deve pagarmi, pizza, ecc.)</span>
              <input
                type="text"
                placeholder="Aggiungi una nota..."
                value={selectedPlayer.notes ?? ''}
                onChange={(e) => updatePlayerNotes(selectedPlayer.id, e.target.value)}
                className="w-full bg-[#182320] border border-white/10 rounded-xl px-3 py-2 text-xs"
              />
            </label>

            {selectedPlayer.status === 'active' ? (
              !killerPickerOpen ? (
                <button
                  onClick={() => {
                    if (tournament.config.bountyMode !== 'none') {
                      setKillerPickerOpen(true);
                    } else {
                      eliminatePlayer(selectedPlayer.id);
                      onToast(`${selectedPlayer.name} eliminato`);
                      setSelectedId(null);
                    }
                  }}
                  className="w-full py-3.5 rounded-2xl bg-[#EF4444]/15 border border-[#EF4444]/40 text-[#FCA5A5] font-bold text-sm flex items-center justify-center gap-2 active:scale-[0.98]"
                >
                  <Skull className="w-4 h-4" /> Elimina (Bust Out)
                </button>
              ) : (
                <div className="rounded-2xl bg-[#182320] border border-[#EF4444]/30 p-3 space-y-2.5">
                  <div className="text-xs font-bold text-[#FCA5A5]">🎯 Chi ha preso la taglia?</div>
                  <select
                    value={selectedKillerId}
                    onChange={(e) => setSelectedKillerId(e.target.value)}
                    className="w-full bg-black/30 border border-white/10 rounded-xl px-3 py-2 text-xs font-semibold"
                  >
                    <option value="">Nessuno / Non specificato</option>
                    {activePlayers
                      .filter((p) => p.id !== selectedPlayer.id)
                      .map((p) => (
                        <option key={p.id} value={p.id}>{p.name}</option>
                      ))}
                  </select>
                  <button
                    onClick={() => {
                      eliminatePlayer(selectedPlayer.id, selectedKillerId || undefined);
                      onToast(`${selectedPlayer.name} eliminato!`);
                      setSelectedId(null);
                    }}
                    className="w-full py-2.5 rounded-xl bg-[#EF4444] text-white text-xs font-bold"
                  >
                    Conferma Eliminazione
                  </button>
                </div>
              )
            ) : (
              <div className="grid grid-cols-2 gap-2">
                <button
                  onClick={() => {
                    reenterPlayer(selectedPlayer.id, true);
                    onToast(`${selectedPlayer.name} rientrato (+Rebuy)`);
                    setSelectedId(null);
                  }}
                  className="py-3 rounded-2xl bg-[#10B981] text-[#051B14] font-bold text-xs flex items-center justify-center gap-1.5"
                >
                  <RefreshCw className="w-3.5 h-3.5" /> Rientro (+Rebuy)
                </button>
                <button
                  onClick={() => {
                    reenterPlayer(selectedPlayer.id, false);
                    onToast(`${selectedPlayer.name} ripristinato`);
                    setSelectedId(null);
                  }}
                  className="py-3 rounded-2xl bg-[#182320] border border-white/10 text-xs font-bold"
                >
                  Ripristina (Errore)
                </button>
              </div>
            )}

            <button
              onClick={() => {
                removeTournamentPlayer(selectedPlayer.id);
                setSelectedId(null);
                onToast('Giocatore rimosso');
              }}
              className="w-full py-2.5 rounded-xl text-xs text-[#62756F] hover:text-[#EF4444] flex items-center justify-center gap-1.5"
            >
              <Trash2 className="w-3.5 h-3.5" /> Rimuovi definitivamente dal torneo
            </button>
          </div>
        )}
      </BottomSheet>
    </div>
  );
};

// =========================================================================
// CASH GAME PLAYERS & MINIMUM-TRANSFER SETTLEMENT
// =========================================================================
const CashPlayersView: React.FC<{ onToast: (msg: string) => void }> = ({ onToast }) => {
  const cashGame = usePokerStore((s) => s.cashGame);
  const roster = usePokerStore((s) => s.roster);
  const chipSets = usePokerStore((s) => s.chipSets);
  const activeChipSetId = usePokerStore((s) => s.activeChipSetId);
  const currency = usePokerStore((s) => s.settings.currency);
  const addCashPlayers = usePokerStore((s) => s.addCashPlayers);
  const addCashBuyIn = usePokerStore((s) => s.addCashBuyIn);
  const removeLastCashBuyIn = usePokerStore((s) => s.removeLastCashBuyIn);
  const setCashOut = usePokerStore((s) => s.setCashOut);
  const removeCashPlayer = usePokerStore((s) => s.removeCashPlayer);
  const toggleTransferSettled = usePokerStore((s) => s.toggleTransferSettled);
  const archiveCurrentCashGame = usePokerStore((s) => s.archiveCurrentCashGame);

  const [newName, setNewName] = useState('');
  const [rosterOpen, setRosterOpen] = useState(false);
  const [customBuyInFor, setCustomBuyInFor] = useState<string | null>(null);
  const [customBuyInValue, setCustomBuyInValue] = useState('');
  const [confirmRemoveId, setConfirmRemoveId] = useState<string | null>(null);
  const [counterPlayer, setCounterPlayer] = useState<CashPlayer | null>(null);
  const [chipCounts, setChipCounts] = useState<Record<string, number>>({});
  const [ratio, setRatio] = useState(0.01); // e.g. 100 fiches = 1€

  const activeChipSet = chipSets.find((c) => c.id === activeChipSetId) ?? chipSets[0];
  const summary = useMemo(() => computeCashSummary(cashGame.players), [cashGame.players]);
  const existingCashNames = new Set(cashGame.players.map((p) => p.name.toLowerCase()));
  const availableCashRoster = roster.filter((r) => !existingCashNames.has(r.name.toLowerCase()));

  const counterTotalChips = activeChipSet.denoms.reduce(
    (s, d) => s + (chipCounts[d.id] ?? 0) * d.value,
    0,
  );
  const counterTotalMoney = Math.round(counterTotalChips * ratio * 100) / 100;

  return (
    <div className="px-4 pt-2 pb-nav space-y-4 max-w-lg mx-auto">
      {/* Bank Reconciliation Status */}
      <div
        className={`rounded-2xl p-3.5 border flex items-center justify-between ${
          !summary.allCounted
            ? 'card-glass'
            : Math.abs(summary.discrepancy) < 0.01
              ? 'bg-[#10B981]/12 border-[#10B981]/35'
              : 'bg-[#EF4444]/12 border-[#EF4444]/35'
        }`}
      >
        <div>
          <div className="text-[10px] uppercase tracking-wider text-[#94A8A1] font-semibold">
            Verifica Cassa
          </div>
          <div className="text-sm font-bold tabular-nums mt-0.5">
            In: {formatMoney(summary.totalBuyIn, currency)} · Out: {formatMoney(summary.totalCashOut, currency)}
          </div>
        </div>
        {summary.allCounted ? (
          Math.abs(summary.discrepancy) < 0.01 ? (
            <Pill tone="emerald">✓ Torna tutto</Pill>
          ) : (
            <Pill tone="crimson">
              <AlertTriangle className="w-3 h-3" />
              {summary.discrepancy > 0 ? '+' : ''}
              {formatMoney(summary.discrepancy, currency)}
            </Pill>
          )
        ) : (
          <Pill tone="neutral">{summary.countedPlayers}/{cashGame.players.length} contati</Pill>
        )}
      </div>

      {/* Add cash player quick row */}
      <div className="flex gap-2">
        <input
          type="text"
          placeholder="Nuovo giocatore al tavolo..."
          value={newName}
          onChange={(e) => setNewName(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === 'Enter' && newName.trim()) {
              addCashPlayers([newName]);
              setNewName('');
            }
          }}
          className="flex-1 bg-[#182320] border border-white/[0.08] rounded-2xl px-3.5 py-2.5 text-sm"
        />
        <button
          onClick={() => setRosterOpen((v) => !v)}
          className="px-3 rounded-2xl bg-[#182320] border border-white/10 text-xs font-bold text-[#D1DFDA]"
          title="Scegli dalla rubrica"
        >
          <UserPlus className="w-4 h-4 text-[#E8BE67]" />
        </button>
        <button
          onClick={() => {
            if (!newName.trim()) return;
            addCashPlayers([newName]);
            setNewName('');
          }}
          className="px-3.5 rounded-2xl bg-[#10B981] text-[#051B14] font-bold text-xs flex items-center gap-1"
        >
          <Plus className="w-4 h-4" /> Entra
        </button>
      </div>

      {rosterOpen && availableCashRoster.length > 0 && (
        <div className="flex flex-wrap gap-1.5 bg-[#111917] border border-white/[0.07] rounded-2xl p-2.5">
          {availableCashRoster.map((f) => (
            <button
              key={f.id}
              onClick={() => {
                addCashPlayers([f.name]);
                onToast(`${f.name} entrato al tavolo`);
              }}
              className="px-2.5 py-1 rounded-full bg-white/[0.06] border border-white/10 text-xs font-semibold text-[#D1DFDA] active:scale-95"
            >
              + {f.name}
            </button>
          ))}
        </div>
      )}

      {/* Cash Players Cards */}
      <div className="space-y-2.5">
        {cashGame.players.map((p) => {
          const totalIn = getPlayerTotalBuyIn(p);
          const hasOut = typeof p.cashOut === 'number';
          const net = hasOut ? Math.round((p.cashOut! - totalIn) * 100) / 100 : null;
          const isConfirmingDel = confirmRemoveId === p.id;
          return (
            <div key={p.id} className="card-glass rounded-2xl p-3 space-y-2.5">
              <div className="flex items-center gap-2.5">
                <InitialsAvatar name={p.name} size="sm" />
                <div className="flex-1 min-w-0">
                  <div className="text-sm font-bold truncate">{p.name}</div>
                  <div className="text-[11px] text-[#94A8A1] tabular-nums">
                    {p.buyIns.length} buy-in · Totale: <b className="text-[#E8BE67]">{formatMoney(totalIn, currency)}</b>
                  </div>
                </div>
                {net !== null && (
                  <Pill tone={net >= 0 ? 'emerald' : 'crimson'}>
                    {net > 0 ? '+' : ''}
                    {formatMoney(net, currency)}
                  </Pill>
                )}
                <button
                  onClick={() => {
                    if (!isConfirmingDel) {
                      setConfirmRemoveId(p.id);
                      setTimeout(() => setConfirmRemoveId((cur) => (cur === p.id ? null : cur)), 2500);
                      return;
                    }
                    removeCashPlayer(p.id);
                    setConfirmRemoveId(null);
                    onToast(`${p.name} rimosso`);
                  }}
                  className={`px-2 py-1 rounded-lg text-[10px] font-bold transition ${
                    isConfirmingDel ? 'bg-[#EF4444] text-white' : 'p-1.5 text-[#62756F] hover:text-[#EF4444]'
                  }`}
                >
                  {isConfirmingDel ? 'Conferma?' : <Trash2 className="w-3.5 h-3.5" />}
                </button>
              </div>

              <div className="flex items-center gap-1.5">
                <button
                  onClick={() => removeLastCashBuyIn(p.id)}
                  disabled={p.buyIns.length <= 1}
                  className="w-8 h-9 rounded-xl bg-white/[0.06] flex items-center justify-center disabled:opacity-30"
                >
                  <Minus className="w-3.5 h-3.5" />
                </button>
                <button
                  onClick={() => {
                    addCashBuyIn(p.id);
                    onToast(`+${formatMoney(cashGame.defaultBuyIn, currency)} a ${p.name}`);
                  }}
                  className="px-2.5 h-9 rounded-xl bg-[#E8BE67]/15 border border-[#E8BE67]/35 text-[#F2D186] text-xs font-bold shrink-0"
                >
                  +{formatMoney(cashGame.defaultBuyIn, currency)}
                </button>
                <button
                  onClick={() => {
                    setCustomBuyInFor(customBuyInFor === p.id ? null : p.id);
                    setCustomBuyInValue('');
                  }}
                  className="px-2 h-9 rounded-xl bg-white/[0.06] text-[10px] font-bold text-[#94A8A1] shrink-0"
                >
                  +Altro
                </button>
                <div className="flex-1 flex items-center gap-1.5 justify-end">
                  <span className="text-[10px] text-[#94A8A1]">Out</span>
                  <input
                    type="number"
                    placeholder="—"
                    value={hasOut ? p.cashOut : ''}
                    onChange={(e) => {
                      const val = e.target.value;
                      setCashOut(p.id, val === '' ? undefined : Math.max(0, Number(val)));
                    }}
                    className="w-18 bg-black/30 border border-white/10 rounded-xl px-2 py-1.5 text-xs font-bold text-right tabular-nums"
                  />
                  <button
                    onClick={() => {
                      setCounterPlayer(p);
                      setChipCounts({});
                    }}
                    title="Contafiches"
                    className="w-9 h-9 rounded-xl bg-[#182320] border border-white/10 flex items-center justify-center text-[#34D399]"
                  >
                    <Coins className="w-4 h-4" />
                  </button>
                </div>
              </div>

              {customBuyInFor === p.id && (
                <div className="flex gap-2 pt-1">
                  <input
                    type="number"
                    autoFocus
                    placeholder={`Importo ricarica (${currency})`}
                    value={customBuyInValue}
                    onChange={(e) => setCustomBuyInValue(e.target.value)}
                    className="flex-1 bg-black/35 border border-white/10 rounded-xl px-3 py-1.5 text-xs tabular-nums"
                  />
                  <button
                    onClick={() => {
                      const amt = Number(customBuyInValue);
                      if (amt > 0) {
                        addCashBuyIn(p.id, amt);
                        onToast(`+${formatMoney(amt, currency)} a ${p.name}`);
                      }
                      setCustomBuyInFor(null);
                    }}
                    className="px-3 py-1.5 rounded-xl bg-[#10B981] text-[#051B14] text-xs font-bold"
                  >
                    Aggiungi
                  </button>
                </div>
              )}
            </div>
          );
        })}
      </div>

      {/* Minimum Transfers */}
      {summary.transfers.length > 0 && (
        <div className="card-gold rounded-2xl p-4 space-y-2.5">
          <div className="text-xs font-bold text-[#F2D186] uppercase tracking-wider">
            Chi Paga Chi (minimi trasferimenti)
          </div>
          <div className="space-y-1.5">
            {summary.transfers.map((tr) => {
              const done = cashGame.settledTransferKeys.includes(tr.key);
              return (
                <button
                  key={tr.key}
                  onClick={() => toggleTransferSettled(tr.key)}
                  className={`w-full flex items-center justify-between px-3 py-2.5 rounded-xl border text-left transition ${
                    done
                      ? 'bg-[#10B981]/15 border-[#10B981]/35 opacity-75'
                      : 'bg-black/30 border-white/10'
                  }`}
                >
                  <div className="text-xs font-semibold flex items-center gap-2">
                    <span className={done ? 'line-through text-[#94A8A1]' : 'text-white'}>
                      {tr.fromName} <span className="text-[#E8BE67]">→</span> {tr.toName}
                    </span>
                  </div>
                  <div className="flex items-center gap-2">
                    <span className="text-sm font-extrabold tabular-nums text-[#E8BE67]">
                      {formatMoney(tr.amount, currency)}
                    </span>
                    <div
                      className={`w-5 h-5 rounded-full flex items-center justify-center border ${
                        done ? 'bg-[#10B981] border-[#10B981] text-[#051B14]' : 'border-white/25'
                      }`}
                    >
                      {done && <Check className="w-3 h-3" />}
                    </div>
                  </div>
                </button>
              );
            })}
          </div>
        </div>
      )}

      {/* Share & Archive */}
      <div className="grid grid-cols-2 gap-2.5">
        <button
          onClick={async () => {
            const text = buildCashWhatsAppSummary(cashGame, currency);
            const ok = await copyText(text);
            if (ok) onToast('Conti copiati per WhatsApp!');
          }}
          className="py-3 rounded-2xl bg-[#10B981] text-[#051B14] font-bold text-xs flex items-center justify-center gap-1.5"
        >
          <Share2 className="w-4 h-4" /> Copia Conti
        </button>
        <button
          onClick={() => {
            const saved = archiveCurrentCashGame();
            if (saved) onToast('Sessione salvata nello Storico!');
          }}
          className="py-3 rounded-2xl bg-[#182320] border border-white/10 text-xs font-bold flex items-center justify-center gap-1.5"
        >
          <Archive className="w-4 h-4 text-[#E8BE67]" /> Chiudi & Salva
        </button>
      </div>

      {/* Quick Chip Counter for Cash-out */}
      <BottomSheet
        open={Boolean(counterPlayer)}
        onClose={() => setCounterPlayer(null)}
        title={`Contafiches · ${counterPlayer?.name ?? ''}`}
        subtitle={`Totale: ${formatChipNumber(counterTotalChips)} fiches = ${formatMoney(counterTotalMoney, currency)}`}
      >
        <div className="space-y-3">
          <div className="flex items-center justify-between px-3 py-2 rounded-xl bg-[#182320]">
            <span className="text-xs text-[#94A8A1]">Valore 1 fiche</span>
            <select
              value={ratio}
              onChange={(e) => setRatio(Number(e.target.value))}
              className="bg-black/30 border border-white/10 rounded-lg px-2 py-1 text-xs font-bold"
            >
              <option value={1}>1 = 1{currency} (diretto)</option>
              <option value={0.1}>10 = 1{currency}</option>
              <option value={0.01}>100 = 1{currency}</option>
              <option value={0.005}>200 = 1{currency}</option>
            </select>
          </div>
          {activeChipSet.denoms.map((d) => (
            <div key={d.id} className="flex items-center gap-3 bg-[#182320] rounded-2xl p-2.5">
              <PokerChip {...d} size={36} />
              <span className="text-xs font-bold flex-1 tabular-nums">{d.label}</span>
              <input
                type="number"
                min={0}
                value={chipCounts[d.id] ?? ''}
                placeholder="0"
                onChange={(e) =>
                  setChipCounts((prev) => ({
                    ...prev,
                    [d.id]: Math.max(0, Number(e.target.value) || 0),
                  }))
                }
                className="w-20 bg-black/30 border border-white/10 rounded-xl px-2 py-1.5 text-sm font-bold text-right tabular-nums"
              />
            </div>
          ))}
          <button
            onClick={() => {
              if (counterPlayer) {
                setCashOut(counterPlayer.id, counterTotalMoney);
                onToast(`Cash-out di ${formatMoney(counterTotalMoney, currency)} impostato`);
              }
              setCounterPlayer(null);
            }}
            className="w-full py-3.5 rounded-2xl bg-[#10B981] text-[#051B14] font-bold text-sm"
          >
            Imposta {formatMoney(counterTotalMoney, currency)}
          </button>
        </div>
      </BottomSheet>
    </div>
  );
};
