import React, { useState } from 'react';
import { Coffee, Plus, Trash2, Sparkles, Save, Play } from 'lucide-react';
import { BottomSheet, Pill } from './ui';
import { formatChipNumber, generateBlindStructure } from '../engine/blinds';
import type { AnteType, BlindLevel, BlindPreset } from '../engine/types';

interface StructureSheetProps {
  open: boolean;
  onClose: () => void;
  levels: BlindLevel[];
  currentLevelIndex: number;
  presets: BlindPreset[];
  startingStack: number;
  anteType: AnteType;
  onApplyLevels: (levels: BlindLevel[], presetId?: string) => void;
  onJumpToLevel: (index: number) => void;
  onSavePreset: (name: string, description: string, levels: BlindLevel[], startingStack: number) => void;
  onDeletePreset: (id: string) => void;
  onToast: (msg: string) => void;
}

export const StructureSheet: React.FC<StructureSheetProps> = ({
  open,
  onClose,
  levels,
  currentLevelIndex,
  presets,
  startingStack,
  anteType,
  onApplyLevels,
  onJumpToLevel,
  onSavePreset,
  onDeletePreset,
  onToast,
}) => {
  const [tab, setTab] = useState<'levels' | 'presets' | 'generator'>('levels');
  const [genLevelMins, setGenLevelMins] = useState(15);
  const [genDurationHours, setGenDurationHours] = useState(4);
  const [genStack, setGenStack] = useState(startingStack);
  const [genSmallest, setGenSmallest] = useState(25);
  const [genAnte, setGenAnte] = useState<AnteType>(anteType);
  const [genBreaks, setGenBreaks] = useState(true);
  const [presetName, setPresetName] = useState('');

  const totalPlayableMins = levels.reduce((s, l) => s + l.durationMinutes, 0);

  const updateLevelField = (idx: number, patch: Partial<BlindLevel>) => {
    const next = levels.map((l, i) => (i === idx ? { ...l, ...patch } : l));
    onApplyLevels(next);
  };

  const addBreakAfter = (idx: number) => {
    const brk: BlindLevel = {
      id: `brk-${Date.now()}`,
      isBreak: true,
      durationMinutes: 10,
      sb: 0,
      bb: 0,
      ante: 0,
      label: 'Pausa',
    };
    const next = [...levels.slice(0, idx + 1), brk, ...levels.slice(idx + 1)];
    onApplyLevels(next);
  };

  const addBlindLevel = () => {
    const lastPlayable = [...levels].reverse().find((l) => !l.isBreak);
    const sb = lastPlayable ? Math.round((lastPlayable.sb * 1.5) / 25) * 25 : 25;
    const bb = sb * 2;
    const lvl: BlindLevel = {
      id: `lvl-${Date.now()}`,
      isBreak: false,
      durationMinutes: lastPlayable?.durationMinutes ?? 15,
      sb,
      bb,
      ante: anteType === 'bba' ? bb : 0,
    };
    onApplyLevels([...levels, lvl]);
  };

  const removeLevel = (idx: number) => {
    if (levels.length <= 1) return;
    onApplyLevels(levels.filter((_, i) => i !== idx));
  };

  let playableNumber = 0;

  return (
    <BottomSheet
      open={open}
      onClose={onClose}
      title="Struttura Bui"
      subtitle={`${levels.filter((l) => !l.isBreak).length} livelli · ~${Math.round(totalPlayableMins / 60 * 10) / 10}h totali`}
      maxHeightClass="max-h-[90vh]"
    >
      {/* Tabs */}
      <div className="grid grid-cols-3 gap-1.5 p-1 rounded-2xl bg-[#182320] mb-4">
        {[
          { id: 'levels', label: 'Livelli' },
          { id: 'presets', label: 'Preset' },
          { id: 'generator', label: 'Genera' },
        ].map((item) => (
          <button
            key={item.id}
            onClick={() => setTab(item.id as 'levels' | 'presets' | 'generator')}
            className={`py-2 rounded-xl text-xs font-bold transition ${
              tab === item.id ? 'bg-[#10B981] text-[#051B14]' : 'text-[#94A8A1]'
            }`}
          >
            {item.label}
          </button>
        ))}
      </div>

      {tab === 'levels' && (
        <div className="space-y-2">
          {levels.map((lvl, idx) => {
            if (!lvl.isBreak) playableNumber++;
            const isCurrent = idx === currentLevelIndex;
            return (
              <div
                key={lvl.id}
                className={`rounded-2xl p-3 border flex items-center gap-2.5 ${
                  isCurrent
                    ? 'bg-[#10B981]/12 border-[#10B981]/45'
                    : lvl.isBreak
                      ? 'bg-[#E8BE67]/8 border-[#E8BE67]/25'
                      : 'bg-[#182320]/70 border-white/[0.06]'
                }`}
              >
                <button
                  onClick={() => {
                    onJumpToLevel(idx);
                    onClose();
                  }}
                  title="Salta a questo livello"
                  className={`w-8 h-8 rounded-xl flex items-center justify-center shrink-0 text-xs font-bold active:scale-95 transition ${
                    isCurrent
                      ? 'bg-[#10B981] text-[#051B14]'
                      : lvl.isBreak
                        ? 'bg-[#E8BE67]/20 text-[#E8BE67]'
                        : 'bg-white/[0.06] text-[#D1DFDA]'
                  }`}
                >
                  {lvl.isBreak ? <Coffee className="w-3.5 h-3.5" /> : playableNumber}
                </button>

                {lvl.isBreak ? (
                  <div className="flex-1 min-w-0 flex items-center gap-2">
                    <span className="text-xs font-bold text-[#F2D186]">PAUSA</span>
                    {lvl.colorUpChip && (
                      <Pill tone="gold">Color-up {formatChipNumber(lvl.colorUpChip)}</Pill>
                    )}
                    <div className="ml-auto flex items-center gap-1">
                      <input
                        type="number"
                        min={1}
                        max={60}
                        value={lvl.durationMinutes}
                        onChange={(e) => updateLevelField(idx, { durationMinutes: Math.max(1, Number(e.target.value) || 1) })}
                        className="w-12 bg-black/30 border border-white/10 rounded-lg px-1.5 py-1 text-xs text-center tabular-nums"
                      />
                      <span className="text-[10px] text-[#94A8A1]">m</span>
                    </div>
                  </div>
                ) : (
                  <div className="flex-1 min-w-0 grid grid-cols-4 gap-1.5 items-center">
                    <div className="flex flex-col">
                      <span className="text-[9px] text-[#62756F] uppercase">SB</span>
                      <input
                        type="number"
                        value={lvl.sb}
                        onChange={(e) => {
                          const sb = Math.max(1, Number(e.target.value) || 1);
                          updateLevelField(idx, { sb, bb: sb * 2 });
                        }}
                        className="w-full bg-black/30 border border-white/10 rounded-lg px-1.5 py-1 text-xs font-bold tabular-nums"
                      />
                    </div>
                    <div className="flex flex-col">
                      <span className="text-[9px] text-[#62756F] uppercase">BB</span>
                      <input
                        type="number"
                        value={lvl.bb}
                        onChange={(e) => updateLevelField(idx, { bb: Math.max(1, Number(e.target.value) || 1) })}
                        className="w-full bg-black/30 border border-white/10 rounded-lg px-1.5 py-1 text-xs font-bold tabular-nums"
                      />
                    </div>
                    <div className="flex flex-col">
                      <span className="text-[9px] text-[#62756F] uppercase">Ante</span>
                      <input
                        type="number"
                        value={lvl.ante}
                        onChange={(e) => updateLevelField(idx, { ante: Math.max(0, Number(e.target.value) || 0) })}
                        className="w-full bg-black/30 border border-white/10 rounded-lg px-1.5 py-1 text-xs tabular-nums"
                      />
                    </div>
                    <div className="flex flex-col">
                      <span className="text-[9px] text-[#62756F] uppercase">Min</span>
                      <input
                        type="number"
                        min={1}
                        max={120}
                        value={lvl.durationMinutes}
                        onChange={(e) => updateLevelField(idx, { durationMinutes: Math.max(1, Number(e.target.value) || 1) })}
                        className="w-full bg-black/30 border border-white/10 rounded-lg px-1.5 py-1 text-xs tabular-nums"
                      />
                    </div>
                  </div>
                )}

                <div className="flex flex-col gap-1 shrink-0">
                  {!lvl.isBreak && (
                    <button
                      onClick={() => addBreakAfter(idx)}
                      title="Aggiungi pausa dopo"
                      className="p-1 rounded-lg text-[#94A8A1] hover:text-[#E8BE67] hover:bg-white/5"
                    >
                      <Coffee className="w-3.5 h-3.5" />
                    </button>
                  )}
                  <button
                    onClick={() => removeLevel(idx)}
                    title="Elimina riga"
                    className="p-1 rounded-lg text-[#62756F] hover:text-[#EF4444] hover:bg-white/5"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                </div>
              </div>
            );
          })}

          <div className="flex gap-2 pt-2">
            <button
              onClick={addBlindLevel}
              className="flex-1 py-2.5 rounded-xl bg-white/[0.07] text-xs font-bold flex items-center justify-center gap-1.5 active:scale-95 transition"
            >
              <Plus className="w-4 h-4" /> Aggiungi Livello
            </button>
          </div>

          {/* Save as custom preset */}
          <div className="flex gap-2 pt-3 border-t border-white/[0.06] mt-2">
            <input
              type="text"
              placeholder="Nome per salvare come preset..."
              value={presetName}
              onChange={(e) => setPresetName(e.target.value)}
              className="flex-1 bg-black/30 border border-white/10 rounded-xl px-3 py-2 text-xs"
            />
            <button
              onClick={() => {
                if (!presetName.trim()) return;
                onSavePreset(presetName, `${levels.filter((l) => !l.isBreak).length} livelli`, levels, startingStack);
                setPresetName('');
                onToast('Preset salvato!');
              }}
              className="px-3.5 py-2 rounded-xl bg-[#E8BE67] text-[#1D1606] text-xs font-bold flex items-center gap-1.5 active:scale-95"
            >
              <Save className="w-3.5 h-3.5" /> Salva
            </button>
          </div>
        </div>
      )}

      {tab === 'presets' && (
        <div className="space-y-2.5">
          {presets.map((p) => (
            <div key={p.id} className="rounded-2xl bg-[#182320] border border-white/[0.07] p-3.5 flex items-center gap-3">
              <div className="flex-1 min-w-0">
                <div className="flex items-center gap-2">
                  <span className="font-bold text-sm text-[#F4F7F5]">{p.name}</span>
                  {p.isCustom && <Pill tone="gold">Custom</Pill>}
                </div>
                <p className="text-xs text-[#94A8A1] mt-0.5">{p.description}</p>
              </div>
              {p.isCustom && (
                <button
                  onClick={() => onDeletePreset(p.id)}
                  className="p-2 rounded-xl bg-white/5 text-[#62756F] hover:text-[#EF4444]"
                >
                  <Trash2 className="w-4 h-4" />
                </button>
              )}
              <button
                onClick={() => {
                  onApplyLevels(p.levels, p.id);
                  onToast(`Struttura "${p.name}" applicata`);
                  onClose();
                }}
                className="px-3.5 py-2 rounded-xl bg-[#10B981] text-[#051B14] text-xs font-bold flex items-center gap-1 active:scale-95"
              >
                <Play className="w-3.5 h-3.5" /> Usa
              </button>
            </div>
          ))}
        </div>
      )}

      {tab === 'generator' && (
        <div className="space-y-4">
          <div className="grid grid-cols-2 gap-3">
            <label className="space-y-1.5">
              <span className="text-xs text-[#94A8A1] font-medium">Durata livello (min)</span>
              <input
                type="number"
                min={5}
                max={60}
                value={genLevelMins}
                onChange={(e) => setGenLevelMins(Math.max(5, Number(e.target.value) || 15))}
                className="w-full bg-[#182320] border border-white/10 rounded-xl px-3 py-2.5 text-sm font-bold tabular-nums"
              />
            </label>
            <label className="space-y-1.5">
              <span className="text-xs text-[#94A8A1] font-medium">Durata target (ore)</span>
              <input
                type="number"
                min={1}
                max={10}
                step={0.5}
                value={genDurationHours}
                onChange={(e) => setGenDurationHours(Math.max(1, Number(e.target.value) || 4))}
                className="w-full bg-[#182320] border border-white/10 rounded-xl px-3 py-2.5 text-sm font-bold tabular-nums"
              />
            </label>
            <label className="space-y-1.5">
              <span className="text-xs text-[#94A8A1] font-medium">Stack iniziale</span>
              <input
                type="number"
                step={500}
                value={genStack}
                onChange={(e) => setGenStack(Math.max(500, Number(e.target.value) || 10000))}
                className="w-full bg-[#182320] border border-white/10 rounded-xl px-3 py-2.5 text-sm font-bold tabular-nums"
              />
            </label>
            <label className="space-y-1.5">
              <span className="text-xs text-[#94A8A1] font-medium">Fiche più piccola</span>
              <select
                value={genSmallest}
                onChange={(e) => setGenSmallest(Number(e.target.value))}
                className="w-full bg-[#182320] border border-white/10 rounded-xl px-3 py-2.5 text-sm font-bold"
              >
                <option value={5}>5</option>
                <option value={25}>25</option>
                <option value={50}>50</option>
                <option value={100}>100</option>
              </select>
            </label>
          </div>

          <div className="space-y-1.5">
            <span className="text-xs text-[#94A8A1] font-medium">Tipo di Ante</span>
            <div className="grid grid-cols-3 gap-2">
              {[
                { id: 'bba', label: 'Big Blind Ante' },
                { id: 'classic', label: 'Ante Classica' },
                { id: 'none', label: 'Nessuna' },
              ].map((opt) => (
                <button
                  key={opt.id}
                  onClick={() => setGenAnte(opt.id as AnteType)}
                  className={`py-2.5 px-2 rounded-xl text-[11px] font-bold border transition ${
                    genAnte === opt.id
                      ? 'bg-[#10B981]/20 border-[#10B981]/50 text-[#34D399]'
                      : 'bg-[#182320] border-white/[0.07] text-[#94A8A1]'
                  }`}
                >
                  {opt.label}
                </button>
              ))}
            </div>
          </div>

          <label className="flex items-center justify-between p-3 rounded-2xl bg-[#182320] border border-white/[0.07]">
            <div>
              <span className="text-sm font-semibold">Pause automatiche + Color-up</span>
              <p className="text-[11px] text-[#94A8A1]">Inserisce una pausa ogni 4 livelli con avviso cambio fiches</p>
            </div>
            <input
              type="checkbox"
              checked={genBreaks}
              onChange={(e) => setGenBreaks(e.target.checked)}
              className="w-5 h-5 accent-[#10B981]"
            />
          </label>

          <button
            onClick={() => {
              const generated = generateBlindStructure({
                targetMinutes: genDurationHours * 60,
                levelMinutes: genLevelMins,
                startingStack: genStack,
                smallestChip: genSmallest,
                anteType: genAnte,
                includeBreaks: genBreaks,
              });
              onApplyLevels(generated);
              onToast('Nuova struttura generata!');
              setTab('levels');
            }}
            className="w-full py-3.5 rounded-2xl bg-[#10B981] text-[#051B14] font-bold text-sm flex items-center justify-center gap-2 active:scale-[0.98] transition"
          >
            <Sparkles className="w-4 h-4" />
            Genera Struttura Ottimale
          </button>
        </div>
      )}
    </BottomSheet>
  );
};
