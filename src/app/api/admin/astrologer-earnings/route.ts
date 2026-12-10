import { NextRequest, NextResponse } from 'next/server';
import { adminDb } from '@/lib/firebase/admin';
import { recordServerAudit } from '@/lib/serverAuditLogger';

export const dynamic = 'force-dynamic';

const IST_OFFSET_MS = 5.5 * 60 * 60 * 1000;

function parseDateMs(raw: any): number {
  if (!raw) return 0;
  if (typeof raw === 'number') return raw;
  if (typeof raw?.toMillis === 'function') return raw.toMillis();
  if (typeof raw?._seconds === 'number') return raw._seconds * 1000;
  if (typeof raw?.seconds === 'number') return raw.seconds * 1000;
  if (typeof raw === 'string') {
    const parsed = Date.parse(raw);
    return Number.isNaN(parsed) ? 0 : parsed;
  }
  return 0;
}

function getISTParts(utcMs: number) {
  const istDate = new Date(utcMs + IST_OFFSET_MS);
  const year = istDate.getUTCFullYear();
  const month = istDate.getUTCMonth(); // 0-11
  const day = istDate.getUTCDate();
  const dayOfWeek = istDate.getUTCDay(); // 0=Sun..6=Sat
  const dateKey = `${year}-${String(month + 1).padStart(2, '0')}-${String(day).padStart(2, '0')}`;
  const monthKey = `${year}-${String(month + 1).padStart(2, '0')}`;
  return { year, month, day, dayOfWeek, dateKey, monthKey, istDate };
}

function getISTStartOfDayUtcMs(year: number, month: number, day: number): number {
  return Date.UTC(year, month, day, 0, 0, 0, 0) - IST_OFFSET_MS;
}

