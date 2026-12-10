'use client';

import React, { useState, useEffect } from 'react';
import Link from 'next/link';
import StatusBadge from '@/components/ui/StatusBadge';
import AIScoreBadge from '@/components/ui/AIScoreBadge';
import ConfirmModal from '@/components/ui/ConfirmModal';
import {
  Eye,
  UserCheck,
  MoreHorizontal,
  ChevronLeft,
  ChevronRight,
  CheckCircle2,
  XCircle,
  Clock,
  AlertCircle,
  Ban,
  ShieldCheck,
  Trash2,
} from 'lucide-react';
import { Candidate } from '@/lib/firebase/candidateService';

interface ApplicationTableProps {
  candidates: Candidate[];
  onUpdateStatus: (id: string, newLifecycle: string, newAppStatus: string) => Promise<void>;
  onSuspendToggle?: (cand: Candidate, suspend: boolean) => Promise<void>;
  onDeleteApplications?: (ids: string[]) => Promise<void>;
}

export default function ApplicationTable({
  candidates,
  onUpdateStatus,
  onSuspendToggle,
  onDeleteApplications,
}: ApplicationTableProps) {
  const [page, setPage] = useState(1);
  const [actionOpen, setActionOpen] = useState<string | null>(null);
  const [selectedIds, setSelectedIds] = useState<Set<string>>(new Set());
  const [confirmState, setConfirmState] = useState<{
    candidate?: Candidate;
    ids?: string[];
    action: 'suspend' | 'unsuspend' | 'reject' | 'delete' | 'bulk_delete';
  } | null>(null);
  const [confirmBusy, setConfirmBusy] = useState(false);

  const perPage = 8;
  const totalPages = Math.max(1, Math.ceil(candidates.length / perPage));
  const safePage = Math.min(page, totalPages);
  const paginated = candidates.slice((safePage - 1) * perPage, safePage * perPage);

  useEffect(() => {
    if (page > totalPages) setPage(totalPages);
  }, [page, totalPages]);

  const pageIds = paginated.map((c) => c.id);
  const allPageSelected = pageIds.length > 0 && pageIds.every((id) => selectedIds.has(id));

  const toggleSelectAllPage = () => {
    setSelectedIds((prev) => {
      const next = new Set(prev);
      if (allPageSelected) {
        pageIds.forEach((id) => next.delete(id));
      } else {
        pageIds.forEach((id) => next.add(id));
      }
      return next;
    });
  };

  const toggleSelectRow = (id: string) => {
    setSelectedIds((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  };

  const handleConfirmAction = async () => {
    if (!confirmState) return;
    setConfirmBusy(true);
    try {
      const { candidate, ids, action } = confirmState;
      if (action === 'delete' && candidate) {
        if (onDeleteApplications) {
          await onDeleteApplications([candidate.id]);
        }
        setSelectedIds((prev) => {
          const next = new Set(prev);
          next.delete(candidate.id);
          return next;
        });
      } else if (action === 'bulk_delete' && ids && ids.length > 0) {
        if (onDeleteApplications) {
          await onDeleteApplications(ids);
        }
        setSelectedIds((prev) => {
          const next = new Set(prev);
          ids.forEach((id) => next.delete(id));
          return next;
        });
      } else if (action === 'suspend' && candidate) {
        if (onSuspendToggle) {
          await onSuspendToggle(candidate, true);
        } else {
          await onUpdateStatus(candidate.id, 'suspended', 'Suspended');
        }
      } else if (action === 'unsuspend' && candidate) {
        if (onSuspendToggle) {
          await onSuspendToggle(candidate, false);
        } else {
          await onUpdateStatus(candidate.id, 'probation', 'Approved');
        }
      } else if (action === 'reject' && candidate) {
        await onUpdateStatus(candidate.id, 'rejected', 'Rejected');
      }
      setConfirmState(null);
    } finally {
      setConfirmBusy(false);
    }
  };

  const getDocStatus = (c: Candidate) => {
    if (c.lifecycleStatus === 'verified' || c.lifecycleStatus === 'probation') return 'Verified';
    if (c.lifecycleStatus === 'human-review' || c.applicationStatus === 'Submitted') return 'Verified';
    if (c.lifecycleStatus === 'screening') return 'Pending';
    return 'Pending';
  };

  const getDocStatusIcon = (status: string) => {
    if (status === 'Verified') return <CheckCircle2 size={13} className="text-green-600" />;
    if (status === 'Pending') return <Clock size={13} className="text-amber-600" />;
    if (status === 'Rejected') return <XCircle size={13} className="text-red-600" />;
    return <AlertCircle size={13} className="text-red-600" />;
  };

  const getInterviewStatus = (c: Candidate) => {
    if (c.lifecycleStatus === 'human-review' || c.lifecycleStatus === 'probation' || c.lifecycleStatus === 'verified') return 'Completed';
    if (c.lifecycleStatus === 'interview') return 'In Progress';
    if (c.lifecycleStatus === 'screening') return 'Pending';
    return 'Pending';
  };

  const interviewStatusColor = (status: string) => {
    if (status === 'Completed') return 'text-green-700 bg-green-100';
    if (status === 'In Progress') return 'text-blue-700 bg-blue-100';
    if (status === 'Pending') return 'text-amber-700 bg-amber-100';
    return 'text-muted-foreground bg-muted';
  };

  return (
    <div className="card-elevated overflow-hidden">
      {selectedIds.size > 0 && (
        <div className="px-4 py-2.5 bg-rose-50 dark:bg-rose-950/30 border-b border-rose-200 dark:border-rose-900/50 flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-3 text-xs">
            <span className="font-bold text-rose-700 dark:text-rose-300">
              {selectedIds.size} application{selectedIds.size > 1 ? 's' : ''} selected
            </span>
            {candidates.length > paginated.length && selectedIds.size < candidates.length && (
              <button
                type="button"
                onClick={() => setSelectedIds(new Set(candidates.map((c) => c.id)))}
                className="underline font-semibold text-primary hover:opacity-80"
              >
                Select all {candidates.length} filtered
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
              setConfirmState({
                ids: Array.from(selectedIds),
                action: 'bulk_delete',
              })
            }
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-rose-600 hover:bg-rose-700 text-white text-xs font-bold transition-colors shadow-xs"
          >
            <Trash2 size={13} />
            Delete Selected ({selectedIds.size})
          </button>
        </div>
      )}

      <div className="overflow-x-auto scrollbar-thin">
        <table className="w-full min-w-[1240px]">
          <thead>
            <tr>
              <th className="table-header-cell w-10 text-center">
                <input
                  type="checkbox"
                  checked={allPageSelected}
                  onChange={toggleSelectAllPage}
                  aria-label="Select all applications on page"
                  className="w-4 h-4 rounded border-border accent-rose-600 cursor-pointer"
                />
              </th>
              <th className="table-header-cell">Applicant</th>
              <th className="table-header-cell">App ID</th>
              <th className="table-header-cell">Source / Campaign</th>
              <th className="table-header-cell">Submitted</th>
              <th className="table-header-cell">Profile</th>
              <th className="table-header-cell text-center">Docs</th>
              <th className="table-header-cell text-center">Theory Score</th>
              <th className="table-header-cell text-center">Charts</th>
              <th className="table-header-cell">AI Interview</th>
              <th className="table-header-cell">AI Score</th>
              <th className="table-header-cell">Status</th>
              <th className="table-header-cell w-24 text-center">Actions</th>
            </tr>
          </thead>
          <tbody>
            {paginated.length === 0 ? (
              <tr>
                <td colSpan={13} className="py-12 text-center text-muted-foreground">
                  <UserCheck size={32} className="mx-auto text-muted-foreground/30 mb-2" />
                  <p className="font-semibold text-sm">No applications found</p>
                  <p className="text-xs">Candidates entering the application and onboarding funnel will appear here.</p>
                </td>
              </tr>
            ) : (
              paginated.map(cand => {
                const docStatus = getDocStatus(cand);
                const interviewStatus = getInterviewStatus(cand);
                const appId = `AP-2026-${cand.id.replace(/[^0-9]/g, '').padStart(4, '0').slice(-4) || '0101'}`;
                const profileCompletion = cand.lifecycleStatus === 'verified' ? 100 : cand.aiScore >= 80 ? 95 : 80;
                const rawLifecycle = String(cand.lifecycleStatus || '').toLowerCase().trim();
                const rawAppStatus = String(cand.applicationStatus || '').toLowerCase().trim();
                const isSuspended =
                  rawLifecycle === 'suspended' ||
                  rawAppStatus === 'suspended' ||
                  Boolean((cand as any).isSuspended);
                const isApproved =
                  !isSuspended &&
                  (rawLifecycle === 'probation' ||
                    rawLifecycle === 'verified' ||
                    rawLifecycle === 'approved' ||
                    rawLifecycle === 'full_time' ||
                    rawAppStatus === 'approved' ||
                    rawAppStatus === 'full-time active');
                const isRejected =
                  !isSuspended &&
                  !isApproved &&
                  (rawLifecycle === 'rejected' ||
                    rawAppStatus === 'rejected' ||
                    rawAppStatus === 'declined');
                const statusLabel = isSuspended
                  ? 'Suspended'
                  : cand.applicationStatus || (
                      rawLifecycle === 'human-review' ? 'Human Review' :
                      rawLifecycle === 'screening' ? 'Under Screening' :
                      isApproved ? 'Approved' :
                      isRejected ? 'Rejected' : 'Submitted'
                    );

                return (
                  <tr
                    key={cand.id}
                    className={`table-row group ${selectedIds.has(cand.id) ? 'bg-rose-50/60 dark:bg-rose-950/20' : ''}`}
                  >
                    {/* Checkbox */}
                    <td className="table-cell text-center">
                      <input
                        type="checkbox"
                        checked={selectedIds.has(cand.id)}
                        onChange={() => toggleSelectRow(cand.id)}
                        aria-label={`Select ${cand.name}`}
                        className="w-4 h-4 rounded border-border accent-rose-600 cursor-pointer"
                      />
                    </td>

                    {/* Applicant */}
                    <td className="table-cell">
                      <div className="flex items-center gap-2.5">
                        <div className="w-7 h-7 rounded-full terracotta-gradient flex items-center justify-center text-white text-xs font-bold flex-shrink-0">
                          {cand.name.split(' ').map(n => n[0]).slice(0, 2).join('')}
                        </div>
                        <div>
                          <p className="font-semibold text-sm text-foreground leading-none">{cand.name}</p>
                          <p className="text-xs text-muted-foreground mt-0.5">{cand.location}</p>
                        </div>
                      </div>
                    </td>

                    {/* App ID */}
                    <td className="table-cell">
                      <span className="text-xs font-mono text-muted-foreground bg-muted px-2 py-0.5 rounded">
                        {appId}
                      </span>
                    </td>

                    {/* Campaign / Source */}
                    <td className="table-cell">
                      <div className="flex flex-col gap-1.5 min-w-[140px] max-w-[220px]">
                        {/* Source Platform Badge */}
                        <div className="flex items-center gap-1.5 flex-wrap">
                          <span className={`inline-flex items-center gap-1 text-3xs font-semibold px-2 py-0.5 rounded-full border w-fit shadow-2xs ${
                            cand.source === 'Google Places'
                              ? 'bg-emerald-50 text-emerald-800 border-emerald-300 dark:bg-emerald-950/60 dark:text-emerald-200'
                              : cand.source === 'YouTube'
                              ? 'bg-red-50 text-red-800 border-red-300 dark:bg-red-950/60 dark:text-red-200'
                              : cand.source === 'LinkedIn'
                              ? 'bg-sky-50 text-sky-800 border-sky-300 dark:bg-sky-950/60 dark:text-sky-200'
                              : cand.source === 'Instagram'
                              ? 'bg-pink-50 text-pink-800 border-pink-300 dark:bg-pink-950/60 dark:text-pink-200'
                              : cand.source === 'Direct Intake'
                              ? 'bg-purple-50 text-purple-800 border-purple-300 dark:bg-purple-950/60 dark:text-purple-200'
                              : 'bg-stone-100 text-stone-800 border-stone-300 dark:bg-stone-800 dark:text-stone-200'
                          }`}>
                            <span className="opacity-60 text-4xs uppercase tracking-wider font-semibold">Src:</span>
                            {cand.source || 'Direct Intake'}
                          </span>
                        </div>

                        {/* Campaign Name */}
                        {(() => {
                          const camp = cand.campaignName || (cand as any).campaign || (cand as any).applicationData?.campaignName;
                          return camp ? (
                            <span 
                              className="inline-flex items-center gap-1 text-3xs font-semibold text-primary bg-primary/10 px-2 py-0.5 rounded border border-primary/20 truncate"
                              title={`Campaign: ${camp}`}
                            >
                              <span className="opacity-70 text-4xs uppercase tracking-wider font-semibold">Camp:</span>
                              🎯 {camp}
                            </span>
                          ) : (
                            <span className="text-3xs text-muted-foreground/75 flex items-center gap-1 pl-0.5">
                              <span className="opacity-60 text-4xs uppercase tracking-wider font-medium">Camp:</span>
                              <span className="italic">Direct Intake / None</span>
                            </span>
                          );
                        })()}
                      </div>
                    </td>

                    {/* Submitted */}
                    <td className="table-cell">
                      <span className="text-xs text-muted-foreground tabular-nums">
                        {cand.discoveredDate || 'Recent'}
                      </span>
                    </td>

                    {/* Profile completion */}
                    <td className="table-cell">
                      <div className="flex items-center gap-2">
                        <span className={`text-xs font-bold tabular-nums ${profileCompletion === 100 ? 'text-green-700' : 'text-amber-700'}`}>
                          {profileCompletion}%
                        </span>
                        <div className="progress-bar-track w-12">
                          <div
                            className="progress-bar-fill"
                            style={{ width: `${profileCompletion}%` }}
                          />
                        </div>
                      </div>
                    </td>

                    {/* Docs */}
                    <td className="table-cell text-center">
                      <div className="flex items-center justify-center gap-1">
                        {getDocStatusIcon(docStatus)}
                        <span className={`text-xs font-semibold ${
                          docStatus === 'Verified' ? 'text-green-700' :
                          docStatus === 'Pending' ? 'text-amber-700' : 'text-red-700'
                        }`}>
                          {docStatus}
                        </span>
                      </div>
                    </td>

                    {/* Theory Score */}
                    <td className="table-cell text-center">
                      <AIScoreBadge score={cand.theoryScore ?? cand.applicationData?.theoryScore ?? cand.aiScore} size="sm" />
                    </td>

                    {/* Chart cases */}
                    <td className="table-cell text-center">
                      <AIScoreBadge score={cand.chartCaseScore ?? cand.applicationData?.chartCaseScore ?? cand.aiScore} size="sm" />
                    </td>

                    {/* AI Interview */}
                    <td className="table-cell">
                      <span className={`text-xs font-semibold px-2 py-0.5 rounded-full ${interviewStatusColor(interviewStatus)}`}>
                        {interviewStatus}
                      </span>
                    </td>

                    {/* AI Score */}
                    <td className="table-cell">
                      <AIScoreBadge score={cand.aiScore} size="sm" />
                    </td>

                    {/* Status */}
                    <td className="table-cell">
                      <StatusBadge status={statusLabel} size="sm" />
                    </td>

                    {/* Actions */}
                    <td className="table-cell text-center">
                      <div className="flex items-center justify-center gap-1">
                        <Link
                          href={`/human-review-module?id=${cand.id}`}
                          className="btn-ghost p-1.5 text-primary hover:bg-primary/10 rounded"
                          title="Open Full 360° Review Workspace"
                        >
                          <Eye size={14} />
                        </Link>
                        <button
                          type="button"
                          onClick={() => setConfirmState({ candidate: cand, action: 'delete' })}
                          className="btn-ghost p-1.5 text-rose-600 hover:bg-rose-50 dark:hover:bg-rose-950/40 rounded"
                          title="Delete Application"
                        >
                          <Trash2 size={14} />
                        </button>
                        <div className="relative">
                          <button
                            onClick={() => setActionOpen(actionOpen === cand.id ? null : cand.id)}
                            className="btn-ghost p-1.5 text-muted-foreground hover:text-foreground rounded"
                          >
                            <MoreHorizontal size={14} />
                          </button>
                          {actionOpen === cand.id && (
                            <>
                              <div
                                className="fixed inset-0 z-10"
                                onClick={() => setActionOpen(null)}
                              />
                              <div className="absolute right-0 top-full mt-1 w-52 card-elevated z-20 py-1.5 shadow-xl animate-slide-up text-left">
                                <Link
                                  href={`/human-review-module?id=${cand.id}`}
                                  onClick={() => setActionOpen(null)}
                                  className="w-full text-left px-3 py-2 text-xs hover:bg-muted flex items-center gap-2 text-foreground font-medium"
                                >
                                  <Eye size={12} />
                                  Review 360° in Workspace
                                </Link>

                                {isSuspended ? (
                                  <button
                                    type="button"
                                    onClick={() => {
                                      setActionOpen(null);
                                      setConfirmState({ candidate: cand, action: 'unsuspend' });
                                    }}
                                    className="w-full text-left px-3 py-2 text-xs hover:bg-emerald-50 dark:hover:bg-emerald-950/40 flex items-center gap-2 text-emerald-700 dark:text-emerald-300 font-semibold"
                                  >
                                    <ShieldCheck size={12} />
                                    Unsuspend &amp; Restore
                                  </button>
                                ) : isApproved ? (
                                  <button
                                    type="button"
                                    onClick={() => {
                                      setActionOpen(null);
                                      setConfirmState({ candidate: cand, action: 'suspend' });
                                    }}
                                    className="w-full text-left px-3 py-2 text-xs hover:bg-rose-50 dark:hover:bg-rose-950/40 flex items-center gap-2 text-rose-700 dark:text-rose-400 font-semibold"
                                  >
                                    <Ban size={12} />
                                    Suspend Astrologer
                                  </button>
                                ) : isRejected ? (
                                  <button
                                    type="button"
                                    onClick={async () => {
                                      setActionOpen(null);
                                      await onUpdateStatus(cand.id, 'probation', 'Approved');
                                    }}
                                    className="w-full text-left px-3 py-2 text-xs hover:bg-green-50 dark:hover:bg-green-950/40 flex items-center gap-2 text-green-700 dark:text-green-300 font-semibold"
                                  >
                                    <CheckCircle2 size={12} />
                                    Approve for Probation
                                  </button>
                                ) : (
                                  <>
                                    <button
                                      type="button"
                                      onClick={async () => {
                                        setActionOpen(null);
                                        await onUpdateStatus(cand.id, 'probation', 'Approved');
                                      }}
                                      className="w-full text-left px-3 py-2 text-xs hover:bg-green-50 dark:hover:bg-green-950/40 flex items-center gap-2 text-green-700 dark:text-green-300 font-semibold"
                                    >
                                      <CheckCircle2 size={12} />
                                      Approve for Probation
                                    </button>
                                    <button
                                      type="button"
                                      onClick={() => {
                                        setActionOpen(null);
                                        setConfirmState({ candidate: cand, action: 'reject' });
                                      }}
                                      className="w-full text-left px-3 py-2 text-xs hover:bg-red-50 dark:hover:bg-red-950/40 flex items-center gap-2 text-red-700 dark:text-red-400 font-semibold"
                                    >
                                      <XCircle size={12} />
                                      Reject Application
                                    </button>
                                  </>
                                )}

                                <div className="my-1 border-t border-border/70" />
                                <button
                                  type="button"
                                  onClick={() => {
                                    setActionOpen(null);
                                    setConfirmState({ candidate: cand, action: 'delete' });
                                  }}
                                  className="w-full text-left px-3 py-2 text-xs hover:bg-rose-50 dark:hover:bg-rose-950/40 flex items-center gap-2 text-rose-700 dark:text-rose-400 font-semibold"
                                >
                                  <Trash2 size={12} />
                                  Delete Application
                                </button>
                              </div>
                            </>
                          )}
                        </div>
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
      <div className="px-5 py-4 border-t border-border flex items-center justify-between">
        <p className="text-xs text-muted-foreground">
          Showing <span className="font-semibold text-foreground">{candidates.length === 0 ? 0 : (page - 1) * perPage + 1}–{Math.min(page * perPage, candidates.length)}</span> of{' '}
          <span className="font-semibold text-foreground">{candidates.length}</span> applications
        </p>
        <div className="flex items-center gap-1.5">
          <button 
            onClick={() => setPage(p => Math.max(1, p - 1))} 
            disabled={page === 1} 
            className="btn-ghost p-1.5 disabled:opacity-40"
          >
            <ChevronLeft size={15} />
          </button>
          {Array.from({ length: totalPages }).map((_, i) => (
            <button
              key={`apppage-${i + 1}`}
              onClick={() => setPage(i + 1)}
              className={`w-7 h-7 rounded-md text-sm font-semibold transition-colors ${page === i + 1 ? 'bg-primary text-primary-foreground' : 'btn-ghost'}`}
            >
              {i + 1}
            </button>
          ))}
          <button 
            onClick={() => setPage(p => Math.min(totalPages, p + 1))} 
            disabled={safePage >= totalPages} 
            className="btn-ghost p-1.5 disabled:opacity-40"
          >
            <ChevronRight size={15} />
          </button>
        </div>
      </div>

      <ConfirmModal
        isOpen={Boolean(confirmState)}
        onClose={() => {
          if (!confirmBusy) setConfirmState(null);
        }}
        onConfirm={handleConfirmAction}
        confirmLoading={confirmBusy}
        variant={
          confirmState?.action === 'unsuspend'
            ? 'primary'
            : confirmState?.action === 'suspend' ||
              confirmState?.action === 'delete' ||
              confirmState?.action === 'bulk_delete'
            ? 'danger'
            : 'warning'
        }
        title={
          confirmState?.action === 'bulk_delete'
            ? `Delete ${confirmState.ids?.length || 0} Selected Applications?`
            : confirmState?.action === 'delete'
            ? `Delete Application for ${confirmState?.candidate?.name || 'Candidate'}?`
            : confirmState?.action === 'suspend'
            ? 'Suspend Astrologer?'
            : confirmState?.action === 'unsuspend'
            ? 'Restore Astrologer Access?'
            : 'Reject Application?'
        }
        description={
          confirmState?.action === 'bulk_delete'
            ? `Are you sure you want to permanently delete ${confirmState.ids?.length || 0} selected applications? This removes them from both the AI Agent Dashboard and Admin Onboarding.`
            : confirmState?.action === 'delete'
            ? `Are you sure you want to permanently delete ${confirmState?.candidate?.name || 'this candidate'}'s application? This action cannot be undone.`
            : confirmState?.action === 'suspend'
            ? `Are you sure you want to suspend ${confirmState?.candidate?.name || 'this astrologer'}? They will be taken offline immediately, hidden from the website & mobile app, and locked out of their Astrologer Dashboard.`
            : confirmState?.action === 'unsuspend'
            ? `Restore ${confirmState?.candidate?.name || 'this astrologer'} to active probation status and re-enable their Astrologer Portal & directory listing?`
            : `Are you sure you want to reject the application for ${confirmState?.candidate?.name || 'this candidate'}?`
        }
        confirmText={
          confirmState?.action === 'bulk_delete'
            ? `Yes, Delete (${confirmState.ids?.length || 0})`
            : confirmState?.action === 'delete'
            ? 'Yes, Delete'
            : confirmState?.action === 'suspend'
            ? 'Yes, Suspend'
            : confirmState?.action === 'unsuspend'
            ? 'Restore Access'
            : 'Yes, Reject'
        }
      />
    </div>
  );
}