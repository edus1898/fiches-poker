import React, { useEffect, useRef, useState } from 'react';
import { Timer, Users, LayoutGrid, Coins, Trophy, Undo2, Monitor, QrCode } from 'lucide-react';
import {
  acquireWakeLock,
  playBreakChime,
  playCountdownTick,
  playLevelUpBell,
  playWarningBeep,
  releaseWakeLock,
  speakAnnouncement,
  unlockAudio,
  vibrate,
} from './engine/audio';
import { getPlayableLevelNumber, getRemainingMs } from './engine/blinds';
import { computeBalanceRecommendation } from './engine/seating';
import { buildCashWhatsAppSummary, buildTournamentWhatsAppSummary } from './engine/share';
import {
  fetchLiveState,
  normalizeRoomCode,
  probeLiveServer,
  pushCloudRoomState,
  pushLiveState,
  subscribeCloudRoom,
  subscribeLiveEvents,
  type LiveServerInfo,
} from './engine/liveSync';
import { usePokerStore } from './store/usePokerStore';
import { t } from './i18n';
import { TimerView } from './views/TimerView';
import { PlayersView } from './views/PlayersView';
import { TablesView } from './views/TablesView';
import { ChipsView } from './views/ChipsView';
import { LeagueView } from './views/LeagueView';
import { TvDisplayView } from './views/TvDisplayView';
import { SpectatorView } from './views/SpectatorView';
import { StructureSheet } from './components/StructureSheet';
import { NewMatchSheet } from './components/NewMatchSheet';
import { TournamentEditSheet } from './components/TournamentEditSheet';
import { QrModal } from './components/QrModal';
import { CopyToast, copyText } from './components/ui';
import type { LiveSyncPayload, MainTab } from './engine/types';

function getUrlViewParam(): 'host' | 'tv' | 'live' {
  if (typeof window === 'undefined') return 'host';
  const v = new URLSearchParams(window.location.search).get('view');
  if (v === 'tv') return 'tv';
  if (v === 'live') return 'live';
  return 'host';
}

function getUrlRoomParam(): string {
  if (typeof window === 'undefined') return '';
  return normalizeRoomCode(new URLSearchParams(window.location.search).get('room') ?? '');
}

