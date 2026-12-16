import { NextRequest, NextResponse } from 'next/server';
import { registerDevicePushToken, unregisterDevicePushToken } from '@/lib/notificationService';

const corsHeaders = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Methods': 'POST, DELETE, OPTIONS',
  'Access-Control-Allow-Headers': 'Content-Type, Authorization',
};

export async function OPTIONS() {
  return NextResponse.json({}, { headers: corsHeaders });
}

export async function POST(request: NextRequest) {
  try {
    const body = await request.json();
    const action = typeof body?.action === 'string' ? body.action.trim().toLowerCase() : 'register';
    const expoPushToken = typeof body?.expoPushToken === 'string' ? body.expoPushToken.trim() : '';
    const nativeToken = typeof body?.nativeToken === 'string' ? body.nativeToken.trim() : '';
    const uid = typeof body?.uid === 'string' ? body.uid.trim() : '';
    const phone = typeof body?.phone === 'string' ? body.phone.trim() : '';
    const portal =
      body?.portal === 'astrologer'
        ? 'astrologer'
        : body?.portal === 'customer'
        ? 'customer'
        : body?.portal === 'all'
        ? 'all'
        : undefined;

    if (action === 'unregister') {
      const result = await unregisterDevicePushToken({
        uid: uid || undefined,
        phone: phone || undefined,
        portal,
        expoPushToken: expoPushToken || undefined,
        nativeToken: nativeToken || undefined,
      });
      return NextResponse.json({ success: true, ...result }, { headers: corsHeaders });
    }

    if (!expoPushToken && !nativeToken) {
      return NextResponse.json(
        { success: false, error: 'At least one push token (expoPushToken or nativeToken) is required' },
        { status: 400, headers: corsHeaders }
      );
    }

    if (!uid && !phone) {
      return NextResponse.json(
        { success: false, error: 'Authentication required (uid or phone) to register push notifications' },
        { status: 401, headers: corsHeaders }
      );
    }

    const platform =
      body?.platform === 'android' ? 'android' : body?.platform === 'web' ? 'web' : 'ios';

    const record = await registerDevicePushToken({
      uid: uid || undefined,
      phone: phone || undefined,
      name: body?.name ? String(body.name) : undefined,
      portal: portal === 'astrologer' ? 'astrologer' : portal === 'customer' ? 'customer' : undefined,
      hasActiveAstrologerSession:
        typeof body?.hasActiveAstrologerSession === 'boolean'
          ? body.hasActiveAstrologerSession
          : undefined,
      expoPushToken: expoPushToken || undefined,
      nativeToken: nativeToken || undefined,
      platform,
      deviceName: body?.deviceName ? String(body.deviceName) : undefined,
    });

    return NextResponse.json({ success: true, record }, { headers: corsHeaders });
  } catch (error: any) {
    console.error('[API /notifications/register-token POST] error:', error);
    return NextResponse.json(
      { success: false, error: error?.message || 'Failed to register device push token' },
      { status: 500, headers: corsHeaders }
    );
  }
}

export async function DELETE(request: NextRequest) {
  try {
    const body = await request.json().catch(() => ({}));
    const result = await unregisterDevicePushToken({
      uid: typeof body?.uid === 'string' ? body.uid.trim() : undefined,
      phone: typeof body?.phone === 'string' ? body.phone.trim() : undefined,
      portal:
        body?.portal === 'astrologer' || body?.portal === 'customer' || body?.portal === 'all'
          ? body.portal
          : 'all',
      expoPushToken: typeof body?.expoPushToken === 'string' ? body.expoPushToken.trim() : undefined,
      nativeToken: typeof body?.nativeToken === 'string' ? body.nativeToken.trim() : undefined,
    });
    return NextResponse.json({ success: true, ...result }, { headers: corsHeaders });
  } catch (error: any) {
    return NextResponse.json(
      { success: false, error: error?.message || 'Failed to unregister push token' },
      { status: 500, headers: corsHeaders }
    );
  }
}
