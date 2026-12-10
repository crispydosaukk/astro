import { NextRequest } from 'next/server';
import { adminDb } from '@/lib/firebase/admin';

export type AuditSeverity = 'info' | 'warning' | 'critical';

export type AuditCategory =
  | 'role_user'
  | 'application'
  | 'astrologer'
  | 'content'
  | 'status'
  | 'deletion'
  | 'payment'
  | 'ai_agent'
  | 'settings'
  | 'auth'
  | 'system'
  | 'candidate'
  | 'discovery'
  | 'outreach'
  | 'review';

export interface ServerAuditInput {
  req?: Request | NextRequest;
  actorName?: string;
  actorEmail?: string;
  actorRole?: string;
  source?: string;
  module?: string;
  category: AuditCategory;
  action: string;
  entity: string;
  entityId?: string;
  previousValue?: string;
  newValue?: string;
  details?: string;
  severity?: AuditSeverity;
  metadata?: Record<string, any>;
}

const IST_OFFSET_MS = 5.5 * 60 * 60 * 1000;

export function getISTDateKey(utcMs: number): string {
  const ist = new Date(utcMs + IST_OFFSET_MS);
  const y = ist.getUTCFullYear();
  const m = String(ist.getUTCMonth() + 1).padStart(2, '0');
  const d = String(ist.getUTCDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

export function extractRequestIp(req?: Request | NextRequest): string {
  if (!req) return 'system';
  try {
    const fwd = req.headers.get('x-forwarded-for');
    if (fwd) return fwd.split(',')[0].trim();
    const realIp = req.headers.get('x-real-ip');
    if (realIp) return realIp.trim();
  } catch {}
  return 'web-server';
}

export async function recordServerAudit(input: ServerAuditInput): Promise<void> {
  try {
    const nowMs = Date.now();
    const nowIso = new Date(nowMs).toISOString();
    const hdrName = input.req?.headers?.get('x-actor-name') || '';
    const hdrEmail = input.req?.headers?.get('x-actor-email') || '';
    const hdrRole = input.req?.headers?.get('x-actor-role') || '';

    const actorName = String(input.actorName || hdrName || 'Admin').trim();
    const actorEmail = String(input.actorEmail || hdrEmail || '').trim();
    const actorRole = String(input.actorRole || hdrRole || 'Admin').trim();

    const doc: Record<string, any> = {
      timestamp: nowIso,
      timestampMs: nowMs,
      dateKeyIST: getISTDateKey(nowMs),
      actorName,
      user: actorRole && !actorName.includes(actorRole) ? `${actorName} (${actorRole})` : actorName,
      actorEmail,
      actorRole,
      source: String(input.source || 'Admin Panel').trim(),
      module: String(input.module || input.category || 'System').trim(),
      category: input.category,
      action: String(input.action || 'UPDATED').trim().toUpperCase(),
      entity: String(input.entity || 'Record').trim(),
      entityId: String(input.entityId || 'N/A').trim(),
      previousValue: input.previousValue !== undefined ? String(input.previousValue) : '',
      newValue: input.newValue !== undefined ? String(input.newValue) : '',
      details: String(input.details || '').trim(),
      severity: input.severity || 'info',
      ipAddress: extractRequestIp(input.req),
      ...(input.metadata ? { metadata: input.metadata } : {}),
    };

    await adminDb.collection('audit_logs').add(doc);
  } catch (err) {
    // Audit logging must never break primary mutations
    console.warn('[serverAuditLogger] Failed to write audit log:', err);
  }
}
