import React, { useEffect } from 'react';
import { X } from 'lucide-react';

interface BottomSheetProps {
  open: boolean;
  onClose: () => void;
  title: string;
  subtitle?: string;
  children: React.ReactNode;
  maxHeightClass?: string;
}

export const BottomSheet: React.FC<BottomSheetProps> = ({
  open,
  onClose,
  title,
  subtitle,
  children,
  maxHeightClass = 'max-h-[88vh]',
}) => {
  useEffect(() => {
    if (!open) return;
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => {
      document.body.style.overflow = prevOverflow;
      window.removeEventListener('keydown', onKeyDown);
    };
  }, [open, onClose]);

  if (!open) return null;
  return (
    <div
      className="fixed inset-0 z-50 flex items-end justify-center bg-black/70 backdrop-blur-[3px] animate-fade-in"
      onClick={onClose}
    >
      <div
        className={`w-full max-w-lg rounded-t-3xl bg-[#111917] border-t border-x border-white/10 shadow-2xl flex flex-col animate-slide-up ${maxHeightClass}`}
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex justify-center pt-2.5 pb-1 shrink-0">
          <div className="w-10 h-1 rounded-full bg-white/15" />
        </div>
        <div className="flex items-start justify-between px-5 pt-1 pb-3 border-b border-white/[0.06] shrink-0">
          <div className="min-w-0">
            <h3 className="text-lg font-bold text-[#F4F7F5] leading-tight truncate">{title}</h3>
            {subtitle && <p className="text-xs text-[#94A8A1] mt-0.5 truncate">{subtitle}</p>}
          </div>
          <button
            onClick={onClose}
            aria-label="Chiudi"
            className="ml-3 p-2 rounded-full bg-white/[0.06] text-[#94A8A1] hover:text-white active:scale-95 transition"
          >
            <X className="w-4 h-4" />
          </button>
        </div>
        <div className="overflow-y-auto px-5 py-4 safe-bottom">{children}</div>
      </div>
    </div>
  );
};

interface ChipBadgeProps {
  children: React.ReactNode;
  tone?: 'neutral' | 'emerald' | 'gold' | 'amber' | 'crimson' | 'blue';
  className?: string;
}

const TONE_MAP: Record<NonNullable<ChipBadgeProps['tone']>, string> = {
  neutral: 'bg-white/[0.07] text-[#C8D6D1] border-white/[0.08]',
  emerald: 'bg-[#10B981]/15 text-[#34D399] border-[#10B981]/30',
  gold: 'bg-[#E8BE67]/15 text-[#F2D186] border-[#E8BE67]/30',
  amber: 'bg-[#F59E0B]/15 text-[#FBBF24] border-[#F59E0B]/30',
  crimson: 'bg-[#EF4444]/15 text-[#F87171] border-[#EF4444]/30',
  blue: 'bg-[#3B82F6]/15 text-[#60A5FA] border-[#3B82F6]/30',
};

export const Pill: React.FC<ChipBadgeProps> = ({ children, tone = 'neutral', className = '' }) => (
  <span
    className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[11px] font-semibold border whitespace-nowrap ${TONE_MAP[tone]} ${className}`}
  >
    {children}
  </span>
);

export const InitialsAvatar: React.FC<{ name: string; size?: 'sm' | 'md' | 'lg'; muted?: boolean; gold?: boolean }> = ({
  name,
  size = 'md',
  muted = false,
  gold = false,
}) => {
  const parts = name.trim().split(/\s+/).filter(Boolean);
  const initials =
    parts.length >= 2
      ? `${parts[0][0]}${parts[parts.length - 1][0]}`.toUpperCase()
      : (parts[0] ?? '?').slice(0, 2).toUpperCase();

  const sizes = {
    sm: 'w-7 h-7 text-[10px]',
    md: 'w-9 h-9 text-xs',
    lg: 'w-12 h-12 text-sm',
  };

  return (
    <div
      className={`${sizes[size]} shrink-0 rounded-full flex items-center justify-center font-bold border ${
        muted
          ? 'bg-white/[0.04] text-[#62756F] border-white/[0.06]'
          : gold
            ? 'bg-gradient-to-br from-[#E8BE67]/35 to-[#8C6820]/30 text-[#F7DC94] border-[#E8BE67]/50'
            : 'bg-gradient-to-br from-[#10B981]/28 to-[#0D3B2E] text-[#E6FFF5] border-[#10B981]/35'
      }`}
    >
      {initials}
    </div>
  );
};

export const CopyToast: React.FC<{ message: string | null }> = ({ message }) => {
  if (!message) return null;
  return (
    <div className="fixed top-16 left-1/2 -translate-x-1/2 z-[60] px-4 py-2 rounded-full bg-[#10B981] text-[#051B14] text-xs font-bold shadow-xl animate-fade-in">
      {message}
    </div>
  );
};

export async function copyText(text: string): Promise<boolean> {
  try {
    if (navigator.clipboard && window.isSecureContext) {
      await navigator.clipboard.writeText(text);
      return true;
    }
    const ta = document.createElement('textarea');
    ta.value = text;
    ta.style.position = 'fixed';
    ta.style.opacity = '0';
    document.body.appendChild(ta);
    ta.select();
    document.execCommand('copy');
    document.body.removeChild(ta);
    return true;
  } catch {
    return false;
  }
}
