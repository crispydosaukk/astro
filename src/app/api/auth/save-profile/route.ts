import { NextResponse } from 'next/server';
import { adminDb } from '@/lib/firebase/admin';
import { calculateBirthChartData } from '@/lib/vedicAstrologyEngine';
import { stripUndefinedDeep } from '@/lib/noCacheHeaders';

const corsHeaders = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Methods': 'GET, POST, OPTIONS',
  'Access-Control-Allow-Headers': 'Content-Type, Authorization',
};

export async function OPTIONS() {
  return NextResponse.json({}, { headers: corsHeaders });
}

export async function POST(req: Request) {
  try {
    const body = await req.json();
    const { uid, phone, email, name, gender, dob, tob, pob, profileType, zodiac, moonSign, nakshatra } = body;

    if (!uid) {
      return NextResponse.json({ error: 'UID is required' }, { status: 400, headers: corsHeaders });
    }

    const userRef = adminDb.collection('users').doc(uid);
    const existingSnap = await userRef.get().catch(() => null);
    const existingData = existingSnap?.exists ? existingSnap.data() || {} : {};

    const cleanPhone = (phone || existingData.phone || '').replace(/\D/g, '');
    const formattedPhone = cleanPhone ? `+${cleanPhone}` : '';

    const nextName = (name !== undefined ? String(name) : String(existingData.name || '')).trim() || 'Seeker';
    const nextGender = (gender !== undefined ? String(gender) : String(existingData.gender || '')).trim() || 'Male';
    const nextDob = (dob !== undefined ? String(dob) : String(existingData.dob || '')).trim();
    const nextTob = (tob !== undefined ? String(tob) : String(existingData.tob || '')).trim();
    const nextPob = (pob !== undefined ? String(pob) : String(existingData.pob || '')).trim();
    const nextProfileType = (profileType !== undefined ? String(profileType) : String(existingData.profileType || '')).trim() || 'Myself';
    const nextEmail = email !== undefined ? String(email).trim() : existingData.email;

    let computedZodiac = zodiac || existingData.zodiac;
    let computedMoonSign = moonSign || existingData.moonSign;
    let computedNakshatra = nakshatra || existingData.nakshatra;

    if (nextDob && !/not\s+specified|sign\s+in/i.test(nextDob)) {
      try {
        const chart = calculateBirthChartData(
          nextDob,
          nextTob || '12:00 PM',
          nextPob || 'New Delhi, India',
          existingData.lat || '28.6139',
          existingData.lon || '77.2090',
          nextName,
          nextGender
        );
        if (chart) {
          computedZodiac = chart.ascendant || computedZodiac;
          computedMoonSign = chart.moonSign || computedMoonSign;
          computedNakshatra = chart.nakshatra || computedNakshatra;
        }
      } catch {
        // non-fatal
      }
    }

    const now = new Date().toISOString();
    const existingProfiles: any[] = Array.isArray(existingData.birthProfiles)
      ? existingData.birthProfiles
      : [];

    let nextProfiles = existingProfiles;
    if (existingProfiles.length > 0) {
      let activeIdx = existingProfiles.findIndex((p) => p?.active);
      if (activeIdx === -1) activeIdx = 0;
      nextProfiles = existingProfiles.map((p, idx) =>
        idx === activeIdx
          ? {
              ...p,
              name: nextName,
              gender: nextGender,
              dob: nextDob || p.dob || '',
              time: nextTob || p.time || '',
              place: nextPob || p.place || '',
              type: nextProfileType || p.type || 'Myself',
              zodiac: computedZodiac || p.zodiac,
              sign: computedZodiac || p.sign,
              moonSign: computedMoonSign || p.moonSign,
              nakshatra: computedNakshatra || p.nakshatra,
              active: true,
              updatedAt: now,
            }
          : p
      );
    }

    const profileData: Record<string, any> = stripUndefinedDeep({
      uid,
      phone: formattedPhone,
      email: nextEmail,
      name: nextName,
      firstName: nextName.split(' ')[0] || nextName,
      gender: nextGender,
      dob: nextDob,
      tob: nextTob,
      birthTime: nextTob,
      pob: nextPob,
      birthPlace: nextPob,
      profileType: nextProfileType,
      zodiac: computedZodiac,
      moonSign: computedMoonSign,
      nakshatra: computedNakshatra,
      ...(nextProfiles.length > 0 ? { birthProfiles: nextProfiles } : {}),
      updatedAt: now,
      createdAt: existingData.createdAt || now,
    });

    try {
      await userRef.set(profileData, { merge: true });
    } catch (e: any) {
      console.warn('Firestore setDoc failed:', e.message);
    }

    return NextResponse.json(
      { success: true, message: 'Profile saved successfully', user: profileData },
      { headers: corsHeaders }
    );
  } catch (error: any) {
    console.error('Save Profile Error:', error);
    return NextResponse.json({ error: error.message || 'Internal server error' }, { status: 500, headers: corsHeaders });
  }
}
