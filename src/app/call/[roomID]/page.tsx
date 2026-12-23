'use client';

import React, { useCallback, useEffect, useRef, useState } from 'react';
import { useParams, useRouter, useSearchParams } from 'next/navigation';
import { useUserData } from '@/lib/useUserData';
import { useAstrologerSession } from '@/lib/useAstrologerSession';
import {
  Loader2,
  FileText,
  User,
  X,
  Eye,
  Star,
  Calendar,
  Sparkles,
  ShieldCheck,
  ChevronRight,
  Phone,
  Mail,
  Compass,
  Clock,
  MapPin,
  Edit3,
} from 'lucide-react';
import { motion, AnimatePresence } from 'framer-motion';
import VedicSquareChart from '@/components/VedicSquareChart';
import { calculateBirthChartData } from '@/lib/vedicAstrologyEngine';
import { db } from '@/lib/firebase/config';
import {
  collection,
  query,
  where,
  getDocs,
  getDoc,
  updateDoc,
  setDoc,
  doc,
  onSnapshot,
} from 'firebase/firestore';
import { getSettings } from '@/lib/settings';
import { toast } from 'sonner';
import WebRtcFallbackRoom from './WebRtcFallbackRoom';

function normalizeBirthDobStr(raw?: string | null): string {
  const s = typeof raw === 'string' ? raw.trim() : '';
  if (!s || /not\s+provided|not\s+specified|n\/a|sign\s+in/i.test(s)) return '';
  if (/^\d{4}-\d{2}-\d{2}$/.test(s)) return s;
  const dmy = s.match(/^(\d{1,2})[\/\-](\d{1,2})[\/\-](\d{4})$/);
  if (dmy) {
    return `${dmy[3]}-${dmy[2].padStart(2, '0')}-${dmy[1].padStart(2, '0')}`;
  }
  const parsed = new Date(s);
  if (!Number.isNaN(parsed.getTime())) {
    return parsed.toISOString().split('T')[0];
  }
  return s;
}

const CallCountdownPill = React.memo(function CallCountdownPill({
  initialSeconds,
  isJoined,
  onExpire,
}: {
  initialSeconds: number | null;
  isJoined: boolean;
  onExpire: () => void;
}) {
  const [secondsLeft, setSecondsLeft] = useState<number | null>(initialSeconds);
  const endAtMsRef = useRef<number | null>(null);
  const expiredRef = useRef(false);
  const onExpireRef = useRef(onExpire);
  onExpireRef.current = onExpire;

  useEffect(() => {
    if (initialSeconds !== null && endAtMsRef.current === null) {
      setSecondsLeft(initialSeconds);
    }
  }, [initialSeconds]);

  useEffect(() => {
    if (!isJoined || initialSeconds === null) {
      endAtMsRef.current = null;
      expiredRef.current = false;
      return;
    }

    if (endAtMsRef.current === null) {
      endAtMsRef.current = Date.now() + initialSeconds * 1000;
    }

    const tick = () => {
      if (endAtMsRef.current === null || expiredRef.current) return;
      const next = Math.max(0, Math.ceil((endAtMsRef.current - Date.now()) / 1000));
      setSecondsLeft((prev) => (prev === next ? prev : next));
      if (next <= 0) {
        expiredRef.current = true;
        onExpireRef.current();
      }
    };

    tick();
    const timer = setInterval(tick, 500);
    return () => clearInterval(timer);
  }, [isJoined, initialSeconds]);

  if (secondsLeft === null) return null;

  return (
    <div className="flex items-center gap-2">
      <div
        className={`w-2 h-2 rounded-full ${secondsLeft < 60 ? 'bg-red-500 animate-pulse' : 'bg-green-500 animate-pulse'}`}
      />
      <span
        className={`font-mono font-bold text-lg ${secondsLeft < 60 ? 'text-red-400' : 'text-white'}`}
      >
        {Math.floor(secondsLeft / 60)
          .toString()
          .padStart(2, '0')}
        :{(secondsLeft % 60).toString().padStart(2, '0')}
      </span>
      <span className="text-white/70 text-xs">Remaining</span>
    </div>
  );
});

