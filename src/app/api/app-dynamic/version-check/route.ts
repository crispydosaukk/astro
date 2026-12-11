import { NextRequest, NextResponse } from 'next/server';
import { adminDb } from '@/lib/firebase/admin';
import {
  ALL_SCREENS_CMS_DOC_ID,
  AppScreensCmsConfig,
  AppUpdateCmsConfig,
  DEFAULT_APP_SCREENS_CMS,
  mergeAppScreensCms,
} from '@/lib/appScreensCmsConfig';
import { NO_CACHE_CORS_HEADERS } from '@/lib/noCacheHeaders';

export const dynamic = 'force-dynamic';
export const revalidate = 0;

const corsHeaders = NO_CACHE_CORS_HEADERS;
const ANDROID_PACKAGE_ID = 'com.astroparihar.app';
const IOS_BUNDLE_ID = 'com.astroparihar.astroapp';

function parseSemver(v?: string | null): number[] {
  if (!v) return [0, 0, 0];
  const clean = String(v).trim().replace(/^v/i, '').split(/[-+]/)[0];
  return clean.split('.').map((part) => {
    const n = parseInt(part, 10);
    return Number.isFinite(n) && n >= 0 ? n : 0;
  });
}

function compareSemver(a?: string | null, b?: string | null): number {
  const pa = parseSemver(a);
  const pb = parseSemver(b);
  const len = Math.max(pa.length, pb.length, 3);
  for (let i = 0; i < len; i += 1) {
    const va = pa[i] || 0;
    const vb = pb[i] || 0;
    if (va > vb) return 1;
    if (va < vb) return -1;
  }
  return 0;
}

async function fetchPlayStoreLiveVersion(packageId: string): Promise<string | null> {
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), 3500);
  try {
    const url = `https://play.google.com/store/apps/details?id=${encodeURIComponent(packageId)}&hl=en&gl=us`;
    const res = await fetch(url, {
      signal: controller.signal,
      headers: {
        'User-Agent':
          'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/126.0.0.0 Safari/537.36',
        Accept: 'text/html,application/xhtml+xml',
      },
      cache: 'no-store',
    });
    if (!res.ok) return null;
    const html = await res.text();
    // Play Store hydration embeds current version near `[[["1.0.10"]]` or `"softwareVersion"`
    const jsonMatch = html.match(/\[\[\["(\d+\.\d+(?:\.\d+){0,2})"\]\]/);
    if (jsonMatch?.[1]) return jsonMatch[1];
    const metaMatch = html.match(/"softwareVersion"\s*:\s*"(\d+\.\d+(?:\.\d+){0,2})"/);
    return metaMatch?.[1] || null;
  } catch {
    return null;
  } finally {
    clearTimeout(timeout);
  }
}

async function fetchIosAppStoreLiveVersion(
  bundleId: string
): Promise<{ version: string; trackViewUrl?: string } | null> {
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), 3500);
  try {
    const url = `https://itunes.apple.com/lookup?bundleId=${encodeURIComponent(bundleId)}&country=in&_t=${Date.now()}`;
    const res = await fetch(url, { signal: controller.signal, cache: 'no-store' });
    if (!res.ok) return null;
    const json = await res.json();
    const item = Array.isArray(json?.results) ? json.results[0] : null;
    if (item?.version && /^\d+(\.\d+)*$/.test(String(item.version))) {
      return {
        version: String(item.version),
        trackViewUrl: typeof item.trackViewUrl === 'string' ? item.trackViewUrl : undefined,
      };
    }
    return null;
  } catch {
    return null;
  } finally {
    clearTimeout(timeout);
  }
}

export async function OPTIONS() {
  return NextResponse.json({}, { headers: corsHeaders });
}

export async function GET(request: NextRequest) {
  try {
    const { searchParams } = new URL(request.url);
    const platformRaw = (searchParams.get('platform') || 'android').toLowerCase();
    const platform = platformRaw === 'ios' ? 'ios' : 'android';
    const currentVersion = (searchParams.get('currentVersion') || '').trim();

    let appUpdate: AppUpdateCmsConfig = DEFAULT_APP_SCREENS_CMS.appUpdate;
    try {
      const snap = await adminDb
        .collection('app_dynamic_content')
        .doc(ALL_SCREENS_CMS_DOC_ID)
        .get();
      if (snap.exists) {
        const raw = snap.data()?.config as Partial<AppScreensCmsConfig>;
        appUpdate = mergeAppScreensCms(raw).appUpdate;
      }
    } catch (err) {
      console.warn('[version-check] CMS read fallback:', err);
    }

    // Sanitize legacy placeholder iOS CMS values ('2.5.6' / '2.0.0' / un-indexed Apple URL)
    const isLegacyIosPlaceholder =
      platform === 'ios' &&
      appUpdate.latestIosVersion === '2.5.6' &&
      appUpdate.minSupportedIosVersion === '2.0.0' &&
      (!appUpdate.iosStoreUrl || appUpdate.iosStoreUrl === 'https://apps.apple.com/app/astroparihar');

    let latestVersion = isLegacyIosPlaceholder
      ? '1.0.16'
      : platform === 'ios'
      ? appUpdate.latestIosVersion
      : appUpdate.latestAndroidVersion;
    const minSupportedVersion = isLegacyIosPlaceholder
      ? '1.0.0'
      : platform === 'ios'
      ? appUpdate.minSupportedIosVersion
      : appUpdate.minSupportedAndroidVersion;
    let storeUrl =
      platform === 'ios'
        ? appUpdate.iosStoreUrl === 'https://apps.apple.com/app/astroparihar'
          ? ''
          : appUpdate.iosStoreUrl
        : appUpdate.androidStoreUrl;
    let source: 'cms' | 'play_store' | 'app_store' = 'cms';

    if (appUpdate.enabled !== false && appUpdate.autoCheckStore !== false) {
      if (platform === 'android') {
        const liveVer = await fetchPlayStoreLiveVersion(ANDROID_PACKAGE_ID);
        if (liveVer && compareSemver(liveVer, latestVersion) > 0) {
          latestVersion = liveVer;
          source = 'play_store';
        }
      } else {
        const liveIos = await fetchIosAppStoreLiveVersion(IOS_BUNDLE_ID);
        if (liveIos?.version && compareSemver(liveIos.version, latestVersion) > 0) {
          latestVersion = liveIos.version;
          source = 'app_store';
          if (liveIos.trackViewUrl) {
            storeUrl = liveIos.trackViewUrl;
          }
        }
      }
    }

    const hasUpdate = Boolean(
      appUpdate.enabled !== false &&
        currentVersion &&
        latestVersion &&
        compareSemver(latestVersion, currentVersion) > 0
    );

    const isForced = Boolean(
      hasUpdate &&
        (appUpdate.forceUpdate ||
          (minSupportedVersion &&
            currentVersion &&
            compareSemver(minSupportedVersion, currentVersion) > 0))
    );

    return NextResponse.json(
      {
        success: true,
        enabled: appUpdate.enabled !== false,
        platform,
        currentVersion,
        latestVersion,
        minSupportedVersion,
        hasUpdate,
        forceUpdate: isForced,
        storeUrl,
        source,
        config: appUpdate,
      },
      { headers: corsHeaders }
    );
  } catch (error: any) {
    console.error('[version-check GET] error:', error);
    return NextResponse.json(
      {
        success: true,
        enabled: false,
        hasUpdate: false,
        forceUpdate: false,
        config: DEFAULT_APP_SCREENS_CMS.appUpdate,
      },
      { headers: corsHeaders }
    );
  }
}
