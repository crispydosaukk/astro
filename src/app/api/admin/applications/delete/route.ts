import { NextRequest, NextResponse } from 'next/server';
import { adminDb } from '@/lib/firebase/admin';
import { recordServerAudit } from '@/lib/serverAuditLogger';

export const dynamic = 'force-dynamic';

export async function POST(req: NextRequest) {
  try {
    const body = await req.json().catch(() => ({}));
    const rawIds: unknown[] = Array.isArray(body?.ids)
      ? body.ids
      : body?.id
      ? [body.id]
      : [];

    const uniqueIds = Array.from(
      new Set(
        rawIds
          .map((item) => String(item || '').trim())
          .filter((id) => id.length > 0 && !id.includes('/'))
      )
    );

    if (uniqueIds.length === 0) {
      return NextResponse.json(
        { success: false, error: 'At least one application ID is required' },
        { status: 400 }
      );
    }

    // Firestore batches allow max 500 ops per commit; each app deletes 2 docs (candidates + astrologers)
    const CHUNK_SIZE = 200;
    for (let i = 0; i < uniqueIds.length; i += CHUNK_SIZE) {
      const slice = uniqueIds.slice(i, i + CHUNK_SIZE);
      const batch = adminDb.batch();
      for (const id of slice) {
        batch.delete(adminDb.collection('candidates').doc(id));
        batch.delete(adminDb.collection('astrologers').doc(id));
      }
      await batch.commit();
    }

    await recordServerAudit({
      req,
      source: 'Admin Panel',
      module: 'Applications',
      category: 'deletion',
      action: uniqueIds.length === 1 ? 'APPLICATION_DELETED' : 'APPLICATIONS_BULK_DELETED',
      entity:
        uniqueIds.length === 1
          ? `Application ID: ${uniqueIds[0]}`
          : `${uniqueIds.length} Onboarding Applications`,
      entityId: uniqueIds.join(', '),
      previousValue: 'Exists',
      newValue: 'DELETED',
      severity: 'critical',
      details: `Permanently deleted ${uniqueIds.length} application record(s) from candidates and astrologers collections.`,
    });

    return NextResponse.json({
      success: true,
      deletedCount: uniqueIds.length,
      deletedIds: uniqueIds,
    });
  } catch (error: any) {
    console.error('[API /admin/applications/delete POST] error:', error);
    return NextResponse.json(
      { success: false, error: error?.message || 'Failed to delete application(s)' },
      { status: 500 }
    );
  }
}