export async function GET(req: NextRequest) {
  try {
    const { searchParams } = new URL(req.url);
    const includeInactive = searchParams.get('includeInactive') !== 'false';

    const [astSnap, consultSnap, payoutSnap, settingsSnap] = await Promise.all([
      adminDb.collection('astrologers').get(),
      adminDb.collection('consultations').get(),
      adminDb.collection('payout_requests').get().catch(() => ({ docs: [] } as any)),
      adminDb.collection('settings').doc('general').get().catch(() => null),
    ]);

    const exchangeRate = Number(settingsSnap?.data?.()?.exchangeRateINRtoUSD) || 0.012;

    const nowMs = Date.now();
    const nowIST = getISTParts(nowMs);
    const todayStartMs = getISTStartOfDayUtcMs(nowIST.year, nowIST.month, nowIST.day);
    const yesterdayStartMs = todayStartMs - 24 * 60 * 60 * 1000;
    // Rolling 7 days including today + Calendar month start in IST
    const weekStartMs = todayStartMs - 6 * 24 * 60 * 60 * 1000;
    const prevWeekStartMs = weekStartMs - 7 * 24 * 60 * 60 * 1000;
    const monthStartMs = getISTStartOfDayUtcMs(nowIST.year, nowIST.month, 1);
    const prevMonthDate = new Date(Date.UTC(nowIST.year, nowIST.month - 1, 1));
    const prevMonthStartMs = getISTStartOfDayUtcMs(
      prevMonthDate.getUTCFullYear(),
      prevMonthDate.getUTCMonth(),
      1
    );

    // Prebuild last 7 IST date keys and last 6 month keys
    const last7DayTemplates: Array<{ dateKey: string; label: string }> = [];
    for (let i = 6; i >= 0; i--) {
      const p = getISTParts(todayStartMs - i * 24 * 60 * 60 * 1000 + 3600000);
      const label = p.istDate.toLocaleDateString('en-IN', {
        day: '2-digit',
        month: 'short',
        timeZone: 'UTC',
      });
      last7DayTemplates.push({ dateKey: p.dateKey, label });
    }

    const last6MonthTemplates: Array<{ monthKey: string; label: string }> = [];
    for (let i = 5; i >= 0; i--) {
      const d = new Date(Date.UTC(nowIST.year, nowIST.month - i, 1));
      const monthKey = `${d.getUTCFullYear()}-${String(d.getUTCMonth() + 1).padStart(2, '0')}`;
      const label = d.toLocaleDateString('en-IN', {
        month: 'short',
        year: 'numeric',
        timeZone: 'UTC',
      });
      last6MonthTemplates.push({ monthKey, label });
    }

    // Group payouts by astrologerId
    const payoutsByAst = new Map<string, any[]>();
    (payoutSnap?.docs || []).forEach((docSnap: any) => {
      const data = docSnap.data() || {};
      const astId = String(data.astrologerId || '').trim();
      if (!astId) return;
      const arr = payoutsByAst.get(astId) || [];
      arr.push({
        id: docSnap.id,
        amount: Number(data.amount) || 0,
        status: String(data.status || 'pending').toLowerCase(),
        createdAt: data.createdAt || '',
        updatedAt: data.updatedAt || '',
        note: data.note || '',
      });
      payoutsByAst.set(astId, arr);
    });

    // Map astrologer metadata first (we also index by id + fallback name match)
    const astrologerMap = new Map<string, any>();
    astSnap.docs.forEach((docSnap: any) => {
      const data = docSnap.data() || {};
      const status = String(data.status || 'approved').toLowerCase().trim();
      const isSuspended = Boolean(data.isSuspended || status === 'suspended');
      const isActive = isSuspended
        ? false
        : data.isActive !== undefined
        ? Boolean(data.isActive)
        : !['deactivated', 'inactive', 'suspended', 'blocked', 'rejected'].includes(status);

      if (!includeInactive && (!isActive || isSuspended)) return;

      const skills = Array.isArray(data.skills)
        ? data.skills.join(', ')
        : Array.isArray(data.specialisations)
        ? data.specialisations.join(', ')
        : String(data.skills || data.specialty || 'Vedic Astrology');

      astrologerMap.set(docSnap.id, {
        id: docSnap.id,
        name: data.name || 'Unknown Astrologer',
        email: data.email || '',
        phone: data.phone || data.whatsapp || data.mobile || '',
        city: data.city || 'India',
        tokenNumber: data.tokenNumber || 'N/A',
        avatar:
          data.profileImageUrl ||
          data.photoURL ||
          data.avatar ||
          data.imageUrl ||
          `https://ui-avatars.com/api/?name=${encodeURIComponent(data.name || 'Astrologer')}&background=713B32&color=fff&size=256`,
        specialty: skills,
        ratePerMinINR: Number(data.amount || data.pricePerMinute || data.pricePerMin || data.price) || 25,
        rating: Number(data.rating) || 4.9,
        reviewsCount: Number(data.reviewsCount || data.reviews) || 0,
        status,
        isOnline: isSuspended || !isActive ? false : Boolean(data.isOnline),
        isActive,
        isSuspended,
        isFullTimeApproved: Boolean(data.isFullTimeApproved || status === 'full_time' || status === 'verified'),
        dailyEarnings: 0,
        dailyCalls: 0,
        dailyMinutes: 0,
        yesterdayEarnings: 0,
        weeklyEarnings: 0,
        weeklyCalls: 0,
        weeklyMinutes: 0,
        prevWeeklyEarnings: 0,
        monthlyEarnings: 0,
        monthlyCalls: 0,
        monthlyMinutes: 0,
        prevMonthlyEarnings: 0,
        allTimeEarnings: 0,
        completedCalls: 0,
        totalMinutes: 0,
        missedOrCancelledCalls: 0,
        voiceCalls: 0,
        videoCalls: 0,
        chatCalls: 0,
        totalPaidOut: 0,
        pendingPayoutAmount: 0,
        pendingPayoutCount: 0,
        availableBalance: 0,
        lastCallAt: '',
        lastCallMs: 0,
        dailyMap: new Map<string, { earnings: number; calls: number; minutes: number }>(),
        monthlyMap: new Map<string, { earnings: number; calls: number; minutes: number }>(),
        consultations: [] as any[],
        payouts: [] as any[],
      });
    });

    // Aggregate consultations across all human astrologers
    consultSnap.docs.forEach((docSnap: any) => {
      const c = docSnap.data() || {};
      const astId = String(c.astrologerId || '').trim();
      if (!astId || astId.startsWith('ai-')) return;

      let ast = astrologerMap.get(astId);
      if (!ast) {
        // Preserve orphaned historical astrologer revenue instead of silently dropping it
        ast = {
          id: astId,
          name: c.astrologerName || 'Former Astrologer',
          email: '',
          phone: '',
          city: 'India',
          tokenNumber: 'N/A',
          avatar: `https://ui-avatars.com/api/?name=${encodeURIComponent(c.astrologerName || 'Astrologer')}&background=713B32&color=fff&size=256`,
          specialty: 'Vedic Astrology',
          ratePerMinINR: Number(c.price || c.pricePerMinute || 25) || 25,
          rating: 4.8,
          reviewsCount: 0,
          status: 'archived',
          isOnline: false,
          isActive: false,
          isSuspended: false,
          isFullTimeApproved: false,
          dailyEarnings: 0,
          dailyCalls: 0,
          dailyMinutes: 0,
          yesterdayEarnings: 0,
          weeklyEarnings: 0,
          weeklyCalls: 0,
          weeklyMinutes: 0,
          prevWeeklyEarnings: 0,
          monthlyEarnings: 0,
          monthlyCalls: 0,
          monthlyMinutes: 0,
          prevMonthlyEarnings: 0,
          allTimeEarnings: 0,
          completedCalls: 0,
          totalMinutes: 0,
          missedOrCancelledCalls: 0,
          voiceCalls: 0,
          videoCalls: 0,
          chatCalls: 0,
          totalPaidOut: 0,
          pendingPayoutAmount: 0,
          pendingPayoutCount: 0,
          availableBalance: 0,
          lastCallAt: '',
          lastCallMs: 0,
          dailyMap: new Map(),
          monthlyMap: new Map(),
          consultations: [],
          payouts: [],
        };
        astrologerMap.set(astId, ast);
      }

      const cStatus = String(c.status || '').toLowerCase().trim();
      const rawRate = Number(c.price || c.pricePerMinute || ast.ratePerMinINR || 25) || 25;
      const billedMinsRaw =
        Number(c.billedMinutes || c.durationMinutes || c.duration) ||
        (c.durationSeconds ? Math.max(1, Math.ceil(Number(c.durationSeconds) / 60)) : 0);

      const hasBilledAmount = Number(c.totalBilledAmount || c.totalAmount || c.amount || 0) > 0;
      const isCompletedOrBilled =
        cStatus === 'completed' ||
        cStatus === 'ended' ||
        (Boolean(c.billed) && hasBilledAmount);

      const isMissedOrCancelled = ['cancelled', 'canceled', 'declined', 'rejected', 'missed', 'expired'].includes(
        cStatus
      );

      const eventMs =
        parseDateMs(c.completedAt) ||
        parseDateMs(c.endedAt) ||
        parseDateMs(c.billedAt) ||
        parseDateMs(c.createdAt) ||
        parseDateMs(c.updatedAt) ||
        0;

      if (isMissedOrCancelled) {
        ast.missedOrCancelledCalls += 1;
      }

      if (!isCompletedOrBilled) {
        return;
      }

      const earnedINR = Math.round(
        Number(c.totalBilledAmount ?? c.totalAmount ?? c.amount) ||
          rawRate * Math.max(1, billedMinsRaw || 5)
      );
      const mins = Math.max(
        1,
        billedMinsRaw || (rawRate > 0 ? Math.round(earnedINR / rawRate) : 1)
      );

      ast.allTimeEarnings += earnedINR;
      ast.completedCalls += 1;
      ast.totalMinutes += mins;

      const callTypeRaw = String(c.type || c.callType || c.consultationType || 'call').toLowerCase();
      if (callTypeRaw.includes('video')) ast.videoCalls += 1;
      else if (callTypeRaw.includes('chat')) ast.chatCalls += 1;
      else ast.voiceCalls += 1;

      if (eventMs > 0) {
        if (eventMs > ast.lastCallMs) {
          ast.lastCallMs = eventMs;
          ast.lastCallAt = new Date(eventMs).toISOString();
        }

        if (eventMs >= todayStartMs) {
          ast.dailyEarnings += earnedINR;
          ast.dailyCalls += 1;
          ast.dailyMinutes += mins;
        } else if (eventMs >= yesterdayStartMs && eventMs < todayStartMs) {
          ast.yesterdayEarnings += earnedINR;
        }

        if (eventMs >= weekStartMs) {
          ast.weeklyEarnings += earnedINR;
          ast.weeklyCalls += 1;
          ast.weeklyMinutes += mins;
        } else if (eventMs >= prevWeekStartMs && eventMs < weekStartMs) {
          ast.prevWeeklyEarnings += earnedINR;
        }

        if (eventMs >= monthStartMs) {
          ast.monthlyEarnings += earnedINR;
          ast.monthlyCalls += 1;
          ast.monthlyMinutes += mins;
        } else if (eventMs >= prevMonthStartMs && eventMs < monthStartMs) {
          ast.prevMonthlyEarnings += earnedINR;
        }

        const ist = getISTParts(eventMs);
        const dayBucket = ast.dailyMap.get(ist.dateKey) || { earnings: 0, calls: 0, minutes: 0 };
        dayBucket.earnings += earnedINR;
        dayBucket.calls += 1;
        dayBucket.minutes += mins;
        ast.dailyMap.set(ist.dateKey, dayBucket);

        const monthBucket = ast.monthlyMap.get(ist.monthKey) || { earnings: 0, calls: 0, minutes: 0 };
        monthBucket.earnings += earnedINR;
        monthBucket.calls += 1;
        monthBucket.minutes += mins;
        ast.monthlyMap.set(ist.monthKey, monthBucket);
      }

      ast.consultations.push({
        id: docSnap.id,
        customerName: c.customerName || c.userName || 'Devotee',
        customerPhone: c.customerPhone || '',
        type: callTypeRaw.includes('video') ? 'Video' : callTypeRaw.includes('chat') ? 'Chat' : 'Voice Call',
        status: cStatus || 'completed',
        durationMinutes: mins,
        ratePerMinINR: rawRate,
        earnedINR,
        date: eventMs > 0 ? new Date(eventMs).toISOString() : '',
        eventMs,
      });
    });

    // Attach payouts and finalize arrays
    const astrologers = Array.from(astrologerMap.values()).map((ast) => {
      const payouts = (payoutsByAst.get(ast.id) || []).sort(
        (a, b) => parseDateMs(b.createdAt) - parseDateMs(a.createdAt)
      );
      const totalPaidOut = payouts
        .filter((p) => ['paid', 'completed', 'approved', 'settled'].includes(p.status))
        .reduce((sum, p) => sum + p.amount, 0);
      const pendingPayouts = payouts.filter((p) => p.status === 'pending');
      const pendingPayoutAmount = pendingPayouts.reduce((sum, p) => sum + p.amount, 0);
      const availableBalance = Math.max(0, ast.allTimeEarnings - totalPaidOut - pendingPayoutAmount);

      const last7Days = last7DayTemplates.map((tpl) => {
        const b = ast.dailyMap.get(tpl.dateKey) || { earnings: 0, calls: 0, minutes: 0 };
        return {
          dateKey: tpl.dateKey,
          label: tpl.label,
          ...b,
        };
      });

      const monthlyHistory = last6MonthTemplates.map((tpl) => {
        const b = ast.monthlyMap.get(tpl.monthKey) || { earnings: 0, calls: 0, minutes: 0 };
        return {
          monthKey: tpl.monthKey,
          label: tpl.label,
          ...b,
        };
      });

      ast.consultations.sort((a: any, b: any) => (b.eventMs || 0) - (a.eventMs || 0));

      return {
        id: ast.id,
        name: ast.name,
        email: ast.email,
        phone: ast.phone,
        city: ast.city,
        tokenNumber: ast.tokenNumber,
        avatar: ast.avatar,
        specialty: ast.specialty,
        ratePerMinINR: ast.ratePerMinINR,
        rating: ast.rating,
        reviewsCount: ast.reviewsCount,
        status: ast.status,
        isOnline: ast.isOnline,
        isActive: ast.isActive,
        isSuspended: ast.isSuspended,
        isFullTimeApproved: ast.isFullTimeApproved,
        dailyEarnings: ast.dailyEarnings,
        dailyCalls: ast.dailyCalls,
        dailyMinutes: ast.dailyMinutes,
        yesterdayEarnings: ast.yesterdayEarnings,
        weeklyEarnings: ast.weeklyEarnings,
        weeklyCalls: ast.weeklyCalls,
        weeklyMinutes: ast.weeklyMinutes,
        prevWeeklyEarnings: ast.prevWeeklyEarnings,
        monthlyEarnings: ast.monthlyEarnings,
        monthlyCalls: ast.monthlyCalls,
        monthlyMinutes: ast.monthlyMinutes,
        prevMonthlyEarnings: ast.prevMonthlyEarnings,
        allTimeEarnings: ast.allTimeEarnings,
        completedCalls: ast.completedCalls,
        totalMinutes: ast.totalMinutes,
        missedOrCancelledCalls: ast.missedOrCancelledCalls,
        voiceCalls: ast.voiceCalls,
        videoCalls: ast.videoCalls,
        chatCalls: ast.chatCalls,
        avgRevenuePerCall:
          ast.completedCalls > 0 ? Math.round(ast.allTimeEarnings / ast.completedCalls) : 0,
        totalPaidOut,
        pendingPayoutAmount,
        pendingPayoutCount: pendingPayouts.length,
        availableBalance,
        lastCallAt: ast.lastCallAt,
        last7Days,
        monthlyHistory,
        recentConsultations: ast.consultations.slice(0, 40),
        payouts,
      };
    });

    astrologers.sort(
      (a, b) =>
        b.monthlyEarnings - a.monthlyEarnings ||
        b.allTimeEarnings - a.allTimeEarnings ||
        a.name.localeCompare(b.name)
    );

    const summary = {
      totalAstrologers: astrologers.length,
      activeAstrologers: astrologers.filter((a) => a.isActive && !a.isSuspended).length,
      onlineAstrologers: astrologers.filter((a) => a.isOnline).length,
      dailyEarnings: astrologers.reduce((s, a) => s + a.dailyEarnings, 0),
      dailyCalls: astrologers.reduce((s, a) => s + a.dailyCalls, 0),
      dailyMinutes: astrologers.reduce((s, a) => s + a.dailyMinutes, 0),
      weeklyEarnings: astrologers.reduce((s, a) => s + a.weeklyEarnings, 0),
      weeklyCalls: astrologers.reduce((s, a) => s + a.weeklyCalls, 0),
      weeklyMinutes: astrologers.reduce((s, a) => s + a.weeklyMinutes, 0),
      monthlyEarnings: astrologers.reduce((s, a) => s + a.monthlyEarnings, 0),
      monthlyCalls: astrologers.reduce((s, a) => s + a.monthlyCalls, 0),
      monthlyMinutes: astrologers.reduce((s, a) => s + a.monthlyMinutes, 0),
      allTimeEarnings: astrologers.reduce((s, a) => s + a.allTimeEarnings, 0),
      totalCompletedCalls: astrologers.reduce((s, a) => s + a.completedCalls, 0),
      totalMinutes: astrologers.reduce((s, a) => s + a.totalMinutes, 0),
      totalPaidOut: astrologers.reduce((s, a) => s + a.totalPaidOut, 0),
      pendingPayoutAmount: astrologers.reduce((s, a) => s + a.pendingPayoutAmount, 0),
      pendingPayoutCount: astrologers.reduce((s, a) => s + a.pendingPayoutCount, 0),
      totalAvailableBalance: astrologers.reduce((s, a) => s + a.availableBalance, 0),
      exchangeRateINRtoUSD: exchangeRate,
      generatedAt: new Date().toISOString(),
    };

    return NextResponse.json({
      success: true,
      summary,
      astrologers,
    });
  } catch (error: any) {
    console.error('[API /admin/astrologer-earnings GET] error:', error);
    return NextResponse.json(
      { success: false, error: error?.message || 'Failed to compute astrologer earnings' },
      { status: 500 }
    );
  }
}

