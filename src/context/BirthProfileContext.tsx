'use client';

import React, { createContext, useCallback, useContext, useEffect, useState } from 'react';
import { useUserData } from '@/lib/useUserData';
import { calculateBirthChartData } from '@/lib/vedicAstrologyEngine';
import {
  getProfilesStorageKey,
  saveActiveCustomerProfile,
} from '@/lib/customerProfile';

export interface WebBirthProfile {
  id: string;
  name: string;
  type: string; // 'Myself' | 'Partner' | 'Child' | 'Parent' | 'Family' | 'Other'
  gender?: string; // 'Male' | 'Female' | 'Other'
  dob: string;
  time: string;
  place: string;
  lat?: string;
  lon?: string;
  zodiac: string;
  sign: string;
  moonSign: string;
  nakshatra: string;
  emoji: string;
  color: string;
  active: boolean;
  createdAt?: string;
  updatedAt?: string;
}

export const PROFILE_RELATION_TYPES = [
  { label: 'Myself', emoji: '🧘', color: '#C9A84C' },
  { label: 'Partner', emoji: '❤️', color: '#FF6B6B' },
  { label: 'Child', emoji: '👶', color: '#4FC3F7' },
  { label: 'Parent', emoji: '👴', color: '#9370DB' },
  { label: 'Family', emoji: '👨‍👩‍👧', color: '#2D9E6B' },
  { label: 'Other', emoji: '✨', color: '#FFB347' },
] as const;

export function getRelationMeta(type?: string) {
  const match = PROFILE_RELATION_TYPES.find(
    (r) => r.label.toLowerCase() === (type || '').trim().toLowerCase()
  );
  return match || { label: type || 'Family', emoji: '🌟', color: '#C9A84C' };
}

export function formatDisplayDob(dob?: string | null): string {
  if (!dob || /not\s+specified|sign\s+in/i.test(dob)) return '';
  const clean = dob.trim().split('T')[0];
  const ymd = clean.match(/^(\d{4})[\/\-\.](\d{1,2})[\/\-\.](\d{1,2})$/);
  if (ymd) {
    return `${ymd[3].padStart(2, '0')}/${ymd[2].padStart(2, '0')}/${ymd[1]}`;
  }
  return clean;
}

export function toDateInputValue(dob?: string | null): string {
  if (!dob || /not\s+specified|sign\s+in/i.test(dob)) return '';
  const clean = dob.trim().split('T')[0];
  if (/^\d{4}-\d{2}-\d{2}$/.test(clean)) return clean;
  const dmy = clean.match(/^(\d{1,2})[\/\-\.](\d{1,2})[\/\-\.](\d{4})$/);
  if (dmy) {
    return `${dmy[3]}-${dmy[2].padStart(2, '0')}-${dmy[1].padStart(2, '0')}`;
  }
  return '';
}

export function toTimeInputValue(timeStr?: string | null): string {
  if (!timeStr) return '12:00';
  const s = timeStr.trim().toUpperCase();
  const m = s.match(/^(\d{1,2}):(\d{1,2})(?:\s*(AM|PM))?$/);
  if (!m) return '12:00';
  let h = parseInt(m[1], 10);
  const min = parseInt(m[2], 10);
  const mer = m[3];
  if (mer === 'PM' && h < 12) h += 12;
  if (mer === 'AM' && h === 12) h = 0;
  return `${String(Math.min(23, Math.max(0, h))).padStart(2, '0')}:${String(Math.min(59, Math.max(0, min))).padStart(2, '0')}`;
}

export function to12HourDisplay(time24?: string | null): string {
  if (!time24) return '12:00 PM';
  const s = time24.trim().toUpperCase();
  if (/AM|PM/.test(s)) return s;
  const m = s.match(/^(\d{1,2}):(\d{1,2})/);
  if (!m) return '12:00 PM';
  const h = parseInt(m[1], 10);
  const min = parseInt(m[2], 10);
  const period = h >= 12 ? 'PM' : 'AM';
  const h12 = h % 12 === 0 ? 12 : h % 12;
  return `${String(h12).padStart(2, '0')}:${String(min).padStart(2, '0')} ${period}`;
}