export default function CallPage() {
  const { roomID } = useParams();
  const searchParams = useSearchParams();
  const isEmbedMode = searchParams.get('embed') === '1';
  const paramRole = (searchParams.get('role') || '').toLowerCase();
  const paramUid = searchParams.get('uid') || '';
  const paramName = searchParams.get('name') || '';
  const paramType = (searchParams.get('type') || '').toLowerCase();
  const paramDuration = Number(searchParams.get('duration') || 0);
  const useNativeBilling = searchParams.get('nativeBilling') === '1';

  const { user, userData, loading } = useUserData();
  const { astrologerId: astroSessionId, astrologerName: astroSessionName, ready: astroSessionReady } =
    useAstrologerSession();
  const hasActiveIdentity = isEmbedMode || Boolean(user) || Boolean(astroSessionId);
  const waitAuthLoading = !isEmbedMode && !astroSessionId && !user && (loading || !astroSessionReady);
  const router = useRouter();
  const routerRef = useRef(router);
  routerRef.current = router;
  const userRef = useRef(user);
  userRef.current = user;
  const userDataRef = useRef(userData);
  userDataRef.current = userData;
  const astroSessionNameRef = useRef(astroSessionName);
  astroSessionNameRef.current = astroSessionName;
  const containerRef = useRef<HTMLDivElement>(null);
  const zpRef = useRef<any>(null);
  const [initFailed, setInitFailed] = useState(false);
  const [useWebRtcFallback, setUseWebRtcFallback] = useState(false);
  const [rtcAudioOnly, setRtcAudioOnly] = useState(paramType === 'call' || paramType === 'audio');
  const [rtcUserName, setRtcUserName] = useState(paramName || astroSessionName || 'User');
  const [durationLimit, setDurationLimit] = useState<number | null>(null);
  const [initialTimeLeft, setInitialTimeLeft] = useState<number | null>(null);
  const [isJoined, setIsJoined] = useState(false);
  const isJoinedRef = useRef(false);
  const endedLocallyRef = useRef(false);
  const startBillingTriggeredRef = useRef(false);
  const acceptedAtMsRef = useRef<number | null>(null);
  const [activeConsultationId, setActiveConsultationId] = useState<string | null>(null);
  const [isCustomerRole, setIsCustomerRole] = useState(false);
  const [isAstrologerRoleState, setIsAstrologerRoleState] = useState<boolean | null>(null);
  const [consultAstrologerId, setConsultAstrologerId] = useState<string>('');
  const [consultAstrologerName, setConsultAstrologerName] = useState<string>('Astrologer');
  const [consultServiceType, setConsultServiceType] = useState<'Voice Call' | 'Video Call'>('Voice Call');
  const [postCallComplete, setPostCallComplete] = useState<{
    endedBy: string;
    durationSecs: number;
  } | null>(null);
  const [reviewRating, setReviewRating] = useState<number>(5);
  const [reviewComment, setReviewComment] = useState<string>('');
  const [isSubmittingReview, setIsSubmittingReview] = useState<boolean>(false);
  const callStartedAtMsRef = useRef<number>(Date.now());

  // In-Call Customer Profile & Reports State (For Astrologers)
  const [targetCustomerId, setTargetCustomerId] = useState<string | null>(null);
  const [customerDetails, setCustomerDetails] = useState<any>(null);
  const [customerReports, setCustomerReports] = useState<any[]>([]);
  const [loadingCustomerReports, setLoadingCustomerReports] = useState(false);
  const [showReportsDrawer, setShowReportsDrawer] = useState(false);
  const [drawerTab, setDrawerTab] = useState<'kundli' | 'reports'>('kundli');
  const [selectedReport, setSelectedReport] = useState<any>(null);
  const [consultationBirthInfo, setConsultationBirthInfo] = useState<{
    name?: string;
    dob?: string;
    tob?: string;
    pob?: string;
    gender?: string;
  } | null>(null);
  const [customerKundliChart, setCustomerKundliChart] = useState<any>(null);
  const [kundliChartDiv, setKundliChartDiv] = useState<'D1' | 'D9'>('D1');
  const [loadingCustomerKundli, setLoadingCustomerKundli] = useState(false);
  const [editingCustomerBirth, setEditingCustomerBirth] = useState(false);
  const editingCustomerBirthRef = useRef(false);
  editingCustomerBirthRef.current = editingCustomerBirth;
  const [birthDraft, setBirthDraft] = useState({ name: '', dob: '', tob: '12:00 PM', pob: 'New Delhi, India' });

  // Real-time listener for consultation status changes (e.g. if ended by recipient)
  useEffect(() => {
    if (!roomID || !hasActiveIdentity) return;
    const q = query(collection(db, 'consultations'), where('roomID', '==', roomID));
    const unsubscribe = onSnapshot(q, (snapshot) => {
      if (!snapshot.empty) {
        const docData = snapshot.docs[0].data();
        if (
          docData.status === 'completed' ||
          docData.status === 'cancelled' ||
          docData.status === 'declined'
        ) {
          if (endedLocallyRef.current) return;
          const endedByRole = String(docData.endedBy || '').toLowerCase();
          try {
            (window as any).__apStopCallAudio?.();
          } catch {}
          if (isEmbedMode && typeof window !== 'undefined' && (window as any).ReactNativeWebView) {
            (window as any).ReactNativeWebView.postMessage(
              JSON.stringify({ type: 'PEER_ENDED', endedBy: endedByRole || undefined })
            );
            return;
          }
          const msg =
            endedByRole === 'astrologer'
              ? 'Astrologer ended the consultation call.'
              : endedByRole === 'customer'
              ? 'Customer ended the consultation call.'
              : docData.status === 'cancelled'
              ? 'Consultation call was cancelled.'
              : 'The consultation call has ended.';
          toast.info(msg);
          const isAstrologer =
            isAstrologerRoleState !== null
              ? isAstrologerRoleState
              : paramRole === 'astrologer' ||
                (paramRole !== 'customer' &&
                  Boolean(
                    astroSessionId ||
                      (docData.astrologerId && docData.astrologerId === user?.uid) ||
                      window.location.href.includes('astrologer') ||
                      userData?.role === 'astrologer'
                  ));
          if (isAstrologer) {
            router.push('/astrologer-dashboard');
          } else {
            if (docData.astrologerId) setConsultAstrologerId(String(docData.astrologerId));
            if (docData.astrologerName) setConsultAstrologerName(String(docData.astrologerName));
            const callTypeLower = String(docData.type || '').toLowerCase();
            setConsultServiceType(callTypeLower === 'video' ? 'Video Call' : 'Voice Call');
            const elapsed = Math.max(1, Math.round((Date.now() - callStartedAtMsRef.current) / 1000));
            setPostCallComplete((prev) => prev || { endedBy: endedByRole || 'astrologer', durationSecs: elapsed });
          }
        }
      }
    });
    return () => unsubscribe();
  }, [roomID, hasActiveIdentity, router, userData, user, isEmbedMode, paramRole, astroSessionId, isAstrologerRoleState]);

  useEffect(() => {
    let zp: any = null;
    let isCancelled = false;
    let switchedToFallback = false;
    let loginWatchInterval: any = null;
    const origConsoleError = console.error;

    const destroyZegoOnly = () => {
      try {
        if (zpRef.current) {
          zpRef.current.destroy();
          zpRef.current = null;
        }
      } catch {}
      try {
        if (zp) {
          zp.destroy();
          zp = null;
        }
      } catch {}
    };

    const destroyCallMedia = () => {
      if (loginWatchInterval) {
        clearInterval(loginWatchInterval);
        loginWatchInterval = null;
      }
      destroyZegoOnly();
      try {
        document.querySelectorAll('audio, video').forEach((el: any) => {
          el.pause?.();
          if (el.srcObject && typeof el.srcObject.getTracks === 'function') {
            el.srcObject.getTracks().forEach((t: MediaStreamTrack) => t.stop());
          }
          el.srcObject = null;
        });
      } catch {}
    };

    if (typeof window !== 'undefined') {
      (window as any).__apStopCallAudio = destroyCallMedia;
      window.addEventListener('pagehide', destroyCallMedia);
      window.addEventListener('beforeunload', destroyCallMedia);
    }

    const initZego = async () => {
      // In mobile WebView embed mode (?embed=1) or verified Astrologer OTP session, identity comes via params or astro_verified_session
      if (!hasActiveIdentity || !containerRef.current || !roomID || isCancelled) return;

      let fetchedDuration = paramDuration > 0 ? paramDuration : 5; // default 5 mins
      let consultationId: string | null = null;
      let resolvedAstrologerRole =
        paramRole === 'astrologer' ||
        (paramRole !== 'customer' &&
          (Boolean(astroSessionId) ||
            window.location.href.includes('astrologer') ||
            userData?.role === 'astrologer'));
      let isCustomer = !resolvedAstrologerRole;
      let isAudioCall = paramType === 'call' || paramType === 'audio';
      let cId: string | null = null;

      const triggerStartBillingOnce = async (cid: string | null, custFlag: boolean) => {
        if (!custFlag || !cid || useNativeBilling || startBillingTriggeredRef.current) return;
        startBillingTriggeredRef.current = true;
        try {
          await fetch('/api/start-call-billing', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ consultationId: cid }),
          });
        } catch (error) {
          console.error('Error starting billing:', error);
        }
      };

      const triggerWebRtcFallback = (reason: string) => {
        if (isCancelled || switchedToFallback) return;
        switchedToFallback = true;
        if (loginWatchInterval) {
          clearInterval(loginWatchInterval);
          loginWatchInterval = null;
        }
        origConsoleError.call(console, '[Call] Switching to direct WebRTC fallback:', reason);
        destroyZegoOnly();
        if (containerRef.current) {
          containerRef.current.innerHTML = '';
        }
        setRtcAudioOnly(isAudioCall);
        callStartedAtMsRef.current = acceptedAtMsRef.current || Date.now();
        setUseWebRtcFallback(true);
        isJoinedRef.current = true;
        setIsJoined(true);
        const computedLeft =
          acceptedAtMsRef.current && Math.abs(Date.now() - acceptedAtMsRef.current) < 120000
            ? Math.max(1, Math.ceil((acceptedAtMsRef.current + fetchedDuration * 60 * 1000 - Date.now()) / 1000))
            : fetchedDuration * 60;
        setInitialTimeLeft((prev) => (prev !== null ? prev : computedLeft));
      };

      try {
        // Dynamically import Zego to avoid SSR issues
        const { ZegoUIKitPrebuilt } = await import('@zegocloud/zego-uikit-prebuilt');
        if (isCancelled) return;

        // Fetch consultation to get duration and customer ID
        const q = query(collection(db, 'consultations'), where('roomID', '==', roomID));
        const querySnapshot = await getDocs(q);
        if (isCancelled) return;

        if (!querySnapshot.empty) {
          const docData = querySnapshot.docs[0].data();
          consultationId = querySnapshot.docs[0].id;
          if (paramRole === 'astrologer') {
            resolvedAstrologerRole = true;
          } else if (paramRole === 'customer') {
            resolvedAstrologerRole = false;
          } else if (
            docData.astrologerId &&
            ((astroSessionId && docData.astrologerId === astroSessionId) ||
              (user?.uid && docData.astrologerId === user.uid))
          ) {
            resolvedAstrologerRole = true;
          } else if (user?.uid && docData.customerId === user.uid) {
            resolvedAstrologerRole = false;
          }
          isCustomer = !resolvedAstrologerRole;
          setIsAstrologerRoleState(resolvedAstrologerRole);
          cId = docData.customerId || null;
          setConsultationBirthInfo({
            name: docData.customerName || 'Customer',
            dob: docData.customerDob || '',
            tob: docData.customerTob || '',
            pob: docData.customerPob || '',
            gender: docData.customerGender || 'Male',
          });
          if (docData.duration) fetchedDuration = Number(docData.duration) || fetchedDuration;
          if (docData.acceptedAt) {
            const parsedAccepted = Date.parse(String(docData.acceptedAt));
            if (Number.isFinite(parsedAccepted)) acceptedAtMsRef.current = parsedAccepted;
          }
          if (docData.type === 'call' || docData.type === 'audio' || docData.type === 'voice') {
            isAudioCall = true;
          } else if (docData.type === 'video') {
            isAudioCall = false;
          }

          // If consultation has already ended, do not join
          if (
            docData.status === 'completed' ||
            docData.status === 'cancelled' ||
            docData.status === 'declined'
          ) {
            if (isEmbedMode && typeof window !== 'undefined' && (window as any).ReactNativeWebView) {
              (window as any).ReactNativeWebView.postMessage(JSON.stringify({ type: 'CALL_ENDED' }));
              return;
            }
            toast.info('This consultation call has already ended.');
            router.push(resolvedAstrologerRole ? '/astrologer-dashboard' : '/');
            return;
          }
        }
        setDurationLimit(fetchedDuration);
        setActiveConsultationId(consultationId);
        setIsCustomerRole(isCustomer);
        setIsAstrologerRoleState(resolvedAstrologerRole);
        setTargetCustomerId(cId);
        setRtcAudioOnly(isAudioCall);
        callStartedAtMsRef.current = acceptedAtMsRef.current || Date.now();
        if (!querySnapshot.empty) {
          const d = querySnapshot.docs[0].data();
          if (d?.astrologerId) setConsultAstrologerId(String(d.astrologerId));
          if (d?.astrologerName) setConsultAstrologerName(String(d.astrologerName));
          setConsultServiceType(isAudioCall ? 'Voice Call' : 'Video Call');
        }
        setRtcUserName(
          paramName ||
            (resolvedAstrologerRole ? astroSessionNameRef.current : '') ||
            userDataRef.current?.name ||
            userRef.current?.displayName ||
            userRef.current?.email ||
            'User'
        );

        // Fetch dynamic platform settings FIRST so Admin Panel updates work without rebuilding
        const dbSettings = await getSettings();
        if (isCancelled || !containerRef.current) return;
        const rawAppId = dbSettings?.zegoAppId || process.env.NEXT_PUBLIC_ZEGOCLOUD_APP_ID;
        const serverSecret =
          dbSettings?.zegoServerSecret || process.env.NEXT_PUBLIC_ZEGOCLOUD_SERVER_SECRET;

        if (
          !rawAppId ||
          !serverSecret ||
          rawAppId === '123456789' ||
          rawAppId === '1951519898' ||
          serverSecret === 'PLACEHOLDER_SECRET'
        ) {
          triggerWebRtcFallback('ZegoCloud AppID unconfigured or retired (switching to direct WebRTC)');
          return;
        }

        const appID = parseInt(rawAppId.toString(), 10);

        const baseUid = userRef.current?.uid || astroSessionId || paramUid || `app_${paramRole || 'user'}`;
        // Add a random string to userID so reconnection never triggers duplicate login kick
        const uniqueUserID = `${baseUid}_${Math.floor(Math.random() * 10000)}`;

        const userName =
          paramName ||
          (resolvedAstrologerRole ? astroSessionNameRef.current : '') ||
          userDataRef.current?.name ||
          userRef.current?.displayName ||
          userRef.current?.email ||
          'User';
        setRtcUserName(userName);

        // Intercept Zego invalid-appid / loginRoom error before blocking modal ruins the session
        console.error = (...args: any[]) => {
          origConsoleError.apply(console, args);
          const msg = args
            .map((a) => (typeof a === 'string' ? a : (() => { try { return JSON.stringify(a); } catch { return ''; } })()))
            .join(' ');
          if (!isJoinedRef.current && /1001004|20012|appid invalid|invalid appid|login error/i.test(msg)) {
            setTimeout(() => triggerWebRtcFallback('Zego error: ' + msg.slice(0, 120)), 0);
          }
        };

        loginWatchInterval = setInterval(() => {
          if (isCancelled || switchedToFallback || isJoinedRef.current) return;
          const bodyText = document.body?.innerText || '';
          if (/1001004|Login room Failed|invalid appid/i.test(bodyText)) {
            triggerWebRtcFallback('Zego UIKit login room failed dialog detected');
          }
        }, 350);

        // Generate Kit Token
        const kitToken = ZegoUIKitPrebuilt.generateKitTokenForTest(
          appID,
          serverSecret,
          roomID as string,
          uniqueUserID,
          userName
        );

        // Create instance object from kit token
        if (isCancelled || !containerRef.current || switchedToFallback) return;
        zp = ZegoUIKitPrebuilt.create(kitToken);
        zpRef.current = zp;

        const isAstrologer = resolvedAstrologerRole;

        // Join room
        zp.joinRoom({
          container: containerRef.current,
          scenario: {
            mode: ZegoUIKitPrebuilt.OneONoneCall, // 1-on-1 call
          },
          showScreenSharingButton: false,
          turnOnMicrophoneWhenJoining: true,
          turnOnCameraWhenJoining: !isAudioCall,
          showMyCameraToggleButton: !isAudioCall,
          showPreJoinView: !isEmbedMode,
          onJoinRoom: async () => {
            if (switchedToFallback) return;
            isJoinedRef.current = true;
            if (loginWatchInterval) {
              clearInterval(loginWatchInterval);
              loginWatchInterval = null;
            }
            setIsJoined(true);
            if (fetchedDuration) {
              const computedLeft =
                acceptedAtMsRef.current && Math.abs(Date.now() - acceptedAtMsRef.current) < 120000
                  ? Math.max(1, Math.ceil((acceptedAtMsRef.current + fetchedDuration * 60 * 1000 - Date.now()) / 1000))
                  : fetchedDuration * 60;
              setInitialTimeLeft(computedLeft);
            }

            void triggerStartBillingOnce(consultationId, isCustomer);
          },
          onLeaveRoom: async () => {
            if (switchedToFallback) return;
            // If Zego never actually joined (e.g. failed with 1001004), switch to WebRTC instead of killing the call
            if (!isJoinedRef.current) {
              triggerWebRtcFallback('Zego left before joining');
              return;
            }
            endedLocallyRef.current = true;
            const localRole = isAstrologer ? 'astrologer' : 'customer';
            try {
              document.querySelectorAll('audio, video').forEach((el: any) => {
                el.pause?.();
                if (el.srcObject && typeof el.srcObject.getTracks === 'function') {
                  el.srcObject.getTracks().forEach((t: MediaStreamTrack) => t.stop());
                }
                el.srcObject = null;
              });
            } catch {}
            try {
              const q = query(collection(db, 'consultations'), where('roomID', '==', roomID));
              const querySnapshot = await getDocs(q);

              if (!querySnapshot.empty) {
                const docRef = doc(db, 'consultations', querySnapshot.docs[0].id);
                await updateDoc(docRef, {
                  status: 'completed',
                  endedBy: localRole,
                  completedAt: new Date().toISOString(),
                });
              }
              await setDoc(
                doc(db, 'webrtc_rooms', String(roomID)),
                { status: 'ended', endedBy: localRole, endedAt: new Date().toISOString() },
                { merge: true }
              );
            } catch (error) {
              console.error('Failed to update consultation status:', error);
            }

            if (isEmbedMode && typeof window !== 'undefined' && (window as any).ReactNativeWebView) {
              (window as any).ReactNativeWebView.postMessage(
                JSON.stringify({ type: 'CALL_ENDED', endedBy: localRole })
              );
              return;
            }

            // Redirect after leaving
            if (isAstrologer) {
              router.push('/astrologer-dashboard');
            } else {
              const elapsed = Math.max(1, Math.round((Date.now() - callStartedAtMsRef.current) / 1000));
              setPostCallComplete((prev) => prev || { endedBy: localRole, durationSecs: elapsed });
            }
          },
        });
      } catch (error) {
        triggerWebRtcFallback(String(error));
      }
    };

    if (!waitAuthLoading && hasActiveIdentity) {
      initZego();
    }

    return () => {
      isCancelled = true;
      console.error = origConsoleError;
      if (loginWatchInterval) clearInterval(loginWatchInterval);
      if (typeof window !== 'undefined') {
        window.removeEventListener('pagehide', destroyCallMedia);
        window.removeEventListener('beforeunload', destroyCallMedia);
        if ((window as any).__apStopCallAudio === destroyCallMedia) {
          delete (window as any).__apStopCallAudio;
        }
      }
      destroyCallMedia();
    };
  }, [roomID, waitAuthLoading, hasActiveIdentity, astroSessionId, isEmbedMode, paramRole, paramUid, paramName, paramType, paramDuration, useNativeBilling]);

  // Fetch Customer Profile & Reports for Astrologer during active call
  const computeCustomerBirthKundli = async (
    birthInput?: { name?: string; dob?: string; tob?: string; pob?: string; gender?: string } | null
  ) => {
    const repWithDob = customerReports.find((r) => normalizeBirthDobStr(r?.details?.dob));
    const resolvedName =
      (
        birthInput?.name ||
        consultationBirthInfo?.name ||
        customerDetails?.name ||
        repWithDob?.details?.name ||
        'Customer'
      )
        .toString()
        .trim() || 'Customer';
    const resolvedDob =
      normalizeBirthDobStr(birthInput?.dob) ||
      normalizeBirthDobStr(consultationBirthInfo?.dob) ||
      normalizeBirthDobStr(customerDetails?.dob) ||
      normalizeBirthDobStr(repWithDob?.details?.dob);
    const resolvedTob =
      (
        birthInput?.tob ||
        consultationBirthInfo?.tob ||
        customerDetails?.tob ||
        customerDetails?.birthTime ||
        customerDetails?.time ||
        repWithDob?.details?.time ||
        repWithDob?.details?.tob ||
        '12:00 PM'
      )
        .toString()
        .trim() || '12:00 PM';
    const resolvedPob =
      (
        birthInput?.pob ||
        consultationBirthInfo?.pob ||
        customerDetails?.pob ||
        customerDetails?.birthPlace ||
        customerDetails?.place ||
        repWithDob?.details?.place ||
        repWithDob?.details?.pob ||
        'New Delhi, India'
      )
        .toString()
        .trim() || 'New Delhi, India';
    const resolvedGender =
      (
        birthInput?.gender ||
        consultationBirthInfo?.gender ||
        customerDetails?.gender ||
        repWithDob?.details?.gender ||
        'Male'
      )
        .toString()
        .trim() || 'Male';

    if (birthInput || !editingCustomerBirthRef.current) {
      setBirthDraft({ name: resolvedName, dob: resolvedDob, tob: resolvedTob, pob: resolvedPob });
    }

    if (!resolvedDob) {
      setCustomerKundliChart(null);
      return;
    }

    setLoadingCustomerKundli(true);
    try {
      let chart = calculateBirthChartData(
        resolvedDob,
        resolvedTob,
        resolvedPob,
        '28.61',
        '77.20',
        resolvedName,
        resolvedGender
      );

      if (/^\d{4}-\d{2}-\d{2}$/.test(resolvedDob)) {
        try {
          const res = await fetch('/api/birth-chart/calculate', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
              dob: resolvedDob,
              tob: resolvedTob,
              pob: resolvedPob,
              name: resolvedName,
              gender: resolvedGender,
            }),
          });
          if (res.ok) {
            const apiJson = await res.json();
            if (apiJson?.success && apiJson?.ascendant && Array.isArray(apiJson?.planetaryPositions)) {
              const lat = apiJson.input?.latitude;
              const lon = apiJson.input?.longitude;
              if (lat !== undefined && lon !== undefined) {
                chart = calculateBirthChartData(
                  resolvedDob,
                  resolvedTob,
                  resolvedPob,
                  String(lat),
                  String(lon),
                  resolvedName,
                  resolvedGender
                );
              }
            }
          }
        } catch {}
      }
      setCustomerKundliChart(chart);
    } finally {
      setLoadingCustomerKundli(false);
    }
  };

  useEffect(() => {
    const canViewOwnOrCustomer =
      isAstrologerRoleState === true ||
      paramRole === 'astrologer' ||
      (Boolean(targetCustomerId) && targetCustomerId === user?.uid);
    if (canViewOwnOrCustomer && targetCustomerId) {
      fetchCustomerData(targetCustomerId);
    }
  }, [isAstrologerRoleState, paramRole, targetCustomerId, user?.uid]);

  useEffect(() => {
    if (consultationBirthInfo?.dob || customerDetails?.dob || customerReports.length > 0) {
      computeCustomerBirthKundli();
    }
  }, [consultationBirthInfo, customerDetails, customerReports]);

  const fetchCustomerData = async (cId: string) => {
    setLoadingCustomerReports(true);
    try {
      // 1. Fetch User Profile + Birth Profiles fallback
      let resolvedUserDetails: any = null;
      const userRef = doc(db, 'users', cId);
      const userSnap = await getDoc(userRef);
      if (userSnap.exists()) {
        resolvedUserDetails = { id: userSnap.id, ...userSnap.data() };
      }

      if (!resolvedUserDetails?.dob || !resolvedUserDetails?.tob || !resolvedUserDetails?.pob) {
        try {
          const bpRes = await fetch(`/api/birth-profiles?userId=${encodeURIComponent(cId)}`);
          if (bpRes.ok) {
            const bpData = await bpRes.json();
            const list = Array.isArray(bpData?.profiles) ? bpData.profiles : [];
            const activeBp = list.find((p: any) => p?.active && p?.dob) || list.find((p: any) => p?.dob);
            if (activeBp) {
              resolvedUserDetails = {
                ...(resolvedUserDetails || { id: cId }),
                name: resolvedUserDetails?.name || activeBp.name || 'Customer',
                dob: resolvedUserDetails?.dob || activeBp.dob || '',
                tob: resolvedUserDetails?.tob || resolvedUserDetails?.birthTime || activeBp.time || '',
                pob: resolvedUserDetails?.pob || resolvedUserDetails?.birthPlace || resolvedUserDetails?.place || activeBp.place || '',
                gender: resolvedUserDetails?.gender || activeBp.gender || '',
              };
            }
          }
        } catch {}
      }

      if (resolvedUserDetails) {
        setCustomerDetails(resolvedUserDetails);
      }

      // 2. Fetch Customer's Completed Reports
      const q = query(collection(db, 'service_requests'), where('userId', '==', cId));
      const querySnapshot = await getDocs(q);
      const fetched: any[] = [];
      querySnapshot.forEach((doc) => {
        fetched.push({ id: doc.id, ...doc.data() });
      });

      const sorted = fetched
        .filter((r) => !r.status || r.status === 'completed' || r.status === 'ready')
        .sort((a, b) => {
          const parseTime = (item: any) => {
            if (!item) return 0;
            const raw = item.createdAt ?? item.timestamp ?? item.date;
            if (!raw) return 0;
            if (typeof raw.toMillis === 'function') {
              try { const v = raw.toMillis(); if (!isNaN(v)) return v; } catch {}
            }
            if (typeof raw.toDate === 'function') {
              try { const d = raw.toDate(); if (!isNaN(d.getTime())) return d.getTime(); } catch {}
            }
            if (typeof raw === 'object' && typeof raw.seconds === 'number') {
              return raw.seconds * 1000;
            }
            const t = new Date(raw).getTime();
            return isNaN(t) ? 0 : t;
          };
          return parseTime(b) - parseTime(a);
        });

      setCustomerReports(sorted);
    } catch (err) {
      console.error('Error fetching customer data:', err);
    } finally {
      setLoadingCustomerReports(false);
    }
  };

  const handleTimeExpired = useCallback(() => {
    if (activeConsultationId && !useNativeBilling) {
      const docRef = doc(db, 'consultations', activeConsultationId);
      updateDoc(docRef, {
        status: 'completed',
        completedAt: new Date().toISOString(),
        endedBy: 'system',
      }).catch(console.error);
    }
    if (!useNativeBilling && roomID) {
      setDoc(
        doc(db, 'webrtc_rooms', String(roomID)),
        { status: 'ended', endedBy: 'system', endedAt: new Date().toISOString() },
        { merge: true }
      ).catch(() => {});
    }
    if (isEmbedMode && typeof window !== 'undefined' && (window as any).ReactNativeWebView) {
      (window as any).ReactNativeWebView.postMessage(JSON.stringify({ type: 'CALL_ENDED' }));
      return;
    }
    try {
      (window as any).__apSendRtcEnd?.();
      (window as any).__apStopCallAudio?.();
    } catch {}
    toast.info('Time limit completed. Your call session has ended.');
    const isAstrologer =
      paramRole === 'astrologer' ||
      window.location.href.includes('astrologer') ||
      userDataRef.current?.role === 'astrologer';
    if (isAstrologer) {
      routerRef.current.push('/astrologer-dashboard');
    } else {
      const elapsed = Math.max(1, Math.round((Date.now() - callStartedAtMsRef.current) / 1000));
      setPostCallComplete((prev) => prev || { endedBy: 'system', durationSecs: elapsed });
    }
  }, [activeConsultationId, useNativeBilling, roomID, isEmbedMode, paramRole]);

  // Separate 60-second billing interval (for Web calls; mobile handles billing natively when nativeBilling=1)
  useEffect(() => {
    if (!isJoined || !isCustomerRole || useNativeBilling || !activeConsultationId) return;

    const billingTimer = setInterval(async () => {
      try {
        const res = await fetch('/api/deduct-minute', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ consultationId: activeConsultationId }),
        });

        if (res.status === 402) {
          if (roomID) {
            setDoc(
              doc(db, 'webrtc_rooms', String(roomID)),
              { status: 'ended', endedBy: 'system', endedAt: new Date().toISOString() },
              { merge: true }
            ).catch(() => {});
          }
          const docRef = doc(db, 'consultations', activeConsultationId);
          await updateDoc(docRef, { status: 'completed', endedBy: 'system' }).catch(console.error);
          try {
            (window as any).__apSendRtcEnd?.();
            (window as any).__apStopCallAudio?.();
          } catch {}
          if (isEmbedMode && typeof window !== 'undefined' && (window as any).ReactNativeWebView) {
            (window as any).ReactNativeWebView.postMessage(
              JSON.stringify({ type: 'CALL_ENDED', endedBy: 'system' })
            );
            return;
          }
          toast.error('Your wallet balance is exhausted. The call has ended.');
          const isAstrologer =
            paramRole === 'astrologer' ||
            window.location.href.includes('astrologer') ||
            userData?.role === 'astrologer';
          if (isAstrologer) {
            router.push('/astrologer-dashboard');
          } else {
            const elapsed = Math.max(1, Math.round((Date.now() - callStartedAtMsRef.current) / 1000));
            setPostCallComplete((prev) => prev || { endedBy: 'system', durationSecs: elapsed });
          }
        }
      } catch (e) {
        console.error('Failed to deduct minute', e);
      }
    }, 60000);

    return () => clearInterval(billingTimer);
  }, [isJoined, isCustomerRole, useNativeBilling, activeConsultationId, router, userData, paramRole]);

  if (waitAuthLoading) {
    return (
      <div className="min-h-screen bg-background flex flex-col items-center justify-center">
        <Loader2 className="animate-spin text-[#C9952B] mb-4" size={48} />
        <p className="text-muted-foreground">Preparing your secure session...</p>
      </div>
    );
  }

  if (!hasActiveIdentity) {
    return (
      <div className="min-h-screen bg-background flex flex-col items-center justify-center">
        <p className="text-muted-foreground">Please log in to join the call.</p>
        <button onClick={() => router.push('/')} className="mt-4 text-[#C9952B]">
          Return Home
        </button>
      </div>
    );
  }

  if (initFailed) {
    return (
      <div className="min-h-screen bg-background flex flex-col items-center justify-center p-6 text-center">
        <div className="bg-red-500/10 text-red-500 p-4 rounded-xl border border-red-500/20 max-w-md">
          <h2 className="font-bold text-xl mb-2">Connection Error</h2>
          <p className="text-sm opacity-80 mb-4">
            Could not initialize the secure connection. Please make sure the ZegoCloud API keys are
            configured properly.
          </p>
          <button
            onClick={() => router.back()}
            className="px-4 py-2 bg-red-500 text-white rounded-lg text-sm font-semibold hover:bg-red-600 transition-colors"
          >
            Go Back
          </button>
        </div>
      </div>
    );
  }

  const isAstrologerUser =
    isAstrologerRoleState !== null
      ? isAstrologerRoleState
      : paramRole === 'astrologer' ||
        (paramRole !== 'customer' &&
          (Boolean(astroSessionId) ||
            window.location.href.includes('astrologer') ||
            userData?.role === 'astrologer'));

  return (
    <div className="h-screen w-full bg-black overflow-hidden flex flex-col relative">
      {!isEmbedMode && isJoined && (
        <div className="absolute top-3 sm:top-4 left-1/2 -translate-x-1/2 z-[9999] max-w-[calc(100vw-1rem)] bg-black/80 backdrop-blur-md px-3 sm:px-6 py-2 rounded-2xl sm:rounded-full border border-white/20 shadow-xl flex flex-wrap items-center justify-center gap-2 sm:gap-4">
          <CallCountdownPill
            initialSeconds={initialTimeLeft}
            isJoined={isJoined}
            onExpire={handleTimeExpired}
          />

          {/* In-Call Birth Kundli (Both Customer & Astrologer) & Customer Reports (Astrologer) */}
          {(targetCustomerId || consultationBirthInfo || !isAstrologerUser) && (
            <button
              onClick={() => {
                setDrawerTab('kundli');
                setShowReportsDrawer(true);
                const cIdToLoad = targetCustomerId || (!isAstrologerUser ? user?.uid : null);
                if (cIdToLoad && !customerDetails) fetchCustomerData(cIdToLoad);
              }}
              className="px-3 sm:px-3.5 py-1.5 bg-amber-500/20 hover:bg-amber-500/30 text-amber-200 border border-[#C9952B]/60 font-semibold text-xs rounded-full transition-all shadow-lg flex items-center gap-1.5 cursor-pointer"
            >
              <Compass size={14} className="text-[#C9952B]" />
              <span>Birth Kundli</span>
            </button>
          )}
          {isAstrologerUser && targetCustomerId && (
            <button
              onClick={() => {
                setDrawerTab('reports');
                setShowReportsDrawer(true);
                fetchCustomerData(targetCustomerId);
              }}
              className="px-3 sm:px-3.5 py-1.5 bg-[#C9952B] hover:bg-[#b08020] text-white font-semibold text-xs rounded-full transition-all shadow-lg flex items-center gap-1.5 cursor-pointer"
            >
              <FileText size={14} />
              <span>Reports</span>
              {customerReports.length > 0 && (
                <span className="bg-black/40 text-white text-[10px] px-1.5 py-0.5 rounded-full font-bold">
                  {customerReports.length}
                </span>
              )}
            </button>
          )}

          <button
            onClick={async () => {
              endedLocallyRef.current = true;
              const localRole = isAstrologerUser ? 'astrologer' : 'customer';
              try {
                (window as any).__apSendRtcEnd?.();
                (window as any).__apStopCallAudio?.();
              } catch {}
              if (activeConsultationId) {
                try {
                  const docRef = doc(db, 'consultations', activeConsultationId);
                  await updateDoc(docRef, {
                    status: 'completed',
                    endedBy: localRole,
                    completedAt: new Date().toISOString(),
                  });
                } catch (e) {
                  console.error(e);
                }
              }
              try {
                await setDoc(
                  doc(db, 'webrtc_rooms', String(roomID)),
                  { status: 'ended', endedBy: localRole, endedAt: new Date().toISOString() },
                  { merge: true }
                );
              } catch {}
              if (isEmbedMode && typeof window !== 'undefined' && (window as any).ReactNativeWebView) {
                (window as any).ReactNativeWebView.postMessage(
                  JSON.stringify({ type: 'CALL_ENDED', endedBy: localRole })
                );
                return;
              }
              if (isAstrologerUser) {
                router.push('/astrologer-dashboard');
              } else {
                const elapsed = Math.max(1, Math.round((Date.now() - callStartedAtMsRef.current) / 1000));
                setPostCallComplete({ endedBy: localRole, durationSecs: elapsed });
              }
            }}
            className="px-3 py-1 bg-red-600 hover:bg-red-700 text-white font-semibold text-xs rounded-full transition-colors cursor-pointer"
          >
            End Call
          </button>
        </div>
      )}

      {/* Main Zego Video / Audio Container or Built-in WebRTC Fallback */}
      {useWebRtcFallback ? (
        <div className="w-full h-full flex-1" style={{ width: '100vw', height: '100vh' }}>
          <WebRtcFallbackRoom
            roomID={String(roomID)}
            role={isAstrologerUser ? 'astrologer' : 'customer'}
            userName={rtcUserName}
            isAudioCall={rtcAudioOnly}
            onPeerConnected={async () => {
              if (!activeConsultationId || isAstrologerUser || useNativeBilling || startBillingTriggeredRef.current) {
                return;
              }
              startBillingTriggeredRef.current = true;
              try {
                await fetch('/api/start-call-billing', {
                  method: 'POST',
                  headers: { 'Content-Type': 'application/json' },
                  body: JSON.stringify({ consultationId: activeConsultationId }),
                });
              } catch (error) {
                console.error('Error starting billing:', error);
              }
            }}
            onPeerEnded={(endedBy) => {
              endedLocallyRef.current = true;
              if (isEmbedMode && typeof window !== 'undefined' && (window as any).ReactNativeWebView) {
                (window as any).ReactNativeWebView.postMessage(
                  JSON.stringify({ type: 'PEER_ENDED', endedBy: endedBy || undefined })
                );
                return;
              }
              toast.info(
                endedBy === 'astrologer'
                  ? 'Astrologer ended the consultation call.'
                  : endedBy === 'customer'
                  ? 'Customer ended the consultation call.'
                  : 'The consultation call has ended.'
              );
              if (isAstrologerUser) {
                router.push('/astrologer-dashboard');
              } else {
                const elapsed = Math.max(1, Math.round((Date.now() - callStartedAtMsRef.current) / 1000));
                setPostCallComplete((prev) => prev || { endedBy: endedBy || 'astrologer', durationSecs: elapsed });
              }
            }}
            onEndCall={async () => {
              endedLocallyRef.current = true;
              const localRole = isAstrologerUser ? 'astrologer' : 'customer';
              if (activeConsultationId) {
                try {
                  const docRef = doc(db, 'consultations', activeConsultationId);
                  await updateDoc(docRef, {
                    status: 'completed',
                    endedBy: localRole,
                    completedAt: new Date().toISOString(),
                  });
                } catch {}
              }
              try {
                await setDoc(
                  doc(db, 'webrtc_rooms', String(roomID)),
                  { status: 'ended', endedBy: localRole, endedAt: new Date().toISOString() },
                  { merge: true }
                );
              } catch {}
              if (isEmbedMode && typeof window !== 'undefined' && (window as any).ReactNativeWebView) {
                (window as any).ReactNativeWebView.postMessage(
                  JSON.stringify({ type: 'CALL_ENDED', endedBy: localRole })
                );
                return;
              }
              if (isAstrologerUser) {
                router.push('/astrologer-dashboard');
              } else {
                const elapsed = Math.max(1, Math.round((Date.now() - callStartedAtMsRef.current) / 1000));
                setPostCallComplete((prev) => prev || { endedBy: localRole, durationSecs: elapsed });
              }
            }}
          />
        </div>
      ) : (
        <div
          ref={containerRef}
          className="w-full h-full flex-1"
          style={{ width: '100vw', height: '100vh' }}
        />
      )}

      {/* Slide-Over Side Drawer for Customer Birth Kundli, Profile & Reports (Astrologer Only) */}
      <AnimatePresence>
        {showReportsDrawer && (
          <div
            onKeyDown={(e) => e.stopPropagation()}
            onKeyUp={(e) => e.stopPropagation()}
            onKeyPress={(e) => e.stopPropagation()}
            className="fixed inset-0 z-[99999] flex justify-end bg-black/60 backdrop-blur-sm"
          >
            <motion.div
              initial={{ x: '100%' }}
              animate={{ x: 0 }}
              exit={{ x: '100%' }}
              transition={{ type: 'spring', damping: 25, stiffness: 250 }}
              className="w-full max-w-2xl h-full bg-[#0f1117] border-l border-white/10 shadow-2xl flex flex-col overflow-hidden text-foreground"
            >
              {/* Drawer Header */}
              <div className="p-4 sm:p-5 border-b border-white/10 flex items-center justify-between bg-black/40">
                <div className="flex items-center gap-3">
                  <div className="w-10 h-10 rounded-full gold-gradient-bg flex items-center justify-center text-white font-bold">
                    <User size={20} />
                  </div>
                  <div>
                    <h3 className="font-bold text-base text-white">
                      {customerKundliChart?.name || customerDetails?.name || consultationBirthInfo?.name || (isAstrologerUser ? 'Customer Profile' : 'My Birth Kundli')}
                    </h3>
                    <span className="inline-block px-2 py-0.5 rounded text-[10px] font-semibold bg-emerald-500/20 text-emerald-400 border border-emerald-500/30">
                      {isAstrologerUser
                        ? 'Live Call Session Access (Audio/Video Stays Active)'
                        : 'Live Birth Kundli View (Call Stays Active)'}
                    </span>
                  </div>
                </div>

                <button
                  onClick={() => setShowReportsDrawer(false)}
                  className="p-2 rounded-full hover:bg-white/10 text-white/70 hover:text-white transition-colors"
                >
                  <X size={20} />
                </button>
              </div>

              {/* Drawer Mode Tabs: Birth Kundli (+ Reports for Astrologer) */}
              <div className="px-4 sm:px-5 pt-3 pb-2 border-b border-white/10 bg-black/20 flex gap-2">
                <button
                  onClick={() => setDrawerTab('kundli')}
                  className={`flex-1 py-2 px-3 rounded-xl text-xs font-bold flex items-center justify-center gap-1.5 transition-all cursor-pointer ${
                    drawerTab === 'kundli'
                      ? 'bg-[#C9952B] text-black shadow'
                      : 'bg-white/5 text-white/70 hover:bg-white/10'
                  }`}
                >
                  <Compass size={14} />
                  {isAstrologerUser ? 'Customer Birth Kundli' : 'Your Birth Kundli'}
                </button>
                {isAstrologerUser && (
                  <button
                    onClick={() => setDrawerTab('reports')}
                    className={`flex-1 py-2 px-3 rounded-xl text-xs font-bold flex items-center justify-center gap-1.5 transition-all cursor-pointer ${
                      drawerTab === 'reports'
                        ? 'bg-[#C9952B] text-black shadow'
                        : 'bg-white/5 text-white/70 hover:bg-white/10'
                    }`}
                  >
                    <FileText size={14} />
                    Reports ({customerReports.length})
                  </button>
                )}
              </div>

              {/* Drawer Content */}
              <div className="flex-1 overflow-y-auto p-4 sm:p-5 space-y-5 custom-scrollbar">
                {drawerTab === 'kundli' ? (
                  <div className="space-y-4">
                    {/* Customer Birth Summary & Edit Controls */}
                    <div className="p-4 rounded-2xl bg-white/5 border border-[#C9952B]/30 space-y-3">
                      <div className="flex items-center justify-between gap-2">
                        <div>
                          <h4 className="text-xs font-bold uppercase tracking-wider text-[#C9952B]">
                            Customer Birth Details
                          </h4>
                          <p className="text-xs text-white/80 mt-1 flex flex-wrap items-center gap-3">
                            <span className="flex items-center gap-1">
                              <Calendar size={12} className="text-[#C9952B]" />
                              {customerKundliChart?.dob || birthDraft.dob || 'DOB Not Provided'}
                            </span>
                            <span className="flex items-center gap-1">
                              <Clock size={12} className="text-[#C9952B]" />
                              {customerKundliChart?.tob || birthDraft.tob || '12:00 PM'}
                            </span>
                            <span className="flex items-center gap-1">
                              <MapPin size={12} className="text-[#C9952B]" />
                              {customerKundliChart?.pob || birthDraft.pob || 'Not Provided'}
                            </span>
                          </p>
                        </div>
                        <button
                          onClick={() => setEditingCustomerBirth((prev) => !prev)}
                          className="px-2.5 py-1.5 rounded-lg bg-white/10 hover:bg-white/20 text-amber-200 text-xs font-semibold flex items-center gap-1 cursor-pointer"
                        >
                          <Edit3 size={12} />
                          {editingCustomerBirth ? 'Close' : 'Edit'}
                        </button>
                      </div>

                      {editingCustomerBirth && (
                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 pt-2 border-t border-white/10">
                          <input
                            type="text"
                            value={birthDraft.name}
                            onChange={(e) => setBirthDraft((p) => ({ ...p, name: e.target.value }))}
                            placeholder="Name"
                            className="px-3 py-2 rounded-lg bg-black/40 border border-white/15 text-xs text-white"
                          />
                          <input
                            type="date"
                            value={/^\d{4}-\d{2}-\d{2}$/.test(birthDraft.dob) ? birthDraft.dob : ''}
                            onChange={(e) => setBirthDraft((p) => ({ ...p, dob: e.target.value }))}
                            className="px-3 py-2 rounded-lg bg-black/40 border border-white/15 text-xs text-white"
                          />
                          <input
                            type="text"
                            value={birthDraft.tob}
                            onChange={(e) => setBirthDraft((p) => ({ ...p, tob: e.target.value }))}
                            placeholder="Time (e.g. 08:30 AM)"
                            className="px-3 py-2 rounded-lg bg-black/40 border border-white/15 text-xs text-white"
                          />
                          <input
                            type="text"
                            value={birthDraft.pob}
                            onChange={(e) => setBirthDraft((p) => ({ ...p, pob: e.target.value }))}
                            placeholder="Birth Place (City)"
                            className="px-3 py-2 rounded-lg bg-black/40 border border-white/15 text-xs text-white"
                          />
                          <button
                            onClick={() => {
                              setEditingCustomerBirth(false);
                              computeCustomerBirthKundli(birthDraft);
                            }}
                            className="sm:col-span-2 py-2 rounded-lg bg-[#C9952B] text-black text-xs font-bold hover:bg-[#d8a437] cursor-pointer"
                          >
                            Calculate Customer Birth Kundli
                          </button>
                        </div>
                      )}

                      {customerKundliChart && (
                        <div className="flex flex-wrap gap-2 pt-1 text-[11px]">
                          <span className="px-2.5 py-1 rounded-full bg-amber-500/15 text-amber-300 border border-amber-500/30 font-semibold">
                            Lagna: {customerKundliChart.ascendant}
                          </span>
                          <span className="px-2.5 py-1 rounded-full bg-white/10 text-white border border-white/15 font-semibold">
                            Rashi: {customerKundliChart.moonSign}
                          </span>
                          <span className="px-2.5 py-1 rounded-full bg-white/10 text-white border border-white/15 font-semibold">
                            Nakshatra: {customerKundliChart.nakshatra} (P{customerKundliChart.nakshatraPada})
                          </span>
                          {customerKundliChart.dasha && (
                            <span className="px-2.5 py-1 rounded-full bg-emerald-500/15 text-emerald-300 border border-emerald-500/30 font-semibold">
                              Dasha: {customerKundliChart.dasha.currentMahadasha} / {customerKundliChart.dasha.currentAntardasha}
                            </span>
                          )}
                        </div>
                      )}
                    </div>

                    {loadingCustomerKundli ? (
                      <div className="py-14 flex flex-col items-center justify-center text-white/60 text-xs gap-2">
                        <Loader2 className="animate-spin text-[#C9952B]" size={26} />
                        Calculating Birth Kundli...
                      </div>
                    ) : customerKundliChart ? (
                      <>
                        {/* D1 / D9 Switcher */}
                        <div className="flex gap-2">
                          <button
                            onClick={() => setKundliChartDiv('D1')}
                            className={`px-3 py-1.5 rounded-lg text-xs font-bold cursor-pointer ${
                              kundliChartDiv === 'D1'
                                ? 'bg-amber-500/25 text-amber-200 border border-[#C9952B]'
                                : 'bg-white/5 text-white/60 border border-white/10'
                            }`}
                          >
                            D1 Rashi Chakra
                          </button>
                          <button
                            onClick={() => setKundliChartDiv('D9')}
                            className={`px-3 py-1.5 rounded-lg text-xs font-bold cursor-pointer ${
                              kundliChartDiv === 'D9'
                                ? 'bg-amber-500/25 text-amber-200 border border-[#C9952B]'
                                : 'bg-white/5 text-white/60 border border-white/10'
                            }`}
                          >
                            D9 Navamsha
                          </button>
                        </div>

                        <VedicSquareChart
                          chartData={customerKundliChart}
                          chartType={kundliChartDiv}
                        />

                        {/* Planetary Degrees Table */}
                        {Array.isArray(customerKundliChart.planetaryDegrees) && (
                          <div className="p-4 rounded-2xl bg-white/5 border border-white/10">
                            <h4 className="text-xs font-bold uppercase tracking-wider text-[#C9952B] mb-2.5">
                              Planetary Positions (Lahiri Ephemeris)
                            </h4>
                            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 text-xs">
                              {customerKundliChart.planetaryDegrees.map((pl: any, idx: number) => (
                                <div
                                  key={idx}
                                  className="px-3 py-2 rounded-xl bg-black/30 border border-white/10 flex items-center justify-between"
                                >
                                  <div>
                                    <span className="font-bold text-white">{pl.planet}</span>
                                    <span className="text-white/55 text-[11px] block">
                                      {pl.rashi} • H{pl.house} {pl.nakshatra ? `• ${pl.nakshatra}` : ''}
                                    </span>
                                  </div>
                                  <span className="text-amber-300 font-mono text-[11px]">
                                    {pl.degree} {pl.status && pl.status !== 'Neutral' ? `(${pl.status})` : ''}
                                  </span>
                                </div>
                              ))}
                            </div>
                          </div>
                        )}
                      </>
                    ) : (
                      <div className="p-8 rounded-2xl bg-white/5 border border-white/10 text-center space-y-3">
                        <Compass size={32} className="mx-auto text-[#C9952B]/70" />
                        <p className="text-sm font-semibold text-white">
                          Customer Birth Date Not Found
                        </p>
                        <p className="text-xs text-white/60">
                          Click Edit above to enter the customer&apos;s Date, Time, and Place of Birth live during the call.
                        </p>
                      </div>
                    )}
                  </div>
                ) : (
                  <>
                {/* Customer Details Card */}
                {(customerDetails || consultationBirthInfo) && (
                  <div className="p-4 rounded-2xl bg-white/5 border border-white/10 space-y-2">
                    <h4 className="text-xs font-bold uppercase tracking-wider text-[#C9952B] mb-3">
                      Customer Bio & Birth Info
                    </h4>
                    <div className="grid grid-cols-2 gap-3 text-xs">
                      <div>
                        <span className="text-white/50 block">Name</span>
                        <span className="font-semibold text-white">
                          {customerDetails?.name || consultationBirthInfo?.name || 'N/A'}
                        </span>
                      </div>
                      <div>
                        <span className="text-white/50 block">Date of Birth</span>
                        <span className="font-semibold text-white">
                          {customerDetails?.dob || consultationBirthInfo?.dob || 'N/A'}
                        </span>
                      </div>
                      <div>
                        <span className="text-white/50 block">Time of Birth</span>
                        <span className="font-semibold text-white">
                          {customerDetails?.tob || customerDetails?.birthTime || consultationBirthInfo?.tob || '12:00 PM'}
                        </span>
                      </div>
                      <div>
                        <span className="text-white/50 block">Place of Birth</span>
                        <span className="font-semibold text-white">
                          {customerDetails?.pob || customerDetails?.birthPlace || customerDetails?.place || consultationBirthInfo?.pob || 'N/A'}
                        </span>
                      </div>
                      {customerDetails?.phone && (
                        <div>
                          <span className="text-white/50 block">Phone</span>
                          <span className="font-semibold text-white flex items-center gap-1">
                            <Phone size={10} className="text-[#C9952B]" /> {customerDetails.phone}
                          </span>
                        </div>
                      )}
                      {customerDetails?.email && (
                        <div className="col-span-2">
                          <span className="text-white/50 block">Email</span>
                          <span className="font-semibold text-white flex items-center gap-1 truncate">
                            <Mail size={10} className="text-[#C9952B]" /> {customerDetails.email}
                          </span>
                        </div>
                      )}
                    </div>
                  </div>
                )}

                {/* Customer Reports List Section */}
                <div>
                  <div className="flex items-center justify-between mb-4">
                    <h4 className="text-sm font-bold text-white flex items-center gap-2">
                      <FileText size={16} className="text-[#C9952B]" />
                      Customer Generated Reports ({customerReports.length})
                    </h4>
                    <button
                      onClick={() => targetCustomerId && fetchCustomerData(targetCustomerId)}
                      className="text-[11px] text-[#C9952B] hover:underline font-semibold"
                    >
                      Refresh
                    </button>
                  </div>

                  {loadingCustomerReports ? (
                    <div className="flex flex-col items-center justify-center py-12 text-white/50 text-xs gap-2">
                      <Loader2 className="animate-spin text-[#C9952B]" size={24} />
                      Fetching customer reports...
                    </div>
                  ) : customerReports.length === 0 ? (
                    <div className="p-8 rounded-2xl bg-white/5 border border-white/10 text-center space-y-2">
                      <FileText size={32} className="mx-auto text-white/30" />
                      <p className="text-sm font-semibold text-white/80">
                        No reports generated yet
                      </p>
                      <p className="text-xs text-white/50">
                        This customer hasn't purchased or generated reports on the platform.
                      </p>
                    </div>
                  ) : (
                    <div className="space-y-3">
                      {customerReports.map((rep) => (
                        <div
                          key={rep.id}
                          className="p-4 rounded-2xl bg-white/5 hover:bg-white/10 border border-white/10 transition-all flex items-center justify-between gap-3 group"
                        >
                          <div className="space-y-1 overflow-hidden">
                            <div className="flex items-center gap-2">
                              <Sparkles size={14} className="text-[#C9952B] shrink-0" />
                              <h5 className="font-bold text-sm text-white truncate">
                                {rep.type || 'Custom Astrological Report'}
                              </h5>
                            </div>
                            {rep.details?.dob && (
                              <p className="text-[11px] text-white/60">
                                Details: {rep.details.dob} | {rep.details.time || ''} |{' '}
                                {rep.details.place || ''}
                              </p>
                            )}
                          </div>

                          <button
                            onClick={() => setSelectedReport(rep)}
                            className="px-3 py-1.5 rounded-xl gold-gradient-bg text-white text-xs font-semibold flex items-center gap-1 shadow-md hover:opacity-90 transition-opacity shrink-0 cursor-pointer"
                          >
                            <Eye size={12} /> View Report
                          </button>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
                  </>
                )}
              </div>

              {/* Drawer Footer Notice */}
              <div className="p-4 border-t border-white/10 bg-black/40 text-[11px] text-white/50 text-center">
                🔒 Temporary access enabled only during active call session. Access expires upon
                disconnect.
              </div>
            </motion.div>
          </div>
        )}
      </AnimatePresence>

      {/* Selected Report Content Modal (Over Zego Call) */}
      <AnimatePresence>
        {selectedReport && (
          <div
            onKeyDown={(e) => e.stopPropagation()}
            onKeyUp={(e) => e.stopPropagation()}
            onKeyPress={(e) => e.stopPropagation()}
            className="fixed inset-0 z-[100000] flex items-center justify-center p-4 bg-black/80 backdrop-blur-md"
          >
            <motion.div
              initial={{ opacity: 0, scale: 0.95 }}
              animate={{ opacity: 1, scale: 1 }}
              exit={{ opacity: 0, scale: 0.95 }}
              className="relative w-full max-w-2xl max-h-[80vh] bg-[#141721] border border-white/15 rounded-3xl shadow-2xl flex flex-col overflow-hidden text-foreground"
            >
              {/* Report Modal Header */}
              <div className="p-5 border-b border-white/10 flex items-center justify-between bg-black/40">
                <div>
                  <h3 className="text-lg font-bold text-white">{selectedReport.type}</h3>
                  {selectedReport.details?.dob && (
                    <p className="text-xs text-white/60 mt-0.5">
                      Target: {selectedReport.details.dob}{' '}
                      {selectedReport.details.place ? `| ${selectedReport.details.place}` : ''}
                    </p>
                  )}
                </div>
                <button
                  onClick={() => setSelectedReport(null)}
                  className="p-2 rounded-full hover:bg-white/10 text-white/70 hover:text-white transition-colors"
                >
                  <X size={18} />
                </button>
              </div>

              {/* Report Modal Body */}
              <div className="flex-1 overflow-y-auto p-6 space-y-4 custom-scrollbar text-sm text-white/90">
                {(() => {
                  try {
                    const data = JSON.parse(selectedReport.reportContent);
                    if (data && data.recommendationTitle) {
                      return (
                        <div className="space-y-4">
                          <div className="p-4 rounded-2xl bg-[#C9952B]/10 border border-[#C9952B]/30">
                            <span className="text-xs text-[#C9952B] font-bold uppercase tracking-wider block mb-1">
                              {data.recommendationTitle}
                            </span>
                            <h4 className="text-xl font-bold text-white mb-1">
                              {data.recommendationName}
                            </h4>
                            <p className="text-xs text-white/70">{data.timing}</p>
                          </div>

                          {data.materials && (
                            <div className="p-4 rounded-2xl bg-white/5 border border-white/10">
                              <h5 className="text-xs font-bold text-[#C9952B] uppercase mb-1">
                                Materials / Requirements
                              </h5>
                              <p className="text-xs leading-relaxed text-white/80">
                                {data.materials}
                              </p>
                            </div>
                          )}

                          {(data.astrologicalAnalysis || data.description) && (
                            <div className="p-4 rounded-2xl bg-white/5 border border-white/10">
                              <h5 className="text-xs font-bold text-[#C9952B] uppercase mb-1">
                                Astrological Analysis
                              </h5>
                              <p className="text-xs leading-relaxed whitespace-pre-wrap text-white/80">
                                {data.astrologicalAnalysis || data.description}
                              </p>
                            </div>
                          )}

                          {data.procedure && (
                            <div className="p-4 rounded-2xl bg-white/5 border border-white/10">
                              <h5 className="text-xs font-bold text-[#C9952B] uppercase mb-1">
                                Procedure
                              </h5>
                              <p className="text-xs leading-relaxed whitespace-pre-wrap text-white/80">
                                {data.procedure}
                              </p>
                            </div>
                          )}
                        </div>
                      );
                    }
                  } catch (e) {}

                  return (
                    <div className="whitespace-pre-wrap text-xs leading-relaxed text-white/80 space-y-2">
                      {selectedReport.reportContent}
                    </div>
                  );
                })()}
              </div>

              {/* Report Modal Footer */}
              <div className="p-4 border-t border-white/10 bg-black/40 flex justify-end">
                <button
                  onClick={() => setSelectedReport(null)}
                  className="px-4 py-2 rounded-xl bg-white/10 hover:bg-white/20 text-white font-semibold text-xs transition-colors"
                >
                  Close Report
                </button>
              </div>
            </motion.div>
          </div>
        )}
      </AnimatePresence>

      {/* Post-Call Review & Return to Astrologer Profile Modal (Customer Web Flow Parity) */}
      {postCallComplete && !isAstrologerUser && !isEmbedMode && (
        <div className="fixed inset-0 z-[100001] flex items-center justify-center p-4 bg-black/85 backdrop-blur-md">
          <div className="w-full max-w-md rounded-3xl bg-[#141721] border border-[#C9952B]/40 p-6 shadow-2xl space-y-5 text-white">
            <div className="text-center space-y-2">
              <div className="w-14 h-14 mx-auto rounded-full bg-emerald-500/15 border border-emerald-500/35 flex items-center justify-center text-emerald-400">
                <ShieldCheck size={28} />
              </div>
              <h2 className="text-xl font-bold">Consultation Completed</h2>
              <p className="text-xs text-white/70">
                Session with <span className="text-[#F6D075] font-semibold">{consultAstrologerName}</span> ·{' '}
                {Math.floor(postCallComplete.durationSecs / 60)
                  .toString()
                  .padStart(2, '0')}
                :{(postCallComplete.durationSecs % 60).toString().padStart(2, '0')} mins
              </p>
            </div>

            <div className="p-4 rounded-2xl bg-white/5 border border-white/10 space-y-3">
              <p className="text-xs font-semibold text-center text-white/90">
                Rate Your Consultation Experience
              </p>
              <div className="flex items-center justify-center gap-2">
                {[1, 2, 3, 4, 5].map((s) => (
                  <button
                    key={s}
                    type="button"
                    onClick={() => setReviewRating(s)}
                    className="p-1.5 rounded-lg hover:bg-white/10 transition-transform active:scale-95 cursor-pointer"
                    aria-label={`Rate ${s} stars`}
                  >
                    <Star
                      size={26}
                      className={s <= reviewRating ? 'text-[#F6D075]' : 'text-white/25'}
                      fill={s <= reviewRating ? '#F6D075' : 'none'}
                    />
                  </button>
                ))}
              </div>
              <textarea
                value={reviewComment}
                onChange={(e) => setReviewComment(e.target.value)}
                rows={3}
                placeholder={`Share your feedback about ${consultAstrologerName}...`}
                className="w-full rounded-xl bg-black/40 border border-white/15 px-3 py-2.5 text-xs text-white placeholder:text-white/40 focus:outline-none focus:border-[#C9952B]"
              />
            </div>

            <div className="flex flex-col gap-2.5">
              <button
                type="button"
                disabled={isSubmittingReview}
                onClick={async () => {
                  setIsSubmittingReview(true);
                  try {
                    await fetch('/api/app-dynamic/reviews', {
                      method: 'POST',
                      headers: { 'Content-Type': 'application/json' },
                      body: JSON.stringify({
                        astrologerId: consultAstrologerId || 'astrologer',
                        astrologerName: consultAstrologerName,
                        customerId: user?.uid || '',
                        customerName: userData?.name || user?.displayName || 'Customer',
                        rating: reviewRating,
                        reviewText: reviewComment.trim() || 'Great Vedic consultation!',
                        serviceType: consultServiceType,
                      }),
                    });
                    toast.success('Thank you! Your review has been submitted.');
                  } catch {
                    // Non-fatal
                  } finally {
                    setIsSubmittingReview(false);
                    router.push(
                      consultAstrologerId
                        ? `/astrologer/${consultAstrologerId}`
                        : '/talk-to-astrologer'
                    );
                  }
                }}
                className="w-full py-3 rounded-xl font-bold text-sm gold-gradient-bg text-[#1c1917] hover:opacity-95 disabled:opacity-60 transition-all cursor-pointer"
              >
                {isSubmittingReview ? 'Submitting Review...' : 'Submit Review & View Astrologer'}
              </button>
              <button
                type="button"
                disabled={isSubmittingReview}
                onClick={() =>
                  router.push(
                    consultAstrologerId
                      ? `/astrologer/${consultAstrologerId}`
                      : '/talk-to-astrologer'
                  )
                }
                className="w-full py-2.5 rounded-xl text-xs font-semibold text-white/75 bg-white/5 hover:bg-white/10 border border-white/10 transition-colors cursor-pointer"
              >
                Skip &amp; Return to Astrologer Profile
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
