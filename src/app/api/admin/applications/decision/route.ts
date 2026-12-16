import { NextResponse } from 'next/server';
import { adminDb } from '@/lib/firebase/admin';
import { sendSmtpEmail } from '@/lib/emailSender';
import { sendMsg91Sms, normalizePhoneNumber, buildAllInOneStatusSms } from '@/lib/smsSender';
import { recordServerAudit } from '@/lib/serverAuditLogger';

export const dynamic = 'force-dynamic';

type DecisionStatus = 'approved' | 'rejected';

interface DecisionRequestBody {
  id?: string;
  status?: string;
  sendEmail?: boolean;
  sendSms?: boolean;
  notifyOnly?: boolean;
  name?: string;
  email?: string;
  phone?: string;
  tokenNumber?: string | number;
}

interface ChannelResult {
  requested: boolean;
  sent: boolean;
  skippedReason?: string;
  recipient?: string;
  provider?: string;
  error?: string;
}

const PLACEHOLDER_EMAIL_DOMAINS = ['@astroparihar.verified', '@jyotish.in', '@kundali.org'];

function isRealEmail(email: string): boolean {
  const trimmed = email.trim().toLowerCase();
  if (!trimmed || !trimmed.includes('@')) return false;
  return !PLACEHOLDER_EMAIL_DOMAINS.some((domain) => trimmed.endsWith(domain));
}

