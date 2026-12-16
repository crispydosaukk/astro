'use client';
import React, { useEffect, useState, Suspense } from 'react';
import { motion } from 'framer-motion';
import {
  MessageSquare,
  Phone,
  IndianRupee,
  Star,
  TrendingUp,
  Users,
  Calendar,
  User,
  Lock,
  ShieldCheck,
  AlertTriangle,
  Clock,
  Award,
  CheckCircle2,
  ChevronRight,
  HelpCircle,
  Sparkles,
  Send,
  Globe,
  Edit3,
  Save,
  Eye,
  ExternalLink,
  Check
} from 'lucide-react';
import { auth, db } from '@/lib/firebase/config';
import { onAuthStateChanged } from 'firebase/auth';
import { doc, getDoc, updateDoc, setDoc, collection, query, where, onSnapshot, getDocs } from 'firebase/firestore';
import { useRouter } from 'next/navigation';
import { toast } from 'sonner';
import Link from 'next/link';
import { DEFAULT_APP_SCREENS_CMS, AppScreensCmsConfig } from '@/lib/appScreensCmsConfig';
import { logAuditEvent } from '@/lib/auditLogService';

function AstrologerDashboardContent() {
  const router = useRouter();
  const [isAuthenticated, setIsAuthenticated] = useState<boolean | null>(null);
  const [astrologerName, setAstrologerName] = useState('Astrologer');
  const [isOnline, setIsOnline] = useState(false);
  const [activeCalls, setActiveCalls] = useState<any[]>([]);

  // Probation & Full-Time Approval States
  const [cmsDash, setCmsDash] = useState<AppScreensCmsConfig['astrologerDashboard']>(DEFAULT_APP_SCREENS_CMS.astrologerDashboard);
  const [astrologerStatus, setAstrologerStatus] = useState<'full_time' | 'probation' | 'active'>('probation');
  const [isFullTimeApproved, setIsFullTimeApproved] = useState(false);
  const [probationMonths, setProbationMonths] = useState<number>(3);
  const [probationEndDate, setProbationEndDate] = useState<string>('');
  const [daysRemaining, setDaysRemaining] = useState<number>(0);
  const [isProbationExpired, setIsProbationExpired] = useState<boolean>(false);
  const [consultationsCompleted, setConsultationsCompleted] = useState<number>(0);
  const [consultationTarget, setConsultationTarget] = useState<number>(
    Number(DEFAULT_APP_SCREENS_CMS.astrologerDashboard.defaultProbationTarget || 25)
  );
  const hasCustomMonthsRef = React.useRef(false);
  const hasCustomTargetRef = React.useRef(false);
  const hasExplicitEndDateRef = React.useRef(false);
  const profileStartIsoRef = React.useRef<string>('');
  const [rating, setRating] = useState<number>(0);
  const [reviewsCount, setReviewsCount] = useState<number>(0);
  const [todayEarnings, setTodayEarnings] = useState<number>(0);
  const [todayCount, setTodayCount] = useState<number>(0);
  const [recentReviews, setRecentReviews] = useState<Array<{ id: string; userName: string; comment: string; rating: number }>>([]);
  const [upcomingSessions, setUpcomingSessions] = useState<any[]>([]);
  const [requestSent, setRequestSent] = useState<boolean>(false);
  const [currentId, setCurrentId] = useState<string>('');

  useEffect(() => {
    fetch(`/api/app-dynamic/screens-config?section=astrologerDashboard&_t=${Date.now()}`, { cache: 'no-store' })
      .then((r) => r.json())
      .then((d) => {
        const incoming = d?.data || d?.config?.astrologerDashboard;
        if (d?.success && incoming) {
          setCmsDash((prev) => ({ ...prev, ...incoming }));
          const nextMonths = Number(incoming.defaultProbationMonths || 3);
          const nextTarget = Number(incoming.defaultProbationTarget || 25);
          if (!hasCustomMonthsRef.current) {
            setProbationMonths(nextMonths);
            if (!hasExplicitEndDateRef.current && profileStartIsoRef.current) {
              const startMs = new Date(profileStartIsoRef.current).getTime();
              const endMs = startMs + nextMonths * 30 * 24 * 60 * 60 * 1000;
              const diff = Math.max(0, Math.ceil((endMs - Date.now()) / (1000 * 60 * 60 * 24)));
              setProbationEndDate(new Date(endMs).toISOString());
              setDaysRemaining(diff);
            }
          }
          if (!hasCustomTargetRef.current) {
            setConsultationTarget(nextTarget);
          }
        }
      })
      .catch(() => {});

    let unsubscribeSnapshot: () => void;
    let unsubscribeProfile: (() => void) | null = null;

    const applyAstrologerProfileData = (data: Record<string, any>) => {
      setAstrologerName(data.name || 'Astrologer');
      setIsOnline(Boolean(data.isOnline));
      if (data.fullTimeApprovalRequested) setRequestSent(true);

      const status = String(data.status || data.lifecycleStatus || 'probation').toLowerCase();
      const fullTime = Boolean(
        data.isFullTimeApproved || status === 'full_time' || status === 'verified'
      );
      setAstrologerStatus(fullTime ? 'full_time' : 'probation');
      setIsFullTimeApproved(fullTime);

      hasCustomMonthsRef.current = Boolean(data.probationMonths);
      hasCustomTargetRef.current = Boolean(data.probationTarget);
      hasExplicitEndDateRef.current = Boolean(data.probationEndDate);

      const months = Number(data.probationMonths || cmsDash.defaultProbationMonths || 3);
      setProbationMonths(months);
      if (data.probationTarget) {
        setConsultationTarget(Number(data.probationTarget));
      } else {
        setConsultationTarget(Number(cmsDash.defaultProbationTarget || 25));
      }

      const startIso = data.appliedAt || data.createdAt || data.updatedAt || new Date().toISOString();
      profileStartIsoRef.current = startIso;
      const start = new Date(startIso);
      const end = data.probationEndDate
        ? new Date(data.probationEndDate)
        : new Date(start.getTime() + months * 30 * 24 * 60 * 60 * 1000);
      setProbationEndDate(end.toISOString());

      const now = new Date();
      const diff = Math.max(0, Math.ceil((end.getTime() - now.getTime()) / (1000 * 60 * 60 * 24)));
      setDaysRemaining(diff);

      if (diff <= 0 && !fullTime) {
        setIsProbationExpired(true);
        setIsOnline(false);
      } else {
        setIsProbationExpired(false);
      }

      setConsultationsCompleted(Number(data.consultationsCount || data.consultations || 0));
      setRating(Number(data.rating || 0));
      setReviewsCount(Number(data.reviewsCount || data.reviews || 0));
    };

    const loadProfileFromId = async (targetId: string) => {
      setCurrentId(targetId);
      if (unsubscribeProfile) {
        unsubscribeProfile();
        unsubscribeProfile = null;
      }
      try {
        let docRef = doc(db, 'astrologers', targetId);
        let docSnap = await getDoc(docRef);
        if (!docSnap.exists()) {
          docRef = doc(db, 'candidates', targetId);
          docSnap = await getDoc(docRef);
        }

        if (docSnap.exists()) {
          applyAstrologerProfileData(docSnap.data());
        }

        // Live two-way sync so Admin Online/Offline toggles reflect in Overview immediately
        unsubscribeProfile = onSnapshot(
          docRef,
          (snap) => {
            if (snap.exists()) {
              applyAstrologerProfileData(snap.data());
            }
          },
          () => {}
        );

        // Load real consultations for metrics & upcoming sessions
        const allQ = query(collection(db, 'consultations'), where('astrologerId', '==', targetId));
        const allSnap = await getDocs(allQ);
        const allDocs = allSnap.docs.map((d) => ({ id: d.id, ...d.data() })) as any[];
        const completed = allDocs.filter((c) => c.status === 'completed');
        const pendingOrActive = allDocs.filter((c) => c.status === 'pending' || c.status === 'active');
        setUpcomingSessions(pendingOrActive.slice(0, 5));
        if (completed.length > 0) {
          setConsultationsCompleted((prev) => Math.max(prev, completed.length));
        }
        const todayStr = new Date().toDateString();
        const todayList = completed.filter((c) => {
          const raw = c.completedAt || c.createdAt || c.date;
          const dt = raw?.toDate ? raw.toDate() : raw ? new Date(raw) : null;
          return dt ? dt.toDateString() === todayStr : false;
        });
        setTodayCount(todayList.length);
        setTodayEarnings(
          todayList.reduce(
            (sum, c) =>
              sum +
              (Number(c.totalBilledAmount || c.totalAmount || c.amount) ||
                Number(c.price || 25) * Number(c.durationMinutes || c.duration || 5)),
            0
          )
        );

        // Load real reviews
        const loadedRevs: Array<{ id: string; userName: string; comment: string; rating: number }> = [];
        for (const colName of ['astrologer_reviews', 'reviews']) {
          try {
            const rSnap = await getDocs(query(collection(db, colName), where('astrologerId', '==', targetId)));
            rSnap.forEach((d) => {
              const rd = d.data();
              loadedRevs.push({
                id: d.id,
                userName: rd.userName || rd.customerName || 'Seeker',
                comment: rd.comment || rd.review || rd.feedback || '',
                rating: Number(rd.rating || rd.stars || 5),
              });
            });
          } catch {}
        }
        setRecentReviews(loadedRevs.slice(0, 5));
        if (loadedRevs.length > 0) {
          const avg = loadedRevs.reduce((acc, item) => acc + item.rating, 0) / loadedRevs.length;
          setRating(Number(avg.toFixed(1)));
          setReviewsCount(loadedRevs.length);
        }
      } catch (e) {
        console.warn('Astrologer load error:', e);
      }
    };

    const attachCallsListener = (targetId: string) => {
      if (unsubscribeSnapshot) unsubscribeSnapshot();
      const q = query(
        collection(db, 'consultations'),
        where('astrologerId', '==', targetId),
        where('status', 'in', ['pending', 'active'])
      );
      unsubscribeSnapshot = onSnapshot(
        q,
        (snapshot) => {
          const calls: any[] = [];
          snapshot.forEach((d) => {
            calls.push({ id: d.id, ...d.data() });
          });
          setActiveCalls(calls);
        },
        (err) => {
          console.warn('Consultations listener notice:', err);
        }
      );
    };

    const unsubscribeAuth = onAuthStateChanged(auth, async (user) => {
      let verifiedSession: any = null;
      if (typeof window !== 'undefined') {
        const stored = localStorage.getItem('astro_verified_session');
        if (stored) {
          try {
            verifiedSession = JSON.parse(stored);
          } catch (e) {}
        }
      }

      if (user) {
        setIsAuthenticated(true);
        const targetId = verifiedSession?.authenticated && verifiedSession?.id
          ? String(verifiedSession.id)
          : user.uid;
        loadProfileFromId(targetId);
        attachCallsListener(targetId);
      } else if (verifiedSession && verifiedSession.authenticated && verifiedSession.id) {
        const targetId = String(verifiedSession.id);
        setIsAuthenticated(true);
        loadProfileFromId(targetId);
        attachCallsListener(targetId);
      } else {
        // Unauthorized access - block and redirect
        setIsAuthenticated(false);
        toast.error('Authentication required. Please log in with your registered mobile number.');
        router.push('/astrologer-login');
      }
    });

    return () => {
      unsubscribeAuth();
      if (unsubscribeSnapshot) unsubscribeSnapshot();
      if (unsubscribeProfile) unsubscribeProfile();
    };
  }, [router]);

  const toggleOnlineStatus = async () => {
    if (isProbationExpired && !isFullTimeApproved) {
      toast.error('Probation period concluded. Dashboard locked until Admin approves Full-Time status.');
      return;
    }

    const activeId = auth.currentUser?.uid || currentId;
    if (!activeId) return;

    const newStatus = !isOnline;
    setIsOnline(newStatus);

    try {
      const docRef = doc(db, 'astrologers', activeId);
      await setDoc(
        docRef,
        { isOnline: newStatus, updatedAt: new Date().toISOString() },
        { merge: true }
      );
      logAuditEvent({
        actorName: astrologerName || 'Astrologer',
        actorRole: 'Astrologer',
        source: 'Astrologer Dashboard (Web)',
        module: 'Availability Status',
        category: 'status',
        action: newStatus ? 'ASTROLOGER_WENT_ONLINE' : 'ASTROLOGER_WENT_OFFLINE',
        entity: `Astrologer: ${astrologerName || activeId}`,
        entityId: activeId,
        previousValue: !newStatus ? 'Online' : 'Offline',
        newValue: newStatus ? 'Online' : 'Offline',
        details: `Astrologer ${astrologerName || activeId} switched availability to ${newStatus ? 'Online' : 'Offline'}.`,
        severity: 'info',
      });
      toast.success(`You are now ${newStatus ? 'Online' : 'Offline'}`);
    } catch (error) {
      console.error('Error updating status:', error);
      setIsOnline(!newStatus);
      toast.error('Failed to update status');
    }
  };

  const handleRequestFullTime = async () => {
    setRequestSent(true);
    const activeId = auth.currentUser?.uid || currentId;
    if (activeId) {
      await setDoc(
        doc(db, 'astrologers', activeId),
        {
          fullTimeApprovalRequested: true,
          fullTimeApprovalRequestedAt: new Date().toISOString(),
          consultationsCount: consultationsCompleted,
        },
        { merge: true }
      ).catch(() => {});
    }
    toast.success(
      cmsDash.fullTimeRequestSentToast ||
        'Full-Time Approval request dispatched to the Admin Verification Committee!'
    );
  };

  if (isAuthenticated === null) {
    return (
      <div className="min-h-screen flex items-center justify-center p-8 bg-background">
        <div className="flex flex-col items-center gap-3">
          <div className="w-8 h-8 border-3 border-primary border-t-transparent rounded-full animate-spin" />
          <p className="text-xs font-semibold text-muted-foreground">Authenticating Astrologer Session...</p>
        </div>
      </div>
    );
  }

  if (isAuthenticated === false) {
    return null;
  }

  return (
    <div className="px-6 lg:px-8 py-8 max-w-screen-2xl space-y-8">
      {/* PROBATION EXPIRED LOCK BANNER */}
      {isProbationExpired && !isFullTimeApproved && (
        <div className="p-6 rounded-2xl bg-amber-500/10 border-2 border-amber-500/40 shadow-xl space-y-4 animate-slide-up">
          <div className="flex items-start justify-between flex-wrap gap-4">
            <div className="flex items-start gap-4">
              <div className="w-12 h-12 rounded-2xl bg-amber-500/20 border border-amber-500/30 flex items-center justify-center text-amber-600 dark:text-amber-400 flex-shrink-0">
                <Lock size={24} />
              </div>
              <div className="space-y-1">
                <div className="flex items-center gap-2 flex-wrap">
                  <h2 className="text-xl font-bold text-foreground">
                    {cmsDash.probationExpiredTitle || 'Probation Period Concluded — Full-Time Approval Required'}
                  </h2>
                  <span className="text-xs font-bold px-2.5 py-0.5 rounded-full bg-amber-500/20 text-amber-700 dark:text-amber-300 border border-amber-500/30">
                    {cmsDash.probationLockedBadge || 'Dashboard Consultation Locked'}
                  </span>
                </div>
                <p className="text-sm text-muted-foreground max-w-3xl leading-relaxed">
                  {(cmsDash.probationExpiredDesc ||
                    'Your {months}-month supervised probation period has concluded. Request Full-Time Approval from the Verification Committee to unlock live consultations.'
                  ).replace(/\{months\}/g, String(probationMonths))}
                </p>
              </div>
            </div>

            <button
              onClick={handleRequestFullTime}
              disabled={requestSent}
              className="px-5 py-2.5 rounded-xl font-bold btn-primary text-xs flex items-center gap-2 cursor-pointer shadow-md disabled:opacity-60"
            >
              {requestSent ? (
                <>
                  <CheckCircle2 size={14} className="text-emerald-400" />
                  <span>{cmsDash.approvalRequestedBtn || '✓ Approval Requested'}</span>
                </>
              ) : (
                <>
                  <Send size={14} />
                  <span>{cmsDash.requestApprovalBtn || 'Request Full-Time Approval'}</span>
                </>
              )}
            </button>
          </div>

          {/* Performance Audit Metrics */}
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 pt-3 border-t border-amber-500/20 text-xs">
            <div className="p-3 bg-card rounded-xl border border-border">
              <p className="text-2xs text-muted-foreground font-semibold uppercase">
                {cmsDash.probationTrialConsultationsLabel || 'Trial Consultations'}
              </p>
              <p className="text-lg font-bold text-foreground mt-0.5">
                {consultationsCompleted} / {consultationTarget} {cmsDash.probationCallsSuffix || 'Calls'}
              </p>
              <p className="text-2xs text-emerald-600 font-semibold mt-0.5">
                {cmsDash.probationTargetAchievedLabel || 'Audit Target Achieved'}
              </p>
            </div>

            <div className="p-3 bg-card rounded-xl border border-border">
              <p className="text-2xs text-muted-foreground font-semibold uppercase">
                {cmsDash.probationQualityRatingLabel || 'Probation Quality Rating'}
              </p>
              <p className="text-lg font-bold text-amber-600 dark:text-amber-400 mt-0.5">★ {rating} / 5.0</p>
              <p className="text-2xs text-emerald-600 font-semibold mt-0.5">
                {cmsDash.probationHighSatisfactionLabel || 'High Client Satisfaction'}
              </p>
            </div>

            <div className="p-3 bg-card rounded-xl border border-border">
              <p className="text-2xs text-muted-foreground font-semibold uppercase">
                {cmsDash.probationCommitteeReviewLabel || 'Committee Review'}
              </p>
              <p className="text-lg font-bold text-foreground mt-0.5">
                {cmsDash.probationPendingSignoffLabel || 'Pending Admin Sign-off'}
              </p>
              <p className="text-2xs text-muted-foreground mt-0.5">
                {cmsDash.probationResponseEtaLabel || 'Response expected in 24-48 hours'}
              </p>
            </div>
          </div>
        </div>
      )}

      {/* ACTIVE PROBATION BANNER (When within probation window) */}
      {!isProbationExpired && !isFullTimeApproved && astrologerStatus === 'probation' && (
        <div className="p-4 rounded-2xl bg-primary/10 border border-primary/20 flex items-center justify-between flex-wrap gap-3 animate-slide-up">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-xl bg-primary/20 text-primary flex items-center justify-center flex-shrink-0">
              <Clock size={20} />
            </div>
            <div>
              <div className="flex items-center gap-2 flex-wrap">
                <span className="text-sm font-bold text-foreground">
                  {cmsDash.probationBannerTitle || 'Probation Audit Track'}
                </span>
                <span className="text-2xs font-extrabold px-2 py-0.5 rounded-full bg-primary/20 text-primary border border-primary/30">
                  {daysRemaining} {cmsDash.probationDaysLeftSuffix || 'Days Left'} ({probationMonths}-Mo {cmsDash.probationTrialLabel || 'Trial'})
                </span>
              </div>
              <p className="text-xs text-muted-foreground mt-0.5">
                {(cmsDash.probationActiveSubtitle ||
                  'Your live consultations and client ratings are under active supervised quality audit. Complete {target} trial consultations for Full-Time conversion.'
                ).replace(/\{target\}/g, String(consultationTarget))}
              </p>
            </div>
          </div>

          <div className="flex items-center gap-4 text-xs flex-wrap">
            <div className="text-right">
              <span className="text-muted-foreground block text-2xs uppercase">
                {cmsDash.probationProgressPrefix || 'Trial Progress:'}
              </span>
              <span className="font-bold text-foreground">
                {consultationsCompleted}/{consultationTarget} {cmsDash.probationProgressSuffix || 'Consultations Completed'}
              </span>
            </div>
            <div className="w-24 h-2 bg-muted rounded-full overflow-hidden">
              <div
                className="h-full bg-primary rounded-full transition-all"
                style={{ width: `${Math.min(100, (consultationsCompleted / Math.max(1, consultationTarget)) * 100)}%` }}
              />
            </div>
            {consultationsCompleted >= consultationTarget && (
              <button
                onClick={handleRequestFullTime}
                disabled={requestSent}
                className="px-4 py-2 rounded-xl font-bold btn-primary text-xs flex items-center gap-1.5 cursor-pointer shadow-sm disabled:opacity-60"
              >
                {requestSent ? (
                  <>
                    <CheckCircle2 size={13} className="text-emerald-400" />
                    <span>{cmsDash.approvalRequestedBtn || '✓ Approval Requested'}</span>
                  </>
                ) : (
                  <>
                    <Send size={13} />
                    <span>{cmsDash.requestApprovalBtn || 'Request Full-Time Approval'}</span>
                  </>
                )}
              </button>
            )}
          </div>
        </div>
      )}

      {/* VERIFIED FULL TIME BANNER */}
      {isFullTimeApproved && (
        <div className="px-4 py-2.5 rounded-xl bg-emerald-500/10 border border-emerald-500/20 flex items-center justify-between text-xs text-emerald-800 dark:text-emerald-300">
          <span className="font-semibold flex items-center gap-1.5">
            <CheckCircle2 size={15} className="text-emerald-600" />
            {cmsDash.fullTimeBannerTitle || 'Verified Full-Time Astrologer • Full consultation privileges active'}
          </span>
          <span className="font-bold text-2xs uppercase px-2 py-0.5 rounded bg-emerald-500/20 text-emerald-700 dark:text-emerald-300">
            {cmsDash.fullTimeCertifiedBadge || 'Full-Time Certified'}
          </span>
        </div>
      )}

      {/* Header */}
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div>
          <h1 className="text-3xl font-bold text-foreground flex items-center gap-2">
            Welcome back, {astrologerName}!
            {isFullTimeApproved ? (
              <span className="text-xs font-semibold px-2.5 py-0.5 rounded-full bg-emerald-100 dark:bg-emerald-950 text-emerald-700 dark:text-emerald-300 border border-emerald-300">
                Full-Time
              </span>
            ) : (
              <span className="text-xs font-semibold px-2.5 py-0.5 rounded-full bg-amber-100 dark:bg-amber-950 text-amber-700 dark:text-amber-300 border border-amber-300">
                Probation ({daysRemaining}d left)
              </span>
            )}
          </h1>
          <p className="text-muted-foreground mt-1">Here is your daily performance overview.</p>
        </div>
        <div className="flex items-center gap-3">
          <button
            onClick={toggleOnlineStatus}
            disabled={isProbationExpired && !isFullTimeApproved}
            className={`px-4 py-2 rounded-xl border flex items-center gap-2 transition-all hover:opacity-80 disabled:opacity-50 disabled:cursor-not-allowed ${
              isOnline ? 'bg-green-500/10 border-green-500/20' : 'bg-red-500/10 border-red-500/20'
            }`}
          >
            <div
              className={`w-2 h-2 rounded-full ${isOnline ? 'bg-green-400 animate-pulse' : 'bg-red-400'}`}
            />
            <span
              className={`text-sm font-semibold ${isOnline ? 'text-green-400' : 'text-red-400'}`}
            >
              {isOnline ? 'You are Online' : 'You are Offline'}
            </span>
          </button>
        </div>
      </div>

      {/* Active Calls Banner */}
      {activeCalls.length > 0 && (
        <div className="space-y-4">
          {activeCalls.map((call) => (
            <motion.div
              key={call.id}
              initial={{ opacity: 0, scale: 0.95 }}
              animate={{ opacity: 1, scale: 1 }}
              className="bg-[#C9952B]/10 border border-[#C9952B]/30 rounded-2xl p-6 flex items-center justify-between shadow-[0_0_30px_rgba(201,149,43,0.15)]"
            >
              <div className="flex items-center gap-4">
                <div className="w-12 h-12 rounded-full bg-[#C9952B]/20 flex items-center justify-center animate-pulse">
                  {call.type === 'video' ? (
                    <Phone className="text-[#C9952B]" />
                  ) : (
                    <MessageSquare className="text-[#C9952B]" />
                  )}
                </div>
                <div>
                  <h3 className="text-xl font-bold text-foreground flex items-center gap-2">
                    Incoming {call.type} Call{' '}
                    <span className="w-2 h-2 rounded-full bg-green-500 animate-pulse" />
                  </h3>
                  <p className="text-sm text-muted-foreground">
                    <span className="font-semibold text-white">{call.customerName}</span> is waiting
                    for you to join the session.
                  </p>
                </div>
              </div>
              <button
                onClick={async () => {
                  try {
                    if (call.status === 'pending') {
                      const res = await fetch('/api/accept-call', {
                        method: 'POST',
                        headers: { 'Content-Type': 'application/json' },
                        body: JSON.stringify({ consultationId: call.id }),
                      });
                      if (!res.ok) {
                        const errData = await res.json().catch(() => ({}));
                        toast.error(errData.error || 'Could not accept consultation.');
                        return;
                      }
                    }
                    router.push(`/call/${call.roomID}?role=astrologer`);
                  } catch {
                    toast.error('Failed to connect to consultation.');
                  }
                }}
                className="px-6 py-3 rounded-xl font-bold gold-gradient-bg text-white hover:opacity-90 transition-all flex items-center gap-2 shadow-lg cursor-pointer"
              >
                {call.status === 'pending' ? 'Accept & Join Call' : 'Join Call Now'}
              </button>
            </motion.div>
          ))}
        </div>
      )}

      {/* Metrics Grid (Real Firestore Values & Admin CMS Labels) */}
      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-6">
        {[
          {
            label: cmsDash.todayEarningsLabel || "Today's Earnings",
            value: `₹${todayEarnings.toLocaleString()}`,
            icon: IndianRupee,
            subtext: `${todayCount} ${cmsDash.todayCompletedSuffix || 'completed today'}`,
          },
          {
            label: cmsDash.activeQueueLabel || 'Active Queue',
            value: String(activeCalls.length),
            icon: MessageSquare,
            subtext: isOnline
              ? (cmsDash.queueListeningLabel || 'Live & Listening')
              : (cmsDash.queuePausedLabel || 'Queue Paused'),
          },
          {
            label: cmsDash.totalConsultationsLabel || 'Total Consultations',
            value: String(consultationsCompleted),
            icon: Users,
            subtext: cmsDash.allTimeCompletedLabel || 'All-time completed',
          },
          {
            label: cmsDash.averageRatingLabel || 'Average Rating',
            value: reviewsCount > 0 && rating > 0 ? `${rating.toFixed(1)} ★` : '0.0 ★',
            icon: Star,
            subtext:
              reviewsCount > 0
                ? `${reviewsCount} ${cmsDash.verifiedReviewsSuffix || 'verified reviews'}`
                : (cmsDash.noReviewsCountLabel || 'No reviews yet'),
          },
        ].map((stat, i) => {
          const Icon = stat.icon;
          return (
            <motion.div
              key={i}
              initial={{ opacity: 0, y: 20 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ delay: i * 0.1 }}
              className="glass-card-light dark:glass-card p-6 rounded-2xl border border-border"
            >
              <div className="flex items-start justify-between">
                <div>
                  <p className="text-sm font-medium text-muted-foreground mb-1">{stat.label}</p>
                  <h3 className="text-2xl font-bold text-foreground">{stat.value}</h3>
                </div>
                <div className="w-10 h-10 rounded-xl bg-accent/10 flex items-center justify-center">
                  <Icon size={20} className="text-accent" />
                </div>
              </div>
              <div className="mt-4 flex items-center gap-2">
                <span className="text-xs font-semibold text-muted-foreground">{stat.subtext}</span>
              </div>
            </motion.div>
          );
        })}
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        {/* Recent Reviews (Real Firestore Reviews) */}
        <div className="glass-card-light dark:glass-card p-6 rounded-2xl border border-border lg:col-span-2">
          <h3 className="text-lg font-bold text-foreground mb-6">
            {cmsDash.reviewsSectionTitle || 'Recent Customer Reviews'}
          </h3>
          {recentReviews.length === 0 ? (
            <p className="text-sm text-muted-foreground py-6 text-center">
              {cmsDash.noReviewsEmptyText ||
                'No customer reviews yet. Completed consultations with seeker feedback will appear here.'}
            </p>
          ) : (
            <div className="space-y-4">
              {recentReviews.map((rev) => (
                <div key={rev.id} className="flex gap-4 p-4 rounded-xl bg-muted/30">
                  <div className="w-10 h-10 rounded-full bg-accent/20 flex items-center justify-center shrink-0">
                    <User size={18} className="text-accent" />
                  </div>
                  <div>
                    <div className="flex items-center gap-2 mb-1">
                      <span className="font-semibold text-sm">{rev.userName}</span>
                      <div className="flex items-center text-accent">
                        {[...Array(Math.max(1, Math.min(5, Math.round(rev.rating))))].map((_, idx) => (
                          <Star key={idx} size={12} fill="currentColor" />
                        ))}
                      </div>
                    </div>
                    {rev.comment ? (
                      <p className="text-sm text-muted-foreground">&ldquo;{rev.comment}&rdquo;</p>
                    ) : null}
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>

        {/* Upcoming Appointments (Real Pending/Active Consultations) */}
        <div className="glass-card-light dark:glass-card p-6 rounded-2xl border border-border">
          <h3 className="text-lg font-bold text-foreground mb-6">Upcoming &amp; Pending Sessions</h3>
          {upcomingSessions.length === 0 ? (
            <p className="text-sm text-muted-foreground py-6 text-center">
              {cmsDash.noRequestsTitle || 'No incoming requests at the moment'}
            </p>
          ) : (
            <div className="space-y-4">
              {upcomingSessions.map((sess) => (
                <div
                  key={sess.id}
                  className="p-4 rounded-xl border border-border/50 bg-background flex flex-col gap-3"
                >
                  <div className="flex items-center justify-between">
                    <span className="text-sm font-semibold">{sess.customerName || 'Customer'}</span>
                    <span className="text-xs font-medium text-accent bg-accent/10 px-2 py-0.5 rounded-full uppercase">
                      {sess.status}
                    </span>
                  </div>
                  <div className="flex items-center gap-3 text-xs text-muted-foreground">
                    <div className="flex items-center gap-1">
                      <Calendar size={12} /> {sess.duration || 10} mins
                    </div>
                    <div className="flex items-center gap-1">
                      <Phone size={12} /> {sess.type === 'video' ? 'Video' : 'Audio'}
                    </div>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}

export default function AstrologerDashboardPage() {
  return (
    <Suspense fallback={
      <div className="min-h-screen flex items-center justify-center p-8 bg-background">
        <div className="flex flex-col items-center gap-3">
          <div className="w-8 h-8 border-3 border-primary border-t-transparent rounded-full animate-spin" />
          <p className="text-xs font-semibold text-muted-foreground">Loading Astrologer Workspace...</p>
        </div>
      </div>
    }>
      <AstrologerDashboardContent />
    </Suspense>
  );
}
