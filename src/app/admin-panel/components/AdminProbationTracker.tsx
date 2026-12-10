'use client';

import React, { useState, useEffect, useMemo } from 'react';
import { createPortal } from 'react-dom';
import {
  Timer,
  Search,
  RefreshCw,
  CheckCircle2,
  AlertTriangle,
  Award,
  Ban,
  ShieldCheck,
  CheckSquare,
  Calendar,
  Mail,
  Smartphone,
  Globe,
  Clock,
  SlidersHorizontal,
  X,
  Loader2,
  Plus,
} from 'lucide-react';
import AppImage from '@/components/ui/AppImage';
import ConfirmModal from '@/components/ui/ConfirmModal';
import { toast } from 'sonner';

interface CheckpointLog {
  day: number;
  date: string;
  notes: string;
  score: number;
  auditor?: string;
  recordedAt?: string;
}

interface ProbationAstrologer {
  id: string;
  name: string;
  email: string;
  phone: string;
  specialty: string;
  avatar: string;
  tokenNumber?: string | number;
  status: string;
  isOnline: boolean;
  isActive: boolean;
  isSuspended: boolean;
  isFullTimeApproved: boolean;
  probationMonths: number;
  probationDaysTotal: number;
  probationDaysElapsed: number;
  probationDaysRemaining: number;
  probationOverdueDays: number;
  probationProgressPct: number;
  probationStartedAt: string;
  probationEndDate: string;
  probationTarget: number;
  probationAuditStatus: string;
  checkpointsCompleted: number;
  checkpointsTotal: number;
  checkpointLogs: CheckpointLog[];
  consultations: number;
  realCompletedConsultations: number;
  fullTimeApprovalRequested: boolean;
  applicationChannel: string;
  channelLabel: string;
  city?: string;
  createdAt?: string;
}

type ProbationFilterTab =
  | 'probation'
  | 'expiring'
  | 'overdue'
  | 'fulltime_requests'
  | 'graduated'
  | 'suspended'
  | 'all';

function formatDateIST(iso?: string): string {
  if (!iso) return '—';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return '—';
  return new Intl.DateTimeFormat('en-IN', {
    timeZone: 'Asia/Kolkata',
    day: '2-digit',
    month: 'short',
    year: 'numeric',
  }).format(d);
}

