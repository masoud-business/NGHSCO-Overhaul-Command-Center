import React, { useState } from 'react';
import { X } from 'lucide-react';
import { useI18n } from '../utils/i18n';
import { NGHSCO_LOGO_URL } from './BrandLogo';

interface DigitalSignatureMarkProps {
  size?: number;
  variant?: 'auto' | 'light-bg' | 'dark-bg';
  className?: string;
}

/**
 * Vector monogram faithfully crafted from My_Digital_Signature_6691ba23.jpeg:
 * Hexagonal frame + interlocking M & A letterforms + Amber/Cyan dual-node circuit accent.
 */
export const DigitalSignatureMark: React.FC<DigitalSignatureMarkProps> = ({
  size = 32,
  variant = 'auto',
  className = '',
}) => {
  const strokeClass =
    variant === 'light-bg'
      ? 'stroke-slate-900'
      : variant === 'dark-bg'
      ? 'stroke-white'
      : 'stroke-slate-900 dark:stroke-white';

  const gapMaskClass =
    variant === 'light-bg'
      ? 'stroke-white'
      : variant === 'dark-bg'
      ? 'stroke-slate-900'
      : 'stroke-white dark:stroke-slate-900';

  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 120 120"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      className={`shrink-0 ${className}`}
      role="img"
      aria-label="Digital Signature — Masoud A."
    >
      {/* Outer Hexagonal Frame */}
      <path
        d="M60 9 L104 34 L104 84 L60 109 L16 84 L16 34 Z"
        className={strokeClass}
        strokeWidth="5.5"
        strokeLinejoin="miter"
      />
      {/* Upper Inner Chevron Parallel Line */}
      <path
        d="M26 39 L60 20 L94 39"
        className={strokeClass}
        strokeWidth="4.5"
        strokeLinecap="square"
        strokeLinejoin="miter"
      />
      {/* Bold Geometric M Outer Pillars & Inner Valley */}
      <path
        d="M25 80 L25 45 L60 65 L95 45 L95 80"
        className={strokeClass}
        strokeWidth="5.5"
        strokeLinecap="square"
        strokeLinejoin="miter"
      />
      {/* Gap Casing Behind A Peak for Interlocking Weave */}
      <path
        d="M38 86 L60 31 L82 86"
        className={gapMaskClass}
        strokeWidth="10.5"
        strokeLinecap="round"
        strokeLinejoin="miter"
      />
      {/* Inner Sharp A Peak */}
      <path
        d="M38 86 L60 31 L82 86"
        className={strokeClass}
        strokeWidth="5.2"
        strokeLinecap="square"
        strokeLinejoin="miter"
      />
      {/* Diagonal Cross-Over of M Shoulder on Right Side */}
      <path
        d="M52 60.5 L60 65 L73 57.5"
        className={gapMaskClass}
        strokeWidth="9.5"
        strokeLinecap="butt"
      />
      <path
        d="M50 59.3 L60 65 L75 56.4"
        className={strokeClass}
        strokeWidth="5.2"
        strokeLinecap="square"
      />
      {/* Dual-Node Engineering Circuit Accent (Amber & Cyan Rings + V-Trace) */}
      <path
        d="M51.5 78.5 L60 84.5 L68.5 78.5"
        className={strokeClass}
        strokeWidth="2.8"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
      <circle cx="47.5" cy="75.5" r="4.2" stroke="#F59E0B" strokeWidth="3.2" />
      <circle cx="72.5" cy="75.5" r="4.2" stroke="#06B6D4" strokeWidth="3.2" />
    </svg>
  );
};

interface DigitalSignatureCornerProps {
  onOpenSignatureSheet?: () => void;
}

export const DigitalSignatureCorner: React.FC<DigitalSignatureCornerProps> = () => {
  const [expanded, setExpanded] = useState(false);
  const { isEn, tr } = useI18n();

  return (
    <div
      className={`no-print fixed bottom-3.5 ${
        isEn ? 'right-3.5 items-end' : 'left-3.5 items-start'
      } z-20 hidden lg:flex flex-col gap-2`}
    >
      {expanded && (
        <div
          dir={isEn ? 'ltr' : 'rtl'}
          className={`w-72 rounded-xl border border-slate-200 dark:border-slate-700 bg-white/95 dark:bg-slate-900/95 backdrop-blur-md shadow-xl p-3.5 space-y-2.5 ${
            isEn ? 'text-left' : 'text-right'
          }`}
        >
          <div className="flex items-start justify-between gap-2">
            <div className="flex items-center gap-2.5">
              <div className="w-10 h-10 rounded-lg bg-slate-950 flex items-center justify-center border border-slate-800 shrink-0">
                <DigitalSignatureMark size={28} variant="dark-bg" />
              </div>
              <div>
                <div className="text-xs font-extrabold text-slate-900 dark:text-white">
                  {tr('امضای دیجیتال طراح سامانه', 'Platform Architect Seal')}
                </div>
                <div className="text-[11px] font-semibold text-slate-500 dark:text-slate-400" dir="ltr">
                  Masoud A. · Engineering Signature
                </div>
              </div>
            </div>
            <button
              type="button"
              onClick={() => setExpanded(false)}
              aria-label={tr('بستن کارت امضای دیجیتال', 'Close signature card')}
              className="p-1 rounded-md text-slate-400 hover:text-slate-700 dark:hover:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          </div>

          <p className="text-[11px] leading-5 text-slate-600 dark:text-slate-300 border-t border-slate-100 dark:border-slate-800 pt-2">
            {tr(
              'طراحی، معماری تحلیلی و مهندسی پلتفرم مدیریت اجرای تعمیرات اساسی مجتمع فولاد غدیر نی‌ریز (واحد PERED)',
              'Design, analytical architecture & engineering of the NGHSCO PERED Turnaround Execution Platform.'
            )}
          </p>

          <div className="flex items-center justify-between gap-2 pt-1 text-[10px] text-slate-500 dark:text-slate-400">
            <span className="inline-flex items-center gap-1.5">
              <img
                src={NGHSCO_LOGO_URL}
                alt="NGHSCO"
                referrerPolicy="no-referrer"
                className="h-4 w-auto rounded-xs bg-white p-0.5 object-contain"
              />
              <span>NGHSCO · PERED</span>
            </span>
            <span dir="ltr" className="font-mono-num">MA·STO</span>
          </div>
        </div>
      )}

      <button
        type="button"
        onClick={() => setExpanded((v) => !v)}
        aria-label={tr(
          'مشاهده امضای دیجیتال طراح پلتفرم (Masoud A.)',
          'Inspect platform architect signature (Masoud A.)'
        )}
        title={tr('امضای دیجیتال طراح سامانه — Masoud A.', 'Digital Signature — Masoud A.')}
        className="group inline-flex items-center gap-2 rounded-xl border border-slate-200/90 dark:border-slate-800 bg-white/90 dark:bg-slate-900/90 backdrop-blur-sm px-2.5 py-2 shadow-sm hover:shadow-md hover:border-slate-300 dark:hover:border-slate-700 transition-all cursor-pointer"
      >
        <DigitalSignatureMark
          size={26}
          variant="auto"
          className="opacity-85 group-hover:opacity-100 transition-opacity"
        />
        <span
          className="text-[10px] font-bold tracking-tight text-slate-600 dark:text-slate-300 group-hover:text-slate-900 dark:group-hover:text-white pr-0.5 border-r border-slate-200 dark:border-slate-700"
          dir="ltr"
        >
          M.A
        </span>
      </button>
    </div>
  );
};