export default function App() {
  const viewParam = getUrlViewParam();
  const [joinedRoomCode, setJoinedRoomCode] = useState<string>(() => getUrlRoomParam());

  const mode = usePokerStore((s) => s.mode);
  const tournament = usePokerStore((s) => s.tournament);
  const cashGame = usePokerStore((s) => s.cashGame);
  const undoStack = usePokerStore((s) => s.undoStack);
  const blindPresets = usePokerStore((s) => s.blindPresets);
  const roster = usePokerStore((s) => s.roster);
  const settings = usePokerStore((s) => s.settings);
  const cloudRoom = usePokerStore((s) => s.cloudRoom);

  const setMode = usePokerStore((s) => s.setMode);
  const setCloudRoomActive = usePokerStore((s) => s.setCloudRoomActive);
  const regenerateCloudRoom = usePokerStore((s) => s.regenerateCloudRoom);
  const undoTournament = usePokerStore((s) => s.undoTournament);
  const toggleClock = usePokerStore((s) => s.toggleClock);
  const nextLevel = usePokerStore((s) => s.nextLevel);
  const prevLevel = usePokerStore((s) => s.prevLevel);
  const updateTournamentConfig = usePokerStore((s) => s.updateTournamentConfig);
  const setTournamentLevels = usePokerStore((s) => s.setTournamentLevels);
  const setClockLevel = usePokerStore((s) => s.setClockLevel);
  const saveCustomPreset = usePokerStore((s) => s.saveCustomPreset);
  const deleteCustomPreset = usePokerStore((s) => s.deleteCustomPreset);
  const startNewTournament = usePokerStore((s) => s.startNewTournament);
  const startNewCashGame = usePokerStore((s) => s.startNewCashGame);
  const archiveCurrentTournament = usePokerStore((s) => s.archiveCurrentTournament);
  const archiveCurrentCashGame = usePokerStore((s) => s.archiveCurrentCashGame);
  const getLivePayload = usePokerStore((s) => s.getLivePayload);

  const [activeTab, setActiveTab] = useState<MainTab>('timer');
  const [tvOverlay, setTvOverlay] = useState(false);
  const [structureOpen, setStructureOpen] = useState(false);
  const [editOpen, setEditOpen] = useState(false);
  const [newMatchOpen, setNewMatchOpen] = useState(false);
  const [qrOpen, setQrOpen] = useState(false);
  const [toast, setToast] = useState<string | null>(null);
  const [now, setNow] = useState(() => Date.now());

  // Live sync state (Cloudflare Durable Objects OR local Wi-Fi LAN)
  const [serverInfo, setServerInfo] = useState<LiveServerInfo | null>(null);
  const [remotePayload, setRemotePayload] = useState<LiveSyncPayload | null>(null);
  const [liveConnected, setLiveConnected] = useState(false);
  const [viewerCount, setViewerCount] = useState(0);
  const [cloudSyncOk, setCloudSyncOk] = useState(false);

  const lastWarnKeyRef = useRef<string>('');
  const lastTickSecRef = useRef<number>(-1);
  const lastAdvanceKeyRef = useRef<string>('');

  const strings = t(settings.language);

  const showToast = (msg: string) => {
    setToast(msg);
  };

  useEffect(() => {
    if (!toast) return;
    const id = setTimeout(() => setToast(null), 2200);
    return () => clearTimeout(id);
  }, [toast]);

  // Global lightweight ticker (250ms while clock is running, 1000ms idle)
  useEffect(() => {
    const isActiveClock =
      viewParam !== 'host' || tournament.clock.isRunning || Boolean(cashGame.startedAt);
    const id = setInterval(() => setNow(Date.now()), isActiveClock ? 250 : 1000);
    return () => clearInterval(id);
  }, [viewParam, tournament.clock.isRunning, cashGame.startedAt]);

  // Unlock Web Audio on first touch
  useEffect(() => {
    const handler = () => unlockAudio();
    window.addEventListener('pointerdown', handler, { once: true });
    return () => window.removeEventListener('pointerdown', handler);
  }, []);

  // Screen Wake Lock
  useEffect(() => {
    if (viewParam === 'host' && !settings.wakeLockEnabled) {
      releaseWakeLock();
      return;
    }
    const shouldLock =
      viewParam === 'tv' ||
      tvOverlay ||
      (settings.wakeLockEnabled && tournament.clock.isRunning);

    if (shouldLock) {
      acquireWakeLock();
    } else {
      releaseWakeLock();
    }

    const onVis = () => {
      if (document.visibilityState === 'visible' && shouldLock) {
        acquireWakeLock();
      }
    };
    document.addEventListener('visibilitychange', onVis);
    return () => {
      document.removeEventListener('visibilitychange', onVis);
    };
  }, [viewParam, tvOverlay, settings.wakeLockEnabled, tournament.clock.isRunning]);

  // Clock warning, countdown ticks, and automatic level advance (HOST ONLY)
  useEffect(() => {
    if (viewParam !== 'host') return;
    if (mode !== 'tournament' || !tournament.clock.isRunning) return;

    const remainingMs = getRemainingMs(tournament.clock, now);
    const remSec = Math.ceil(remainingMs / 1000);
    const levelKey = `${tournament.id}-${tournament.clock.levelIndex}`;

    // Re-arm guards if host reset or added time to the current level
    if (remainingMs > 1000 && lastAdvanceKeyRef.current === levelKey) {
      lastAdvanceKeyRef.current = '';
    }
    if (remSec > settings.warningSeconds + 1 && lastWarnKeyRef.current === levelKey) {
      lastWarnKeyRef.current = '';
    }
    if (remSec > 6 && lastTickSecRef.current !== -1) {
      lastTickSecRef.current = -1;
    }

    // 1-minute warning
    if (
      settings.warningSeconds > 0 &&
      remSec === settings.warningSeconds &&
      lastWarnKeyRef.current !== levelKey
    ) {
      lastWarnKeyRef.current = levelKey;
      if (settings.soundEnabled) playWarningBeep();
      vibrate([120, 80, 120]);
    }

    // Final 5-second ticks
    if (settings.countdownTicks && remSec > 0 && remSec <= 5 && remSec !== lastTickSecRef.current) {
      lastTickSecRef.current = remSec;
      if (settings.soundEnabled) playCountdownTick();
    }

    // Advance when time hits 0
    if (remainingMs <= 0 && lastAdvanceKeyRef.current !== levelKey) {
      lastAdvanceKeyRef.current = levelKey;
      const nextIdx = tournament.clock.levelIndex + 1;
      if (nextIdx < tournament.levels.length) {
        const nextLvl = tournament.levels[nextIdx];
        nextLevel(true);
        if (settings.soundEnabled) {
          if (nextLvl.isBreak) playBreakChime();
          else playLevelUpBell();
        }
        vibrate([200, 100, 200]);
        if (settings.voiceEnabled) {
          if (nextLvl.isBreak) {
            speakAnnouncement(
              nextLvl.colorUpChip
                ? `Pausa! Ricordate il color-up delle fiches da ${nextLvl.colorUpChip}.`
                : 'Pausa! Buon relax.',
              settings.language,
            );
          } else {
            const pNum = getPlayableLevelNumber(tournament.levels, nextIdx);
            const msg =
              settings.language === 'it'
                ? `Livello ${pNum}! Bui ${nextLvl.sb}, ${nextLvl.bb}${nextLvl.ante > 0 ? `, ante ${nextLvl.ante}` : ''}.`
                : `Level ${pNum}! Blinds ${nextLvl.sb}, ${nextLvl.bb}${nextLvl.ante > 0 ? `, ante ${nextLvl.ante}` : ''}.`;
            speakAnnouncement(msg, settings.language);
          }
        }
      } else {
        // End of last level
        if (settings.soundEnabled) playLevelUpBell();
        usePokerStore.getState().pauseClock();
      }
    }
  }, [now, viewParam, mode, tournament, settings, nextLevel]);

  // Probe optional backend (Cloudflare Worker OR local Wi-Fi server)
  useEffect(() => {
    let active = true;
    probeLiveServer().then((info) => {
      if (!active || !info) return;
      setServerInfo(info);
      if ((viewParam === 'live' || viewParam === 'tv') && !info.cloud) {
        fetchLiveState().then((data) => {
          if (active && data) setRemotePayload(data);
        });
      }
    });
    return () => {
      active = false;
    };
  }, [viewParam]);

  // Host pushes live state changes automatically (Cloud room OR legacy LAN server)
  useEffect(() => {
    if (viewParam !== 'host' || !serverInfo) return;
    if (serverInfo.cloud) {
      if (!cloudRoom.active) return;
      const timer = setTimeout(() => {
        pushCloudRoomState(cloudRoom.code, cloudRoom.hostToken, getLivePayload()).then((res) => {
          if (res.conflict) {
            setCloudSyncOk(false);
            regenerateCloudRoom();
            showToast('Codice già in uso: rigenerato nuovo codice');
            return;
          }
          setCloudSyncOk(res.ok);
          if (typeof res.viewers === 'number') setViewerCount(res.viewers);
        });
      }, 150);
      return () => clearTimeout(timer);
    }

    const timer = setTimeout(() => {
      pushLiveState(getLivePayload());
    }, 150);
    return () => clearTimeout(timer);
  }, [
    viewParam,
    serverInfo,
    cloudRoom.active,
    cloudRoom.code,
    cloudRoom.hostToken,
    mode,
    tournament,
    cashGame,
    settings.currency,
    settings.language,
    settings.roundingStep,
    getLivePayload,
    regenerateCloudRoom,
  ]);

  // Spectator & TV subscribe via WebSocket (Cloudflare) or SSE (legacy LAN)
  useEffect(() => {
    if ((viewParam !== 'live' && viewParam !== 'tv') || !serverInfo) return;
    if (serverInfo.cloud) {
      if (!joinedRoomCode) return;
      return subscribeCloudRoom(
        joinedRoomCode,
        (payload) => setRemotePayload(payload),
        (connected) => setLiveConnected(connected),
        (count) => setViewerCount(count),
      );
    }
    return subscribeLiveEvents(
      (payload) => setRemotePayload(payload),
      (connected) => setLiveConnected(connected),
    );
  }, [viewParam, serverInfo, joinedRoomCode]);

  const handleSubmitRoomCode = (code: string) => {
    const clean = normalizeRoomCode(code);
    if (clean.length < 4) return;
    setJoinedRoomCode(clean);
    if (typeof window !== 'undefined') {
      const nextUrl = new URL(window.location.href);
      nextUrl.searchParams.set('room', clean);
      window.history.replaceState({}, '', nextUrl.toString());
    }
  };

  // ---------------- Dedicated Spectator View ----------------
  if (viewParam === 'live') {
    const needsRoom = Boolean(serverInfo?.cloud && !joinedRoomCode);
    const payload = serverInfo?.cloud ? remotePayload : remotePayload ?? getLivePayload();
    return (
      <SpectatorView
        payload={payload}
        connected={liveConnected || !serverInfo}
        now={now}
        roomCode={joinedRoomCode || undefined}
        needsRoomCode={needsRoom}
        onSubmitRoomCode={handleSubmitRoomCode}
      />
    );
  }

  // ---------------- Dedicated TV View (URL ?view=tv) ----------------
  if (viewParam === 'tv') {
    const needsRoom = Boolean(serverInfo?.cloud && !joinedRoomCode);
    const activeMode = remotePayload?.mode ?? mode;
    const activeTournament = remotePayload?.tournament ?? tournament;
    const activeCash = remotePayload?.cashGame ?? cashGame;
    const activeCurrency = remotePayload?.currency ?? settings.currency;
    const activeRounding = remotePayload?.roundingStep ?? settings.roundingStep;
    return (
      <TvDisplayView
        mode={activeMode}
        tournament={activeTournament}
        cashGame={activeCash}
        currency={activeCurrency}
        roundingStep={activeRounding}
        now={now}
        roomCode={joinedRoomCode || undefined}
        connected={serverInfo?.cloud ? liveConnected : undefined}
        needsRoomCode={needsRoom}
        onSubmitRoomCode={handleSubmitRoomCode}
      />
    );
  }

  const needsBalance =
    mode === 'tournament' &&
    Boolean(
      computeBalanceRecommendation(
        tournament.tables,
        tournament.players,
        tournament.config.maxSeatsPerTable,
      ),
    );
  const unpaidCount =
    mode === 'tournament' ? tournament.players.filter((p) => !p.paid).length : 0;

  const navItems: Array<{
    id: MainTab;
    label: string;
    icon: React.ComponentType<{ className?: string }>;
    badgeDot?: boolean;
    badgeCount?: number;
  }> = [
    { id: 'timer', label: strings.tabs.timer, icon: Timer },
    { id: 'players', label: strings.tabs.players, icon: Users, badgeCount: unpaidCount },
    { id: 'tables', label: strings.tabs.tables, icon: LayoutGrid, badgeDot: needsBalance },
    { id: 'chips', label: strings.tabs.chips, icon: Coins },
    { id: 'league', label: strings.tabs.league, icon: Trophy },
  ];

  return (
    <div className="min-h-screen felt-bg text-[#F4F7F5] flex flex-col">
      <CopyToast message={toast} />

      {/* Top App Bar */}
      <header className="sticky top-0 z-30 safe-top px-4 pb-2.5 bg-[#090D0C]/85 backdrop-blur-md border-b border-white/[0.05]">
        <div className="max-w-lg mx-auto flex items-center gap-2">
          <div className="flex items-center gap-2 min-w-0">
            <img src={`${import.meta.env.BASE_URL}icon.svg`} alt="Fiches" className="w-7 h-7 rounded-lg shrink-0" />
            <div className="flex p-0.5 rounded-full bg-[#182320] border border-white/[0.07]">
              <button
                onClick={() => setMode('tournament')}
                className={`px-2.5 py-1 rounded-full text-[11px] font-bold transition ${
                  mode === 'tournament' ? 'bg-[#10B981] text-[#051B14]' : 'text-[#94A8A1]'
                }`}
              >
                {strings.tournament}
              </button>
              <button
                onClick={() => setMode('cash')}
                className={`px-2.5 py-1 rounded-full text-[11px] font-bold transition ${
                  mode === 'cash' ? 'bg-[#E8BE67] text-[#1D1606]' : 'text-[#94A8A1]'
                }`}
              >
                {strings.cash}
              </button>
            </div>
          </div>

          <div className="ml-auto flex items-center gap-1.5">
            {mode === 'tournament' && undoStack.length > 0 && (
              <button
                onClick={() => {
                  undoTournament();
                  showToast('Ultima azione annullata');
                }}
                aria-label={strings.undo}
                className="p-2 rounded-xl bg-white/[0.07] text-[#E8BE67] active:scale-95 transition"
              >
                <Undo2 className="w-4 h-4" />
              </button>
            )}
            <button
              onClick={() => setTvOverlay(true)}
              aria-label="Apri display TV"
              className="p-2 rounded-xl bg-white/[0.07] text-[#D1DFDA] active:scale-95 transition"
            >
              <Monitor className="w-4 h-4" />
            </button>
            <button
              onClick={() => setQrOpen(true)}
              aria-label="Condividi QR Live"
              className={`relative p-2 rounded-xl border active:scale-95 transition ${
                serverInfo && (!serverInfo.cloud || cloudRoom.active)
                  ? 'bg-[#10B981]/20 border-[#10B981]/40 text-[#34D399]'
                  : 'bg-white/[0.07] border-transparent text-[#D1DFDA]'
              }`}
            >
              <QrCode className="w-4 h-4" />
              {serverInfo?.cloud && cloudRoom.active && (
                <span className="absolute -top-0.5 -right-0.5 w-2.5 h-2.5 rounded-full bg-[#34D399] ring-2 ring-[#090D0C]" />
              )}
            </button>
          </div>
        </div>
      </header>

      {/* Main Content */}
      <main className="flex-1 pt-2">
        {activeTab === 'timer' && (
          <TimerView
            now={now}
            onOpenStructure={() => setStructureOpen(true)}
            onOpenEditTournament={() => setEditOpen(true)}
            onOpenNewMatch={() => setNewMatchOpen(true)}
            onNavigateTables={() => setActiveTab('tables')}
            onNavigatePlayers={() => setActiveTab('players')}
            onToast={showToast}
          />
        )}
        {activeTab === 'players' && <PlayersView onToast={showToast} />}
        {activeTab === 'tables' && <TablesView onToast={showToast} />}
        {activeTab === 'chips' && <ChipsView onToast={showToast} />}
        {activeTab === 'league' && <LeagueView onToast={showToast} />}
      </main>

      {/* Bottom Navigation */}
      <nav className="fixed bottom-0 inset-x-0 z-30 bg-[#0B1210]/92 backdrop-blur-lg border-t border-white/[0.08] safe-bottom">
        <div className="max-w-lg mx-auto grid grid-cols-5 px-1 pt-1.5 pb-1">
          {navItems.map((item) => {
            const Icon = item.icon;
            const active = activeTab === item.id;
            return (
              <button
                key={item.id}
                onClick={() => setActiveTab(item.id)}
                className={`relative flex flex-col items-center gap-0.5 py-1.5 rounded-xl transition active:scale-95 ${
                  active ? 'text-[#34D399]' : 'text-[#6E827B]'
                }`}
              >
                <div className="relative">
                  <Icon className={`w-5 h-5 ${active ? 'stroke-[2.4]' : 'stroke-[1.9]'}`} />
                  {item.badgeDot && (
                    <span className="absolute -top-0.5 -right-1 w-2.5 h-2.5 rounded-full bg-[#F59E0B] ring-2 ring-[#0B1210]" />
                  )}
                  {!item.badgeDot && item.badgeCount !== undefined && item.badgeCount > 0 && (
                    <span className="absolute -top-1.5 -right-2.5 min-w-[16px] h-4 px-1 rounded-full bg-[#EF4444] text-[9px] font-extrabold text-white flex items-center justify-center tabular-nums">
                      {item.badgeCount}
                    </span>
                  )}
                </div>
                <span className={`text-[10px] font-bold tracking-wide ${active ? 'text-[#34D399]' : ''}`}>
                  {item.label}
                </span>
              </button>
            );
          })}
        </div>
      </nav>

      {/* Modals & Overlays */}
      {tvOverlay && (
        <TvDisplayView
          mode={mode}
          tournament={tournament}
          cashGame={cashGame}
          currency={settings.currency}
          roundingStep={settings.roundingStep}
          now={now}
          onExit={() => setTvOverlay(false)}
          onToggleClock={toggleClock}
          onPrevLevel={prevLevel}
          onNextLevel={() => nextLevel()}
        />
      )}

      <StructureSheet
        open={structureOpen}
        onClose={() => setStructureOpen(false)}
        levels={tournament.levels}
        currentLevelIndex={tournament.clock.levelIndex}
        presets={blindPresets}
        startingStack={tournament.config.startingStack}
        anteType={tournament.config.anteType}
        onApplyLevels={(levels, presetId) => setTournamentLevels(levels, presetId)}
        onJumpToLevel={(idx) => setClockLevel(idx)}
        onSavePreset={saveCustomPreset}
        onDeletePreset={deleteCustomPreset}
        onToast={showToast}
      />

      <TournamentEditSheet
        open={editOpen}
        onClose={() => setEditOpen(false)}
        config={tournament.config}
        currency={settings.currency}
        onSave={updateTournamentConfig}
        onToast={showToast}
      />

      <NewMatchSheet
        open={newMatchOpen}
        onClose={() => setNewMatchOpen(false)}
        mode={mode}
        currency={settings.currency}
        presets={blindPresets}
        roster={roster}
        currentConfig={tournament.config}
        currentTournament={tournament}
        currentCashGame={cashGame}
        onArchivePrevious={() => {
          if (mode === 'tournament') archiveCurrentTournament();
          else archiveCurrentCashGame();
        }}
        onCreateTournament={({ config, preset, playerNames, autoDrawSeats }) => {
          startNewTournament({
            config,
            levels: preset.levels,
            presetId: preset.id,
            playerNames,
            autoDrawSeats,
          });
          setActiveTab('timer');
          showToast('Nuovo torneo creato!');
        }}
        onCreateCashGame={(opts) => {
          startNewCashGame(opts);
          setActiveTab('timer');
          showToast('Nuova sessione Cash creata!');
        }}
      />

      <QrModal
        open={qrOpen}
        onClose={() => setQrOpen(false)}
        serverInfo={serverInfo}
        cloudRoom={cloudRoom}
        viewerCount={viewerCount}
        cloudSyncOk={cloudSyncOk}
        onToggleCloudRoom={(active) => {
          setCloudRoomActive(active);
          showToast(active ? `Stanza ${cloudRoom.code} attiva!` : 'Live sync disattivato');
        }}
        onRegenerateCloudRoom={() => {
          regenerateCloudRoom();
          setCloudSyncOk(false);
          setViewerCount(0);
        }}
        onToast={showToast}
        onEnterTvMode={() => setTvOverlay(true)}
        onCopySummary={async () => {
          const text =
            mode === 'tournament'
              ? buildTournamentWhatsAppSummary(tournament, settings.currency, settings.roundingStep)
              : buildCashWhatsAppSummary(cashGame, settings.currency);
          const ok = await copyText(text);
          if (ok) showToast('Riepilogo copiato per WhatsApp!');
        }}
      />
    </div>
  );
}
