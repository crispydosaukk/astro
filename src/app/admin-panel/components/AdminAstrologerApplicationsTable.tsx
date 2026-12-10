'use client';
import React, { useState, useEffect } from 'react';
import { createPortal } from 'react-dom';
import { motion, AnimatePresence } from 'framer-motion';
import {
  Search,
  Check,
  X,
  Eye,
  AlertTriangle,
  XCircle,
  FileText,
  ExternalLink,
  ShieldCheck,
  Phone,
  Mail,
  MapPin,
  Award,
  BookOpen,
  Smartphone,
  Globe,
  ChevronLeft,
  ChevronRight,
  Loader2,
  Send,
  Ban,
  Trash2,
} from 'lucide-react';
import ConfirmModal from '@/components/ui/ConfirmModal';
import { db } from '@/lib/firebase/config';
import { collection, getDocs } from 'firebase/firestore';
import { toast } from 'sonner';
import { classifyApplicationOrigin, isDirectApplicationRecord } from '@/lib/applicationChannel';

// Define comprehensive astrologer application type
export interface AstrologerApp {
  id: string;
  name: string;
  email: string;
  phone?: string;
  whatsapp?: string;
  dob?: string;
  city?: string;
  location?: string;
  gender?: string;
  languages?: string | string[];
  skills?: string | string[];
  specialisations?: string[];
  speciality?: string;
  strongestAreas?: string[] | string;
  strongestArea?: string;
  strongestConsultationArea?: string[] | string;
  experience?: string;
  qualification?: string;
  learningBackground?: string;
  learningSource?: string;
  bio?: string;
  about?: string;
  // KYC & Uploaded Documents
  aadhaarNumber?: string;
  aadhaarDocument?: string;
  aadhaarFileName?: string;
  panNumber?: string;
  panDocument?: string;
  panFileName?: string;
  otherDocuments?: Array<{
    id?: string;
    title?: string;
    category?: string;
    document?: string;
    fileUrl?: string;
    fileName?: string;
    fileSize?: string;
  }>;
  customFields?: Array<{
    fieldId?: string;
    sectionId?: string;
    sectionTitle?: string;
    label?: string;
    type?: string;
    value?: any;
    fileName?: string;
  }>;
  status: string;
  isSuspended?: boolean;
  isVerified?: boolean;
  isOnline?: boolean;
  tokenNumber?: string | number;
  platform?: string;
  submittedFrom?: string;
  source?: string;
  referenceId?: string;
  createdAt?: string;
  appliedAt?: string;
}

function parseTimestampMs(val: any): number {
  if (!val) return 0;
  if (typeof val === 'number') return Number.isFinite(val) ? val : 0;
  if (typeof val?.toDate === 'function') {
    const t = val.toDate().getTime();
    return Number.isFinite(t) ? t : 0;
  }
  if (typeof val?.seconds === 'number') {
    return val.seconds * 1000;
  }
  const parsed = new Date(val).getTime();
  return Number.isFinite(parsed) ? parsed : 0;
}

function toIsoStringOrEmpty(val: any): string {
  const ms = parseTimestampMs(val);
  return ms > 0 ? new Date(ms).toISOString() : '';
}

function resolveApplicationChannel(app: Partial<AstrologerApp> & Record<string, any>): {
  kind: 'app' | 'website' | 'other';
  label: string;
} {
  const origin = classifyApplicationOrigin(app);
  if (origin === 'direct_app') return { kind: 'app', label: 'Mobile App' };
  if (origin === 'direct_web') return { kind: 'website', label: 'Website' };
  return { kind: 'other', label: String(app.source || 'AI Agent').trim() };
}

function getAppStatusKind(
  rawStatus?: string,
  isSuspended?: boolean
): 'approved' | 'rejected' | 'suspended' | 'pending' {
  const st = String(rawStatus || '').toLowerCase().trim();
  if (isSuspended || st === 'suspended') return 'suspended';
  if (
    st === 'approved' ||
    st === 'active' ||
    st === 'onboarded' ||
    st === 'probation' ||
    st === 'full_time' ||
    st === 'full-time active' ||
    st === 'verified'
  ) {
    return 'approved';
  }
  if (st === 'rejected' || st === 'declined' || st === 'disqualified') return 'rejected';
  return 'pending';
}

function resolveStrongestAreas(app: Partial<AstrologerApp> & Record<string, any>): string[] {
  const raw =
    app.strongestAreas ??
    app.strongestConsultationArea ??
    app.strongestArea ??
    app.applicationData?.strongestAreas ??
    app.applicationData?.strongestConsultationArea ??
    app.applicationData?.strongestArea;
  if (Array.isArray(raw)) {
    return raw.map((v) => String(v || '').trim()).filter(Boolean);
  }
  if (typeof raw === 'string' && raw.trim()) {
    return raw.split(',').map((s) => s.trim()).filter(Boolean);
  }
  return [];
}