export async function PATCH(req: NextRequest) {
  try {
    const body = await req.json();
    const { payoutId, status, note } = body || {};

    if (!payoutId || !['paid', 'approved', 'rejected', 'pending'].includes(String(status))) {
      return NextResponse.json(
        { success: false, error: 'Invalid payoutId or status' },
        { status: 400 }
      );
    }

    const ref = adminDb.collection('payout_requests').doc(String(payoutId));
    const snap = await ref.get();
    if (!snap.exists) {
      return NextResponse.json({ success: false, error: 'Payout request not found' }, { status: 404 });
    }

    const prevData = snap.data() || {};
    await ref.set(
      {
        status: String(status),
        note: typeof note === 'string' ? note : '',
        updatedAt: new Date().toISOString(),
      },
      { merge: true }
    );

    await recordServerAudit({
      req,
      source: 'Admin Panel',
      module: 'Astrologer Earnings',
      category: 'payment',
      action: `PAYOUT_${String(status).toUpperCase()}`,
      entity: `Payout: ${prevData.astrologerName || prevData.astrologerId || payoutId}`,
      entityId: String(payoutId),
      previousValue: String(prevData.status || 'pending'),
      newValue: String(status),
      severity: status === 'rejected' ? 'warning' : 'info',
      details: `Updated ₹${prevData.amount || 0} payout request from "${prevData.status || 'pending'}" to "${status}".`,
    });

    return NextResponse.json({ success: true });
  } catch (error: any) {
    console.error('[API /admin/astrologer-earnings PATCH] error:', error);
    return NextResponse.json(
      { success: false, error: error?.message || 'Failed to update payout status' },
      { status: 500 }
    );
  }
}
