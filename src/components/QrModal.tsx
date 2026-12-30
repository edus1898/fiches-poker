import React, { useEffect, useState } from 'react';
import QRCode from 'qrcode';
import { Monitor, Smartphone, Wifi, WifiOff, Copy, Terminal } from 'lucide-react';
import { BottomSheet, copyText } from './ui';
import type { LiveServerInfo } from '../engine/liveSync';

interface QrModalProps {
  open: boolean;
  onClose: () => void;
  serverInfo: LiveServerInfo | null;
  onToast: (msg: string) => void;
  onEnterTvMode: () => void;
}

export const QrModal: React.FC<QrModalProps> = ({ open, onClose, serverInfo, onToast, onEnterTvMode }) => {
  const [target, setTarget] = useState<'live' | 'tv'>('live');
  const [svgMarkup, setSvgMarkup] = useState<string>('');
  const [selectedUrlIdx, setSelectedUrlIdx] = useState(0);

  const baseUrl =
    serverInfo?.urls?.[selectedUrlIdx] ??
    (typeof window !== 'undefined'
      ? `${window.location.origin}${import.meta.env.BASE_URL.replace(/\/$/, '')}`
      : '');
  const fullUrl = baseUrl ? `${baseUrl}/?view=${target}` : '';

  useEffect(() => {
    if (!open || !fullUrl) return;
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
  }, [open, fullUrl]);

  return (
    <BottomSheet
      open={open}
      onClose={onClose}
      title="Condivisione Live & TV"
      subtitle={serverInfo ? 'Server Wi-Fi locale attivo' : 'Modalità Offline / Standalone'}
    >
      <div className="space-y-4">
        {/* Status Banner */}
        <div
          className={`flex items-center gap-3 p-3.5 rounded-2xl border ${
            serverInfo
              ? 'bg-[#10B981]/10 border-[#10B981]/30 text-[#34D399]'
              : 'bg-[#E8BE67]/10 border-[#E8BE67]/25 text-[#F2D186]'
          }`}
        >
          {serverInfo ? <Wifi className="w-5 h-5 shrink-0" /> : <WifiOff className="w-5 h-5 shrink-0" />}
          <div className="text-xs leading-relaxed">
            {serverInfo ? (
              <>
                <span className="font-bold">Sincronizzazione live attiva!</span> Gli amici possono inquadrare il QR
                sullo stesso Wi-Fi per vedere clock, bui e il proprio tavolo in tempo reale.
              </>
            ) : (
              <>
                <span className="font-bold">Stai usando la modalità offline locale.</span> Tutto viene salvato sul tuo
                telefono. Per sincronizzare in tempo reale con TV e amici sul Wi-Fi di casa, avvia il mini-server
                locale.
              </>
            )}
          </div>
        </div>

        {/* Target Switch */}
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

        {/* QR Code */}
        {svgMarkup && (
          <div className="flex flex-col items-center gap-3 py-2">
            <div
              className="w-52 h-52 p-2.5 rounded-2xl bg-[#F4F7F5] shadow-xl [&>svg]:w-full [&>svg]:h-full"
              dangerouslySetInnerHTML={{ __html: svgMarkup }}
            />
            {serverInfo && serverInfo.urls.length > 1 && (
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

        {/* Quick TV button */}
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

        {/* How to start LAN live server */}
        {!serverInfo && (
          <div className="rounded-2xl bg-[#0C1311] border border-white/[0.07] p-3.5 space-y-2">
            <div className="flex items-center gap-2 text-xs font-bold text-[#F4F7F5]">
              <Terminal className="w-3.5 h-3.5 text-[#10B981]" />
              Come attivare il Wi-Fi Live da Mac/PC
            </div>
            <p className="text-[11px] text-[#94A8A1] leading-relaxed">
              Esegui questo comando nel terminale della cartella <code className="text-[#E8BE67]">fiches-poker</code>:
            </p>
            <code className="block text-xs bg-black/40 border border-white/10 rounded-xl px-3 py-2 text-[#34D399] select-all">
              npm run build:live
            </code>
          </div>
        )}
      </div>
    </BottomSheet>
  );
};
