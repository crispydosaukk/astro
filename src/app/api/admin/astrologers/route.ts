import { NextRequest, NextResponse } from 'next/server';
import { adminDb } from '@/lib/firebase/admin';
import { sendSmtpEmail } from '@/lib/emailSender';
import { sendMsg91Sms, normalizePhoneNumber, buildAllInOneStatusSms } from '@/lib/smsSender';
import { recordServerAudit } from '@/lib/serverAuditLogger';
import { classifyApplicationOrigin, formatOriginLabel } from '@/lib/applicationChannel';

export const dynamic = 'force-dynamic';

const PLACEHOLDER_EMAIL_DOMAINS = ['@astroparihar.verified', '@jyotish.in', '@kundali.org'];

function isRealEmail(email: any): boolean {
  const trimmed = String(email || '').trim().toLowerCase();
  if (!trimmed || !trimmed.includes('@')) return false;
  return !PLACEHOLDER_EMAIL_DOMAINS.some((domain) => trimmed.endsWith(domain));
}

function escapeHtml(text: string): string {
  return String(text || '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

async function resolveCandidateByAstroIdOrPhone(
  astrologerId: string,
  existing: Record<string, any>
): Promise<Record<string, any> | null> {
  try {
    const candSnap = await adminDb.collection('candidates').doc(astrologerId).get();
    if (candSnap.exists) return candSnap.data() || null;
    const astLast10 = String(existing.phone || existing.whatsapp || existing.mobile || '')
      .replace(/\D/g, '')
      .slice(-10);
    if (astLast10.length >= 10) {
      const allCands = await adminDb.collection('candidates').get();
      const matched = allCands.docs.find((cd: any) => {
        const p = String(cd.data()?.phone || cd.data()?.whatsapp || '').replace(/\D/g, '');
        return p.endsWith(astLast10);
      });
      if (matched) return matched.data() || null;
    }
  } catch {}
  return null;
}

async function sendSuspensionOrRestoreEmail(params: {
  astrologerId: string;
  name: string;
  email: string;
  actionType: 'suspended' | 'restored';
  reason?: string;
}): Promise<{ sent: boolean; recipient?: string }> {
  const to = String(params.email || '').trim();
  if (!isRealEmail(to)) return { sent: false };

  const displayName = String(params.name || 'Astrologer').trim();
  const isSuspended = params.actionType === 'suspended';
  const subject = isSuspended
    ? 'Important: Your AstroParihar Astrologer Account Has Been Suspended'
    : 'Good News: Your AstroParihar Astrologer Account Has Been Restored';

  const body = isSuspended
    ? [
        `Namaste ${displayName} Ji,`,
        '',
        'Your AstroParihar Astrologer Portal account has been SUSPENDED by the Administrator.',
        params.reason ? `Reason: ${params.reason}` : '',
        '',
        'While suspended:',
        '- Your Astrologer Dashboard login is temporarily disabled.',
        '- Your profile is hidden from the AstroParihar website and mobile app.',
        '',
        'To appeal this suspension or request reactivation, please contact Admin at admin@astroparihar.com.',
        '',
        'Regards,',
        'Team AstroParihar',
      ]
        .filter(Boolean)
        .join('\n')
    : [
        `Namaste ${displayName} Ji,`,
        '',
        'Your AstroParihar Astrologer Portal account has been RESTORED, reactivated, and set to Online by default.',
        '',
        'Your profile is live on both the AstroParihar App and Website. You can log into your Astrologer Dashboard anytime using your registered mobile number to manage your availability.',
        '',
        'If you need assistance, contact Admin at admin@astroparihar.com.',
        '',
        'Warm regards,',
        'Team AstroParihar',
      ].join('\n');

  const html = isSuspended
    ? `
      <div style="font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, Arial, sans-serif; color: #1c1917; line-height: 1.65;">
        <p>Namaste <strong>${escapeHtml(displayName)} Ji</strong>,</p>
        <p>Your <strong>AstroParihar Astrologer</strong> account has been <strong style="color: #dc2626;">SUSPENDED</strong> by the Administrator.</p>
        ${params.reason ? `<p style="padding: 10px 14px; background: #fef2f2; border: 1px solid #fecaca; border-radius: 8px; color: #991b1b;"><strong>Reason:</strong> ${escapeHtml(params.reason)}</p>` : ''}
        <p>Your Astrologer Dashboard login and customer directory visibility are currently disabled. Please contact Admin at <a href="mailto:admin@astroparihar.com" style="color: #9a3412; font-weight: 600;">admin@astroparihar.com</a> for review or reactivation.</p>
        <p>Regards,<br/>Team AstroParihar</p>
      </div>
    `
    : `
      <div style="font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, Arial, sans-serif; color: #1c1917; line-height: 1.65;">
        <p>Namaste <strong>${escapeHtml(displayName)} Ji</strong>,</p>
        <p>Your <strong>AstroParihar Astrologer</strong> account has been <strong style="color: #059669;">RESTORED</strong>.</p>
        <p>Your dashboard access and customer profile listing are now <strong>Active &amp; Online by default</strong> on both the App and Website. Sign in anytime to manage consultations.</p>
        <p>For any help, write to <a href="mailto:admin@astroparihar.com" style="color: #9a3412; font-weight: 600;">admin@astroparihar.com</a>.</p>
        <p>Warm regards,<br/>Team AstroParihar</p>
      </div>
    `;

  try {
    const res = await sendSmtpEmail({
      to,
      subject,
      body,
      html,
      candidateName: displayName,
      candidateId: params.astrologerId,
    });
    if (res.success) {
      await adminDb
        .collection('communications')
        .add({
          channel: 'Email',
          type: isSuspended ? 'Account Suspension Notice' : 'Account Restored Notice',
          toEmail: to,
          candidate: displayName,
          candidateId: params.astrologerId,
          subject,
          preview: body.slice(0, 140),
          status: 'Delivered',
          direction: 'outbound',
          provider: 'smtp',
          messageId: res.messageId || '',
          createdAt: new Date().toISOString(),
        })
        .catch(() => {});
      return { sent: true, recipient: to };
    }
  } catch (err) {
    console.warn('[admin/astrologers] email notification warning:', err);
  }
  return { sent: false };
}

async function sendSuspensionOrRestoreSms(params: {
  astrologerId: string;
  name: string;
  phone: string;
  actionType: 'suspended' | 'restored';
}): Promise<{
  requested: boolean;
  sent: boolean;
  recipient?: string;
  error?: string;
  skippedReason?: string;
  messageId?: string;
}> {
  const rawPhone = String(params.phone || '').trim();
  const normalized = normalizePhoneNumber(rawPhone);
  if (!normalized || normalized.length < 10) {
    return {
      requested: true,
      sent: false,
      skippedReason: 'No valid mobile number on file.',
    };
  }

  let settingsTemplateId = '';
  let settingsSenderId = '';
  try {
    const settingsSnap = await adminDb.collection('settings').doc('global').get();
    if (settingsSnap.exists) {
      const sData = settingsSnap.data() || {};
      settingsTemplateId = String(sData.msg91StatusTemplateId || '').trim();
      settingsSenderId = String(sData.msg91SenderId || '').trim();
    }
  } catch {}

  const displayName = String(params.name || 'Astrologer').trim();
  const built = buildAllInOneStatusSms({
    actionType: params.actionType,
    name: displayName,
  });

  const envTemplateId =
    params.actionType === 'suspended'
      ? process.env.MSG91_SUSPEND_TEMPLATE_ID || process.env.MSG91_STATUS_TEMPLATE_ID || '6b1a772d3cc291024a0f8932'
      : process.env.MSG91_RESTORE_TEMPLATE_ID || process.env.MSG91_STATUS_TEMPLATE_ID || '6b1a772d3cc291024a0f8932';

  try {
    const res = await sendMsg91Sms({
      phone: rawPhone,
      templateId: settingsTemplateId || envTemplateId,
      senderId: settingsSenderId || undefined,
      message: built.message,
      candidateName: built.variables.name,
      candidateId: params.astrologerId,
      variables: {
        ...built.variables,
        link: 'https://astroparihar.com/astrologer-login',
      },
    });
    if (res.success) {
      await adminDb
        .collection('communications')
        .add({
          channel: 'SMS',
          type: params.actionType === 'suspended' ? 'Account Suspension SMS' : 'Account Restored SMS',
          toPhone: normalized,
          candidate: displayName,
          candidateId: params.astrologerId,
          message: built.message,
          preview: built.message.slice(0, 120),
          status: 'Delivered',
          direction: 'outbound',
          provider: 'MSG91',
          messageId: res.messageId || '',
          createdAt: new Date().toISOString(),
        })
        .catch(() => {});
      return {
        requested: true,
        sent: true,
        recipient: rawPhone,
        messageId: res.messageId,
      };
    }
    return {
      requested: true,
      sent: false,
      recipient: rawPhone,
      error: res.error || 'SMS delivery failed',
    };
  } catch (err: any) {
    return {
      requested: true,
      sent: false,
      recipient: rawPhone,
      error: err?.message || 'SMS delivery error',
    };
  }
}

const MANAGED_ASTROLOGER_STATUSES = [
  'approved',
  'active',
  'full_time',
  'full-time active',
  'probation',
  'verified',
  'onboarded',
  'suspended',
  'deactivated',
  'inactive',
];

function isBlockedStatus(status: string): boolean {
  return ['suspended', 'deactivated', 'inactive', 'blocked'].includes(status);
}

function normalizeAstrologerRecord(id: string, data: Record<string, any>) {
  const status = String(data.status || 'approved').toLowerCase().trim();
  const isSuspended = Boolean(data.isSuspended || status === 'suspended');
  const isActive = isSuspended
    ? false
    : data.isActive !== undefined
    ? Boolean(data.isActive)
    : !['deactivated', 'inactive', 'suspended', 'blocked', 'rejected'].includes(status);
  const isOnline = isSuspended || !isActive ? false : Boolean(data.isOnline);
  const showOnWebsite = isSuspended || !isActive
    ? false
    : data.showOnWebsite !== undefined
    ? Boolean(data.showOnWebsite)
    : data.isPublished !== undefined
    ? Boolean(data.isPublished)
    : true;

  const skillsStr = Array.isArray(data.skills)
    ? data.skills.join(', ')
    : typeof data.skills === 'string' && data.skills.trim()
    ? data.skills
    : Array.isArray(data.specialisations)
    ? data.specialisations.join(', ')
    : data.speciality || data.specialization || 'Vedic Astrology';

  const languagesStr = Array.isArray(data.languages)
    ? data.languages.join(', ')
    : typeof data.languages === 'string' && data.languages.trim()
    ? data.languages
    : 'English, Hindi';

  const expNum =
    Number(data.experienceYears) ||
    (typeof data.experience === 'string'
      ? Number(data.experience.replace(/[^0-9]/g, ''))
      : Number(data.experience)) ||
    10;

  const isFullTimeApproved = Boolean(data.isFullTimeApproved || status === 'full_time' || status === 'verified');
  const probationMonths = Math.max(1, Number(data.probationMonths) || 3);
  const baseTotalDays = Math.max(1, Number(data.probationDaysTotal) || probationMonths * 30);
  const probationStartedAt = String(data.probationStartedAt || data.approvedAt || data.createdAt || '');
  const startMs = probationStartedAt ? Date.parse(probationStartedAt) : 0;
  const rawEndMs = data.probationEndDate ? Date.parse(String(data.probationEndDate)) : 0;
  const endMs = !Number.isNaN(rawEndMs) && rawEndMs > 0
    ? rawEndMs
    : startMs > 0 && !Number.isNaN(startMs)
    ? startMs + baseTotalDays * 86400000
    : 0;
  const probationEndDate = endMs > 0 ? new Date(endMs).toISOString() : '';
  const effectiveTotalDays =
    startMs > 0 && !Number.isNaN(startMs) && endMs > startMs
      ? Math.max(1, Math.round((endMs - startMs) / 86400000))
      : baseTotalDays;
  const nowMs = Date.now();
  const probationDaysElapsed =
    startMs > 0 && !Number.isNaN(startMs)
      ? Math.max(1, Math.min(effectiveTotalDays, Math.floor(Math.max(0, nowMs - startMs) / 86400000) + 1))
      : 0;
  const probationDaysRemaining =
    endMs > 0 ? Math.max(0, Math.ceil((endMs - nowMs) / 86400000)) : effectiveTotalDays;
  const probationOverdueDays =
    endMs > 0 && nowMs > endMs && !isFullTimeApproved
      ? Math.max(1, Math.floor((nowMs - endMs) / 86400000))
      : 0;
  const probationProgressPct =
    effectiveTotalDays > 0
      ? Math.min(100, Math.max(0, Math.round((probationDaysElapsed / effectiveTotalDays) * 100)))
      : 0;

  const checkpointLogs = Array.isArray(data.checkpointLogs) ? data.checkpointLogs : [];
  const checkpointsTotal = Number(data.checkpointsTotal) || 3;
  const checkpointsCompleted = Math.min(
    checkpointsTotal,
    Number(data.checkpointsCompleted ?? checkpointLogs.length) || 0
  );
  const probationAuditStatus = isFullTimeApproved
    ? 'completed'
    : probationOverdueDays > 0
    ? 'overdue'
    : String(data.probationAuditStatus || 'active');

  const origin = classifyApplicationOrigin(data);
  const channelLabel = data.submittedFrom || formatOriginLabel(origin);

  return {
    id,
    name: data.name || 'Unknown Astrologer',
    email: data.email || '',
    phone: data.phone || data.whatsapp || data.mobile || '',
    specialty: skillsStr,
    experience: expNum,
    rating: Number(data.rating) || 4.9,
    reviewsCount: Number(data.reviewsCount || data.reviews) || 0,
    consultations: Number(data.totalConsultations || data.consultations || data.consultationsCount) || 0,
    revenue: data.revenue || '₹0',
    amount: Number(data.amount || data.pricePerMinute || data.pricePerMin || data.price) || 25,
    badge: data.badge || (status === 'probation' ? 'Probation' : 'Top Rated'),
    status,
    previousStatus: data.previousStatus || (isBlockedStatus(status) ? 'approved' : status),
    isOnline,
    isActive,
    isSuspended,
    isFeatured: Boolean(data.isFeatured),
    isFullTimeApproved,
    probationMonths,
    probationDaysTotal: effectiveTotalDays,
    probationDaysElapsed,
    probationDaysRemaining,
    probationOverdueDays,
    probationProgressPct,
    probationStartedAt,
    probationTarget: Number(data.probationTarget) || 25,
    probationEndDate,
    checkpointsCompleted,
    checkpointsTotal,
    checkpointLogs,
    probationAuditStatus,
    applicationChannel: origin,
    channelLabel,
    platform: String(data.platform || ''),
    submittedFrom: String(data.submittedFrom || ''),
    source: String(data.source || ''),
    fullTimeApprovalRequested: Boolean(data.fullTimeApprovalRequested),
    fullTimeApprovalRequestedAt: String(data.fullTimeApprovalRequestedAt || ''),
    realCompletedConsultations: 0,
    dashboardDisabled: Boolean(data.dashboardDisabled || isSuspended || !isActive),
    showOnWebsite,
    suspensionReason: data.suspensionReason || '',
    suspendedAt: data.suspendedAt || '',
    avatar:
      data.profileImageUrl ||
      data.photoURL ||
      data.avatar ||
      data.imageUrl ||
      `https://ui-avatars.com/api/?name=${encodeURIComponent(data.name || 'Astrologer')}&background=713B32&color=fff&size=256`,
    tokenNumber: data.tokenNumber || 'N/A',
    dob: data.dob || '',
    gender: data.gender || '',
    city: data.city || 'Varanasi, India',
    phoneType: data.phoneType || '',
    languages: languagesStr,
    learningSource: data.learningSource || '',
    workingElsewhere: data.workingElsewhere || '',
    dailyHours: data.dailyHours || '',
    createdAt: data.createdAt || '',
    updatedAt: data.updatedAt || '',
    bio: data.bio || data.about || '',
    education: data.education || '',
    certifications: Array.isArray(data.certifications) ? data.certifications : [],
    reviewsList: Array.isArray(data.reviewsList) ? data.reviewsList : [],
  };
}

async function mirrorCandidateStatus(astrologerId: string, patch: Record<string, any>) {
  try {
    const candRef = adminDb.collection('candidates').doc(astrologerId);
    const snap = await candRef.get();
    if (snap.exists) {
      await candRef.set(patch, { merge: true });
    }
  } catch (err) {
    console.warn('[admin/astrologers] candidate mirror warning:', err);
  }
}

export async function GET(req: NextRequest) {
  try {
    const { searchParams } = new URL(req.url);
    const includeAll = searchParams.get('includeAll') === 'true';

    const snap = await adminDb.collection('astrologers').get();
    const list: ReturnType<typeof normalizeAstrologerRecord>[] = [];

    const completedMap = new Map<string, number>();
    try {
      const cSnap = await adminDb
        .collection('consultations')
        .where('status', '==', 'completed')
        .get();
      cSnap.docs.forEach((cDoc: any) => {
        const astId = String(cDoc.data()?.astrologerId || '').trim();
        if (astId) {
          completedMap.set(astId, (completedMap.get(astId) || 0) + 1);
        }
      });
    } catch {}

    const isGenericAstroName = (val: any): boolean => {
      const s = String(val || '').trim().toLowerCase();
      return !s || ['verified astrologer', 'astrologer', 'astrologer candidate', 'unknown astrologer', 'acharya'].includes(s);
    };

    const candSnapById = new Map<string, Record<string, any>>();
    try {
      const needsCandidateLookup = snap.docs.some((d: any) => isGenericAstroName(d.data()?.name));
      if (needsCandidateLookup) {
        const candsSnap = await adminDb.collection('candidates').get();
        candsSnap.docs.forEach((cd: any) => {
          candSnapById.set(cd.id, cd.data() || {});
        });
      }
    } catch {}

    snap.docs.forEach((docSnap: any) => {
      const data = docSnap.data() || {};
      const status = String(data.status || '').toLowerCase().trim();
      const isManaged =
        includeAll ||
        MANAGED_ASTROLOGER_STATUSES.includes(status) ||
        Boolean(data.isVerified || data.isSuspended || data.previousStatus);

      if (isManaged) {
        const mergedData = { ...data };
        if (isGenericAstroName(mergedData.name)) {
          const cand = candSnapById.get(docSnap.id);
          const realName = cand
            ? [cand.name, cand.fullName, cand.applicationData?.name, cand.applicationData?.fullName].find(
                (n) => !isGenericAstroName(n)
              )
            : null;
          if (realName) {
            mergedData.name = String(realName).trim();
          }
        }
        const rec = normalizeAstrologerRecord(docSnap.id, mergedData);
        rec.realCompletedConsultations = Math.max(
          Number(data.consultationsCount || 0),
          completedMap.get(docSnap.id) || 0
        );
        list.push(rec);
      }
    });

    list.sort((a, b) => {
      if (a.isSuspended !== b.isSuspended) return a.isSuspended ? 1 : -1;
      if (a.isActive !== b.isActive) return a.isActive ? -1 : 1;
      if (a.isOnline !== b.isOnline) return a.isOnline ? -1 : 1;
      return a.name.localeCompare(b.name);
    });

    const stats = {
      total: list.length,
      activeCount: list.filter((a) => a.isActive && !a.isSuspended).length,
      inactiveCount: list.filter((a) => !a.isActive && !a.isSuspended).length,
      onlineCount: list.filter((a) => a.isOnline && a.isActive && !a.isSuspended).length,
      offlineCount: list.filter((a) => !a.isOnline && a.isActive && !a.isSuspended).length,
      suspendedCount: list.filter((a) => a.isSuspended).length,
      fullTimeCount: list.filter((a) => a.isFullTimeApproved && !a.isSuspended).length,
    };

    return NextResponse.json({
      success: true,
      astrologers: list,
      stats,
    });
  } catch (error: any) {
    console.error('[API /admin/astrologers GET] error:', error);
    return NextResponse.json(
      { success: false, error: error?.message || 'Failed to load human astrologers' },
      { status: 500 }
    );
  }
}

export async function POST(req: NextRequest) {
  try {
    const body = await req.json();
    const { action, astrologerId } = body;
    const nowIso = new Date().toISOString();

    if (action === 'create_astrologer') {
      const input = body.astrologer || {};
      const name = String(input.name || '').trim();
      const phone = String(input.phone || '').trim();
      if (!name) {
        return NextResponse.json(
          { success: false, error: 'Astrologer name is required' },
          { status: 400 }
        );
      }

      const newId = `ast-${Date.now()}`;
      const skillsArr = Array.isArray(input.skills)
        ? input.skills
        : String(input.specialty || input.skills || 'Vedic Astrology')
            .split(',')
            .map((s: string) => s.trim())
            .filter(Boolean);
      const langsArr = Array.isArray(input.languages)
        ? input.languages
        : String(input.languages || 'Hindi, English')
            .split(',')
            .map((s: string) => s.trim())
            .filter(Boolean);
      const rate = Math.max(1, Number(input.amount) || 25);

      const newRecord = {
        id: newId,
        name,
        email: String(input.email || '').trim(),
        phone,
        skills: skillsArr.join(', '),
        specialisations: skillsArr,
        speciality: skillsArr[0] || 'Vedic Astrology',
        languages: langsArr.join(', '),
        experienceYears: Number(input.experience) || 10,
        experience: `${Number(input.experience) || 10} Years`,
        amount: rate,
        pricePerMin: rate,
        pricePerMinute: rate,
        rating: Number(input.rating) || 4.9,
        reviewsCount: Number(input.reviewsCount) || 0,
        reviews: Number(input.reviewsCount) || 0,
        consultations: Number(input.consultations) || 0,
        totalConsultations: Number(input.consultations) || 0,
        badge: input.badge || 'Verified Expert',
        city: input.city || 'Varanasi, India',
        bio: input.bio || `${name} is a verified Vedic Astrologer providing personalized astrological guidance.`,
        about: input.bio || `${name} is a verified Vedic Astrologer providing personalized astrological guidance.`,
        profileImageUrl:
          input.avatar ||
          `https://ui-avatars.com/api/?name=${encodeURIComponent(name)}&background=713B32&color=fff&size=256`,
        status: 'approved',
        previousStatus: 'approved',
        isVerified: true,
        isFullTimeApproved: true,
        isActive: true,
        isSuspended: false,
        dashboardDisabled: false,
        isOnline: input.isOnline !== undefined ? Boolean(input.isOnline) : true,
        showOnWebsite: true,
        isPublished: true,
        isFeatured: Boolean(input.isFeatured),
        createdAt: nowIso,
        updatedAt: nowIso,
      };

      await adminDb.collection('astrologers').doc(newId).set(newRecord);
      await recordServerAudit({
        req,
        source: 'Admin Panel',
        module: 'Human Astrologers',
        category: 'astrologer',
        action: 'ASTROLOGER_CREATED',
        entity: `Astrologer: ${name}`,
        entityId: newId,
        newValue: `Rate ₹${rate}/min · Status: approved`,
        details: `Created new human astrologer profile (${phone || newRecord.email || 'no phone'}).`,
      });
      return NextResponse.json({
        success: true,
        astrologer: normalizeAstrologerRecord(newId, newRecord),
      });
    }

    if (!astrologerId) {
      return NextResponse.json(
        { success: false, error: 'astrologerId is required' },
        { status: 400 }
      );
    }

    const docRef = adminDb.collection('astrologers').doc(astrologerId);
    const snap = await docRef.get();
    let existing: Record<string, any> | null = snap.exists ? snap.data() || {} : null;
    if (!existing) {
      try {
        const candFallbackSnap = await adminDb.collection('candidates').doc(astrologerId).get();
        if (candFallbackSnap.exists) {
          existing = candFallbackSnap.data() || {};
        }
      } catch {}
    }
    if (!existing) {
      return NextResponse.json(
        { success: false, error: 'Astrologer record not found' },
        { status: 404 }
      );
    }
    const currentStatus = String(existing.status || 'approved').toLowerCase().trim();

    // 1. Toggle Online / Offline
    if (action === 'toggle_online') {
      const nextOnline = Boolean(body.isOnline);
      if (nextOnline && (existing.isSuspended || currentStatus === 'suspended')) {
        return NextResponse.json(
          { success: false, error: 'Cannot set a suspended astrologer Online. Unsuspend first.' },
          { status: 400 }
        );
      }
      if (nextOnline && (existing.isActive === false || currentStatus === 'deactivated')) {
        return NextResponse.json(
          { success: false, error: 'Cannot set a deactivated astrologer Online. Activate first.' },
          { status: 400 }
        );
      }
      const patch = {
        isOnline: nextOnline,
        updatedAt: nowIso,
      };
      await docRef.set(patch, { merge: true });
      await recordServerAudit({
        req,
        source: 'Admin Panel',
        module: 'Human Astrologers',
        category: 'status',
        action: nextOnline ? 'ASTROLOGER_SET_ONLINE' : 'ASTROLOGER_SET_OFFLINE',
        entity: `Astrologer: ${existing.name || astrologerId}`,
        entityId: astrologerId,
        previousValue: existing.isOnline ? 'Online' : 'Offline',
        newValue: nextOnline ? 'Online' : 'Offline',
        details: `Toggled availability to ${nextOnline ? 'Online' : 'Offline'}.`,
      });
      return NextResponse.json({
        success: true,
        astrologer: normalizeAstrologerRecord(astrologerId, { ...existing, ...patch }),
      });
    }

    // 2. Toggle Active / Deactive
    if (action === 'toggle_active') {
      const nextActive = Boolean(body.isActive);
      if (nextActive && (existing.isSuspended || currentStatus === 'suspended')) {
        return NextResponse.json(
          { success: false, error: 'This astrologer is suspended. Unsuspend to reactivate.' },
          { status: 400 }
        );
      }

      const restoredStatus =
        existing.previousStatus && !isBlockedStatus(String(existing.previousStatus).toLowerCase())
          ? existing.previousStatus
          : 'approved';

      const patch: Record<string, any> = nextActive
        ? {
            isActive: true,
            isSuspended: false,
            dashboardDisabled: false,
            showOnWebsite: true,
            isPublished: true,
            isOnline: true,
            status: isBlockedStatus(currentStatus) ? restoredStatus : currentStatus || 'approved',
            reactivatedAt: nowIso,
            updatedAt: nowIso,
          }
        : {
            isActive: false,
            isOnline: false,
            dashboardDisabled: true,
            showOnWebsite: false,
            isPublished: false,
            previousStatus: isBlockedStatus(currentStatus)
              ? existing.previousStatus || 'approved'
              : currentStatus || 'approved',
            status: 'deactivated',
            deactivatedAt: nowIso,
            updatedAt: nowIso,
          };

      await docRef.set(patch, { merge: true });
      await mirrorCandidateStatus(astrologerId, {
        isActive: patch.isActive,
        isOnline: patch.isOnline,
        dashboardDisabled: patch.dashboardDisabled,
        status: patch.status,
        showOnWebsite: patch.showOnWebsite,
        isPublished: patch.isPublished,
        updatedAt: nowIso,
      });

      await recordServerAudit({
        req,
        source: 'Admin Panel',
        module: 'Human Astrologers',
        category: 'status',
        action: nextActive ? 'ASTROLOGER_ACTIVATED' : 'ASTROLOGER_DEACTIVATED',
        entity: `Astrologer: ${existing.name || astrologerId}`,
        entityId: astrologerId,
        previousValue: String(existing.status || (existing.isActive === false ? 'deactivated' : 'active')),
        newValue: String(patch.status),
        severity: nextActive ? 'info' : 'warning',
        details: `Account ${nextActive ? 'reactivated' : 'deactivated'} by Admin.`,
      });

      return NextResponse.json({
        success: true,
        astrologer: normalizeAstrologerRecord(astrologerId, { ...existing, ...patch }),
      });
    }

    // 3. Suspend Astrologer (Hides from App & Web + Forces Offline + Disables Individual Dashboard)
    if (action === 'suspend') {
      const reason = String(body.reason || '').trim() || 'Suspended by Administrator';
      const candForSuspend =
        !existing.email || !existing.name
          ? await resolveCandidateByAstroIdOrPhone(astrologerId, existing)
          : null;
      const patch = {
        isSuspended: true,
        isActive: false,
        isOnline: false,
        showOnWebsite: false,
        isPublished: false,
        dashboardDisabled: true,
        previousStatus: isBlockedStatus(currentStatus)
          ? existing.previousStatus || 'approved'
          : currentStatus || 'approved',
        status: 'suspended',
        suspensionReason: reason,
        suspendedAt: nowIso,
        suspendedBy: 'Admin',
        updatedAt: nowIso,
      };

      await docRef.set(patch, { merge: true });
      await mirrorCandidateStatus(astrologerId, {
        isSuspended: true,
        isActive: false,
        dashboardDisabled: true,
        status: 'suspended',
        lifecycleStatus: 'suspended',
        applicationStatus: 'Suspended',
        suspensionReason: reason,
        suspendedAt: nowIso,
        showOnWebsite: false,
        isPublished: false,
        updatedAt: nowIso,
      });

      const sendEmailFlag = body.sendEmail !== false;
      const sendSmsFlag = body.sendSms !== false;
      const resolvedName = existing.name || candForSuspend?.name || 'Astrologer';
      const resolvedEmail = existing.email || candForSuspend?.email || '';
      const resolvedPhone = existing.phone || existing.whatsapp || existing.mobile || candForSuspend?.phone || candForSuspend?.whatsapp || '';

      const emailNotification = sendEmailFlag
        ? await sendSuspensionOrRestoreEmail({
            astrologerId,
            name: resolvedName,
            email: resolvedEmail,
            actionType: 'suspended',
            reason,
          })
        : { sent: false, skippedReason: 'Skipped by admin' };

      const smsNotification = sendSmsFlag
        ? await sendSuspensionOrRestoreSms({
            astrologerId,
            name: resolvedName,
            phone: resolvedPhone,
            actionType: 'suspended',
          })
        : { requested: false, sent: false };

      await recordServerAudit({
        req,
        source: 'Admin Panel',
        module: 'Human Astrologers',
        category: 'status',
        action: 'ASTROLOGER_SUSPENDED',
        entity: `Astrologer: ${resolvedName || astrologerId}`,
        entityId: astrologerId,
        previousValue: String(currentStatus || 'approved'),
        newValue: 'suspended',
        severity: 'warning',
        details: `Suspended account (${reason}). Email sent: ${emailNotification.sent ? 'Yes' : 'No'} · SMS sent: ${smsNotification.sent ? 'Yes' : 'No'}.`,
      });

      return NextResponse.json({
        success: true,
        astrologer: normalizeAstrologerRecord(astrologerId, { ...existing, ...patch }),
        emailNotification,
        smsNotification,
      });
    }

    // 4. Unsuspend / Restore Astrologer
    if (action === 'unsuspend') {
      const restoredStatus =
        existing.previousStatus && !isBlockedStatus(String(existing.previousStatus).toLowerCase())
          ? existing.previousStatus
          : 'approved';

      const isGenericName = (val: any): boolean => {
        const s = String(val || '').trim().toLowerCase();
        return !s || ['verified astrologer', 'astrologer', 'astrologer candidate', 'unknown astrologer', 'acharya'].includes(s);
      };

      // Backfill real profile details from candidates/{id} (or matching phone) if astrologers/{id} ever had generic placeholder name
      const candData = await resolveCandidateByAstroIdOrPhone(astrologerId, existing);

      const patch: Record<string, any> = {
        isSuspended: false,
        isActive: true,
        dashboardDisabled: false,
        showOnWebsite: true,
        isPublished: true,
        isOnline: true,
        status: restoredStatus,
        suspensionReason: '',
        unsuspendedAt: nowIso,
        updatedAt: nowIso,
      };

      if (candData) {
        const candName = [candData.name, candData.fullName, candData.applicationData?.name]
          .find((n) => !isGenericName(n));
        if (isGenericName(existing.name) && candName) {
          patch.name = String(candName).trim();
        }
        if (!existing.email && candData.email) patch.email = candData.email;
        if (!existing.phone && (candData.phone || candData.whatsapp)) patch.phone = candData.phone || candData.whatsapp;
        if (!existing.city && (candData.city || candData.location)) patch.city = candData.city || candData.location;
        if (!existing.skills && candData.specialisations) {
          patch.skills = Array.isArray(candData.specialisations)
            ? candData.specialisations.join(', ')
            : candData.specialisations;
        }
        if (!existing.experience && candData.experience) patch.experience = candData.experience;
        if (!existing.bio && (candData.bio || candData.about)) patch.bio = candData.bio || candData.about;
      }

      await docRef.set(patch, { merge: true });
      await mirrorCandidateStatus(astrologerId, {
        isSuspended: false,
        isActive: true,
        dashboardDisabled: false,
        status: restoredStatus,
        lifecycleStatus: restoredStatus === 'full_time' ? 'verified' : 'probation',
        applicationStatus: 'Approved',
        suspensionReason: '',
        showOnWebsite: true,
        isPublished: true,
        isOnline: true,
        updatedAt: nowIso,
      });

      const sendEmailFlag = body.sendEmail !== false;
      const sendSmsFlag = body.sendSms !== false;
      const resolvedName = patch.name || existing.name || candData?.name || 'Astrologer';
      const resolvedEmail = patch.email || existing.email || candData?.email || '';
      const resolvedPhone =
        patch.phone || existing.phone || existing.whatsapp || existing.mobile || candData?.phone || candData?.whatsapp || '';

      const emailNotification = sendEmailFlag
        ? await sendSuspensionOrRestoreEmail({
            astrologerId,
            name: resolvedName,
            email: resolvedEmail,
            actionType: 'restored',
          })
        : { sent: false, skippedReason: 'Skipped by admin' };

      const smsNotification = sendSmsFlag
        ? await sendSuspensionOrRestoreSms({
            astrologerId,
            name: resolvedName,
            phone: resolvedPhone,
            actionType: 'restored',
          })
        : { requested: false, sent: false };

      await recordServerAudit({
        req,
        source: 'Admin Panel',
        module: 'Human Astrologers',
        category: 'status',
        action: 'ASTROLOGER_RESTORED',
        entity: `Astrologer: ${resolvedName || astrologerId}`,
        entityId: astrologerId,
        previousValue: 'suspended',
        newValue: String(restoredStatus),
        details: `Restored suspended astrologer account to "${restoredStatus}". Email sent: ${emailNotification.sent ? 'Yes' : 'No'} · SMS sent: ${smsNotification.sent ? 'Yes' : 'No'}.`,
      });

      return NextResponse.json({
        success: true,
        astrologer: normalizeAstrologerRecord(astrologerId, { ...existing, ...patch }),
        emailNotification,
        smsNotification,
      });
    }

    // 5. Toggle Featured
    if (action === 'toggle_featured') {
      const nextFeatured = Boolean(body.isFeatured);
      const patch = {
        isFeatured: nextFeatured,
        updatedAt: nowIso,
      };
      await docRef.set(patch, { merge: true });
      await recordServerAudit({
        req,
        source: 'Admin Panel',
        module: 'Human Astrologers',
        category: 'astrologer',
        action: nextFeatured ? 'ASTROLOGER_FEATURED' : 'ASTROLOGER_UNFEATURED',
        entity: `Astrologer: ${existing.name || astrologerId}`,
        entityId: astrologerId,
        previousValue: existing.isFeatured ? 'Featured' : 'Standard',
        newValue: nextFeatured ? 'Featured' : 'Standard',
        details: `${nextFeatured ? 'Featured' : 'Removed featured badge for'} astrologer profile.`,
      });
      return NextResponse.json({
        success: true,
        astrologer: normalizeAstrologerRecord(astrologerId, { ...existing, ...patch }),
      });
    }

    // 6. Approve Full-Time
    if (action === 'approve_full_time') {
      const patch = {
        isFullTimeApproved: true,
        fullTimeApprovalRequested: false,
        fullTimeApprovedAt: nowIso,
        isVerified: true,
        isSuspended: false,
        isActive: true,
        dashboardDisabled: false,
        showOnWebsite: true,
        isPublished: true,
        isOnline: true,
        status: 'full_time',
        lifecycleStatus: 'full_time',
        previousStatus: 'full_time',
        badge: existing.badge && existing.badge !== 'Probation' ? existing.badge : 'Verified Expert',
        updatedAt: nowIso,
      };
      await docRef.set(patch, { merge: true });
      await mirrorCandidateStatus(astrologerId, {
        isFullTimeApproved: true,
        fullTimeApprovalRequested: false,
        isVerified: true,
        isSuspended: false,
        isActive: true,
        dashboardDisabled: false,
        status: 'full_time',
        lifecycleStatus: 'full_time',
        updatedAt: nowIso,
      });
      await recordServerAudit({
        req,
        source: 'Admin Panel',
        module: 'Human Astrologers',
        category: 'status',
        action: 'ASTROLOGER_FULL_TIME_APPROVED',
        entity: `Astrologer: ${existing.name || astrologerId}`,
        entityId: astrologerId,
        previousValue: String(currentStatus),
        newValue: 'full_time',
        details: 'Approved astrologer from Probation to Full-Time Verified status.',
      });
      return NextResponse.json({
        success: true,
        astrologer: normalizeAstrologerRecord(astrologerId, { ...existing, ...patch }),
      });
    }

    // 6B. Extend Probation Period
    if (action === 'extend_probation') {
      const extensionDays = Math.max(
        1,
        Number(body.extensionDays) || Number(body.extensionMonths || 1) * 30
      );
      const startedIso = String(existing.probationStartedAt || existing.approvedAt || existing.createdAt || nowIso);
      const startMs = Date.parse(startedIso) || Date.now();
      const currentEndMs = existing.probationEndDate
        ? Math.max(Date.now(), new Date(existing.probationEndDate).getTime())
        : Math.max(Date.now(), startMs + (Number(existing.probationDaysTotal || (Number(existing.probationMonths || 3) * 30))) * 86400000);
      const nextEndDate =
        typeof body.probationEndDate === 'string' && body.probationEndDate.trim()
          ? new Date(body.probationEndDate.trim()).toISOString()
          : new Date(currentEndMs + extensionDays * 24 * 60 * 60 * 1000).toISOString();
      const nextTotalDays = Math.max(
        1,
        Math.round((Date.parse(nextEndDate) - startMs) / 86400000)
      );
      const patch = {
        status: 'probation',
        lifecycleStatus: 'probation',
        isFullTimeApproved: false,
        fullTimeApprovalRequested: false,
        isActive: true,
        isSuspended: false,
        dashboardDisabled: false,
        probationStartedAt: startedIso,
        probationEndDate: nextEndDate,
        probationDaysTotal: nextTotalDays,
        probationAuditStatus: 'extended',
        probationMonths:
          body.probationMonths !== undefined
            ? Math.max(1, Number(body.probationMonths) || 3)
            : Number(existing.probationMonths || 3),
        probationTarget:
          body.probationTarget !== undefined
            ? Math.max(1, Number(body.probationTarget) || 25)
            : Number(existing.probationTarget || 25),
        updatedAt: nowIso,
      };
      await docRef.set(patch, { merge: true });
      await mirrorCandidateStatus(astrologerId, {
        status: 'probation',
        lifecycleStatus: 'probation',
        isFullTimeApproved: false,
        fullTimeApprovalRequested: false,
        probationStartedAt: startedIso,
        probationEndDate: nextEndDate,
        probationDaysTotal: nextTotalDays,
        probationAuditStatus: 'extended',
        updatedAt: nowIso,
      });
      await recordServerAudit({
        req,
        source: 'Admin Panel',
        module: 'Probation Tracker',
        category: 'status',
        action: 'ASTROLOGER_PROBATION_EXTENDED',
        entity: `Astrologer: ${existing.name || astrologerId}`,
        entityId: astrologerId,
        previousValue: String(existing.probationEndDate || currentStatus),
        newValue: nextEndDate,
        details: `Extended probation by ${extensionDays} day(s) until ${nextEndDate.slice(0, 10)} (total window: ${nextTotalDays} days).`,
      });
      return NextResponse.json({
        success: true,
        astrologer: normalizeAstrologerRecord(astrologerId, { ...existing, ...patch }),
      });
    }

    // 6C. Add Probation Audit Checkpoint
    if (action === 'add_checkpoint') {
      const existingLogs = Array.isArray(existing.checkpointLogs) ? existing.checkpointLogs : [];
      const dayNumber = Math.max(1, Number(body.day) || (existingLogs.length === 0 ? 7 : existingLogs.length === 1 ? 30 : 60));
      const scoreVal = Math.max(0, Math.min(100, Number(body.score) || 90));
      const notesVal = String(body.notes || '').trim() || `Day ${dayNumber} probation audit checkpoint completed.`;
      const nextAuditStatus = String(body.probationAuditStatus || existing.probationAuditStatus || 'active');
      const newLog = {
        day: dayNumber,
        date: new Date().toISOString().slice(0, 10),
        notes: notesVal,
        score: scoreVal,
        auditor: String(body.auditor || 'Admin Reviewer'),
        recordedAt: nowIso,
      };
      const nextLogs = [...existingLogs, newLog];
      const nextTotal = Math.max(Number(existing.checkpointsTotal) || 3, nextLogs.length);
      const patch = {
        checkpointLogs: nextLogs,
        checkpointsCompleted: nextLogs.length,
        checkpointsTotal: nextTotal,
        probationAuditStatus: nextAuditStatus,
        updatedAt: nowIso,
      };
      await docRef.set(patch, { merge: true });
      await mirrorCandidateStatus(astrologerId, {
        checkpointLogs: nextLogs,
        checkpointsCompleted: nextLogs.length,
        probationAuditStatus: nextAuditStatus,
        updatedAt: nowIso,
      });
      await recordServerAudit({
        req,
        source: 'Admin Panel',
        module: 'Probation Tracker',
        category: 'review',
        action: 'PROBATION_CHECKPOINT_LOGGED',
        entity: `Astrologer: ${existing.name || astrologerId}`,
        entityId: astrologerId,
        newValue: `Day ${dayNumber} · ${scoreVal}%`,
        details: `Logged Day ${dayNumber} probation audit checkpoint (${scoreVal}%): ${notesVal}`,
      });
      return NextResponse.json({
        success: true,
        astrologer: normalizeAstrologerRecord(astrologerId, { ...existing, ...patch }),
      });
    }

    // 6D. Update Probation Tracking Settings (Days, Target, Start/End Date, Risk Status)
    if (action === 'update_probation_settings') {
      const startedAt =
        typeof body.probationStartedAt === 'string' && body.probationStartedAt.trim()
          ? new Date(body.probationStartedAt.trim()).toISOString()
          : String(existing.probationStartedAt || existing.approvedAt || existing.createdAt || nowIso);
      const startMs = Date.parse(startedAt) || Date.now();
      const targetCalls = Math.max(1, Number(body.probationTarget) || Number(existing.probationTarget) || 25);
      const monthsVal = Math.max(1, Number(body.probationMonths) || Number(existing.probationMonths) || 3);
      let endDateIso = '';
      if (typeof body.probationEndDate === 'string' && body.probationEndDate.trim()) {
        endDateIso = new Date(body.probationEndDate.trim()).toISOString();
      } else {
        const dTotal = Math.max(1, Number(body.probationDaysTotal) || monthsVal * 30);
        endDateIso = new Date(startMs + dTotal * 86400000).toISOString();
      }
      const computedDaysTotal = Math.max(1, Math.round((Date.parse(endDateIso) - startMs) / 86400000));
      const nextAuditStatus = String(body.probationAuditStatus || existing.probationAuditStatus || 'active');

      const patch = {
        probationStartedAt: startedAt,
        probationEndDate: endDateIso,
        probationDaysTotal: computedDaysTotal,
        probationMonths: monthsVal,
        probationTarget: targetCalls,
        probationAuditStatus: nextAuditStatus,
        updatedAt: nowIso,
      };
      await docRef.set(patch, { merge: true });
      await mirrorCandidateStatus(astrologerId, {
        ...patch,
      });
      await recordServerAudit({
        req,
        source: 'Admin Panel',
        module: 'Probation Tracker',
        category: 'status',
        action: 'PROBATION_SETTINGS_UPDATED',
        entity: `Astrologer: ${existing.name || astrologerId}`,
        entityId: astrologerId,
        previousValue: String(existing.probationEndDate || '').slice(0, 10) || 'default',
        newValue: `${computedDaysTotal}d (${endDateIso.slice(0, 10)}) · Target ${targetCalls}`,
        details: `Updated probation tracking configuration (${startedAt.slice(0, 10)} → ${endDateIso.slice(0, 10)}, target ${targetCalls} calls, status ${nextAuditStatus}).`,
      });
      return NextResponse.json({
        success: true,
        astrologer: normalizeAstrologerRecord(astrologerId, { ...existing, ...patch }),
      });
    }

    // 6E. Send Credentials / Probation Reminder Email
    if (action === 'send_credentials_email') {
      const targetEmail = String(body.email || existing.email || '').trim();
      if (!isRealEmail(targetEmail)) {
        return NextResponse.json(
          { success: false, error: 'No valid email address found for this astrologer' },
          { status: 400 }
        );
      }
      const norm = normalizeAstrologerRecord(astrologerId, existing);
      const customNote = String(body.message || '').trim();
      const subject = 'AstroParihar Portal Access & Probation Status Update';
      const bodyText = [
        `Namaste ${norm.name} Ji,`,
        '',
        'Here is your current AstroParihar Astrologer Portal & Probation Summary:',
        `- Registered Mobile Number: ${norm.phone || 'Your registered phone'}`,
        `- Probation Window: ${norm.probationStartedAt ? norm.probationStartedAt.slice(0, 10) : 'Active'} to ${norm.probationEndDate ? norm.probationEndDate.slice(0, 10) : 'Ongoing'}`,
        `- Probation Progress: Day ${norm.probationDaysElapsed} of ${norm.probationDaysTotal} (${norm.probationDaysRemaining} days remaining)`,
        `- Consultation Target Progress: ${Math.max(Number(norm.consultations || 0), Number(norm.realCompletedConsultations || 0))} / ${norm.probationTarget} completed calls`,
        '',
        customNote ? `Admin Note: ${customNote}\n` : '',
        'Sign in via the AstroParihar Mobile App (Astrologer Sign In) or https://astroparihar.com/astrologer-login using OTP.',
        '',
        'Warm regards,',
        'Team AstroParihar (admin@astroparihar.com)',
      ]
        .filter(Boolean)
        .join('\n');
      const html = `
        <div style="font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, Arial, sans-serif; color: #1c1917; line-height: 1.65;">
          <p>Namaste <strong>${escapeHtml(norm.name)} Ji</strong>,</p>
          <p>Here is your AstroParihar Astrologer Portal login &amp; probation tracking summary:</p>
          <div style="background: #fdfbf7; border: 1px solid #e7dcc8; border-radius: 10px; padding: 14px 18px; margin: 14px 0; font-size: 13.5px;">
            <div><strong>Mobile Login:</strong> ${escapeHtml(norm.phone || 'Registered number')} (OTP Verification)</div>
            <div><strong>Probation Timeline:</strong> Day ${norm.probationDaysElapsed} of ${norm.probationDaysTotal} (${norm.probationDaysRemaining} days left)</div>
            <div><strong>End Date:</strong> ${escapeHtml(norm.probationEndDate ? norm.probationEndDate.slice(0, 10) : 'Active')}</div>
            <div><strong>Consultations Completed:</strong> ${Math.max(Number(norm.consultations || 0), Number(norm.realCompletedConsultations || 0))} / ${norm.probationTarget}</div>
          </div>
          ${customNote ? `<p style="padding: 10px 14px; background: #fffbeb; border: 1px solid #fde68a; border-radius: 8px;"><strong>Note from Admin:</strong> ${escapeHtml(customNote)}</p>` : ''}
          <p>Portal Link: <a href="https://astroparihar.com/astrologer-login" style="color: #9a3412; font-weight: 600;">https://astroparihar.com/astrologer-login</a></p>
          <p>Warm regards,<br/><strong>Team AstroParihar</strong></p>
        </div>
      `;
      const emailRes = await sendSmtpEmail({
        to: targetEmail,
        subject,
        body: bodyText,
        html,
        candidateName: norm.name,
        candidateId: astrologerId,
      });
      if (!emailRes.success) {
        return NextResponse.json(
          { success: false, error: 'Failed to send email via SMTP' },
          { status: 500 }
        );
      }
      await adminDb.collection('communications').add({
        channel: 'Email',
        type: 'Probation & Credentials Update',
        toEmail: targetEmail,
        candidate: norm.name,
        candidateId: astrologerId,
        subject,
        preview: bodyText.slice(0, 140),
        status: 'Delivered',
        direction: 'outbound',
        provider: 'smtp',
        createdAt: nowIso,
      }).catch(() => {});
      await recordServerAudit({
        req,
        source: 'Admin Panel',
        module: 'Probation Tracker',
        category: 'outreach',
        action: 'PROBATION_EMAIL_SENT',
        entity: `Astrologer: ${norm.name}`,
        entityId: astrologerId,
        newValue: targetEmail,
        details: `Dispatched credentials & probation tracking email to ${targetEmail}.`,
      });
      return NextResponse.json({ success: true, recipient: targetEmail });
    }

    // 7. Update Admin Stats, Pricing, Profile & Reviews
    if (action === 'update_profile') {
      const updates = body.updates || {};
      const rate =
        updates.amount !== undefined ? Math.max(1, Number(updates.amount) || 20) : undefined;
      const patch: Record<string, any> = {
        updatedAt: nowIso,
      };

      if (rate !== undefined) {
        patch.amount = rate;
        patch.pricePerMin = rate;
        patch.pricePerMinute = rate;
      }
      if (updates.rating !== undefined) patch.rating = Number(updates.rating) || 4.9;
      if (updates.reviewsCount !== undefined) {
        const rc = Number(updates.reviewsCount) || 0;
        patch.reviewsCount = rc;
        patch.reviews = rc;
      }
      if (updates.consultations !== undefined) {
        const cc = Number(updates.consultations) || 0;
        patch.consultations = cc;
        patch.totalConsultations = cc;
      }
      if (updates.badge !== undefined) patch.badge = String(updates.badge);
      if (Array.isArray(updates.reviewsList)) patch.reviewsList = updates.reviewsList;
      if (updates.name !== undefined && String(updates.name).trim()) {
        patch.name = String(updates.name).trim();
      }
      if (updates.phone !== undefined) patch.phone = String(updates.phone).trim();
      if (updates.email !== undefined) patch.email = String(updates.email).trim();
      if (updates.specialty !== undefined) {
        const list = String(updates.specialty)
          .split(',')
          .map((s) => s.trim())
          .filter(Boolean);
        patch.skills = list.join(', ');
        patch.specialisations = list;
        if (list[0]) patch.speciality = list[0];
      }
      if (updates.languages !== undefined) patch.languages = String(updates.languages).trim();
      if (updates.experience !== undefined) {
        const exp = Number(updates.experience) || 0;
        patch.experienceYears = exp;
        patch.experience = `${exp} Years`;
      }
      if (updates.city !== undefined) patch.city = String(updates.city).trim();
      if (updates.bio !== undefined) {
        patch.bio = String(updates.bio).trim();
        patch.about = String(updates.bio).trim();
      }
      if (updates.showOnWebsite !== undefined) {
        patch.showOnWebsite = Boolean(updates.showOnWebsite);
        patch.isPublished = Boolean(updates.showOnWebsite);
      }
      if (updates.probationMonths !== undefined) {
        patch.probationMonths = Math.max(1, Number(updates.probationMonths) || 3);
      }
      if (updates.probationTarget !== undefined) {
        patch.probationTarget = Math.max(1, Number(updates.probationTarget) || 25);
      }
      if (typeof updates.probationEndDate === 'string' && updates.probationEndDate.trim()) {
        const parsedDate = new Date(updates.probationEndDate.trim());
        if (!Number.isNaN(parsedDate.getTime())) {
          patch.probationEndDate = parsedDate.toISOString();
        }
      }

      await docRef.set(patch, { merge: true });
      if (
        patch.probationMonths !== undefined ||
        patch.probationTarget !== undefined ||
        patch.probationEndDate !== undefined
      ) {
        await mirrorCandidateStatus(astrologerId, {
          ...(patch.probationMonths !== undefined ? { probationMonths: patch.probationMonths } : {}),
          ...(patch.probationTarget !== undefined ? { probationTarget: patch.probationTarget } : {}),
          ...(patch.probationEndDate !== undefined ? { probationEndDate: patch.probationEndDate } : {}),
          updatedAt: nowIso,
        });
      }
      await recordServerAudit({
        req,
        source: 'Admin Panel',
        module: 'Human Astrologers',
        category: 'astrologer',
        action: 'ASTROLOGER_PROFILE_UPDATED',
        entity: `Astrologer: ${patch.name || existing.name || astrologerId}`,
        entityId: astrologerId,
        newValue: Object.keys(patch).filter((k) => k !== 'updatedAt').join(', '),
        details: `Updated astrologer profile/pricing fields: ${Object.keys(patch).filter((k) => k !== 'updatedAt').join(', ')}.`,
      });
      return NextResponse.json({
        success: true,
        astrologer: normalizeAstrologerRecord(astrologerId, { ...existing, ...patch }),
      });
    }

    // 8. Permanently Delete Astrologer
    if (action === 'delete_astrologer') {
      await docRef.delete();
      await recordServerAudit({
        req,
        source: 'Admin Panel',
        module: 'Human Astrologers',
        category: 'deletion',
        action: 'ASTROLOGER_DELETED',
        entity: `Astrologer: ${existing.name || astrologerId}`,
        entityId: astrologerId,
        previousValue: String(existing.status || 'active'),
        newValue: 'DELETED',
        severity: 'critical',
        details: `Permanently deleted astrologer record (${existing.phone || existing.email || astrologerId}).`,
      });
      return NextResponse.json({ success: true, deletedId: astrologerId });
    }

    return NextResponse.json({ success: false, error: 'Unsupported action' }, { status: 400 });
  } catch (error: any) {
    console.error('[API /admin/astrologers POST] error:', error);
    return NextResponse.json(
      { success: false, error: error?.message || 'Failed to update astrologer' },
      { status: 500 }
    );
  }
}
