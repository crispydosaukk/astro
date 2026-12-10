import { NextRequest, NextResponse } from 'next/server';
import { adminDb } from '@/lib/firebase/admin';
import { recordServerAudit } from '@/lib/serverAuditLogger';
import {
  DEFAULT_REMEDIES_CATALOG,
  mergeRemediesCatalog,
  REMEDIES_CATALOG_DOC_ID,
  RemediesCatalogData,
} from '@/lib/remediesCatalogDefaults';
import {
  calculateBirthChartData,
  resolveCityCoordinates,
} from '@/lib/vedicAstrologyEngine';
import {
  ASTROPARIHAR_HOMAMS,
  ASTROPARIHAR_MANTRAS,
  generate48DayRemedyProtocol,
  resolveVedicRemedies,
} from '@/lib/vedicRemediesEngine';
import { NO_CACHE_CORS_HEADERS, stripUndefinedDeep } from '@/lib/noCacheHeaders';

export const dynamic = 'force-dynamic';
export const revalidate = 0;

const corsHeaders = NO_CACHE_CORS_HEADERS;

const COLLECTION_NAME = 'app_dynamic_content';

export async function OPTIONS() {
  return NextResponse.json({}, { headers: corsHeaders });
}

export async function GET(req: NextRequest) {
  try {
    const url = new URL(req.url);
    const domain = url.searchParams.get('domain') || 'Career & Financial Growth';
    const dob = (url.searchParams.get('dob') || '').trim();
    const tob = (url.searchParams.get('tob') || '12:00 PM').trim();
    const pob = (url.searchParams.get('pob') || 'New Delhi, India').trim();
    const name = (url.searchParams.get('name') || 'Devotee').trim();
    const gender = (url.searchParams.get('gender') || 'Male').trim();
    const language = (url.searchParams.get('language') || 'English').trim();

    let chart: ReturnType<typeof calculateBirthChartData> | null = null;
    if (dob && !/not\s+specified|sign\s+in/i.test(dob)) {
      try {
        const coords = resolveCityCoordinates(pob);
        chart = calculateBirthChartData(dob, tob, pob, coords.lat, coords.lon, name, gender);
      } catch {}
    }

    const resolvedRemedies = resolveVedicRemedies({
      domain,
      concern: domain,
      chart: chart || undefined,
      lagna: chart?.ascendant,
      moonRashi: chart?.moonSign,
      dasha: chart ? `${chart.dasha.currentMahadasha} - ${chart.dasha.currentAntardasha}` : undefined,
      sadeSatiActive: Boolean(chart?.sadeSati?.active),
      nakshatraLord: chart?.nakshatraLord,
      name,
    });

    const protocol = generate48DayRemedyProtocol({
      domain,
      concern: domain,
      language,
      chart: chart || undefined,
      lagna: chart?.ascendant,
      moonRashi: chart?.moonSign,
      dasha: chart ? `${chart.dasha.currentMahadasha} - ${chart.dasha.currentAntardasha}` : undefined,
      sadeSatiActive: Boolean(chart?.sadeSati?.active),
      nakshatraLord: chart?.nakshatraLord,
    });

    // Order Homams so the birth-chart prescribed primary & secondary Homams come first
    const allHomams = Object.values(ASTROPARIHAR_HOMAMS);
    const orderedHomams = [
      resolvedRemedies.primaryHomam,
      resolvedRemedies.secondaryHomam,
      ...allHomams.filter(
        (h) => h.id !== resolvedRemedies.primaryHomam?.id && h.id !== resolvedRemedies.secondaryHomam?.id
      ),
    ].filter(Boolean);

    const chartBasis = chart
      ? `${chart.ascendant} Lagna · ${chart.moonSign} Rashi (${chart.nakshatra}) · ${chart.dasha.currentMahadasha} Mahadasha${chart.sadeSati?.active ? ' · Shani Sade Sati Active' : ''}`
      : '';

    const homamsMap: Record<string, any> = {};
    for (const h of orderedHomams) {
      const isPrimary = h.id === resolvedRemedies.primaryHomam?.id;
      const isSecondary = h.id === resolvedRemedies.secondaryHomam?.id;
      homamsMap[h.id] = {
        ...h,
        isPrescribed: isPrimary || isSecondary,
        prescriptionTier: isPrimary ? 'primary' : isSecondary ? 'secondary' : 'general',
        prescribedReason: chart
          ? isPrimary
            ? `Primary chart prescription based on ${chartBasis}`
            : isSecondary
            ? `Supporting planetary harmonizer for ${chart.name || name}'s chart (${chart.dasha.currentMahadasha} Dasha)`
            : `Classical Agni Vidhi for ${h.governingPlanets || 'Planetary Balance'}`
          : undefined,
      };
    }

    let catalog: RemediesCatalogData = DEFAULT_REMEDIES_CATALOG;
    try {
      const snap = await adminDb.collection(COLLECTION_NAME).doc(REMEDIES_CATALOG_DOC_ID).get();
      if (snap.exists) {
        const raw = snap.data()?.catalog as Partial<RemediesCatalogData> | undefined;
        catalog = mergeRemediesCatalog(raw);
      }
    } catch (e) {
      console.warn('[remedies GET] Firestore read fallback to defaults:', e);
    }

    return NextResponse.json(
      {
        success: true,
        ashtaDirections: catalog.ashtaDirections,
        remedyProfiles: catalog.remedyProfiles,
        navagrahaMantras: catalog.navagrahaMantras,
        yantras: catalog.yantras,
        classicalHomams: catalog.classicalHomams,
        deities: catalog.deities,
        gems: catalog.gems,
        mukhis: catalog.mukhis,
        vastuDirections: catalog.vastuDirections,
        charities: catalog.charities,
        catalog,
        homams: homamsMap,
        mantras: ASTROPARIHAR_MANTRAS,
        protocol,
        personalizedChart: chart
          ? {
              name: chart.name || name,
              lagna: chart.ascendant,
              moonSign: chart.moonSign,
              nakshatra: chart.nakshatra,
              dasha: `${chart.dasha.currentMahadasha} - ${chart.dasha.currentAntardasha}`,
              sadeSatiActive: Boolean(chart.sadeSati?.active),
            }
          : null,
      },
      { headers: corsHeaders }
    );
  } catch (error: any) {
    console.error('Error fetching remedies in app-dynamic:', error);
    return NextResponse.json(
      {
        success: false,
        error: error.message || 'Failed to fetch remedies',
      },
      { status: 500, headers: corsHeaders }
    );
  }
}