export default function AdminProbationTracker() {
  const [astrologers, setAstrologers] = useState<ProbationAstrologer[]>([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [mounted, setMounted] = useState(false);

  // Filters
  const [search, setSearch] = useState('');
  const [tab, setTab] = useState<ProbationFilterTab>('probation');
  const [channelFilter, setChannelFilter] = useState<'all' | 'direct_app' | 'direct_web'>('all');

  // Checkpoint Modal
  const [checkpointTarget, setCheckpointTarget] = useState<ProbationAstrologer | null>(null);
  const [cpDay, setCpDay] = useState('7');
  const [cpScore, setCpScore] = useState('90');
  const [cpStatus, setCpStatus] = useState('active');
  const [cpNotes, setCpNotes] = useState('');
  const [cpSaving, setCpSaving] = useState(false);

  // Settings / Extend Modal
  const [configTarget, setConfigTarget] = useState<ProbationAstrologer | null>(null);
  const [cfgStartDate, setCfgStartDate] = useState('');
  const [cfgEndDate, setCfgEndDate] = useState('');
  const [cfgMonths, setCfgMonths] = useState('3');
  const [cfgTargetCalls, setCfgTargetCalls] = useState('25');
  const [cfgAuditStatus, setCfgAuditStatus] = useState('active');
  const [cfgSaving, setCfgSaving] = useState(false);

  // Email Notice Modal
  const [emailTarget, setEmailTarget] = useState<ProbationAstrologer | null>(null);
  const [emailTo, setEmailTo] = useState('');
  const [emailNote, setEmailNote] = useState('');
  const [emailSending, setEmailSending] = useState(false);

  // Confirmations
  const [fullTimeConfirm, setFullTimeConfirm] = useState<ProbationAstrologer | null>(null);
  const [suspendTarget, setSuspendTarget] = useState<ProbationAstrologer | null>(null);
  const [suspendReason, setSuspendReason] = useState('');
  const [suspendSendEmail, setSuspendSendEmail] = useState(true);
  const [suspendSendSms, setSuspendSendSms] = useState(true);

  useEffect(() => {
    setMounted(true);
    fetchData(true);
  }, []);

  const fetchData = async (initial = false) => {
    if (!initial) setRefreshing(true);
    try {
      const res = await fetch('/api/admin/astrologers', { cache: 'no-store' });
      const data = await res.json();
      if (!res.ok || !data.success) {
        throw new Error(data.error || 'Failed to load probation records');
      }
      const rawList: ProbationAstrologer[] = Array.isArray(data.astrologers) ? data.astrologers : [];
      // Keep Website, Mobile App & Admin-added astrologers in Admin Probation Tracker (isolate pure AI Agent pipeline)
      setAstrologers(rawList.filter((a) => a.applicationChannel !== 'ai_agent'));
    } catch (err: any) {
      if (!initial) toast.error(err?.message || 'Unable to refresh probation tracker');
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  };

  const replaceRow = (updated: ProbationAstrologer) => {
    setAstrologers((prev) => prev.map((a) => (a.id === updated.id ? { ...a, ...updated } : a)));
  };

  // Summary Metrics
  const metrics = useMemo(() => {
    const onProbation = astrologers.filter((a) => !a.isFullTimeApproved && !a.isSuspended);
    const expiringSoon = onProbation.filter(
      (a) => a.probationOverdueDays === 0 && a.probationDaysRemaining <= 7
    );
    const overdueOrRisk = onProbation.filter(
      (a) => a.probationOverdueDays > 0 || a.probationAuditStatus === 'at_risk'
    );
    const ftRequests = onProbation.filter((a) => a.fullTimeApprovalRequested);
    const graduated = astrologers.filter((a) => a.isFullTimeApproved && !a.isSuspended);
    const suspended = astrologers.filter((a) => a.isSuspended);

    return {
      onProbationCount: onProbation.length,
      expiringCount: expiringSoon.length,
      overdueCount: overdueOrRisk.length,
      ftRequestsCount: ftRequests.length,
      graduatedCount: graduated.length,
      suspendedCount: suspended.length,
    };
  }, [astrologers]);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return astrologers.filter((a) => {
      if (channelFilter !== 'all' && a.applicationChannel !== channelFilter) return false;
      if (q) {
        const hay = `${a.name} ${a.phone} ${a.email} ${a.specialty} ${a.city || ''} ${a.tokenNumber || ''}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      if (tab === 'probation') return !a.isFullTimeApproved && !a.isSuspended;
      if (tab === 'expiring') {
        return !a.isFullTimeApproved && !a.isSuspended && a.probationOverdueDays === 0 && a.probationDaysRemaining <= 7;
      }
      if (tab === 'overdue') {
        return !a.isFullTimeApproved && !a.isSuspended && (a.probationOverdueDays > 0 || a.probationAuditStatus === 'at_risk');
      }
      if (tab === 'fulltime_requests') {
        return !a.isFullTimeApproved && !a.isSuspended && a.fullTimeApprovalRequested;
      }
      if (tab === 'graduated') return a.isFullTimeApproved && !a.isSuspended;
      if (tab === 'suspended') return a.isSuspended;
      return true;
    });
  }, [astrologers, search, tab, channelFilter]);

  const handleExtendDays = async (ast: ProbationAstrologer, days: number) => {
    setBusyId(ast.id);
    try {
      const res = await fetch('/api/admin/astrologers', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          action: 'extend_probation',
          astrologerId: ast.id,
          extensionDays: days,
          probationMonths: ast.probationMonths || 3,
          probationTarget: ast.probationTarget || 25,
        }),
      });
      const data = await res.json();
      if (!res.ok || !data.success) throw new Error(data.error || 'Extension failed');
      replaceRow(data.astrologer);
      if (configTarget?.id === ast.id) {
        setConfigTarget(data.astrologer);
        setCfgEndDate(String(data.astrologer.probationEndDate || '').slice(0, 10));
      }
      toast.success(`Extended ${ast.name}'s probation by ${days} days.`);
    } catch (err: any) {
      toast.error(err?.message || 'Failed to extend probation');
    } finally {
      setBusyId(null);
    }
  };

  const handleSaveConfig = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!configTarget) return;
    setCfgSaving(true);
    try {
      const res = await fetch('/api/admin/astrologers', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          action: 'update_probation_settings',
          astrologerId: configTarget.id,
          probationStartedAt: cfgStartDate || undefined,
          probationEndDate: cfgEndDate || undefined,
          probationMonths: Number(cfgMonths) || 3,
          probationTarget: Number(cfgTargetCalls) || 25,
          probationAuditStatus: cfgAuditStatus,
        }),
      });
      const data = await res.json();
      if (!res.ok || !data.success) throw new Error(data.error || 'Update failed');
      replaceRow(data.astrologer);
      toast.success(`Updated probation schedule for ${configTarget.name}`);
      setConfigTarget(null);
    } catch (err: any) {
      toast.error(err?.message || 'Failed to update probation settings');
    } finally {
      setCfgSaving(false);
    }
  };

  const handleAddCheckpoint = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!checkpointTarget) return;
    setCpSaving(true);
    try {
      const res = await fetch('/api/admin/astrologers', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          action: 'add_checkpoint',
          astrologerId: checkpointTarget.id,
          day: Number(cpDay) || 7,
          score: Number(cpScore) || 90,
          notes: cpNotes.trim() || `Day ${cpDay} quality & consultation review passed.`,
          probationAuditStatus: cpStatus,
        }),
      });
      const data = await res.json();
      if (!res.ok || !data.success) throw new Error(data.error || 'Failed to save checkpoint');
      replaceRow(data.astrologer);
      setCheckpointTarget(data.astrologer);
      setCpNotes('');
      toast.success(`Day ${cpDay} audit checkpoint logged for ${checkpointTarget.name}`);
    } catch (err: any) {
      toast.error(err?.message || 'Failed to add checkpoint');
    } finally {
      setCpSaving(false);
    }
  };

  const handleSendEmail = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!emailTarget) return;
    setEmailSending(true);
    try {
      const res = await fetch('/api/admin/astrologers', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          action: 'send_credentials_email',
          astrologerId: emailTarget.id,
          email: emailTo.trim(),
          message: emailNote.trim(),
        }),
      });
      const data = await res.json();
      if (!res.ok || !data.success) throw new Error(data.error || 'Email send failed');
      toast.success(`Probation & portal summary emailed to ${data.recipient}`);
      setEmailTarget(null);
      setEmailNote('');
    } catch (err: any) {
      toast.error(err?.message || 'Unable to send email');
    } finally {
      setEmailSending(false);
    }
  };

  const handleConfirmApproveFullTime = async () => {
    if (!fullTimeConfirm) return;
    setBusyId(fullTimeConfirm.id);
    try {
      const res = await fetch('/api/admin/astrologers', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          action: 'approve_full_time',
          astrologerId: fullTimeConfirm.id,
        }),
      });
      const data = await res.json();
      if (!res.ok || !data.success) throw new Error(data.error || 'Approval failed');
      replaceRow(data.astrologer);
      toast.success(`${fullTimeConfirm.name} graduated to Full-Time Verified status!`);
      setFullTimeConfirm(null);
    } catch (err: any) {
      toast.error(err?.message || 'Failed to approve full-time');
    } finally {
      setBusyId(null);
    }
  };

  const handleSuspendOrRestore = async (ast: ProbationAstrologer, suspend: boolean, reason?: string) => {
    setBusyId(ast.id);
    try {
      const res = await fetch('/api/admin/astrologers', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          action: suspend ? 'suspend' : 'unsuspend',
          astrologerId: ast.id,
          sendEmail: suspend ? suspendSendEmail : true,
          sendSms: suspend ? suspendSendSms : true,
          ...(suspend ? { reason: reason || 'Suspended from Admin Probation Tracker' } : {}),
        }),
      });
      const data = await res.json();
      if (!res.ok || !data.success) throw new Error(data.error || 'Update failed');
      replaceRow(data.astrologer);
      setSuspendTarget(null);
      setSuspendReason('');
      const sentParts: string[] = [];
      if (data?.emailNotification?.sent) sentParts.push(`Email (${data.emailNotification.recipient})`);
      if (data?.smsNotification?.sent) sentParts.push(`SMS (${data.smsNotification.recipient})`);
      const notifyNote = sentParts.length > 0 ? ` Sent: ${sentParts.join(' & ')}.` : '';
      toast.success(
        suspend
          ? `${ast.name} suspended & taken offline.${notifyNote}`
          : `${ast.name}'s access & profile restored.${notifyNote}`
      );
    } catch (err: any) {
      toast.error(err?.message || 'Action failed');
    } finally {
      setBusyId(null);
    }
  };

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="bg-card border border-border rounded-2xl p-5 flex flex-col lg:flex-row lg:items-center justify-between gap-4">
        <div className="flex items-start sm:items-center gap-3">
          <div className="w-11 h-11 rounded-xl bg-amber-500/15 border border-amber-500/30 flex items-center justify-center text-amber-500 shrink-0">
            <Timer size={22} />
          </div>
          <div>
            <h2 className="text-lg font-bold text-foreground">
              Probation &amp; Onboarding Day Tracker (Web &amp; App)
            </h2>
            <p className="text-xs text-muted-foreground mt-0.5">
              Track live probation start/end dates, exact days elapsed &amp; remaining, consultation call targets, audit checkpoints, and Full-Time graduations.
            </p>
          </div>
        </div>
        <button
          onClick={() => fetchData(false)}
          disabled={refreshing}
          className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl border border-border bg-background hover:border-amber-500/50 text-xs font-semibold text-foreground self-start lg:self-auto"
        >
          <RefreshCw size={14} className={refreshing ? 'animate-spin text-amber-500' : ''} />
          Refresh Tracker
        </button>
      </div>

      {/* 5 Summary KPI Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-5 gap-4">
        <div className="bg-card border border-border rounded-2xl p-4">
          <div className="text-xs text-muted-foreground font-medium">On Active Probation</div>
          <p className="text-2xl font-bold text-foreground mt-1.5 tabular-nums">{metrics.onProbationCount}</p>
          <p className="text-[11px] text-muted-foreground mt-1">Web, Mobile App &amp; onboarded</p>
        </div>
        <div className="bg-card border border-border rounded-2xl p-4">
          <div className="text-xs text-muted-foreground font-medium">Ending ≤ 7 Days</div>
          <p className="text-2xl font-bold text-amber-500 mt-1.5 tabular-nums">{metrics.expiringCount}</p>
          <p className="text-[11px] text-muted-foreground mt-1">Review for Full-Time / Extend</p>
        </div>
        <div className="bg-card border border-border rounded-2xl p-4">
          <div className="text-xs text-muted-foreground font-medium">Overdue / At Risk</div>
          <p className="text-2xl font-bold text-rose-500 mt-1.5 tabular-nums">{metrics.overdueCount}</p>
          <p className="text-[11px] text-muted-foreground mt-1">Past probation end date</p>
        </div>
        <div className="bg-card border border-border rounded-2xl p-4">
          <div className="text-xs text-muted-foreground font-medium">Full-Time Requests</div>
          <p className="text-2xl font-bold text-indigo-500 mt-1.5 tabular-nums">{metrics.ftRequestsCount}</p>
          <p className="text-[11px] text-muted-foreground mt-1">Awaiting committee approval</p>
        </div>
        <div className="bg-card border border-border rounded-2xl p-4">
          <div className="text-xs text-muted-foreground font-medium">Graduated Full-Time</div>
          <p className="text-2xl font-bold text-emerald-500 mt-1.5 tabular-nums">{metrics.graduatedCount}</p>
          <p className="text-[11px] text-muted-foreground mt-1">{metrics.suspendedCount} suspended</p>
        </div>
      </div>

      {/* Filters Bar */}
      <div className="bg-card border border-border rounded-2xl p-4 space-y-3">
        <div className="flex flex-wrap items-center gap-1.5">
          {(
            [
              { id: 'probation', label: `On Probation (${metrics.onProbationCount})` },
              { id: 'expiring', label: `Expiring ≤7d (${metrics.expiringCount})` },
              { id: 'overdue', label: `Overdue / Risk (${metrics.overdueCount})` },
              { id: 'fulltime_requests', label: `Full-Time Requests (${metrics.ftRequestsCount})` },
              { id: 'graduated', label: `Full-Time (${metrics.graduatedCount})` },
              { id: 'suspended', label: `Suspended (${metrics.suspendedCount})` },
              { id: 'all', label: `All (${astrologers.length})` },
            ] as Array<{ id: ProbationFilterTab; label: string }>
          ).map((pill) => (
            <button
              key={pill.id}
              type="button"
              onClick={() => setTab(pill.id)}
              className={`px-3 py-1.5 rounded-xl text-xs font-bold border transition-all ${
                tab === pill.id
                  ? 'bg-amber-500 text-slate-950 border-amber-500'
                  : 'bg-background text-muted-foreground border-border hover:text-foreground'
              }`}
            >
              {pill.label}
            </button>
          ))}
        </div>

        <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2.5">
          <div className="relative flex-1 max-w-md">
            <Search size={14} className="absolute left-3 top-1/2 -translate-y-1/2 text-muted-foreground" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search name, phone, email, city, token..."
              className="w-full pl-9 pr-3 py-2 rounded-xl border border-border bg-background text-xs text-foreground focus:outline-none focus:border-amber-500"
            />
          </div>
          <select
            value={channelFilter}
            onChange={(e) => setChannelFilter(e.target.value as any)}
            aria-label="Filter by source channel"
            className="px-3 py-2 rounded-xl border border-border bg-background text-xs font-medium text-foreground focus:outline-none focus:border-amber-500"
          >
            <option value="all">All Sources (App &amp; Web)</option>
            <option value="direct_app">Mobile App</option>
            <option value="direct_web">Website</option>
          </select>
        </div>
      </div>

      {/* Probation Tracker Cards */}
      {loading ? (
        <div className="bg-card border border-border rounded-2xl p-12 flex flex-col items-center justify-center gap-3 text-muted-foreground">
          <Loader2 size={28} className="animate-spin text-amber-500" />
          <p className="text-xs">Loading probation day tracking metrics...</p>
        </div>
      ) : filtered.length === 0 ? (
        <div className="bg-card border border-border rounded-2xl p-12 text-center text-muted-foreground">
          <Timer size={32} className="mx-auto opacity-35 mb-2" />
          <p className="text-sm font-semibold text-foreground">No records in this probation view</p>
          <p className="text-xs mt-1">Approved Web &amp; App applications appear here automatically with active probation day tracking.</p>
        </div>
      ) : (
        <div className="space-y-4">
          {filtered.map((ast) => {
            const completedCalls = Math.max(
              Number(ast.realCompletedConsultations || 0),
              Number(ast.consultations || 0)
            );
            const targetCalls = Math.max(1, Number(ast.probationTarget || 25));
            const callsPct = Math.min(100, Math.round((completedCalls / targetCalls) * 100));
            const isAppSource = ast.applicationChannel === 'direct_app';
            const isBusy = busyId === ast.id;

            return (
              <div
                key={ast.id}
                className="bg-card border border-border rounded-2xl p-5 space-y-4 hover:border-amber-500/40 transition-colors"
              >
                {/* Top Header */}
                <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
                  <div className="flex items-start sm:items-center gap-3">
                    <AppImage
                      src={ast.avatar}
                      alt={ast.name}
                      width={44}
                      height={44}
                      className="w-11 h-11 rounded-xl object-cover border border-border shrink-0"
                    />
                    <div className="min-w-0">
                      <div className="flex items-center gap-2 flex-wrap">
                        <span className="text-base font-bold text-foreground">{ast.name}</span>
                        <span
                          className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-bold border ${
                            isAppSource
                              ? 'bg-indigo-500/15 text-indigo-500 border-indigo-500/30'
                              : 'bg-sky-500/15 text-sky-500 border-sky-500/30'
                          }`}
                        >
                          {isAppSource ? <Smartphone size={10} /> : <Globe size={10} />}
                          {ast.channelLabel || (isAppSource ? 'Mobile App' : 'Website')}
                        </span>
                        {ast.isSuspended ? (
                          <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-rose-500/15 text-rose-500 border border-rose-500/30">
                            Suspended
                          </span>
                        ) : ast.isFullTimeApproved ? (
                          <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-emerald-500/15 text-emerald-500 border border-emerald-500/30">
                            Full-Time Verified
                          </span>
                        ) : ast.probationOverdueDays > 0 ? (
                          <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-rose-500/15 text-rose-500 border border-rose-500/30">
                            Overdue {ast.probationOverdueDays}d
                          </span>
                        ) : ast.probationAuditStatus === 'extended' ? (
                          <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-amber-500/15 text-amber-500 border border-amber-500/30">
                            Extended Probation
                          </span>
                        ) : ast.probationAuditStatus === 'at_risk' ? (
                          <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-rose-500/15 text-rose-500 border border-rose-500/30">
                            At Risk
                          </span>
                        ) : (
                          <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-emerald-500/15 text-emerald-500 border border-emerald-500/30">
                            Active Probation
                          </span>
                        )}
                        {ast.fullTimeApprovalRequested && !ast.isFullTimeApproved && (
                          <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-amber-500/20 text-amber-500 border border-amber-500/40">
                            Full-Time Requested
                          </span>
                        )}
                      </div>
                      <div className="text-xs text-muted-foreground mt-0.5 flex flex-wrap items-center gap-2">
                        <span>{ast.specialty}</span>
                        <span>•</span>
                        <span>{ast.phone || 'No phone'}</span>
                        {ast.email && (
                          <>
                            <span>•</span>
                            <span>{ast.email}</span>
                          </>
                        )}
                        {ast.tokenNumber && ast.tokenNumber !== 'N/A' && (
                          <>
                            <span>•</span>
                            <span className="font-mono">#{ast.tokenNumber}</span>
                          </>
                        )}
                      </div>
                    </div>
                  </div>

                  {/* Quick Action Toolbar */}
                  <div className="flex flex-wrap items-center gap-2">
                    <button
                      type="button"
                      onClick={() => {
                        setCheckpointTarget(ast);
                        setCpDay(String(Math.max(1, ast.probationDaysElapsed || 7)));
                        setCpStatus(ast.probationAuditStatus || 'active');
                      }}
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl border border-border bg-background hover:border-amber-500/50 text-xs font-semibold text-foreground"
                    >
                      <CheckSquare size={13} className="text-amber-500" />
                      Checkpoints ({ast.checkpointsCompleted}/{ast.checkpointsTotal})
                    </button>

                    <button
                      type="button"
                      onClick={() => {
                        setConfigTarget(ast);
                        setCfgStartDate(String(ast.probationStartedAt || '').slice(0, 10));
                        setCfgEndDate(String(ast.probationEndDate || '').slice(0, 10));
                        setCfgMonths(String(ast.probationMonths || 3));
                        setCfgTargetCalls(String(ast.probationTarget || 25));
                        setCfgAuditStatus(ast.probationAuditStatus || 'active');
                      }}
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl border border-border bg-background hover:border-amber-500/50 text-xs font-semibold text-foreground"
                    >
                      <SlidersHorizontal size={13} className="text-sky-500" />
                      Edit Days / Extend
                    </button>

                    <button
                      type="button"
                      onClick={() => {
                        setEmailTarget(ast);
                        setEmailTo(ast.email || '');
                      }}
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl border border-border bg-background hover:border-amber-500/50 text-xs font-semibold text-foreground"
                    >
                      <Mail size={13} className="text-indigo-500" />
                      Email Notice
                    </button>

                    {!ast.isFullTimeApproved && !ast.isSuspended && (
                      <button
                        type="button"
                        disabled={isBusy}
                        onClick={() => setFullTimeConfirm(ast)}
                        className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold disabled:opacity-50"
                      >
                        <Award size={13} />
                        Approve Full-Time
                      </button>
                    )}

                    {ast.isSuspended ? (
                      <button
                        type="button"
                        disabled={isBusy}
                        onClick={() => handleSuspendOrRestore(ast, false)}
                        className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold disabled:opacity-50"
                      >
                        <ShieldCheck size={13} />
                        Restore
                      </button>
                    ) : (
                      <button
                        type="button"
                        disabled={isBusy}
                        onClick={() => {
                          setSuspendTarget(ast);
                          setSuspendReason('');
                        }}
                        className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-rose-500/15 hover:bg-rose-600 text-rose-500 hover:text-white border border-rose-500/30 text-xs font-bold transition-colors disabled:opacity-50"
                      >
                        <Ban size={13} />
                        Suspend
                      </button>
                    )}
                  </div>
                </div>

                {/* Day Tracking Metrics Grid */}
                <div className="grid grid-cols-2 sm:grid-cols-5 gap-3 bg-muted/30 border border-border/70 rounded-xl p-3.5 text-xs">
                  <div>
                    <div className="text-[11px] text-muted-foreground">Start Date</div>
                    <div className="font-bold text-foreground mt-0.5 flex items-center gap-1">
                      <Calendar size={12} className="text-amber-500" />
                      {formatDateIST(ast.probationStartedAt)}
                    </div>
                  </div>
                  <div>
                    <div className="text-[11px] text-muted-foreground">End Date</div>
                    <div className="font-bold text-foreground mt-0.5">
                      {formatDateIST(ast.probationEndDate)}
                    </div>
                  </div>
                  <div>
                    <div className="text-[11px] text-muted-foreground">Day Progress</div>
                    <div className="font-bold text-foreground mt-0.5 tabular-nums">
                      Day {ast.probationDaysElapsed} of {ast.probationDaysTotal}
                    </div>
                  </div>
                  <div>
                    <div className="text-[11px] text-muted-foreground">Days Remaining</div>
                    <div
                      className={`font-bold mt-0.5 tabular-nums ${
                        ast.isFullTimeApproved
                          ? 'text-emerald-500'
                          : ast.probationOverdueDays > 0
                          ? 'text-rose-500'
                          : ast.probationDaysRemaining <= 7
                          ? 'text-amber-500'
                          : 'text-foreground'
                      }`}
                    >
                      {ast.isFullTimeApproved
                        ? 'Graduated'
                        : ast.probationOverdueDays > 0
                        ? `Overdue by ${ast.probationOverdueDays}d`
                        : `${ast.probationDaysRemaining} days left`}
                    </div>
                  </div>
                  <div>
                    <div className="text-[11px] text-muted-foreground">Call Target</div>
                    <div className="font-bold text-foreground mt-0.5 tabular-nums">
                      {completedCalls} / {targetCalls} calls ({callsPct}%)
                    </div>
                  </div>
                </div>

                {/* Dual Progress Bars */}
                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                  <div className="space-y-1">
                    <div className="flex justify-between text-[11px] text-muted-foreground">
                      <span>Probation Days Elapsed</span>
                      <span className="font-semibold text-foreground">{ast.probationProgressPct}%</span>
                    </div>
                    <div className="w-full bg-muted rounded-full h-2 overflow-hidden">
                      <div
                        className={`h-2 rounded-full transition-all ${
                          ast.probationOverdueDays > 0
                            ? 'bg-rose-500'
                            : ast.probationDaysRemaining <= 7
                            ? 'bg-amber-500'
                            : 'bg-emerald-500'
                        }`}
                        style={{ width: `${ast.probationProgressPct}%` }}
                      />
                    </div>
                  </div>

                  <div className="space-y-1">
                    <div className="flex justify-between text-[11px] text-muted-foreground">
                      <span>Trial Consultations Completion</span>
                      <span className="font-semibold text-foreground">{callsPct}%</span>
                    </div>
                    <div className="w-full bg-muted rounded-full h-2 overflow-hidden">
                      <div
                        className="h-2 rounded-full bg-indigo-500 transition-all"
                        style={{ width: `${callsPct}%` }}
                      />
                    </div>
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      )}

      {/* Checkpoint Modal */}
      {mounted &&
        checkpointTarget &&
        createPortal(
          <div
            className="fixed inset-0 z-[9999] bg-black/70 backdrop-blur-xs flex items-center justify-center p-4"
            onClick={() => setCheckpointTarget(null)}
          >
            <div
              className="bg-card border border-border rounded-2xl w-full max-w-xl max-h-[90vh] overflow-y-auto p-5 space-y-4 shadow-2xl"
              onClick={(e) => e.stopPropagation()}
            >
              <div className="flex items-center justify-between border-b border-border pb-3">
                <div>
                  <h3 className="text-base font-bold text-foreground">
                    Probation Checkpoints — {checkpointTarget.name}
                  </h3>
                  <p className="text-xs text-muted-foreground">
                    Day {checkpointTarget.probationDaysElapsed} of {checkpointTarget.probationDaysTotal} ·{' '}
                    {checkpointTarget.checkpointsCompleted}/{checkpointTarget.checkpointsTotal} logged
                  </p>
                </div>
                <button
                  onClick={() => setCheckpointTarget(null)}
                  className="p-1.5 rounded-lg hover:bg-muted text-muted-foreground"
                >
                  <X size={16} />
                </button>
              </div>

              <div className="space-y-2">
                <div className="text-[11px] font-bold uppercase tracking-wider text-muted-foreground">
                  Audit Checkpoint History
                </div>
                {checkpointTarget.checkpointLogs.length === 0 ? (
                  <p className="text-xs text-muted-foreground p-3 rounded-xl bg-muted/30 border border-border">
                    No probation audit checkpoints logged yet.
                  </p>
                ) : (
                  <div className="space-y-2 max-h-48 overflow-y-auto">
                    {checkpointTarget.checkpointLogs.map((log, idx) => (
                      <div
                        key={idx}
                        className="p-3 rounded-xl bg-muted/30 border border-border text-xs space-y-1"
                      >
                        <div className="flex items-center justify-between font-bold">
                          <span className="text-amber-500">Day {log.day} Audit</span>
                          <span className="text-emerald-500">{log.score}% Score</span>
                        </div>
                        <p className="text-foreground">{log.notes}</p>
                        <p className="text-[10px] text-muted-foreground">
                          {log.date} · {log.auditor || 'Admin Reviewer'}
                        </p>
                      </div>
                    ))}
                  </div>
                )}
              </div>

              <form onSubmit={handleAddCheckpoint} className="space-y-3 border-t border-border pt-3 text-xs">
                <div className="text-[11px] font-bold uppercase tracking-wider text-muted-foreground">
                  Log New Audit Checkpoint
                </div>
                <div className="grid grid-cols-3 gap-2.5">
                  <div>
                    <label className="text-[11px] text-muted-foreground font-semibold block mb-1">
                      Day #
                    </label>
                    <input
                      type="number"
                      min={1}
                      value={cpDay}
                      onChange={(e) => setCpDay(e.target.value)}
                      className="w-full px-2.5 py-1.5 rounded-lg border border-border bg-background text-foreground font-bold"
                    />
                  </div>
                  <div>
                    <label className="text-[11px] text-muted-foreground font-semibold block mb-1">
                      Quality Score (%)
                    </label>
                    <input
                      type="number"
                      min={0}
                      max={100}
                      value={cpScore}
                      onChange={(e) => setCpScore(e.target.value)}
                      className="w-full px-2.5 py-1.5 rounded-lg border border-border bg-background text-foreground font-bold"
                    />
                  </div>
                  <div>
                    <label className="text-[11px] text-muted-foreground font-semibold block mb-1">
                      Audit Standing
                    </label>
                    <select
                      value={cpStatus}
                      onChange={(e) => setCpStatus(e.target.value)}
                      className="w-full px-2.5 py-1.5 rounded-lg border border-border bg-background text-foreground font-semibold"
                    >
                      <option value="active">Active (On Track)</option>
                      <option value="extended">Extended</option>
                      <option value="at_risk">At Risk</option>
                    </select>
                  </div>
                </div>
                <div>
                  <label className="text-[11px] text-muted-foreground font-semibold block mb-1">
                    Audit Observations / Review Notes
                  </label>
                  <textarea
                    rows={2}
                    value={cpNotes}
                    onChange={(e) => setCpNotes(e.target.value)}
                    placeholder="Consultation etiquette, Kundli accuracy, customer satisfaction feedback..."
                    className="w-full px-3 py-2 rounded-lg border border-border bg-background text-foreground"
                  />
                </div>
                <div className="flex justify-end gap-2">
                  <button
                    type="button"
                    onClick={() => setCheckpointTarget(null)}
                    className="px-3 py-1.5 rounded-lg border border-border text-muted-foreground"
                  >
                    Close
                  </button>
                  <button
                    type="submit"
                    disabled={cpSaving}
                    className="px-4 py-1.5 rounded-lg bg-amber-500 text-slate-950 font-bold flex items-center gap-1 disabled:opacity-50"
                  >
                    <Plus size={13} />
                    {cpSaving ? 'Saving...' : 'Save Checkpoint'}
                  </button>
                </div>
              </form>
            </div>
          </div>,
          document.body
        )}

      {/* Probation Schedule & Extend Modal */}
      {mounted &&
        configTarget &&
        createPortal(
          <div
            className="fixed inset-0 z-[9999] bg-black/70 backdrop-blur-xs flex items-center justify-center p-4"
            onClick={() => setConfigTarget(null)}
          >
            <div
              className="bg-card border border-border rounded-2xl w-full max-w-lg p-5 space-y-4 shadow-2xl"
              onClick={(e) => e.stopPropagation()}
            >
              <div className="flex items-center justify-between border-b border-border pb-3">
                <div>
                  <h3 className="text-base font-bold text-foreground">
                    Configure Probation Days — {configTarget.name}
                  </h3>
                  <p className="text-xs text-muted-foreground">
                    Currently Day {configTarget.probationDaysElapsed} / {configTarget.probationDaysTotal} ({configTarget.probationDaysRemaining} days left)
                  </p>
                </div>
                <button
                  onClick={() => setConfigTarget(null)}
                  className="p-1.5 rounded-lg hover:bg-muted text-muted-foreground"
                >
                  <X size={16} />
                </button>
              </div>

              <div className="flex items-center gap-2 flex-wrap bg-amber-500/10 border border-amber-500/25 rounded-xl p-3">
                <span className="text-xs font-bold text-amber-500 flex items-center gap-1 mr-auto">
                  <Clock size={13} /> Quick Extend:
                </span>
                <button
                  type="button"
                  disabled={busyId === configTarget.id}
                  onClick={() => handleExtendDays(configTarget, 15)}
                  className="px-3 py-1 rounded-lg bg-amber-500 text-slate-950 font-bold text-xs hover:bg-amber-400 disabled:opacity-50"
                >
                  +15 Days
                </button>
                <button
                  type="button"
                  disabled={busyId === configTarget.id}
                  onClick={() => handleExtendDays(configTarget, 30)}
                  className="px-3 py-1 rounded-lg bg-amber-500 text-slate-950 font-bold text-xs hover:bg-amber-400 disabled:opacity-50"
                >
                  +30 Days
                </button>
              </div>

              <form onSubmit={handleSaveConfig} className="space-y-3 text-xs">
                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <label className="text-[11px] font-semibold text-muted-foreground block mb-1">
                      Probation Start Date
                    </label>
                    <input
                      type="date"
                      value={cfgStartDate}
                      onChange={(e) => setCfgStartDate(e.target.value)}
                      className="w-full px-3 py-2 rounded-xl border border-border bg-background text-foreground font-semibold"
                    />
                  </div>
                  <div>
                    <label className="text-[11px] font-semibold text-muted-foreground block mb-1">
                      Probation End Date
                    </label>
                    <input
                      type="date"
                      value={cfgEndDate}
                      onChange={(e) => setCfgEndDate(e.target.value)}
                      className="w-full px-3 py-2 rounded-xl border border-border bg-background text-foreground font-semibold"
                    />
                  </div>
                  <div>
                    <label className="text-[11px] font-semibold text-muted-foreground block mb-1">
                      Duration (Months)
                    </label>
                    <input
                      type="number"
                      min={1}
                      value={cfgMonths}
                      onChange={(e) => setCfgMonths(e.target.value)}
                      className="w-full px-3 py-2 rounded-xl border border-border bg-background text-foreground font-bold"
                    />
                  </div>
                  <div>
                    <label className="text-[11px] font-semibold text-muted-foreground block mb-1">
                      Trial Call Target
                    </label>
                    <input
                      type="number"
                      min={1}
                      value={cfgTargetCalls}
                      onChange={(e) => setCfgTargetCalls(e.target.value)}
                      className="w-full px-3 py-2 rounded-xl border border-border bg-background text-foreground font-bold"
                    />
                  </div>
                </div>
                <div>
                  <label className="text-[11px] font-semibold text-muted-foreground block mb-1">
                    Audit Standing
                  </label>
                  <select
                    value={cfgAuditStatus}
                    onChange={(e) => setCfgAuditStatus(e.target.value)}
                    className="w-full px-3 py-2 rounded-xl border border-border bg-background text-foreground font-semibold"
                  >
                    <option value="active">Active (On Track)</option>
                    <option value="extended">Extended Probation</option>
                    <option value="at_risk">At Risk</option>
                  </select>
                </div>
                <div className="flex justify-end gap-2 pt-2">
                  <button
                    type="button"
                    onClick={() => setConfigTarget(null)}
                    className="px-3.5 py-2 rounded-xl border border-border text-muted-foreground font-semibold"
                  >
                    Cancel
                  </button>
                  <button
                    type="submit"
                    disabled={cfgSaving}
                    className="px-4 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white font-bold disabled:opacity-50"
                  >
                    {cfgSaving ? 'Saving...' : 'Save Schedule'}
                  </button>
                </div>
              </form>
            </div>
          </div>,
          document.body
        )}

      {/* Email Notice Modal */}
      {mounted &&
        emailTarget &&
        createPortal(
          <div
            className="fixed inset-0 z-[9999] bg-black/70 backdrop-blur-xs flex items-center justify-center p-4"
            onClick={() => setEmailTarget(null)}
          >
            <div
              className="bg-card border border-border rounded-2xl w-full max-w-md p-5 space-y-4 shadow-2xl"
              onClick={(e) => e.stopPropagation()}
            >
              <div className="flex items-center justify-between border-b border-border pb-3">
                <h3 className="text-base font-bold text-foreground">
                  Send Probation &amp; Portal Notice
                </h3>
                <button
                  onClick={() => setEmailTarget(null)}
                  className="p-1.5 rounded-lg hover:bg-muted text-muted-foreground"
                >
                  <X size={16} />
                </button>
              </div>
              <form onSubmit={handleSendEmail} className="space-y-3 text-xs">
                <div>
                  <label className="text-[11px] font-semibold text-muted-foreground block mb-1">
                    Recipient Email
                  </label>
                  <input
                    type="email"
                    required
                    value={emailTo}
                    onChange={(e) => setEmailTo(e.target.value)}
                    placeholder="astrologer@example.com"
                    className="w-full px-3 py-2 rounded-xl border border-border bg-background text-foreground"
                  />
                </div>
                <div>
                  <label className="text-[11px] font-semibold text-muted-foreground block mb-1">
                    Optional Custom Admin Note
                  </label>
                  <textarea
                    rows={3}
                    value={emailNote}
                    onChange={(e) => setEmailNote(e.target.value)}
                    placeholder="E.g. Please complete 10 more consultations before Day 60 review..."
                    className="w-full px-3 py-2 rounded-xl border border-border bg-background text-foreground"
                  />
                </div>
                <div className="flex justify-end gap-2 pt-1">
                  <button
                    type="button"
                    onClick={() => setEmailTarget(null)}
                    className="px-3.5 py-2 rounded-xl border border-border text-muted-foreground"
                  >
                    Cancel
                  </button>
                  <button
                    type="submit"
                    disabled={emailSending}
                    className="px-4 py-2 rounded-xl bg-amber-500 text-slate-950 font-bold disabled:opacity-50"
                  >
                    {emailSending ? 'Sending...' : 'Send Email'}
                  </button>
                </div>
              </form>
            </div>
          </div>,
          document.body
        )}

      {/* Approve Full-Time Confirmation */}
      <ConfirmModal
        isOpen={Boolean(fullTimeConfirm)}
        onClose={() => setFullTimeConfirm(null)}
        onConfirm={handleConfirmApproveFullTime}
        title="Approve Full-Time Verified Status?"
        description={
          fullTimeConfirm
            ? `Promote ${fullTimeConfirm.name} from Probation Trial (Day ${fullTimeConfirm.probationDaysElapsed}/${fullTimeConfirm.probationDaysTotal}) to Full-Time Verified Astrologer?`
            : ''
        }
        confirmText="Approve Full-Time"
        variant="info"
        confirmLoading={Boolean(fullTimeConfirm && busyId === fullTimeConfirm.id)}
      />

      {/* Suspend Confirmation Modal */}
      {mounted &&
        suspendTarget &&
        createPortal(
          <div
            className="fixed inset-0 z-[9999] bg-black/70 backdrop-blur-xs flex items-center justify-center p-4"
            onClick={() => setSuspendTarget(null)}
          >
            <div
              className="bg-card border border-border rounded-2xl w-full max-w-md p-5 space-y-4 shadow-2xl"
              onClick={(e) => e.stopPropagation()}
            >
              <div className="flex items-center gap-2 text-rose-500">
                <AlertTriangle size={18} />
                <h3 className="text-base font-bold text-foreground">
                  Suspend {suspendTarget.name}?
                </h3>
              </div>
              <p className="text-xs text-muted-foreground">
                Suspending removes this astrologer from the live website and mobile app and blocks dashboard access. Previous profile data is preserved for restoration.
              </p>
              <textarea
                rows={2}
                value={suspendReason}
                onChange={(e) => setSuspendReason(e.target.value)}
                placeholder="Reason for suspension (optional)..."
                className="w-full px-3 py-2 rounded-xl border border-border bg-background text-xs text-foreground"
              />
              <div className="p-2.5 rounded-xl bg-muted/40 border border-border flex flex-wrap items-center gap-4 text-xs">
                <label className="inline-flex items-center gap-1.5 cursor-pointer select-none font-semibold text-foreground">
                  <input
                    type="checkbox"
                    checked={suspendSendEmail}
                    onChange={(e) => setSuspendSendEmail(e.target.checked)}
                    className="w-3.5 h-3.5 rounded accent-primary cursor-pointer"
                  />
                  <Mail size={13} className="text-primary" />
                  <span>Send Email</span>
                </label>
                <label className="inline-flex items-center gap-1.5 cursor-pointer select-none font-semibold text-foreground">
                  <input
                    type="checkbox"
                    checked={suspendSendSms}
                    onChange={(e) => setSuspendSendSms(e.target.checked)}
                    className="w-3.5 h-3.5 rounded accent-emerald-600 cursor-pointer"
                  />
                  <Smartphone size={13} className="text-emerald-500" />
                  <span>Send SMS</span>
                </label>
              </div>
              <div className="flex justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setSuspendTarget(null)}
                  className="px-3.5 py-2 rounded-xl border border-border text-xs text-muted-foreground"
                >
                  Cancel
                </button>
                <button
                  type="button"
                  disabled={busyId === suspendTarget.id}
                  onClick={() => handleSuspendOrRestore(suspendTarget, true, suspendReason)}
                  className="px-4 py-2 rounded-xl bg-rose-600 hover:bg-rose-700 text-white text-xs font-bold disabled:opacity-50"
                >
                  {busyId === suspendTarget.id ? 'Suspending...' : 'Confirm Suspend'}
                </button>
              </div>
            </div>
          </div>,
          document.body
        )}
    </div>
  );
}
