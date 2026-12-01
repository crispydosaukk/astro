import { getSettings } from '@/lib/settings';

export interface RazorpayCredentials {
  keyId: string;
  keySecret: string;
  mode: 'live' | 'test';
  source: 'admin_dashboard' | 'env_fallback' | 'unconfigured';
}

/**
 * Resolves active Razorpay credentials dynamically.
 * Admin Dashboard settings (Firestore `settings/general`) take first priority so swapping
 * between Test and Live keys takes effect immediately without editing GoDaddy secrets or redeploying.
 * Falls back to environment variables only when Admin Dashboard credentials are left blank.
 */
export async function getDynamicRazorpayCredentials(): Promise<RazorpayCredentials> {
  const dbSettings = await getSettings();

  const dbKeyId = (dbSettings?.razorpayKeyId || '').trim();
  const dbKeySecret = (dbSettings?.razorpayKeySecret || '').trim();

  const envKeyId = (
    process.env.RAZORPAY_KEY_ID ||
    process.env.NEXT_PUBLIC_RAZORPAY_KEY_ID ||
    ''
  ).trim();
  const envKeySecret = (process.env.RAZORPAY_KEY_SECRET || '').trim();

  // Keep each credential pair aligned to its source so a Test Key ID never pairs with a Live Secret
  const useAdminDashboard = Boolean(dbKeyId && dbKeySecret);

  const keyId = useAdminDashboard ? dbKeyId : dbKeyId || envKeyId;
  const keySecret = useAdminDashboard ? dbKeySecret : dbKeySecret || envKeySecret;

  const source: RazorpayCredentials['source'] = useAdminDashboard
    ? 'admin_dashboard'
    : keyId && keySecret
      ? 'env_fallback'
      : 'unconfigured';

  const mode: RazorpayCredentials['mode'] = keyId.startsWith('rzp_live_') ? 'live' : 'test';

  return { keyId, keySecret, mode, source };
}