export async function POST(req: NextRequest) {
  try {
    const body = await req.json();
    const { catalog, reset } = body || {};

    const nextCatalog: RemediesCatalogData = reset
      ? { ...DEFAULT_REMEDIES_CATALOG, updatedAt: new Date().toISOString() }
      : mergeRemediesCatalog({
          ...(catalog || {}),
          updatedAt: new Date().toISOString(),
        });

    const cleanCatalog = stripUndefinedDeep(nextCatalog);
    await adminDb
      .collection(COLLECTION_NAME)
      .doc(REMEDIES_CATALOG_DOC_ID)
      .set(
        {
          catalog: cleanCatalog,
          updatedAt: cleanCatalog.updatedAt,
        },
        { merge: true }
      );

    await recordServerAudit({
      req,
      source: 'App Dynamic CMS',
      module: 'Remedies Catalog',
      category: 'content',
      action: reset ? 'REMEDIES_CATALOG_RESET' : 'REMEDIES_CATALOG_UPDATED',
      entity: 'Vedic Remedies Catalog',
      entityId: 'remedies_catalog',
      newValue: reset ? 'Reset to defaults' : 'Updated catalog',
      details: reset ? 'Reset Remedies Catalog to default items.' : 'Updated App & Web Remedies Catalog.',
    });

    return NextResponse.json(
      {
        success: true,
        message: reset ? 'Remedies catalog reset to defaults' : 'Remedies catalog saved successfully',
        catalog: nextCatalog,
      },
      { headers: corsHeaders }
    );
  } catch (error: any) {
    console.error('Error saving remedies catalog:', error);
    return NextResponse.json(
      {
        success: false,
        error: error.message || 'Failed to save remedies catalog',
      },
      { status: 500, headers: corsHeaders }
    );
  }
}
