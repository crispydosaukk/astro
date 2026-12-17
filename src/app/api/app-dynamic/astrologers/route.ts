import { NextRequest, NextResponse } from 'next/server';
import { adminDb } from '@/lib/firebase/admin';
import { getAIAstrologers, DEFAULT_AI_ASTROLOGERS } from '@/lib/aiAstrologerData';
import { normalizeVoiceGenderAndId } from '@/lib/neuralVoiceEngine';
import { getPricingSettings } from '@/lib/settings';

export const dynamic = 'force-dynamic';
export const revalidate = 0;

const corsHeaders = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Methods': 'GET, OPTIONS',
  'Access-Control-Allow-Headers': 'Content-Type, Authorization',
  'Cache-Control': 'no-store, no-cache, must-revalidate, proxy-revalidate, max-age=0',
  Pragma: 'no-cache',
};

export async function OPTIONS() {
  return NextResponse.json({}, { headers: corsHeaders });
}

function parseFirestoreValue(val: any): any {
  if (!val) return undefined;
  if (val.stringValue !== undefined) return val.stringValue;
  if (val.integerValue !== undefined) return parseInt(val.integerValue, 10);
  if (val.doubleValue !== undefined) return parseFloat(val.doubleValue);
  if (val.booleanValue !== undefined) return val.booleanValue;
  if (val.arrayValue !== undefined) {
    return (val.arrayValue.values || []).map((v: any) => parseFirestoreValue(v));
  }
  if (val.mapValue !== undefined) {
    const res: Record<string, any> = {};
    for (const [k, v] of Object.entries(val.mapValue.fields || {})) {
      res[k] = parseFirestoreValue(v);
    }
    return res;
  }
  return undefined;
}

function capitalizeWords(str: string): string {
  if (!str) return '';
  return str
    .split(' ')
    .map((w) => (w.length > 0 ? w[0].toUpperCase() + w.slice(1).toLowerCase() : ''))
    .join(' ')
    .trim();
}

const PUBLIC_ALLOWED_STATUSES = [
  'approved',
  'active',
  'probation',
  'verified',
  'full_time',
  'full-time active',
];

function isPubliclyVisibleAstrologer(d: any): boolean {
  if (!d || typeof d !== 'object') return false;
  const status = String(d.status || '').toLowerCase().trim();
  if (!PUBLIC_ALLOWED_STATUSES.includes(status)) return false;
  if (d.isSuspended === true) return false;
  if (d.isActive === false) return false;
  if (d.dashboardDisabled === true) return false;
  if (d.showOnWebsite === false || d.isPublished === false) return false;
  return true;
}

