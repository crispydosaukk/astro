import { NextRequest, NextResponse } from 'next/server';
import { adminDb } from '@/lib/firebase/admin';
import { getISTDateKey, recordServerAudit } from '@/lib/serverAuditLogger';

export const dynamic = 'force-dynamic';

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

export async function GET(req: NextRequest) {
  try {
    const { searchParams } = new URL(req.url);
    const search = (searchParams.get('search') || '').trim().toLowerCase();
    const category = (searchParams.get('category') || 'all').trim().toLowerCase();
    const source = (searchParams.get('source') || 'all').trim();
    const actorRole = (searchParams.get('actorRole') || 'all').trim();
    const severity = (searchParams.get('severity') || 'all').trim().toLowerCase();
    const moduleFilter = (searchParams.get('module') || 'all').trim();
    const dateFrom = (searchParams.get('dateFrom') || '').trim();
    const dateTo = (searchParams.get('dateTo') || '').trim();
    const limitParam = Math.min(2000, Math.max(50, Number(searchParams.get('limit')) || 1000));

    let docsSnap;
    try {
      docsSnap = await adminDb
        .collection('audit_logs')
        .orderBy('timestampMs', 'desc')
        .limit(limitParam)
        .get();
    } catch {
      docsSnap = await adminDb.collection('audit_logs').limit(limitParam).get();
    }

    const allLogs = docsSnap.docs
      .map((docSnap: any) => {
        const d = docSnap.data() || {};
        const ms =
          Number(d.timestampMs) ||
          parseDateMs(d.timestamp) ||
          parseDateMs(d.createdAt) ||
          0;
        const iso = ms > 0 ? new Date(ms).toISOString() : String(d.timestamp || '');
        const dateKey = String(d.dateKeyIST || (ms > 0 ? getISTDateKey(ms) : ''));

        return {
          id: docSnap.id,
          timestamp: iso,
          timestampMs: ms,
          dateKeyIST: dateKey,
          actorName: String(d.actorName || d.user || 'System'),
          actorEmail: String(d.actorEmail || ''),
          actorRole: String(d.actorRole || 'System'),
          user: String(d.user || d.actorName || 'System'),
          source: String(d.source || 'Admin Panel'),
          module: String(d.module || d.category || 'System'),
          category: String(d.category || 'system').toLowerCase(),
          action: String(d.action || 'UPDATED'),
          entity: String(d.entity || ''),
          entityId: String(d.entityId || ''),
          previousValue: String(d.previousValue || ''),
          newValue: String(d.newValue || ''),
          details: String(d.details || ''),
          severity: String(d.severity || 'info').toLowerCase(),
          ipAddress: String(d.ipAddress || ''),
          metadata: d.metadata || null,
        };
      })
      .sort((a: any, b: any) => (b.timestampMs || 0) - (a.timestampMs || 0));

    const todayKeyIST = getISTDateKey(Date.now());

    // Build facets from full dataset before filtering
    const rolesSet = new Set<string>();
    const sourcesSet = new Set<string>();
    const modulesSet = new Set<string>();
    const categoriesSet = new Set<string>();
    const actorsSet = new Set<string>();

    allLogs.forEach((l: any) => {
      if (l.actorRole) rolesSet.add(l.actorRole);
      if (l.source) sourcesSet.add(l.source);
      if (l.module) modulesSet.add(l.module);
      if (l.category) categoriesSet.add(l.category);
      if (l.actorName) actorsSet.add(l.actorName);
    });

    const filtered = allLogs.filter((l: any) => {
      if (category !== 'all' && l.category !== category) return false;
      if (source !== 'all' && l.source !== source) return false;
      if (actorRole !== 'all' && l.actorRole.toLowerCase() !== actorRole.toLowerCase()) return false;
      if (severity !== 'all' && l.severity !== severity) return false;
      if (moduleFilter !== 'all' && l.module !== moduleFilter) return false;

      if (dateFrom && l.dateKeyIST && l.dateKeyIST < dateFrom) return false;
      if (dateTo && l.dateKeyIST && l.dateKeyIST > dateTo) return false;

      if (search) {
        const haystack = [
          l.actorName,
          l.actorEmail,
          l.actorRole,
          l.source,
          l.module,
          l.action,
          l.entity,
          l.entityId,
          l.previousValue,
          l.newValue,
          l.details,
          l.ipAddress,
        ]
          .join(' ')
          .toLowerCase();
        if (!haystack.includes(search)) return false;
      }
      return true;
    });

    const stats = {
      total: allLogs.length,
      filteredCount: filtered.length,
      todayCount: allLogs.filter((l: any) => l.dateKeyIST === todayKeyIST).length,
      criticalCount: allLogs.filter(
        (l: any) => l.severity === 'critical' || l.category === 'deletion'
      ).length,
      roleAndStatusCount: allLogs.filter(
        (l: any) =>
          l.category === 'role_user' ||
          l.category === 'status' ||
          l.action.includes('ROLE') ||
          l.action.includes('SUSPEND') ||
          l.action.includes('RESTORE') ||
          l.action.includes('STATUS')
      ).length,
      uniqueActors: actorsSet.size,
      todayKeyIST,
    };

    return NextResponse.json({
      success: true,
      logs: filtered,
      stats,
      facets: {
        roles: Array.from(rolesSet).sort(),
        sources: Array.from(sourcesSet).sort(),
        modules: Array.from(modulesSet).sort(),
        categories: Array.from(categoriesSet).sort(),
      },
    });
  } catch (error: any) {
    console.error('[API /admin/audit-logs GET] error:', error);
    return NextResponse.json(
      { success: false, error: error?.message || 'Failed to load audit logs' },
      { status: 500 }
    );
  }
}

export async function POST(req: NextRequest) {
  try {
    const body = await req.json().catch(() => ({}));
    if (!body?.action || !body?.entity) {
      return NextResponse.json(
        { success: false, error: 'action and entity are required' },
        { status: 400 }
      );
    }

    await recordServerAudit({
      req,
      actorName: body.actorName || body.user,
      actorEmail: body.actorEmail,
      actorRole: body.actorRole,
      source: body.source || 'Admin Panel',
      module: body.module,
      category: body.category || 'system',
      action: body.action,
      entity: body.entity,
      entityId: body.entityId,
      previousValue: body.previousValue,
      newValue: body.newValue,
      details: body.details,
      severity: body.severity || 'info',
      metadata: body.metadata,
    });

    return NextResponse.json({ success: true });
  } catch (error: any) {
    console.error('[API /admin/audit-logs POST] error:', error);
    return NextResponse.json(
      { success: false, error: error?.message || 'Failed to record audit log' },
      { status: 500 }
    );
  }
}
