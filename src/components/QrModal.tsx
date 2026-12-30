import React, { useEffect, useState } from 'react';
import QRCode from 'qrcode';
import { Monitor, Smartphone, Wifi, WifiOff, Copy, Terminal, Share2, RefreshCw, Users, Cloud } from 'lucide-react';
import { BottomSheet, copyText } from './ui';
import type { LiveServerInfo } from '../engine/liveSync';
import type { CloudRoomConfig } from '../engine/types';

interface QrModalProps {
  open: boolean;
  onClose: () => void;
  serverInfo: LiveServerInfo | null;
  cloudRoom: CloudRoomConfig;
  viewerCount: number;
  cloudSyncOk: boolean;
  onToggleCloudRoom: (active: boolean) => void;
  onRegenerateCloudRoom: () => void;
  onToast: (msg: string) => void;
  onEnterTvMode: () => void;
  onCopySummary: () => void;
}

export const QrModal: React.FC<QrModalProps> = ({
  open,
  onClose,
  serverInfo,
  cloudRoom,
  viewerCount,
  cloudSyncOk,
  onToggleCloudRoom,
  onRegenerateCloudRoom,
  onToast,
  onEnterTvMode,
  onCopySummary,
}) => {
  const [target, setTarget] = useState<'live' | 'tv'>('live');
  const [svgMarkup, setSvgMarkup] = useState<string>('');
  const [selectedUrlIdx, setSelectedUrlIdx] = useState(0);

  const isCloud = Boolean(serverInfo?.cloud);
  const isLan = Boolean(serverInfo && !serverInfo.cloud);
  const rootUrl =
    typeof window !== 'undefined'
      ? `${window.location.origin}${import.meta.env.BASE_URL}`
      : '';
  const lanBaseUrl = isLan ? serverInfo?.urls?.[selectedUrlIdx] ?? '' : '';

  const fullUrl = isCloud
    ? `${window.location.origin}/?view=${target}&room=${cloudRoom.code}`
    : isLan
      ? `${lanBaseUrl}/?view=${target}`
      : rootUrl;

  const friendsUrl = isCloud
    ? `${window.location.origin}/?view=live&room=${cloudRoom.code}`
    : fullUrl;

  useEffect(() => {
    if (!open || !fullUrl) return;
    if (isCloud && !cloudRoom.active) {
      setSvgMarkup('');
      return;
    }
    let cancelled = false;
    QRCode.toString(fullUrl, {
      type: 'svg',
      margin: 2,
      color: { dark: '#090D0C', light: '#F4F7F5' },
    })
      .then((svg) => {
        if (!cancelled) setSvgMarkup(svg);
      })
      .catch(() => {
        if (!cancelled) setSvgMarkup('');
      });
    return () => {
      cancelled = true;
    };
  }, [open, fullUrl, isCloud, cloudRoom.active]);

  return (
    <BottomSheet
      open={open}
      onClose={onClose}
      title={isCloud ? 'Stanza Live Cloud' : isLan ? 'Condivisione Live & TV' : 'Condividi & Display TV'}
      subtitle={
        isCloud
          ? cloudRoom.active
            ? `Codice ${cloudRoom.code} · Sync 24/7 attivo`
            : 'Attiva per condividere con telefoni e TV'
          : isLan
            ? 'Server Wi-Fi locale attivo'
            : 'App standalone offline'
      }
    >
      <div className="space-y-4">
        {/* ---------------- CLOUD MODE (CLOUDFLARE) ---------------- */}
        {isCloud && (
          <>
            <div
              className={`rounded-2xl p-4 border space-y-3 ${
                cloudRoom.active
                  ? 'bg-[#10B981]/10 border-[#10B981]/35'
                  : 'bg-[#182320] border-white/[0.08]'
              }`}
            >
              <div className="flex items-center justify-between gap-3">
                <div className="flex items-center gap-2.5 min-w-0">
                  <div
                    className={`w-9 h-9 rounded-xl flex items-center justify-center shrink-0 ${
                      cloudRoom.active ? 'bg-[#10B981] text-[#051B14]' : 'bg-white/[0.07] text-[#94A8A1]'
                    }`}
                  >
                    <Cloud className="w-5 h-5" />
                  </div>
                  <div className="min-w-0">
                    <div className="text-sm font-bold text-[#F4F7F5] leading-tight">
                      {cloudRoom.active ? 'Live Sync Attivo' : 'Sincronizzazione Spenta'}
                    </div>
                    <div className="text-[11px] text-[#94A8A1] mt-0.5 flex items-center gap-1.5">
                      {cloudRoom.active ? (
                        <>
                          <span className={cloudSyncOk ? 'text-[#34D399]' : 'text-[#FBBF24]'}>
                            {cloudSyncOk ? '● Online' : '● Connessione...'}
                          </span>
                          <span>·</span>
                          <span className="inline-flex items-center gap-1 tabular-nums">
                            <Users className="w-3 h-3" /> {viewerCount} collegat{viewerCount === 1 ? 'o' : 'i'}
                          </span>
                        </>
                      ) : (
                        'Funziona su Wi-Fi e 4G/5G senza Mac'
                      )}
                    </div>
                  </div>
                </div>
                <button
                  onClick={() => onToggleCloudRoom(!cloudRoom.active)}
                  className={`px-3.5 py-2 rounded-xl text-xs font-extrabold shrink-0 active:scale-95 transition ${
                    cloudRoom.active
                      ? 'bg-white/10 text-[#F4F7F5]'
                      : 'bg-[#10B981] text-[#051B14]'
                  }`}
                >
                  {cloudRoom.active ? 'Disattiva' : 'Attiva'}
                </button>
              </div>

              {cloudRoom.active && (
                <div className="flex items-center justify-between bg-black/30 rounded-xl px-3.5 py-2.5 border border-white/[0.06]">
                  <div>
                    <div className="text-[10px] uppercase tracking-wider text-[#94A8A1] font-semibold">
                      Codice Stanza
                    </div>
                    <div className="text-2xl font-black tracking-[0.22em] text-[#F7DC94] tabular-nums leading-tight">
                      {cloudRoom.code}
                    </div>
                  </div>
                  <button
                    onClick={() => {
                      onRegenerateCloudRoom();
                      onToast('Nuovo codice stanza generato!');
                    }}
                    className="px-3 py-1.5 rounded-xl bg-white/[0.07] text-[11px] font-bold text-[#D1DFDA] flex items-center gap-1.5 active:scale-95 transition"
                  >
                    <RefreshCw className="w-3.5 h-3.5" /> Nuovo
                  </button>
                </div>
              )}
            </div>

            {cloudRoom.active && (
              <>
                <div className="grid grid-cols-2 gap-2 p-1 rounded-2xl bg-[#182320]">
                  <button
                    onClick={() => setTarget('live')}
                    className={`flex items-center justify-center gap-2 py-2.5 rounded-xl text-xs font-bold transition ${
                      target === 'live' ? 'bg-[#10B981] text-[#051B14]' : 'text-[#94A8A1]'
                    }`}
                  >
                    <Smartphone className="w-4 h-4" />
                    Schermo Amici
                  </button>
                  <button
                    onClick={() => setTarget('tv')}
                    className={`flex items-center justify-center gap-2 py-2.5 rounded-xl text-xs font-bold transition ${
                      target === 'tv' ? 'bg-[#E8BE67] text-[#1D1606]' : 'text-[#94A8A1]'
                    }`}
                  >
                    <Monitor className="w-4 h-4" />
                    Display TV
                  </button>
                </div>

                {svgMarkup && (
                  <div className="flex flex-col items-center gap-3 py-1">
                    <div
                      className="w-48 h-48 p-2.5 rounded-2xl bg-[#F4F7F5] shadow-xl [&>svg]:w-full [&>svg]:h-full"
                      dangerouslySetInnerHTML={{ __html: svgMarkup }}
                    />
                    <button
                      onClick={async () => {
                        const ok = await copyText(fullUrl);
                        if (ok) onToast('Link copiato!');
                      }}
                      className="flex items-center gap-2 px-3.5 py-2 rounded-xl bg-white/[0.06] text-xs font-medium text-[#D1DFDA] active:scale-95 transition max-w-full"
                    >
                      <Copy className="w-3.5 h-3.5 shrink-0" />
                      <span className="truncate">{fullUrl}</span>
                    </button>
                  </div>
                )}

                <button
                  onClick={async () => {
                    const text = `🃏 Segui la partita live su Fiches!\nCodice stanza: *${cloudRoom.code}*\n${friendsUrl}`;
                    const ok = await copyText(text);
                    if (ok) onToast('Link stanza copiato per WhatsApp!');
                  }}
                  className="w-full py-3 rounded-2xl bg-[#10B981] text-[#051B14] font-bold text-xs flex items-center justify-center gap-2 active:scale-[0.98] transition"
                >
                  <Share2 className="w-4 h-4" />
                  Copia Invito WhatsApp (Amici)
                </button>
              </>
            )}
          </>
        )}

        {/* ---------------- LOCAL LAN OR OFFLINE ---------------- */}
        {!isCloud && (
          <>
            <div
              className={`flex items-center gap-3 p-3.5 rounded-2xl border ${
                isLan
                  ? 'bg-[#10B981]/10 border-[#10B981]/30 text-[#34D399]'
                  : 'bg-[#E8BE67]/10 border-[#E8BE67]/25 text-[#F2D186]'
              }`}
            >
              {isLan ? <Wifi className="w-5 h-5 shrink-0" /> : <WifiOff className="w-5 h-5 shrink-0" />}
              <div className="text-xs leading-relaxed">
                {isLan ? (
                  <>
                    <span className="font-bold">Sincronizzazione live attiva!</span> Gli amici possono inquadrare il QR
                    sullo stesso Wi-Fi per vedere clock, bui e il proprio tavolo in tempo reale.
                  </>
                ) : (
                  <>
                    <span className="font-bold">Modalità offline autonoma.</span> Fai inquadrare questo QR agli amici
                    per installare Fiches sui loro telefoni, oppure invia il riepilogo su WhatsApp.
                  </>
                )}
              </div>
            </div>

            {isLan && (
              <div className="grid grid-cols-2 gap-2 p-1 rounded-2xl bg-[#182320]">
                <button
                  onClick={() => setTarget('live')}
                  className={`flex items-center justify-center gap-2 py-2.5 rounded-xl text-xs font-bold transition ${
                    target === 'live' ? 'bg-[#10B981] text-[#051B14]' : 'text-[#94A8A1]'
                  }`}
                >
                  <Smartphone className="w-4 h-4" />
                  Schermo Amici
                </button>
                <button
                  onClick={() => setTarget('tv')}
                  className={`flex items-center justify-center gap-2 py-2.5 rounded-xl text-xs font-bold transition ${
                    target === 'tv' ? 'bg-[#E8BE67] text-[#1D1606]' : 'text-[#94A8A1]'
                  }`}
                >
                  <Monitor className="w-4 h-4" />
                  Display TV
                </button>
              </div>
            )}

            {svgMarkup && (
              <div className="flex flex-col items-center gap-3 py-1">
                <div
                  className="w-48 h-48 p-2.5 rounded-2xl bg-[#F4F7F5] shadow-xl [&>svg]:w-full [&>svg]:h-full"
                  dangerouslySetInnerHTML={{ __html: svgMarkup }}
                />
                {isLan && serverInfo && serverInfo.urls.length > 1 && (
                  <div className="flex flex-wrap gap-1.5 justify-center">
                    {serverInfo.urls.map((u, idx) => (
                      <button
                        key={u}
                        onClick={() => setSelectedUrlIdx(idx)}
                        className={`px-2.5 py-1 rounded-full text-[11px] font-semibold border ${
                          selectedUrlIdx === idx
                            ? 'bg-[#10B981]/20 border-[#10B981]/40 text-[#34D399]'
                            : 'bg-white/5 border-white/10 text-[#94A8A1]'
                        }`}
                      >
                        {u.replace('http://', '')}
                      </button>
                    ))}
                  </div>
                )}
                <button
                  onClick={async () => {
                    const ok = await copyText(fullUrl);
                    if (ok) onToast('Link copiato!');
                  }}
                  className="flex items-center gap-2 px-3.5 py-2 rounded-xl bg-white/[0.06] text-xs font-medium text-[#D1DFDA] active:scale-95 transition max-w-full"
                >
                  <Copy className="w-3.5 h-3.5 shrink-0" />
                  <span className="truncate">{fullUrl}</span>
                </button>
              </div>
            )}
          </>
        )}

        {/* Shared Quick Actions */}
        <div className="grid grid-cols-1 gap-2">
          <button
            onClick={() => {
              onClose();
              onEnterTvMode();
            }}
            className="w-full py-3.5 rounded-2xl bg-[#E8BE67] text-[#1D1606] font-bold text-sm flex items-center justify-center gap-2 active:scale-[0.98] transition"
          >
            <Monitor className="w-4 h-4" />
            Apri Display TV su questo dispositivo
          </button>

          {(!isCloud || !cloudRoom.active) && (
            <button
              onClick={() => {
                onCopySummary();
                onClose();
              }}
              className="w-full py-3 rounded-2xl bg-[#182320] border border-white/10 text-[#F4F7F5] font-bold text-xs flex items-center justify-center gap-2 active:scale-[0.98] transition"
            >
              <Share2 className="w-4 h-4 text-[#10B981]" />
              Copia Riepilogo Partita (WhatsApp)
            </button>
          )}
        </div>

        {!isCloud && !isLan && (
          <details className="rounded-2xl bg-[#0C1311] border border-white/[0.07] p-3.5">
            <summary className="flex items-center gap-2 text-xs font-bold text-[#94A8A1] cursor-pointer list-none">
              <Terminal className="w-3.5 h-3.5 text-[#10B981]" />
              Opzionale: Sync live multi-telefono su Wi-Fi locale
            </summary>
            <div className="space-y-2 mt-2.5">
              <p className="text-[11px] text-[#94A8A1] leading-relaxed">
                Per la sincronizzazione 24/7 online usa la versione Cloudflare, oppure avvia il server Wi-Fi locale:
              </p>
              <code className="block text-xs bg-black/40 border border-white/10 rounded-xl px-3 py-2 text-[#34D399] select-all">
                npm run build:live
              </code>
            </div>
          </details>
        )}
      </div>
    </BottomSheet>
  );
};