export async function GET(req: NextRequest) {
  try {
    const url = new URL(req.url);
    const requestedType = url.searchParams.get('type'); // 'real' | 'ai' | null

    // 1. Fetch Real Human Astrologers + live review/consultation counts from Firestore
    let dbRealAstrologers: any[] = [];
    const liveReviewStats: Record<string, { count: number; sum: number }> = {};
    const liveConsultCounts: Record<string, number> = {};
    try {
      if (adminDb && typeof adminDb.collection === 'function') {
        const [snap, revSnap, consultSnap] = await Promise.all([
          adminDb.collection('astrologers').get(),
          adminDb.collection('app_reviews').get().catch(() => null),
          adminDb.collection('consultations').get().catch(() => null),
        ]);

        if (!snap.empty) {
          dbRealAstrologers = snap.docs
            .map((doc: any) => ({
              id: doc.id,
              ...doc.data(),
            }))
            .filter(isPubliclyVisibleAstrologer);
        }

        if (revSnap && !revSnap.empty) {
          revSnap.docs.forEach((d: any) => {
            const rv = d.data();
            if (rv.showInApp === false || rv.status === 'hidden') return;
            const aid = String(rv.astrologerId || '').trim();
            if (!aid) return;
            if (!liveReviewStats[aid]) liveReviewStats[aid] = { count: 0, sum: 0 };
            liveReviewStats[aid].count += 1;
            liveReviewStats[aid].sum += Number(rv.rating) || 5;
          });
        }

        if (consultSnap && !consultSnap.empty) {
          consultSnap.docs.forEach((d: any) => {
            const c = d.data();
            if (String(c.status || '').toLowerCase() !== 'completed') return;
            const aid = String(c.astrologerId || '').trim();
            if (!aid) return;
            liveConsultCounts[aid] = (liveConsultCounts[aid] || 0) + 1;
          });
        }
      }
    } catch (adminErr: any) {
      console.warn('adminDb query failed, falling back to Firestore REST:', adminErr?.message);
    }

    // Direct Firestore REST API fallback if adminDb did not return records
    if (dbRealAstrologers.length === 0) {
      try {
        const restRes = await fetch(
          'https://firestore.googleapis.com/v1/projects/astroparihar-85e2d/databases/(default)/documents/astrologers?pageSize=100',
          { cache: 'no-store' }
        );
        if (restRes.ok) {
          const restData = await restRes.json();
          if (Array.isArray(restData.documents)) {
            dbRealAstrologers = restData.documents
              .map((doc: any) => {
                const id = doc.name ? doc.name.split('/').pop() : '';
                const fields = doc.fields || {};
                const parsed: Record<string, any> = { id };
                for (const [k, v] of Object.entries(fields)) {
                  parsed[k] = parseFirestoreValue(v);
                }
                return parsed;
              })
              .filter(isPubliclyVisibleAstrologer);
          }
        }
      } catch (restErr: any) {
        console.warn('Firestore REST fallback error:', restErr?.message);
      }
    }

    // Format real human astrologers strictly matching website & app schema
    const formattedDbReal = dbRealAstrologers
      .map((r) => {
        const skillsList = Array.isArray(r.skills)
          ? r.skills
          : typeof r.skills === 'string'
          ? r.skills.split(',').map((s: string) => s.trim()).filter(Boolean)
          : Array.isArray(r.specialisations)
          ? r.specialisations
          : Array.isArray(r.specialties)
          ? r.specialties
          : [r.speciality || r.specialization || 'Vedic Astrology'];

        const langsList = Array.isArray(r.languages)
          ? r.languages
          : typeof r.languages === 'string'
          ? r.languages.split(',').map((l: string) => l.trim()).filter(Boolean)
          : ['English', 'Hindi'];

        const expNum =
          Number(r.experienceYears) ||
          (typeof r.experience === 'string'
            ? Number(r.experience.replace(/[^0-9]/g, ''))
            : Number(r.experience)) ||
          10;

        const mainSpecialty = skillsList.join(', ') || 'Vedic Astrology';
        const cleanName = capitalizeWords(r.name || 'Astrologer');
        const revAgg = liveReviewStats[r.id];
        const reviewsNum = Math.max(Number(r.reviewsCount || r.reviews) || 0, revAgg ? revAgg.count : 0);
        const consultationsNum = Math.max(
          Number(r.totalConsultations || r.consultationsCount || r.consultations) || 0,
          liveConsultCounts[r.id] || 0
        );
        const computedRating =
          revAgg && revAgg.count > 0
            ? Number((revAgg.sum / revAgg.count).toFixed(1))
            : Number(r.rating) || 4.9;

        return {
          id: r.id,
          name: cleanName,
          specialty: mainSpecialty,
          title: r.title || `${skillsList[0] || 'Vedic Astrology'} • ${expNum}+ Yrs`,
          experience: `${expNum}+ Yrs`,
          rating: computedRating,
          reviews: String(reviewsNum),
          consultations: String(consultationsNum),
          price: Math.max(10, Number(r.pricePerMinute || r.pricePerMin || r.amount || r.price) || 25),
          isOnline: Boolean(r.isOnline),
          isActive: true,
          isSuspended: false,
          isFeatured: Boolean(r.isFeatured),
          isAi: false,
          imageUrl:
            r.profileImageUrl ||
            r.photoURL ||
            r.avatar ||
            r.imageUrl ||
            r.profilePic ||
            `https://ui-avatars.com/api/?name=${encodeURIComponent(cleanName)}&background=713B32&color=fff&size=400`,
          languages: langsList.map((l: string) => capitalizeWords(l)).join(', '),
          category: r.category || 'Vedic',
          bio: r.bio || r.about || `${cleanName} is a verified Vedic Astrologer providing personalized astrological guidance.`,
          about: r.about || r.bio || '',
          education: r.education || '',
          certifications: Array.isArray(r.certifications) ? r.certifications : [],
          learningSource: r.learningSource || '',
          dailyHours: r.dailyHours || '',
          city: r.city || r.location || '',
          badge: r.badge || (String(r.status || '').toLowerCase() === 'probation' ? 'PROBATION' : 'VERIFIED'),
          status: r.status || 'approved',
          showOnWebsite: true,
          isPublished: true,
        };
      })
      .sort((a, b) => Number(b.isOnline) - Number(a.isOnline));

    // Pure Real Astrologers list: 100% dynamic from Firestore. ZERO hardcoded mock data!
    const realAstrologers = formattedDbReal;

    // 2. Fetch AI Astrologers (Strictly separated)
    const [aiAstrologersData, pricing] = await Promise.all([
      getAIAstrologers(),
      getPricingSettings().catch(() => null),
    ]);
    const aiRateINR = pricing?.aiVoicePricePerMinute || 7;
    const aiRateUSD = pricing?.aiVoicePricePerMinuteUSD || 0.15;
    const formattedAi = (aiAstrologersData || DEFAULT_AI_ASTROLOGERS).map((a) => {
      const voiceMeta = normalizeVoiceGenderAndId(a.voiceGender, a.voiceId, a.name);
      return {
        id: a.id,
        name: a.name,
        specialty: a.primaryDiscipline || a.tagline || 'Vedic AI Astrology',
        title: a.tagline || 'Autonomous Vedic Ephemeris Guide',
        experience: `${a.experienceYears || 15}+ Yrs equivalent`,
        rating: a.rating || 4.98,
        reviews: `${Math.round((a.totalConsultations || 1200) / 100) / 10}k`,
        consultations: `${a.totalConsultations || 1200}+`,
        price: aiRateINR,
        pricePerMin: aiRateINR,
        pricePerMinUSD: aiRateUSD,
        isOnline: a.availability === 'online' || a.isActive !== false,
        isAi: true,
        imageUrl: a.avatar || 'https://images.unsplash.com/photo-1534528741775-53994a69daeb?w=400',
        languages: (a.languages || ['Hindi', 'English']).join(', '),
        category: (a as any).category || 'AI',
        bio: a.bio || a.tagline || '',
        voiceGender: voiceMeta.voiceGender,
        voiceId: voiceMeta.voiceId,
      };
    });

    // Depending on requested type, serve STRICTLY real or strictly AI
    let selectedList: any[] = realAstrologers;
    if (requestedType === 'ai') {
      selectedList = formattedAi;
    } else if (requestedType === 'real') {
      selectedList = realAstrologers;
    }

    return NextResponse.json(
      {
        success: true,
        realAstrologers,
        aiAstrologers: formattedAi,
        astrologers: selectedList,
        realCount: realAstrologers.length,
        aiCount: formattedAi.length,
      },
      { headers: corsHeaders }
    );
  } catch (err: any) {
    console.error('Error fetching astrologers:', err);
    return NextResponse.json(
      { success: false, error: err.message },
      { status: 500, headers: corsHeaders }
    );
  }
}
