'use client';

import React, { useState, useEffect, useMemo } from 'react';
import { createPortal } from 'react-dom';
import Link from 'next/link';
import {
  Search,
  Download,
  Eye,
  Check,
  X,
  Ban,
  ShieldCheck,
  Trash2,
  Mail,
  Smartphone,
  Send,
  Loader2,
  Bot,
  FileText,
  ExternalLink,
  UserCheck,
  ChevronLeft,
  ChevronRight,
  Clock,
  CheckCircle2,
  XCircle,
  AlertTriangle,
  Award,
  MapPin,
  Phone,
  BookOpen,
} from 'lucide-react';
import {
  Candidate,
  subscribeToCandidates,
  updateCandidateStatus,
  resolveCandidateContact,
} from '@/lib/firebase/candidateService';
import ConfirmModal from '@/components/ui/ConfirmModal';
import { logAuditEvent } from '@/lib/auditLogService';
import { toast } from 'sonner';

function parseTimestampMs(val: any): number {
  if (!val) return 0;
  if (typeof val === 'number') return Number.isFinite(val) ? val : 0;
  if (typeof val?.toDate === 'function') {
    const t = val.toDate().getTime();
    return Number.isFinite(t) ? t : 0;
  }
  if (typeof val?.seconds === 'number') return val.seconds * 1000;
  const parsed = new Date(val).getTime();
  return Number.isFinite(parsed) ? parsed : 0;
}

function getCandidateStageKind(cand: Candidate):
  | 'suspended'
  | 'approved'
  | 'rejected'
  | 'human-review'
  | 'interview'
  | 'assessment'
  | 'screening'
  | 'submitted'
  | 'started' {
  const lc = String(cand.lifecycleStatus || '').toLowerCase().trim();
  const appSt = String(cand.applicationStatus || '').toLowerCase().trim();
  const isSusp = lc === 'suspended' || appSt === 'suspended' || Boolean((cand as any).isSuspended);
  if (isSusp) return 'suspended';
  if (
    lc === 'probation' ||
    lc === 'verified' ||
    lc === 'approved' ||
    lc === 'full_time' ||
    appSt.includes('approv') ||
    appSt === 'full-time active'
  ) {
    return 'approved';
  }
  if (lc === 'rejected' || appSt.includes('reject') || appSt.includes('declin') || cand.isDisqualified) {
    return 'rejected';
  }
  if (lc === 'human-review' || appSt.includes('review')) return 'human-review';
  if (lc === 'interview' || appSt.includes('interview')) return 'interview';
  if (lc === 'assessment' || appSt.includes('assessment')) return 'assessment';
  if (lc === 'screening' || appSt.includes('screening')) return 'screening';
  if (lc === 'submitted' || appSt === 'submitted' || Boolean(cand.appliedAt)) return 'submitted';
  return 'started';
}

