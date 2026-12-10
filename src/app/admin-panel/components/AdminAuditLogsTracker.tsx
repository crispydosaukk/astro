'use client';

import React, { useState, useEffect, useMemo, useCallback } from 'react';
import { createPortal } from 'react-dom';
import {
  ScrollText,
  Search,
  RefreshCw,
  Download,
  Eye,
  X,
  Calendar,
  Clock,
  Shield,
  ShieldAlert,
  AlertTriangle,
  CheckCircle2,
  UserCog,
  Filter,
  ArrowRight,
  Trash2,
  ChevronLeft,
  ChevronRight,
  Copy,
  Check,
  Loader2,
  Globe,
  Layers,
} from 'lucide-react';
import { AUDIT_EVENT_NAME } from '@/lib/auditLogService';
import { toast } from 'sonner';

export interface ServerAuditLogRow {
  id: string;
  timestamp: string;
  timestampMs: number;
  dateKeyIST: string;
  actorName: string;
  actorEmail?: string;
  actorRole: string;
  user?: string;
  source: string;
  module: string;
  category: string;
  action: string;
  entity: string;
  entityId: string;
  previousValue?: string;
  newValue?: string;
  details: string;
  severity: 'info' | 'warning' | 'critical';
  ipAddress?: string;
  metadata?: Record<string, any> | null;
}

interface AuditStats {
  total: number;
  filteredCount: number;
  todayCount: number;
  criticalCount: number;
  roleAndStatusCount: number;
  uniqueActors: number;
  todayKeyIST: string;
}

interface AuditFacets {
  roles: string[];
  sources: string[];
  modules: string[];
  categories: string[];
}

type DatePreset = 'all' | 'today' | 'yesterday' | '7d' | 'month' | 'custom';

