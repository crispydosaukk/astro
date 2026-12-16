import { NextRequest, NextResponse } from 'next/server';
import { adminDb } from '@/lib/firebase/admin';
import { sendDynamicNotification } from '@/lib/notificationService';
import { NO_CACHE_CORS_HEADERS } from '@/lib/noCacheHeaders';

export const dynamic = 'force-dynamic';

export async function OPTIONS() {
  return NextResponse.json({}, { headers: NO_CACHE_CORS_HEADERS });
}

export async function POST(request: NextRequest) {
  try {
    const body = await request.json();
    const astrologerId = String(body?.astrologerId || '').trim();
    const astrologerName = String(body?.astrologerName || 'Astrologer').trim();
    const customerName = String(body?.customerName || 'Customer').trim();
    const consultationId = String(body?.consultationId || '').trim();
    const roomID = String(body?.roomID || '').trim();
    const callType = String(body?.type || 'call').toLowerCase() === 'video' ? 'Video' : 'Audio';
    const price = Number(body?.price || 0);
    const duration = Math.max(1, Number(body?.duration || 5));
    const totalAmount = Number(body?.totalAmount) || (price > 0 ? Math.round(price * duration) : 0);

    if (!astrologerId) {
      return NextResponse.json(
        { success: false, error: 'astrologerId is required' },
        { status: 400, headers: NO_CACHE_CORS_HEADERS }
      );
    }

    // Resolve astrologer's phone & alternate UIDs (e.g. astro_9876543210 or candidateId)
    const uidCandidates = new Set<string>([astrologerId]);
    let astroPhoneDigits = '';
    try {
      const astSnap = await adminDb.collection('astrologers').doc(astrologerId).get();
      if (astSnap.exists) {
        const ast = astSnap.data() || {};
        const rawPhone = String(ast.phone || ast.mobile || '');
        astroPhoneDigits = rawPhone.replace(/\D/g, '').slice(-10);
        if (astroPhoneDigits) {
          uidCandidates.add(`astro_${astroPhoneDigits}`);
          uidCandidates.add(astroPhoneDigits);
        }
        if (ast.uid) uidCandidates.add(String(ast.uid));
        if (ast.candidateId) uidCandidates.add(String(ast.candidateId));
      }
    } catch {
      // non-fatal
    }

    if (body?.astrologerPhone) {
      const clean = String(body.astrologerPhone).replace(/\D/g, '').slice(-10);
      if (clean) {
        astroPhoneDigits = astroPhoneDigits || clean;
        uidCandidates.add(`astro_${clean}`);
      }
    }

    // Match active astrologer app_push_tokens belonging to this astrologer by UID or last-10 phone digits
    try {
      const tokensSnap = await adminDb.collection('app_push_tokens').limit(500).get();
      tokensSnap.docs.forEach((docSnap: { data: () => Record<string, any> | undefined }) => {
        const d = docSnap.data() || {};
        if (d.active === false || d.portal === 'customer') return;
        const tokenUid = String(d.uid || '');
        const tokenPhoneDigits = String(d.phone || '').replace(/\D/g, '').slice(-10);
        if (
          (tokenUid && uidCandidates.has(tokenUid)) ||
          (astroPhoneDigits && tokenPhoneDigits && tokenPhoneDigits === astroPhoneDigits)
        ) {
          if (tokenUid) uidCandidates.add(tokenUid);
        }
      });
    } catch {
      // non-fatal
    }

    const notif = await sendDynamicNotification({
      title: `📞 Incoming ${callType} Consultation`,
      subtitle: `${customerName} is calling now`,
      body: `${customerName} requested a ${callType.toLowerCase()} consultation (${duration} mins${totalAmount > 0 ? ` • ₹${totalAmount} @ ₹${price}/min` : ''}). Tap to accept and join the live call room.`,
      ctaText: 'Accept Call',
      category: 'consultation',
      audience: 'specific',
      targetPortal: 'astrologer',
      recipientUids: Array.from(uidCandidates),
      recipientNames: [astrologerName],
      actionRoute: consultationId
        ? `/astrologer-dashboard-screen?consultationId=${encodeURIComponent(consultationId)}&roomID=${encodeURIComponent(roomID)}`
        : '/astrologer-dashboard-screen',
      priority: 'high',
      deliveryMode: 'push_and_inapp',
      sentBy: 'ConsultationSystem',
    });

    return NextResponse.json(
      {
        success: true,
        notificationId: notif.id,
        stats: notif.stats,
      },
      { headers: NO_CACHE_CORS_HEADERS }
    );
  } catch (error: any) {
    console.error('[API /consultations/notify-astrologer] error:', error);
    return NextResponse.json(
      { success: false, error: error?.message || 'Failed to notify astrologer' },
      { status: 500, headers: NO_CACHE_CORS_HEADERS }
    );
  }
}
