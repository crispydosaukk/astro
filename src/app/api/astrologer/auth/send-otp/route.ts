import crypto from 'crypto';
import { NextRequest, NextResponse } from 'next/server';
import { adminDb } from '@/lib/firebase/admin';
import { sendSmtpEmail } from '@/lib/emailSender';
import { normalizePhoneNumber } from '@/lib/smsSender';

export const dynamic = 'force-dynamic';

const OTP_COLLECTION = 'astrologer_otps';
const OTP_TTL_MS = 10 * 60 * 1000;

const VALID_APPROVED_STATUSES = [
  'approved',
  'active',
  'full_time',
  'full-time active',
  'probation',
  'verified',
  'onboarded',
];

function checkAccountRestriction(record: any): {
  blocked: boolean;
  type?: 'suspended' | 'deactivated';
  reason?: string;
} {
  if (!record) return { blocked: false };
  const status = String(record.status || '').toLowerCase().trim();
  if (record.isSuspended === true || status === 'suspended') {
    return {
      blocked: true,
      type: 'suspended',
      reason: String(record.suspensionReason || '').trim(),
    };
  }
  if (
    record.isActive === false ||
    record.dashboardDisabled === true ||
    status === 'deactivated' ||
    status === 'inactive' ||
    status === 'blocked'
  ) {
    return {
      blocked: true,
      type: 'deactivated',
      reason: String(record.suspensionReason || '').trim(),
    };
  }
  return { blocked: false };
}

function isFinallyApproved(record: any): boolean {
  const restriction = checkAccountRestriction(record);
  if (restriction.blocked) return false;

  const status = String(record.status || '').toLowerCase().trim();
  const appStatus = String(record.applicationStatus || '').toLowerCase().trim();
  const lifecycle = String(record.lifecycleStatus || '').toLowerCase().trim();
  const onboarding = String(record.onboardingStatus || '').toLowerCase().trim();
  const isVerified = Boolean(record.isVerified || record.isFullTimeApproved);

  if (isVerified) return true;
  if (onboarding === 'completed') return true;
  if (VALID_APPROVED_STATUSES.includes(status)) return true;
  if (VALID_APPROVED_STATUSES.includes(appStatus)) return true;
  if (VALID_APPROVED_STATUSES.includes(lifecycle)) return true;

  return false;
}