function getISTDateKeyOffset(offsetDays = 0): string {
  const dt = new Date(Date.now() + offsetDays * 86400000);
  return new Intl.DateTimeFormat('en-CA', {
    timeZone: 'Asia/Kolkata',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).format(dt);
}

function getISTMonthStartKey(): string {
  const today = getISTDateKeyOffset(0);
  return `${today.slice(0, 7)}-01`;
}

function formatISTDateTime(isoOrMs: string | number): { dateStr: string; timeStr: string } {
  const d = new Date(isoOrMs);
  if (Number.isNaN(d.getTime())) {
    return { dateStr: '—', timeStr: '' };
  }
  const dateStr = new Intl.DateTimeFormat('en-IN', {
    timeZone: 'Asia/Kolkata',
    day: '2-digit',
    month: 'short',
    year: 'numeric',
  }).format(d);
  const timeStr = new Intl.DateTimeFormat('en-IN', {
    timeZone: 'Asia/Kolkata',
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
    hour12: true,
  }).format(d);
  return { dateStr, timeStr: `${timeStr} IST` };
}

const CATEGORY_LABELS: Record<string, string> = {
  role_user: 'Roles & Users',
  status: 'Status Updates',
  deletion: 'Deletions',
  application: 'Applications',
  astrologer: 'Astrologer Lifecycle',
  content: 'App & Web CMS',
  settings: 'Settings & Pricing',
  ai_agent: 'AI Agent Pipeline',
  payment: 'Earnings & Payouts',
  review: 'Human Review',
  outreach: 'Outreach & Comms',
  candidate: 'Candidates',
  discovery: 'Discovery',
  auth: 'Authentication',
  system: 'System',
};

const CATEGORY_BADGE_CLASS: Record<string, string> = {
  role_user: 'bg-indigo-500/15 text-indigo-500 border-indigo-500/30',
  status: 'bg-amber-500/15 text-amber-500 border-amber-500/30',
  deletion: 'bg-rose-500/15 text-rose-500 border-rose-500/30',
  application: 'bg-orange-500/15 text-orange-500 border-orange-500/30',
  astrologer: 'bg-purple-500/15 text-purple-500 border-purple-500/30',
  content: 'bg-cyan-500/15 text-cyan-500 border-cyan-500/30',
  settings: 'bg-pink-500/15 text-pink-500 border-pink-500/30',
  ai_agent: 'bg-violet-500/15 text-violet-500 border-violet-500/30',
  payment: 'bg-emerald-500/15 text-emerald-500 border-emerald-500/30',
  review: 'bg-sky-500/15 text-sky-500 border-sky-500/30',
  outreach: 'bg-yellow-500/15 text-yellow-600 border-yellow-500/30',
  candidate: 'bg-blue-500/15 text-blue-500 border-blue-500/30',
  auth: 'bg-slate-500/15 text-slate-400 border-slate-500/30',
  system: 'bg-slate-500/15 text-slate-400 border-slate-500/30',
};

const SEVERITY_BADGE_CLASS: Record<string, string> = {
  critical: 'bg-rose-500/15 text-rose-500 border-rose-500/30',
  warning: 'bg-amber-500/15 text-amber-500 border-amber-500/30',
  info: 'bg-emerald-500/15 text-emerald-500 border-emerald-500/30',
};

const PAGE_SIZE = 25;

export default function AdminAuditLogsTracker({
  defaultSource = 'all',
  title = 'Complete Platform Audit Logs & Change History',
  subtitle = 'Unified IST audit trail capturing every status update, role change, deletion, App CMS edit, AI Agent action, and mobile astrologer update.',
}: {
  defaultSource?: string;
  title?: string;
  subtitle?: string;
}) {
  const [logs, setLogs] = useState<ServerAuditLogRow[]>([]);
  const [stats, setStats] = useState<AuditStats | null>(null);
  const [facets, setFacets] = useState<AuditFacets>({
    roles: [],
    sources: [],
    modules: [],
    categories: [],
  });
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);

  // Filters
  const [search, setSearch] = useState('');
  const [debouncedSearch, setDebouncedSearch] = useState('');
  const [categoryFilter, setCategoryFilter] = useState('all');
  const [sourceFilter, setSourceFilter] = useState(defaultSource);
  const [roleFilter, setRoleFilter] = useState('all');
  const [severityFilter, setSeverityFilter] = useState('all');
  const [datePreset, setDatePreset] = useState<DatePreset>('all');
  const [dateFrom, setDateFrom] = useState('');
  const [dateTo, setDateTo] = useState('');

  // Pagination & Modal
  const [page, setPage] = useState(1);
  const [selectedEntry, setSelectedEntry] = useState<ServerAuditLogRow | null>(null);
  const [copiedId, setCopiedId] = useState(false);
  const [mounted, setMounted] = useState(false);

  useEffect(() => {
    setMounted(true);
  }, []);

  useEffect(() => {
    const t = setTimeout(() => setDebouncedSearch(search.trim()), 250);
    return () => clearTimeout(t);
  }, [search]);

  const applyDatePreset = (preset: DatePreset) => {
    setDatePreset(preset);
    if (preset === 'all') {
      setDateFrom('');
      setDateTo('');
    } else if (preset === 'today') {
      const today = getISTDateKeyOffset(0);
      setDateFrom(today);
      setDateTo(today);
    } else if (preset === 'yesterday') {
      const yest = getISTDateKeyOffset(-1);
      setDateFrom(yest);
      setDateTo(yest);
    } else if (preset === '7d') {
      setDateFrom(getISTDateKeyOffset(-6));
      setDateTo(getISTDateKeyOffset(0));
    } else if (preset === 'month') {
      setDateFrom(getISTMonthStartKey());
      setDateTo(getISTDateKeyOffset(0));
    }
  };

  const fetchLogs = useCallback(
    async (silent = false) => {
      if (!silent) setRefreshing(true);
      try {
        const params = new URLSearchParams();
        if (debouncedSearch) params.set('search', debouncedSearch);
        if (categoryFilter !== 'all') params.set('category', categoryFilter);
        if (sourceFilter !== 'all') params.set('source', sourceFilter);
        if (roleFilter !== 'all') params.set('actorRole', roleFilter);
        if (severityFilter !== 'all') params.set('severity', severityFilter);
        if (dateFrom) params.set('dateFrom', dateFrom);
        if (dateTo) params.set('dateTo', dateTo);
        params.set('limit', '1000');

        const res = await fetch(`/api/admin/audit-logs?${params.toString()}`, {
          cache: 'no-store',
        });
        const data = await res.json();
        if (!res.ok || !data.success) {
          throw new Error(data.error || 'Failed to fetch audit logs');
        }
        setLogs(Array.isArray(data.logs) ? data.logs : []);
        setStats(data.stats || null);
        if (data.facets) {
          setFacets(data.facets);
        }
      } catch (err: any) {
        if (!silent) {
          toast.error(err?.message || 'Unable to load audit logs');
        }
      } finally {
        setLoading(false);
        setRefreshing(false);
      }
    },
    [debouncedSearch, categoryFilter, sourceFilter, roleFilter, severityFilter, dateFrom, dateTo]
  );

  useEffect(() => {
    fetchLogs(true);
  }, [fetchLogs]);

  // Auto-refresh shortly after any browser-triggered audit event
  useEffect(() => {
    let timer: ReturnType<typeof setTimeout> | null = null;
    const handleAuditEvent = () => {
      if (timer) clearTimeout(timer);
      timer = setTimeout(() => {
        fetchLogs(true);
      }, 650);
    };
    window.addEventListener(AUDIT_EVENT_NAME, handleAuditEvent);
    return () => {
      window.removeEventListener(AUDIT_EVENT_NAME, handleAuditEvent);
      if (timer) clearTimeout(timer);
    };
  }, [fetchLogs]);

  useEffect(() => {
    setPage(1);
  }, [debouncedSearch, categoryFilter, sourceFilter, roleFilter, severityFilter, dateFrom, dateTo]);

  const deletionCount = useMemo(
    () => logs.filter((l) => l.category === 'deletion' || l.action.includes('DELETE') || l.action.includes('PURGE')).length,
    [logs]
  );

  const totalPages = Math.max(1, Math.ceil(logs.length / PAGE_SIZE));
  const paginatedLogs = useMemo(
    () => logs.slice((page - 1) * PAGE_SIZE, page * PAGE_SIZE),
    [logs, page]
  );

  const hasActiveFilters = Boolean(
    search ||
      categoryFilter !== 'all' ||
      sourceFilter !== 'all' ||
      roleFilter !== 'all' ||
      severityFilter !== 'all' ||
      dateFrom ||
      dateTo
  );

  const clearAllFilters = () => {
    setSearch('');
    setDebouncedSearch('');
    setCategoryFilter('all');
    setSourceFilter('all');
    setRoleFilter('all');
    setSeverityFilter('all');
    setDatePreset('all');
    setDateFrom('');
    setDateTo('');
  };

  const handleExportCSV = () => {
    const headers = [
      'Audit ID',
      'Date (IST)',
      'Timestamp (IST)',
      'Actor Name',
      'Actor Email',
      'Actor Role',
      'Source Dashboard',
      'Module',
      'Category',
      'Severity',
      'Action',
      'Entity',
      'Entity ID',
      'Previous Value',
      'New Value',
      'Details',
      'IP Address',
    ];
    const esc = (v: any) => `"${String(v ?? '').replace(/"/g, '""')}"`;
    const rows = logs.map((l) => {
      const { dateStr, timeStr } = formatISTDateTime(l.timestampMs || l.timestamp);
      return [
        l.id,
        l.dateKeyIST || dateStr,
        `${dateStr} ${timeStr}`,
        l.actorName || l.user || '',
        l.actorEmail || '',
        l.actorRole || '',
        l.source || '',
        l.module || '',
        l.category || '',
        l.severity || 'info',
        l.action || '',
        l.entity || '',
        l.entityId || '',
        l.previousValue || '',
        l.newValue || '',
        l.details || '',
        l.ipAddress || '',
      ]
        .map(esc)
        .join(',');
    });
    const csv = [headers.map(esc).join(','), ...rows].join('\n');
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `astroparihar_audit_logs_${getISTDateKeyOffset(0)}.csv`;
    a.click();
    URL.revokeObjectURL(url);
    toast.success(`Exported ${logs.length} audit log records`);
  };

  const handleCopyJson = (entry: ServerAuditLogRow) => {
    navigator.clipboard.writeText(JSON.stringify(entry, null, 2));
    setCopiedId(true);
    setTimeout(() => setCopiedId(false), 1800);
  };

  const roleOptions = useMemo(() => {
    const base = new Set(['Super Admin', 'Admin', 'Reviewer', 'AI Agent', 'Astrologer', 'Customer', 'System']);
    facets.roles.forEach((r) => base.add(r));
    return Array.from(base).sort();
  }, [facets.roles]);

  const sourceOptions = useMemo(() => {
    const base = new Set([
      'Admin Panel',
      'AI Agent Dashboard',
      'App Dynamic CMS',
      'Enrolment & Probation',
      'Mobile App',
    ]);
    facets.sources.forEach((s) => base.add(s));
    return Array.from(base);
  }, [facets.sources]);

  return (
    <div className="space-y-6">
      {/* Header Banner */}
      <div className="bg-card border border-border rounded-2xl p-5 flex flex-col lg:flex-row lg:items-center justify-between gap-4">
        <div className="flex items-start sm:items-center gap-3">
          <div className="w-11 h-11 rounded-xl bg-amber-500/15 border border-amber-500/30 flex items-center justify-center text-amber-500 shrink-0">
            <ScrollText size={22} />
          </div>
          <div>
            <h2 className="text-lg font-bold text-foreground flex items-center gap-2 flex-wrap">
              {title}
              <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-bold bg-emerald-500/15 text-emerald-500 border border-emerald-500/30">
                <span className="w-1.5 h-1.5 rounded-full bg-emerald-500 animate-pulse" />
                Live IST Audit Stream
              </span>
            </h2>
            <p className="text-xs text-muted-foreground mt-0.5">{subtitle}</p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            onClick={() => fetchLogs(false)}
            disabled={refreshing}
            className="flex items-center gap-1.5 px-3.5 py-2 rounded-xl border border-border bg-background hover:border-amber-500/50 text-xs font-semibold text-foreground transition-all"
          >
            <RefreshCw size={14} className={refreshing ? 'animate-spin text-amber-500' : ''} />
            Refresh
          </button>
          <button
            onClick={handleExportCSV}
            disabled={logs.length === 0}
            className="flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-amber-500 text-slate-950 hover:bg-amber-400 disabled:opacity-50 text-xs font-bold transition-all shadow-xs"
          >
            <Download size={14} /> Export CSV ({logs.length})
          </button>
        </div>
      </div>

      {/* 5 Summary KPI Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-5 gap-4">
        <div className="bg-card border border-border rounded-2xl p-4">
          <div className="flex items-center justify-between text-xs text-muted-foreground font-medium">
            <span>Matching Events</span>
            <ScrollText size={15} className="text-amber-500" />
          </div>
          <p className="text-2xl font-bold text-foreground mt-1.5 tabular-nums">
            {stats?.filteredCount ?? logs.length}
          </p>
          <p className="text-[11px] text-muted-foreground mt-1">
            of {stats?.total ?? logs.length} total captured events
          </p>
        </div>

        <div className="bg-card border border-border rounded-2xl p-4">
          <div className="flex items-center justify-between text-xs text-muted-foreground font-medium">
            <span>Today (IST)</span>
            <Clock size={15} className="text-emerald-500" />
          </div>
          <p className="text-2xl font-bold text-emerald-500 mt-1.5 tabular-nums">
            {stats?.todayCount ?? 0}
          </p>
          <p className="text-[11px] text-muted-foreground mt-1">
            Date key: {stats?.todayKeyIST || getISTDateKeyOffset(0)}
          </p>
        </div>

        <div className="bg-card border border-border rounded-2xl p-4">
          <div className="flex items-center justify-between text-xs text-muted-foreground font-medium">
            <span>Role & Status Edits</span>
            <UserCog size={15} className="text-indigo-500" />
          </div>
          <p className="text-2xl font-bold text-indigo-500 mt-1.5 tabular-nums">
            {stats?.roleAndStatusCount ?? 0}
          </p>
          <p className="text-[11px] text-muted-foreground mt-1">
            Permissions, approvals & stage changes
          </p>
        </div>

        <div className="bg-card border border-border rounded-2xl p-4">
          <div className="flex items-center justify-between text-xs text-muted-foreground font-medium">
            <span>Deletions & Critical</span>
            <ShieldAlert size={15} className="text-rose-500" />
          </div>
          <p className="text-2xl font-bold text-rose-500 mt-1.5 tabular-nums">
            {(stats?.criticalCount ?? 0) || deletionCount}
          </p>
          <p className="text-[11px] text-muted-foreground mt-1">
            {deletionCount} deletions · {stats?.criticalCount ?? 0} critical
          </p>
        </div>

        <div className="bg-card border border-border rounded-2xl p-4">
          <div className="flex items-center justify-between text-xs text-muted-foreground font-medium">
            <span>Active Actors</span>
            <Shield size={15} className="text-sky-500" />
          </div>
          <p className="text-2xl font-bold text-foreground mt-1.5 tabular-nums">
            {stats?.uniqueActors ?? 0}
          </p>
          <p className="text-[11px] text-muted-foreground mt-1">
            Admins, reviewers, AI agents & astrologers
          </p>
        </div>
      </div>

      {/* Date Range Presets + Multi-Dimension Filters */}
      <div className="bg-card border border-border rounded-2xl p-4 space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex flex-wrap items-center gap-1.5">
            <span className="text-[11px] font-bold uppercase tracking-wider text-muted-foreground flex items-center gap-1 mr-1">
              <Calendar size={12} /> IST Date Range:
            </span>
            {(
              [
                { id: 'all', label: 'All Dates' },
                { id: 'today', label: 'Today' },
                { id: 'yesterday', label: 'Yesterday' },
                { id: '7d', label: 'Last 7 Days' },
                { id: 'month', label: 'This Month' },
              ] as { id: DatePreset; label: string }[]
            ).map((preset) => (
              <button
                key={preset.id}
                onClick={() => applyDatePreset(preset.id)}
                className={`px-2.5 py-1 rounded-lg text-xs font-semibold transition-all border ${
                  datePreset === preset.id
                    ? 'bg-amber-500/15 text-amber-500 border-amber-500/40'
                    : 'bg-background text-muted-foreground border-border hover:text-foreground'
                }`}
              >
                {preset.label}
              </button>
            ))}
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <div className="flex items-center gap-1.5">
              <span className="text-[11px] text-muted-foreground font-semibold">From</span>
              <input
                type="date"
                value={dateFrom}
                onChange={(e) => {
                  setDatePreset('custom');
                  setDateFrom(e.target.value);
                }}
                className="px-2.5 py-1 rounded-lg border border-border bg-background text-xs text-foreground focus:outline-none focus:border-amber-500"
              />
            </div>
            <div className="flex items-center gap-1.5">
              <span className="text-[11px] text-muted-foreground font-semibold">To</span>
              <input
                type="date"
                value={dateTo}
                onChange={(e) => {
                  setDatePreset('custom');
                  setDateTo(e.target.value);
                }}
                className="px-2.5 py-1 rounded-lg border border-border bg-background text-xs text-foreground focus:outline-none focus:border-amber-500"
              />
            </div>
            {hasActiveFilters && (
              <button
                onClick={clearAllFilters}
                className="px-2.5 py-1 rounded-lg text-xs font-semibold text-rose-500 bg-rose-500/10 border border-rose-500/20 hover:bg-rose-500/20 transition-all"
              >
                Clear Filters
              </button>
            )}
          </div>
        </div>

        {/* Search + Dropdown Filters */}
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-2.5">
          <div className="relative lg:col-span-2">
            <Search
              size={14}
              className="absolute left-3 top-1/2 -translate-y-1/2 text-muted-foreground"
            />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search user, role, action, old/new value, entity, ID..."
              className="w-full pl-9 pr-3 py-2 rounded-xl border border-border bg-background text-xs text-foreground placeholder:text-muted-foreground focus:outline-none focus:border-amber-500"
            />
          </div>

          <select
            value={categoryFilter}
            onChange={(e) => setCategoryFilter(e.target.value)}
            aria-label="Filter by category"
            className="px-3 py-2 rounded-xl border border-border bg-background text-xs font-medium text-foreground focus:outline-none focus:border-amber-500"
          >
            <option value="all">All Categories</option>
            {Object.entries(CATEGORY_LABELS).map(([k, label]) => (
              <option key={k} value={k}>
                {label}
              </option>
            ))}
          </select>

          <select
            value={sourceFilter}
            onChange={(e) => setSourceFilter(e.target.value)}
            aria-label="Filter by source dashboard"
            className="px-3 py-2 rounded-xl border border-border bg-background text-xs font-medium text-foreground focus:outline-none focus:border-amber-500"
          >
            <option value="all">All Dashboards / Sources</option>
            {sourceOptions.map((src) => (
              <option key={src} value={src}>
                {src}
              </option>
            ))}
          </select>

          <div className="grid grid-cols-2 gap-2">
            <select
              value={roleFilter}
              onChange={(e) => setRoleFilter(e.target.value)}
              aria-label="Filter by actor role"
              className="px-2.5 py-2 rounded-xl border border-border bg-background text-xs font-medium text-foreground focus:outline-none focus:border-amber-500"
            >
              <option value="all">All Roles</option>
              {roleOptions.map((role) => (
                <option key={role} value={role}>
                  {role}
                </option>
              ))}
            </select>

            <select
              value={severityFilter}
              onChange={(e) => setSeverityFilter(e.target.value)}
              aria-label="Filter by severity"
              className="px-2.5 py-2 rounded-xl border border-border bg-background text-xs font-medium text-foreground focus:outline-none focus:border-amber-500"
            >
              <option value="all">Severity: All</option>
              <option value="critical">Critical</option>
              <option value="warning">Warning</option>
              <option value="info">Info</option>
            </select>
          </div>
        </div>
      </div>

      {/* Audit Logs Table */}
      <div className="bg-card border border-border rounded-2xl overflow-hidden shadow-xs">
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="border-b border-border bg-muted/40">
                <th className="px-4 py-3 text-[11px] font-bold uppercase tracking-wider text-muted-foreground whitespace-nowrap">
                  Date & Time (IST)
                </th>
                <th className="px-4 py-3 text-[11px] font-bold uppercase tracking-wider text-muted-foreground whitespace-nowrap">
                  Actor & Role
                </th>
                <th className="px-4 py-3 text-[11px] font-bold uppercase tracking-wider text-muted-foreground whitespace-nowrap">
                  Dashboard / Module
                </th>
                <th className="px-4 py-3 text-[11px] font-bold uppercase tracking-wider text-muted-foreground whitespace-nowrap">
                  Action & Severity
                </th>
                <th className="px-4 py-3 text-[11px] font-bold uppercase tracking-wider text-muted-foreground whitespace-nowrap">
                  Target Entity
                </th>
                <th className="px-4 py-3 text-[11px] font-bold uppercase tracking-wider text-muted-foreground">
                  Change & Details
                </th>
                <th className="px-4 py-3 text-[11px] font-bold uppercase tracking-wider text-muted-foreground text-right whitespace-nowrap">
                  Inspect
                </th>
              </tr>
            </thead>
            <tbody className="divide-y divide-border/70">
              {loading ? (
                <tr>
                  <td colSpan={7} className="px-4 py-12 text-center text-muted-foreground text-xs">
                    <div className="flex items-center justify-center gap-2">
                      <Loader2 size={18} className="animate-spin text-amber-500" />
                      Loading unified audit logs...
                    </div>
                  </td>
                </tr>
              ) : paginatedLogs.length === 0 ? (
                <tr>
                  <td colSpan={7} className="px-4 py-12 text-center text-muted-foreground text-xs">
                    No audit records found matching your current filters.
                  </td>
                </tr>
              ) : (
                paginatedLogs.map((log) => {
                  const { dateStr, timeStr } = formatISTDateTime(log.timestampMs || log.timestamp);
                  const catClass =
                    CATEGORY_BADGE_CLASS[log.category] || CATEGORY_BADGE_CLASS.system;
                  const sevClass =
                    SEVERITY_BADGE_CLASS[log.severity] || SEVERITY_BADGE_CLASS.info;

                  return (
                    <tr
                      key={log.id}
                      onClick={() => setSelectedEntry(log)}
                      className="hover:bg-muted/30 transition-colors cursor-pointer"
                    >
                      {/* IST Date & Time */}
                      <td className="px-4 py-3.5 whitespace-nowrap align-top">
                        <div className="text-xs font-bold text-foreground">{dateStr}</div>
                        <div className="text-[11px] font-mono text-muted-foreground mt-0.5">
                          {timeStr}
                        </div>
                      </td>

                      {/* Actor & Role */}
                      <td className="px-4 py-3.5 whitespace-nowrap align-top">
                        <div className="text-xs font-bold text-foreground truncate max-w-[160px]">
                          {log.actorName || log.user || 'Admin'}
                        </div>
                        <div className="flex items-center gap-1.5 mt-1 flex-wrap">
                          <span className="px-1.5 py-0.5 rounded bg-indigo-500/15 text-indigo-500 border border-indigo-500/25 text-[10px] font-bold">
                            {log.actorRole || 'Admin'}
                          </span>
                        </div>
                        {log.actorEmail && (
                          <div className="text-[10px] text-muted-foreground truncate max-w-[160px] mt-0.5">
                            {log.actorEmail}
                          </div>
                        )}
                      </td>

                      {/* Source & Module */}
                      <td className="px-4 py-3.5 whitespace-nowrap align-top">
                        <div className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-muted text-foreground text-[11px] font-semibold border border-border">
                          <Layers size={10} className="text-amber-500" />
                          {log.source || 'Admin Panel'}
                        </div>
                        <div className="text-[11px] text-muted-foreground mt-1">
                          {log.module || 'General'}
                        </div>
                      </td>

                      {/* Action & Severity */}
                      <td className="px-4 py-3.5 whitespace-nowrap align-top">
                        <div className="flex items-center gap-1.5">
                          <span
                            className={`px-1.5 py-0.5 rounded text-[10px] font-bold uppercase border ${sevClass}`}
                          >
                            {log.severity || 'info'}
                          </span>
                          <span className={`px-2 py-0.5 rounded text-[10px] font-semibold border ${catClass}`}>
                            {CATEGORY_LABELS[log.category] || log.category}
                          </span>
                        </div>
                        <div className="mt-1 font-mono text-[11px] font-bold text-foreground">
                          {log.action}
                        </div>
                      </td>

                      {/* Target Entity */}
                      <td className="px-4 py-3.5 align-top max-w-[200px]">
                        <div className="text-xs font-semibold text-foreground truncate">
                          {log.entity || '—'}
                        </div>
                        {log.entityId && (
                          <div className="text-[10px] font-mono text-muted-foreground mt-0.5 truncate">
                            ID: {log.entityId}
                          </div>
                        )}
                      </td>

                      {/* Change & Details */}
                      <td className="px-4 py-3.5 align-top max-w-[320px]">
                        {(log.previousValue || log.newValue) && (
                          <div className="flex items-center gap-1.5 flex-wrap mb-1 text-[11px]">
                            {log.previousValue && (
                              <span className="px-1.5 py-0.5 rounded bg-rose-500/10 text-rose-500 border border-rose-500/20 font-mono line-through opacity-90 max-w-[130px] truncate">
                                {log.previousValue}
                              </span>
                            )}
                            {log.previousValue && log.newValue && (
                              <ArrowRight size={11} className="text-muted-foreground shrink-0" />
                            )}
                            {log.newValue && (
                              <span className="px-1.5 py-0.5 rounded bg-emerald-500/15 text-emerald-500 border border-emerald-500/25 font-mono font-bold max-w-[140px] truncate">
                                {log.newValue}
                              </span>
                            )}
                          </div>
                        )}
                        <p className="text-xs text-muted-foreground line-clamp-2">{log.details}</p>
                      </td>

                      {/* Inspect */}
                      <td className="px-4 py-3.5 text-right whitespace-nowrap align-top">
                        <button
                          onClick={(e) => {
                            e.stopPropagation();
                            setSelectedEntry(log);
                          }}
                          className="p-1.5 rounded-lg border border-border hover:border-amber-500/60 hover:bg-amber-500/10 text-muted-foreground hover:text-amber-500 transition-all"
                          title="Inspect full audit entry"
                        >
                          <Eye size={14} />
                        </button>
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>

        {/* Pagination */}
        <div className="px-4 py-3 border-t border-border bg-muted/20 flex flex-col sm:flex-row items-center justify-between gap-3 text-xs text-muted-foreground">
          <div>
            Showing{' '}
            <span className="font-bold text-foreground">
              {logs.length === 0 ? 0 : (page - 1) * PAGE_SIZE + 1}
            </span>
            –
            <span className="font-bold text-foreground">
              {Math.min(page * PAGE_SIZE, logs.length)}
            </span>{' '}
            of <span className="font-bold text-foreground">{logs.length}</span> records
          </div>
          <div className="flex items-center gap-1.5">
            <button
              onClick={() => setPage((p) => Math.max(1, p - 1))}
              disabled={page <= 1}
              className="px-2.5 py-1 rounded-lg border border-border bg-background text-foreground disabled:opacity-40 flex items-center gap-1 hover:border-amber-500/50"
            >
              <ChevronLeft size={13} /> Prev
            </button>
            <span className="px-2 font-mono font-semibold text-foreground">
              {page} / {totalPages}
            </span>
            <button
              onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
              disabled={page >= totalPages}
              className="px-2.5 py-1 rounded-lg border border-border bg-background text-foreground disabled:opacity-40 flex items-center gap-1 hover:border-amber-500/50"
            >
              Next <ChevronRight size={13} />
            </button>
          </div>
        </div>
      </div>

      {/* Inspection Modal */}
      {mounted &&
        selectedEntry &&
        createPortal(
          <div
            className="fixed inset-0 z-[9999] bg-black/70 backdrop-blur-xs flex items-center justify-center p-4"
            onClick={() => setSelectedEntry(null)}
          >
            <div
              className="bg-card border border-border rounded-2xl w-full max-w-2xl max-h-[90vh] overflow-y-auto shadow-2xl"
              onClick={(e) => e.stopPropagation()}
            >
              <div className="p-5 border-b border-border flex items-center justify-between gap-3">
                <div className="flex items-center gap-2.5">
                  <div className="w-9 h-9 rounded-xl bg-amber-500/15 border border-amber-500/30 flex items-center justify-center text-amber-500">
                    <ScrollText size={18} />
                  </div>
                  <div>
                    <h3 className="text-base font-bold text-foreground">
                      Audit Event Inspection
                    </h3>
                    <p className="text-[11px] font-mono text-muted-foreground">
                      {selectedEntry.action} · {selectedEntry.id}
                    </p>
                  </div>
                </div>
                <button
                  onClick={() => setSelectedEntry(null)}
                  className="p-1.5 rounded-lg hover:bg-muted text-muted-foreground hover:text-foreground"
                >
                  <X size={18} />
                </button>
              </div>

              <div className="p-5 space-y-4 text-xs">
                {/* Key Fields Grid */}
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div className="p-3 rounded-xl bg-muted/30 border border-border">
                    <div className="text-[10px] uppercase tracking-wider text-muted-foreground font-bold">
                      IST Timestamp
                    </div>
                    <div className="font-bold text-foreground mt-1">
                      {(() => {
                        const t = formatISTDateTime(selectedEntry.timestampMs || selectedEntry.timestamp);
                        return `${t.dateStr} · ${t.timeStr}`;
                      })()}
                    </div>
                    <div className="text-[10px] font-mono text-muted-foreground mt-0.5">
                      DateKey: {selectedEntry.dateKeyIST} · ISO: {selectedEntry.timestamp}
                    </div>
                  </div>

                  <div className="p-3 rounded-xl bg-muted/30 border border-border">
                    <div className="text-[10px] uppercase tracking-wider text-muted-foreground font-bold">
                      Actor & Role
                    </div>
                    <div className="font-bold text-foreground mt-1 flex items-center gap-2 flex-wrap">
                      {selectedEntry.actorName || selectedEntry.user}
                      <span className="px-1.5 py-0.5 rounded bg-indigo-500/15 text-indigo-500 border border-indigo-500/30 text-[10px] font-bold">
                        {selectedEntry.actorRole}
                      </span>
                    </div>
                    <div className="text-[11px] text-muted-foreground mt-0.5">
                      {selectedEntry.actorEmail || 'No email'} · IP: {selectedEntry.ipAddress || 'unknown'}
                    </div>
                  </div>

                  <div className="p-3 rounded-xl bg-muted/30 border border-border">
                    <div className="text-[10px] uppercase tracking-wider text-muted-foreground font-bold">
                      Source & Module
                    </div>
                    <div className="font-bold text-foreground mt-1">
                      {selectedEntry.source} → {selectedEntry.module}
                    </div>
                    <div className="text-[11px] text-muted-foreground mt-0.5">
                      Category: {CATEGORY_LABELS[selectedEntry.category] || selectedEntry.category} · Severity:{' '}
                      <span className="uppercase font-bold">{selectedEntry.severity}</span>
                    </div>
                  </div>

                  <div className="p-3 rounded-xl bg-muted/30 border border-border">
                    <div className="text-[10px] uppercase tracking-wider text-muted-foreground font-bold">
                      Target Entity
                    </div>
                    <div className="font-bold text-foreground mt-1">{selectedEntry.entity}</div>
                    <div className="text-[11px] font-mono text-muted-foreground mt-0.5">
                      ID: {selectedEntry.entityId}
                    </div>
                  </div>
                </div>

                {/* Before vs After Transition */}
                {(selectedEntry.previousValue || selectedEntry.newValue) && (
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <div className="p-3 rounded-xl bg-rose-500/10 border border-rose-500/25">
                      <div className="text-[10px] uppercase tracking-wider text-rose-500 font-bold">
                        Previous Value
                      </div>
                      <div className="font-mono text-foreground font-semibold mt-1 break-words">
                        {selectedEntry.previousValue || '—'}
                      </div>
                    </div>
                    <div className="p-3 rounded-xl bg-emerald-500/10 border border-emerald-500/25">
                      <div className="text-[10px] uppercase tracking-wider text-emerald-500 font-bold">
                        Updated Value
                      </div>
                      <div className="font-mono text-foreground font-bold mt-1 break-words">
                        {selectedEntry.newValue || '—'}
                      </div>
                    </div>
                  </div>
                )}

                {/* Description */}
                <div className="p-3.5 rounded-xl bg-muted/25 border border-border">
                  <div className="text-[10px] uppercase tracking-wider text-muted-foreground font-bold">
                    Event Details
                  </div>
                  <p className="text-foreground mt-1 leading-relaxed">{selectedEntry.details}</p>
                </div>

                {/* Metadata JSON */}
                {selectedEntry.metadata && Object.keys(selectedEntry.metadata).length > 0 && (
                  <div className="p-3.5 rounded-xl bg-muted/25 border border-border">
                    <div className="text-[10px] uppercase tracking-wider text-muted-foreground font-bold mb-1.5">
                      Structured Metadata
                    </div>
                    <pre className="text-[11px] font-mono text-foreground overflow-x-auto whitespace-pre-wrap">
                      {JSON.stringify(selectedEntry.metadata, null, 2)}
                    </pre>
                  </div>
                )}
              </div>

              <div className="p-4 border-t border-border flex items-center justify-between gap-3">
                <button
                  onClick={() => handleCopyJson(selectedEntry)}
                  className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-border hover:border-amber-500/50 text-xs font-semibold text-foreground"
                >
                  {copiedId ? <Check size={13} className="text-emerald-500" /> : <Copy size={13} />}
                  {copiedId ? 'Copied JSON' : 'Copy Full Event JSON'}
                </button>
                <button
                  onClick={() => setSelectedEntry(null)}
                  className="px-4 py-1.5 rounded-lg bg-amber-500 text-slate-950 font-bold text-xs hover:bg-amber-400"
                >
                  Close
                </button>
              </div>
            </div>
          </div>,
          document.body
        )}
    </div>
  );
}
