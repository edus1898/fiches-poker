import React, { useMemo, useRef, useState } from 'react';
import {
  Trophy,
  Users,
  History,
  Settings,
  Plus,
  Trash2,
  Share2,
  Download,
  Upload,
  Smartphone,
  Volume2,
} from 'lucide-react';
import { formatMoney } from '../engine/share';
import { playLevelUpBell, speakAnnouncement } from '../engine/audio';
import { usePokerStore } from '../store/usePokerStore';
import { InitialsAvatar, Pill, copyText } from '../components/ui';
import type { Currency, Language } from '../engine/types';

interface LeagueViewProps {
  onToast: (msg: string) => void;
}

export const LeagueView: React.FC<LeagueViewProps> = ({ onToast }) => {
  const roster = usePokerStore((s) => s.roster);
  const history = usePokerStore((s) => s.history);
  const settings = usePokerStore((s) => s.settings);
  const addFriend = usePokerStore((s) => s.addFriend);
  const removeFriend = usePokerStore((s) => s.removeFriend);
  const deleteHistoryEntry = usePokerStore((s) => s.deleteHistoryEntry);
  const updateSettings = usePokerStore((s) => s.updateSettings);
  const exportBackupJson = usePokerStore((s) => s.exportBackupJson);
  const importBackupJson = usePokerStore((s) => s.importBackupJson);

  const [subTab, setSubTab] = useState<'standings' | 'roster' | 'history' | 'settings'>('standings');
  const [friendName, setFriendName] = useState('');
  const fileRef = useRef<HTMLInputElement>(null);

  const standings = useMemo(() => {
    const map = new Map<
      string,
      { name: string; games: number; wins: number; points: number; net: number; bounties: number }
    >();
    for (const h of history) {
      for (const r of h.results) {
        const key = r.name.toLowerCase();
        const prev = map.get(key) ?? { name: r.name, games: 0, wins: 0, points: 0, net: 0, bounties: 0 };
        prev.games++;
        if (h.type === 'tournament' && r.place === 1) prev.wins++;
        prev.points += r.points;
        prev.net = Math.round((prev.net + r.net) * 100) / 100;
        prev.bounties += r.bounties;
        map.set(key, prev);
      }
    }
    return [...map.values()].sort((a, b) => b.points - a.points || b.net - a.net);
  }, [history]);

  const handleDownloadBackup = () => {
    const blob = new Blob([exportBackupJson()], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `fiches-backup-${new Date().toISOString().slice(0, 10)}.json`;
    a.click();
    URL.revokeObjectURL(url);
    onToast('Backup scaricato!');
  };

  const handleImportFile = (file?: File) => {
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      const res = importBackupJson(String(reader.result ?? ''));
      if (res.ok) onToast('Backup ripristinato!');
      else onToast(res.error ?? 'Errore import');
    };
    reader.readAsText(file);
  };

  return (
    <div className="px-4 pt-2 pb-nav space-y-4 max-w-lg mx-auto">
      {/* Sub-tabs */}
      <div className="grid grid-cols-4 gap-1 p-1 rounded-2xl bg-[#182320]">
        {[
          { id: 'standings', label: 'Lega', icon: Trophy },
          { id: 'roster', label: 'Amici', icon: Users },
          { id: 'history', label: 'Storico', icon: History },
          { id: 'settings', label: 'Opzioni', icon: Settings },
        ].map((item) => {
          const Icon = item.icon;
          const active = subTab === item.id;
          return (
            <button
              key={item.id}
              onClick={() => setSubTab(item.id as typeof subTab)}
              className={`py-2 rounded-xl text-[11px] font-bold flex flex-col items-center gap-0.5 transition ${
                active ? 'bg-[#10B981] text-[#051B14]' : 'text-[#94A8A1]'
              }`}
            >
              <Icon className="w-3.5 h-3.5" />
              {item.label}
            </button>
          );
        })}
      </div>

      {subTab === 'standings' && (
        <div className="space-y-2.5">
          {standings.length === 0 ? (
            <div className="card-glass rounded-2xl p-6 text-center space-y-2">
              <Trophy className="w-8 h-8 text-[#E8BE67] mx-auto opacity-70" />
              <div className="text-sm font-bold">Nessuna partita archiviata</div>
              <p className="text-xs text-[#94A8A1]">
                Quando finisci un torneo o un cash game, premi «Salva Lega» nella scheda Premi/Conti per aggiornare la
                classifica stagionale!
              </p>
            </div>
          ) : (
            standings.map((row, idx) => (
              <div
                key={row.name}
                className={`rounded-2xl p-3 flex items-center gap-3 ${idx === 0 ? 'card-gold' : 'card-glass'}`}
              >
                <span className="w-6 text-center font-extrabold text-sm tabular-nums text-[#E8BE67]">
                  {idx === 0 ? '🥇' : idx === 1 ? '🥈' : idx === 2 ? '🥉' : `${idx + 1}`}
                </span>
                <InitialsAvatar name={row.name} size="sm" gold={idx === 0} />
                <div className="flex-1 min-w-0">
                  <div className="text-sm font-bold truncate">{row.name}</div>
                  <div className="text-[11px] text-[#94A8A1] tabular-nums">
                    {row.games} partite · {row.wins} vittorie{row.bounties > 0 ? ` · 🎯${row.bounties}` : ''}
                  </div>
                </div>
                <div className="text-right">
                  <div className="text-sm font-extrabold tabular-nums text-[#F4F7F5]">{row.points} pt</div>
                  <div
                    className={`text-[11px] font-bold tabular-nums ${
                      row.net >= 0 ? 'text-[#34D399]' : 'text-[#F87171]'
                    }`}
                  >
                    {row.net > 0 ? '+' : ''}
                    {formatMoney(row.net, settings.currency)}
                  </div>
                </div>
              </div>
            ))
          )}
        </div>
      )}

      {subTab === 'roster' && (
        <div className="space-y-3">
          <div className="flex gap-2">
            <input
              type="text"
              placeholder="Aggiungi amico in rubrica..."
              value={friendName}
              onChange={(e) => setFriendName(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === 'Enter' && friendName.trim()) {
                  addFriend(friendName);
                  setFriendName('');
                }
              }}
              className="flex-1 bg-[#182320] border border-white/10 rounded-2xl px-3.5 py-2.5 text-sm"
            />
            <button
              onClick={() => {
                if (!friendName.trim()) return;
                addFriend(friendName);
                setFriendName('');
              }}
              className="px-4 rounded-2xl bg-[#10B981] text-[#051B14] font-bold text-xs flex items-center gap-1"
            >
              <Plus className="w-4 h-4" /> Salva
            </button>
          </div>
          <div className="grid grid-cols-2 gap-2">
            {roster.map((f) => (
              <div key={f.id} className="card-glass rounded-2xl px-3 py-2.5 flex items-center gap-2">
                <InitialsAvatar name={f.name} size="sm" />
                <span className="text-xs font-bold flex-1 truncate">{f.name}</span>
                <button onClick={() => removeFriend(f.id)} className="text-[#62756F] hover:text-[#EF4444]">
                  <Trash2 className="w-3.5 h-3.5" />
                </button>
              </div>
            ))}
          </div>
        </div>
      )}

      {subTab === 'history' && (
        <div className="space-y-2.5">
          {history.length === 0 ? (
            <div className="card-glass rounded-2xl p-6 text-center text-xs text-[#94A8A1]">
              Lo storico è ancora vuoto.
            </div>
          ) : (
            history.map((h) => (
              <div key={h.id} className="card-glass rounded-2xl p-3.5 space-y-2">
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <div className="flex items-center gap-2">
                      <span className="text-sm font-bold">{h.title}</span>
                      <Pill tone={h.type === 'tournament' ? 'emerald' : 'gold'}>
                        {h.type === 'tournament' ? 'Torneo' : 'Cash'}
                      </Pill>
                    </div>
                    <div className="text-[11px] text-[#94A8A1] mt-0.5 tabular-nums">
                      {new Date(h.date).toLocaleDateString('it-IT')} · {h.playerCount} giocatori · Pot{' '}
                      {formatMoney(h.totalPot, h.currency)}
                    </div>
                  </div>
                  <div className="flex gap-1">
                    <button
                      onClick={async () => {
                        const ok = await copyText(h.summaryText);
                        if (ok) onToast('Riepilogo copiato!');
                      }}
                      className="p-2 rounded-xl bg-white/[0.06] text-[#34D399]"
                    >
                      <Share2 className="w-3.5 h-3.5" />
                    </button>
                    <button
                      onClick={() => deleteHistoryEntry(h.id)}
                      className="p-2 rounded-xl bg-white/[0.06] text-[#62756F] hover:text-[#EF4444]"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </div>
                <div className="flex flex-wrap gap-1.5">
                  {h.results.slice(0, 3).map((r) => (
                    <Pill key={r.name} tone={r.place === 1 ? 'gold' : 'neutral'}>
                      {r.place}° {r.name} ({r.net > 0 ? '+' : ''}
                      {formatMoney(r.net, h.currency)})
                    </Pill>
                  ))}
                </div>
              </div>
            ))
          )}
        </div>
      )}

      {subTab === 'settings' && (
        <div className="space-y-3">
          <div className="card-glass rounded-2xl p-4 space-y-3">
            <div className="flex items-center justify-between">
              <span className="text-xs font-semibold">Lingua</span>
              <select
                value={settings.language}
                onChange={(e) => updateSettings({ language: e.target.value as Language })}
                className="bg-black/30 border border-white/10 rounded-xl px-3 py-1.5 text-xs font-bold"
              >
                <option value="it">Italiano</option>
                <option value="en">English</option>
              </select>
            </div>
            <div className="flex items-center justify-between">
              <span className="text-xs font-semibold">Valuta</span>
              <select
                value={settings.currency}
                onChange={(e) => updateSettings({ currency: e.target.value as Currency })}
                className="bg-black/30 border border-white/10 rounded-xl px-3 py-1.5 text-xs font-bold"
              >
                <option value="€">EUR (€)</option>
                <option value="$">USD ($)</option>
                <option value="£">GBP (£)</option>
                <option value="CHF">CHF</option>
              </select>
            </div>
            <div className="flex items-center justify-between">
              <span className="text-xs font-semibold">Arrotondamento premi</span>
              <select
                value={settings.roundingStep}
                onChange={(e) => updateSettings({ roundingStep: Number(e.target.value) })}
                className="bg-black/30 border border-white/10 rounded-xl px-3 py-1.5 text-xs font-bold"
              >
                <option value={1}>Esatto (1{settings.currency})</option>
                <option value={5}>Multipli di 5{settings.currency}</option>
                <option value={10}>Multipli di 10{settings.currency}</option>
              </select>
            </div>
          </div>

          <div className="card-glass rounded-2xl p-4 space-y-3">
            <label className="flex items-center justify-between">
              <span className="text-xs font-semibold">Suoni & Campanello cambio livello</span>
              <input
                type="checkbox"
                checked={settings.soundEnabled}
                onChange={(e) => updateSettings({ soundEnabled: e.target.checked })}
                className="accent-[#10B981] w-5 h-5"
              />
            </label>
            <label className="flex items-center justify-between">
              <span className="text-xs font-semibold">Voce italiana cambio bui</span>
              <input
                type="checkbox"
                checked={settings.voiceEnabled}
                onChange={(e) => updateSettings({ voiceEnabled: e.target.checked })}
                className="accent-[#10B981] w-5 h-5"
              />
            </label>
            <label className="flex items-center justify-between">
              <span className="text-xs font-semibold">Mantieni schermo acceso (Wake Lock)</span>
              <input
                type="checkbox"
                checked={settings.wakeLockEnabled}
                onChange={(e) => updateSettings({ wakeLockEnabled: e.target.checked })}
                className="accent-[#10B981] w-5 h-5"
              />
            </label>
            <button
              onClick={() => {
                playLevelUpBell();
                if (settings.voiceEnabled) speakAnnouncement('Livello 3! Bui cento, duecento, ante duecento.', 'it');
                onToast('Test audio inviato');
              }}
              className="w-full py-2.5 rounded-xl bg-white/[0.06] text-xs font-bold flex items-center justify-center gap-1.5"
            >
              <Volume2 className="w-4 h-4 text-[#10B981]" /> Testa Audio
            </button>
          </div>

          <div className="card-glass rounded-2xl p-4 space-y-2.5">
            <div className="text-xs font-bold flex items-center gap-2">
              <Smartphone className="w-4 h-4 text-[#E8BE67]" /> Installa su iPhone & Android (Offline)
            </div>
            <p className="text-[11px] text-[#94A8A1] leading-relaxed">
              <b>iPhone (Safari):</b> tocca <i>Condividi</i> → <i>Aggiungi alla schermata Home</i>.
              <br />
              <b>Android (Chrome):</b> tocca il menu <i>⋮</i> → <i>Installa app / Aggiungi a Home</i>.
              <br />
              Una volta aperta la prima volta, funziona anche senza internet!
            </p>
          </div>

          <div className="grid grid-cols-2 gap-2.5">
            <button
              onClick={handleDownloadBackup}
              className="py-3 rounded-2xl bg-[#182320] border border-white/10 text-xs font-bold flex items-center justify-center gap-1.5"
            >
              <Download className="w-4 h-4 text-[#10B981]" /> Esporta JSON
            </button>
            <button
              onClick={() => fileRef.current?.click()}
              className="py-3 rounded-2xl bg-[#182320] border border-white/10 text-xs font-bold flex items-center justify-center gap-1.5"
            >
              <Upload className="w-4 h-4 text-[#E8BE67]" /> Importa JSON
            </button>
            <input
              ref={fileRef}
              type="file"
              accept="application/json"
              className="hidden"
              onChange={(e) => handleImportFile(e.target.files?.[0])}
            />
          </div>
        </div>
      )}
    </div>
  );
};
