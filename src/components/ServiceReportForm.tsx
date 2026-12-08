'use client';

import React, { useState, useEffect, useRef } from 'react';
import Link from 'next/link';
import { ArrowRight, Lock, Loader2, Bot, Wallet, Users, Plus } from 'lucide-react';
import type { LucideIcon } from 'lucide-react';
import CityLocationInput from '@/components/CityLocationInput';
import { useRouter } from 'next/navigation';
import { toast } from 'sonner';
import { db } from '@/lib/firebase/config';
import { collection, addDoc, serverTimestamp } from 'firebase/firestore';
import { useUserData } from '@/lib/useUserData';
import { useBirthProfiles, formatDisplayDob, toDateInputValue, toTimeInputValue } from '@/context/BirthProfileContext';
import { getHomepageContent } from '@/lib/cms';
import { useCurrency } from '@/lib/CurrencyContext';
import { getActiveCustomerProfile, saveActiveCustomerProfile } from '@/lib/customerProfile';

interface ServiceReportFormProps {
  titleText: string;
  highlightText: string;
  subtitle: string;
  buttonText: string;
  Icon: LucideIcon;
  premiumInfo?: string;
  serviceId?: string;
}

import { loadRazorpayScript } from '@/lib/razorpay';

export default function ServiceReportForm({
  titleText,
  highlightText,
  subtitle,
  buttonText,
  Icon,
  premiumInfo,
  serviceId,
}: ServiceReportFormProps) {
  const [dob, setDob] = useState('');
  const [time, setTime] = useState('');
  const [place, setPlace] = useState('');



  const [isSubmitting, setIsSubmitting] = useState(false);
  const router = useRouter();

  const { user, userData, loading } = useUserData();
  const { profiles, activeProfile, setActiveProfile, openProfileModal } = useBirthProfiles();
  const { convertPrice, currencyCode, formatPrice } = useCurrency();

  const [price, setPrice] = useState<number | null>(null);
  const [priceUSD, setPriceUSD] = useState<number | null>(null);

  // Restore active birth profile immediately when selected or updated
  useEffect(() => {
    if (activeProfile) {
      if (activeProfile.dob) setDob(toDateInputValue(activeProfile.dob) || activeProfile.dob);
      if (activeProfile.time) setTime(toTimeInputValue(activeProfile.time));
      if (activeProfile.place) setPlace(activeProfile.place);
      return;
    }

    const profile = getActiveCustomerProfile(userData);
    if (profile.dob) setDob((prev) => prev || toDateInputValue(profile.dob) || profile.dob);
    if (profile.tob) setTime((prev) => prev || toTimeInputValue(profile.tob));
    if (profile.pob) setPlace((prev) => prev || profile.pob);

    try {
      const key = serviceId ? `draft_report_${serviceId}` : 'draft_report';
      const saved = localStorage.getItem(key) || localStorage.getItem('draft_report');
      if (saved) {
        const parsed = JSON.parse(saved);
        if (parsed.dob) setDob(parsed.dob);
        if (parsed.time) setTime(parsed.time);
        if (parsed.place) setPlace(parsed.place);
      }
    } catch (e) {
      console.error('Error loading draft form:', e);
    }
  }, [serviceId, userData, activeProfile]);

  const saveDraft = (newDob: string, newTime: string, newPlace: string) => {
    try {
      const data = { dob: newDob, time: newTime, place: newPlace };
      if (serviceId) {
        localStorage.setItem(`draft_report_${serviceId}`, JSON.stringify(data));
      }
      localStorage.setItem('draft_report', JSON.stringify(data));
      saveActiveCustomerProfile({ dob: newDob, tob: newTime, pob: newPlace });
    } catch (e) {
      console.error('Error saving draft form:', e);
    }
  };

  useEffect(() => {
    if (!serviceId) return;
    let isMounted = true;
    getHomepageContent()
      .then((content) => {
        if (!isMounted) return;
        let p = 99;
        let pUsd = 1.99;
        if (content?.services?.items) {
          const item = content.services.items.find((i) => i.id === serviceId);
          if (item) {
            if (item.price !== undefined) p = item.price;
            if (item.priceUSD !== undefined) pUsd = item.priceUSD;
          }
        }
        setPrice(p);
        setPriceUSD(pUsd);
      })
      .catch(console.error);

    return () => {
      isMounted = false;
    };
  }, [serviceId]);


  const handleSubmit = async () => {
    if (!dob || !time || !place) {
      toast.error('Please fill in all birth details');
      return;
    }

    if (!user) {
      saveDraft(dob, time, place);
      const returnUrl =
        typeof window !== 'undefined'
          ? `${window.location.pathname}#get-report`
          : '/remedies';
      router.push(`/sign-up-login-screen?redirect=${encodeURIComponent(returnUrl)}`);
      return;
    }

    const reportAmount = price || 99;
    const walletBalance = Number(userData?.walletBalance) || 0;
    const returnUrl =
      typeof window !== 'undefined'
        ? `${window.location.pathname}#get-report`
        : '/remedies';

    // Check if wallet balance is insufficient
    if (walletBalance < reportAmount) {
      saveDraft(dob, time, place);
      toast.error(
        `Insufficient balance in wallet (${formatPrice(walletBalance)} available, ${formatPrice(reportAmount)} required). Redirecting to recharge wallet...`
      );
      router.push(`/wallet?redirect=${encodeURIComponent(returnUrl)}`);
      return;
    }

    // Wallet balance is sufficient -> Directly deduct and generate without gateway modal
    setIsSubmitting(true);
    try {
      const deductRes = await fetch('/api/deduct-service-wallet', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          userId: user.uid,
          userEmail: user.email || '',
          amount: reportAmount,
          serviceId: serviceId || 'service-report',
          serviceTitle: `${titleText} ${highlightText}`,
          serviceType: 'report',
          details: { dob, time, place },
          currency: currencyCode.toLowerCase(),
        }),
      });

      const data = await deductRes.json();
      if (!deductRes.ok) {
        throw new Error(data.error || 'Failed to process wallet payment');
      }

      toast.success(
        `Report generated successfully! ${formatPrice(reportAmount)} deducted from your wallet.`
      );
      router.push('/my-reports');
    } catch (error: any) {
      console.error(error);
      toast.error(error.message || 'Failed to submit request. Please try again.');
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <section id="get-report" className="pt-4 pb-12 bg-[#F8F3EA]">
      <div className="max-w-2xl mx-auto px-6 lg:px-10">
        <div className="text-center mb-6">
          <h2 className="text-3xl font-bold text-[#292522] mb-2">
            {titleText} <span className="text-gradient-gold">{highlightText}</span>
          </h2>
          <p className="text-[#6B5E55] font-medium">{subtitle}</p>
        </div>
        <div className="relative rounded-3xl border border-[#E5D9C8] bg-[#FFFDFC] p-8 sm:p-10 shadow-xl overflow-hidden text-[#292522]">
          {profiles.length > 0 && (
            <div className="mb-5 p-3 rounded-2xl bg-[#F8F3EA] border border-[#E5D9C8] flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-1.5 overflow-x-auto">
                <Users size={14} className="text-[#C9952B] shrink-0" />
                {profiles.map((bp) => {
                  const isSel = activeProfile?.id === bp.id || bp.active;
                  return (
                    <button
                      key={bp.id}
                      type="button"
                      onClick={() => setActiveProfile(bp.id)}
                      className={`px-2.5 py-1 rounded-full text-xs font-bold whitespace-nowrap border flex items-center gap-1 cursor-pointer transition-all ${
                        isSel
                          ? 'bg-[#713B32] text-white border-[#713B32]'
                          : 'bg-white text-[#292522] border-[#E5D9C8] hover:border-[#C9952B]'
                      }`}
                    >
                      <span>{bp.emoji}</span>
                      <span>{bp.name}</span>
                      {bp.dob && <span className="opacity-75 text-[10px]">({formatDisplayDob(bp.dob)})</span>}
                    </button>
                  );
                })}
              </div>
              <button
                type="button"
                onClick={() => openProfileModal('add')}
                className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-[#713B32] text-white text-xs font-bold hover:bg-[#5B2E27] cursor-pointer"
              >
                <Plus size={12} /> Add Profile
              </button>
            </div>
          )}
          <div className="space-y-5">
            <div>
              <label className="block text-sm font-bold text-[#292522] mb-2">Date of Birth</label>
              <input
                type="date"
                value={dob}
                onChange={(e) => {
                  setDob(e.target.value);
                  saveDraft(e.target.value, time, place);
                }}
                onClick={(e) => (e.target as HTMLInputElement).showPicker?.()}
                className="w-full px-4 py-3 rounded-xl bg-[#FFFDFC] border border-[#E5D9C8] text-[#292522] focus:border-[#B88A44] outline-none text-sm transition-all cursor-pointer shadow-sm font-medium"
              />
            </div>
            <div>
              <label className="block text-sm font-bold text-[#292522] mb-2">Time of Birth</label>
              <input
                type="time"
                value={time}
                onChange={(e) => {
                  setTime(e.target.value);
                  saveDraft(dob, e.target.value, place);
                }}
                onClick={(e) => (e.target as HTMLInputElement).showPicker?.()}
                className="w-full px-4 py-3 rounded-xl bg-[#FFFDFC] border border-[#E5D9C8] text-[#292522] focus:border-[#B88A44] outline-none text-sm transition-all cursor-pointer shadow-sm font-medium"
              />
            </div>
            <div>
              <label className="block text-sm font-bold text-[#292522] mb-2">Place of Birth</label>
              <CityLocationInput
                placeholder="e.g. New Delhi, Mumbai, Bengaluru..."
                value={place}
                onChange={(val) => {
                  setPlace(val);
                  saveDraft(dob, time, val);
                }}
                required
              />
            </div>

            {premiumInfo && (
              <div className="rounded-2xl bg-[#EDE4D5] border border-[#E5D9C8] p-4 flex items-start gap-3">
                <Lock size={16} className="text-[#713B32] flex-shrink-0 mt-0.5" />
                <div>
                  <p className="text-sm font-bold text-[#292522]">Premium Report</p>
                  <p className="text-xs text-[#6B5E55] mt-0.5">{premiumInfo}</p>
                </div>
              </div>
            )}

            {user && (
              <div
                className={`rounded-2xl p-4 border flex items-center justify-between gap-3 ${
                  (Number(userData?.walletBalance) || 0) >= (price || 99)
                    ? 'bg-emerald-50 border-emerald-200 text-emerald-900'
                    : 'bg-amber-50 border-amber-200 text-amber-900'
                }`}
              >
                <div className="flex items-center gap-3">
                  <div
                    className={`p-2 rounded-xl ${
                      (Number(userData?.walletBalance) || 0) >= (price || 99)
                        ? 'bg-emerald-100 text-emerald-700'
                        : 'bg-amber-100 text-amber-700'
                    }`}
                  >
                    <Wallet size={18} />
                  </div>
                  <div>
                    <div className="flex items-center gap-2">
                      <span className="text-xs font-semibold text-[#6B5E55]">Wallet Balance:</span>
                      <span className="text-sm font-bold text-[#292522]">
                        {formatPrice(Number(userData?.walletBalance) || 0)}
                      </span>
                    </div>
                    <p className="text-[11px] text-[#6B5E55] mt-0.5">
                      {(Number(userData?.walletBalance) || 0) >= (price || 99)
                        ? '✓ Sufficient balance. Will be deducted directly without payment gateway.'
                        : `⚠️ Insufficient balance (${formatPrice(price || 99)} required). Please recharge.`}
                    </p>
                  </div>
                </div>
                {(Number(userData?.walletBalance) || 0) < (price || 99) && (
                  <Link
                    href={`/wallet?redirect=${encodeURIComponent(
                      typeof window !== 'undefined'
                        ? `${window.location.pathname}#get-report`
                        : '/remedies'
                    )}`}
                    onClick={() => saveDraft(dob, time, place)}
                    className="px-3 py-1.5 rounded-xl text-xs font-bold bg-[#713B32] text-white hover:bg-[#5a2e27] whitespace-nowrap transition-colors shadow-sm"
                  >
                    + Recharge
                  </Link>
                )}
              </div>
            )}

            {!user && !loading ? (
              <button
                onClick={() => {
                  saveDraft(dob, time, place);
                  const returnUrl =
                    typeof window !== 'undefined'
                      ? `${window.location.pathname}#get-report`
                      : '/remedies';
                  router.push(`/sign-up-login-screen?redirect=${encodeURIComponent(returnUrl)}`);
                }}
                className="w-full flex items-center justify-center gap-2 py-3.5 mt-4 rounded-xl font-bold gold-gradient-bg text-white hover:opacity-95 transition-all shadow-md"
              >
                <Lock size={16} /> Sign In to Continue <ArrowRight size={16} />
              </button>
            ) : (
              <button
                onClick={handleSubmit}
                disabled={isSubmitting || loading}
                className="w-full flex items-center justify-center gap-2 py-3.5 mt-4 rounded-xl font-bold gold-gradient-bg text-white hover:opacity-95 transition-all shadow-md disabled:opacity-50"
              >
                {isSubmitting || loading ? (
                  <span className="flex items-center gap-2">
                    <Loader2 className="animate-spin" size={16} />{' '}
                    {loading ? 'Loading...' : 'Processing & Deducting...'}
                  </span>
                ) : (Number(userData?.walletBalance) || 0) >= (price || 99) ? (
                  <>
                    <Icon size={16} /> {buttonText}{' '}
                    {price !== null
                      ? `— ${formatPrice(price, priceUSD !== null ? priceUSD : undefined)} (Pay from Wallet)`
                      : '(Pay from Wallet)'}
                    <ArrowRight size={16} />
                  </>
                ) : (
                  <>
                    <Wallet size={16} /> Recharge Wallet to Generate{' '}
                    {price !== null
                      ? `(${formatPrice(price, priceUSD !== null ? priceUSD : undefined)})`
                      : ''}
                    <ArrowRight size={16} />
                  </>
                )}
              </button>
            )}

            {/* Option to Contact Astrologer */}
            <div className="pt-4 mt-4 border-t border-[#E5D9C8] flex flex-col md:flex-row items-center justify-between gap-3 text-center md:text-left">
              <div>
                <p className="text-xs font-bold text-[#292522]">Prefer Instant Live Guidance?</p>
                <p className="text-[11px] text-[#6B5E55]">
                  Consult 24x7 AI Expert Astrologers or connect with verified Human Astrologers.
                </p>
              </div>
              <div className="flex items-center gap-2 flex-wrap justify-center">
                <Link
                  href="/talk-to-ai-astrologer"
                  className="px-3.5 py-2 rounded-xl text-xs font-bold bg-gradient-to-r from-[#C9952B] to-[#b08022] hover:from-[#b08022] hover:to-[#966b1a] text-white shadow-sm hover:shadow transition-all flex items-center gap-1.5 whitespace-nowrap"
                >
                  <Bot size={13} className="animate-pulse" /> AI Expert Astrologer →
                </Link>
                <Link
                  href="/talk-to-astrologer"
                  className="px-3.5 py-2 rounded-xl text-xs font-bold bg-[#EDE4D5] border border-[#E5D9C8] text-[#713B32] hover:bg-[#EDE4D5]/80 transition-colors whitespace-nowrap"
                >
                  Consult Astrologer →
                </Link>
              </div>
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}
