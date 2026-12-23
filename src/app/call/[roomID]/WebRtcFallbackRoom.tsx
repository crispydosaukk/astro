'use client';

import React, { useEffect, useRef, useState } from 'react';
import { Mic, MicOff, Video, VideoOff, PhoneOff, RefreshCw } from 'lucide-react';
import {
  collection,
  doc,
  getDoc,
  getDocs,
  onSnapshot,
  setDoc,
  addDoc,
  serverTimestamp,
} from 'firebase/firestore';
import { db } from '@/lib/firebase/config';

interface WebRtcFallbackRoomProps {
  roomID: string;
  role: 'customer' | 'astrologer';
  userName: string;
  isAudioCall: boolean;
  onEndCall: () => void;
  onPeerEnded?: (endedBy?: string) => void;
  onPeerConnected?: () => void;
}

const DEFAULT_ICE_SERVERS: RTCIceServer[] = [
  { urls: 'stun:stun.l.google.com:19302' },
  { urls: 'stun:stun1.l.google.com:19302' },
  { urls: 'stun:stun2.l.google.com:19302' },
  { urls: 'stun:stun3.l.google.com:19302' },
  { urls: 'stun:stun4.l.google.com:19302' },
  { urls: 'stun:global.stun.twilio.com:3478' },
  { urls: 'stun:stun.cloudflare.com:3478' },
];

async function fetchDynamicIceConfig(): Promise<RTCConfiguration> {
  let iceServers = [...DEFAULT_ICE_SERVERS];
  try {
    const res = await fetch('/api/ice-servers', {
      cache: 'no-store',
      signal: typeof AbortSignal !== 'undefined' && AbortSignal.timeout ? AbortSignal.timeout(1800) : undefined,
    });
    if (res.ok) {
      const json = await res.json();
      if (Array.isArray(json?.iceServers) && json.iceServers.length > 0) {
        iceServers = [...json.iceServers, ...DEFAULT_ICE_SERVERS];
        return {
          iceServers,
          iceCandidatePoolSize: 4,
          bundlePolicy: 'max-bundle',
          rtcpMuxPolicy: 'require',
        };
      }
    }
  } catch {}

  try {
    const snap = await getDoc(doc(db, 'settings', 'general'));
    const rawIce = snap.exists() ? snap.data()?.webrtcIceServers : null;
    const parsed =
      typeof rawIce === 'string' ? JSON.parse(rawIce) : Array.isArray(rawIce) ? rawIce : null;
    if (Array.isArray(parsed) && parsed.length > 0) {
      iceServers = [...parsed, ...DEFAULT_ICE_SERVERS];
    }
  } catch {}
  return {
    iceServers,
    iceCandidatePoolSize: 4,
    bundlePolicy: 'max-bundle',
    rtcpMuxPolicy: 'require',
  };
}

