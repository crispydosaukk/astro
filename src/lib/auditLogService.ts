'use client';

export interface AuditEntry {
  id: string;
  user: string;
  actorName?: string;
  actorEmail?: string;
  actorRole?: string;
  source?: string;
  module?: string;
  action: string;
  entity: string;
  entityId: string;
  previousValue?: string;
  newValue?: string;
  timestamp: string;
  timestampMs?: number;
  dateKeyIST?: string;
  ipAddress: string;
  details?: string;
  severity?: 'info' | 'warning' | 'critical';
  category:
    | 'auth'
    | 'candidate'
    | 'discovery'
    | 'outreach'
    | 'application'
    | 'review'
    | 'settings'
    | 'system'
    | 'role_user'
    | 'astrologer'
    | 'content'
    | 'status'
    | 'deletion'
    | 'payment'
    | 'ai_agent';
}

const STORAGE_KEY = 'astroparihar_audit_logs';
export const AUDIT_EVENT_NAME = 'astroparihar_audit_log_updated';

function getCurrentActorFromBrowser(): { name: string; email: string; role: string } {
  if (typeof window === 'undefined') {
    return { name: 'System', email: '', role: 'System' };
  }
  try {
    const rawUser = localStorage.getItem('user') || localStorage.getItem('astroparihar_user');
    if (rawUser) {
      const parsed = JSON.parse(rawUser);
      if (parsed && typeof parsed === 'object') {
        return {
          name: parsed.name || parsed.displayName || parsed.email || 'Admin User',
          email: parsed.email || '',
          role: parsed.role || 'Admin',
        };
      }
    }
  } catch {}
  return { name: 'Admin User', email: '', role: 'Admin' };
}

export function getAuditLogs(): AuditEntry[] {
  if (typeof window === 'undefined') {
    return [];
  }
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

/**
 * Append a new audit event locally and persist to Firestore `/api/admin/audit-logs`
 */
export function logAuditEvent(
  entry: Omit<AuditEntry, 'id' | 'timestamp' | 'ipAddress' | 'user'> & {
    user?: string;
    timestamp?: string;
    ipAddress?: string;
  }
): AuditEntry {
  const now = new Date();
  const actor = getCurrentActorFromBrowser();
  const actorName = entry.actorName || entry.user || actor.name;
  const actorRole = entry.actorRole || actor.role;

  const fullEntry: AuditEntry = {
    id: `audit-${Date.now()}-${Math.floor(Math.random() * 1000)}`,
    timestamp: entry.timestamp || now.toISOString(),
    timestampMs: now.getTime(),
    ipAddress: entry.ipAddress || 'web-client',
    actorName,
    actorEmail: entry.actorEmail || actor.email,
    actorRole,
    source: entry.source || 'AI Agent Dashboard',
    module: entry.module || entry.category,
    severity: entry.severity || 'info',
    ...entry,
    user: entry.user || `${actorName} (${actorRole})`,
  };

  if (typeof window !== 'undefined') {
    try {
      const current = getAuditLogs();
      const updated = [fullEntry, ...current].slice(0, 300);
      localStorage.setItem(STORAGE_KEY, JSON.stringify(updated));
      window.dispatchEvent(new CustomEvent(AUDIT_EVENT_NAME, { detail: fullEntry }));
    } catch {}

    // Mirror durably to server Firestore `audit_logs`
    fetch('/api/admin/audit-logs', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      keepalive: true,
      body: JSON.stringify(fullEntry),
    }).catch(() => {});
  }

  return fullEntry;
}

export function getAuditStats(logs: AuditEntry[]): {
  total: number;
  today: number;
  uniqueUsers: number;
  categories: number;
} {
  const now = new Date();
  const pad = (n: number) => String(n).padStart(2, '0');
  const todayPrefix = `${now.getFullYear()}-${pad(now.getMonth() + 1)}-${pad(now.getDate())}`;

  const todayCount = logs.filter(
    (l) => l.timestamp.startsWith(todayPrefix) || l.dateKeyIST === todayPrefix
  ).length;

  const uniqueUsers = new Set(logs.map((l) => l.actorName || l.user)).size;
  const categories = new Set(logs.map((l) => l.category)).size;

  return {
    total: logs.length,
    today: todayCount,
    uniqueUsers,
    categories,
  };
}

export function resetAuditLogs(): AuditEntry[] {
  if (typeof window !== 'undefined') {
    localStorage.setItem(STORAGE_KEY, JSON.stringify([]));
    window.dispatchEvent(new CustomEvent(AUDIT_EVENT_NAME));
  }
  return [];
}
