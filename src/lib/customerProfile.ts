/**
 * Customer Birth Profile & Kundli Memory Helper
 *
 * Automatically synchronizes and fetches customer Name, Date of Birth,
 * Time of Birth, and Place of Birth across:
 * - Navbar Profile Dropdown & Switcher
 * - All 10 Remedies Service Forms (ServiceReportForm)
 * - Free Janam Kundli, Kundli Matching & Horoscope pages
 * - Talk to AI Astrologer & Consultation intake modals
 * - Acharya Parihar AI Chat Sidebar & Voice Consultations
 */

export interface CustomerBirthProfile {
  id?: string;
  name: string;
  dob: string;
  tob: string;
  pob: string;
  gender: string;
  phone: string;
  type?: string;
  lat?: string;
  lon?: string;
  zodiac?: string;
  moonSign?: string;
  nakshatra?: string;
}

const STORAGE_KEY = 'astroparihar_active_kundli';
const MULTI_STORAGE_KEY_PREFIX = 'astroparihar_birth_profiles';
export const PROFILE_CHANGED_EVENT = 'astroparihar-profile-changed';

export function emitProfileChanged(profile?: Partial<CustomerBirthProfile> | null) {
  if (typeof window === 'undefined') return;
  try {
    window.dispatchEvent(new CustomEvent(PROFILE_CHANGED_EVENT, { detail: profile || null }));
  } catch {
    // ignore
  }
}

export function getActiveCustomerProfile(userData?: any): CustomerBirthProfile {
  let profile: CustomerBirthProfile = {
    name: userData?.name || '',
    dob: userData?.dob || '',
    tob: userData?.tob || userData?.birthTime || '',
    pob: userData?.pob || userData?.birthPlace || '',
    gender: userData?.gender || 'Male',
    phone: userData?.phone || '',
    type: userData?.profileType || 'Myself',
    lat: userData?.lat || '',
    lon: userData?.lon || '',
    zodiac: userData?.zodiac || '',
    moonSign: userData?.moonSign || '',
    nakshatra: userData?.nakshatra || '',
  };

  if (typeof window !== 'undefined') {
    try {
      const cachedRaw = localStorage.getItem(STORAGE_KEY) || localStorage.getItem('draft_report');
      if (cachedRaw) {
        const cached = JSON.parse(cachedRaw);
        // Prefer explicitly selected active birth profile in localStorage over stale initial userData
        if (cached.id) {
          profile = {
            ...profile,
            id: cached.id,
            name: cached.name || profile.name,
            dob: cached.dob || cached.dateOfBirth || profile.dob,
            tob: cached.tob || cached.time || cached.timeOfBirth || profile.tob,
            pob: cached.pob || cached.place || cached.birthPlace || profile.pob,
            gender: cached.gender || profile.gender || 'Male',
            phone: profile.phone || cached.phone || '',
            type: cached.type || profile.type || 'Myself',
            lat: cached.lat || profile.lat || '',
            lon: cached.lon || profile.lon || '',
            zodiac: cached.zodiac || profile.zodiac || '',
            moonSign: cached.moonSign || profile.moonSign || '',
            nakshatra: cached.nakshatra || profile.nakshatra || '',
          };
          return profile;
        }
        profile.name = profile.name || cached.name || '';
        profile.dob = profile.dob || cached.dob || cached.dateOfBirth || '';
        profile.tob = profile.tob || cached.tob || cached.time || cached.timeOfBirth || '';
        profile.pob = profile.pob || cached.pob || cached.place || cached.birthPlace || '';
        profile.gender = profile.gender || cached.gender || 'Male';
        profile.phone = profile.phone || cached.phone || '';
        profile.lat = profile.lat || cached.lat || '';
        profile.lon = profile.lon || cached.lon || '';
      }
    } catch {
      // ignore
    }
  }

  return profile;
}

export function saveActiveCustomerProfile(updates: Partial<CustomerBirthProfile>, overwrite = false): void {
  if (typeof window === 'undefined') return;
  try {
    const existing = overwrite ? {} : getActiveCustomerProfile();
    const merged: Partial<CustomerBirthProfile> = {
      ...existing,
      ...updates,
    };
    localStorage.setItem(STORAGE_KEY, JSON.stringify(merged));
    emitProfileChanged(merged);
  } catch {
    // ignore
  }
}

export function getProfilesStorageKey(uid?: string | null): string {
  return uid ? `${MULTI_STORAGE_KEY_PREFIX}_${uid}` : `${MULTI_STORAGE_KEY_PREFIX}_guest`;
}
