export interface Msg91SmsPayload {
  phone: string;
  templateId?: string;
  senderId?: string;
  message?: string;
  candidateName?: string;
  candidateId?: string;
  variables?: Record<string, string | number>;
}

export interface Msg91SmsResponse {
  success: boolean;
  messageId?: string;
  type?: string;
  message?: string;
  error?: string;
  deliveredTo?: string;
  dispatchedAt: string;
  rawResponse?: any;
}

export type AdminAccountStatusSmsAction = 'approved' | 'rejected' | 'suspended' | 'restored';

export const ALL_IN_ONE_MSG91_TEMPLATE_NAME = 'AstroParihar_Status_Alert';
export const ALL_IN_ONE_MSG91_TEMPLATE_CONTENT =
  'Namaste ##name## Ji, your AstroParihar Astrologer account status is ##status##. ##action##. Support: admin@astroparihar.com - AstroParihar';
export const ALL_IN_ONE_DLT_TEMPLATE_CONTENT =
  'Namaste {#var#} Ji, your AstroParihar Astrologer account status is {#var#}. {#var#}. Support: admin@astroparihar.com - AstroParihar';

function clampDltVar(val: string, maxLen = 30): string {
  const clean = String(val || '').replace(/[\r\n]+/g, ' ').trim();
  if (clean.length <= maxLen) return clean;
  return clean.slice(0, maxLen).trim();
}

/**
 * Builds DLT-safe variables (<= 30 chars per variable) and fallback plain SMS text
 * for the single all-in-one AstroParihar_Status_Alert MSG91 template covering
 * Approve, Reject, Suspend, and Restore actions.
 */
export function buildAllInOneStatusSms(params: {
  actionType: AdminAccountStatusSmsAction;
  name: string;
}): {
  variables: { name: string; status: string; action: string };
  message: string;
} {
  const rawName = String(params.name || 'Astrologer').trim();
  const safeName = clampDltVar(rawName.split(/\s+/)[0] || rawName, 24) || 'Astrologer';

  let statusVar = 'UPDATED';
  let actionVar = 'Contact admin@astroparihar.com';

  if (params.actionType === 'approved') {
    statusVar = 'APPROVED (Probation)';
    actionVar = 'Login via App/Web & go Online';
  } else if (params.actionType === 'rejected') {
    statusVar = 'NOT APPROVED';
    actionVar = 'Re-apply on Portal or email us';
  } else if (params.actionType === 'suspended') {
    statusVar = 'SUSPENDED';
    actionVar = 'Dashboard disabled by Admin';
  } else if (params.actionType === 'restored') {
    statusVar = 'RESTORED (Active)';
    actionVar = 'Login via App/Web to go Online';
  }

  const variables = {
    name: safeName,
    status: clampDltVar(statusVar, 30),
    action: clampDltVar(actionVar, 30),
  };

  const message = `Namaste ${variables.name} Ji, your AstroParihar Astrologer account status is ${variables.status}. ${variables.action}. Support: admin@astroparihar.com - AstroParihar`;

  return { variables, message };
}

/**
 * Extracts normalized digit variants (full digits, stripped common dial-code,
 * and trunk-'0'-stripped local forms) so international numbers like +44 07595021150
 * and 8/9-digit local numbers match reliably without false positives.
 */
export function getPhoneDigitVariants(rawPhone: string): string[] {
  const digits = String(rawPhone || '').replace(/\D/g, '');
  if (!digits) return [];
  const variants = new Set<string>([digits]);

  const withoutLeadingZeros = digits.replace(/^0+/, '');
  if (withoutLeadingZeros.length >= 7) variants.add(withoutLeadingZeros);

  const dialCodes = ['971', '966', '977', '880', '94', '91', '44', '65', '60', '61', '64', '92', '27', '33', '49', '39', '34', '31', '353', '41', '1'];
  for (const code of dialCodes) {
    if (digits.startsWith(code) && digits.length - code.length >= 7) {
      const rest = digits.slice(code.length);
      variants.add(rest);
      const restNoZero = rest.replace(/^0+/, '');
      if (restNoZero.length >= 7) {
        variants.add(restNoZero);
        variants.add(code + restNoZero);
      }
    }
  }

  if (digits.length > 10) {
    variants.add(digits.slice(-10));
  }

  return Array.from(variants).filter((v) => v.length >= 7);
}

export function phonesMatch(storedPhone: any, inputPhone: string): boolean {
  const inputVariants = getPhoneDigitVariants(inputPhone);
  if (inputVariants.length === 0) return false;
  const storedVariants = new Set(getPhoneDigitVariants(String(storedPhone || '')));
  if (storedVariants.size === 0) return false;
  return inputVariants.some((v) => storedVariants.has(v));
}

export function getCanonicalOtpKey(rawPhone: string): string {
  const normalized = normalizePhoneNumber(rawPhone);
  return normalized.slice(-12) || rawPhone.replace(/\D/g, '');
}

