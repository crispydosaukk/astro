'use client';

import React, { useEffect, useState } from 'react';
import { createPortal } from 'react-dom';
import { motion, AnimatePresence } from 'framer-motion';
import {
  X,
  Plus,
  Check,
  Edit3,
  Trash2,
  Calendar,
  Clock,
  MapPin,
  Sparkles,
  User,
  Phone,
  ArrowLeft,
  Loader2,
} from 'lucide-react';
import { toast } from 'sonner';
import {
  PROFILE_RELATION_TYPES,
  WebBirthProfile,
  formatDisplayDob,
  to12HourDisplay,
  toDateInputValue,
  toTimeInputValue,
  useBirthProfiles,
} from '@/context/BirthProfileContext';
import { useUserData } from '@/lib/useUserData';
import CityLocationInput from '@/components/CityLocationInput';

export default function BirthProfileModal() {
  const {
    profiles,
    activeProfile,
    saving,
    modalOpen,
    modalMode,
    editingProfile,
    openProfileModal,
    closeProfileModal,
    setActiveProfile,
    addProfile,
    updateProfile,
    deleteProfile,
  } = useBirthProfiles();
  const { user, userData } = useUserData();

  const [mounted, setMounted] = useState(false);
  const [name, setName] = useState('');
  const [type, setType] = useState('Myself');
  const [gender, setGender] = useState('Male');
  const [dob, setDob] = useState('');
  const [time, setTime] = useState('12:00');
  const [place, setPlace] = useState('');
  const [lat, setLat] = useState('');
  const [lon, setLon] = useState('');
  const [setAsActive, setSetAsActive] = useState(true);

  useEffect(() => {
    setMounted(true);
  }, []);

  useEffect(() => {
    if (!modalOpen) return;
    if (modalMode === 'edit' && editingProfile) {
      setName(editingProfile.name || '');
      setType(editingProfile.type || 'Family');
      setGender(editingProfile.gender || 'Male');
      setDob(toDateInputValue(editingProfile.dob) || editingProfile.dob || '');
      setTime(toTimeInputValue(editingProfile.time));
      setPlace(editingProfile.place || '');
      setLat(editingProfile.lat || '');
      setLon(editingProfile.lon || '');
      setSetAsActive(true);
    } else if (modalMode === 'add') {
      setName('');
      setType(profiles.length === 0 ? 'Myself' : 'Family');
      setGender('Male');
      setDob('');
      setTime('12:00');
      setPlace('');
      setLat('');
      setLon('');
      setSetAsActive(true);
    }
  }, [modalOpen, modalMode, editingProfile, profiles.length]);

  if (!mounted || !modalOpen) return null;

  const customerPhone = user?.phoneNumber || userData?.phone || userData?.phoneNumber || '';

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!name.trim()) {
      toast.error('Please enter a name for this birth profile.');
      return;
    }
    if (!dob.trim()) {
      toast.error('Please select the Date of Birth.');
      return;
    }
    const cleanPlace = place.trim() || 'New Delhi, India';
    const displayDob = dob.trim();
    const formattedTime = to12HourDisplay(time);

    try {
      if (modalMode === 'edit' && editingProfile) {
        await updateProfile(editingProfile.id, {
          name: name.trim(),
          type,
          gender,
          dob: displayDob,
          time: formattedTime,
          place: cleanPlace,
          lat,
          lon,
          setAsActive,
        });
        toast.success(`Updated birth profile for ${name.trim()}!`);
      } else {
        await addProfile({
          name: name.trim(),
          type,
          gender,
          dob: displayDob,
          time: formattedTime,
          place: cleanPlace,
          lat,
          lon,
          setAsActive,
        });
        toast.success(`Added birth profile for ${name.trim()}!`);
      }
      openProfileModal('list');
    } catch (err: any) {
      toast.error(err?.message || 'Failed to save birth profile.');
    }
  };

  const handleActivate = async (p: WebBirthProfile) => {
    await setActiveProfile(p.id);
    toast.success(`Switched active profile to ${p.name} (${p.type})`);
    closeProfileModal();
  };

  const handleDelete = async (p: WebBirthProfile) => {
    await deleteProfile(p.id);
    toast.success(`Removed profile ${p.name}`);
  };

  return createPortal(
    <AnimatePresence>
      <div className="fixed inset-0 z-[100000] flex items-center justify-center p-3 sm:p-4">
        <motion.div
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          className="fixed inset-0 bg-black/60 backdrop-blur-sm"
          onClick={closeProfileModal}
        />

        <motion.div
          initial={{ opacity: 0, scale: 0.94, y: 14 }}
          animate={{ opacity: 1, scale: 1, y: 0 }}
          exit={{ opacity: 0, scale: 0.94, y: 14 }}
          transition={{ duration: 0.18, ease: 'easeOut' }}
          className="relative z-10 w-full max-w-lg max-h-[90vh] flex flex-col bg-[#FFFDFC] text-[#292522] border border-[#E5D9C8] rounded-3xl shadow-2xl overflow-hidden"
        >
          {/* Header */}
          <div className="px-5 py-4 bg-gradient-to-r from-[#713B32] to-[#562922] text-white flex items-center justify-between shrink-0">
            <div className="flex items-center gap-2.5 min-w-0">
              {modalMode !== 'list' ? (
                <button
                  type="button"
                  onClick={() => openProfileModal('list')}
                  className="p-1.5 rounded-full hover:bg-white/15 text-white transition-colors cursor-pointer"
                  title="Back to Profiles"
                >
                  <ArrowLeft size={18} />
                </button>
              ) : (
                <div className="w-9 h-9 rounded-full bg-white/15 border border-[#C9952B]/60 flex items-center justify-center text-base shrink-0">
                  {activeProfile?.emoji || '🧘'}
                </div>
              )}
              <div className="min-w-0">
                <h3 className="font-extrabold text-base truncate">
                  {modalMode === 'add'
                    ? 'Add Birth Profile'
                    : modalMode === 'edit'
                    ? 'Edit Birth Profile'
                    : 'Birth Profiles & Kundli Switcher'}
                </h3>
                <p className="text-[11px] text-white/80 truncate">
                  {modalMode === 'list'
                    ? 'Select or add family profiles for personalized AI Chat & Remedies'
                    : 'Accurate DOB, Time & Place calculates Lagna, Rashi & Dasha'}
                </p>
              </div>
            </div>
            <button
              type="button"
              onClick={closeProfileModal}
              className="p-1.5 rounded-full hover:bg-white/15 text-white/90 hover:text-white transition-colors cursor-pointer"
            >
              <X size={18} />
            </button>
          </div>

          {/* Account Summary Bar */}
          {modalMode === 'list' && (
            <div className="px-5 py-3 bg-[#F8F3EA] border-b border-[#E5D9C8] flex flex-wrap items-center justify-between gap-2 text-xs shrink-0">
              <div className="flex flex-wrap items-center gap-3 text-[#292522]">
                <span className="inline-flex items-center gap-1 font-bold text-[#713B32]">
                  <User size={13} className="text-[#C9952B]" />
                  {activeProfile?.name || userData?.name || user?.displayName || 'Guest'}
                </span>
                {customerPhone && (
                  <span className="inline-flex items-center gap-1 text-[#6B5E55] font-medium">
                    <Phone size={12} className="text-[#C9952B]" />
                    {customerPhone}
                  </span>
                )}
                {activeProfile?.dob && (
                  <span className="inline-flex items-center gap-1 text-[#6B5E55] font-medium">
                    <Calendar size={12} className="text-[#C9952B]" />
                    {formatDisplayDob(activeProfile.dob)}
                  </span>
                )}
              </div>
              <button
                type="button"
                onClick={() => openProfileModal('add')}
                className="inline-flex items-center gap-1 px-3 py-1.5 rounded-xl bg-[#713B32] hover:bg-[#5B2E27] text-white font-bold text-xs shadow-sm transition-colors cursor-pointer"
              >
                <Plus size={14} /> Add Profile
              </button>
            </div>
          )}

          {/* Body */}
          <div className="p-5 overflow-y-auto flex-1 space-y-3">
            {modalMode === 'list' ? (
              <>
                {profiles.length === 0 ? (
                  <div className="p-6 text-center rounded-2xl bg-[#FAF6F0] border border-dashed border-[#C9952B]/60 space-y-3">
                    <div className="text-3xl">🕉️</div>
                    <div>
                      <h4 className="font-bold text-sm text-[#713B32]">No Birth Profiles Added Yet</h4>
                      <p className="text-xs text-[#6B5E55] mt-1">
                        Add your own birth details and family profiles (Partner, Child, Parents) to get instant personalized predictions in AI Chat and Remedies.
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={() => openProfileModal('add')}
                      className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-[#713B32] text-white font-bold text-xs cursor-pointer"
                    >
                      <Plus size={14} /> Add First Birth Profile
                    </button>
                  </div>
                ) : (
                  <div className="space-y-2.5">
                    {profiles.map((p) => {
                      const isActive = activeProfile?.id === p.id || p.active;
                      return (
                        <div
                          key={p.id}
                          onClick={() => handleActivate(p)}
                          className={`p-3.5 rounded-2xl border transition-all cursor-pointer ${
                            isActive
                              ? 'bg-gradient-to-r from-[#FFF8E7] to-[#FDF6E4] border-[#C9952B] shadow-sm'
                              : 'bg-white border-[#E5D9C8] hover:border-[#C9952B]/60 hover:bg-[#FAF6F0]/60'
                          }`}
                        >
                          <div className="flex items-start justify-between gap-3">
                            <div className="flex items-start gap-3 min-w-0">
                              <div className="w-10 h-10 rounded-full bg-[#EDE4D5] flex items-center justify-center text-lg shrink-0 border border-[#E5D9C8]">
                                {p.emoji || '🌟'}
                              </div>
                              <div className="min-w-0 space-y-1">
                                <div className="flex items-center gap-1.5 flex-wrap">
                                  <span className="font-extrabold text-sm text-[#292522] truncate">
                                    {p.name}
                                  </span>
                                  <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-[#EDE4D5] text-[#713B32]">
                                    {p.type}
                                  </span>
                                  {isActive && (
                                    <span className="inline-flex items-center gap-0.5 px-2 py-0.5 rounded-full text-[10px] font-extrabold bg-emerald-600 text-white">
                                      <Check size={10} strokeWidth={3} /> Active
                                    </span>
                                  )}
                                </div>
                                <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-[11px] text-[#6B5E55]">
                                  <span className="inline-flex items-center gap-1">
                                    <Calendar size={11} className="text-[#C9952B]" />
                                    {formatDisplayDob(p.dob) || 'DOB not set'}
                                  </span>
                                  <span className="inline-flex items-center gap-1">
                                    <Clock size={11} className="text-[#C9952B]" />
                                    {p.time || '12:00 PM'}
                                  </span>
                                  <span className="inline-flex items-center gap-1 truncate max-w-[200px]">
                                    <MapPin size={11} className="text-[#C9952B] shrink-0" />
                                    <span className="truncate">{p.place || 'India'}</span>
                                  </span>
                                </div>
                                {(p.zodiac || p.moonSign || p.nakshatra) && (
                                  <div className="flex flex-wrap gap-1.5 pt-0.5">
                                    {p.moonSign && (
                                      <span className="px-2 py-0.5 rounded-md bg-[#F8F3EA] border border-[#E5D9C8] text-[10px] font-semibold text-[#713B32]">
                                        🌙 {p.moonSign}
                                      </span>
                                    )}
                                    {p.nakshatra && (
                                      <span className="px-2 py-0.5 rounded-md bg-[#F8F3EA] border border-[#E5D9C8] text-[10px] font-semibold text-[#713B32]">
                                        ⭐ {p.nakshatra}
                                      </span>
                                    )}
                                  </div>
                                )}
                              </div>
                            </div>

                            <div
                              className="flex items-center gap-1 shrink-0"
                              onClick={(e) => e.stopPropagation()}
                            >
                              <button
                                type="button"
                                onClick={() => openProfileModal('edit', p)}
                                className="p-1.5 rounded-lg text-[#6B5E55] hover:text-[#713B32] hover:bg-[#EDE4D5] transition-colors cursor-pointer"
                                title="Edit Profile"
                              >
                                <Edit3 size={14} />
                              </button>
                              {profiles.length > 1 && (
                                <button
                                  type="button"
                                  onClick={() => handleDelete(p)}
                                  className="p-1.5 rounded-lg text-rose-500 hover:text-rose-700 hover:bg-rose-50 transition-colors cursor-pointer"
                                  title="Delete Profile"
                                >
                                  <Trash2 size={14} />
                                </button>
                              )}
                            </div>
                          </div>
                        </div>
                      );
                    })}
                  </div>
                )}
              </>
            ) : (
              <form onSubmit={handleSave} className="space-y-4 text-xs">
                {/* Relation Type Selector */}
                <div>
                  <label className="block text-[11px] font-bold text-[#713B32] uppercase tracking-wider mb-1.5">
                    Relationship
                  </label>
                  <div className="grid grid-cols-3 gap-2">
                    {PROFILE_RELATION_TYPES.map((rel) => {
                      const selected = type.toLowerCase() === rel.label.toLowerCase();
                      return (
                        <button
                          key={rel.label}
                          type="button"
                          onClick={() => setType(rel.label)}
                          className={`flex items-center justify-center gap-1.5 py-2 px-2 rounded-xl border text-xs font-bold transition-all cursor-pointer ${
                            selected
                              ? 'bg-[#713B32] text-white border-[#713B32] shadow-sm'
                              : 'bg-[#FAF6F0] text-[#292522] border-[#E5D9C8] hover:border-[#C9952B]'
                          }`}
                        >
                          <span>{rel.emoji}</span>
                          <span>{rel.label}</span>
                        </button>
                      );
                    })}
                  </div>
                </div>

                {/* Name & Gender */}
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div>
                    <label className="block font-bold text-[#292522] mb-1">Full Name *</label>
                    <input
                      type="text"
                      required
                      value={name}
                      onChange={(e) => setName(e.target.value)}
                      placeholder="e.g. Jyothi Sharma"
                      className="w-full px-3 py-2 rounded-xl bg-white border border-[#E5D9C8] text-xs font-medium focus:border-[#713B32] outline-none"
                    />
                  </div>
                  <div>
                    <label className="block font-bold text-[#292522] mb-1">Gender</label>
                    <select
                      value={gender}
                      onChange={(e) => setGender(e.target.value)}
                      className="w-full px-3 py-2 rounded-xl bg-white border border-[#E5D9C8] text-xs font-medium focus:border-[#713B32] outline-none"
                    >
                      <option value="Male">Male</option>
                      <option value="Female">Female</option>
                      <option value="Other">Other</option>
                    </select>
                  </div>
                </div>

                {/* DOB & Time */}
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div>
                    <label className="block font-bold text-[#292522] mb-1">Date of Birth *</label>
                    <input
                      type="date"
                      required
                      value={dob}
                      onChange={(e) => setDob(e.target.value)}
                      className="w-full px-3 py-2 rounded-xl bg-white border border-[#E5D9C8] text-xs font-medium focus:border-[#713B32] outline-none"
                    />
                  </div>
                  <div>
                    <label className="block font-bold text-[#292522] mb-1">Time of Birth</label>
                    <input
                      type="time"
                      value={time}
                      onChange={(e) => setTime(e.target.value)}
                      className="w-full px-3 py-2 rounded-xl bg-white border border-[#E5D9C8] text-xs font-medium focus:border-[#713B32] outline-none"
                    />
                  </div>
                </div>

                {/* Birth Place */}
                <div>
                  <CityLocationInput
                    label="Place of Birth"
                    value={place}
                    onChange={(city, details) => {
                      setPlace(city);
                      if (details?.lat) setLat(details.lat);
                      if (details?.lon) setLon(details.lon);
                    }}
                    placeholder="Type city e.g. Hyderabad, India"
                  />
                </div>

                {/* Set as active */}
                <label className="flex items-center gap-2 p-3 rounded-xl bg-[#F8F3EA] border border-[#E5D9C8] cursor-pointer">
                  <input
                    type="checkbox"
                    checked={setAsActive}
                    onChange={(e) => setSetAsActive(e.target.checked)}
                    className="accent-[#713B32] w-4 h-4"
                  />
                  <span className="font-semibold text-[#292522]">
                    Use as active profile immediately for AI Chat, Kundli & Remedies
                  </span>
                </label>

                <div className="flex gap-2.5 pt-1">
                  <button
                    type="button"
                    onClick={() => openProfileModal('list')}
                    className="flex-1 py-2.5 rounded-xl border border-[#E5D9C8] text-[#6B5E55] font-bold hover:bg-[#F8F3EA] transition-colors cursor-pointer"
                  >
                    Cancel
                  </button>
                  <button
                    type="submit"
                    disabled={saving}
                    className="flex-1 py-2.5 rounded-xl bg-[#713B32] hover:bg-[#5B2E27] text-white font-bold flex items-center justify-center gap-1.5 shadow-md transition-colors disabled:opacity-60 cursor-pointer"
                  >
                    {saving ? <Loader2 size={14} className="animate-spin" /> : <Sparkles size={14} />}
                    <span>{modalMode === 'edit' ? 'Save Changes' : 'Save & Activate'}</span>
                  </button>
                </div>
              </form>
            )}
          </div>
        </motion.div>
      </div>
    </AnimatePresence>,
    document.body
  );
}
