'use client';

import React, { useEffect, useState } from 'react';
import { createPortal } from 'react-dom';
import Link from 'next/link';
import { Globe, X } from 'lucide-react';
import { WelcomePopupConfig, defaultHomepageContent } from '@/lib/cms';
import AppDownloadButtons from './AppDownloadButtons';

interface WelcomeInvitePopupProps {
  config?: WelcomePopupConfig;
}

const DISMISS_STORAGE_KEY = 'astroparihar_welcome_invite_dismissed';

const WHEEL_SEGMENTS = [
  { id: 'mantra', num: '1', label: 'Mantra', dir: 'N', color: '#580D11', href: '/remedies/mantra' },
  { id: 'yantra', num: '2', label: 'Yantra', dir: 'NE', color: '#843F15', href: '/remedies/yantra' },
  { id: 'homa', num: '3', label: 'Homa', dir: 'E', color: '#8A5612', href: '/remedies/homa' },
  { id: 'devata', num: '4', label: 'Devata', dir: 'SE', color: '#144B31', href: '/remedies/ishta-devata' },
  { id: 'ratna', num: '5', label: 'Ratna', dir: 'S', color: '#7D6319', href: '/remedies/gemstone' },
  { id: 'rudraksha', num: '6', label: 'Rudraksha', dir: 'SW', color: '#0E2E5E', href: '/remedies/rudraksha' },
  { id: 'vastu', num: '7', label: 'Vastu', dir: 'W', color: '#15525A', href: '/remedies/vastu' },
  { id: 'dana', num: '8', label: 'Dana', dir: 'NW', color: '#391D59', href: '/remedies/charity' },
];

function polar(cx: number, cy: number, r: number, deg: number) {
  const rad = (deg * Math.PI) / 180;
  return { x: cx + r * Math.cos(rad), y: cy + r * Math.sin(rad) };
}

function donutSector(cx: number, cy: number, rIn: number, rOut: number, startDeg: number, endDeg: number) {
  const o1 = polar(cx, cy, rOut, startDeg);
  const o2 = polar(cx, cy, rOut, endDeg);
  const i1 = polar(cx, cy, rIn, startDeg);
  const i2 = polar(cx, cy, rIn, endDeg);
  return `M ${o1.x} ${o1.y} A ${rOut} ${rOut} 0 0 1 ${o2.x} ${o2.y} L ${i2.x} ${i2.y} A ${rIn} ${rIn} 0 0 0 ${i1.x} ${i1.y} Z`;
}

