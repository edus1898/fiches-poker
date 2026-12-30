import React, { useMemo, useState } from 'react';
import { AlertTriangle, Plus, Minus, Trash2, Check, ArrowRight, Copy, RotateCcw } from 'lucide-react';
import { calculateColorUp, calculateStartingStacks } from '../engine/chips';
import { formatChipNumber } from '../engine/blinds';
import { usePokerStore } from '../store/usePokerStore';
import { PokerChip } from '../components/PokerChip';
import { Pill, copyText } from '../components/ui';

interface ChipsViewProps {
  onToast: (msg: string) => void;
}

export const ChipsView: React.FC<ChipsViewProps> = ({ onToast }) => {
  const chipSets = usePokerStore((s) => s.chipSets);
  const activeChipSetId = usePokerStore((s) => s.activeChipSetId);
  const tournament = usePokerStore((s) => s.tournament);
  const setActiveChipSet = usePokerStore((s) => s.setActiveChipSet);
  const updateChipSet = usePokerStore((s) => s.updateChipSet);
  const addChipSet = usePokerStore((s) => s.addChipSet);
  const deleteChipSet = usePokerStore((s) => s.deleteChipSet);
  const updateTournamentConfig = usePokerStore((s) => s.updateTournamentConfig);

  const [subTab, setSubTab] = useState<'stack' | 'colorup' | 'count' | 'set'>('stack');
  const [players, setPlayers] = useState(Math.max(8, tournament.players.length));
  const [expectedRebuys, setExpectedRebuys] = useState(4);
  const [targetStack, setTargetStack] = useState(tournament.config.startingStack);
  const [colorUpDenom, setColorUpDenom] = useState(25);
  const [newSetName, setNewSetName] = useState('');
  const [quickCounts, setQuickCounts] = useState<Record<string, number>>({});

  const activeSet = chipSets.find((c) => c.id === activeChipSetId) ?? chipSets[0];

  const effectiveColorUpDenom = activeSet.denoms.some((d) => d.value === colorUpDenom)
    ? colorUpDenom
    : activeSet.denoms[0]?.value ?? 25;

  const stackResult = useMemo(
    () =>
      calculateStartingStacks({
        chipSet: activeSet,
        playerCount: players,
        expectedRebuys,
        targetStack,
      }),
    [activeSet, players, expectedRebuys, targetStack],
  );

  const colorUpPlan = useMemo(
    () =>
      calculateColorUp({
        chipSet: activeSet,
        activePlayers: players,
        chipToRemoveValue: effectiveColorUpDenom,
        startingStackResult: stackResult,
      }),
    [activeSet, players, effectiveColorUpDenom, stackResult],
  );

  const quickTotal = activeSet.denoms.reduce((s, d) => s + (quickCounts[d.id] ?? 0) * d.value, 0);
  const quickCountTotal = activeSet.denoms.reduce((s, d) => s + (quickCounts[d.id] ?? 0), 0);

  const totalOwnedChips = activeSet.denoms.reduce((s, d) => s + d.ownedCount, 0);

  return (
    <div className="px-4 pt-2 pb-nav space-y-4 max-w-lg mx-auto">
      {/* Sub-tabs */}
      <div className="grid grid-cols-4 gap-1 p-1 rounded-2xl bg-[#182320]">
        {[
          { id: 'stack', label: 'Stack' },
          { id: 'colorup', label: 'Color-Up' },
          { id: 'count', label: 'Conta' },
          { id: 'set', label: 'Valigetta' },
        ].map((item) => (
          <button
            key={item.id}
            onClick={() => setSubTab(item.id as typeof subTab)}
            className={`py-2 rounded-xl text-[11px] font-bold transition ${
              subTab === item.id ? 'bg-[#10B981] text-[#051B14]' : 'text-[#94A8A1]'
            }`}
          >
            {item.label}
          </button>
        ))}
      </div>

      {/* Active Chipset Selector */}
      <div className="flex gap-1.5 overflow-x-auto no-scrollbar">
        {chipSets.map((cs) => (
          <button
            key={cs.id}
            onClick={() => setActiveChipSet(cs.id)}
            className={`px-3 py-1.5 rounded-full text-xs font-semibold border whitespace-nowrap ${
              cs.id === activeSet.id
                ? 'bg-[#E8BE67]/15 border-[#E8BE67]/45 text-[#F2D186]'
                : 'bg-white/[0.04] border-white/[0.08] text-[#94A8A1]'
            }`}
          >
            {cs.name}
          </button>
        ))}
      </div>

      {subTab === 'stack' && (
        <div className="space-y-4">
          {/* Inputs */}
          <div className="card-glass rounded-2xl p-4 space-y-3">
            <div className="space-y-1">
              <div className="flex items-center justify-between text-xs">
                <span className="text-[#94A8A1]">Giocatori</span>
                <div className="flex items-center gap-2">
                  {tournament.players.length > 0 && (
                    <button
                      onClick={() => setPlayers(Math.max(2, tournament.players.length))}
                      className="text-[10px] font-bold text-[#34D399] bg-[#10B981]/12 px-2 py-0.5 rounded-full"
                    >
                      Usa torneo ({tournament.players.length})
                    </button>
                  )}
                  <span className="font-extrabold tabular-nums text-[#F4F7F5]">{players}</span>
                </div>
              </div>
              <input
                type="range"
                min={2}
                max={40}
                value={players}
                onChange={(e) => setPlayers(Number(e.target.value))}
                className="w-full"
              />
            </div>

            <div className="space-y-1">
              <div className="flex justify-between text-xs">
                <span className="text-[#94A8A1]">Rebuy previsti (riserva)</span>
                <span className="font-extrabold tabular-nums text-[#E8BE67]">{expectedRebuys}</span>
              </div>
              <input
                type="range"
                min={0}
                max={20}
                value={expectedRebuys}
                onChange={(e) => setExpectedRebuys(Number(e.target.value))}
                className="w-full"
              />
            </div>

            <div className="flex items-center justify-between gap-2 pt-1">
              <span className="text-xs text-[#94A8A1] shrink-0">Stack target</span>
              <div className="flex items-center gap-1.5">
                {[5000, 10000, 20000].map((val) => (
                  <button
                    key={val}
                    onClick={() => setTargetStack(val)}
                    className={`px-2 py-1 rounded-lg text-[11px] font-bold tabular-nums ${
                      targetStack === val
                        ? 'bg-[#10B981] text-[#051B14]'
                        : 'bg-white/[0.06] text-[#94A8A1]'
                    }`}
                  >
                    {formatChipNumber(val)}
                  </button>
                ))}
                <input
                  type="number"
                  step={500}
                  min={100}
                  value={targetStack}
                  onChange={(e) => setTargetStack(Math.max(100, Number(e.target.value) || 1000))}
                  className="w-20 bg-black/30 border border-white/10 rounded-lg px-2 py-1 text-xs font-bold text-right tabular-nums"
                />
              </div>
            </div>
          </div>

          {/* Warnings */}
          {stackResult.warnings.map((w, i) => (
            <div
              key={i}
              className="rounded-2xl p-3 bg-[#F59E0B]/12 border border-[#F59E0B]/35 flex items-start gap-2.5 text-xs text-[#FDE68A]"
            >
              <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5" />
              <span>{w}</span>
            </div>
          ))}

          {/* Breakdown Result */}
          <div className="card-gold rounded-2xl p-4 space-y-3">
            <div className="flex items-baseline justify-between">
              <span className="text-xs font-bold text-[#F2D186] uppercase tracking-wider">
                Per Giocatore
              </span>
              <span className="text-2xl font-extrabold tabular-nums text-white">
                {stackResult.stackPerPlayer.toLocaleString('it-IT')}
              </span>
            </div>

            <div className="space-y-2">
              {stackResult.rows.map((r) => (
                <div
                  key={r.denom.id}
                  className="flex items-center gap-3 bg-black/30 rounded-2xl px-3 py-2"
                >
                  <PokerChip {...r.denom} size={38} />
                  <div className="flex-1 min-w-0">
                    <div className="text-sm font-extrabold tabular-nums">
                      {r.perPlayer} × <span className="text-[#94A8A1] font-semibold">{r.denom.label}</span>
                    </div>
                    <div className="text-[10px] text-[#94A8A1] tabular-nums">
                      Usate {r.usedForPlayers} · Riserva {r.reservedForRebuys} · Cassa {r.remainingInBank}
                    </div>
                  </div>
                  <div className="text-xs font-bold tabular-nums text-[#E8BE67]">
                    {r.subtotalValue.toLocaleString('it-IT')}
                  </div>
                </div>
              ))}
            </div>

            <button
              onClick={() => {
                updateTournamentConfig({
                  startingStack: stackResult.stackPerPlayer,
                  rebuyChips: stackResult.stackPerPlayer,
                });
                onToast(`Stack torneo aggiornato a ${stackResult.stackPerPlayer.toLocaleString('it-IT')}!`);
              }}
              className="w-full py-3 rounded-xl bg-[#E8BE67] text-[#1D1606] font-bold text-xs flex items-center justify-center gap-1.5 active:scale-[0.98]"
            >
              <Check className="w-4 h-4" /> Usa questo stack nel torneo
            </button>
          </div>
        </div>
      )}

      {subTab === 'colorup' && (
        <div className="space-y-4">
          <div className="card-glass rounded-2xl p-4 space-y-3">
            <span className="text-xs font-bold text-[#F4F7F5]">Quale fiche vuoi ritirare?</span>
            <div className="flex flex-wrap gap-2">
              {activeSet.denoms.slice(0, -1).map((d) => (
                <button
                  key={d.id}
                  onClick={() => setColorUpDenom(d.value)}
                  className={`flex items-center gap-2 px-3 py-2 rounded-2xl border transition ${
                    effectiveColorUpDenom === d.value
                      ? 'bg-[#E8BE67]/20 border-[#E8BE67] text-[#F7DC94]'
                      : 'bg-black/25 border-white/10 text-[#94A8A1]'
                  }`}
                >
                  <PokerChip {...d} size={28} />
                  <span className="text-xs font-bold">{d.label}</span>
                </button>
              ))}
            </div>
          </div>

          {colorUpPlan && (
            <div className="card-gold rounded-2xl p-4 space-y-3">
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-2">
                  <PokerChip {...colorUpPlan.chipToRemove} size={36} />
                  <div>
                    <div className="text-xs text-[#94A8A1]">In gioco da sostituire</div>
                    <div className="text-sm font-extrabold tabular-nums">
                      ~{colorUpPlan.totalChipsInPlay} fiches ({colorUpPlan.totalValueInPlay.toLocaleString('it-IT')})
                    </div>
                  </div>
                </div>
                <Pill tone={colorUpPlan.canCoverWithBank ? 'emerald' : 'amber'}>
                  {colorUpPlan.canCoverWithBank ? 'Cassa OK' : 'Mancano fiches'}
                </Pill>
              </div>

              <div className="flex items-center gap-2 text-xs text-[#F2D186] pt-1">
                <ArrowRight className="w-4 h-4" /> Prepara dalla cassa:
              </div>
              <div className="space-y-2">
                {colorUpPlan.replacementBreakdown.map((item) => (
                  <div key={item.denom.id} className="flex items-center gap-3 bg-black/30 rounded-xl px-3 py-2">
                    <PokerChip {...item.denom} size={34} />
                    <span className="text-sm font-extrabold tabular-nums flex-1">
                      {item.count} × {item.denom.label}
                    </span>
                    <span className="text-xs font-bold text-[#34D399] tabular-nums">
                      {item.value.toLocaleString('it-IT')}
                    </span>
                  </div>
                ))}
              </div>
              <p className="text-[11px] text-[#94A8A1] leading-relaxed">
                Regola chip race: raccogli i resti di tutti i giocatori e assegna 1 fiche di taglio superiore per ogni
                blocco completo. Eventuali fiches dispari si assegnano alla carta più alta.
              </p>
            </div>
          )}
        </div>
      )}

      {subTab === 'count' && (
        <div className="space-y-3">
          <div className="card-gold rounded-2xl p-4 flex items-center justify-between">
            <div>
              <div className="text-[10px] uppercase tracking-wider text-[#F2D186] font-bold">
                Totale Stack ({quickCountTotal} fiches)
              </div>
              <div className="text-3xl font-extrabold tabular-nums text-white mt-0.5">
                {quickTotal.toLocaleString('it-IT')}
              </div>
            </div>
            <div className="flex gap-1.5">
              <button
                onClick={async () => {
                  const ok = await copyText(String(quickTotal));
                  if (ok) onToast(`Copiato: ${quickTotal.toLocaleString('it-IT')}`);
                }}
                aria-label="Copia totale"
                className="p-2.5 rounded-xl bg-black/35 text-[#F7DC94] active:scale-95"
              >
                <Copy className="w-4 h-4" />
              </button>
              <button
                onClick={() => setQuickCounts({})}
                aria-label="Azzera"
                className="p-2.5 rounded-xl bg-black/35 text-[#94A8A1] active:scale-95"
              >
                <RotateCcw className="w-4 h-4" />
              </button>
            </div>
          </div>

          <div className="space-y-2">
            {activeSet.denoms.map((d) => {
              const qty = quickCounts[d.id] ?? 0;
              return (
                <div key={d.id} className="card-glass rounded-2xl p-2.5 flex items-center gap-2.5">
                  <PokerChip {...d} size={38} />
                  <div className="flex-1 min-w-0">
                    <div className="text-xs font-extrabold tabular-nums">{d.label}</div>
                    <div className="text-[10px] text-[#E8BE67] tabular-nums">
                      = {(qty * d.value).toLocaleString('it-IT')}
                    </div>
                  </div>
                  <div className="flex items-center gap-1.5">
                    <button
                      onClick={() =>
                        setQuickCounts((prev) => ({ ...prev, [d.id]: Math.max(0, (prev[d.id] ?? 0) - 1) }))
                      }
                      className="w-8 h-8 rounded-xl bg-white/[0.07] flex items-center justify-center active:scale-95"
                    >
                      <Minus className="w-3.5 h-3.5" />
                    </button>
                    <input
                      type="number"
                      min={0}
                      value={qty === 0 ? '' : qty}
                      placeholder="0"
                      onChange={(e) =>
                        setQuickCounts((prev) => ({
                          ...prev,
                          [d.id]: Math.max(0, Number(e.target.value) || 0),
                        }))
                      }
                      className="w-14 bg-black/30 border border-white/10 rounded-xl px-2 py-1 text-sm font-bold text-center tabular-nums"
                    />
                    <button
                      onClick={() =>
                        setQuickCounts((prev) => ({ ...prev, [d.id]: (prev[d.id] ?? 0) + 1 }))
                      }
                      className="w-8 h-8 rounded-xl bg-[#10B981] text-[#051B14] flex items-center justify-center active:scale-95"
                    >
                      <Plus className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      )}

      {subTab === 'set' && (
        <div className="space-y-3">
          <div className="flex items-center justify-between px-1">
            <span className="text-xs text-[#94A8A1]">
              Totale nella valigetta: <b className="text-white tabular-nums">{totalOwnedChips} fiches</b>
            </span>
            {chipSets.length > 1 && (
              <button
                onClick={() => {
                  deleteChipSet(activeSet.id);
                  onToast('Valigetta eliminata');
                }}
                className="text-xs text-[#EF4444] flex items-center gap-1"
              >
                <Trash2 className="w-3.5 h-3.5" /> Elimina
              </button>
            )}
          </div>

          <div className="space-y-2">
            {activeSet.denoms.map((d, idx) => (
              <div key={d.id} className="card-glass rounded-2xl p-3 flex items-center gap-3">
                <PokerChip {...d} size={40} />
                <div className="flex-1 grid grid-cols-2 gap-2">
                  <label className="space-y-0.5">
                    <span className="text-[9px] text-[#62756F] uppercase">Valore</span>
                    <input
                      type="number"
                      min={1}
                      value={d.value}
                      onChange={(e) => {
                        const val = Math.max(1, Number(e.target.value) || 1);
                        const nextDenoms = activeSet.denoms.map((x, i) =>
                          i === idx ? { ...x, value: val, label: formatChipNumber(val) } : x,
                        );
                        updateChipSet({ ...activeSet, denoms: nextDenoms });
                      }}
                      className="w-full bg-black/30 border border-white/10 rounded-xl px-2.5 py-1.5 text-xs font-bold tabular-nums"
                    />
                  </label>
                  <label className="space-y-0.5">
                    <span className="text-[9px] text-[#62756F] uppercase">Quantità</span>
                    <input
                      type="number"
                      min={0}
                      value={d.ownedCount}
                      onChange={(e) => {
                        const cnt = Math.max(0, Number(e.target.value) || 0);
                        const nextDenoms = activeSet.denoms.map((x, i) =>
                          i === idx ? { ...x, ownedCount: cnt } : x,
                        );
                        updateChipSet({ ...activeSet, denoms: nextDenoms });
                      }}
                      className="w-full bg-black/30 border border-white/10 rounded-xl px-2.5 py-1.5 text-xs font-bold tabular-nums"
                    />
                  </label>
                </div>
              </div>
            ))}
          </div>

          <div className="flex gap-2 pt-2">
            <input
              type="text"
              placeholder="Nome nuova valigetta..."
              value={newSetName}
              onChange={(e) => setNewSetName(e.target.value)}
              className="flex-1 bg-[#182320] border border-white/10 rounded-xl px-3 py-2.5 text-xs"
            />
            <button
              onClick={() => {
                if (!newSetName.trim()) return;
                addChipSet(newSetName);
                setNewSetName('');
                onToast('Valigetta creata!');
              }}
              className="px-4 py-2 rounded-xl bg-[#10B981] text-[#051B14] text-xs font-bold flex items-center gap-1"
            >
              <Plus className="w-4 h-4" /> Crea
            </button>
          </div>
        </div>
      )}
    </div>
  );
};