function computeClientAstroSigns(data: {
  name: string;
  dob: string;
  time?: string;
  place?: string;
  gender?: string;
  lat?: string;
  lon?: string;
}) {
  let zodiac = 'Scorpio';
  let moonSign = 'Cancer';
  let nakshatra = 'Pushya';
  if (data.dob && !/not\s+specified|sign\s+in/i.test(data.dob)) {
    try {
      const chart = calculateBirthChartData(
        data.dob,
        data.time || '12:00 PM',
        data.place || 'New Delhi, India',
        data.lat || '28.6139',
        data.lon || '77.2090',
        data.name || 'Devotee',
        data.gender || 'Male'
      );
      if (chart) {
        if (chart.ascendant) zodiac = chart.ascendant;
        if (chart.moonSign) moonSign = chart.moonSign;
        if (chart.nakshatra) nakshatra = chart.nakshatra;
      }
    } catch {
      // keep safe defaults
    }
  }
  return { zodiac, sign: zodiac, moonSign, nakshatra };
}

export type ProfileModalMode = 'list' | 'add' | 'edit';

interface BirthProfileContextType {
  profiles: WebBirthProfile[];
  activeProfile: WebBirthProfile | null;
  loading: boolean;
  saving: boolean;
  loadProfiles: () => Promise<WebBirthProfile[]>;
  setActiveProfile: (profileId: string) => Promise<WebBirthProfile | null>;
  addProfile: (data: {
    name: string;
    type: string;
    gender?: string;
    dob: string;
    time?: string;
    place?: string;
    lat?: string;
    lon?: string;
    setAsActive?: boolean;
  }) => Promise<WebBirthProfile>;
  updateProfile: (
    profileId: string,
    data: Partial<{
      name: string;
      type: string;
      gender: string;
      dob: string;
      time: string;
      place: string;
      lat: string;
      lon: string;
      setAsActive: boolean;
    }>
  ) => Promise<WebBirthProfile | null>;
  deleteProfile: (profileId: string) => Promise<void>;
  modalOpen: boolean;
  modalMode: ProfileModalMode;
  editingProfile: WebBirthProfile | null;
  openProfileModal: (mode?: ProfileModalMode, target?: WebBirthProfile | null) => void;
  closeProfileModal: () => void;
}

const BirthProfileContext = createContext<BirthProfileContextType>({
  profiles: [],
  activeProfile: null,
  loading: false,
  saving: false,
  loadProfiles: async () => [],
  setActiveProfile: async () => null,
  addProfile: async (d) => ({
    id: 'default',
    name: d.name,
    type: d.type,
    dob: d.dob,
    time: d.time || '12:00 PM',
    place: d.place || 'New Delhi, India',
    zodiac: 'Scorpio',
    sign: 'Scorpio',
    moonSign: 'Cancer',
    nakshatra: 'Pushya',
    emoji: '🧘',
    color: '#C9A84C',
    active: true,
  }),
  updateProfile: async () => null,
  deleteProfile: async () => {},
  modalOpen: false,
  modalMode: 'list',
  editingProfile: null,
  openProfileModal: () => {},
  closeProfileModal: () => {},
});