export async function POST(req: NextRequest) {
  try {
    const body = await req.json().catch(() => ({}));
    const phone = body?.phone;
    const isResend = Boolean(body?.resend);

    if (!phone) {
      return NextResponse.json(
        { success: false, error: 'Mobile number is required.' },
        { status: 400 }
      );
    }

    const rawDigits = String(phone).replace(/\D/g, '');
    if (rawDigits.length < 8) {
      return NextResponse.json(
        { success: false, error: 'Please enter a valid mobile number.' },
        { status: 400 }
      );
    }

    const last10 = rawDigits.slice(-10);
    const cleanPhone = normalizePhoneNumber(String(phone));

    let foundRecord: any = null;
    let sourceCollection: 'astrologers' | 'candidates' = 'astrologers';

    // 1. Search in 'astrologers' collection
    try {
      const astSnap = await adminDb.collection('astrologers').get();
      for (const doc of astSnap.docs) {
        const d = doc.data();
        const dPhone = String(d.phone || d.whatsapp || d.mobile || '').replace(/\D/g, '');
        if (dPhone.endsWith(last10)) {
          foundRecord = { id: doc.id, ...d };
          sourceCollection = 'astrologers';
          break;
        }
      }
    } catch (err) {
      console.warn('Astrologer check error in astrologers collection:', err);
    }

    // 2. If not found in 'astrologers', search in 'candidates' collection
    if (!foundRecord) {
      try {
        const candSnap = await adminDb.collection('candidates').get();
        for (const doc of candSnap.docs) {
          const d = doc.data();
          const dPhone = String(d.phone || d.whatsapp || d.applicationData?.phone || '').replace(/\D/g, '');
          if (dPhone.endsWith(last10)) {
            foundRecord = { id: doc.id, ...d };
            sourceCollection = 'candidates';
            break;
          }
        }
      } catch (err) {
        console.warn('Astrologer check error in candidates collection:', err);
      }
    }

    // 3. If no record found at all: show user-requested error
    if (!foundRecord) {
      return NextResponse.json(
        {
          success: false,
          registered: false,
          approved: false,
          error: 'You are not a registered astrologer. Please submit an application or contact admin.',
        },
        { status: 404 }
      );
    }

    // 3b. Block suspended or deactivated astrologers immediately
    const restriction = checkAccountRestriction(foundRecord);
    if (restriction.blocked) {
      const isSuspended = restriction.type === 'suspended';

      // Look up registered email (from foundRecord or candidates fallback) and deliver suspension email if real email exists
      let targetEmail = String(foundRecord.email || foundRecord.applicationData?.email || '').trim();
      let targetName = String(foundRecord.name || foundRecord.fullName || 'Astrologer').trim();
      if ((!targetEmail || targetName === 'Verified Astrologer') && sourceCollection === 'astrologers') {
        try {
          const candDoc = await adminDb.collection('candidates').doc(String(foundRecord.id)).get();
          const cData = candDoc.exists ? candDoc.data() || {} : {};
          if (!targetEmail && cData.email) targetEmail = String(cData.email).trim();
          if ((!targetName || targetName === 'Verified Astrologer') && cData.name) {
            targetName = String(cData.name).trim();
          }
        } catch {}
      }

      const isPlaceholderEmail =
        !targetEmail ||
        !targetEmail.includes('@') ||
        ['@astroparihar.verified', '@jyotish.in', '@kundali.org'].some((dom) =>
          targetEmail.toLowerCase().endsWith(dom)
        );
      let emailDelivered = false;
      const lastSentMs = foundRecord.lastSuspensionLoginEmailAt
        ? Date.parse(String(foundRecord.lastSuspensionLoginEmailAt))
        : 0;
      const cooldownPassed = !lastSentMs || Date.now() - lastSentMs > 6 * 60 * 60 * 1000;

      if (!isPlaceholderEmail && cooldownPassed) {
        try {
          const noticeSubject = isSuspended
            ? 'AstroParihar Login Alert: Your Astrologer Account Is Suspended'
            : 'AstroParihar Login Alert: Your Astrologer Account Is Deactivated';
          const noticeBody = [
            `Namaste ${targetName} Ji,`,
            '',
            isSuspended
              ? 'We noticed a login attempt on your AstroParihar Astrologer account, which is currently SUSPENDED.'
              : 'We noticed a login attempt on your AstroParihar Astrologer account, which is currently DEACTIVATED.',
            restriction.reason ? `Reason: ${restriction.reason}` : '',
            '',
            'Please contact Admin Support at admin@astroparihar.com to review or reactivate your account.',
            '',
            'Regards,',
            'Team AstroParihar',
          ]
            .filter(Boolean)
            .join('\n');

          const smtpRes = await sendSmtpEmail({
            to: targetEmail,
            subject: noticeSubject,
            body: noticeBody,
            candidateName: targetName,
            candidateId: String(foundRecord.id || ''),
          });
          if (smtpRes.success) {
            emailDelivered = true;
            await adminDb
              .collection(sourceCollection)
              .doc(String(foundRecord.id))
              .set({ lastSuspensionLoginEmailAt: new Date().toISOString() }, { merge: true })
              .catch(() => {});
          }
        } catch {}
      }

      return NextResponse.json(
        {
          success: false,
          registered: true,
          approved: false,
          suspended: isSuspended,
          deactivated: !isSuspended,
          status: isSuspended ? 'suspended' : 'deactivated',
          reason: restriction.reason || '',
          adminEmail: 'admin@astroparihar.com',
          emailDelivered,
          error: isSuspended
            ? `Your astrologer account is suspended by Admin.${
                restriction.reason ? ` Reason: ${restriction.reason}.` : ''
              } Please contact Admin (admin@astroparihar.com) for reactivation.`
            : 'Your astrologer account is currently deactivated by Admin. Please contact Admin (admin@astroparihar.com) to reactivate.',
        },
        { status: 403 }
      );
    }

    // 4. Record found, verify if status is finally approved/onboarded
    const approved = isFinallyApproved(foundRecord);

    if (!approved) {
      const currentStage =
        foundRecord.applicationStatus ||
        foundRecord.lifecycleStatus ||
        foundRecord.status ||
        'Pending Review';

      const isRejected =
        String(currentStage).toLowerCase().includes('reject') ||
        String(currentStage).toLowerCase().includes('decline');

      return NextResponse.json(
        {
          success: false,
          registered: true,
          approved: false,
          status: isRejected ? 'rejected' : currentStage,
          error: isRejected
            ? 'Your application has been declined by the administrative committee. Please contact admin support for more information.'
            : `Your astrologer application is currently ${currentStage}. Only finally approved and onboarded astrologers can sign in. Please contact admin for assistance.`,
        },
        { status: 403 }
      );
    }

    // 5. Astrologer is registered and fully approved: generate & dispatch 4-digit OTP via MSG91 + Email backup
    const authKey = process.env.MSG91_AUTH_KEY;
    const templateId = process.env.MSG91_TEMPLATE_ID;
    const otpDocRef = adminDb.collection(OTP_COLLECTION).doc(last10);
    const astrologerName = foundRecord.name || 'Astrologer';
    const astrologerEmail = String(foundRecord.email || '').trim();

    // Reuse active non-expired OTP on resend if available, otherwise generate fresh 4-digit code
    let activeOtp = '';
    let shouldRetryMsg91 = false;
    if (isResend) {
      try {
        const existingSnap = await otpDocRef.get();
        const existing = existingSnap.data();
        if (existing?.otp && Number(existing.expiresAt || 0) > Date.now() + 60 * 1000) {
          activeOtp = String(existing.otp);
          shouldRetryMsg91 = true;
        }
      } catch {}
    }

    if (!activeOtp) {
      activeOtp = String(crypto.randomInt(1000, 10000));
    }

    try {
      await otpDocRef.set({
        otp: activeOtp,
        phone: cleanPhone,
        last10,
        astrologerId: foundRecord.id,
        expiresAt: Date.now() + OTP_TTL_MS,
        updatedAt: new Date().toISOString(),
      });
    } catch (storeErr) {
      console.warn('Could not persist astrologer OTP in Firestore:', storeErr);
    }

    if (!authKey || !templateId) {
      return NextResponse.json({
        success: true,
        message: 'OTP sent successfully (Simulated mode)',
        isSimulated: true,
        isTest: true,
        astrologer: {
          id: foundRecord.id,
          name: astrologerName,
          phone: cleanPhone,
          email: astrologerEmail,
        },
      });
    }

    let smsDispatched = false;
    let smsErrorMessage = '';

    try {
      const msgUrl = shouldRetryMsg91
        ? `https://control.msg91.com/api/v5/otp/retry?retrytype=text&mobile=${cleanPhone}`
        : `https://control.msg91.com/api/v5/otp?template_id=${templateId}&mobile=${cleanPhone}&otp=${activeOtp}&otp_length=4`;

      const msgRes = await fetch(msgUrl, {
        method: shouldRetryMsg91 ? 'GET' : 'POST',
        headers: {
          authkey: authKey,
          ...(shouldRetryMsg91 ? {} : { 'Content-Type': 'application/json' }),
        },
      });

      const data = await msgRes.json().catch(() => ({}));
      console.log('MSG91 Astrologer OTP Response:', data);

      if (msgRes.ok && data.type !== 'error') {
        smsDispatched = true;
      } else {
        smsErrorMessage = data.message || 'MSG91 SMS delivery failed.';
        // If retry failed (e.g. session expired on MSG91 side), immediately send fresh OTP request
        if (shouldRetryMsg91) {
          const freshUrl = `https://control.msg91.com/api/v5/otp?template_id=${templateId}&mobile=${cleanPhone}&otp=${activeOtp}&otp_length=4`;
          const freshRes = await fetch(freshUrl, {
            method: 'POST',
            headers: {
              authkey: authKey,
              'Content-Type': 'application/json',
            },
          });
          const freshData = await freshRes.json().catch(() => ({}));
          if (freshRes.ok && freshData.type !== 'error') {
            smsDispatched = true;
            smsErrorMessage = '';
          }
        }
      }
    } catch (smsErr: any) {
      console.error('Error sending SMS via MSG91:', smsErr);
      smsErrorMessage = 'SMS service temporarily unavailable.';
    }

    // Send backup OTP copy to astrologer's registered email if available (non-blocking if SMS succeeded)
    let emailDispatched = false;
    if (astrologerEmail && astrologerEmail.includes('@')) {
      try {
        const emailResult = await sendSmtpEmail({
          to: astrologerEmail,
          subject: `${activeOtp} is your AstroParihar Astrologer Portal OTP`,
          candidateName: astrologerName,
          candidateId: foundRecord.id,
          body: `Namaste ${astrologerName} Ji,\n\nYour 4-digit verification code for signing in to the AstroParihar Astrologer Portal is:\n\n${activeOtp}\n\nThis code is valid for 10 minutes. Never share this OTP with anyone.\n\nOm Tat Sat,\nAstroParihar Verification Team`,
        });
        emailDispatched = Boolean(emailResult?.success);
      } catch (mailErr) {
        console.warn('Astrologer OTP backup email notice:', mailErr);
      }
    }

    if (!smsDispatched && !emailDispatched) {
      return NextResponse.json(
        {
          success: false,
          error: smsErrorMessage || 'Failed to dispatch OTP. Please try again in a few moments.',
        },
        { status: 500 }
      );
    }

    return NextResponse.json({
      success: true,
      smsSent: smsDispatched,
      emailSent: emailDispatched,
      message: smsDispatched
        ? emailDispatched
          ? '4-digit OTP sent to your registered mobile number and email.'
          : '4-digit OTP sent successfully to your registered mobile number.'
        : 'Verification code sent to your registered email address.',
      astrologer: {
        id: foundRecord.id,
        name: astrologerName,
        phone: cleanPhone,
        email: astrologerEmail,
      },
    });
  } catch (err: any) {
    console.error('Astrologer send-otp server error:', err);
    return NextResponse.json(
      { success: false, error: 'An unexpected error occurred. Please try again.' },
      { status: 500 }
    );
  }
}
