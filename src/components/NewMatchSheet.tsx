import React, { useEffect, useState } from 'react';
import { Trophy, Banknote, Check } from 'lucide-react';
import { BottomSheet } from './ui';
import type {
  AppMode,
  BlindPreset,
  BountyMode,
  CashGameState,
  Currency,
  FriendProfile,
  TournamentConfig,
  TournamentState,
} from '../engine/types';

interface NewMatchSheetProps {
  open: boolean;
  onClose: () => void;
  mode: AppMode;
  currency: Currency;
  presets: BlindPreset[];
  roster: FriendProfile[];
  currentConfig: TournamentConfig;
  currentTournament: TournamentState;
  currentCashGame: CashGameState;
  onCreateTournament: (opts: {
    config: TournamentConfig;
    preset: BlindPreset;
    playerNames: string[];
    autoDrawSeats: boolean;
  }) => void;
  onCreateCashGame: (opts: {
    title: string;
    blindsLabel: string;
    defaultBuyIn: number;
    playerNames: string[];
  }) => void;
  onArchivePrevious: () => void;
}

export const NewMatchSheet: React.FC<NewMatchSheetProps> = ({
  open,
  onClose,
  mode,
  currency,
  presets,
  roster,
  currentConfig,
  currentTournament,
  currentCashGame,
  onCreateTournament,
  onCreateCashGame,
  onArchivePrevious,
}) => {
  const [matchType, setMatchType] = useState<AppMode>(mode);
  const [archiveFirst, setArchiveFirst] = useState(false);

  // Tournament state
  const [title, setTitle] = useState('Serata Poker');
  const [presetId, setPresetId] = useState(presets[0]?.id ?? '');
  const [buyIn, setBuyIn] = useState(currentConfig.buyIn);
  const [rebuyAllowed, setRebuyAllowed] = useState(currentConfig.rebuyAllowed);
  const [rebuyCost, setRebuyCost] = useState(currentConfig.rebuyCost);
  const [addonAllowed, setAddonAllowed] = useState(currentConfig.addonAllowed);
  const [addonCost, setAddonCost] = useState(currentConfig.addonCost);
  const [bountyMode, setBountyMode] = useState<BountyMode>(currentConfig.bountyMode);
  const [bountyAmount, setBountyAmount] = useState(currentConfig.bountyAmount);
  const [houseFee, setHouseFee] = useState(currentConfig.houseFeePerBuyIn);
  const [maxSeats, setMaxSeats] = useState(currentConfig.maxSeatsPerTable);
  const [autoDraw, setAutoDraw] = useState(true);

  // Cash state
  const [cashTitle, setCashTitle] = useState('Cash Game Amici');
  const [blindsLabel, setBlindsLabel] = useState(`0,25${currency} / 0,50${currency}`);
  const [defaultBuyIn, setDefaultBuyIn] = useState(25);

  // Shared player selection
  const [selectedFriends, setSelectedFriends] = useState<string[]>(roster.slice(0, 8).map((r) => r.name));
  const [extraNames, setExtraNames] = useState('');

  // Reset form fields fresh whenever sheet opens
  useEffect(() => {
    if (!open) return;
    setMatchType(mode);
    setPresetId(currentTournament.presetId ?? presets[0]?.id ?? '');
    setBuyIn(currentConfig.buyIn);
    setRebuyAllowed(currentConfig.rebuyAllowed);
    setRebuyCost(currentConfig.rebuyCost);
    setAddonAllowed(currentConfig.addonAllowed);
    setAddonCost(currentConfig.addonCost);
    setBountyMode(currentConfig.bountyMode);
    setBountyAmount(currentConfig.bountyAmount);
    setHouseFee(currentConfig.houseFeePerBuyIn);
    setMaxSeats(currentConfig.maxSeatsPerTable);
    setBlindsLabel(currentCashGame.blindsLabel || `0,25${currency} / 0,50${currency}`);
    setDefaultBuyIn(currentCashGame.defaultBuyIn || 25);
    setSelectedFriends(roster.slice(0, Math.min(8, roster.length)).map((r) => r.name));
    setExtraNames('');

    const hasTournamentActivity =
      currentTournament.players.some((p) => p.status === 'eliminated' || p.rebuys > 0 || p.addon);
    const hasCashActivity =
      currentCashGame.players.some((p) => typeof p.cashOut === 'number' || p.buyIns.length > 1);
    setArchiveFirst(mode === 'tournament' ? hasTournamentActivity : hasCashActivity);
  }, [open, mode, presets, roster, currentConfig, currentTournament, currentCashGame, currency]);

  const toggleFriend = (name: string) => {
    setSelectedFriends((prev) => (prev.includes(name) ? prev.filter((n) => n !== name) : [...prev, name]));
  };

  const handleSubmit = () => {
    if (archiveFirst) onArchivePrevious();

    const parsedExtras = extraNames
      .split(/[\n,;]+/)
      .map((s) => s.trim())
      .filter(Boolean);
    const allNames = Array.from(new Set([...selectedFriends, ...parsedExtras]));

    if (matchType === 'tournament') {
      const preset = presets.find((p) => p.id === presetId) ?? presets[0];
      onCreateTournament({
        config: {
          title: title.trim() || 'Torneo Amici',
          buyIn: Math.max(0, buyIn),
          rebuyCost: Math.max(0, rebuyCost),
          rebuyAllowed,
          rebuyMaxLevel: 6,
          maxRebuysPerPlayer: 2,
          addonCost: Math.max(0, addonCost),
          addonAllowed,
          addonChips: preset.startingStack,
          startingStack: preset.startingStack,
          rebuyChips: preset.startingStack,
          bountyMode,
          bountyAmount: Math.max(0, bountyAmount),
          houseFeePerBuyIn: Math.max(0, houseFee),
          anteType: preset.anteType,
          maxSeatsPerTable: maxSeats,
          customPayoutPercentages: [],
          payoutPlacesOverride: 0,
        },
        preset,
        playerNames: allNames,
        autoDrawSeats: autoDraw,
      });
    } else {
      onCreateCashGame({
        title: cashTitle,
        blindsLabel,
        defaultBuyIn,
        playerNames: allNames,
      });
    }
    onClose();
  };

  return (
    <BottomSheet open={open} onClose={onClose} title="Nuova Partita" subtitle="Configura in 10 secondi">
      <div className="space-y-4">
        {/* Mode Switch */}
        <div className="grid grid-cols-2 gap-2 p-1 rounded-2xl bg-[#182320]">
          <button
            onClick={() => setMatchType('tournament')}
            className={`py-2.5 rounded-xl text-xs font-bold flex items-center justify-center gap-1.5 transition ${
              matchType === 'tournament' ? 'bg-[#10B981] text-[#051B14]' : 'text-[#94A8A1]'
            }`}
          >
            <Trophy className="w-4 h-4" /> Torneo
          </button>
          <button
            onClick={() => setMatchType('cash')}
            className={`py-2.5 rounded-xl text-xs font-bold flex items-center justify-center gap-1.5 transition ${
              matchType === 'cash' ? 'bg-[#E8BE67] text-[#1D1606]' : 'text-[#94A8A1]'
            }`}
          >
            <Banknote className="w-4 h-4" /> Cash Game
          </button>
        </div>

        {matchType === 'tournament' ? (
          <div className="space-y-3">
            <label className="block space-y-1">
              <span className="text-xs text-[#94A8A1]">Nome torneo</span>
              <input
                type="text"
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                className="w-full bg-[#182320] border border-white/10 rounded-xl px-3.5 py-2.5 text-sm font-semibold"
              />
            </label>

            <label className="block space-y-1">
              <span className="text-xs text-[#94A8A1]">Struttura bui</span>
              <select
                value={presetId}
                onChange={(e) => setPresetId(e.target.value)}
                className="w-full bg-[#182320] border border-white/10 rounded-xl px-3 py-2.5 text-sm font-semibold"
              >
                {presets.map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.name} — {p.description}
                  </option>
                ))}
              </select>
            </label>

            <div className="grid grid-cols-3 gap-2">
              <label className="space-y-1">
                <span className="text-[11px] text-[#94A8A1]">Buy-in ({currency})</span>
                <input
                  type="number"
                  value={buyIn}
                  onChange={(e) => setBuyIn(Number(e.target.value) || 0)}
                  className="w-full bg-[#182320] border border-white/10 rounded-xl px-3 py-2 text-sm font-bold tabular-nums"
                />
              </label>
              <label className="space-y-1">
                <span className="text-[11px] text-[#94A8A1]">Posti/tavolo</span>
                <select
                  value={maxSeats}
                  onChange={(e) => setMaxSeats(Number(e.target.value))}
                  className="w-full bg-[#182320] border border-white/10 rounded-xl px-2.5 py-2 text-sm font-bold"
                >
                  {[6, 7, 8, 9, 10].map((n) => (
                    <option key={n} value={n}>{n} max</option>
                  ))}
                </select>
              </label>
              <label className="space-y-1">
                <span className="text-[11px] text-[#94A8A1]">Cassa/Pizza ({currency})</span>
                <input
                  type="number"
                  value={houseFee}
                  onChange={(e) => setHouseFee(Number(e.target.value) || 0)}
                  className="w-full bg-[#182320] border border-white/10 rounded-xl px-3 py-2 text-sm font-bold tabular-nums"
                />
              </label>
            </div>

            {/* Rebuy / Add-on / Bounty toggles */}
            <div className="grid grid-cols-2 gap-2">
              <div className="rounded-xl bg-[#182320] border border-white/[0.07] p-2.5 flex items-center justify-between gap-2">
                <label className="flex items-center gap-2 text-xs font-semibold">
                  <input
                    type="checkbox"
                    checked={rebuyAllowed}
                    onChange={(e) => setRebuyAllowed(e.target.checked)}
                    className="accent-[#10B981] w-4 h-4"
                  />
                  Rebuy
                </label>
                {rebuyAllowed && (
                  <input
                    type="number"
                    value={rebuyCost}
                    onChange={(e) => setRebuyCost(Number(e.target.value) || 0)}
                    className="w-14 bg-black/30 border border-white/10 rounded-lg px-1.5 py-1 text-xs text-right tabular-nums"
                  />
                )}
              </div>
              <div className="rounded-xl bg-[#182320] border border-white/[0.07] p-2.5 flex items-center justify-between gap-2">
                <label className="flex items-center gap-2 text-xs font-semibold">
                  <input
                    type="checkbox"
                    checked={addonAllowed}
                    onChange={(e) => setAddonAllowed(e.target.checked)}
                    className="accent-[#10B981] w-4 h-4"
                  />
                  Add-on
                </label>
                {addonAllowed && (
                  <input
                    type="number"
                    value={addonCost}
                    onChange={(e) => setAddonCost(Number(e.target.value) || 0)}
                    className="w-14 bg-black/30 border border-white/10 rounded-lg px-1.5 py-1 text-xs text-right tabular-nums"
                  />
                )}
              </div>
            </div>

            <div className="rounded-xl bg-[#182320] border border-white/[0.07] p-2.5 flex items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <span className="text-xs font-semibold">Taglia (Bounty)</span>
                <select
                  value={bountyMode}
                  onChange={(e) => setBountyMode(e.target.value as BountyMode)}
                  className="bg-black/30 border border-white/10 rounded-lg px-2 py-1 text-xs"
                >
                  <option value="none">No</option>
                  <option value="fixed">Fissa</option>
                  <option value="progressive">PKO / Rebuy</option>
                </select>
              </div>
              {bountyMode !== 'none' && (
                <div className="flex items-center gap-1">
                  <input
                    type="number"
                    value={bountyAmount}
                    onChange={(e) => setBountyAmount(Number(e.target.value) || 0)}
                    className="w-14 bg-black/30 border border-white/10 rounded-lg px-1.5 py-1 text-xs text-right tabular-nums"
                  />
                  <span className="text-xs text-[#94A8A1]">{currency}</span>
                </div>
              )}
            </div>

            <label className="flex items-center justify-between px-3 py-2 rounded-xl bg-white/[0.04]">
              <span className="text-xs text-[#C8D6D1]">Sorteggia automaticamente tavoli e posti</span>
              <input
                type="checkbox"
                checked={autoDraw}
                onChange={(e) => setAutoDraw(e.target.checked)}
                className="accent-[#10B981] w-4 h-4"
              />
            </label>
          </div>
        ) : (
          <div className="space-y-3">
            <label className="block space-y-1">
              <span className="text-xs text-[#94A8A1]">Nome sessione</span>
              <input
                type="text"
                value={cashTitle}
                onChange={(e) => setCashTitle(e.target.value)}
                className="w-full bg-[#182320] border border-white/10 rounded-xl px-3.5 py-2.5 text-sm font-semibold"
              />
            </label>
            <div className="grid grid-cols-2 gap-2.5">
              <label className="space-y-1">
                <span className="text-xs text-[#94A8A1]">Bui (es. 0,25/0,50)</span>
                <input
                  type="text"
                  value={blindsLabel}
                  onChange={(e) => setBlindsLabel(e.target.value)}
                  className="w-full bg-[#182320] border border-white/10 rounded-xl px-3 py-2 text-sm font-bold"
                />
              </label>
              <label className="space-y-1">
                <span className="text-xs text-[#94A8A1]">Buy-in base ({currency})</span>
                <input
                  type="number"
                  value={defaultBuyIn}
                  onChange={(e) => setDefaultBuyIn(Math.max(1, Number(e.target.value) || 20))}
                  className="w-full bg-[#182320] border border-white/10 rounded-xl px-3 py-2 text-sm font-bold tabular-nums"
                />
              </label>
            </div>
          </div>
        )}

        {/* Roster Selection */}
        <div className="space-y-2 pt-2 border-t border-white/[0.06]">
          <div className="flex items-center justify-between">
            <span className="text-xs font-bold text-[#F4F7F5]">
              Giocatori dalla rubrica ({selectedFriends.length})
            </span>
            <button
              onClick={() =>
                setSelectedFriends(selectedFriends.length === roster.length ? [] : roster.map((r) => r.name))
              }
              className="text-[11px] font-semibold text-[#10B981]"
            >
              {selectedFriends.length === roster.length ? 'Deseleziona tutti' : 'Seleziona tutti'}
            </button>
          </div>
          <div className="flex flex-wrap gap-1.5 max-h-32 overflow-y-auto">
            {roster.map((f) => {
              const active = selectedFriends.includes(f.name);
              return (
                <button
                  key={f.id}
                  onClick={() => toggleFriend(f.name)}
                  className={`px-2.5 py-1.5 rounded-full text-xs font-semibold flex items-center gap-1 border transition ${
                    active
                      ? 'bg-[#10B981]/20 border-[#10B981]/50 text-[#E6FFF5]'
                      : 'bg-white/[0.04] border-white/[0.08] text-[#94A8A1]'
                  }`}
                >
                  {active && <Check className="w-3 h-3 text-[#34D399]" />}
                  {f.name}
                </button>
              );
            })}
          </div>
          <textarea
            rows={2}
            placeholder="Altri giocatori (uno per riga o separati da virgola)..."
            value={extraNames}
            onChange={(e) => setExtraNames(e.target.value)}
            className="w-full bg-[#182320] border border-white/10 rounded-xl px-3 py-2 text-xs"
          />
        </div>

        <label className="flex items-center justify-between px-3 py-2 rounded-xl bg-white/[0.04]">
          <span className="text-xs text-[#C8D6D1]">Salva prima la partita corrente nello storico</span>
          <input
            type="checkbox"
            checked={archiveFirst}
            onChange={(e) => setArchiveFirst(e.target.checked)}
            className="accent-[#10B981] w-4 h-4"
          />
        </label>

        <button
          onClick={handleSubmit}
          className="w-full py-3.5 rounded-2xl bg-[#10B981] text-[#051B14] font-bold text-sm active:scale-[0.98] transition"
        >
          Crea {matchType === 'tournament' ? 'Torneo' : 'Cash Game'}
        </button>
      </div>
    </BottomSheet>
  );
};