export function BirthProfileProvider({ children }: { children: React.ReactNode }) {
  const { user, userData } = useUserData();
  const [profiles, setProfiles] = useState<WebBirthProfile[]>([]);
  const [activeProfile, setActiveProfileState] = useState<WebBirthProfile | null>(null);
  const [loading, setLoading] = useState(false);
  const [saving, setSaving] = useState(false);

  const [modalOpen, setModalOpen] = useState(false);
  const [modalMode, setModalMode] = useState<ProfileModalMode>('list');
  const [editingProfile, setEditingProfile] = useState<WebBirthProfile | null>(null);

  const syncLocalAndBroadcast = useCallback(
    (list: WebBirthProfile[], uid?: string | null) => {
      let normalized = list;
      if (normalized.length > 0 && !normalized.some((p) => p.active)) {
        normalized = normalized.map((p, idx) => ({ ...p, active: idx === 0 }));
      }
      const nextActive = normalized.find((p) => p.active) || normalized[0] || null;
      setProfiles(normalized);
      setActiveProfileState(nextActive);

      if (typeof window !== 'undefined') {
        try {
          const storageKey = getProfilesStorageKey(uid);
          localStorage.setItem(storageKey, JSON.stringify(normalized));
        } catch {
          // ignore
        }
        if (nextActive) {
          saveActiveCustomerProfile(
            {
              id: nextActive.id,
              name: nextActive.name,
              dob: nextActive.dob,
              tob: nextActive.time,
              pob: nextActive.place,
              gender: nextActive.gender || 'Male',
              phone: userData?.phone || user?.phoneNumber || '',
              type: nextActive.type,
              lat: nextActive.lat || '',
              lon: nextActive.lon || '',
              zodiac: nextActive.zodiac,
              moonSign: nextActive.moonSign,
              nakshatra: nextActive.nakshatra,
            },
            true
          );
        }
      }
      return { normalized, nextActive };
    },
    [userData?.phone, user?.phoneNumber]
  );

  const sanitizeProfilesList = useCallback(
    (list: WebBirthProfile[], currentUid?: string | null) => {
      if (currentUid) return list;
      return list.filter((p) => !/^\s*super\s*admin\s*$/i.test(p?.name || ''));
    },
    []
  );

  const loadProfiles = useCallback(async (): Promise<WebBirthProfile[]> => {
    setLoading(true);
    try {
      const uid = user?.uid || null;
      const storageKey = getProfilesStorageKey(uid);

      // Load local cache first for zero flicker (purge accidental Super Admin guest seed)
      let localList: WebBirthProfile[] = [];
      if (typeof window !== 'undefined') {
        try {
          const raw = localStorage.getItem(storageKey);
          if (raw) {
            const parsed = JSON.parse(raw);
            if (Array.isArray(parsed) && parsed.length > 0) {
              localList = sanitizeProfilesList(parsed, uid);
              syncLocalAndBroadcast(localList, uid);
            }
          }
        } catch {
          // ignore
        }
      }

      if (!uid) {
        if (localList.length === 0) {
          setProfiles([]);
          setActiveProfileState(null);
        }
        setLoading(false);
        return localList;
      }

      const res = await fetch(`/api/birth-profiles?uid=${encodeURIComponent(uid)}`, {
        cache: 'no-store',
      });
      if (res.ok) {
        const data = await res.json();
        const serverProfiles: WebBirthProfile[] = Array.isArray(data.profiles) ? data.profiles : [];
        if (serverProfiles.length > 0) {
          syncLocalAndBroadcast(serverProfiles, uid);
          setLoading(false);
          return serverProfiles;
        }
      }

      // If server had none but user has profile fields or guest profiles, seed one
      if (localList.length > 0) {
        await fetch('/api/birth-profiles', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ uid, action: 'syncAll', profiles: localList }),
        }).catch(() => {});
        setLoading(false);
        return localList;
      }

      const isAdminAccount =
        String(userData?.role || '').toLowerCase() === 'admin' ||
        /^\s*super\s*admin\s*$/i.test(String(userData?.name || ''));

      if (userData && !isAdminAccount && (userData.name || userData.dob)) {
        const meta = getRelationMeta(userData.profileType || 'Myself');
        const signs = computeClientAstroSigns({
          name: userData.name || 'My Profile',
          dob: userData.dob || '',
          time: userData.tob || '12:00 PM',
          place: userData.pob || 'New Delhi, India',
          gender: userData.gender || 'Male',
          lat: userData.lat,
          lon: userData.lon,
        });
        const primary: WebBirthProfile = {
          id: `bp_${uid}`,
          name: userData.name || 'My Profile',
          type: userData.profileType || 'Myself',
          gender: userData.gender || 'Male',
          dob: userData.dob || '',
          time: userData.tob || '12:00 PM',
          place: userData.pob || 'New Delhi, India',
          lat: userData.lat || '',
          lon: userData.lon || '',
          zodiac: userData.zodiac || signs.zodiac,
          sign: userData.zodiac || signs.zodiac,
          moonSign: userData.moonSign || signs.moonSign,
          nakshatra: userData.nakshatra || signs.nakshatra,
          emoji: meta.emoji,
          color: meta.color,
          active: true,
        };
        syncLocalAndBroadcast([primary], uid);
        setLoading(false);
        return [primary];
      }

      setLoading(false);
      return [];
    } catch (err) {
      console.warn('loadProfiles warning:', err);
      setLoading(false);
      return profiles;
    }
  }, [user?.uid, userData?.name, userData?.dob, userData?.role, sanitizeProfilesList, syncLocalAndBroadcast]);

  useEffect(() => {
    loadProfiles();
  }, [user?.uid]);

  const setActiveProfile = useCallback(
    async (profileId: string): Promise<WebBirthProfile | null> => {
      const target = profiles.find((p) => p.id === profileId);
      if (!target) return null;

      const updatedList = profiles.map((p) => ({
        ...p,
        active: p.id === profileId,
      }));
      const { nextActive } = syncLocalAndBroadcast(updatedList, user?.uid);

      if (user?.uid) {
        try {
          await fetch('/api/birth-profiles', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ uid: user.uid, action: 'setActive', profileId }),
          });
        } catch {
          // optimistic local state already updated
        }
      }
      return nextActive;
    },
    [profiles, user?.uid, syncLocalAndBroadcast]
  );

  const addProfile = useCallback(
    async (data: {
      name: string;
      type: string;
      gender?: string;
      dob: string;
      time?: string;
      place?: string;
      lat?: string;
      lon?: string;
      setAsActive?: boolean;
    }): Promise<WebBirthProfile> => {
      setSaving(true);
      try {
        const meta = getRelationMeta(data.type);
        const formattedTime = to12HourDisplay(data.time || '12:00 PM');
        const placeVal = (data.place || 'New Delhi, India').trim();
        const signs = computeClientAstroSigns({
          name: data.name.trim(),
          dob: data.dob.trim(),
          time: formattedTime,
          place: placeVal,
          gender: data.gender || 'Male',
          lat: data.lat,
          lon: data.lon,
        });
        const setAsActive = data.setAsActive !== false || profiles.length === 0;

        const newProfile: WebBirthProfile = {
          id: `bp_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`,
          name: data.name.trim(),
          type: data.type || 'Family',
          gender: data.gender || 'Male',
          dob: data.dob.trim(),
          time: formattedTime,
          place: placeVal,
          lat: data.lat || '',
          lon: data.lon || '',
          zodiac: signs.zodiac,
          sign: signs.sign,
          moonSign: signs.moonSign,
          nakshatra: signs.nakshatra,
          emoji: meta.emoji,
          color: meta.color,
          active: setAsActive,
          createdAt: new Date().toISOString(),
          updatedAt: new Date().toISOString(),
        };

        const nextList = setAsActive
          ? profiles.map((p) => ({ ...p, active: false })).concat(newProfile)
          : [...profiles, newProfile];

        syncLocalAndBroadcast(nextList, user?.uid);

        if (user?.uid) {
          const res = await fetch('/api/birth-profiles', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
              uid: user.uid,
              action: 'add',
              profile: newProfile,
            }),
          });
          if (res.ok) {
            const payload = await res.json();
            if (Array.isArray(payload.profiles)) {
              syncLocalAndBroadcast(payload.profiles, user.uid);
            }
          }
        }
        return newProfile;
      } finally {
        setSaving(false);
      }
    },
    [profiles, user?.uid, syncLocalAndBroadcast]
  );

  const updateProfile = useCallback(
    async (
      profileId: string,
      partial: Partial<{
        name: string;
        type: string;
        gender: string;
        dob: string;
        time: string;
        place: string;
        lat: string;
        lon: string;
        setAsActive: boolean;
      }>
    ): Promise<WebBirthProfile | null> => {
      setSaving(true);
      try {
        const idx = profiles.findIndex((p) => p.id === profileId);
        if (idx === -1) return null;

        const existing = profiles[idx];
        const nextType = partial.type !== undefined ? partial.type : existing.type;
        const meta = getRelationMeta(nextType);
        const nextName = partial.name !== undefined ? partial.name.trim() : existing.name;
        const nextDob = partial.dob !== undefined ? partial.dob.trim() : existing.dob;
        const nextTime = partial.time !== undefined ? to12HourDisplay(partial.time) : existing.time;
        const nextPlace = partial.place !== undefined ? partial.place.trim() : existing.place;
        const nextGender = partial.gender !== undefined ? partial.gender : existing.gender;
        const nextLat = partial.lat !== undefined ? partial.lat : existing.lat;
        const nextLon = partial.lon !== undefined ? partial.lon : existing.lon;

        const signs = computeClientAstroSigns({
          name: nextName,
          dob: nextDob,
          time: nextTime,
          place: nextPlace,
          gender: nextGender,
          lat: nextLat,
          lon: nextLon,
        });

        const updated: WebBirthProfile = {
          ...existing,
          name: nextName,
          type: nextType,
          gender: nextGender,
          dob: nextDob,
          time: nextTime,
          place: nextPlace,
          lat: nextLat,
          lon: nextLon,
          zodiac: signs.zodiac,
          sign: signs.sign,
          moonSign: signs.moonSign,
          nakshatra: signs.nakshatra,
          emoji: meta.emoji,
          color: meta.color,
          active: partial.setAsActive === true ? true : existing.active,
          updatedAt: new Date().toISOString(),
        };

        const nextList = profiles.map((p, i) => {
          if (i === idx) return updated;
          return partial.setAsActive === true ? { ...p, active: false } : p;
        });

        syncLocalAndBroadcast(nextList, user?.uid);

        if (user?.uid) {
          const res = await fetch('/api/birth-profiles', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
              uid: user.uid,
              action: 'update',
              profileId,
              profile: updated,
            }),
          });
          if (res.ok) {
            const payload = await res.json();
            if (Array.isArray(payload.profiles)) {
              syncLocalAndBroadcast(payload.profiles, user.uid);
            }
          }
        }
        return updated;
      } finally {
        setSaving(false);
      }
    },
    [profiles, user?.uid, syncLocalAndBroadcast]
  );

  const deleteProfile = useCallback(
    async (profileId: string) => {
      setSaving(true);
      try {
        const remaining = profiles.filter((p) => p.id !== profileId);
        if (remaining.length > 0 && !remaining.some((p) => p.active)) {
          remaining[0] = { ...remaining[0], active: true };
        }
        syncLocalAndBroadcast(remaining, user?.uid);
        if (user?.uid) {
          await fetch('/api/birth-profiles', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
              uid: user.uid,
              action: 'delete',
              profileId,
            }),
          }).catch(() => {});
        }
      } finally {
        setSaving(false);
      }
    },
    [profiles, user?.uid, syncLocalAndBroadcast]
  );

  const openProfileModal = useCallback(
    (mode: ProfileModalMode = 'list', target: WebBirthProfile | null = null) => {
      setModalMode(mode);
      setEditingProfile(target || null);
      setModalOpen(true);
    },
    []
  );

  const closeProfileModal = useCallback(() => {
    setModalOpen(false);
    setEditingProfile(null);
  }, []);

  return (
    <BirthProfileContext.Provider
      value={{
        profiles,
        activeProfile,
        loading,
        saving,
        loadProfiles,
        setActiveProfile,
        addProfile,
        updateProfile,
        deleteProfile,
        modalOpen,
        modalMode,
        editingProfile,
        openProfileModal,
        closeProfileModal,
      }}
    >
      {children}
    </BirthProfileContext.Provider>
  );
}

export const useBirthProfiles = () => useContext(BirthProfileContext);
