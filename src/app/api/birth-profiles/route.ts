import { NextRequest, NextResponse } from 'next/server';
import { adminDb } from '@/lib/firebase/admin';
import { calculateBirthChartData } from '@/lib/vedicAstrologyEngine';
import { NO_CACHE_CORS_HEADERS, stripUndefinedDeep } from '@/lib/noCacheHeaders';

export const dynamic = 'force-dynamic';

export interface StoredBirthProfile {
  id: string;
  name: string;
  type: string;
  gender?: string;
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

const RELATION_META: Record<string, { emoji: string; color: string }> = {
  Myself: { emoji: '🧘', color: '#C9A84C' },
  Partner: { emoji: '❤️', color: '#FF6B6B' },
  Child: { emoji: '👶', color: '#4FC3F7' },
  Parent: { emoji: '👴', color: '#9370DB' },
  Family: { emoji: '👨‍👩‍👧', color: '#2D9E6B' },
  Other: { emoji: '✨', color: '#FFB347' },
};

function getRelationMeta(type?: string) {
  const entry = Object.entries(RELATION_META).find(
    ([k]) => k.toLowerCase() === (type || '').trim().toLowerCase()
  );
  return entry ? entry[1] : { emoji: '🌟', color: '#C9A84C' };
}

function enrichAstroSigns(input: {
  name: string;
  dob: string;
  time: string;
  place: string;
  gender?: string;
  lat?: string;
  lon?: string;
}) {
  let zodiac = 'Scorpio';
  let moonSign = 'Cancer';
  let nakshatra = 'Pushya';
  if (input.dob && !/not\s+specified|sign\s+in/i.test(input.dob)) {
    try {
      const chart = calculateBirthChartData(
        input.dob,
        input.time || '12:00 PM',
        input.place || 'New Delhi, India',
        input.lat || '28.6139',
        input.lon || '77.2090',
        input.name || 'Devotee',
        input.gender || 'Male'
      );
      if (chart) {
        if (chart.ascendant) zodiac = chart.ascendant;
        if (chart.moonSign) moonSign = chart.moonSign;
        if (chart.nakshatra) nakshatra = chart.nakshatra;
      }
    } catch {
      // keep safe defaults if date parsing fails
    }
  }
  return { zodiac, sign: zodiac, moonSign, nakshatra };
}

function buildPrimaryProfileFromUserData(uid: string, userData: any): StoredBirthProfile {
  const type = userData?.profileType || 'Myself';
  const meta = getRelationMeta(type);
  const name = (userData?.name || userData?.firstName || 'My Profile').trim();
  const dob = (userData?.dob && !/not\s+specified|sign\s+in/i.test(String(userData.dob))) ? String(userData.dob) : '';
  const time = userData?.tob || userData?.birthTime || '12:00 PM';
  const place = userData?.pob || userData?.birthPlace || 'New Delhi, India';
  const gender = userData?.gender || 'Male';
  const signs = enrichAstroSigns({
    name,
    dob,
    time,
    place,
    gender,
    lat: userData?.lat,
    lon: userData?.lon,
  });

  return {
    id: `bp_${uid}`,
    name,
    type,
    gender,
    dob,
    time,
    place,
    lat: userData?.lat || '',
    lon: userData?.lon || '',
    zodiac: userData?.zodiac || signs.zodiac,
    sign: userData?.zodiac || signs.zodiac,
    moonSign: userData?.moonSign || signs.moonSign,
    nakshatra: userData?.nakshatra || signs.nakshatra,
    emoji: meta.emoji,
    color: meta.color,
    active: true,
    createdAt: userData?.createdAt || new Date().toISOString(),
    updatedAt: userData?.updatedAt || new Date().toISOString(),
  };
}

async function persistUserProfiles(uid: string, profiles: StoredBirthProfile[]) {
  let normalized = profiles.length > 0 ? profiles : [];
  if (normalized.length > 0 && !normalized.some((p) => p.active)) {
    normalized = normalized.map((p, i) => ({ ...p, active: i === 0 }));
  }
  const activeProfile = normalized.find((p) => p.active) || normalized[0] || null;
  const now = new Date().toISOString();

  const updatePayload: Record<string, any> = {
    birthProfiles: normalized,
    updatedAt: now,
  };
  if (activeProfile) {
    updatePayload.name = activeProfile.name;
    updatePayload.firstName = activeProfile.name.split(' ')[0] || activeProfile.name;
    updatePayload.gender = activeProfile.gender || 'Male';
    updatePayload.dob = activeProfile.dob || '';
    updatePayload.tob = activeProfile.time || '';
    updatePayload.birthTime = activeProfile.time || '';
    updatePayload.pob = activeProfile.place || '';
    updatePayload.birthPlace = activeProfile.place || '';
    updatePayload.profileType = activeProfile.type || 'Myself';
    updatePayload.zodiac = activeProfile.zodiac;
    updatePayload.moonSign = activeProfile.moonSign;
    updatePayload.nakshatra = activeProfile.nakshatra;
    if (activeProfile.lat) updatePayload.lat = activeProfile.lat;
    if (activeProfile.lon) updatePayload.lon = activeProfile.lon;
  }

  await adminDb.collection('users').doc(uid).set(stripUndefinedDeep(updatePayload), { merge: true });
  return { profiles: normalized, activeProfile };
}

export async function OPTIONS() {
  return NextResponse.json({}, { headers: NO_CACHE_CORS_HEADERS });
}

export async function GET(request: NextRequest) {
  try {
    const uid = request.nextUrl.searchParams.get('uid')?.trim();
    if (!uid) {
      return NextResponse.json(
        { success: false, error: 'uid is required', profiles: [], activeProfile: null },
        { status: 400, headers: NO_CACHE_CORS_HEADERS }
      );
    }

    const userSnap = await adminDb.collection('users').doc(uid).get();
    const userData = userSnap.exists ? userSnap.data() || {} : {};
    let profiles: StoredBirthProfile[] = Array.isArray(userData.birthProfiles)
      ? userData.birthProfiles
      : [];

    if (profiles.length === 0) {
      const hasAnyData = Boolean(userData?.name || userData?.dob || userData?.phone || userData?.email);
      if (hasAnyData) {
        const primary = buildPrimaryProfileFromUserData(uid, userData);
        profiles = [primary];
        await persistUserProfiles(uid, profiles).catch(() => {});
      }
    } else if (!profiles.some((p) => p.active)) {
      profiles = profiles.map((p, i) => ({ ...p, active: i === 0 }));
    }

    const activeProfile = profiles.find((p) => p.active) || profiles[0] || null;
    return NextResponse.json(
      { success: true, profiles, activeProfile },
      { headers: NO_CACHE_CORS_HEADERS }
    );
  } catch (error: any) {
    console.error('GET /api/birth-profiles error:', error);
    return NextResponse.json(
      { success: false, error: error.message || 'Failed to load birth profiles', profiles: [], activeProfile: null },
      { status: 500, headers: NO_CACHE_CORS_HEADERS }
    );
  }
}

export async function POST(request: NextRequest) {
  try {
    const body = await request.json();
    const { uid, action } = body || {};

    if (!uid || typeof uid !== 'string') {
      return NextResponse.json(
        { success: false, error: 'uid is required' },
        { status: 400, headers: NO_CACHE_CORS_HEADERS }
      );
    }

    const userSnap = await adminDb.collection('users').doc(uid).get();
    const userData = userSnap.exists ? userSnap.data() || {} : {};
    let profiles: StoredBirthProfile[] = Array.isArray(userData.birthProfiles)
      ? userData.birthProfiles
      : [];

    if (profiles.length === 0 && (userData?.name || userData?.dob || userData?.phone)) {
      profiles = [buildPrimaryProfileFromUserData(uid, userData)];
    }

    if (action === 'add') {
      const p = body.profile || body;
      const name = String(p.name || '').trim();
      const dob = String(p.dob || '').trim();
      if (!name || !dob) {
        return NextResponse.json(
          { success: false, error: 'Name and Date of Birth are required' },
          { status: 400, headers: NO_CACHE_CORS_HEADERS }
        );
      }
      const type = String(p.type || 'Family').trim() || 'Family';
      const meta = getRelationMeta(type);
      const time = String(p.time || p.tob || '12:00 PM').trim() || '12:00 PM';
      const place = String(p.place || p.pob || 'New Delhi, India').trim() || 'New Delhi, India';
      const gender = String(p.gender || 'Male').trim() || 'Male';
      const signs = enrichAstroSigns({
        name,
        dob,
        time,
        place,
        gender,
        lat: p.lat,
        lon: p.lon,
      });

      const setAsActive = p.setAsActive !== false || profiles.length === 0;
      const newProfile: StoredBirthProfile = {
        id: p.id || `bp_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`,
        name,
        type,
        gender,
        dob,
        time,
        place,
        lat: p.lat || '',
        lon: p.lon || '',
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

      const next = setAsActive
        ? profiles.map((item) => ({ ...item, active: false })).concat(newProfile)
        : [...profiles, newProfile];

      const saved = await persistUserProfiles(uid, next);
      return NextResponse.json(
        { success: true, profile: newProfile, ...saved },
        { headers: NO_CACHE_CORS_HEADERS }
      );
    }

    if (action === 'update') {
      const profileId = String(body.profileId || body.profile?.id || '');
      const partial = body.profile || body;
      let idx = profiles.findIndex((item) => item.id === profileId);
      if (idx === -1 && profileId === `bp_${uid}` && profiles.length > 0) {
        idx = profiles.findIndex((item) => item.active || item.type === 'Myself');
        if (idx === -1) idx = 0;
      }

      if (idx === -1) {
        const nextType = partial.type !== undefined ? String(partial.type) : 'Myself';
        const meta = getRelationMeta(nextType);
        const nextName = String(partial.name || userData?.name || 'My Profile').trim();
        const nextDob = String(partial.dob || userData?.dob || '').trim();
        const nextTime = String(partial.time || partial.tob || userData?.tob || '12:00 PM').trim() || '12:00 PM';
        const nextPlace = String(partial.place || partial.pob || userData?.pob || 'New Delhi, India').trim() || 'New Delhi, India';
        const nextGender = String(partial.gender || userData?.gender || 'Male');
        const nextLat = partial.lat !== undefined ? String(partial.lat) : (userData?.lat || '');
        const nextLon = partial.lon !== undefined ? String(partial.lon) : (userData?.lon || '');

        const signs = enrichAstroSigns({
          name: nextName,
          dob: nextDob,
          time: nextTime,
          place: nextPlace,
          gender: nextGender,
          lat: nextLat,
          lon: nextLon,
        });

        const makeActive = partial.setAsActive === true || partial.active === true || profiles.length === 0;
        const upsertedItem: StoredBirthProfile = {
          id: profileId || `bp_${uid}`,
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
          active: makeActive,
          createdAt: new Date().toISOString(),
          updatedAt: new Date().toISOString(),
        };
        const next = makeActive
          ? profiles.map((item) => ({ ...item, active: false })).concat(upsertedItem)
          : [...profiles, upsertedItem];
        const saved = await persistUserProfiles(uid, next);
        return NextResponse.json(
          { success: true, profile: upsertedItem, ...saved },
          { headers: NO_CACHE_CORS_HEADERS }
        );
      }
      const existing = profiles[idx];
      const nextType = partial.type !== undefined ? String(partial.type) : existing.type;
      const meta = getRelationMeta(nextType);
      const nextName = partial.name !== undefined ? String(partial.name).trim() : existing.name;
      const nextDob = partial.dob !== undefined ? String(partial.dob).trim() : existing.dob;
      const nextTime = partial.time !== undefined ? String(partial.time).trim() : (partial.tob !== undefined ? String(partial.tob).trim() : existing.time);
      const nextPlace = partial.place !== undefined ? String(partial.place).trim() : (partial.pob !== undefined ? String(partial.pob).trim() : existing.place);
      const nextGender = partial.gender !== undefined ? String(partial.gender) : existing.gender;
      const nextLat = partial.lat !== undefined ? String(partial.lat) : existing.lat;
      const nextLon = partial.lon !== undefined ? String(partial.lon) : existing.lon;

      const signs = enrichAstroSigns({
        name: nextName,
        dob: nextDob,
        time: nextTime,
        place: nextPlace,
        gender: nextGender,
        lat: nextLat,
        lon: nextLon,
      });

      const makeActive = partial.setAsActive === true ? true : existing.active;
      const updatedItem: StoredBirthProfile = {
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
        active: makeActive,
        updatedAt: new Date().toISOString(),
      };

      const next = profiles.map((item, i) => {
        if (i === idx) return updatedItem;
        return makeActive && partial.setAsActive === true ? { ...item, active: false } : item;
      });

      const saved = await persistUserProfiles(uid, next);
      return NextResponse.json(
        { success: true, profile: updatedItem, ...saved },
        { headers: NO_CACHE_CORS_HEADERS }
      );
    }

    if (action === 'setActive') {
      const profileId = String(body.profileId || '');
      const target = profiles.find((item) => item.id === profileId);
      if (!target) {
        return NextResponse.json(
          { success: false, error: 'Profile not found' },
          { status: 404, headers: NO_CACHE_CORS_HEADERS }
        );
      }
      const next = profiles.map((item) => ({
        ...item,
        active: item.id === profileId,
      }));
      const saved = await persistUserProfiles(uid, next);
      return NextResponse.json(
        { success: true, ...saved },
        { headers: NO_CACHE_CORS_HEADERS }
      );
    }

    if (action === 'delete') {
      const profileId = String(body.profileId || '');
      const remaining = profiles.filter((item) => item.id !== profileId);
      if (remaining.length > 0 && !remaining.some((item) => item.active)) {
        remaining[0] = { ...remaining[0], active: true };
      }
      const saved = await persistUserProfiles(uid, remaining);
      return NextResponse.json(
        { success: true, ...saved },
        { headers: NO_CACHE_CORS_HEADERS }
      );
    }

    if (action === 'syncAll' && Array.isArray(body.profiles)) {
      const incoming = (body.profiles as StoredBirthProfile[]).map((item) => {
        const meta = getRelationMeta(item.type);
        const signs = enrichAstroSigns({
          name: item.name,
          dob: item.dob,
          time: item.time,
          place: item.place,
          gender: item.gender,
          lat: item.lat,
          lon: item.lon,
        });
        return {
          ...item,
          emoji: item.emoji || meta.emoji,
          color: item.color || meta.color,
          zodiac: item.zodiac || signs.zodiac,
          sign: item.sign || signs.sign,
          moonSign: item.moonSign || signs.moonSign,
          nakshatra: item.nakshatra || signs.nakshatra,
        };
      });
      const saved = await persistUserProfiles(uid, incoming);
      return NextResponse.json(
        { success: true, ...saved },
        { headers: NO_CACHE_CORS_HEADERS }
      );
    }

    return NextResponse.json(
      { success: false, error: 'Unsupported action' },
      { status: 400, headers: NO_CACHE_CORS_HEADERS }
    );
  } catch (error: any) {
    console.error('POST /api/birth-profiles error:', error);
    return NextResponse.json(
      { success: false, error: error.message || 'Failed to update birth profile' },
      { status: 500, headers: NO_CACHE_CORS_HEADERS }
    );
  }
}