function CompactInviteWheel({ onNavigate }: { onNavigate: () => void }) {
  const cx = 180;
  const cy = 180;
  const rOut = 148;
  const rIn = 52;
  const rText = 104;
  const rDir = 158;

  return (
    <div className="relative w-full max-w-[148px] sm:max-w-[170px] md:max-w-[270px] lg:max-w-[295px] mx-auto aspect-square select-none">
      <svg viewBox="0 0 360 360" className="w-full h-full drop-shadow-[0_12px_32px_rgba(0,0,0,0.45)]">
        {/* Outer dashed compass circle */}
        <circle
          cx={cx}
          cy={cy}
          r={158}
          fill="none"
          stroke="rgba(216,182,106,0.45)"
          strokeWidth="1.2"
          strokeDasharray="4 4"
        />

        {WHEEL_SEGMENTS.map((seg, idx) => {
          const centerAngle = -90 + idx * 45;
          const startDeg = centerAngle - 22.5;
          const endDeg = centerAngle + 22.5;
          const labelPos = polar(cx, cy, rText, centerAngle);
          const dirPos = polar(cx, cy, rDir, centerAngle);

          return (
            <g key={seg.id}>
              <Link href={seg.href} onClick={onNavigate} className="cursor-pointer group">
                <path
                  d={donutSector(cx, cy, rIn, rOut, startDeg, endDeg)}
                  fill={seg.color}
                  stroke="#D8B66A"
                  strokeWidth="1.35"
                  className="transition-opacity duration-200 group-hover:opacity-90"
                />
                <text
                  x={labelPos.x}
                  y={labelPos.y - 6}
                  textAnchor="middle"
                  dominantBaseline="central"
                  fill="#F6E5BE"
                  fontSize="12"
                  fontWeight="700"
                >
                  {seg.num}
                </text>
                <text
                  x={labelPos.x}
                  y={labelPos.y + 10}
                  textAnchor="middle"
                  dominantBaseline="central"
                  fill="#FFFFFF"
                  fontSize="11.5"
                  fontWeight="600"
                >
                  {seg.label}
                </text>
              </Link>

              {/* Outer Compass Direction Pill */}
              <circle
                cx={dirPos.x}
                cy={dirPos.y}
                r={12.5}
                fill={seg.color}
                stroke="#F0D38E"
                strokeWidth="1.4"
              />
              <text
                x={dirPos.x}
                y={dirPos.y + 0.5}
                textAnchor="middle"
                dominantBaseline="central"
                fill="#FFFFFF"
                fontSize="8.5"
                fontWeight="700"
              >
                {seg.dir}
              </text>
            </g>
          );
        })}

        {/* Gold center rim */}
        <circle cx={cx} cy={cy} r={rIn + 2} fill="#FFF7EB" stroke="#E0BE74" strokeWidth="3.5" />
      </svg>

      {/* Transparent Emblem centered */}
      <div className="absolute inset-0 flex items-center justify-center pointer-events-none">
        <img
          src="/AstroParihar_Emblem.png"
          alt="AstroParihar"
          className="w-[27%] h-[27%] object-contain rounded-full bg-transparent"
        />
      </div>
    </div>
  );
}

