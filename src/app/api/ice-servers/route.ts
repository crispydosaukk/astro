import { NextResponse } from 'next/server';
import { adminDb } from '@/lib/firebase/admin';
import { NO_CACHE_CORS_HEADERS } from '@/lib/noCacheHeaders';

export const dynamic = 'force-dynamic';

const BASE_STUN_SERVERS: RTCIceServer[] = [
  { urls: 'stun:stun.l.google.com:19302' },
  { urls: 'stun:stun1.l.google.com:19302' },
  { urls: 'stun:stun2.l.google.com:19302' },
  { urls: 'stun:stun3.l.google.com:19302' },
  { urls: 'stun:stun4.l.google.com:19302' },
  { urls: 'stun:global.stun.twilio.com:3478' },
  { urls: 'stun:stun.cloudflare.com:3478' },
];

export async function OPTIONS() {
  return NextResponse.json({}, { headers: NO_CACHE_CORS_HEADERS });
}

export async function GET() {
  const servers: RTCIceServer[] = [];

  try {
    let settingsData: Record<string, any> = {};
    try {
      const snap = await adminDb.collection('settings').doc('general').get();
      if (snap.exists) {
        settingsData = snap.data() || {};
      }
    } catch {}

    // 1. Optional custom JSON ICE/TURN servers configured in settings/general or env
    const rawCustom = settingsData.webrtcIceServers || process.env.WEBRTC_ICE_SERVERS || '';
    if (rawCustom) {
      try {
        const parsed = typeof rawCustom === 'string' ? JSON.parse(rawCustom) : rawCustom;
        if (Array.isArray(parsed)) {
          parsed.forEach((entry) => {
            if (entry && entry.urls) servers.push(entry);
          });
        }
      } catch {}
    }

    // 2. Optional direct TURN URL/credentials via env
    if (process.env.TURN_URLS && process.env.TURN_USERNAME && process.env.TURN_CREDENTIAL) {
      const urls = process.env.TURN_URLS.split(',').map((u) => u.trim()).filter(Boolean);
      if (urls.length > 0) {
        servers.push({
          urls: urls.length === 1 ? urls[0] : urls,
          username: process.env.TURN_USERNAME,
          credential: process.env.TURN_CREDENTIAL,
        });
      }
    }

    // 3. Optional Metered.ca dynamic TURN API (free tier supported via Admin Settings or env)
    const meteredDomain = String(settingsData.meteredAppDomain || process.env.METERED_DOMAIN || '').trim();
    const meteredApiKey = String(settingsData.meteredApiKey || process.env.METERED_API_KEY || '').trim();
    if (meteredDomain && meteredApiKey) {
      try {
        const cleanDomain = meteredDomain.replace(/^https?:\/\//i, '').replace(/\/+$/, '');
        const res = await fetch(
          `https://${cleanDomain}/api/v1/turn/credentials?apiKey=${encodeURIComponent(meteredApiKey)}`,
          { signal: AbortSignal.timeout(2500), cache: 'no-store' }
        );
        if (res.ok) {
          const list = await res.json();
          if (Array.isArray(list)) {
            list.forEach((entry) => {
              if (entry && entry.urls) servers.push(entry);
            });
          }
        }
      } catch {}
    }

    // 4. Optional Cloudflare Calls TURN dynamic token generation
    const cfKeyId = String(settingsData.cloudflareTurnKeyId || process.env.CLOUDFLARE_TURN_KEY_ID || '').trim();
    const cfToken = String(settingsData.cloudflareTurnApiToken || process.env.CLOUDFLARE_TURN_API_TOKEN || '').trim();
    if (cfKeyId && cfToken) {
      try {
        const res = await fetch(
          `https://rtc.live.cloudflare.com/v1/turn/keys/${encodeURIComponent(cfKeyId)}/credentials/generate-ice-servers`,
          {
            method: 'POST',
            headers: {
              Authorization: `Bearer ${cfToken}`,
              'Content-Type': 'application/json',
            },
            body: JSON.stringify({ ttl: 86400 }),
            signal: AbortSignal.timeout(2500),
            cache: 'no-store',
          }
        );
        if (res.ok) {
          const data = await res.json();
          const list = data?.iceServers;
          if (Array.isArray(list)) {
            list.forEach((entry) => {
              if (entry && entry.urls) servers.push(entry);
            });
          }
        }
      } catch {}
    }
  } catch {}

  const finalServers = [...servers, ...BASE_STUN_SERVERS];
  const hasTurn = servers.some((s) => {
    const urls = Array.isArray(s.urls) ? s.urls : [s.urls];
    return urls.some((u) => /^turns?:/i.test(String(u || '')));
  });

  return NextResponse.json(
    {
      iceServers: finalServers,
      hasTurn,
    },
    { headers: NO_CACHE_CORS_HEADERS }
  );
}
