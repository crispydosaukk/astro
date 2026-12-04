'use client';

import React from 'react';

interface AppDownloadButtonsProps {
  androidTopText?: string;
  androidTitle?: string;
  androidUrl?: string;
  iosTopText?: string;
  iosTitle?: string;
  iosUrl?: string;
  compact?: boolean;
  className?: string;
}

export default function AppDownloadButtons({
  androidTopText = 'GET IT ON',
  androidTitle = 'Google Play',
  androidUrl = 'https://play.google.com/store/apps/details?id=com.astroparihar.app',
  iosTopText = 'DOWNLOAD ON THE',
  iosTitle = 'App Store',
  iosUrl = 'https://apps.apple.com/app/astroparihar',
  compact = false,
  className = '',
}: AppDownloadButtonsProps) {
  const padClass = compact ? 'px-3.5 py-2' : 'px-4 py-2.5 sm:px-5 sm:py-3';

  return (
    <div className={`grid grid-cols-2 sm:inline-grid sm:grid-cols-2 gap-2.5 sm:gap-3 ${className}`}>
      {/* iOS App Store */}
      <a
        href={iosUrl || '#'}
        target="_blank"
        rel="noopener noreferrer"
        className={`group flex items-center gap-2.5 sm:gap-3 ${padClass} rounded-xl bg-[#130608]/90 hover:bg-[#1E0A0E] border border-[#D8B66A]/45 hover:border-[#F2D184] transition-all duration-200 shadow-lg hover:-translate-y-0.5`}
      >
        <span className="shrink-0 flex items-center justify-center text-white">
          <svg className="w-5 h-5 sm:w-6 sm:h-6" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">
            <path d="M18.71 19.5c-.83 1.24-1.71 2.45-3.05 2.47-1.34.03-1.77-.79-3.29-.79-1.53 0-2 .77-3.27.82-1.31.05-2.3-1.32-3.14-2.53C4.25 17 2.94 12.45 4.7 9.39c.87-1.52 2.43-2.48 4.12-2.51 1.28-.02 2.5.87 3.29.87.78 0 2.26-1.07 3.81-.91.65.03 2.47.26 3.64 1.98-.09.06-2.17 1.28-2.15 3.81.03 3.02 2.65 4.03 2.68 4.04-.03.07-.42 1.44-1.38 2.83M13 3.5c.73-.83 1.94-1.46 2.94-1.5.13 1.17-.34 2.35-1.04 3.19-.69.85-1.83 1.51-2.95 1.42-.15-1.15.41-2.35 1.05-3.11z" />
          </svg>
        </span>
        <span className="flex flex-col text-left leading-tight min-w-0">
          <span className="text-[9px] sm:text-[10px] tracking-wider uppercase text-white/75 font-medium truncate">
            {iosTopText}
          </span>
          <span className="text-xs sm:text-sm font-bold text-white group-hover:text-[#F5D68E] transition-colors truncate">
            {iosTitle}
          </span>
        </span>
      </a>

      {/* Android Google Play */}
      <a
        href={androidUrl || '#'}
        target="_blank"
        rel="noopener noreferrer"
        className={`group flex items-center gap-2.5 sm:gap-3 ${padClass} rounded-xl bg-[#130608]/90 hover:bg-[#1E0A0E] border border-[#D8B66A]/45 hover:border-[#F2D184] transition-all duration-200 shadow-lg hover:-translate-y-0.5`}
      >
        <span className="shrink-0 flex items-center justify-center">
          <svg className="w-5 h-5 sm:w-6 sm:h-6" viewBox="0 0 24 24" aria-hidden="true">
            <path fill="#34A853" d="M3.61 1.814L13.793 12 3.61 22.186a1.77 1.77 0 0 1-.46-1.202V3.016c0-.465.174-.89.46-1.202z" />
            <path fill="#4285F4" d="M17.204 8.589L13.793 12l3.411 3.411 3.854-2.195c.71-.404.71-2.028 0-2.432l-3.854-2.195z" />
            <path fill="#FBBC05" d="M13.793 12L3.61 22.186c.357.376.912.487 1.464.173l12.13-6.948L13.793 12z" />
            <path fill="#EA4335" d="M17.204 8.589L5.074 1.641c-.552-.314-1.107-.203-1.464.173L13.793 12l3.411-3.411z" />
          </svg>
        </span>
        <span className="flex flex-col text-left leading-tight min-w-0">
          <span className="text-[9px] sm:text-[10px] tracking-wider uppercase text-white/75 font-medium truncate">
            {androidTopText}
          </span>
          <span className="text-xs sm:text-sm font-bold text-white group-hover:text-[#F5D68E] transition-colors truncate">
            {androidTitle}
          </span>
        </span>
      </a>
    </div>
  );
}
