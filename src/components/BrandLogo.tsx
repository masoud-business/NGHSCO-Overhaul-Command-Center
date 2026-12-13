import React, { useState } from 'react';

export const NGHSCO_LOGO_URL = '/assets/aistudio/NGHSCO_Logo_032a24cc.png';

interface BrandLogoProps {
  className?: string;
  imgClassName?: string;
  framed?: boolean;
  alt?: string;
}

export const BrandLogo: React.FC<BrandLogoProps> = ({
  className = '',
  imgClassName = 'h-9 w-auto object-contain',
  framed = true,
  alt = 'لوگوی مجتمع فولاد غدیر نی‌ریز (NGHSCO)',
}) => {
  const [failed, setFailed] = useState(false);

  return (
    <span
      className={`inline-flex items-center justify-center shrink-0 overflow-hidden ${
        framed ? 'bg-white rounded-lg p-1 border border-slate-200/80 shadow-xs' : ''
      } ${className}`}
    >
      {!failed ? (
        <img
          src={NGHSCO_LOGO_URL}
          alt={alt}
          referrerPolicy="no-referrer"
          onError={() => setFailed(true)}
          className={imgClassName}
        />
      ) : (
        <svg
          viewBox="0 0 64 64"
          className={imgClassName}
          aria-label={alt}
          role="img"
        >
          <rect width="64" height="64" rx="10" fill="#009E49" />
          <path
            d="M18 39 C22 23, 42 23, 46 39 M24 27 L32 16 L40 27"
            fill="none"
            stroke="#FFFFFF"
            strokeWidth="3.2"
            strokeLinecap="round"
            strokeLinejoin="round"
          />
          <circle cx="32" cy="36" r="4.5" fill="#FFFFFF" />
        </svg>
      )}
    </span>
  );
};
