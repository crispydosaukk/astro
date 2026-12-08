'use client';

import React, { useState, useRef, useEffect } from 'react';
import { createPortal } from 'react-dom';
import Link from 'next/link';
import { User as UserIcon, Calendar, Phone, Plus, Check, Edit3, Users } from 'lucide-react';
import { useUserData } from '@/lib/useUserData';
import { useBirthProfiles, formatDisplayDob } from '@/context/BirthProfileContext';
import { auth } from '@/lib/firebase/config';
import { signOut as firebaseSignOut } from 'firebase/auth';
import { motion, AnimatePresence } from 'framer-motion';
import { useRouter } from 'next/navigation';
import { useCurrency } from '@/lib/CurrencyContext';

export default function UserDropdown() {
  const [isOpen, setIsOpen] = useState(false);
  const [showLogoutConfirm, setShowLogoutConfirm] = useState(false);
  const [mounted, setMounted] = useState(false);
  const dropdownRef = useRef<HTMLDivElement>(null);
  const { user, userData, loading } = useUserData();
  const { profiles, activeProfile, setActiveProfile, openProfileModal } = useBirthProfiles();
  const router = useRouter();
  const { formatPrice, currencyCode, setCurrencyCode } = useCurrency();

  useEffect(() => {
    setMounted(true);
  }, []);

  const handleLogout = async () => {
    try {
      await firebaseSignOut(auth);
      setIsOpen(false);
      setShowLogoutConfirm(false);
      router.push('/');
    } catch (error) {
      console.error('Logout failed:', error);
    }
  };

  useEffect(() => {
    const handleClickOutside = (event: MouseEvent) => {
      if (dropdownRef.current && !dropdownRef.current.contains(event.target as Node)) {
        setIsOpen(false);
      }
    };
    document.addEventListener('mousedown', handleClickOutside);
    return () => {
      document.removeEventListener('mousedown', handleClickOutside);
    };
  }, []);

  const fullName =
    activeProfile?.name ||
    userData?.name ||
    user?.displayName ||
    user?.email?.split('@')[0] ||
    (loading ? 'Loading...' : 'User');
  const phoneNumber =
    user?.phoneNumber || userData?.phone || userData?.phoneNumber || (loading ? '...' : '');
  const dobDisplay = formatDisplayDob(activeProfile?.dob || userData?.dob);
  const walletBalance = userData?.walletBalance || 0;

  return (
    <div className="relative" ref={dropdownRef}>
      <button
        onClick={() => setIsOpen(!isOpen)}
        className="flex items-center gap-2 px-2.5 py-1.5 rounded-full bg-[#EDE4D5] hover:bg-[#EDE4D5]/80 transition-colors border border-[#E5D9C8] focus:outline-none shadow-sm cursor-pointer"
        title="Profile & Birth Details"
      >
        <div className="flex items-center justify-center w-8 h-8 rounded-full bg-[#FFFDFC] text-[#713B32] text-sm">
          {activeProfile?.emoji ? <span>{activeProfile.emoji}</span> : <UserIcon size={16} />}
        </div>
        <div className="hidden sm:flex flex-col items-start pr-2 text-left leading-tight">
          <span className="text-xs font-extrabold text-[#292522] max-w-[110px] truncate">
            {activeProfile?.name || 'My Profile'}
          </span>
          {dobDisplay ? (
            <span className="text-[10px] font-semibold text-[#713B32]">
              DOB: {dobDisplay}
            </span>
          ) : (
            <span className="text-[10px] font-semibold text-[#6B5E55]">Profile</span>
          )}
        </div>
      </button>

      <AnimatePresence>
        {isOpen && (
          <motion.div
            initial={{ opacity: 0, y: 10 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: 10 }}
            transition={{ duration: 0.2 }}
            className="absolute right-0 mt-2 w-80 bg-[#FFFDFC] rounded-2xl shadow-2xl border border-[#E5D9C8] z-50 overflow-hidden"
          >
            {/* User Profile Header (Name, Phone Number & DOB) */}
            <div className="p-4 border-b border-[#E5D9C8] bg-[#F8F3EA] space-y-2.5">
              <div className="flex items-start justify-between gap-2">
                <div className="flex items-center gap-3 min-w-0">
                  <div className="w-11 h-11 rounded-full bg-[#EDE4D5] border border-[#E5D9C8] flex items-center justify-center flex-shrink-0 text-[#713B32] text-lg">
                    {activeProfile?.emoji ? <span>{activeProfile.emoji}</span> : <UserIcon size={20} />}
                  </div>
                  <div className="flex flex-col min-w-0">
                    <div className="flex items-center gap-1.5">
                      <h3 className="text-sm font-extrabold text-[#292522] truncate">{fullName}</h3>
                      {activeProfile?.type && (
                        <span className="px-1.5 py-0.5 rounded-full bg-[#EDE4D5] text-[#713B32] text-[9px] font-bold shrink-0">
                          {activeProfile.type}
                        </span>
                      )}
                    </div>
                    <p className="text-[11px] font-medium text-[#6B5E55] truncate flex items-center gap-1">
                      <Phone size={11} className="text-[#C9952B] shrink-0" />
                      <span>{phoneNumber || (loading ? 'Loading...' : 'No Phone Added')}</span>
                    </p>
                    <p className="text-[11px] font-semibold text-[#713B32] truncate flex items-center gap-1 mt-0.5">
                      <Calendar size={11} className="text-[#C9952B] shrink-0" />
                      <span>
                        {dobDisplay
                          ? `DOB: ${dobDisplay}${activeProfile?.time ? ` • ${activeProfile.time}` : ''}`
                          : 'DOB: Not added yet'}
                      </span>
                    </p>
                  </div>
                </div>
                {activeProfile && (
                  <button
                    type="button"
                    onClick={() => {
                      setIsOpen(false);
                      openProfileModal('edit', activeProfile);
                    }}
                    className="p-1.5 rounded-lg bg-[#FFFDFC] hover:bg-[#EDE4D5] text-[#713B32] border border-[#E5D9C8] shrink-0 cursor-pointer"
                    title="Edit Active Profile"
                  >
                    <Edit3 size={13} />
                  </button>
                )}
              </div>

              {/* Quick Active Birth Profile Switcher + Add Profile */}
              <div className="pt-2 border-t border-[#E5D9C8]/80 space-y-1.5">
                <div className="flex items-center justify-between">
                  <span className="text-[10px] font-bold text-[#6B5E55] uppercase tracking-wider flex items-center gap-1">
                    <Users size={11} className="text-[#C9952B]" />
                    Birth Profiles ({profiles.length})
                  </span>
                  <button
                    type="button"
                    onClick={() => {
                      setIsOpen(false);
                      openProfileModal('add');
                    }}
                    className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-[#713B32] hover:bg-[#5B2E27] text-white text-[10px] font-bold shadow-xs transition-colors cursor-pointer"
                  >
                    <Plus size={11} /> Add Profile
                  </button>
                </div>

                {profiles.length > 0 && (
                  <div className="max-h-32 overflow-y-auto space-y-1 pr-0.5">
                    {profiles.map((bp) => {
                      const isSel = activeProfile?.id === bp.id || bp.active;
                      return (
                        <button
                          key={bp.id}
                          type="button"
                          onClick={async () => {
                            await setActiveProfile(bp.id);
                          }}
                          className={`w-full flex items-center justify-between px-2.5 py-1.5 rounded-xl text-left text-xs transition-all border cursor-pointer ${
                            isSel
                              ? 'bg-[#FFFDFC] border-[#C9952B] text-[#292522] font-bold shadow-xs'
                              : 'bg-transparent border-transparent hover:bg-[#EDE4D5]/60 text-[#6B5E55]'
                          }`}
                        >
                          <div className="flex items-center gap-2 min-w-0">
                            <span className="text-sm shrink-0">{bp.emoji || '🌟'}</span>
                            <div className="min-w-0">
                              <div className="truncate text-[11px] font-bold text-[#292522]">
                                {bp.name} <span className="text-[9px] font-semibold text-[#713B32]">({bp.type})</span>
                              </div>
                              <div className="text-[9.5px] text-[#6B5E55] truncate">
                                {formatDisplayDob(bp.dob) || 'No DOB'}{bp.moonSign ? ` • ${bp.moonSign}` : ''}
                              </div>
                            </div>
                          </div>
                          {isSel && (
                            <span className="w-4 h-4 rounded-full bg-emerald-600 text-white flex items-center justify-center shrink-0">
                              <Check size={10} strokeWidth={3} />
                            </span>
                          )}
                        </button>
                      );
                    })}
                  </div>
                )}
              </div>
            </div>

            {/* Menu Items */}
            <div className="py-2 flex flex-col">
              <button
                type="button"
                onClick={() => {
                  setIsOpen(false);
                  openProfileModal('list');
                }}
                className="px-5 py-2.5 text-sm font-semibold text-[#292522] hover:bg-[#F8F3EA] hover:text-[#713B32] transition-colors flex items-center justify-between text-left cursor-pointer"
              >
                <span>Manage Birth Profiles</span>
                <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-[#EDE4D5] text-[#713B32]">
                  {profiles.length} {profiles.length === 1 ? 'Profile' : 'Profiles'}
                </span>
              </button>
              <Link
                href="/notifications"
                onClick={() => setIsOpen(false)}
                className="px-5 py-2.5 text-sm font-semibold text-[#292522] hover:bg-[#F8F3EA] hover:text-[#713B32] transition-colors text-left"
              >
                Notification
              </Link>
              <Link
                href="/wallet"
                onClick={() => setIsOpen(false)}
                className="px-5 py-2.5 text-sm font-semibold text-[#292522] hover:bg-[#F8F3EA] hover:text-[#713B32] transition-colors flex justify-between items-center"
              >
                <span>Wallet Transactions</span>
                <div className="px-2.5 py-1 rounded-lg bg-emerald-50 border border-emerald-200 flex flex-col items-end">
                  <span className="text-[9px] font-bold text-emerald-800 uppercase tracking-wider">
                    Balance
                  </span>
                  <span className="font-bold text-xs text-[#292522]">
                    {formatPrice(walletBalance)}
                  </span>
                </div>
              </Link>
              <Link
                href="/order-history"
                onClick={() => setIsOpen(false)}
                className="px-5 py-2.5 text-sm font-semibold text-[#292522] hover:bg-[#F8F3EA] hover:text-[#713B32] transition-colors text-left flex items-center justify-between"
              >
                <span>Order History</span>
              </Link>
              <Link
                href="/ai-consultations"
                onClick={() => setIsOpen(false)}
                className="px-5 py-2.5 text-sm font-semibold text-[#292522] hover:bg-[#F8F3EA] hover:text-[#713B32] transition-colors text-left flex items-center justify-between"
              >
                <span>AI Consultations</span>
                <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-[#C9952B]/20 text-[#C9952B]">
                  Voice & Reports
                </span>
              </Link>
              <Link
                href="/my-reports"
                onClick={() => setIsOpen(false)}
                className="px-5 py-2.5 text-sm font-semibold text-[#292522] hover:bg-[#F8F3EA] hover:text-[#713B32] transition-colors text-left"
              >
                My Reports
              </Link>
              <Link
                href="/customer-support"
                onClick={() => setIsOpen(false)}
                className="px-5 py-2.5 text-sm font-semibold text-[#292522] hover:bg-[#F8F3EA] hover:text-[#713B32] transition-colors text-left"
              >
                Customer Support Chat
              </Link>

              {/* Currency Selector */}
              <div className="px-5 py-2.5 flex items-center justify-between border-t border-b border-[#E5D9C8] bg-[#F8F3EA]">
                <span className="text-xs font-semibold text-[#6B5E55]">Currency</span>
                <div className="flex items-center gap-1 bg-[#FFFDFC] p-1 rounded-lg border border-[#E5D9C8] shadow-sm">
                  <button
                    onClick={() => setCurrencyCode('INR')}
                    className={`px-2.5 py-1 text-xs font-bold rounded-md transition-colors ${
                      currencyCode === 'INR'
                        ? 'bg-[#713B32] text-white'
                        : 'text-[#6B5E55] hover:text-[#292522]'
                    }`}
                  >
                    ₹ INR
                  </button>
                  <button
                    onClick={() => setCurrencyCode('USD')}
                    className={`px-2.5 py-1 text-xs font-bold rounded-md transition-colors ${
                      currencyCode === 'USD'
                        ? 'bg-[#713B32] text-white'
                        : 'text-[#6B5E55] hover:text-[#292522]'
                    }`}
                  >
                    $ USD
                  </button>
                </div>
              </div>

              <button
                onClick={() => {
                  setIsOpen(false);
                  setShowLogoutConfirm(true);
                }}
                className="px-5 py-2.5 text-sm font-bold text-red-600 hover:bg-red-50 transition-colors text-left"
              >
                Logout
              </button>
            </div>
          </motion.div>
        )}
      </AnimatePresence>

      {/* Logout Confirmation Modal Portaled to Body for Perfect Fullscreen Centering */}
      {mounted &&
        createPortal(
          <AnimatePresence>
            {showLogoutConfirm && (
              <div className="fixed inset-0 z-[99999] flex items-center justify-center p-4">
                <motion.div
                  initial={{ opacity: 0 }}
                  animate={{ opacity: 1 }}
                  exit={{ opacity: 0 }}
                  className="fixed inset-0 bg-black/60 backdrop-blur-sm"
                  onClick={() => setShowLogoutConfirm(false)}
                />
                <motion.div
                  initial={{ opacity: 0, scale: 0.92, y: 15 }}
                  animate={{ opacity: 1, scale: 1, y: 0 }}
                  exit={{ opacity: 0, scale: 0.92, y: 15 }}
                  transition={{ duration: 0.2, ease: 'easeOut' }}
                  className="bg-[#FFFDFC] border border-[#E5D9C8] rounded-3xl shadow-2xl w-full max-w-sm overflow-hidden relative z-10 mx-auto"
                >
                  <div className="p-6 text-center">
                    <div className="w-16 h-16 bg-red-100 text-red-600 rounded-full flex items-center justify-center mx-auto mb-4 shadow-inner">
                      <UserIcon size={28} />
                    </div>
                    <h3 className="text-xl font-bold text-[#292522] mb-1">Sign Out</h3>
                    <p className="text-[#6B5E55] text-sm">
                      Are you sure you want to sign out of your account?
                    </p>
                  </div>
                  <div className="flex border-t border-[#E5D9C8] bg-[#F8F3EA]">
                    <button
                      type="button"
                      onClick={() => setShowLogoutConfirm(false)}
                      className="flex-1 py-3.5 text-[#292522] font-semibold hover:bg-[#EDE4D5] transition-colors text-sm"
                    >
                      Cancel
                    </button>
                    <div className="w-px bg-[#E5D9C8]" />
                    <button
                      type="button"
                      onClick={handleLogout}
                      className="flex-1 py-3.5 text-red-600 font-bold hover:bg-red-50 transition-colors text-sm"
                    >
                      Yes, Sign out
                    </button>
                  </div>
                </motion.div>
              </div>
            )}
          </AnimatePresence>,
          document.body
        )}
    </div>
  );
}