export default function WebRtcFallbackRoom({
  roomID,
  role,
  userName,
  isAudioCall,
  onEndCall,
  onPeerEnded,
  onPeerConnected,
}: WebRtcFallbackRoomProps) {
  const localVideoRef = useRef<HTMLVideoElement | null>(null);
  const remoteVideoRef = useRef<HTMLVideoElement | null>(null);
  const remoteAudioRef = useRef<HTMLAudioElement | null>(null);
  const pcRef = useRef<RTCPeerConnection | null>(null);
  const localStreamRef = useRef<MediaStream | null>(null);
  const remoteStreamRef = useRef<MediaStream | null>(null);
  const dataChannelRef = useRef<RTCDataChannel | null>(null);
  const audioKeepAliveCtxRef = useRef<AudioContext | null>(null);
  const onPeerEndedRef = useRef(onPeerEnded);
  onPeerEndedRef.current = onPeerEnded;
  const onEndCallRef = useRef(onEndCall);
  onEndCallRef.current = onEndCall;
  const onPeerConnectedRef = useRef(onPeerConnected);
  onPeerConnectedRef.current = onPeerConnected;
  const userNameRef = useRef(userName);
  userNameRef.current = userName;

  const [statusText, setStatusText] = useState('Connecting camera & microphone...');
  const [peerConnected, setPeerConnected] = useState(false);
  const [hasRemoteVideo, setHasRemoteVideo] = useState(false);
  const [micMuted, setMicMuted] = useState(false);
  const [camOff, setCamOff] = useState(isAudioCall);
  const [facingMode, setFacingMode] = useState<'user' | 'environment'>('user');
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [audioUnlockNeeded, setAudioUnlockNeeded] = useState(false);

  const micMutedRef = useRef(false);
  micMutedRef.current = micMuted;

  useEffect(() => {
    let cancelled = false;
    let ending = false;
    const unsubs: Array<() => void> = [];
    const seenCandidates = new Set<string>();
    const pendingRemoteIce: RTCIceCandidateInit[] = [];
    const futureIceByEpoch = new Map<number, Array<{ id: string; cand: RTCIceCandidateInit }>>();
    let offerEpoch = 0;
    let appliedAnswerEpoch = 0;
    let lastRestartReqAt = 0;
    let isRestartingIce = false;
    let iceRestartCount = 0;
    let lastIceRestartAt = 0;
    let connectedAtMs = 0;
    let hadInboundMedia = false;
    let lastFlowOkAt = 0;
    let lastInboundAudioBytes = -1;
    let lastOutboundAudioBytes = -1;
    let inboundStallTicks = 0;
    let outboundStallTicks = 0;
    let micRecovering = false;
    let peerConnectedFired = false;
    let keepAliveTimer: any = null;
    let watchdogTimer: any = null;
    let disconnectedTimer: any = null;
    let wakeLockSentinel: any = null;

    const acquireWakeLock = async () => {
      try {
        const wl = (navigator as any)?.wakeLock;
        if (wl?.request && !wakeLockSentinel) {
          wakeLockSentinel = await wl.request('screen');
          wakeLockSentinel?.addEventListener?.('release', () => {
            wakeLockSentinel = null;
          });
        }
      } catch {}
    };

    const startAudioContextKeepAlive = () => {
      try {
        const Ctx = (window as any).AudioContext || (window as any).webkitAudioContext;
        if (!Ctx || audioKeepAliveCtxRef.current) return;
        const ctx: AudioContext = new Ctx();
        audioKeepAliveCtxRef.current = ctx;
        const osc = ctx.createOscillator();
        const gain = ctx.createGain();
        gain.gain.value = 0.00001;
        osc.frequency.value = 30;
        osc.connect(gain);
        gain.connect(ctx.destination);
        osc.start();
        if (ctx.state === 'suspended') {
          ctx.resume().catch(() => {});
        }
      } catch {}
    };

    const attemptPlayMedia = () => {
      try {
        const ctx = audioKeepAliveCtxRef.current;
        if (ctx && ctx.state === 'suspended') {
          ctx.resume().catch(() => {});
        }
      } catch {}

      const stream = remoteStreamRef.current;
      if (!stream) return;

      if (!isAudioCall && remoteVideoRef.current) {
        const vidEl = remoteVideoRef.current;
        if (vidEl.srcObject !== stream) {
          vidEl.srcObject = stream;
        }
        // Keep remote audio separate from muted-autoplay <video> when unmuted autoplay fails
        if (remoteAudioRef.current) {
          const audioOnly = new MediaStream(stream.getAudioTracks());
          if (audioOnly.getAudioTracks().length > 0 && remoteAudioRef.current.srcObject !== audioOnly) {
            remoteAudioRef.current.srcObject = audioOnly;
          }
        }
        vidEl.muted = true;
        vidEl.play?.().catch(() => {});

        if (remoteAudioRef.current && remoteAudioRef.current.srcObject) {
          remoteAudioRef.current.muted = false;
          remoteAudioRef.current.volume = 1.0;
          const p = remoteAudioRef.current.play?.();
          if (p && typeof p.then === 'function') {
            p.then(() => setAudioUnlockNeeded(false)).catch(() => setAudioUnlockNeeded(true));
          }
        }
      } else if (remoteAudioRef.current) {
        const audEl = remoteAudioRef.current;
        if (audEl.srcObject !== stream) {
          audEl.srcObject = stream;
        }
        audEl.muted = false;
        audEl.volume = 1.0;
        const p = audEl.play?.();
        if (p && typeof p.then === 'function') {
          p.then(() => setAudioUnlockNeeded(false)).catch(() => setAudioUnlockNeeded(true));
        }
      }
    };

    const onGlobalUserGesture = () => {
      startAudioContextKeepAlive();
      attemptPlayMedia();
    };

    const cleanupMedia = () => {
      if (keepAliveTimer) {
        clearInterval(keepAliveTimer);
        keepAliveTimer = null;
      }
      if (watchdogTimer) {
        clearInterval(watchdogTimer);
        watchdogTimer = null;
      }
      if (disconnectedTimer) {
        clearTimeout(disconnectedTimer);
        disconnectedTimer = null;
      }
      try {
        wakeLockSentinel?.release?.().catch?.(() => {});
        wakeLockSentinel = null;
      } catch {}
      try {
        audioKeepAliveCtxRef.current?.close?.().catch?.(() => {});
        audioKeepAliveCtxRef.current = null;
      } catch {}
      try {
        dataChannelRef.current?.close();
        dataChannelRef.current = null;
      } catch {}
      try {
        unsubs.forEach((u) => u());
      } catch {}
      try {
        localStreamRef.current?.getTracks().forEach((t) => t.stop());
        localStreamRef.current = null;
      } catch {}
      try {
        pcRef.current?.close();
        pcRef.current = null;
      } catch {}
      try {
        if (localVideoRef.current) localVideoRef.current.srcObject = null;
        if (remoteVideoRef.current) remoteVideoRef.current.srcObject = null;
        if (remoteAudioRef.current) remoteAudioRef.current.srcObject = null;
        remoteStreamRef.current = null;
      } catch {}
    };

    const handlePeerDisconnect = (endedBy?: string) => {
      if (ending || cancelled) return;
      ending = true;
      setStatusText(
        endedBy === 'customer'
          ? 'Customer ended the call'
          : endedBy === 'astrologer'
          ? 'Astrologer ended the call'
          : 'Call ended'
      );
      setPeerConnected(false);
      cleanupMedia();
      if (onPeerEndedRef.current) {
        onPeerEndedRef.current(endedBy);
      } else {
        onEndCallRef.current();
      }
    };

    const onVisibilityChange = () => {
      if (!document.hidden && !cancelled && !ending) {
        acquireWakeLock();
        const ctx = audioKeepAliveCtxRef.current;
        if (ctx && ctx.state === 'suspended') {
          ctx.resume().catch(() => {});
        }
        attemptPlayMedia();
      }
    };

    if (typeof window !== 'undefined') {
      (window as any).__apStopCallAudio = cleanupMedia;
      (window as any).__apSendRtcEnd = () => {
        try {
          if (dataChannelRef.current?.readyState === 'open') {
            dataChannelRef.current.send(JSON.stringify({ t: 'CALL_ENDED', endedBy: role }));
          }
        } catch {}
      };
      window.addEventListener('pagehide', cleanupMedia);
      window.addEventListener('beforeunload', cleanupMedia);
      document.addEventListener('visibilitychange', onVisibilityChange);
      document.addEventListener('pointerdown', onGlobalUserGesture, { passive: true });
      document.addEventListener('touchstart', onGlobalUserGesture, { passive: true });
      document.addEventListener('keydown', onGlobalUserGesture, { passive: true });
    }

    const startRtc = async () => {
      try {
        acquireWakeLock();
        let stream: MediaStream;
        try {
          stream = await navigator.mediaDevices.getUserMedia({
            audio: { echoCancellation: true, noiseSuppression: true, autoGainControl: true },
            video: isAudioCall ? false : { facingMode },
          });
        } catch (mediaErr) {
          if (!isAudioCall) {
            stream = await navigator.mediaDevices.getUserMedia({
              audio: { echoCancellation: true, noiseSuppression: true, autoGainControl: true },
              video: false,
            });
            setCamOff(true);
          } else {
            throw mediaErr;
          }
        }
        if (cancelled) {
          stream.getTracks().forEach((t) => t.stop());
          return;
        }
        startAudioContextKeepAlive();
        localStreamRef.current = stream;
        if (localVideoRef.current && !isAudioCall && stream.getVideoTracks().length > 0) {
          localVideoRef.current.srcObject = stream;
        }

        const rtcConfig = await fetchDynamicIceConfig();
        if (cancelled) {
          stream.getTracks().forEach((t) => t.stop());
          return;
        }

        const pc = new RTCPeerConnection(rtcConfig);
        pcRef.current = pc;

        stream.getTracks().forEach((track) => {
          pc.addTrack(track, stream);
        });

        const remoteStream = new MediaStream();
        remoteStreamRef.current = remoteStream;
        pc.ontrack = (event) => {
          const addUnique = (t: MediaStreamTrack) => {
            if (t.kind === 'audio') t.enabled = true;
            if (t.kind === 'video') setHasRemoteVideo(true);
            if (!remoteStream.getTracks().some((rt) => rt.id === t.id)) {
              remoteStream.addTrack(t);
            }
          };
          event.streams.forEach((s) => s.getTracks().forEach(addUnique));
          if (event.track) addUnique(event.track);
          attemptPlayMedia();
        };

        const roomRef = doc(db, 'webrtc_rooms', roomID);
        const offerCandidatesCol = collection(roomRef, 'offerCandidates');
        const answerCandidatesCol = collection(roomRef, 'answerCandidates');

        const flushRemoteCandidates = async () => {
          if (!pc.remoteDescription) return;
          const epochsToFlush = offerEpoch ? [offerEpoch, 0] : [0];
          for (const epKey of Array.from(futureIceByEpoch.keys())) {
            if (offerEpoch && epKey > 0 && epKey < offerEpoch) {
              futureIceByEpoch.delete(epKey);
            }
          }
          for (const epKey of epochsToFlush) {
            const buffered = futureIceByEpoch.get(epKey) || [];
            if (buffered.length > 0) {
              futureIceByEpoch.delete(epKey);
              buffered.forEach((entry) => {
                seenCandidates.add(entry.id);
                pendingRemoteIce.push(entry.cand);
              });
            }
          }
          while (pendingRemoteIce.length > 0) {
            const c = pendingRemoteIce.shift()!;
            try {
              await pc.addIceCandidate(new RTCIceCandidate(c));
            } catch {}
          }
        };

        const queueCandidateForEpoch = async (docId: string, d: any) => {
          const candEpoch = Number(d?.epoch || 0);
          if (offerEpoch && candEpoch && candEpoch < offerEpoch) {
            seenCandidates.add(docId);
            return;
          }
          if (!pc.remoteDescription || !offerEpoch || (candEpoch && candEpoch !== offerEpoch)) {
            const key = candEpoch || 0;
            const list = futureIceByEpoch.get(key) || [];
            if (!list.some((item) => item.id === docId)) {
              list.push({ id: docId, cand: d as RTCIceCandidateInit });
              futureIceByEpoch.set(key, list);
            }
            return;
          }
          seenCandidates.add(docId);
          try {
            await pc.addIceCandidate(new RTCIceCandidate(d));
          } catch {}
        };

        const performCustomerIceRestart = async () => {
          const now = Date.now();
          if (
            cancelled ||
            ending ||
            role !== 'customer' ||
            iceRestartCount >= 8 ||
            (isRestartingIce && now - lastIceRestartAt < 8000) ||
            now - lastIceRestartAt < 8000
          ) {
            return;
          }
          isRestartingIce = true;
          lastIceRestartAt = now;
          iceRestartCount += 1;
          try {
            offerEpoch = Math.max(Date.now(), offerEpoch + 1);
            pendingRemoteIce.length = 0;
            const offer = await pc.createOffer({
              offerToReceiveAudio: true,
              offerToReceiveVideo: !isAudioCall,
              iceRestart: true,
            });
            await pc.setLocalDescription(offer);
            await setDoc(
              roomRef,
              {
                roomID,
                epoch: offerEpoch,
                status: 'active',
                offer: { type: offer.type, sdp: offer.sdp, epoch: offerEpoch },
                answer: null,
                customerName: userNameRef.current,
                updatedAt: serverTimestamp(),
              },
              { merge: true }
            );
          } catch {
            isRestartingIce = false;
          }
        };

        const requestIceRestart = () => {
          if (cancelled || ending) return;
          if (role === 'customer') {
            performCustomerIceRestart();
            return;
          }
          try {
            if (dataChannelRef.current?.readyState === 'open') {
              dataChannelRef.current.send(JSON.stringify({ t: 'NEED_ICE_RESTART', ts: Date.now() }));
            }
          } catch {}
          setDoc(roomRef, { restartRequestedAt: Date.now() }, { merge: true }).catch(() => {});
        };

        const recoverMicTrackIfEnded = async () => {
          if (cancelled || ending || micMutedRef.current || micRecovering || !pcRef.current) return;
          const curAudio = localStreamRef.current?.getAudioTracks?.()?.[0];
          if (curAudio && curAudio.readyState === 'live') {
            if (!curAudio.enabled) curAudio.enabled = true;
            return;
          }
          micRecovering = true;
          try {
            const fresh = await navigator.mediaDevices.getUserMedia({
              audio: { echoCancellation: true, noiseSuppression: true, autoGainControl: true },
              video: false,
            });
            const freshTrack = fresh.getAudioTracks()[0];
            if (!freshTrack || cancelled || ending || !pcRef.current) return;
            freshTrack.enabled = !micMutedRef.current;
            if (localStreamRef.current) {
              if (curAudio) {
                try {
                  localStreamRef.current.removeTrack(curAudio);
                  curAudio.stop();
                } catch {}
              }
              localStreamRef.current.addTrack(freshTrack);
            } else {
              localStreamRef.current = fresh;
            }
            const sender = pcRef.current.getSenders().find((s) => (s.track ? s.track.kind === 'audio' : true));
            if (sender?.replaceTrack) {
              await sender.replaceTrack(freshTrack);
            } else {
              pcRef.current.addTrack(freshTrack, localStreamRef.current);
            }
          } catch {} finally {
            micRecovering = false;
          }
        };

        const startMediaAndRtpWatchdog = () => {
          if (watchdogTimer) clearInterval(watchdogTimer);
          watchdogTimer = setInterval(async () => {
            if (cancelled || ending || !pcRef.current) return;
            try {
              const ctx = audioKeepAliveCtxRef.current;
              if (ctx && ctx.state === 'suspended') {
                ctx.resume().catch(() => {});
              }
              if (remoteStreamRef.current) {
                remoteStreamRef.current.getAudioTracks().forEach((t) => {
                  if (!t.enabled) t.enabled = true;
                });
                if (remoteAudioRef.current?.paused) {
                  attemptPlayMedia();
                }
              }
            } catch {}

            recoverMicTrackIfEnded();

            try {
              const stats = await pcRef.current.getStats();
              if (cancelled || ending || !pcRef.current) return;
              let inBytes = 0;
              let outBytes = 0;
              let hasIn = false;
              let hasOut = false;
              stats.forEach((report: any) => {
                if (!report) return;
                const k = report.kind || report.mediaType;
                if (report.type === 'inbound-rtp' && k === 'audio') {
                  hasIn = true;
                  inBytes += Number(report.bytesReceived || 0);
                } else if (report.type === 'outbound-rtp' && k === 'audio') {
                  hasOut = true;
                  outBytes += Number(report.bytesSent || 0);
                }
              });

              const now = Date.now();
              if (hasIn && inBytes > 0) hadInboundMedia = true;
              if (hasIn && lastInboundAudioBytes >= 0) {
                if (inBytes > lastInboundAudioBytes) {
                  inboundStallTicks = 0;
                  lastFlowOkAt = now;
                } else if (hadInboundMedia) {
                  inboundStallTicks += 1;
                }
              }
              if (hasIn) lastInboundAudioBytes = inBytes;

              if (hasOut && lastOutboundAudioBytes >= 0) {
                if (outBytes > lastOutboundAudioBytes) {
                  outboundStallTicks = 0;
                  lastFlowOkAt = now;
                } else if (!micMutedRef.current && connectedAtMs && now - connectedAtMs > 6000) {
                  outboundStallTicks += 1;
                }
              }
              if (hasOut) lastOutboundAudioBytes = outBytes;

              if (lastFlowOkAt && now - lastFlowOkAt < 4000 && iceRestartCount > 0 && now - lastIceRestartAt > 15000) {
                iceRestartCount = 0;
              }

              if ((inboundStallTicks >= 4 || outboundStallTicks >= 4) && (hadInboundMedia || (connectedAtMs && now - connectedAtMs > 12000))) {
                inboundStallTicks = 0;
                outboundStallTicks = 0;
                attemptPlayMedia();
                requestIceRestart();
              }
            } catch {}
          }, 2000);
        };

        const attachDataChannel = (ch: RTCDataChannel) => {
          dataChannelRef.current = ch;
          ch.onopen = () => {
            if (keepAliveTimer) clearInterval(keepAliveTimer);
            keepAliveTimer = setInterval(() => {
              if (cancelled || ending) return;
              try {
                if (dataChannelRef.current?.readyState === 'open') {
                  dataChannelRef.current.send(JSON.stringify({ t: 'ping', ts: Date.now() }));
                }
              } catch {}
            }, 4000);
          };
          ch.onmessage = (ev) => {
            try {
              const msg = JSON.parse(String(ev.data || '{}'));
              if (msg.t === 'CALL_ENDED') {
                handlePeerDisconnect(msg.endedBy);
              } else if (msg.t === 'NEED_ICE_RESTART' && role === 'customer') {
                performCustomerIceRestart();
              }
            } catch {}
          };
        };

        if (role === 'customer') {
          attachDataChannel(pc.createDataChannel('keepalive', { ordered: true }));
        } else {
          pc.ondatachannel = (ev) => {
            if (ev.channel) attachDataChannel(ev.channel);
          };
        }

        const handleState = (st: string) => {
          if (cancelled || ending) return;
          if (st === 'connected' || st === 'completed') {
            if (disconnectedTimer) {
              clearTimeout(disconnectedTimer);
              disconnectedTimer = null;
            }
            if (!connectedAtMs) connectedAtMs = Date.now();
            lastFlowOkAt = Date.now();
            isRestartingIce = false;
            iceRestartCount = 0;
            setPeerConnected(true);
            setStatusText('Connected');
            attemptPlayMedia();
            if (!peerConnectedFired) {
              peerConnectedFired = true;
              onPeerConnectedRef.current?.();
            }
          } else if (st === 'disconnected') {
            if (!disconnectedTimer) {
              disconnectedTimer = setTimeout(() => {
                disconnectedTimer = null;
                if (cancelled || ending) return;
                if (pc.iceConnectionState === 'disconnected' || pc.iceConnectionState === 'failed') {
                  setPeerConnected(false);
                  setStatusText('Reconnecting audio/video...');
                  requestIceRestart();
                }
              }, 3500);
            }
          } else if (st === 'failed') {
            if (disconnectedTimer) {
              clearTimeout(disconnectedTimer);
              disconnectedTimer = null;
            }
            setPeerConnected(false);
            setStatusText(
              iceRestartCount >= 3
                ? 'Reconnecting across mobile network... Check Wi-Fi/Cellular signal'
                : 'Reconnecting audio/video...'
            );
            requestIceRestart();
          }
        };

        pc.oniceconnectionstatechange = () => handleState(pc.iceConnectionState);
        pc.onconnectionstatechange = () => {
          if (pc.connectionState === 'connected' || pc.connectionState === 'failed') {
            handleState(pc.connectionState);
          }
        };

        pc.onicecandidate = async (event) => {
          if (!event.candidate || cancelled) return;
          const payload = {
            ...event.candidate.toJSON(),
            epoch: offerEpoch,
            ts: Date.now(),
          };
          try {
            await addDoc(role === 'customer' ? offerCandidatesCol : answerCandidatesCol, payload);
          } catch {}
        };

        startMediaAndRtpWatchdog();

        if (role === 'customer') {
          try {
            const existingSnap = await getDoc(roomRef);
            if (existingSnap.exists()) {
              const ex = existingSnap.data();
              if (ex?.status === 'ended' && ex?.endedBy !== role) {
                handlePeerDisconnect(ex.endedBy);
                return;
              }
            }
          } catch {}
          offerEpoch = Date.now();
          lastIceRestartAt = offerEpoch;
          setStatusText('Waiting for astrologer to join room...');
          const offer = await pc.createOffer({
            offerToReceiveAudio: true,
            offerToReceiveVideo: !isAudioCall,
          });
          await pc.setLocalDescription(offer);

          await setDoc(roomRef, {
            roomID,
            epoch: offerEpoch,
            status: 'active',
            offer: { type: offer.type, sdp: offer.sdp, epoch: offerEpoch },
            answer: null,
            customerName: userNameRef.current,
            updatedAt: serverTimestamp(),
          });

          const unsubRoom = onSnapshot(roomRef, async (snap) => {
            const data = snap.data();
            if (!data || cancelled || ending) return;
            if (data.status === 'ended' && data.endedBy !== role) {
              handlePeerDisconnect(data.endedBy);
              return;
            }
            const reqRestartAt = Number(data.restartRequestedAt || 0);
            if (reqRestartAt && reqRestartAt > lastRestartReqAt) {
              lastRestartReqAt = reqRestartAt;
              performCustomerIceRestart();
              return;
            }
            if (!data.answer) return;
            const ansEpoch = Number(data.answer.epoch || offerEpoch);
            if (ansEpoch !== offerEpoch || appliedAnswerEpoch === ansEpoch) return;
            appliedAnswerEpoch = ansEpoch;
            isRestartingIce = false;
            try {
              await pc.setRemoteDescription(
                new RTCSessionDescription({ type: data.answer.type, sdp: data.answer.sdp })
              );
              await flushRemoteCandidates();
            } catch {}
          });
          unsubs.push(unsubRoom);

          const unsubCand = onSnapshot(answerCandidatesCol, async (snap) => {
            for (const change of snap.docChanges()) {
              if (change.type !== 'added' || seenCandidates.has(change.doc.id)) continue;
              await queueCandidateForEpoch(change.doc.id, change.doc.data());
            }
          });
          unsubs.push(unsubCand);
        } else {
          // Astrologer acts as Answerer
          setStatusText('Joining live customer stream...');
          let answeredEpoch = 0;

          const handleOffer = async (data: any) => {
            if (!data || cancelled || ending) return;
            if (data.status === 'ended' && data.endedBy !== role) {
              handlePeerDisconnect(data.endedBy);
              return;
            }
            if (!data.offer) return;
            const ep = Number(data.offer.epoch || data.epoch || 0);
            if (answeredEpoch && ep <= answeredEpoch) return;
            answeredEpoch = ep;
            offerEpoch = ep;
            pendingRemoteIce.length = 0;
            try {
              await pc.setRemoteDescription(
                new RTCSessionDescription({ type: data.offer.type, sdp: data.offer.sdp })
              );
              const answer = await pc.createAnswer();
              await pc.setLocalDescription(answer);
              await setDoc(
                roomRef,
                {
                  answer: { type: answer.type, sdp: answer.sdp, epoch: ep },
                  astrologerName: userNameRef.current,
                  updatedAt: serverTimestamp(),
                },
                { merge: true }
              );
              const existingSnap = await getDocs(offerCandidatesCol);
              for (const docSnap of existingSnap.docs) {
                if (seenCandidates.has(docSnap.id)) continue;
                await queueCandidateForEpoch(docSnap.id, docSnap.data());
              }
              await flushRemoteCandidates();
            } catch {}
          };

          const unsubRoom = onSnapshot(roomRef, (snap) => {
            if (snap.exists()) {
              handleOffer(snap.data());
            }
          });
          unsubs.push(unsubRoom);

          const unsubCand = onSnapshot(offerCandidatesCol, async (snap) => {
            for (const change of snap.docChanges()) {
              if (change.type !== 'added' || seenCandidates.has(change.doc.id)) continue;
              await queueCandidateForEpoch(change.doc.id, change.doc.data());
            }
          });
          unsubs.push(unsubCand);
        }
      } catch (err: any) {
        if (!cancelled) {
          setErrorMsg(err?.message || 'Camera/Microphone permission is required to join this call.');
        }
      }
    };

    startRtc();

    return () => {
      cancelled = true;
      if (typeof window !== 'undefined') {
        window.removeEventListener('pagehide', cleanupMedia);
        window.removeEventListener('beforeunload', cleanupMedia);
        document.removeEventListener('visibilitychange', onVisibilityChange);
        document.removeEventListener('pointerdown', onGlobalUserGesture);
        document.removeEventListener('touchstart', onGlobalUserGesture);
        document.removeEventListener('keydown', onGlobalUserGesture);
        if ((window as any).__apSendRtcEnd) {
          delete (window as any).__apSendRtcEnd;
        }
      }
      cleanupMedia();
    };
  }, [roomID, role, isAudioCall]);

  const toggleMic = () => {
    const next = !micMuted;
    localStreamRef.current?.getAudioTracks().forEach((t) => {
      t.enabled = !next;
    });
    setMicMuted(next);
  };

  const toggleCam = () => {
    const next = !camOff;
    localStreamRef.current?.getVideoTracks().forEach((t) => {
      t.enabled = !next;
    });
    setCamOff(next);
  };

  const switchCamera = async () => {
    if (isAudioCall || !localStreamRef.current || !pcRef.current) return;
    const nextFacing = facingMode === 'user' ? 'environment' : 'user';
    try {
      const newStream = await navigator.mediaDevices.getUserMedia({ video: { facingMode: nextFacing } });
      const newTrack = newStream.getVideoTracks()[0];
      if (!newTrack) return;
      const oldTrack = localStreamRef.current.getVideoTracks()[0];
      const sender = pcRef.current.getSenders().find((s) => s.track?.kind === 'video');
      if (sender) await sender.replaceTrack(newTrack);
      if (oldTrack) {
        localStreamRef.current.removeTrack(oldTrack);
        oldTrack.stop();
      }
      localStreamRef.current.addTrack(newTrack);
      if (localVideoRef.current) localVideoRef.current.srcObject = localStreamRef.current;
      setFacingMode(nextFacing);
    } catch {}
  };

  const handleUnlockAudio = () => {
    try {
      const ctx = audioKeepAliveCtxRef.current;
      if (ctx && ctx.state === 'suspended') {
        ctx.resume().catch(() => {});
      }
    } catch {}
    const targetEl = remoteAudioRef.current || remoteVideoRef.current;
    if (!targetEl) {
      setAudioUnlockNeeded(false);
      return;
    }
    try {
      targetEl.muted = false;
      targetEl.volume = 1.0;
      const p = targetEl.play?.();
      if (p && typeof p.then === 'function') {
        p.then(() => setAudioUnlockNeeded(false)).catch(() => {});
      } else {
        setAudioUnlockNeeded(false);
      }
    } catch {}
  };

  return (
    <div
      onClick={audioUnlockNeeded ? handleUnlockAudio : undefined}
      className="relative w-full h-full bg-[#060B16] flex flex-col items-center justify-center overflow-hidden"
    >
      <audio ref={remoteAudioRef} autoPlay playsInline className="hidden" />

      {audioUnlockNeeded && (
        <button
          type="button"
          onClick={handleUnlockAudio}
          className="absolute top-16 left-1/2 -translate-x-1/2 z-40 px-4 py-2 rounded-full bg-[#C9952B] text-black text-xs font-extrabold shadow-lg cursor-pointer animate-pulse"
        >
          🔊 Tap to Enable Call Audio
        </button>
      )}

      {!isAudioCall && (
        <video
          ref={remoteVideoRef}
          autoPlay
          playsInline
          muted
          className={`w-full h-full object-cover ${peerConnected && hasRemoteVideo ? 'opacity-100' : 'opacity-20'}`}
        />
      )}

      {(!peerConnected || isAudioCall || !hasRemoteVideo) && (
        <div className="absolute inset-0 flex flex-col items-center justify-center p-6 text-center pointer-events-none">
          <div className="w-24 h-24 rounded-full bg-[#C9952B]/20 border-2 border-[#C9952B] flex items-center justify-center text-3xl font-bold text-[#FDE68A] mb-4">
            {role === 'customer' ? '🔮' : '🙏'}
          </div>
          <p className="text-white text-lg font-bold">
            {peerConnected ? 'Live Consultation Active' : statusText}
          </p>
          <p className="text-white/60 text-xs mt-1">Room: {roomID}</p>
          {errorMsg && (
            <p className="mt-4 px-4 py-2 rounded-lg bg-red-500/20 border border-red-500/40 text-red-200 text-xs max-w-sm">
              {errorMsg}
            </p>
          )}
        </div>
      )}

      {!isAudioCall && !camOff && (
        <video
          ref={localVideoRef}
          autoPlay
          playsInline
          muted
          className="absolute bottom-24 right-4 w-28 h-40 rounded-2xl object-cover border-2 border-[#C9952B] bg-black shadow-2xl z-20"
        />
      )}

      <div className="absolute bottom-6 left-1/2 -translate-x-1/2 flex items-center gap-4 bg-black/75 backdrop-blur-md px-6 py-3 rounded-full border border-white/15 z-30">
        <button
          type="button"
          onClick={toggleMic}
          className={`w-12 h-12 rounded-full flex items-center justify-center transition-colors ${
            micMuted ? 'bg-red-500 text-white' : 'bg-white/15 text-white hover:bg-white/25'
          }`}
          title={micMuted ? 'Unmute' : 'Mute'}
        >
          {micMuted ? <MicOff size={20} /> : <Mic size={20} />}
        </button>

        {!isAudioCall && (
          <>
            <button
              type="button"
              onClick={toggleCam}
              className={`w-12 h-12 rounded-full flex items-center justify-center transition-colors ${
                camOff ? 'bg-red-500 text-white' : 'bg-white/15 text-white hover:bg-white/25'
              }`}
              title={camOff ? 'Turn Camera On' : 'Turn Camera Off'}
            >
              {camOff ? <VideoOff size={20} /> : <Video size={20} />}
            </button>
            <button
              type="button"
              onClick={switchCamera}
              className="w-12 h-12 rounded-full bg-white/15 text-white hover:bg-white/25 flex items-center justify-center transition-colors"
              title="Switch Camera"
            >
              <RefreshCw size={18} />
            </button>
          </>
        )}

        <button
          type="button"
          onClick={async () => {
            try {
              if (dataChannelRef.current?.readyState === 'open') {
                dataChannelRef.current.send(JSON.stringify({ t: 'CALL_ENDED', endedBy: role }));
              }
            } catch {}
            try {
              await setDoc(
                doc(db, 'webrtc_rooms', roomID),
                {
                  status: 'ended',
                  endedBy: role,
                  endedAt: new Date().toISOString(),
                },
                { merge: true }
              );
            } catch {}
            try {
              (window as any).__apStopCallAudio?.();
            } catch {}
            onEndCall();
          }}
          className="w-14 h-12 rounded-full bg-red-600 hover:bg-red-700 text-white flex items-center justify-center transition-colors"
          title="End Call"
        >
          <PhoneOff size={20} />
        </button>
      </div>
    </div>
  );
}