function escapeHtml(text: string): string {
  return text
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function buildApprovedEmail(params: {
  name: string;
  phone: string;
  tokenNumber: string;
}): { subject: string; body: string; html: string } {
  const { name, phone, tokenNumber } = params;
  const displayPhone = phone || 'your registered mobile number';
  const subject = 'Congratulations! Your AstroParihar Astrologer Application is Approved';

  const body = [
    `Namaste ${name} Ji,`,
    '',
    'We are pleased to inform you that your Astrologer onboarding application with AstroParihar has been APPROVED.',
    tokenNumber ? `Application Reference: #${tokenNumber}` : '',
    '',
    'Next Steps to Go Live & Start Taking Consultations:',
    '1. Open the AstroParihar App (Astrologer Sign In) or visit https://astroparihar.com/astrologer-login',
    `2. Sign in using your registered mobile number (${displayPhone}) via OTP verification.`,
    '3. Your account is active and set to Online by default on both the AstroParihar App and Website.',
    '4. Inside your Astrologer Dashboard, you can switch your Online/Offline availability anytime when you want to pause or resume calls and chats.',
    '',
    'If you need any assistance with your account or onboarding, reply to this email or write to admin@astroparihar.com.',
    '',
    'Warm regards,',
    'Team AstroParihar',
  ]
    .filter(Boolean)
    .join('\n');

  const html = `
    <div style="font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, Helvetica, Arial, sans-serif; color: #1c1917; line-height: 1.65;">
      <p style="margin: 0 0 14px; font-size: 16px;">Namaste <strong>${escapeHtml(name)} Ji</strong>,</p>
      <p style="margin: 0 0 16px;">
        We are delighted to inform you that your Astrologer onboarding application with <strong>AstroParihar</strong> has been
        <strong style="color: #059669;">APPROVED &amp; ONBOARDED</strong>.
      </p>

      ${
        tokenNumber
          ? `<div style="display: inline-block; padding: 6px 12px; margin-bottom: 18px; background: #ecfdf5; border: 1px solid #a7f3d0; border-radius: 6px; font-size: 13px; color: #065f46;">
              <strong>Application Reference:</strong> #${escapeHtml(tokenNumber)}
            </div>`
          : ''
      }

      <div style="background: #fdfbf7; border: 1px solid #e7dcc8; border-radius: 10px; padding: 18px 20px; margin: 16px 0;">
        <h3 style="margin: 0 0 12px; color: #4a0e17; font-size: 15px;">Further Process — How to Sign In &amp; Go Live</h3>
        <ol style="margin: 0; padding-left: 18px; font-size: 14px; color: #292524;">
          <li style="margin-bottom: 8px;">
            Open the <strong>AstroParihar Mobile App</strong> (<em>Astrologer Sign In</em>) or visit
            <a href="https://astroparihar.com/astrologer-login" style="color: #9a3412; font-weight: 600;">https://astroparihar.com/astrologer-login</a>.
          </li>
          <li style="margin-bottom: 8px;">
            Enter the phone number you submitted in your application (<strong>${escapeHtml(displayPhone)}</strong>) and verify via OTP.
          </li>
          <li style="margin-bottom: 8px;">
            Your profile is <strong>Active &amp; Online by default</strong> on both the AstroParihar App and Website.
          </li>
          <li>
            Sign in to your Astrologer Dashboard anytime to receive calls, chats, and consultations or toggle your availability.
          </li>
        </ol>
      </div>

      <p style="margin: 16px 0 0; font-size: 13px; color: #57534e;">
        Need help? Contact us anytime at <a href="mailto:admin@astroparihar.com" style="color: #9a3412;">admin@astroparihar.com</a>.
      </p>
      <p style="margin: 18px 0 0; font-size: 14px;">
        Warm regards,<br/>
        <strong style="color: #4a0e17;">Team AstroParihar</strong>
      </p>
    </div>
  `;

  return { subject, body, html };
}

function buildRejectedEmail(params: {
  name: string;
  phone: string;
  tokenNumber: string;
}): { subject: string; body: string; html: string } {
  const { name, phone, tokenNumber } = params;
  const displayPhone = phone || 'your registered mobile number';
  const subject = 'Update on Your AstroParihar Astrologer Application';

  const body = [
    `Namaste ${name} Ji,`,
    '',
    'Thank you for your interest in joining the AstroParihar Astrologer panel.',
    tokenNumber ? `Application Reference: #${tokenNumber}` : '',
    '',
    'After reviewing your submitted details, we regret to inform you that your application has not been approved at this time.',
    '',
    'Next Steps & How to Re-apply:',
    '1. Verify that your KYC documents (Aadhaar / PAN), profile photo, and practice/qualification certificates are clear and complete.',
    `2. You may check your application status anytime on https://astroparihar.com/astrologer-login using your submitted mobile number (${displayPhone}).`,
    '3. You are welcome to submit an updated application with complete credentials at https://astroparihar.com/apply or write to admin@astroparihar.com for clarification.',
    '',
    'Warm regards,',
    'Team AstroParihar',
  ]
    .filter(Boolean)
    .join('\n');

  const html = `
    <div style="font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, Helvetica, Arial, sans-serif; color: #1c1917; line-height: 1.65;">
      <p style="margin: 0 0 14px; font-size: 16px;">Namaste <strong>${escapeHtml(name)} Ji</strong>,</p>
      <p style="margin: 0 0 16px;">
        Thank you for applying to join the <strong>AstroParihar</strong> Astrologer Panel.
        ${tokenNumber ? ` (Ref: <strong>#${escapeHtml(tokenNumber)}</strong>)` : ''}
      </p>
      <p style="margin: 0 0 16px;">
        After reviewing your submitted profile and credentials, we are unable to approve your onboarding request at this stage.
      </p>

      <div style="background: #fef2f2; border: 1px solid #fecaca; border-radius: 10px; padding: 18px 20px; margin: 16px 0;">
        <h3 style="margin: 0 0 12px; color: #7f1d1d; font-size: 15px;">Further Process</h3>
        <ul style="margin: 0; padding-left: 18px; font-size: 14px; color: #292524;">
          <li style="margin-bottom: 8px;">
            Ensure your KYC documents (Aadhaar / PAN) and Vedic/astrology experience certificates are clearly uploaded and accurate.
          </li>
          <li style="margin-bottom: 8px;">
            You can view your status by signing in with your submitted phone number (<strong>${escapeHtml(displayPhone)}</strong>) at
            <a href="https://astroparihar.com/astrologer-login" style="color: #9a3412;">astroparihar.com/astrologer-login</a>.
          </li>
          <li>
            You may re-apply with updated details at <a href="https://astroparihar.com/apply" style="color: #9a3412;">astroparihar.com/apply</a> or contact <a href="mailto:admin@astroparihar.com" style="color: #9a3412;">admin@astroparihar.com</a>.
          </li>
        </ul>
      </div>

      <p style="margin: 18px 0 0; font-size: 14px;">
        Warm regards,<br/>
        <strong style="color: #4a0e17;">Team AstroParihar</strong>
      </p>
    </div>
  `;

  return { subject, body, html };
}

function buildSmsText(params: {
  status: DecisionStatus;
  name: string;
  phone: string;
}): string {
  const { status, name, phone } = params;
  const displayPhone = phone || 'your submitted number';
  if (status === 'approved') {
    return `Namaste ${name} Ji, your AstroParihar Astrologer application is APPROVED! Your profile is now Active & Online on App & Web. Login with ${displayPhone} via OTP to manage your dashboard.`;
  }
  return `Namaste ${name} Ji, thank you for applying to AstroParihar. Your application could not be approved at this stage. Please verify your KYC/credentials and sign in with ${displayPhone} or contact admin@astroparihar.com for assistance.`;
}

export async function POST(req: Request) {
  try {
    const body = (await req.json()) as DecisionRequestBody;
    const id = String(body.id || '').trim();
    const rawStatus = String(body.status || '').trim().toLowerCase();
    const status: DecisionStatus | null =
      rawStatus === 'approved' ? 'approved' : rawStatus === 'rejected' ? 'rejected' : null;

    if (!id || !status) {
      return NextResponse.json(
        { success: false, error: 'Missing required fields: id and valid status (approved | rejected).' },
        { status: 400 }
      );
    }

    const sendEmailFlag = Boolean(body.sendEmail);
    const sendSmsFlag = Boolean(body.sendSms);
    const notifyOnly = Boolean(body.notifyOnly);
    const isApproved = status === 'approved';
    const nowIso = new Date().toISOString();

    // Load stored applicant details from Firestore so name/email/phone are authoritative
    let astData: Record<string, any> = {};
    let candData: Record<string, any> = {};
    try {
      const [astSnap, candSnap] = await Promise.all([
        adminDb.collection('astrologers').doc(id).get(),
        adminDb.collection('candidates').doc(id).get(),
      ]);
      if (astSnap.exists) astData = astSnap.data() || {};
      if (candSnap.exists) candData = candSnap.data() || {};
    } catch (lookupErr) {
      console.warn('[Decision API] Could not read existing doc before update:', lookupErr);
    }

    const isGenericName = (val: any): boolean => {
      const s = String(val || '').trim().toLowerCase();
      return !s || ['verified astrologer', 'astrologer', 'astrologer candidate', 'unknown astrologer', 'acharya'].includes(s);
    };
    const pickRealName = (...vals: any[]): string => {
      for (const v of vals) {
        if (!isGenericName(v)) return String(v).trim();
      }
      for (const v of vals) {
        if (String(v || '').trim()) return String(v).trim();
      }
      return 'Astrologer';
    };

    const applicantName = pickRealName(
      astData.name,
      candData.name,
      candData.fullName,
      candData.applicationData?.name,
      candData.applicationData?.fullName,
      body.name
    );
    const applicantEmail = String(
      astData.email || candData.email || body.email || ''
    ).trim();
    const applicantPhone = String(
      astData.phone || candData.phone || candData.whatsapp || body.phone || ''
    ).trim();
    const tokenNumber = String(
      astData.tokenNumber || candData.tokenNumber || candData.referenceId || body.tokenNumber || ''
    ).trim();

    if (!notifyOnly) {
      const alreadyFullTime = Boolean(astData.isFullTimeApproved || astData.status === 'full_time');
      const probMonths = Math.max(1, Number(astData.probationMonths) || 3);
      const probDaysTotal = Math.max(1, Number(astData.probationDaysTotal) || probMonths * 30);
      const probStartedAt = String(astData.probationStartedAt || astData.approvedAt || nowIso);
      const probStartMs = Date.parse(probStartedAt) || Date.now();
      const probEndIso =
        String(astData.probationEndDate || '').trim() ||
        new Date(probStartMs + probDaysTotal * 86400000).toISOString();
      const probTarget = Math.max(1, Number(astData.probationTarget) || 25);

      const astUpdate: Record<string, any> = {
        status: isApproved ? (alreadyFullTime ? 'full_time' : 'probation') : 'rejected',
        isVerified: isApproved,
        isActive: isApproved,
        isSuspended: false,
        dashboardDisabled: !isApproved,
        showOnWebsite: isApproved,
        isPublished: isApproved,
        isOnline: isApproved,
        isFullTimeApproved: isApproved ? alreadyFullTime : false,
        onboardingStatus: isApproved ? 'completed' : 'rejected',
        applicationStatus: isApproved ? 'approved' : 'rejected',
        updatedAt: nowIso,
        ...(isApproved
          ? {
              approvedAt: astData.approvedAt || nowIso,
              probationStartedAt: probStartedAt,
              probationMonths: probMonths,
              probationDaysTotal: probDaysTotal,
              probationEndDate: probEndIso,
              probationTarget: probTarget,
              probationAuditStatus: String(astData.probationAuditStatus || 'active'),
              checkpointsCompleted: Number(astData.checkpointsCompleted) || 0,
              checkpointsTotal: Number(astData.checkpointsTotal) || 3,
              checkpointLogs: Array.isArray(astData.checkpointLogs) ? astData.checkpointLogs : [],
            }
          : {
              rejectedAt: nowIso,
            }),
      };
      // Copy authoritative profile fields from candidate record so astrologers/{id} never lacks real identity details
      if (isGenericName(astData.name) && !isGenericName(applicantName)) {
        astUpdate.name = applicantName;
      } else if (!astData.name && applicantName) {
        astUpdate.name = applicantName;
      }
      if (!astData.email && applicantEmail) astUpdate.email = applicantEmail;
      if (!astData.phone && applicantPhone) astUpdate.phone = applicantPhone;
      if (!astData.whatsapp && (candData.whatsapp || applicantPhone)) {
        astUpdate.whatsapp = candData.whatsapp || applicantPhone;
      }
      if (!astData.city && (candData.city || candData.location)) {
        astUpdate.city = candData.city || candData.location;
      }
      if (!astData.skills && candData.specialisations) {
        astUpdate.skills = Array.isArray(candData.specialisations)
          ? candData.specialisations.join(', ')
          : candData.specialisations;
      }
      if (!astData.specialisations && candData.specialisations) {
        astUpdate.specialisations = candData.specialisations;
      }
      if (!astData.experience && candData.experience) astUpdate.experience = candData.experience;
      if (!astData.experienceYears && candData.experienceYears) astUpdate.experienceYears = candData.experienceYears;
      if (!astData.languages && candData.languages) astUpdate.languages = candData.languages;
      if (!astData.bio && (candData.bio || candData.about)) astUpdate.bio = candData.bio || candData.about;
      if (!astData.tokenNumber && tokenNumber) astUpdate.tokenNumber = tokenNumber;
      if (!astData.platform && candData.platform) astUpdate.platform = candData.platform;
      if (!astData.submittedFrom && candData.submittedFrom) astUpdate.submittedFrom = candData.submittedFrom;
      if (!astData.source && candData.source) astUpdate.source = candData.source;
      if (!astData.applicationChannel && candData.applicationChannel) {
        astUpdate.applicationChannel = candData.applicationChannel;
      }
      if (!astData.referenceId && (candData.referenceId || tokenNumber)) {
        astUpdate.referenceId = candData.referenceId || tokenNumber;
      }
      if (!astData.profileImageUrl && (candData.profileImageUrl || candData.photoURL || candData.avatar)) {
        astUpdate.profileImageUrl = candData.profileImageUrl || candData.photoURL || candData.avatar;
      }

      const candUpdate: Record<string, any> = {
        lifecycleStatus: isApproved ? (alreadyFullTime ? 'verified' : 'probation') : 'rejected',
        applicationStatus: isApproved ? 'Approved & Onboarded' : 'Rejected',
        status: isApproved ? (alreadyFullTime ? 'full_time' : 'probation') : 'rejected',
        isVerified: isApproved,
        isActive: isApproved,
        isSuspended: false,
        dashboardDisabled: !isApproved,
        showOnWebsite: isApproved,
        isPublished: isApproved,
        isOnline: isApproved,
        ...(isApproved
          ? {
              probationStartedAt: probStartedAt,
              probationMonths: probMonths,
              probationDaysTotal: probDaysTotal,
              probationEndDate: probEndIso,
              probationTarget: probTarget,
            }
          : {}),
        updatedAt: nowIso,
      };

      await Promise.all([
        adminDb.collection('astrologers').doc(id).set(astUpdate, { merge: true }),
        adminDb.collection('candidates').doc(id).set(candUpdate, { merge: true }),
      ]);
    }

    const emailResult: ChannelResult = { requested: sendEmailFlag, sent: false };
    const smsResult: ChannelResult = { requested: sendSmsFlag, sent: false };

    // 1. Dispatch Email if checked
    if (sendEmailFlag) {
      if (!isRealEmail(applicantEmail)) {
        emailResult.skippedReason = 'No valid email address on file for this applicant.';
      } else {
        emailResult.recipient = applicantEmail;
        const emailContent = isApproved
          ? buildApprovedEmail({ name: applicantName, phone: applicantPhone, tokenNumber })
          : buildRejectedEmail({ name: applicantName, phone: applicantPhone, tokenNumber });

        try {
          const smtpRes = await sendSmtpEmail({
            to: applicantEmail,
            subject: emailContent.subject,
            body: emailContent.body,
            html: emailContent.html,
            candidateName: applicantName,
            candidateId: id,
          });

          emailResult.sent = Boolean(smtpRes.success);
          emailResult.provider = 'smtp';
          if (!smtpRes.success) {
            emailResult.error = 'Email delivery failed';
          } else {
            try {
              await adminDb.collection('communications').add({
                channel: 'Email',
                type: isApproved ? 'Approval Email Sent' : 'Rejection Email Sent',
                toEmail: applicantEmail,
                candidate: applicantName,
                candidateId: id,
                subject: emailContent.subject,
                preview: emailContent.body.slice(0, 140),
                status: 'Delivered',
                direction: 'outbound',
                provider: 'smtp',
                messageId: smtpRes.messageId || '',
                createdAt: nowIso,
              });
            } catch {}
          }
        } catch (emailErr: any) {
          emailResult.sent = false;
          emailResult.error = emailErr?.message || 'Email delivery failed';
        }
      }
    }

    // 2. Dispatch SMS if checked
    if (sendSmsFlag) {
      const normalized = normalizePhoneNumber(applicantPhone);
      if (!normalized || normalized.length < 10) {
        smsResult.skippedReason = 'No valid mobile number on file for this applicant.';
      } else {
        smsResult.recipient = applicantPhone;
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

        const built = buildAllInOneStatusSms({
          actionType: isApproved ? 'approved' : 'rejected',
          name: applicantName,
        });
        const templateId =
          settingsTemplateId ||
          (isApproved
            ? process.env.MSG91_APPROVAL_TEMPLATE_ID || process.env.MSG91_STATUS_TEMPLATE_ID || '6b1a772d3cc291024a0f8932'
            : process.env.MSG91_REJECTION_TEMPLATE_ID || process.env.MSG91_STATUS_TEMPLATE_ID || '6b1a772d3cc291024a0f8932');

        try {
          const smsRes = await sendMsg91Sms({
            phone: applicantPhone,
            templateId,
            senderId: settingsSenderId || undefined,
            message: built.message,
            candidateName: built.variables.name,
            candidateId: id,
            variables: {
              ...built.variables,
              link: 'https://astroparihar.com/astrologer-login',
            },
          });

          smsResult.sent = smsRes.success;
          smsResult.provider = 'MSG91';
          if (!smsRes.success) {
            smsResult.error = smsRes.error || 'SMS delivery failed';
          } else {
            try {
              await adminDb.collection('communications').add({
                channel: 'SMS',
                type: isApproved ? 'Approval SMS Sent' : 'Rejection SMS Sent',
                toPhone: normalized,
                candidate: applicantName,
                candidateId: id,
                message: built.message,
                preview: built.message.slice(0, 120),
                status: 'Delivered',
                direction: 'outbound',
                metadata: {
                  messageId: smsRes.messageId || '',
                  decision: status,
                },
                createdAt: nowIso,
              });
            } catch {}
          }
        } catch (smsErr: any) {
          smsResult.sent = false;
          smsResult.provider = 'MSG91';
          smsResult.error = smsErr?.message || 'SMS delivery failed';
        }
      }
    }

    // Record notification audit trail on astrologer doc
    if (sendEmailFlag || sendSmsFlag) {
      try {
        await adminDb.collection('astrologers').doc(id).set(
          {
            lastNotification: {
              status,
              sentAt: nowIso,
              email: emailResult,
              sms: smsResult,
            },
          },
          { merge: true }
        );
      } catch {}
    }

    await recordServerAudit({
      req,
      source: 'Admin Panel',
      module: 'Applications',
      category: notifyOnly ? 'outreach' : 'application',
      action: notifyOnly
        ? isApproved
          ? 'APPLICATION_APPROVAL_NOTICE_SENT'
          : 'APPLICATION_REJECTION_NOTICE_SENT'
        : isApproved
        ? 'APPLICATION_APPROVED'
        : 'APPLICATION_REJECTED',
      entity: `Applicant: ${applicantName}`,
      entityId: id,
      previousValue: String(astData.status || candData.lifecycleStatus || 'pending'),
      newValue: notifyOnly ? String(astData.status || status) : status,
      severity: isApproved ? 'info' : 'warning',
      details: `${notifyOnly ? 'Resent notice' : isApproved ? 'Approved & onboarded astrologer' : 'Rejected onboarding application'} (${applicantPhone || applicantEmail || id}).`,
    });

    return NextResponse.json({
      success: true,
      id,
      status,
      notifications: {
        email: emailResult,
        sms: smsResult,
      },
    });
  } catch (error: any) {
    console.error('[Decision API Error]:', error);
    return NextResponse.json(
      { success: false, error: error?.message || 'Internal Server Error' },
      { status: 500 }
    );
  }
}