export default function AdminAIAgentApplications() {
  const [candidates, setCandidates] = useState<Candidate[]>([]);
  const [loading, setLoading] = useState(true);
  const [mounted, setMounted] = useState(false);

  // Filters
  const [search, setSearch] = useState('');
  const [stageFilter, setStageFilter] = useState<string>('all');
  const [campaignFilter, setCampaignFilter] = useState<string>('all');
  const [page, setPage] = useState(1);
  const pageSize = 10;

  // Notification toggles
  const [notifyEmail, setNotifyEmail] = useState(true);
  const [notifySms, setNotifySms] = useState(true);

  // Selection & Modals
  const [selectedIds, setSelectedIds] = useState<Set<string>>(new Set());
  const [selectedCand, setSelectedCand] = useState<Candidate | null>(null);
  const [viewingDoc, setViewingDoc] = useState<{ title: string; docUrl: string } | null>(null);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [suspendConfirm, setSuspendConfirm] = useState<{ cand: Candidate; suspend: boolean } | null>(null);
  const [suspendBusy, setSuspendBusy] = useState(false);
  const [deleteConfirm, setDeleteConfirm] = useState<{ ids: string[]; label: string } | null>(null);
  const [deleteBusy, setDeleteBusy] = useState(false);

  useEffect(() => {
    setMounted(true);
    const unsub = subscribeToCandidates(
      (aiList) => {
        const sorted = [...(aiList || [])].sort((a, b) => {
          const tA = parseTimestampMs(a.appliedAt || a.createdAt || a.discoveredDate);
          const tB = parseTimestampMs(b.appliedAt || b.createdAt || b.discoveredDate);
          return tB - tA;
        });
        setCandidates(sorted);
        setLoading(false);
      },
      () => {
        setCandidates([]);
        setLoading(false);
      },
      { scope: 'ai_only' }
    );
    return () => unsub();
  }, []);

  // Keep open modal synced if candidates updates
  useEffect(() => {
    if (!selectedCand) return;
    const latest = candidates.find((c) => c.id === selectedCand.id);
    if (latest) setSelectedCand(latest);
  }, [candidates, selectedCand]);

  const availableCampaigns = useMemo(() => {
    return Array.from(
      new Set(
        candidates
          .flatMap((c) => [c.source, c.campaignName, (c as any).campaign])
          .map((v) => String(v || '').trim())
          .filter(Boolean)
      )
    ).sort();
  }, [candidates]);

  const stageCounts = useMemo(() => {
    const counts = {
      started: 0,
      submitted: 0,
      screening: 0,
      assessment: 0,
      interview: 0,
      review: 0,
      approved: 0,
      rejected: 0,
      suspended: 0,
    };
    candidates.forEach((c) => {
      const k = getCandidateStageKind(c);
      if (k === 'started') counts.started++;
      else if (k === 'submitted') counts.submitted++;
      else if (k === 'screening') counts.screening++;
      else if (k === 'assessment') counts.assessment++;
      else if (k === 'interview') counts.interview++;
      else if (k === 'human-review') counts.review++;
      else if (k === 'approved') counts.approved++;
      else if (k === 'rejected') counts.rejected++;
      else if (k === 'suspended') counts.suspended++;
    });
    return counts;
  }, [candidates]);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return candidates.filter((c) => {
      if (q) {
        const hay = `${c.name} ${c.email || ''} ${c.phone || ''} ${c.location || ''} ${c.businessName || ''} ${c.id} ${c.source || ''} ${c.campaignName || ''}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      if (stageFilter !== 'all') {
        const k = getCandidateStageKind(c);
        if (k !== stageFilter) return false;
      }
      if (campaignFilter !== 'all') {
        const matchCamp =
          c.source === campaignFilter ||
          c.campaignName === campaignFilter ||
          (c as any).campaign === campaignFilter;
        if (!matchCamp) return false;
      }
      return true;
    });
  }, [candidates, search, stageFilter, campaignFilter]);

  useEffect(() => {
    setPage(1);
  }, [search, stageFilter, campaignFilter]);

  const totalPages = Math.max(1, Math.ceil(filtered.length / pageSize));
  const safePage = Math.min(page, totalPages);
  const paginated = filtered.slice((safePage - 1) * pageSize, safePage * pageSize);

  const handleDecision = async (
    cand: Candidate,
    decision: 'approved' | 'rejected',
    opts?: { notifyOnly?: boolean }
  ) => {
    const notifyOnly = Boolean(opts?.notifyOnly);
    if (notifyOnly && !notifyEmail && !notifySms) {
      toast.error('Please check at least Email or SMS notification first.');
      return;
    }
    setBusyId(cand.id);
    try {
      const contact = resolveCandidateContact(cand);
      const res = await fetch('/api/admin/applications/decision', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          id: cand.id,
          status: decision,
          sendEmail: notifyEmail,
          sendSms: notifySms,
          notifyOnly,
          name: cand.name,
          email: contact.email || cand.email || '',
          phone: contact.phone || cand.phone || cand.whatsapp || '',
          tokenNumber: (cand as any).tokenNumber || (cand as any).referenceId || cand.id.slice(-4),
        }),
      });
      const data = await res.json();
      if (!res.ok || !data?.success) {
        throw new Error(data?.error || 'Failed to update AI agent application');
      }

      if (!notifyOnly) {
        setCandidates((prev) =>
          prev.map((item) =>
            item.id === cand.id
              ? {
                  ...item,
                  lifecycleStatus: decision === 'approved' ? 'probation' : 'rejected',
                  applicationStatus: decision === 'approved' ? 'Approved & Onboarded' : 'Rejected',
                  isSuspended: false,
                }
              : item
          )
        );
      }

      const delivered: string[] = [];
      if (data.notifications?.email?.sent) delivered.push('Email sent');
      if (data.notifications?.sms?.sent) delivered.push('SMS sent');
      const notifyNote = delivered.length > 0 ? ` (${delivered.join(' & ')})` : '';

      if (notifyOnly) {
        if (delivered.length > 0) {
          toast.success(`Notification delivered${notifyNote}`);
        } else {
          toast.warning('No notification could be delivered (missing valid email/phone or unapproved SMS template).');
        }
      } else if (decision === 'approved') {
        toast.success(`${cand.name} approved & onboarded!${notifyNote}`);
      } else {
        toast.info(`${cand.name}'s application marked as Rejected.${notifyNote}`);
      }
    } catch (err: any) {
      toast.error(err?.message || 'Unable to process decision');
    } finally {
      setBusyId(null);
    }
  };

  const handleMoveStage = async (cand: Candidate, newLifecycle: string, newAppStatus: string) => {
    setBusyId(cand.id);
    try {
      await updateCandidateStatus(cand.id, {
        lifecycleStatus: newLifecycle,
        applicationStatus: newAppStatus,
        isSuspended: false,
      });
      setCandidates((prev) =>
        prev.map((c) =>
          c.id === cand.id
            ? { ...c, lifecycleStatus: newLifecycle, applicationStatus: newAppStatus }
            : c
        )
      );
      logAuditEvent({
        source: 'Admin Panel',
        module: 'AI Agent Applications',
        category: 'status',
        action: `AI_CANDIDATE_STAGE_${newAppStatus.toUpperCase().replace(/\s+/g, '_')}`,
        entity: `AI Applicant: ${cand.name}`,
        entityId: cand.id,
        previousValue: String(cand.applicationStatus || cand.lifecycleStatus || ''),
        newValue: `${newAppStatus} (${newLifecycle})`,
        details: `Moved AI Agent applicant ${cand.name} to "${newAppStatus}" from Admin Panel.`,
        severity: 'info',
      });
      toast.success(`${cand.name} moved to "${newAppStatus}"`);
    } catch (err: any) {
      toast.error(err?.message || 'Failed to update stage');
    } finally {
      setBusyId(null);
    }
  };

  const handleConfirmSuspendToggle = async () => {
    if (!suspendConfirm) return;
    const { cand, suspend } = suspendConfirm;
    setSuspendBusy(true);
    try {
      const res = await fetch('/api/admin/astrologers', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          action: suspend ? 'suspend' : 'unsuspend',
          astrologerId: cand.id,
          sendEmail: notifyEmail,
          sendSms: notifySms,
          ...(suspend ? { reason: 'Suspended by Admin from AI Agent Applications' } : {}),
        }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok && res.status !== 404) {
        throw new Error(data?.error || `Failed to ${suspend ? 'suspend' : 'restore'} astrologer`);
      }
      const nextLifecycle = suspend ? 'suspended' : 'probation';
      const nextAppStatus = suspend ? 'Suspended' : 'Approved';
      await updateCandidateStatus(cand.id, {
        lifecycleStatus: nextLifecycle,
        applicationStatus: nextAppStatus,
        isSuspended: suspend,
      });
      setCandidates((prev) =>
        prev.map((c) =>
          c.id === cand.id
            ? ({
                ...c,
                lifecycleStatus: nextLifecycle,
                applicationStatus: nextAppStatus,
                isSuspended: suspend,
              } as any)
            : c
        )
      );
      setSuspendConfirm(null);
      const sentParts: string[] = [];
      if (data?.emailNotification?.sent) sentParts.push(`Email (${data.emailNotification.recipient})`);
      if (data?.smsNotification?.sent) sentParts.push(`SMS (${data.smsNotification.recipient})`);
      const notifyNote = sentParts.length > 0 ? ` Sent: ${sentParts.join(' & ')}.` : '';
      toast.success(
        suspend
          ? `${cand.name} suspended & taken offline.${notifyNote}`
          : `${cand.name} restored to active access.${notifyNote}`
      );
    } catch (err: any) {
      toast.error(err?.message || 'Unable to update suspension status');
    } finally {
      setSuspendBusy(false);
    }
  };

  const handleConfirmDelete = async () => {
    if (!deleteConfirm || deleteConfirm.ids.length === 0) return;
    setDeleteBusy(true);
    const ids = deleteConfirm.ids;
    try {
      const res = await fetch('/api/admin/applications/delete', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ ids }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok || !data?.success) {
        throw new Error(data?.error || 'Failed to delete applications');
      }
      const idSet = new Set(ids);
      setCandidates((prev) => prev.filter((c) => !idSet.has(c.id)));
      setSelectedIds((prev) => {
        const next = new Set(prev);
        ids.forEach((x) => next.delete(x));
        return next;
      });
      if (selectedCand && idSet.has(selectedCand.id)) setSelectedCand(null);
      setDeleteConfirm(null);
      toast.success(
        ids.length === 1
          ? `Deleted ${deleteConfirm.label}.`
          : `Deleted ${ids.length} selected AI Agent applications.`
      );
    } catch (err: any) {
      toast.error(err?.message || 'Delete failed');
    } finally {
      setDeleteBusy(false);
    }
  };

  const handleExportCSV = () => {
    const headers = ['ID', 'Name', 'Phone', 'Email', 'Location', 'Source', 'Campaign', 'AI Score', 'Theory', 'Chart', 'Interview', 'Status', 'Applied On'];
    const esc = (v: any) => `"${String(v ?? '').replace(/"/g, '""')}"`;
    const rows = filtered.map((c) => {
      const contact = resolveCandidateContact(c);
      return [
        c.id,
        c.name,
        contact.phone || '',
        contact.email || '',
        c.location,
        c.source,
        c.campaignName || '',
        c.aiScore || 0,
        contact.theoryScore || 0,
        contact.chartCaseScore || 0,
        contact.aiInterviewScore || 0,
        c.applicationStatus || c.lifecycleStatus || '',
        c.discoveredDate || '',
      ]
        .map(esc)
        .join(',');
    });
    const csv = [headers.map(esc).join(','), ...rows].join('\n');
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `astroparihar_ai_agent_applications_${new Date().toISOString().slice(0, 10)}.csv`;
    a.click();
    URL.revokeObjectURL(url);
    toast.success(`Exported ${filtered.length} AI Agent applications`);
  };

  return (
    <div className="space-y-5">
      {/* Header Banner */}
      <div className="bg-card border border-border rounded-2xl p-5 flex flex-col lg:flex-row lg:items-center justify-between gap-4">
        <div className="flex items-start sm:items-center gap-3">
          <div className="w-11 h-11 rounded-xl bg-violet-500/15 border border-violet-500/30 flex items-center justify-center text-violet-500 shrink-0">
            <Bot size={22} />
          </div>
          <div>
            <h2 className="text-lg font-bold text-foreground flex items-center gap-2 flex-wrap">
              AI Agent Applications
              <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-violet-500/15 text-violet-500 border border-violet-500/30">
                {candidates.length} AI Pipeline Records
              </span>
            </h2>
            <p className="text-xs text-muted-foreground mt-0.5">
              All AI Discovery, Outreach &amp; Campaign astrologer applications — manage review, Approve (Probation), Reject, Suspend/Restore, Delete, and Email + SMS alerts directly from Admin Panel.
            </p>
          </div>
        </div>
        <button
          onClick={handleExportCSV}
          disabled={filtered.length === 0}
          className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-amber-500 text-slate-950 hover:bg-amber-400 disabled:opacity-50 text-xs font-bold self-start lg:self-auto"
        >
          <Download size={14} /> Export CSV ({filtered.length})
        </button>
      </div>

      {/* Pipeline Summary Cards */}
      <div className="grid grid-cols-3 sm:grid-cols-5 lg:grid-cols-9 gap-2">
        {[
          { id: 'started', label: 'Started', count: stageCounts.started, cls: 'bg-muted/60 text-foreground' },
          { id: 'submitted', label: 'Submitted', count: stageCounts.submitted, cls: 'bg-blue-500/15 text-blue-500' },
          { id: 'screening', label: 'Screening', count: stageCounts.screening, cls: 'bg-orange-500/15 text-orange-500' },
          { id: 'assessment', label: 'Assessment', count: stageCounts.assessment, cls: 'bg-violet-500/15 text-violet-500' },
          { id: 'interview', label: 'AI Interview', count: stageCounts.interview, cls: 'bg-teal-500/15 text-teal-500' },
          { id: 'human-review', label: 'Human Review', count: stageCounts.review, cls: 'bg-pink-500/15 text-pink-500' },
          { id: 'approved', label: 'Approved', count: stageCounts.approved, cls: 'bg-emerald-500/15 text-emerald-500' },
          { id: 'suspended', label: 'Suspended', count: stageCounts.suspended, cls: 'bg-amber-500/15 text-amber-500' },
          { id: 'rejected', label: 'Rejected', count: stageCounts.rejected, cls: 'bg-rose-500/15 text-rose-500' },
        ].map((st) => {
          const active = stageFilter === st.id;
          return (
            <button
              key={st.id}
              type="button"
              onClick={() => setStageFilter(active ? 'all' : st.id)}
              className={`rounded-xl p-2.5 text-center border transition-all ${st.cls} ${
                active ? 'border-amber-500 ring-2 ring-amber-500/30 scale-[1.02]' : 'border-border/60 hover:border-border'
              }`}
            >
              <div className="text-lg font-bold tabular-nums">{st.count}</div>
              <div className="text-[10px] font-semibold mt-0.5 leading-tight">{st.label}</div>
            </button>
          );
        })}
      </div>

      {/* Filters & Notification Channels Bar */}
      <div className="bg-card border border-border rounded-2xl p-4 flex flex-wrap items-center gap-2.5">
        <div className="relative flex-1 min-w-[200px]">
          <Search size={14} className="absolute left-3 top-1/2 -translate-y-1/2 text-muted-foreground" />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search AI applicants by name, phone, city, campaign..."
            className="w-full pl-9 pr-3 py-2 rounded-xl border border-border bg-background text-xs text-foreground focus:outline-none focus:border-amber-500"
          />
        </div>

        <select
          value={stageFilter}
          onChange={(e) => setStageFilter(e.target.value)}
          className="px-3 py-2 rounded-xl border border-border bg-background text-xs font-medium text-foreground focus:outline-none focus:border-amber-500"
        >
          <option value="all">All Stages ({candidates.length})</option>
          <option value="started">Started</option>
          <option value="submitted">Submitted</option>
          <option value="screening">Under Screening</option>
          <option value="assessment">Assessment</option>
          <option value="interview">AI Interview</option>
          <option value="human-review">Human Review</option>
          <option value="approved">Approved / Probation</option>
          <option value="suspended">Suspended</option>
          <option value="rejected">Rejected</option>
        </select>

        <select
          value={campaignFilter}
          onChange={(e) => setCampaignFilter(e.target.value)}
          className="px-3 py-2 rounded-xl border border-border bg-background text-xs font-medium text-foreground focus:outline-none focus:border-amber-500 max-w-[200px]"
        >
          <option value="all">All AI Sources &amp; Campaigns</option>
          {availableCampaigns.map((c) => (
            <option key={c} value={c}>
              {c}
            </option>
          ))}
        </select>

        <div className="flex items-center gap-3 px-3 py-1.5 rounded-xl bg-muted/50 border border-border text-xs">
          <span className="text-muted-foreground font-medium whitespace-nowrap">Notify on decision:</span>
          <label className="inline-flex items-center gap-1.5 cursor-pointer select-none font-semibold text-foreground">
            <input
              type="checkbox"
              checked={notifyEmail}
              onChange={(e) => setNotifyEmail(e.target.checked)}
              className="w-3.5 h-3.5 rounded accent-primary cursor-pointer"
            />
            <Mail size={12} className="text-primary" />
            <span>Email</span>
          </label>
          <label className="inline-flex items-center gap-1.5 cursor-pointer select-none font-semibold text-foreground">
            <input
              type="checkbox"
              checked={notifySms}
              onChange={(e) => setNotifySms(e.target.checked)}
              className="w-3.5 h-3.5 rounded accent-emerald-600 cursor-pointer"
            />
            <Smartphone size={12} className="text-emerald-500" />
            <span>SMS</span>
          </label>
        </div>
      </div>

      {/* Table Container */}
      <div className="bg-card border border-border rounded-2xl overflow-hidden shadow-xs">
        {selectedIds.size > 0 && (
          <div className="px-4 py-2.5 bg-rose-500/10 border-b border-rose-500/25 flex flex-wrap items-center justify-between gap-2 text-xs">
            <div className="flex items-center gap-3">
              <span className="font-bold text-rose-500">
                {selectedIds.size} application{selectedIds.size > 1 ? 's' : ''} selected
              </span>
              {filtered.length > paginated.length && selectedIds.size < filtered.length && (
                <button
                  type="button"
                  onClick={() => setSelectedIds(new Set(filtered.map((c) => c.id)))}
                  className="underline font-semibold text-amber-500 hover:opacity-80"
                >
                  Select all {filtered.length} filtered
                </button>
              )}
              <button
                type="button"
                onClick={() => setSelectedIds(new Set())}
                className="text-muted-foreground hover:text-foreground font-medium"
              >
                Clear selection
              </button>
            </div>
            <button
              type="button"
              onClick={() =>
                setDeleteConfirm({
                  ids: Array.from(selectedIds),
                  label: `${selectedIds.size} selected AI applications`,
                })
              }
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-rose-600 hover:bg-rose-700 text-white font-bold transition-colors"
            >
              <Trash2 size={13} /> Delete Selected ({selectedIds.size})
            </button>
          </div>
        )}

        <div className="overflow-x-auto">
          <table className="w-full table-auto text-xs">
            <thead>
              <tr className="border-b border-border bg-muted/30">
                <th className="px-2.5 py-2.5 w-9 text-center">
                  <input
                    type="checkbox"
                    checked={paginated.length > 0 && paginated.every((c) => selectedIds.has(c.id))}
                    onChange={() => {
                      const pageIds = paginated.map((c) => c.id);
                      const allChecked = pageIds.length > 0 && pageIds.every((id) => selectedIds.has(id));
                      setSelectedIds((prev) => {
                        const next = new Set(prev);
                        if (allChecked) pageIds.forEach((id) => next.delete(id));
                        else pageIds.forEach((id) => next.add(id));
                        return next;
                      });
                    }}
                    aria-label="Select all on page"
                    className="w-3.5 h-3.5 rounded accent-rose-600 cursor-pointer"
                  />
                </th>
                <th className="text-left px-3 py-2.5 text-[11px] font-semibold uppercase tracking-wide text-muted-foreground">
                  Applicant
                </th>
                <th className="text-left px-3 py-2.5 text-[11px] font-semibold uppercase tracking-wide text-muted-foreground">
                  Source &amp; Campaign
                </th>
                <th className="text-left px-3 py-2.5 text-[11px] font-semibold uppercase tracking-wide text-muted-foreground">
                  Contact
                </th>
                <th className="text-left px-3 py-2.5 text-[11px] font-semibold uppercase tracking-wide text-muted-foreground">
                  AI Scores (T / C / I)
                </th>
                <th className="text-left px-3 py-2.5 text-[11px] font-semibold uppercase tracking-wide text-muted-foreground">
                  Stage / Status
                </th>
                <th className="text-right px-3 py-2.5 text-[11px] font-semibold uppercase tracking-wide text-muted-foreground">
                  Actions
                </th>
              </tr>
            </thead>
            <tbody className="divide-y divide-border/70">
              {loading ? (
                <tr>
                  <td colSpan={7} className="px-4 py-12 text-center text-muted-foreground">
                    <div className="flex items-center justify-center gap-2">
                      <Loader2 size={18} className="animate-spin text-amber-500" />
                      Loading AI Agent applications...
                    </div>
                  </td>
                </tr>
              ) : paginated.length === 0 ? (
                <tr>
                  <td colSpan={7} className="px-4 py-12 text-center text-muted-foreground">
                    <UserCheck size={30} className="mx-auto opacity-30 mb-2" />
                    <p className="font-semibold text-foreground">No AI Agent applications found</p>
                    <p className="text-[11px] mt-0.5">Direct Web &amp; App applications are managed in Direct Applications.</p>
                  </td>
                </tr>
              ) : (
                paginated.map((cand) => {
                  const stageKind = getCandidateStageKind(cand);
                  const contact = resolveCandidateContact(cand);
                  const isBusy = busyId === cand.id;
                  const appId = `AP-2026-${cand.id.replace(/[^0-9]/g, '').padStart(4, '0').slice(-4) || '0101'}`;

                  return (
                    <tr
                      key={cand.id}
                      className={`hover:bg-muted/25 transition-colors ${
                        selectedIds.has(cand.id) ? 'bg-rose-500/[0.06]' : ''
                      }`}
                    >
                      <td className="px-2.5 py-3 text-center">
                        <input
                          type="checkbox"
                          checked={selectedIds.has(cand.id)}
                          onChange={() =>
                            setSelectedIds((prev) => {
                              const next = new Set(prev);
                              if (next.has(cand.id)) next.delete(cand.id);
                              else next.add(cand.id);
                              return next;
                            })
                          }
                          aria-label={`Select ${cand.name}`}
                          className="w-3.5 h-3.5 rounded accent-rose-600 cursor-pointer"
                        />
                      </td>

                      {/* Applicant */}
                      <td className="px-3 py-3">
                        <div className="font-bold text-foreground">{cand.name}</div>
                        <div className="text-[11px] text-muted-foreground flex items-center gap-1.5 mt-0.5">
                          <span className="font-mono">{appId}</span>
                          {cand.location && (
                            <>
                              <span>•</span>
                              <span className="truncate max-w-[130px]">{cand.location}</span>
                            </>
                          )}
                        </div>
                      </td>

                      {/* Source & Campaign */}
                      <td className="px-3 py-3">
                        <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-violet-500/15 text-violet-500 border border-violet-500/30 text-[10px] font-bold">
                          <Bot size={10} />
                          {cand.source || 'AI Discovery'}
                        </span>
                        {(cand.campaignName || (cand as any).campaign) && (
                          <div className="text-[10px] text-muted-foreground mt-1 truncate max-w-[170px]">
                            {cand.campaignName || (cand as any).campaign}
                          </div>
                        )}
                      </td>

                      {/* Contact */}
                      <td className="px-3 py-3">
                        <div className="text-[11px] font-mono text-foreground">
                          {contact.phone || cand.phone || '—'}
                        </div>
                        <div className="text-[11px] text-muted-foreground truncate max-w-[165px]">
                          {contact.email || cand.email || '—'}
                        </div>
                      </td>

                      {/* AI Scores */}
                      <td className="px-3 py-3 whitespace-nowrap">
                        <div className="flex items-center gap-1.5">
                          <span className="px-2 py-0.5 rounded-md bg-amber-500/15 text-amber-500 border border-amber-500/30 font-bold tabular-nums">
                            {cand.aiScore || 0}/100
                          </span>
                          <span className="text-[10px] text-muted-foreground tabular-nums">
                            T:{contact.theoryScore || 0} C:{contact.chartCaseScore || 0} I:{contact.aiInterviewScore || 0}
                          </span>
                        </div>
                      </td>

                      {/* Status */}
                      <td className="px-3 py-3 whitespace-nowrap">
                        {stageKind === 'suspended' ? (
                          <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-amber-500/15 text-amber-500 border border-amber-500/30">
                            Suspended
                          </span>
                        ) : stageKind === 'approved' ? (
                          <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-emerald-500/15 text-emerald-500 border border-emerald-500/30">
                            Approved (Probation)
                          </span>
                        ) : stageKind === 'rejected' ? (
                          <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-rose-500/15 text-rose-500 border border-rose-500/30">
                            Rejected
                          </span>
                        ) : (
                          <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-sky-500/15 text-sky-500 border border-sky-500/30">
                            {cand.applicationStatus || cand.lifecycleStatus || 'In Pipeline'}
                          </span>
                        )}
                      </td>

                      {/* Actions */}
                      <td className="px-3 py-3 text-right whitespace-nowrap">
                        <div className="inline-flex items-center gap-1.5">
                          <button
                            type="button"
                            onClick={() => setSelectedCand(cand)}
                            className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-[#C9952B] text-white font-bold text-[11px] hover:opacity-90"
                          >
                            <Eye size={12} /> View
                          </button>

                          {stageKind !== 'approved' && stageKind !== 'suspended' && (
                            <button
                              type="button"
                              disabled={isBusy}
                              onClick={() => handleDecision(cand, 'approved')}
                              className="p-1.5 rounded-lg bg-emerald-600/15 text-emerald-500 hover:bg-emerald-600 hover:text-white border border-emerald-500/30 disabled:opacity-40"
                              title="Approve for Probation & Notify (Email + SMS)"
                            >
                              <Check size={13} />
                            </button>
                          )}

                          {stageKind === 'approved' && (
                            <button
                              type="button"
                              disabled={isBusy}
                              onClick={() => setSuspendConfirm({ cand, suspend: true })}
                              className="p-1.5 rounded-lg bg-amber-500/15 text-amber-500 hover:bg-amber-600 hover:text-white border border-amber-500/30 disabled:opacity-40"
                              title="Suspend Astrologer"
                            >
                              <Ban size={13} />
                            </button>
                          )}

                          {stageKind === 'suspended' && (
                            <button
                              type="button"
                              disabled={isBusy}
                              onClick={() => setSuspendConfirm({ cand, suspend: false })}
                              className="p-1.5 rounded-lg bg-emerald-600/15 text-emerald-500 hover:bg-emerald-600 hover:text-white border border-emerald-500/30 disabled:opacity-40"
                              title="Restore Astrologer"
                            >
                              <ShieldCheck size={13} />
                            </button>
                          )}

                          <button
                            type="button"
                            onClick={() => setDeleteConfirm({ ids: [cand.id], label: cand.name })}
                            className="p-1.5 rounded-lg bg-rose-500/10 text-rose-500 hover:bg-rose-600 hover:text-white border border-rose-500/25"
                            title="Delete AI Application"
                          >
                            <Trash2 size={13} />
                          </button>
                        </div>
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>

        {/* Pagination */}
        <div className="px-4 py-3 border-t border-border bg-muted/20 flex flex-col sm:flex-row items-center justify-between gap-2 text-xs text-muted-foreground">
          <div>
            Showing{' '}
            <span className="font-bold text-foreground">
              {filtered.length === 0 ? 0 : (safePage - 1) * pageSize + 1}
            </span>
            –
            <span className="font-bold text-foreground">
              {Math.min(safePage * pageSize, filtered.length)}
            </span>{' '}
            of <span className="font-bold text-foreground">{filtered.length}</span> AI applications
          </div>
          <div className="flex items-center gap-1.5">
            <button
              onClick={() => setPage((p) => Math.max(1, p - 1))}
              disabled={safePage <= 1}
              className="px-2.5 py-1 rounded-lg border border-border bg-background text-foreground disabled:opacity-40 flex items-center gap-1"
            >
              <ChevronLeft size={13} /> Prev
            </button>
            <span className="px-2 font-mono font-semibold text-foreground">
              {safePage} / {totalPages}
            </span>
            <button
              onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
              disabled={safePage >= totalPages}
              className="px-2.5 py-1 rounded-lg border border-border bg-background text-foreground disabled:opacity-40 flex items-center gap-1"
            >
              Next <ChevronRight size={13} />
            </button>
          </div>
        </div>
      </div>

      {/* View Dossier Modal */}
      {mounted &&
        selectedCand &&
        createPortal(
          <div
            className="fixed inset-0 z-[9999] bg-black/70 backdrop-blur-xs flex items-center justify-center p-4"
            onClick={() => setSelectedCand(null)}
          >
            <div
              className="bg-card border border-border rounded-2xl w-full max-w-4xl max-h-[90vh] overflow-y-auto shadow-2xl p-6 space-y-5"
              onClick={(e) => e.stopPropagation()}
            >
              {(() => {
                const contact = resolveCandidateContact(selectedCand);
                const stageKind = getCandidateStageKind(selectedCand);
                const isBusy = busyId === selectedCand.id;
                const specs = Array.isArray(selectedCand.specialisations)
                  ? selectedCand.specialisations.join(', ')
                  : String(selectedCand.specialisations || 'Vedic Astrology');
                const aadhaarDoc = selectedCand.aadhaarDocument || selectedCand.applicationData?.aadhaarDocument || '';
                const panDoc = selectedCand.panDocument || selectedCand.applicationData?.panDocument || '';
                const otherDocs = selectedCand.otherDocuments || selectedCand.applicationData?.otherDocuments || [];

                return (
                  <>
                    <div className="flex items-start justify-between border-b border-border pb-4 gap-4">
                      <div>
                        <div className="flex items-center gap-2 flex-wrap">
                          <h3 className="text-xl font-bold text-foreground">{selectedCand.name}</h3>
                          <span className="px-2 py-0.5 rounded-full text-[11px] font-bold bg-violet-500/15 text-violet-500 border border-violet-500/30">
                            {selectedCand.source || 'AI Agent Pipeline'}
                          </span>
                        </div>
                        <div className="text-xs text-muted-foreground mt-1 flex flex-wrap items-center gap-3">
                          <span className="flex items-center gap-1">
                            <Phone size={11} /> {contact.phone || selectedCand.phone || 'No phone'}
                          </span>
                          <span className="flex items-center gap-1">
                            <Mail size={11} /> {contact.email || selectedCand.email || 'No email'}
                          </span>
                          <span className="flex items-center gap-1">
                            <MapPin size={11} /> {selectedCand.location || 'India'}
                          </span>
                          <Link
                            href={`/human-review-module?id=${encodeURIComponent(selectedCand.id)}`}
                            className="text-amber-500 font-semibold hover:underline flex items-center gap-1"
                          >
                            <ExternalLink size={11} /> Open 360° Committee Workspace
                          </Link>
                        </div>
                      </div>
                      <button
                        onClick={() => setSelectedCand(null)}
                        className="p-1.5 rounded-lg hover:bg-muted text-muted-foreground"
                      >
                        <X size={18} />
                      </button>
                    </div>

                    {/* Assessment & AI Scores */}
                    <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 text-xs">
                      <div className="p-3 rounded-xl bg-muted/30 border border-border">
                        <div className="text-muted-foreground">Overall AI Score</div>
                        <div className="text-lg font-bold text-amber-500 mt-0.5">{selectedCand.aiScore || 0} / 100</div>
                      </div>
                      <div className="p-3 rounded-xl bg-muted/30 border border-border">
                        <div className="text-muted-foreground">Theory Score</div>
                        <div className="text-lg font-bold text-foreground mt-0.5">{contact.theoryScore || 0}%</div>
                      </div>
                      <div className="p-3 rounded-xl bg-muted/30 border border-border">
                        <div className="text-muted-foreground">Chart Case Score</div>
                        <div className="text-lg font-bold text-foreground mt-0.5">{contact.chartCaseScore || 0}%</div>
                      </div>
                      <div className="p-3 rounded-xl bg-muted/30 border border-border">
                        <div className="text-muted-foreground">AI Interview Score</div>
                        <div className="text-lg font-bold text-foreground mt-0.5">{contact.aiInterviewScore || 0}%</div>
                      </div>
                    </div>

                    {/* Profile & Credentials */}
                    <div className="grid grid-cols-1 md:grid-cols-2 gap-4 text-xs">
                      <div className="p-4 rounded-xl bg-muted/25 border border-border space-y-2">
                        <div className="font-bold text-foreground">Profile &amp; Expertise</div>
                        <div><span className="text-muted-foreground">Experience:</span> <strong>{selectedCand.experience || '—'}</strong></div>
                        <div><span className="text-muted-foreground">Specialisations:</span> <strong>{specs}</strong></div>
                        {contact.strongestAreas && contact.strongestAreas.length > 0 && (
                          <div>
                            <span className="text-muted-foreground">Strongest Areas:</span>{' '}
                            <strong>{contact.strongestAreas.join(', ')}</strong>
                          </div>
                        )}
                        <div><span className="text-muted-foreground">Campaign:</span> <strong>{selectedCand.campaignName || 'Direct AI Funnel'}</strong></div>
                        <div><span className="text-muted-foreground">Proctor Violations:</span> <strong>{contact.tabViolations}</strong></div>
                        <p className="text-muted-foreground pt-1 leading-relaxed">{selectedCand.bio || contact.profileSummary}</p>
                      </div>

                      <div className="p-4 rounded-xl bg-muted/25 border border-border space-y-2.5">
                        <div className="font-bold text-foreground">KYC &amp; Uploaded Credentials</div>
                        <div className="flex flex-wrap gap-2">
                          {aadhaarDoc && (
                            <button
                              type="button"
                              onClick={() => setViewingDoc({ title: 'Aadhaar Document', docUrl: aadhaarDoc })}
                              className="px-3 py-1.5 rounded-lg border border-border bg-background hover:border-amber-500 text-xs font-semibold flex items-center gap-1"
                            >
                              <FileText size={13} className="text-amber-500" /> View Aadhaar
                            </button>
                          )}
                          {panDoc && (
                            <button
                              type="button"
                              onClick={() => setViewingDoc({ title: 'PAN Document', docUrl: panDoc })}
                              className="px-3 py-1.5 rounded-lg border border-border bg-background hover:border-amber-500 text-xs font-semibold flex items-center gap-1"
                            >
                              <FileText size={13} className="text-amber-500" /> View PAN
                            </button>
                          )}
                          {Array.isArray(otherDocs) &&
                            otherDocs.map((d: any, idx: number) => (
                              <button
                                key={d.id || idx}
                                type="button"
                                onClick={() => setViewingDoc({ title: d.title || d.fileName || 'Document', docUrl: d.document || d.fileUrl || '' })}
                                className="px-3 py-1.5 rounded-lg border border-border bg-background hover:border-amber-500 text-xs font-semibold flex items-center gap-1"
                              >
                                <FileText size={13} className="text-sky-500" /> {d.title || `Doc #${idx + 1}`}
                              </button>
                            ))}
                          {!aadhaarDoc && !panDoc && (!otherDocs || otherDocs.length === 0) && (
                            <span className="text-muted-foreground italic">No KYC files attached yet.</span>
                          )}
                        </div>
                        {contact.chartCaseAnalysis && (
                          <div className="pt-2 border-t border-border">
                            <div className="font-semibold text-foreground mb-1">Chart Case Analysis</div>
                            <p className="text-muted-foreground line-clamp-4">{contact.chartCaseAnalysis}</p>
                          </div>
                        )}
                      </div>
                    </div>

                    {/* Notification Toggles + Action Buttons */}
                    <div className="pt-4 border-t border-border space-y-3">
                      <div className="p-3 rounded-xl bg-muted/40 border border-border flex flex-wrap items-center justify-between gap-3 text-xs">
                        <span className="font-semibold text-foreground">Send Official Notification to Applicant:</span>
                        <div className="flex flex-wrap items-center gap-4">
                          <label className="inline-flex items-center gap-1.5 cursor-pointer font-medium text-foreground">
                            <input
                              type="checkbox"
                              checked={notifyEmail}
                              onChange={(e) => setNotifyEmail(e.target.checked)}
                              className="w-3.5 h-3.5 rounded accent-primary cursor-pointer"
                            />
                            <Mail size={13} className="text-primary" />
                            <span>Send Email ({contact.email || selectedCand.email || 'No email'})</span>
                          </label>
                          <label className="inline-flex items-center gap-1.5 cursor-pointer font-medium text-foreground">
                            <input
                              type="checkbox"
                              checked={notifySms}
                              onChange={(e) => setNotifySms(e.target.checked)}
                              className="w-3.5 h-3.5 rounded accent-emerald-600 cursor-pointer"
                            />
                            <Smartphone size={13} className="text-emerald-500" />
                            <span>Send SMS ({contact.phone || selectedCand.phone || 'No mobile'})</span>
                          </label>
                        </div>
                      </div>

                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <div className="flex flex-wrap items-center gap-2">
                          <button
                            type="button"
                            disabled={isBusy}
                            onClick={() => handleMoveStage(selectedCand, 'human-review', 'Human Review')}
                            className="px-3.5 py-2 rounded-xl border border-border bg-background hover:bg-muted text-xs font-semibold text-foreground disabled:opacity-50"
                          >
                            Move to Human Review
                          </button>
                          <button
                            type="button"
                            onClick={() => setDeleteConfirm({ ids: [selectedCand.id], label: selectedCand.name })}
                            className="px-3.5 py-2 rounded-xl border border-rose-500/40 text-rose-500 hover:bg-rose-500/10 text-xs font-bold flex items-center gap-1"
                          >
                            <Trash2 size={13} /> Delete
                          </button>
                        </div>

                        <div className="flex flex-wrap items-center gap-2">
                          {stageKind === 'approved' ? (
                            <>
                              {(notifyEmail || notifySms) && (
                                <button
                                  type="button"
                                  disabled={isBusy}
                                  onClick={() => handleDecision(selectedCand, 'approved', { notifyOnly: true })}
                                  className="px-4 py-2 rounded-xl bg-amber-500 text-slate-950 font-bold text-xs flex items-center gap-1.5 disabled:opacity-50"
                                >
                                  <Send size={13} /> Resend Approval Notice
                                </button>
                              )}
                              <button
                                type="button"
                                disabled={isBusy}
                                onClick={() => setSuspendConfirm({ cand: selectedCand, suspend: true })}
                                className="px-4 py-2 rounded-xl border border-rose-500/50 text-rose-500 hover:bg-rose-500/10 font-bold text-xs flex items-center gap-1.5"
                              >
                                <Ban size={13} /> Suspend
                              </button>
                            </>
                          ) : stageKind === 'suspended' ? (
                            <button
                              type="button"
                              disabled={isBusy}
                              onClick={() => setSuspendConfirm({ cand: selectedCand, suspend: false })}
                              className="px-4 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white font-bold text-xs flex items-center gap-1.5"
                            >
                              <ShieldCheck size={14} /> Unsuspend &amp; Restore
                            </button>
                          ) : (
                            <>
                              <button
                                type="button"
                                disabled={isBusy}
                                onClick={() => handleDecision(selectedCand, 'rejected')}
                                className="px-4 py-2 rounded-xl border border-rose-500/50 text-rose-500 hover:bg-rose-500/10 font-bold text-xs flex items-center gap-1.5 disabled:opacity-50"
                              >
                                <X size={14} /> Reject Application
                              </button>
                              <button
                                type="button"
                                disabled={isBusy}
                                onClick={() => handleDecision(selectedCand, 'approved')}
                                className="px-5 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white font-bold text-xs flex items-center gap-1.5 disabled:opacity-50"
                              >
                                {isBusy ? <Loader2 size={14} className="animate-spin" /> : <Check size={14} />}
                                Approve &amp; Onboard (Probation)
                              </button>
                            </>
                          )}
                        </div>
                      </div>
                    </div>
                  </>
                );
              })()}
            </div>
          </div>,
          document.body
        )}

      {/* Document Viewer Sub-Modal */}
      {mounted &&
        viewingDoc &&
        createPortal(
          <div
            className="fixed inset-0 z-[10000] bg-black/85 backdrop-blur-md flex items-center justify-center p-4"
            onClick={() => setViewingDoc(null)}
          >
            <div
              className="bg-card border border-border rounded-2xl p-5 max-w-2xl w-full max-h-[85vh] flex flex-col"
              onClick={(e) => e.stopPropagation()}
            >
              <div className="flex items-center justify-between pb-3 border-b border-border">
                <h4 className="font-bold text-sm text-foreground">{viewingDoc.title}</h4>
                <button
                  onClick={() => setViewingDoc(null)}
                  className="p-1 rounded-lg hover:bg-muted text-muted-foreground"
                >
                  <X size={18} />
                </button>
              </div>
              <div className="flex-1 overflow-auto flex items-center justify-center py-4">
                {viewingDoc.docUrl.startsWith('data:image') || viewingDoc.docUrl.startsWith('http') ? (
                  <img
                    src={viewingDoc.docUrl}
                    alt={viewingDoc.title}
                    className="max-h-[60vh] max-w-full rounded-lg object-contain"
                  />
                ) : (
                  <div className="text-center p-8 text-xs text-muted-foreground">
                    Document URL / preview unavailable.
                  </div>
                )}
              </div>
            </div>
          </div>,
          document.body
        )}

      {/* Suspend / Restore Confirmation */}
      <ConfirmModal
        isOpen={Boolean(suspendConfirm)}
        onClose={() => { if (!suspendBusy) setSuspendConfirm(null); }}
        onConfirm={handleConfirmSuspendToggle}
        confirmLoading={suspendBusy}
        variant={suspendConfirm?.suspend ? 'danger' : 'primary'}
        title={
          suspendConfirm?.suspend
            ? `Suspend ${suspendConfirm.cand.name}?`
            : `Restore ${suspendConfirm?.cand.name || 'Astrologer'}?`
        }
        description={
          suspendConfirm?.suspend
            ? 'Suspending will take this astrologer offline, block dashboard login, and send selected Email/SMS alerts.'
            : 'Restoring lifts suspension, re-enables dashboard access, and notifies the astrologer via selected Email/SMS alerts.'
        }
        confirmText={suspendConfirm?.suspend ? 'Yes, Suspend' : 'Restore Access'}
      />

      {/* Delete Confirmation */}
      <ConfirmModal
        isOpen={Boolean(deleteConfirm)}
        onClose={() => { if (!deleteBusy) setDeleteConfirm(null); }}
        onConfirm={handleConfirmDelete}
        confirmLoading={deleteBusy}
        variant="danger"
        title={
          deleteConfirm && deleteConfirm.ids.length > 1
            ? `Delete ${deleteConfirm.ids.length} Selected AI Applications?`
            : `Delete AI Application (${deleteConfirm?.label || ''})?`
        }
        description="This permanently removes the selected AI Agent application(s) from both Admin Panel and AI Agent Dashboard."
        confirmText="Yes, Delete"
      />
    </div>
  );
}