export default function WelcomeInvitePopup({ config }: WelcomeInvitePopupProps) {
  const popup = config || defaultHomepageContent.welcomePopup!;
  const [visible, setVisible] = useState(false);
  const [mounted, setMounted] = useState(false);

  useEffect(() => {
    setMounted(true);
  }, []);

  useEffect(() => {
    if (popup.enabled === false) {
      setVisible(false);
      return;
    }
    try {
      if (typeof window !== 'undefined' && sessionStorage.getItem(DISMISS_STORAGE_KEY) === '1') {
        return;
      }
    } catch {}

    const timer = setTimeout(() => setVisible(true), 450);
    return () => clearTimeout(timer);
  }, [popup.enabled]);

  useEffect(() => {
    if (!visible) return;
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') handleClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => {
      document.body.style.overflow = prevOverflow;
      window.removeEventListener('keydown', onKeyDown);
    };
  }, [visible]);

  const handleClose = () => {
    setVisible(false);
    try {
      sessionStorage.setItem(DISMISS_STORAGE_KEY, '1');
    } catch {}
  };

  if (!mounted || !visible || popup.enabled === false) return null;

  return createPortal(
    <div
      role="dialog"
      aria-modal="true"
      aria-label="AstroParihar Personal Invitation"
      className="fixed inset-0 z-[9999] flex items-center justify-center p-2.5 sm:p-4 bg-black/75 backdrop-blur-sm overflow-hidden animate-fadeIn"
      onClick={handleClose}
    >
      <div
        className="relative w-full max-w-[380px] sm:max-w-[430px] md:max-w-3xl lg:max-w-4xl max-h-[94dvh] overflow-hidden rounded-[24px] sm:rounded-[28px] border border-[#D8B66A]/45 bg-gradient-to-b from-[#49151B] via-[#3A0E13] to-[#24060A] text-white shadow-[0_24px_80px_rgba(0,0,0,0.75)]"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Subtle cosmic glow accents (clipped inside card so no scrollbars appear) */}
        <div className="pointer-events-none absolute inset-0 overflow-hidden rounded-[inherit]">
          <div className="absolute -top-20 -left-20 w-56 h-56 rounded-full bg-[#D8B66A]/10 blur-3xl" />
          <div className="absolute -bottom-20 -right-16 w-64 h-64 rounded-full bg-[#8B3B2B]/25 blur-3xl" />
        </div>

        {/* Close Button */}
        <button
          type="button"
          onClick={handleClose}
          aria-label="Close invitation banner"
          className="absolute top-2.5 right-2.5 sm:top-3.5 sm:right-3.5 z-30 w-8 h-8 sm:w-9 sm:h-9 rounded-full bg-[#1C0609]/90 hover:bg-[#2F0D12] border border-[#D8B66A]/60 flex items-center justify-center text-[#F5D68E] hover:text-white transition-colors shadow-lg cursor-pointer"
        >
          <X size={18} />
        </button>

        <div className="relative z-10 px-4 py-3.5 sm:px-7 sm:py-5 md:py-5">
          {/* Transparent Logo Header — NO solid background box behind logo */}
          <div className="flex flex-col items-center justify-center mb-2 sm:mb-3.5 bg-transparent pr-7 sm:pr-0">
            <div className="flex items-center justify-center gap-2.5 sm:gap-3.5 bg-transparent">
              <img
                src="/AstroParihar_Emblem.png"
                alt="AstroParihar Emblem"
                className="w-9 h-9 sm:w-12 sm:h-12 object-contain bg-transparent shrink-0 drop-shadow-[0_2px_10px_rgba(216,182,106,0.35)]"
              />
              <div className="flex flex-col items-center text-center bg-transparent">
                {/* Lotus crest */}
                <svg className="w-5 h-3 sm:w-7 sm:h-4 text-[#E5BD67] mb-0.5" viewBox="0 0 64 32" fill="currentColor" aria-hidden="true">
                  <path d="M32 3c3 6 4 12 0 18-4-6-3-12 0-18zm-9 4c4 5 5 11 4 15-4-2-6-9-4-15zm18 0c2 6 0 13-4 15-1-4 0-10 4-15zm-16 11c5 2 8 5 7 9-4 0-8-4-7-9zm14 0c1 5-3 9-7 9-1-4 2-7 7-9z" />
                  <circle cx="32" cy="26" r="2.2" />
                </svg>
                <div className="font-serif tracking-[0.12em] sm:tracking-[0.14em] text-base sm:text-xl font-bold bg-gradient-to-b from-[#FFF3D6] via-[#E9C472] to-[#C89B43] bg-clip-text text-transparent leading-none">
                  ASTROPARIHAR
                </div>
                <div className="text-[7.5px] sm:text-[9px] tracking-[0.16em] sm:tracking-[0.22em] text-[#E6C57B]/90 font-semibold mt-0.5 uppercase">
                  GUIDANCE ✦ REMEDIES ✦ TRANSFORMATION
                </div>
                <div className="hidden sm:block text-[9.5px] text-[#E6C57B]/80 mt-0.5">
                  ॥ ज्योतिषात् देवम् मार्गदर्शनम् ॥
                </div>
              </div>
            </div>
          </div>

          {/* Desktop 2-column / Mobile stacked layout */}
          <div className={`grid gap-3 md:gap-5 items-center ${popup.showWheel !== false ? 'md:grid-cols-12' : 'grid-cols-1 max-w-xl mx-auto'}`}>
            {/* Left / Copy & CTAs */}
            <div className={`${popup.showWheel !== false ? 'md:col-span-7' : ''} flex flex-col items-center text-center space-y-1.5 sm:space-y-2.5 min-w-0`}>
              {/* Invitation Pill */}
              {popup.badge && (
                <div className="inline-flex items-center gap-1.5 px-3 py-0.5 rounded-full border border-[#D8B66A]/45 bg-[#2A0A0E]/60 text-[9.5px] sm:text-[11px] font-semibold tracking-[0.16em] text-[#F2D59B] uppercase">
                  {popup.badge}
                </div>
              )}

              {/* Title */}
              <div className="space-y-0">
                <h2 className="text-lg sm:text-2xl md:text-[26px] font-extrabold text-white tracking-tight leading-tight">
                  {popup.titleTop}
                </h2>
                <div className="text-lg sm:text-2xl md:text-[26px] font-extrabold text-[#E5BD67] tracking-tight leading-tight">
                  {popup.titleBrand}
                </div>
              </div>

              {/* Quote */}
              <p className="text-xs sm:text-sm font-medium text-white/95 leading-snug max-w-md">
                {popup.quote}
              </p>

              <div className="w-20 h-[1px] bg-gradient-to-r from-transparent via-[#E5BD67] to-transparent" />

              {/* Subtext */}
              <div className="text-[9.5px] sm:text-[11px] tracking-[0.09em] text-[#F5DFC2]/90 font-medium leading-snug uppercase max-w-md space-y-0.5">
                <p>{popup.subtextLine1}</p>
                <p className="font-semibold text-[#F8E7CA]">{popup.subtextLine2}</p>
              </div>

              {/* Website Pill */}
              {popup.websiteUrl && (
                <a
                  href={`https://${popup.websiteUrl.replace(/^https?:\/\//, '')}`}
                  onClick={(e) => {
                    e.preventDefault();
                    handleClose();
                  }}
                  className="inline-flex items-center gap-1.5 px-3.5 py-1 sm:px-4 sm:py-1.5 rounded-full border border-[#D8B66A]/55 bg-[#2A0A0E]/65 hover:bg-[#3B1016] text-[11px] sm:text-xs font-semibold text-white transition-colors"
                >
                  <Globe size={13} className="text-[#E5BD67]" />
                  <span>{popup.websiteUrl}</span>
                </a>
              )}

              {/* Mobile-only Wheel placement */}
              {popup.showWheel !== false && (
                <div className="w-full py-0.5 md:hidden">
                  <CompactInviteWheel onNavigate={handleClose} />
                </div>
              )}

              {/* Gift Card: Your first 5 chats are free */}
              <div className="w-full rounded-xl sm:rounded-2xl border border-dashed border-[#D8B66A]/45 bg-[#2B090E]/55 px-3 py-2 sm:px-4 sm:py-2.5 space-y-1.5">
                <div className="text-xs sm:text-sm font-bold text-white">
                  {popup.offerTitle}
                </div>
                <div className="flex items-center justify-center gap-2 sm:gap-2.5">
                  {[1, 2, 3, 4, 5].map((n) => (
                    <span
                      key={n}
                      className="w-6 h-6 sm:w-8 sm:h-8 rounded-full bg-gradient-to-b from-[#FCE6A6] to-[#D4A44A] text-[#2F140A] font-extrabold text-xs sm:text-sm flex items-center justify-center shadow-[0_2px_10px_rgba(229,189,103,0.4)]"
                    >
                      {n}
                    </span>
                  ))}
                </div>
                <div className="text-[10px] sm:text-[11px] text-[#E7CFC0]/85 font-medium">
                  {popup.offerSubtitle}
                </div>
              </div>

              {/* Store Download Buttons */}
              <div className="w-full pt-0.5 flex justify-center">
                <AppDownloadButtons
                  compact
                  className="w-full"
                  iosTopText={popup.iosTopText}
                  iosTitle={popup.iosTitle}
                  iosUrl={popup.iosUrl}
                  androidTopText={popup.androidTopText}
                  androidTitle={popup.androidTitle}
                  androidUrl={popup.androidUrl}
                />
              </div>
            </div>

            {/* Desktop Right Column Wheel */}
            {popup.showWheel !== false && (
              <div className="hidden md:flex md:col-span-5 items-center justify-center">
                <CompactInviteWheel onNavigate={handleClose} />
              </div>
            )}
          </div>
        </div>
      </div>
    </div>,
    document.body
  );
}