/**
 * Normalizes an Indian or international mobile number to standard MSG91 format (e.g. 919876543210, 447595021150)
 */
export function normalizePhoneNumber(rawPhone: string): string {
  let digits = String(rawPhone || '').replace(/\D/g, '');

  if (digits.length === 10) {
    digits = `91${digits}`;
  } else if (digits.length === 11 && digits.startsWith('0')) {
    digits = `91${digits.substring(1)}`;
  } else if (digits.startsWith('440') && digits.length === 13) {
    // UK trunk '0' entered after +44 (e.g. +44 07595021150 -> 447595021150)
    digits = `44${digits.slice(3)}`;
  } else if (digits.startsWith('910') && digits.length === 13) {
    digits = `91${digits.slice(3)}`;
  }

  return digits;
}

/**
 * Dispatches an SMS via MSG91 Flow API or Template Service
 */
export async function sendMsg91Sms({
  phone,
  templateId,
  senderId: overrideSenderId,
  message,
  candidateName = 'Astrologer Candidate',
  candidateId,
  variables = {},
}: Msg91SmsPayload): Promise<Msg91SmsResponse> {
  const authKey = process.env.MSG91_AUTH_KEY || '556810AQwSjcKL6a72bde6P1';
  const defaultTemplateId =
    process.env.MSG91_STATUS_TEMPLATE_ID ||
    process.env.MSG91_OUTREACH_TEMPLATE_ID ||
    '6b1a772d3cc291024a0f8932';
  const effectiveTemplateId = (templateId || defaultTemplateId).trim();
  const senderId = (overrideSenderId || process.env.MSG91_SENDER_ID || 'ASTRO').trim();

  if (!phone) {
    throw new Error('Recipient mobile number is required.');
  }

  const cleanPhone = normalizePhoneNumber(phone);
  const dispatchedAt = new Date().toISOString();

  if (!authKey) {
    throw new Error('MSG91 Auth Key is missing from environment.');
  }

  try {
    const appUrl = `https://astroparihar.com/apply?id=${candidateId || ''}`;
    const defaultSmsMessage =
      message ||
      `Namaste ${candidateName} Ji, AstroParihar invites you to join our verified astrologer panel. Apply: ${appUrl} - AstroParihar`;

    // 1. Primary: MSG91 Flow API (supports templates with ##name##, ##status##, ##action## / ##link##)
    const flowRes = await fetch('https://control.msg91.com/api/v5/flow/', {
      method: 'POST',
      headers: {
        authkey: authKey,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        template_id: effectiveTemplateId,
        sender: senderId,
        short_url: '0',
        recipients: [
          {
            mobiles: cleanPhone,
            name: candidateName,
            link: appUrl,
            ...variables,
          },
        ],
      }),
    });

    const flowData = await flowRes.json().catch(() => ({}));
    console.log('MSG91 Flow API Response:', flowData);

    if (flowRes.ok && (flowData.type === 'success' || flowData.message)) {
      return {
        success: true,
        messageId: flowData.message || `msg91-${Date.now()}`,
        message: 'SMS dispatched successfully via MSG91 Flow.',
        deliveredTo: cleanPhone,
        dispatchedAt,
        rawResponse: flowData,
      };
    }

    // 2. Fallback: Direct MSG91 SMS API
    const smsRes = await fetch('https://control.msg91.com/api/v5/sms/', {
      method: 'POST',
      headers: {
        authkey: authKey,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        template_id: effectiveTemplateId,
        sender: senderId,
        message: defaultSmsMessage,
        mobiles: cleanPhone,
      }),
    });

    const rawText = await smsRes.text();
    console.log('MSG91 SMS API Response:', rawText);

    let parsedData: any = {};
    try {
      parsedData = JSON.parse(rawText);
    } catch {
      // Standard MSG91 string ID response
    }

    const isSuccess =
      smsRes.ok &&
      ((rawText.length >= 16 &&
        !rawText.toLowerCase().includes('missing') &&
        !rawText.toLowerCase().includes('error') &&
        !rawText.toLowerCase().includes('fail')) ||
        parsedData.type === 'success');

    if (isSuccess) {
      const messageId = parsedData.message || rawText.trim();
      return {
        success: true,
        messageId,
        message: 'SMS dispatched successfully via MSG91.',
        deliveredTo: cleanPhone,
        dispatchedAt,
        rawResponse: rawText,
      };
    }

    return {
      success: false,
      error: flowData.message || rawText || parsedData.message || 'Failed to dispatch SMS via MSG91.',
      deliveredTo: cleanPhone,
      dispatchedAt,
      rawResponse: { flowData, rawText },
    };
  } catch (err: any) {
    console.error('MSG91 SMS dispatch exception:', err);
    throw new Error(err.message || 'An error occurred during SMS transmission.');
  }
}
