import React, { useEffect, useState } from 'react';
import { Save } from 'lucide-react';
import { BottomSheet } from './ui';
import type { BountyMode, Currency, TournamentConfig } from '../engine/types';

interface TournamentEditSheetProps {
  open: boolean;
  onClose: () => void;
  config: TournamentConfig;
  currency: Currency;
  onSave: (patch: Partial<TournamentConfig>) => void;
  onToast: (msg: string) => void;
}

export const TournamentEditSheet: React.FC<TournamentEditSheetProps> = ({
  open,
  onClose,
  config,
  currency,
  onSave,
  onToast,
}) => {
  const [title, setTitle] = useState(config.title);
  const [buyIn, setBuyIn] = useState(config.buyIn);
  const [rebuyAllowed, setRebuyAllowed] = useState(config.rebuyAllowed);
  const [rebuyCost, setRebuyCost] = useState(config.rebuyCost);
  const [rebuyMaxLevel, setRebuyMaxLevel] = useState(config.rebuyMaxLevel);
  const [addonAllowed, setAddonAllowed] = useState(config.addonAllowed);
  const [addonCost, setAddonCost] = useState(config.addonCost);
  const [bountyMode, setBountyMode] = useState<BountyMode>(config.bountyMode);
  const [bountyAmount, setBountyAmount] = useState(config.bountyAmount);
  const [houseFeePerBuyIn, setHouseFeePerBuyIn] = useState(config.houseFeePerBuyIn);

  useEffect(() => {
    if (!open) return;
    setTitle(config.title);
    setBuyIn(config.buyIn);
    setRebuyAllowed(config.rebuyAllowed);
    setRebuyCost(config.rebuyCost);
    setRebuyMaxLevel(config.rebuyMaxLevel);
    setAddonAllowed(config.addonAllowed);
    setAddonCost(config.addonCost);
    setBountyMode(config.bountyMode);
    setBountyAmount(config.bountyAmount);
    setHouseFeePerBuyIn(config.houseFeePerBuyIn);
  }, [open, config]);

  const handleSave = () => {
    onSave({
      title: title.trim() || 'Torneo Amici',
      buyIn: Math.max(0, buyIn),
      rebuyAllowed,
      rebuyCost: Math.max(0, rebuyCost),
      rebuyMaxLevel: Math.max(0, rebuyMaxLevel),
      addonAllowed,
      addonCost: Math.max(0, addonCost),
      bountyMode,
      bountyAmount: Math.max(0, bountyAmount),
      houseFeePerBuyIn: Math.max(0, houseFeePerBuyIn),
    });
    onToast('Impostazioni torneo aggiornate!');
    onClose();
  };

  return (
    <BottomSheet
      open={open}
      onClose={onClose}
      title="Modifica Torneo Live"
      subtitle="Aggiorna regole senza riavviare la partita"
    >
      <div className="space-y-3.5">
        <label className="block space-y-1">
          <span className="text-xs text-[#94A8A1]">Nome torneo</span>
          <input
            type="text"
            value={title}
            onChange={(e) => setTitle(e.target.value)}
            className="w-full bg-[#182320] border border-white/10 rounded-xl px-3.5 py-2.5 text-sm font-semibold"
          />
        </label>

        <div className="grid grid-cols-2 gap-2.5">
          <label className="space-y-1">
            <span className="text-xs text-[#94A8A1]">Buy-in ({currency})</span>
            <input
              type="number"
              min={0}
              value={buyIn}
              onChange={(e) => setBuyIn(Number(e.target.value) || 0)}
              className="w-full bg-[#182320] border border-white/10 rounded-xl px-3 py-2 text-sm font-bold tabular-nums"
            />
          </label>
          <label className="space-y-1">
            <span className="text-xs text-[#94A8A1]">Cassa/Pizza ({currency}/ing.)</span>
            <input
              type="number"
              min={0}
              value={houseFeePerBuyIn}
              onChange={(e) => setHouseFeePerBuyIn(Number(e.target.value) || 0)}
              className="w-full bg-[#182320] border border-white/10 rounded-xl px-3 py-2 text-sm font-bold tabular-nums"
            />
          </label>
        </div>

        <div className="rounded-2xl bg-[#182320] border border-white/[0.07] p-3 space-y-2.5">
          <div className="flex items-center justify-between gap-2">
            <label className="flex items-center gap-2 text-xs font-bold">
              <input
                type="checkbox"
                checked={rebuyAllowed}
                onChange={(e) => setRebuyAllowed(e.target.checked)}
                className="accent-[#10B981] w-4 h-4"
              />
              Rebuy consentito
            </label>
            {rebuyAllowed && (
              <div className="flex items-center gap-1.5">
                <input
                  type="number"
                  min={0}
                  value={rebuyCost}
                  onChange={(e) => setRebuyCost(Number(e.target.value) || 0)}
                  className="w-16 bg-black/30 border border-white/10 rounded-lg px-2 py-1 text-xs text-right tabular-nums"
                />
                <span className="text-xs text-[#94A8A1]">{currency}</span>
              </div>
            )}
          </div>
          {rebuyAllowed && (
            <div className="flex items-center justify-between text-xs text-[#94A8A1] pt-1 border-t border-white/[0.05]">
              <span>Ultimo livello rebuy (0 = sempre)</span>
              <input
                type="number"
                min={0}
                max={30}
                value={rebuyMaxLevel}
                onChange={(e) => setRebuyMaxLevel(Math.max(0, Number(e.target.value) || 0))}
                className="w-16 bg-black/30 border border-white/10 rounded-lg px-2 py-1 text-xs font-bold text-white text-right tabular-nums"
              />
            </div>
          )}
        </div>

        <div className="rounded-2xl bg-[#182320] border border-white/[0.07] p-3 flex items-center justify-between gap-2">
          <label className="flex items-center gap-2 text-xs font-bold">
            <input
              type="checkbox"
              checked={addonAllowed}
              onChange={(e) => setAddonAllowed(e.target.checked)}
              className="accent-[#10B981] w-4 h-4"
            />
            Add-on consentito
          </label>
          {addonAllowed && (
            <div className="flex items-center gap-1.5">
              <input
                type="number"
                min={0}
                value={addonCost}
                onChange={(e) => setAddonCost(Number(e.target.value) || 0)}
                className="w-16 bg-black/30 border border-white/10 rounded-lg px-2 py-1 text-xs text-right tabular-nums"
              />
              <span className="text-xs text-[#94A8A1]">{currency}</span>
            </div>
          )}
        </div>

        <div className="rounded-2xl bg-[#182320] border border-white/[0.07] p-3 flex items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <span className="text-xs font-bold">Taglia</span>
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
            <div className="flex items-center gap-1.5">
              <input
                type="number"
                min={0}
                value={bountyAmount}
                onChange={(e) => setBountyAmount(Number(e.target.value) || 0)}
                className="w-16 bg-black/30 border border-white/10 rounded-lg px-2 py-1 text-xs text-right tabular-nums"
              />
              <span className="text-xs text-[#94A8A1]">{currency}</span>
            </div>
          )}
        </div>

        <button
          onClick={handleSave}
          className="w-full py-3.5 rounded-2xl bg-[#10B981] text-[#051B14] font-bold text-sm flex items-center justify-center gap-2 active:scale-[0.98] transition"
        >
          <Save className="w-4 h-4" /> Salva Modifiche
        </button>
      </div>
    </BottomSheet>
  );
};