export default function AdminAstrologerApplicationsTable() {
  const [applications, setApplications] = useState<AstrologerApp[]>([]);
  const [loading, setLoading] = useState(true);
  const [mounted, setMounted] = useState(false);
  const [search, setSearch] = useState('');
  const [filterStatus, setFilterStatus] = useState('all');
  const [filterChannel, setFilterChannel] = useState('all');
  const [currentPage, setCurrentPage] = useState(1);
  const [pageSize, setPageSize] = useState(10);
  const [selectedApp, setSelectedApp] = useState<AstrologerApp | null>(null);
  const [viewingDoc, setViewingDoc] = useState<{ title: string; docUrl: string } | null>(null);
  const [notifyEmail, setNotifyEmail] = useState(true);
  const [notifySms, setNotifySms] = useState(true);
  const [updatingId, setUpdatingId] = useState<string | null>(null);
  const [suspendConfirm, setSuspendConfirm] = useState<{ app: AstrologerApp; suspend: boolean } | null>(null);
  const [suspendBusy, setSuspendBusy] = useState(false);
  const [selectedIds, setSelectedIds] = useState<Set<string>>(new Set());
  const [deleteConfirm, setDeleteConfirm] = useState<{ ids: string[]; label: string } | null>(null);
  const [deleteBusy, setDeleteBusy] = useState(false);

  useEffect(() => {
    setMounted(true);
    fetchApplications();
  }, []);

  const fetchApplications = async () => {
    try {
      setLoading(true);
      const appsMap = new Map<string, AstrologerApp>();

      // 1. Fetch from 'astrologers' collection
      try {
        const snapAst = await getDocs(collection(db, 'astrologers'));
        snapAst.forEach((docSnap) => {
          const d = docSnap.data();
          appsMap.set(docSnap.id, { id: docSnap.id, ...d } as AstrologerApp);
        });
      } catch (e) {
        console.warn('Error fetching astrologers:', e);
      }

      // 2. Fetch from 'candidates' collection and merge so no request is missed
      const isGenericName = (val: any): boolean => {
        const s = String(val || '').trim().toLowerCase();
        return !s || ['verified astrologer', 'astrologer', 'astrologer candidate', 'unknown astrologer', 'acharya'].includes(s);
      };
      const pickRealName = (...vals: any[]): string => {
        for (const v of vals) {
          if (!isGenericName(v)) return String(v).trim();
        }
        return 'Astrologer Candidate';
      };

      try {
        const snapCand = await getDocs(collection(db, 'candidates'));
        snapCand.forEach((docSnap) => {
          const d = docSnap.data();
          const existing = appsMap.get(docSnap.id) || ({} as any);
          appsMap.set(docSnap.id, {
            ...d,
            ...existing,
            id: docSnap.id,
            name: pickRealName(
              existing.name,
              d.name,
              d.fullName,
              d.applicationData?.name,
              d.applicationData?.fullName
            ),
            email: existing.email || d.email || '',
            phone: existing.phone || d.phone || d.whatsapp || '',
            whatsapp: existing.whatsapp || d.whatsapp || existing.phone || d.phone || '',
            city: existing.city || existing.location || d.location || d.city || 'India',
            skills: existing.skills || existing.speciality || d.specialisations || 'Vedic Astrology',
            strongestAreas: resolveStrongestAreas({ ...d, ...existing }),
            experience: existing.experience || d.experience || '5+ Years',
            qualification: existing.qualification || d.learningBackground || d.courseDetails || '',
            bio: existing.bio || existing.about || d.bio || '',
            status: (existing.status || d.lifecycleStatus || d.applicationStatus || 'pending').toLowerCase(),
            isSuspended: Boolean(
              existing.isSuspended ||
              d.isSuspended ||
              String(existing.status || d.lifecycleStatus || d.applicationStatus || '').toLowerCase() === 'suspended'
            ),
            aadhaarNumber: existing.aadhaarNumber || d.aadhaarNumber || d.applicationData?.aadhaarNumber || '',
            aadhaarDocument: existing.aadhaarDocument || d.aadhaarDocument || d.applicationData?.aadhaarDocument || '',
            aadhaarFileName: existing.aadhaarFileName || d.aadhaarFileName || 'Aadhaar_Document',
            panNumber: existing.panNumber || d.panNumber || d.applicationData?.panNumber || '',
            panDocument: existing.panDocument || d.panDocument || d.applicationData?.panDocument || '',
            panFileName: existing.panFileName || d.panFileName || 'PAN_Document',
            otherDocuments: existing.otherDocuments || d.otherDocuments || d.applicationData?.otherDocuments || [],
            customFields: existing.customFields || d.customFields || d.applicationData?.customFields || [],
            tokenNumber: existing.tokenNumber || d.tokenNumber || d.referenceId || String(docSnap.id).slice(-4),
            platform: existing.platform || d.platform || '',
            submittedFrom: existing.submittedFrom || d.submittedFrom || '',
            source: existing.source || d.source || '',
            referenceId: existing.referenceId || d.referenceId || '',
            appliedAt:
              toIsoStringOrEmpty(d.appliedAt) ||
              toIsoStringOrEmpty(existing.appliedAt) ||
              toIsoStringOrEmpty(d.submittedAt),
            createdAt:
              toIsoStringOrEmpty(d.appliedAt) ||
              toIsoStringOrEmpty(existing.appliedAt) ||
              toIsoStringOrEmpty(d.submittedAt) ||
              toIsoStringOrEmpty(d.createdAt) ||
              toIsoStringOrEmpty(existing.createdAt),
          } as AstrologerApp);
        });
      } catch (e) {
        console.warn('Error fetching candidates:', e);
      }

      const list = Array.from(appsMap.values())
        .filter((item) => {
          // Keep ONLY Website & Mobile App Direct Applications in Admin Panel.
          // Exclude AI Agent discovery/outreach records so AI Agent Dashboard stays isolated.
          if (isDirectApplicationRecord(item)) return true;
          const hasAppSubmission = Boolean(
            (item as any).appliedAt ||
              (item as any).submittedAt ||
              (item as any).aadhaarDocument ||
              (item as any).panDocument ||
              (item as any).referenceId
          );
          const srcLower = String(item.source || '').toLowerCase().trim();
          const hasCampaign = Boolean((item as any).campaignName || (item as any).campaign);
          return !hasCampaign && !srcLower && hasAppSubmission;
        })
        .map((item) => {
          const bestIso =
            toIsoStringOrEmpty(item.appliedAt) ||
            toIsoStringOrEmpty((item as any).submittedAt) ||
            toIsoStringOrEmpty(item.createdAt);
          return {
            ...item,
            appliedAt: toIsoStringOrEmpty(item.appliedAt) || toIsoStringOrEmpty((item as any).submittedAt),
            createdAt: bestIso,
          };
        })
        .sort((a, b) => {
          const tA = parseTimestampMs(a.appliedAt || a.createdAt);
          const tB = parseTimestampMs(b.appliedAt || b.createdAt);
          return tB - tA;
        });

      setApplications(list);
    } catch (error) {
      console.error('Error fetching applications:', error);
      toast.error('Failed to load applications');
    } finally {
      setLoading(false);
    }
  };

  const handleStatusChange = async (
    id: string,
    newStatus: 'approved' | 'rejected',
    opts?: { notifyOnly?: boolean }
  ) => {
    const notifyOnly = Boolean(opts?.notifyOnly);
    if (notifyOnly && !notifyEmail && !notifySms) {
      toast.error('Please select at least Email or SMS notification first.');
      return;
    }

    try {
      setUpdatingId(id);
      const isApproved = newStatus === 'approved';
      const targetApp =
        (selectedApp && selectedApp.id === id ? selectedApp : applications.find((a) => a.id === id)) || null;

      const res = await fetch('/api/admin/applications/decision', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          id,
          status: newStatus,
          sendEmail: notifyEmail,
          sendSms: notifySms,
          notifyOnly,
          name: targetApp?.name,
          email: targetApp?.email,
          phone: targetApp?.phone,
          tokenNumber: targetApp?.tokenNumber,
        }),
      });

      const data = await res.json();
      if (!res.ok || !data?.success) {
        throw new Error(data?.error || 'Failed to process status decision');
      }

      if (!notifyOnly) {
        setApplications((prev) =>
          prev.map((a) =>
            a.id === id ? { ...a, status: newStatus, isVerified: isApproved, isOnline: false } : a
          )
        );
        if (selectedApp && selectedApp.id === id) {
          setSelectedApp({ ...selectedApp, status: newStatus, isVerified: isApproved, isOnline: false });
        }
      }

      const emailRes = data.notifications?.email;
      const smsRes = data.notifications?.sms;
      const deliveredParts: string[] = [];
      const failedParts: string[] = [];

      if (emailRes?.requested) {
        if (emailRes.sent) deliveredParts.push('Email sent');
        else failedParts.push(`Email skipped (${emailRes.skippedReason || emailRes.error || 'failed'})`);
      }
      if (smsRes?.requested) {
        if (smsRes.sent) deliveredParts.push('SMS sent');
        else failedParts.push(`SMS skipped (${smsRes.skippedReason || smsRes.error || 'failed'})`);
      }

      const notifySummary = deliveredParts.length > 0 ? ` (${deliveredParts.join(' & ')})` : '';
      if (notifyOnly) {
        if (deliveredParts.length > 0) {
          toast.success(`Notification delivered${notifySummary}`);
        }
      } else if (isApproved) {
        toast.success(`Astrologer Approved & Onboarded!${notifySummary}`);
      } else {
        toast.info(`Astrologer Application Rejected.${notifySummary}`);
      }

      if (failedParts.length > 0) {
        toast.warning(failedParts.join(' • '));
      }
    } catch (error: any) {
      console.error(`Error updating status to ${newStatus}:`, error);
      toast.error(error?.message || 'Failed to update status');
    } finally {
      setUpdatingId(null);
    }
  };

  const handleConfirmSuspendToggle = async () => {
    if (!suspendConfirm) return;
    const { app, suspend } = suspendConfirm;
    setSuspendBusy(true);
    try {
      const res = await fetch('/api/admin/astrologers', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          action: suspend ? 'suspend' : 'unsuspend',
          astrologerId: app.id,
          sendEmail: notifyEmail,
          sendSms: notifySms,
          ...(suspend ? { reason: 'Suspended by admin via Onboarding Requests' } : {}),
        }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok || !data?.success) {
        throw new Error(data?.error || `Failed to ${suspend ? 'suspend' : 'restore'} astrologer`);
      }

      const nextStatus = data?.astrologer?.status || (suspend ? 'suspended' : 'approved');
      const resolvedName =
        data?.astrologer?.name && data.astrologer.name !== 'Unknown Astrologer'
          ? data.astrologer.name
          : app.name;
      setApplications((prev) =>
        prev.map((a) =>
          a.id === app.id
            ? {
                ...a,
                name: resolvedName,
                status: nextStatus,
                isSuspended: suspend,
                isVerified: !suspend,
                isOnline: false,
              }
            : a
        )
      );
      if (selectedApp && selectedApp.id === app.id) {
        setSelectedApp({
          ...selectedApp,
          name: resolvedName,
          status: nextStatus,
          isSuspended: suspend,
          isVerified: !suspend,
          isOnline: false,
        });
      }
      setSuspendConfirm(null);
      const sentChannels: string[] = [];
      if (data?.emailNotification?.sent) sentChannels.push(`Email (${data.emailNotification.recipient})`);
      if (data?.smsNotification?.sent) sentChannels.push(`SMS (${data.smsNotification.recipient})`);
      const notifyNote = sentChannels.length > 0 ? ` Sent: ${sentChannels.join(' & ')}.` : '';
      toast.success(
        suspend
          ? `${resolvedName} has been suspended and taken offline.${notifyNote}`
          : `${resolvedName}'s access has been restored.${notifyNote}`
      );
    } catch (error: any) {
      console.error('Error toggling astrologer suspension:', error);
      toast.error(error?.message || 'Failed to update suspension status');
    } finally {
      setSuspendBusy(false);
    }
  };

  const handleConfirmDelete = async () => {
    if (!deleteConfirm || deleteConfirm.ids.length === 0) return;
    const idsToDelete = deleteConfirm.ids;
    setDeleteBusy(true);
    try {
      const res = await fetch('/api/admin/applications/delete', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ ids: idsToDelete }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok || !data?.success) {
        throw new Error(data?.error || 'Failed to delete application(s)');
      }

      const idSet = new Set(idsToDelete);
      setApplications((prev) => prev.filter((a) => !idSet.has(a.id)));
      setSelectedIds((prev) => {
        const next = new Set(prev);
        idsToDelete.forEach((id) => next.delete(id));
        return next;
      });
      if (selectedApp && idSet.has(selectedApp.id)) {
        setSelectedApp(null);
      }
      setDeleteConfirm(null);
      toast.success(
        idsToDelete.length === 1
          ? `Deleted application (${deleteConfirm.label}).`
          : `Deleted ${idsToDelete.length} selected applications.`
      );
    } catch (error: any) {
      console.error('Error deleting applications:', error);
      toast.error(error?.message || 'Failed to delete application(s)');
    } finally {
      setDeleteBusy(false);
    }
  };

  const filtered = applications.filter((a) => {
    const sTerm = search.toLowerCase();
    const matchSearch =
      (a.name && a.name.toLowerCase().includes(sTerm)) ||
      (a.email && a.email.toLowerCase().includes(sTerm)) ||
      (a.phone && a.phone.includes(sTerm)) ||
      (a.city && a.city.toLowerCase().includes(sTerm)) ||
      String(a.tokenNumber).includes(sTerm);

    const statusKind = getAppStatusKind(a.status, a.isSuspended);
    const isPending = statusKind === 'pending';
    const isApproved = statusKind === 'approved';
    const isRejected = statusKind === 'rejected';
    const isSuspended = statusKind === 'suspended';

    const channel = resolveApplicationChannel(a);
    const matchesChannel =
      filterChannel === 'all' ||
      (filterChannel === 'app' && channel.kind === 'app') ||
      (filterChannel === 'website' && channel.kind === 'website');

    if (filterStatus === 'all') return matchSearch && matchesChannel;
    if (filterStatus === 'pending') return matchSearch && matchesChannel && isPending;
    if (filterStatus === 'approved') return matchSearch && matchesChannel && isApproved;
    if (filterStatus === 'suspended') return matchSearch && matchesChannel && isSuspended;
    if (filterStatus === 'declined' || filterStatus === 'rejected') return matchSearch && matchesChannel && isRejected;
    return matchSearch && matchesChannel;
  });

  const pendingCount = applications.filter((a) => {
    const st = String(a.status || '').toLowerCase();
    return st === 'pending' || st === 'under_review' || st === 'under review';
  }).length;

  const totalPages = Math.max(1, Math.ceil(filtered.length / pageSize));
  const safePage = Math.min(Math.max(1, currentPage), totalPages);
  const startIdx = (safePage - 1) * pageSize;
  const paginatedApplications = filtered.slice(startIdx, startIdx + pageSize);

  return (
    <div className="glass-card-light dark:glass-card rounded-2xl border border-border overflow-hidden relative">
      <div className="p-4 border-b border-border flex flex-wrap items-center gap-2.5">
        <h2 className="text-base font-bold text-foreground flex-1 min-w-[180px]">Direct Applications (Website &amp; Mobile App)</h2>
        <div className="flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-amber-500/10 border border-amber-500/20">
          <AlertTriangle size={13} className="text-amber-400" />
          <span className="text-xs font-semibold text-amber-400">
            {pendingCount} pending review
          </span>
        </div>
        <div className="relative">
          <Search
            size={14}
            className="absolute left-3 top-1/2 -translate-y-1/2 text-muted-foreground"
          />
          <input
            type="text"
            placeholder="Search name, phone, city..."
            value={search}
            onChange={(e) => {
              setSearch(e.target.value);
              setCurrentPage(1);
            }}
            className="pl-9 pr-3 py-1.5 rounded-xl bg-muted border border-border text-xs sm:text-sm outline-none focus:border-ring w-48 sm:w-52"
          />
        </div>
        <div className="flex items-center gap-3 px-3 py-1.5 rounded-xl bg-muted border border-border text-xs">
          <span className="text-muted-foreground font-medium whitespace-nowrap">Notify on decision:</span>
          <label className="inline-flex items-center gap-1.5 cursor-pointer select-none font-semibold text-foreground">
            <input
              type="checkbox"
              checked={notifyEmail}
              onChange={(e) => setNotifyEmail(e.target.checked)}
              className="w-3.5 h-3.5 rounded border-border accent-primary cursor-pointer"
            />
            <Mail size={12} className="text-primary" />
            <span>Email</span>
          </label>
          <label className="inline-flex items-center gap-1.5 cursor-pointer select-none font-semibold text-foreground">
            <input
              type="checkbox"
              checked={notifySms}
              onChange={(e) => setNotifySms(e.target.checked)}
              className="w-3.5 h-3.5 rounded border-border accent-emerald-600 cursor-pointer"
            />
            <Smartphone size={12} className="text-emerald-500" />
            <span>SMS</span>
          </label>
        </div>
        <select
          value={filterChannel}
          onChange={(e) => {
            setFilterChannel(e.target.value);
            setCurrentPage(1);
          }}
          className="px-2.5 py-1.5 rounded-xl bg-muted border border-border text-xs sm:text-sm outline-none"
        >
          <option value="all">All Sources (App &amp; Web)</option>
          <option value="app">Mobile App</option>
          <option value="website">Website</option>
        </select>
        <select
          value={filterStatus}
          onChange={(e) => {
            setFilterStatus(e.target.value);
            setCurrentPage(1);
          }}
          className="px-2.5 py-1.5 rounded-xl bg-muted border border-border text-xs sm:text-sm outline-none"
        >
          <option value="all">All Status</option>
          <option value="pending">Pending</option>
          <option value="approved">Approved & Onboarded</option>
          <option value="suspended">Suspended</option>
          <option value="rejected">Rejected</option>
        </select>
      </div>

      <div className="overflow-x-auto">
        {selectedIds.size > 0 && (
          <div className="px-4 py-2.5 bg-red-500/10 border-b border-red-500/25 flex flex-wrap items-center justify-between gap-2 text-xs">
            <div className="flex items-center gap-3">
              <span className="font-bold text-red-400">
                {selectedIds.size} application{selectedIds.size > 1 ? 's' : ''} selected
              </span>
              {filtered.length > paginatedApplications.length && selectedIds.size < filtered.length && (
                <button
                  type="button"
                  onClick={() => setSelectedIds(new Set(filtered.map((a) => a.id)))}
                  className="underline font-semibold text-primary hover:opacity-80"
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
                  label: `${selectedIds.size} selected application${selectedIds.size > 1 ? 's' : ''}`,
                })
              }
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-red-600 hover:bg-red-700 text-white font-bold transition-colors shadow-xs"
            >
              <Trash2 size={13} /> Delete Selected ({selectedIds.size})
            </button>
          </div>
        )}
        <table className="w-full table-auto text-xs">
          <thead>
            <tr className="border-b border-border bg-muted/30">
              <th className="px-2.5 py-2.5 w-9 text-center">
                <input
                  type="checkbox"
                  checked={
                    paginatedApplications.length > 0 &&
                    paginatedApplications.every((a) => selectedIds.has(a.id))
                  }
                  onChange={() => {
                    const pageIds = paginatedApplications.map((a) => a.id);
                    const allChecked =
                      pageIds.length > 0 && pageIds.every((id) => selectedIds.has(id));
                    setSelectedIds((prev) => {
                      const next = new Set(prev);
                      if (allChecked) pageIds.forEach((id) => next.delete(id));
                      else pageIds.forEach((id) => next.add(id));
                      return next;
                    });
                  }}
                  aria-label="Select all applications on page"
                  className="w-3.5 h-3.5 rounded border-border accent-red-600 cursor-pointer"
                />
              </th>
              {[
                { label: 'Token / ID', cls: 'w-[74px]' },
                { label: 'Candidate', cls: '' },
                { label: 'Source', cls: 'w-[96px]' },
                { label: 'Contact', cls: '' },
                { label: 'Specialisations', cls: '' },
                { label: 'City', cls: 'w-[96px]' },
                { label: 'Applied On', cls: 'w-[96px]' },
                { label: 'Status', cls: 'w-[86px]' },
                { label: 'Actions', cls: '' },
              ].map((h) => (
                <th
                  key={`ast-app-th-${h.label}`}
                  className={`text-left px-2.5 py-2.5 text-[11px] font-semibold text-muted-foreground uppercase tracking-wide whitespace-nowrap ${h.cls}`}
                >
                  {h.label}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {loading ? (
              <tr>
                <td colSpan={10} className="px-4 py-8 text-center text-muted-foreground">
                  Loading applications...
                </td>
              </tr>
            ) : filtered.length === 0 ? (
              <tr>
                <td colSpan={10} className="px-4 py-8 text-center text-muted-foreground">
                  No astrologer applications found.
                </td>
              </tr>
            ) : (
              paginatedApplications.map((ast, i) => {
                const statusKind = getAppStatusKind(ast.status, ast.isSuspended);
                const isPending = statusKind === 'pending';
                const isApproved = statusKind === 'approved';
                const isSuspended = statusKind === 'suspended';
                const channel = resolveApplicationChannel(ast);
                const appliedMs = parseTimestampMs(ast.appliedAt || ast.createdAt);
                const appliedDateStr =
                  appliedMs > 0
                    ? new Date(appliedMs).toLocaleDateString(undefined, {
                        month: 'short',
                        day: 'numeric',
                        year: 'numeric',
                      })
                    : '—';
                const appliedTimeStr =
                  appliedMs > 0
                    ? new Date(appliedMs).toLocaleTimeString(undefined, {
                        hour: '2-digit',
                        minute: '2-digit',
                      })
                    : '';

                return (
                  <motion.tr
                    key={ast.id}
                    initial={{ opacity: 0 }}
                    animate={{ opacity: 1 }}
                    transition={{ delay: i * 0.02 }}
                    className={`border-b border-border/50 hover:bg-muted/30 transition-colors group ${
                      selectedIds.has(ast.id)
                        ? 'bg-red-500/10'
                        : isPending
                        ? 'bg-amber-500/5'
                        : ''
                    }`}
                  >
                    <td className="px-2.5 py-3 text-center">
                      <input
                        type="checkbox"
                        checked={selectedIds.has(ast.id)}
                        onChange={() => {
                          setSelectedIds((prev) => {
                            const next = new Set(prev);
                            if (next.has(ast.id)) next.delete(ast.id);
                            else next.add(ast.id);
                            return next;
                          });
                        }}
                        aria-label={`Select ${ast.name}`}
                        className="w-3.5 h-3.5 rounded border-border accent-red-600 cursor-pointer"
                      />
                    </td>
                    <td className="px-2.5 py-3 font-mono font-semibold text-foreground whitespace-nowrap">
                      #{ast.tokenNumber || ast.id.slice(-5)}
                    </td>
                    <td className="px-2.5 py-3 max-w-[140px]">
                      <div className="font-bold text-foreground leading-tight line-clamp-2 break-words">
                        {ast.name}
                      </div>
                      <div className="text-[11px] text-muted-foreground flex items-center gap-1 mt-0.5 truncate">
                        <Award size={10} className="text-amber-500 shrink-0" />
                        <span className="truncate">{ast.experience || 'Vedic Practice'}</span>
                      </div>
                    </td>
                    <td className="px-2.5 py-3 whitespace-nowrap">
                      <span
                        className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[11px] font-semibold ${
                          channel.kind === 'app'
                            ? 'bg-indigo-500/15 text-indigo-400 border border-indigo-500/30'
                            : channel.kind === 'website'
                            ? 'bg-sky-500/15 text-sky-400 border border-sky-500/30'
                            : 'bg-muted text-muted-foreground border border-border'
                        }`}
                      >
                        {channel.kind === 'app' ? <Smartphone size={10} /> : <Globe size={10} />}
                        {channel.label}
                      </span>
                    </td>
                    <td className="px-2.5 py-3 max-w-[155px]">
                      <div className="text-[11px] space-y-0.5">
                        <div className="font-medium text-foreground flex items-center gap-1 whitespace-nowrap">
                          <Phone size={10} className="text-emerald-500 shrink-0" />
                          <span className="truncate max-w-[130px]">{ast.phone || 'No phone'}</span>
                        </div>
                        <div className="text-muted-foreground flex items-center gap-1">
                          <Mail size={10} className="shrink-0" />
                          <span className="truncate max-w-[130px]">{ast.email || 'No email'}</span>
                        </div>
                      </div>
                    </td>
                    <td className="px-2.5 py-3 text-muted-foreground max-w-[155px]">
                      <div className="line-clamp-2 leading-tight text-[11.5px] text-foreground/90">
                        {Array.isArray(ast.skills) ? ast.skills.join(', ') : (ast.skills || 'Vedic Jyotish')}
                      </div>
                      {resolveStrongestAreas(ast).length > 0 && (
                        <div className="text-[10.5px] text-primary font-medium truncate mt-0.5">
                          Areas: {resolveStrongestAreas(ast).join(', ')}
                        </div>
                      )}
                    </td>
                    <td className="px-2.5 py-3 text-foreground max-w-[96px]">
                      <div className="flex items-start gap-1 text-[11.5px] leading-tight break-words">
                        <MapPin size={11} className="text-primary shrink-0 mt-0.5" />
                        <span className="line-clamp-2">{ast.city || ast.location || 'India'}</span>
                      </div>
                    </td>
                    <td className="px-2.5 py-3 text-muted-foreground text-[11px] leading-tight whitespace-nowrap">
                      <div>{appliedDateStr}</div>
                      {appliedTimeStr ? (
                        <div className="text-[10px] opacity-80 mt-0.5">{appliedTimeStr}</div>
                      ) : null}
                    </td>
                    <td className="px-2.5 py-3 whitespace-nowrap">
                      <span
                        className={`px-2 py-0.5 rounded-full text-[11px] font-semibold ${
                          isApproved
                            ? 'bg-green-500/15 text-green-400 border border-green-500/30'
                            : isPending
                            ? 'bg-amber-500/15 text-amber-400 border border-amber-500/30'
                            : isSuspended
                            ? 'bg-orange-500/15 text-orange-400 border border-orange-500/30'
                            : 'bg-red-500/15 text-red-400 border border-red-500/30'
                        }`}
                      >
                        {isApproved ? 'Approved' : isPending ? 'Pending' : isSuspended ? 'Suspended' : 'Rejected'}
                      </span>
                    </td>
                    <td className="px-2.5 py-3">
                      <div className="flex flex-wrap items-center gap-1">
                        <button
                          onClick={() => setSelectedApp(ast)}
                          className="px-2 py-1 rounded-lg bg-accent text-accent-foreground hover:bg-accent/90 transition-all text-[11px] font-semibold inline-flex items-center gap-1 whitespace-nowrap"
                          title="View Full Application & Documents"
                        >
                          <Eye size={11} /> View
                        </button>
                        {isPending && (
                          <>
                            <button
                              disabled={updatingId === ast.id}
                              onClick={() => handleStatusChange(ast.id, 'approved')}
                              className="px-2 py-1 rounded-lg bg-emerald-600/20 hover:bg-emerald-600/30 text-emerald-500 border border-emerald-500/30 transition-all inline-flex items-center gap-1 text-[11px] font-bold whitespace-nowrap disabled:opacity-50"
                              title="Accept & Onboard Astrologer"
                            >
                              {updatingId === ast.id ? <Loader2 size={11} className="animate-spin" /> : <Check size={11} />} Accept
                            </button>
                            <button
                              disabled={updatingId === ast.id}
                              onClick={() => handleStatusChange(ast.id, 'rejected')}
                              className="px-2 py-1 rounded-lg bg-red-600/20 hover:bg-red-600/30 text-red-500 border border-red-500/30 transition-all inline-flex items-center gap-1 text-[11px] font-bold whitespace-nowrap disabled:opacity-50"
                              title="Reject Application"
                            >
                              <X size={11} /> Reject
                            </button>
                          </>
                        )}
                        {isApproved && (
                          <button
                            disabled={updatingId === ast.id}
                            onClick={() => setSuspendConfirm({ app: ast, suspend: true })}
                            className="px-2 py-1 rounded-lg bg-red-600/15 hover:bg-red-600/25 text-red-400 border border-red-500/30 transition-all inline-flex items-center gap-1 text-[11px] font-bold whitespace-nowrap disabled:opacity-50"
                            title="Suspend Astrologer"
                          >
                            <Ban size={11} /> Suspend
                          </button>
                        )}
                        {isSuspended && (
                          <button
                            disabled={updatingId === ast.id}
                            onClick={() => setSuspendConfirm({ app: ast, suspend: false })}
                            className="px-2 py-1 rounded-lg bg-emerald-600/15 hover:bg-emerald-600/25 text-emerald-400 border border-emerald-500/30 transition-all inline-flex items-center gap-1 text-[11px] font-bold whitespace-nowrap disabled:opacity-50"
                            title="Unsuspend & Restore Astrologer"
                          >
                            <ShieldCheck size={11} /> Restore
                          </button>
                        )}
                        <button
                          type="button"
                          onClick={() =>
                            setDeleteConfirm({
                              ids: [ast.id],
                              label: ast.name || `#${ast.tokenNumber || ast.id.slice(-5)}`,
                            })
                          }
                          className="px-2 py-1 rounded-lg bg-red-500/10 hover:bg-red-500/20 text-red-400 border border-red-500/25 transition-all inline-flex items-center gap-1 text-[11px] font-bold whitespace-nowrap"
                          title="Delete Application"
                        >
                          <Trash2 size={11} /> Delete
                        </button>
                      </div>
                    </td>
                  </motion.tr>
                );
              })
            )}
          </tbody>
        </table>
      </div>

      {/* Pagination Footer */}
      {!loading && filtered.length > 0 && (
        <div className="px-4 py-3 border-t border-border bg-muted/20 flex flex-wrap items-center justify-between gap-3 text-xs">
          <div className="flex items-center gap-3 text-muted-foreground">
            <span>
              Showing <strong className="text-foreground">{startIdx + 1}</strong>–
              <strong className="text-foreground">
                {Math.min(startIdx + pageSize, filtered.length)}
              </strong>{' '}
              of <strong className="text-foreground">{filtered.length}</strong> applications
            </span>
            <label className="inline-flex items-center gap-1.5">
              <span>Per page:</span>
              <select
                value={pageSize}
                onChange={(e) => {
                  setPageSize(Number(e.target.value) || 10);
                  setCurrentPage(1);
                }}
                className="px-2 py-1 rounded-lg bg-background border border-border text-foreground font-semibold outline-none"
              >
                <option value={10}>10</option>
                <option value={20}>20</option>
                <option value={50}>50</option>
              </select>
            </label>
          </div>

          <div className="flex items-center gap-1.5">
            <button
              type="button"
              disabled={safePage <= 1}
              onClick={() => setCurrentPage((p) => Math.max(1, p - 1))}
              className="px-2.5 py-1.5 rounded-lg border border-border bg-background hover:bg-muted text-foreground font-semibold inline-flex items-center gap-1 disabled:opacity-40 disabled:cursor-not-allowed cursor-pointer"
            >
              <ChevronLeft size={13} /> Prev
            </button>

            {Array.from({ length: totalPages }, (_, idx) => idx + 1)
              .filter(
                (p) =>
                  p === 1 ||
                  p === totalPages ||
                  Math.abs(p - safePage) <= 1
              )
              .reduce<Array<number | 'ellipsis'>>((acc, p, idx, arr) => {
                if (idx > 0 && p - arr[idx - 1] > 1) {
                  acc.push('ellipsis');
                }
                acc.push(p);
                return acc;
              }, [])
              .map((item, idx) =>
                item === 'ellipsis' ? (
                  <span key={`el-${idx}`} className="px-1.5 text-muted-foreground">
                    ...
                  </span>
                ) : (
                  <button
                    key={`page-${item}`}
                    type="button"
                    onClick={() => setCurrentPage(item)}
                    className={`min-w-[30px] px-2 py-1 rounded-lg font-bold border transition-colors cursor-pointer ${
                      safePage === item
                        ? 'bg-[#713B32] text-white border-[#713B32]'
                        : 'bg-background text-foreground border-border hover:bg-muted'
                    }`}
                  >
                    {item}
                  </button>
                )
              )}

            <button
              type="button"
              disabled={safePage >= totalPages}
              onClick={() => setCurrentPage((p) => Math.min(totalPages, p + 1))}
              className="px-2.5 py-1.5 rounded-lg border border-border bg-background hover:bg-muted text-foreground font-semibold inline-flex items-center gap-1 disabled:opacity-40 disabled:cursor-not-allowed cursor-pointer"
            >
              Next <ChevronRight size={13} />
            </button>
          </div>
        </div>
      )}

      {/* Modal for full candidate details + document viewer */}
      {mounted &&
        createPortal(
          <AnimatePresence>
            {selectedApp && (
              <motion.div
                initial={{ opacity: 0 }}
                animate={{ opacity: 1 }}
                exit={{ opacity: 0 }}
                onClick={() => setSelectedApp(null)}
                className="fixed inset-0 z-[100] flex items-center justify-center p-4 bg-black/70 backdrop-blur-sm"
              >
                <motion.div
                  initial={{ scale: 0.95, opacity: 0, y: 20 }}
                  animate={{ scale: 1, opacity: 1, y: 0 }}
                  exit={{ scale: 0.95, opacity: 0, y: 20 }}
                  onClick={(e) => e.stopPropagation()}
                  className="bg-card border border-border p-6 rounded-3xl shadow-2xl w-full max-w-3xl max-h-[92vh] overflow-y-auto relative"
                >
                  <button
                    onClick={() => setSelectedApp(null)}
                    className="absolute top-4 right-4 p-2 rounded-full hover:bg-muted text-muted-foreground hover:text-foreground transition-all"
                  >
                    <XCircle size={24} />
                  </button>

                  {/* Header */}
                  <div className="flex items-center gap-4 mb-6 pb-6 border-b border-border">
                    <div className="w-16 h-16 rounded-full gold-gradient-bg flex items-center justify-center text-white text-2xl font-bold shadow-md">
                      {selectedApp.name?.charAt(0).toUpperCase()}
                    </div>
                    <div>
                      <h3 className="text-2xl font-bold text-foreground">{selectedApp.name}</h3>
                      <p className="text-sm text-muted-foreground flex items-center flex-wrap gap-2 mt-1">
                        <span className="font-mono bg-muted px-2 py-0.5 rounded-md text-foreground font-semibold">
                          Token: #{selectedApp.tokenNumber || selectedApp.id.slice(-5)}
                        </span>
                        <span>•</span>
                        <span className="flex items-center gap-1 font-semibold text-foreground">
                          <Phone size={12} className="text-emerald-500" />
                          {selectedApp.phone}
                        </span>
                        <span>•</span>
                        <span className="flex items-center gap-1">
                          <Mail size={12} />
                          {selectedApp.email}
                        </span>
                      </p>
                    </div>
                    <div className="ml-auto pr-10 flex items-center gap-2 shrink-0">
                      {(() => {
                        const modalChannel = resolveApplicationChannel(selectedApp);
                        return (
                          <span
                            className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-xs font-semibold ${
                              modalChannel.kind === 'app'
                                ? 'bg-indigo-500/15 text-indigo-400 border border-indigo-500/30'
                                : modalChannel.kind === 'website'
                                ? 'bg-sky-500/15 text-sky-400 border border-sky-500/30'
                                : 'bg-muted text-muted-foreground border border-border'
                            }`}
                          >
                            {modalChannel.kind === 'app' ? <Smartphone size={12} /> : <Globe size={12} />}
                            {modalChannel.label}
                          </span>
                        );
                      })()}
                      <span
                        className={`px-3 py-1.5 rounded-full text-xs font-bold uppercase tracking-wider ${
                          selectedApp.status === 'approved'
                            ? 'bg-green-500/20 text-green-400 border border-green-500/30'
                            : selectedApp.status === 'pending' || selectedApp.status === 'under_review'
                            ? 'bg-amber-500/20 text-amber-400 border border-amber-500/30'
                            : 'bg-red-500/20 text-red-400 border border-red-500/30'
                        }`}
                      >
                        {selectedApp.status}
                      </span>
                    </div>
                  </div>

                  <div className="space-y-6">
                    {/* Section 1: Candidate Bio & Credentials */}
                    <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                      <div className="p-4 bg-muted/30 rounded-2xl border border-border space-y-2">
                        <h4 className="text-xs font-bold uppercase tracking-wider text-primary flex items-center gap-1.5 border-b border-border/60 pb-2">
                          <BookOpen size={13} /> Astrological Experience & Practice
                        </h4>
                        <div className="text-xs space-y-1.5 pt-1">
                          <p>
                            <span className="text-muted-foreground font-medium">Experience:</span>{' '}
                            <span className="font-bold text-foreground">{selectedApp.experience || 'Not specified'}</span>
                          </p>
                          <p>
                            <span className="text-muted-foreground font-medium">Specialisations:</span>{' '}
                            <span className="font-bold text-foreground">
                              {Array.isArray(selectedApp.skills)
                                ? selectedApp.skills.join(', ')
                                : Array.isArray(selectedApp.specialisations)
                                ? selectedApp.specialisations.join(', ')
                                : (selectedApp.skills || 'Vedic Astrology')}
                            </span>
                          </p>
                          <div>
                            <span className="text-muted-foreground font-medium">Strongest Consultation Area(s) (Ashtadigbandhana):</span>
                            {resolveStrongestAreas(selectedApp).length > 0 ? (
                              <div className="flex flex-wrap gap-1.5 mt-1">
                                {resolveStrongestAreas(selectedApp).map((area, idx) => (
                                  <span
                                    key={`sel-area-${idx}`}
                                    className="text-[11px] font-bold bg-primary/10 text-primary px-2 py-0.5 rounded-full border border-primary/20"
                                  >
                                    {area}
                                  </span>
                                ))}
                              </div>
                            ) : (
                              <span className="font-bold text-foreground ml-1">Not specified</span>
                            )}
                          </div>
                          <p>
                            <span className="text-muted-foreground font-medium">Languages:</span>{' '}
                            <span className="font-bold text-foreground">
                              {Array.isArray(selectedApp.languages) ? selectedApp.languages.join(', ') : selectedApp.languages || 'Hindi, English'}
                            </span>
                          </p>
                          <p>
                            <span className="text-muted-foreground font-medium">Location / City:</span>{' '}
                            <span className="font-bold text-foreground">{selectedApp.city || selectedApp.location || 'India'}</span>
                          </p>
                        </div>
                      </div>

                      <div className="p-4 bg-muted/30 rounded-2xl border border-border space-y-2">
                        <h4 className="text-xs font-bold uppercase tracking-wider text-primary flex items-center gap-1.5 border-b border-border/60 pb-2">
                          <Award size={13} /> Guru Lineage & Qualification
                        </h4>
                        <div className="text-xs space-y-1.5 pt-1">
                          <p>
                            <span className="text-muted-foreground font-medium">Lineage / Gurukul:</span>{' '}
                            <span className="font-bold text-foreground">
                              {selectedApp.qualification || selectedApp.learningBackground || selectedApp.learningSource || 'Traditional Lineage'}
                            </span>
                          </p>
                          {selectedApp.bio && (
                            <div className="mt-2 pt-2 border-t border-border/60">
                              <span className="text-muted-foreground font-medium block mb-1">About / Consultation Bio:</span>
                              <p className="text-foreground leading-relaxed italic bg-card/60 p-2.5 rounded-xl border border-border/60">
                                "{selectedApp.bio}"
                              </p>
                            </div>
                          )}
                        </div>
                      </div>
                    </div>

                    {/* Section 2: Uploaded Images & Verification Documents */}
                    <div className="p-4 bg-primary/5 rounded-2xl border border-primary/20 space-y-3">
                      <div className="flex items-center justify-between">
                        <h4 className="text-xs font-bold uppercase tracking-wider text-primary flex items-center gap-1.5">
                          <ShieldCheck size={14} /> Uploaded KYC & Identity Documents
                        </h4>
                        <span className="text-2xs font-semibold px-2 py-0.5 rounded-full bg-primary/10 text-primary">
                          Click to View Images / Files
                        </span>
                      </div>

                      <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 gap-3 pt-1">
                        {/* 1. Aadhaar Card Card */}
                        <div className="p-3 bg-card rounded-xl border border-border flex flex-col justify-between space-y-2 shadow-2xs">
                          <div>
                            <div className="flex items-center justify-between">
                              <span className="text-2xs font-bold uppercase tracking-wider text-muted-foreground">
                                Aadhaar Card
                              </span>
                              {selectedApp.aadhaarDocument ? (
                                <span className="text-2xs bg-emerald-500/15 text-emerald-500 font-bold px-1.5 py-0.2 rounded">
                                  ✓ Attached
                                </span>
                              ) : (
                                <span className="text-2xs bg-muted text-muted-foreground font-medium px-1.5 py-0.2 rounded">
                                  Not Uploaded
                                </span>
                              )}
                            </div>
                            <p className="text-xs font-bold text-foreground mt-1">
                              {selectedApp.aadhaarNumber ? `No: ${selectedApp.aadhaarNumber}` : 'Number provided'}
                            </p>
                            <p className="text-2xs text-muted-foreground truncate">
                              {selectedApp.aadhaarFileName || 'Aadhaar_Document'}
                            </p>
                          </div>

                          {selectedApp.aadhaarDocument ? (
                            <button
                              onClick={() =>
                                setViewingDoc({
                                  title: `Aadhaar Card - ${selectedApp.name}`,
                                  docUrl: selectedApp.aadhaarDocument!,
                                })
                              }
                              className="w-full py-1.5 px-2.5 rounded-lg bg-primary/10 hover:bg-primary/20 text-primary text-xs font-bold flex items-center justify-center gap-1 transition-all"
                            >
                              <Eye size={12} /> View Document Image
                            </button>
                          ) : (
                            <span className="text-2xs text-muted-foreground text-center italic py-1">No file preview</span>
                          )}
                        </div>

                        {/* 2. PAN Card */}
                        <div className="p-3 bg-card rounded-xl border border-border flex flex-col justify-between space-y-2 shadow-2xs">
                          <div>
                            <div className="flex items-center justify-between">
                              <span className="text-2xs font-bold uppercase tracking-wider text-muted-foreground">
                                PAN Card
                              </span>
                              {selectedApp.panDocument ? (
                                <span className="text-2xs bg-emerald-500/15 text-emerald-500 font-bold px-1.5 py-0.2 rounded">
                                  ✓ Attached
                                </span>
                              ) : (
                                <span className="text-2xs bg-muted text-muted-foreground font-medium px-1.5 py-0.2 rounded">
                                  Not Uploaded
                                </span>
                              )}
                            </div>
                            <p className="text-xs font-bold text-foreground mt-1">
                              {selectedApp.panNumber ? `PAN: ${selectedApp.panNumber}` : 'Number provided'}
                            </p>
                            <p className="text-2xs text-muted-foreground truncate">
                              {selectedApp.panFileName || 'PAN_Document'}
                            </p>
                          </div>

                          {selectedApp.panDocument ? (
                            <button
                              onClick={() =>
                                setViewingDoc({
                                  title: `PAN Card - ${selectedApp.name}`,
                                  docUrl: selectedApp.panDocument!,
                                })
                              }
                              className="w-full py-1.5 px-2.5 rounded-lg bg-primary/10 hover:bg-primary/20 text-primary text-xs font-bold flex items-center justify-center gap-1 transition-all"
                            >
                              <Eye size={12} /> View Document Image
                            </button>
                          ) : (
                            <span className="text-2xs text-muted-foreground text-center italic py-1">No file preview</span>
                          )}
                        </div>

                        {/* 3. Supporting Documents */}
                        {Array.isArray(selectedApp.otherDocuments) && selectedApp.otherDocuments.length > 0 ? (
                          selectedApp.otherDocuments.map((docItem, idx) => (
                            <div
                              key={idx}
                              className="p-3 bg-card rounded-xl border border-border flex flex-col justify-between space-y-2 shadow-2xs"
                            >
                              <div>
                                <div className="flex items-center justify-between">
                                  <span className="text-2xs font-bold uppercase tracking-wider text-muted-foreground">
                                    Certificate #{idx + 1}
                                  </span>
                                  <span className="text-2xs bg-accent/15 text-accent font-bold px-1.5 py-0.2 rounded">
                                    {docItem.category || 'Certificate'}
                                  </span>
                                </div>
                                <p className="text-xs font-bold text-foreground mt-1 truncate">
                                  {docItem.title || 'Supporting Document'}
                                </p>
                                <p className="text-2xs text-muted-foreground truncate">{docItem.fileName || 'Document'}</p>
                              </div>

                              {docItem.document || docItem.fileUrl ? (
                                <button
                                  onClick={() =>
                                    setViewingDoc({
                                      title: `${docItem.title || 'Certificate'} - ${selectedApp.name}`,
                                      docUrl: (docItem.document || docItem.fileUrl)!,
                                    })
                                  }
                                  className="w-full py-1.5 px-2.5 rounded-lg bg-accent/15 hover:bg-accent/25 text-accent text-xs font-bold flex items-center justify-center gap-1 transition-all"
                                >
                                  <Eye size={12} /> View Certificate
                                </button>
                              ) : (
                                <span className="text-2xs text-muted-foreground text-center italic py-1">No file preview</span>
                              )}
                            </div>
                          ))
                        ) : null}
                      </div>
                    </div>

                    {/* Section 3: Additional Dynamic Custom Form Responses */}
                    {Array.isArray(selectedApp.customFields) && selectedApp.customFields.length > 0 && (
                      <div className="p-4 bg-muted/30 rounded-2xl border border-border space-y-3">
                        <h4 className="text-xs font-bold uppercase tracking-wider text-primary flex items-center gap-1.5 border-b border-border/60 pb-2">
                          <FileText size={13} /> Additional Dynamic Form Fields
                        </h4>
                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
                          {selectedApp.customFields.map((cf, idx) => {
                            const valStr = Array.isArray(cf.value)
                              ? cf.value.join(', ')
                              : typeof cf.value === 'object' && cf.value !== null
                              ? cf.value.fileName || cf.value.name || 'Uploaded File'
                              : String(cf.value ?? '');
                            const dataUrl =
                              typeof cf.value === 'string' && cf.value.startsWith('data:')
                                ? cf.value
                                : typeof cf.value === 'object' && cf.value?.dataUrl
                                ? String(cf.value.dataUrl)
                                : '';
                            return (
                              <div key={`${cf.fieldId || idx}`} className="p-3 rounded-xl bg-card border border-border space-y-1">
                                <p className="text-[10px] font-bold uppercase tracking-wider text-muted-foreground">
                                  {cf.sectionTitle ? `${cf.sectionTitle} · ` : ''}{cf.label || cf.fieldId}
                                </p>
                                {dataUrl ? (
                                  <button
                                    type="button"
                                    onClick={() =>
                                      setViewingDoc({
                                        title: `${cf.label || 'Attachment'} - ${selectedApp.name}`,
                                        docUrl: dataUrl,
                                      })
                                    }
                                    className="mt-1 inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-primary/10 hover:bg-primary/20 text-primary text-xs font-bold"
                                  >
                                    <Eye size={12} /> View Uploaded File
                                  </button>
                                ) : (
                                  <p className="font-semibold text-foreground break-words">
                                    {valStr || '—'}
                                  </p>
                                )}
                              </div>
                            );
                          })}
                        </div>
                      </div>
                    )}
                  </div>

                  {/* Modal Footer — notification delivery checkboxes & contextual actions */}
                  <div className="mt-8 pt-6 border-t border-border space-y-4">
                    <div className="p-3.5 rounded-xl bg-muted/40 border border-border flex flex-wrap items-center justify-between gap-3">
                      <span className="text-xs font-semibold text-foreground">
                        Send Official Notification to Applicant:
                      </span>
                      <div className="flex flex-wrap items-center gap-4 text-xs">
                        <label className="inline-flex items-center gap-2 cursor-pointer select-none font-medium text-foreground">
                          <input
                            type="checkbox"
                            checked={notifyEmail}
                            onChange={(e) => setNotifyEmail(e.target.checked)}
                            className="w-4 h-4 rounded border-border accent-primary cursor-pointer"
                          />
                          <Mail size={14} className="text-primary" />
                          <span>
                            Send Email{' '}
                            <span className="text-muted-foreground font-normal">
                              ({selectedApp.email || 'No email'})
                            </span>
                          </span>
                        </label>
                        <label className="inline-flex items-center gap-2 cursor-pointer select-none font-medium text-foreground">
                          <input
                            type="checkbox"
                            checked={notifySms}
                            onChange={(e) => setNotifySms(e.target.checked)}
                            className="w-4 h-4 rounded border-border accent-emerald-600 cursor-pointer"
                          />
                          <Smartphone size={14} className="text-emerald-500" />
                          <span>
                            Send SMS{' '}
                            <span className="text-muted-foreground font-normal">
                              ({selectedApp.phone || 'No mobile'})
                            </span>
                          </span>
                        </label>
                      </div>
                    </div>

                    <div className="flex items-center justify-between flex-wrap gap-3">
                      {(() => {
                        const modalStatus = getAppStatusKind(selectedApp.status, selectedApp.isSuspended);
                        const isBusy = updatingId === selectedApp.id;
                        if (modalStatus === 'approved') {
                          return (
                            <>
                              <div className="inline-flex items-center gap-2 px-3.5 py-2 rounded-xl bg-emerald-500/10 border border-emerald-500/30 text-emerald-500 text-xs font-semibold">
                                <Check size={15} />
                                <span>
                                  Approved &amp; Onboarded — Account is active (Offline by default until toggled Online in Astrologer Dashboard).
                                </span>
                              </div>
                              <div className="flex items-center gap-2">
                                {(notifyEmail || notifySms) && (
                                  <button
                                    type="button"
                                    disabled={isBusy}
                                    onClick={() => handleStatusChange(selectedApp.id, 'approved', { notifyOnly: true })}
                                    className="px-4 py-2.5 rounded-xl bg-primary hover:bg-primary/90 text-primary-foreground font-bold transition-all text-xs flex items-center gap-1.5 disabled:opacity-50"
                                  >
                                    {isBusy ? <Loader2 size={14} className="animate-spin" /> : <Send size={14} />}
                                    Send Approval Notice
                                  </button>
                                )}
                                <button
                                  type="button"
                                  disabled={isBusy}
                                  onClick={() => setSuspendConfirm({ app: selectedApp, suspend: true })}
                                  className="px-4 py-2.5 rounded-xl border border-red-500/50 text-red-400 hover:bg-red-500/10 font-bold transition-all text-xs flex items-center gap-1.5 disabled:opacity-50"
                                >
                                  <Ban size={14} /> Suspend
                                </button>
                                <button
                                  type="button"
                                  onClick={() => setSelectedApp(null)}
                                  className="px-5 py-2.5 rounded-xl bg-muted hover:bg-muted/80 text-foreground font-semibold transition-all text-xs"
                                >
                                  Close
                                </button>
                              </div>
                            </>
                          );
                        }
                        if (modalStatus === 'suspended') {
                          return (
                            <>
                              <div className="inline-flex items-center gap-2 px-3.5 py-2 rounded-xl bg-orange-500/10 border border-orange-500/30 text-orange-400 text-xs font-semibold">
                                <Ban size={15} />
                                <span>
                                  Astrologer Suspended — Account is currently offline and restricted from consultations.
                                </span>
                              </div>
                              <div className="flex items-center gap-2">
                                <button
                                  type="button"
                                  disabled={isBusy}
                                  onClick={() => setSuspendConfirm({ app: selectedApp, suspend: false })}
                                  className="px-4 py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white font-bold transition-all text-xs flex items-center gap-1.5 disabled:opacity-50"
                                >
                                  <ShieldCheck size={14} /> Unsuspend &amp; Restore
                                </button>
                                <button
                                  type="button"
                                  onClick={() => setSelectedApp(null)}
                                  className="px-5 py-2.5 rounded-xl bg-muted hover:bg-muted/80 text-foreground font-semibold transition-all text-xs"
                                >
                                  Close
                                </button>
                              </div>
                            </>
                          );
                        }
                        if (modalStatus === 'rejected') {
                          return (
                            <>
                              <div className="inline-flex items-center gap-2 px-3.5 py-2 rounded-xl bg-red-500/10 border border-red-500/30 text-red-400 text-xs font-semibold">
                                <XCircle size={15} />
                                <span>
                                  Application Rejected — Applicant will see the declined status notice upon sign-in.
                                </span>
                              </div>
                              <div className="flex items-center gap-2">
                                {(notifyEmail || notifySms) && (
                                  <button
                                    type="button"
                                    disabled={isBusy}
                                    onClick={() => handleStatusChange(selectedApp.id, 'rejected', { notifyOnly: true })}
                                    className="px-4 py-2.5 rounded-xl bg-red-600/90 hover:bg-red-600 text-white font-bold transition-all text-xs flex items-center gap-1.5 disabled:opacity-50"
                                  >
                                    {isBusy ? <Loader2 size={14} className="animate-spin" /> : <Send size={14} />}
                                    Send Rejection Notice
                                  </button>
                                )}
                                <button
                                  type="button"
                                  onClick={() => setSelectedApp(null)}
                                  className="px-5 py-2.5 rounded-xl bg-muted hover:bg-muted/80 text-foreground font-semibold transition-all text-xs"
                                >
                                  Close
                                </button>
                              </div>
                            </>
                          );
                        }
                        return (
                          <>
                            <p className="text-xs text-muted-foreground">
                              * Accepting directly onboards the astrologer with <strong className="text-foreground">Offline</strong> status and sends selected notifications with sign-in instructions.
                            </p>
                            <div className="flex items-center gap-3">
                              <button
                                type="button"
                                disabled={isBusy}
                                onClick={() => handleStatusChange(selectedApp.id, 'rejected')}
                                className="px-5 py-2.5 rounded-xl border border-red-500/50 text-red-400 hover:bg-red-500/10 font-bold transition-all text-xs flex items-center gap-1.5 disabled:opacity-50"
                              >
                                {isBusy ? <Loader2 size={15} className="animate-spin" /> : <X size={15} />} Reject Application
                              </button>

                              <button
                                type="button"
                                disabled={isBusy}
                                onClick={() => handleStatusChange(selectedApp.id, 'approved')}
                                className="px-6 py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white font-bold transition-all text-xs flex items-center gap-1.5 shadow-md disabled:opacity-50"
                              >
                                {isBusy ? <Loader2 size={16} className="animate-spin" /> : <Check size={16} />} Accept &amp; Onboard Directly
                              </button>
                            </div>
                          </>
                        );
                      })()}
                    </div>
                  </div>
                </motion.div>
              </motion.div>
            )}

            {/* Document / Image Viewer Sub-Modal */}
            {viewingDoc && (
              <motion.div
                initial={{ opacity: 0 }}
                animate={{ opacity: 1 }}
                exit={{ opacity: 0 }}
                onClick={() => setViewingDoc(null)}
                className="fixed inset-0 z-[120] flex items-center justify-center p-4 bg-black/85 backdrop-blur-md"
              >
                <motion.div
                  initial={{ scale: 0.95 }}
                  animate={{ scale: 1 }}
                  exit={{ scale: 0.95 }}
                  onClick={(e) => e.stopPropagation()}
                  className="bg-card border border-border p-5 rounded-2xl shadow-2xl max-w-2xl w-full max-h-[85vh] flex flex-col"
                >
                  <div className="flex items-center justify-between pb-3 border-b border-border">
                    <div className="flex items-center gap-2">
                      <FileText size={18} className="text-primary" />
                      <h4 className="font-bold text-foreground text-sm">{viewingDoc.title}</h4>
                    </div>
                    <div className="flex items-center gap-2">
                      {viewingDoc.docUrl.startsWith('http') && (
                        <a
                          href={viewingDoc.docUrl}
                          target="_blank"
                          rel="noreferrer"
                          className="p-1.5 rounded-lg hover:bg-muted text-muted-foreground hover:text-foreground text-xs flex items-center gap-1"
                        >
                          <ExternalLink size={14} /> Open in Tab
                        </a>
                      )}
                      <button
                        onClick={() => setViewingDoc(null)}
                        className="p-1 rounded-full hover:bg-muted text-muted-foreground hover:text-foreground"
                      >
                        <X size={20} />
                      </button>
                    </div>
                  </div>

                  <div className="flex-1 overflow-auto flex items-center justify-center py-4 bg-muted/20 rounded-xl mt-3">
                    {viewingDoc.docUrl.startsWith('data:image') ||
                    viewingDoc.docUrl.startsWith('http') ||
                    viewingDoc.docUrl.includes('.jpg') ||
                    viewingDoc.docUrl.includes('.png') ||
                    viewingDoc.docUrl.includes('.webp') ? (
                      <img
                        src={viewingDoc.docUrl}
                        alt={viewingDoc.title}
                        className="max-h-[60vh] max-w-full rounded-lg object-contain shadow-md"
                      />
                    ) : (
                      <div className="text-center p-8">
                        <FileText size={48} className="text-primary mx-auto mb-2 opacity-60" />
                        <p className="text-sm font-semibold text-foreground">PDF or Binary Document</p>
                        <p className="text-xs text-muted-foreground mt-1">Uploaded document file preview.</p>
                      </div>
                    )}
                  </div>
                </motion.div>
              </motion.div>
            )}
          </AnimatePresence>,
          document.body
        )}

      <ConfirmModal
        isOpen={Boolean(suspendConfirm)}
        onClose={() => { if (!suspendBusy) setSuspendConfirm(null); }}
        onConfirm={handleConfirmSuspendToggle}
        confirmLoading={suspendBusy}
        variant={suspendConfirm?.suspend ? 'danger' : 'primary'}
        title={
          suspendConfirm?.suspend
            ? `Suspend ${suspendConfirm.app.name}?`
            : `Restore ${suspendConfirm?.app.name || 'Astrologer'}?`
        }
        description={
          suspendConfirm?.suspend
            ? 'Suspending this astrologer will immediately revoke panel access and take them offline from customer listings.'
            : 'Restoring this astrologer will lift the suspension and re-enable their approved panel account.'
        }
        confirmText={suspendConfirm?.suspend ? 'Yes, Suspend' : 'Restore Access'}
        cancelText="Cancel"
      />

      <ConfirmModal
        isOpen={Boolean(deleteConfirm)}
        onClose={() => { if (!deleteBusy) setDeleteConfirm(null); }}
        onConfirm={handleConfirmDelete}
        confirmLoading={deleteBusy}
        variant="danger"
        title={
          deleteConfirm && deleteConfirm.ids.length > 1
            ? `Delete ${deleteConfirm.ids.length} Selected Applications?`
            : `Delete Application (${deleteConfirm?.label || ''})?`
        }
        description={
          deleteConfirm && deleteConfirm.ids.length > 1
            ? `Are you sure you want to permanently delete ${deleteConfirm.ids.length} selected applications? This will remove them from both Admin Onboarding Requests and the AI Agent Dashboard.`
            : `Are you sure you want to permanently delete the application for ${deleteConfirm?.label || 'this applicant'}? This action cannot be undone.`
        }
        confirmText={
          deleteConfirm && deleteConfirm.ids.length > 1
            ? `Yes, Delete (${deleteConfirm.ids.length})`
            : 'Yes, Delete'
        }
        cancelText="Cancel"
      />
    </div>
  );
}
