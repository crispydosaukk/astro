'use client';

import React, { useEffect, useRef, useState } from 'react';
import { Mic, MicOff, Video, VideoOff, PhoneOff, RefreshCw } from 'lucide-react';
import {
  collection,
  doc,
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
}

const ICE_SERVERS: RTCConfiguration = {
  iceServers: [
    { urls: 'stun:stun.l.google.com:19302' },
    { urls: 'stun:stun1.l.google.com:19302' },
    { urls: 'stun:stun2.l.google.com:19302' },
  ],
};

export default function WebRtcFallbackRoom({
  roomID,
  role,
  userName,
  isAudioCall,
  onEndCall,
}: WebRtcFallbackRoomProps) {
  const localVideoRef = useRef<HTMLVideoElement | null>(null);
  const remoteVideoRef = useRef<HTMLVideoElement | null>(null);
  const remoteAudioRef = useRef<HTMLAudioElement | null>(null);
  const pcRef = useRef<RTCPeerConnection | null>(null);
  const localStreamRef = useRef<MediaStream | null>(null);

  const [statusText, setStatusText] = useState('Connecting camera & microphone...');
  const [peerConnected, setPeerConnected] = useState(false);
  const [micMuted, setMicMuted] = useState(false);
  const [camOff, setCamOff] = useState(isAudioCall);
  const [facingMode, setFacingMode] = useState<'user' | 'environment'>('user');
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  useEffect(() => {
    let cancelled = false;
    const unsubs: Array<() => void> = [];
    const seenCandidates = new Set<string>();
    const pendingRemoteIce: RTCIceCandidateInit[] = [];
    let offerEpoch = 0;

    const cleanupMedia = () => {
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
      } catch {}
    };

    if (typeof window !== 'undefined') {
      (window as any).__apStopCallAudio = cleanupMedia;
      window.addEventListener('pagehide', cleanupMedia);
      window.addEventListener('beforeunload', cleanupMedia);
    }

    const startRtc = async () => {
      try {
        let stream: MediaStream;
        try {
          stream = await navigator.mediaDevices.getUserMedia({
            audio: { echoCancellation: true, noiseSuppression: true, autoGainControl: true },
            video: isAudioCall ? false : { facingMode },
          });
        } catch (mediaErr) {
          if (!isAudioCall) {
            // Fallback to audio-only if camera fails
            stream = await navigator.mediaDevices.getUserMedia({ audio: true, video: false });
            setCamOff(true);
          } else {
            throw mediaErr;
          }
        }
        if (cancelled) {
          stream.getTracks().forEach((t) => t.stop());
          return;
        }
        localStreamRef.current = stream;
        if (localVideoRef.current && !isAudioCall) {
          localVideoRef.current.srcObject = stream;
        }

        const pc = new RTCPeerConnection(ICE_SERVERS);
        pcRef.current = pc;

        stream.getTracks().forEach((track) => {
          pc.addTrack(track, stream);
        });

        const remoteStream = new MediaStream();
        pc.ontrack = (event) => {
          event.streams.forEach((s) => {
            s.getTracks().forEach((t) => remoteStream.addTrack(t));
          });
          if (event.track) {
            remoteStream.addTrack(event.track);
          }
          if (remoteVideoRef.current) {
            remoteVideoRef.current.srcObject = remoteStream;
            remoteVideoRef.current.play?.().catch(() => {});
          }
          if (remoteAudioRef.current) {
            remoteAudioRef.current.srcObject = remoteStream;
            remoteAudioRef.current.play?.().catch(() => {});
          }
          setPeerConnected(true);
          setStatusText('Connected');
        };

        pc.oniceconnectionstatechange = () => {
          const st = pc.iceConnectionState;
          if (st === 'connected' || st === 'completed') {
            setPeerConnected(true);
            setStatusText('Connected');
          } else if (st === 'failed' || st === 'disconnected') {
            setStatusText('Reconnecting audio/video...');
          }
        };

        const roomRef = doc(db, 'webrtc_rooms', roomID);
        const offerCandidatesCol = collection(roomRef, 'offerCandidates');
        const answerCandidatesCol = collection(roomRef, 'answerCandidates');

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

        const flushRemoteCandidates = async () => {
          if (!pc.remoteDescription) return;
          while (pendingRemoteIce.length > 0) {
            const c = pendingRemoteIce.shift()!;
            try {
              await pc.addIceCandidate(new RTCIceCandidate(c));
            } catch {}
          }
        };

        if (role === 'customer') {
          offerEpoch = Date.now();
          setStatusText('Waiting for astrologer to join room...');
          const offer = await pc.createOffer({
            offerToReceiveAudio: true,
            offerToReceiveVideo: !isAudioCall,
          });
          await pc.setLocalDescription(offer);

          await setDoc(roomRef, {
            roomID,
            epoch: offerEpoch,
            offer: { type: offer.type, sdp: offer.sdp, epoch: offerEpoch },
            answer: null,
            customerName: userName,
            updatedAt: serverTimestamp(),
          });

          const unsubRoom = onSnapshot(roomRef, async (snap) => {
            const data = snap.data();
            if (!data?.answer || cancelled) return;
            if (data.answer.epoch && data.answer.epoch !== offerEpoch) return;
            if (!pc.currentRemoteDescription) {
              try {
                await pc.setRemoteDescription(
                  new RTCSessionDescription({ type: data.answer.type, sdp: data.answer.sdp })
                );
                await flushRemoteCandidates();
              } catch {}
            }
          });
          unsubs.push(unsubRoom);

          const unsubCand = onSnapshot(answerCandidatesCol, async (snap) => {
            for (const change of snap.docChanges()) {
              if (change.type !== 'added' || seenCandidates.has(change.doc.id)) continue;
              seenCandidates.add(change.doc.id);
              const d = change.doc.data();
              if (d.epoch && d.epoch !== offerEpoch) continue;
              if (pc.remoteDescription) {
                try {
                  await pc.addIceCandidate(new RTCIceCandidate(d));
                } catch {}
              } else {
                pendingRemoteIce.push(d as RTCIceCandidateInit);
              }
            }
          });
          unsubs.push(unsubCand);
        } else {
          // Astrologer acts as Answerer
          setStatusText('Joining live customer stream...');
          let answeredEpoch = 0;

          const handleOffer = async (data: any) => {
            if (!data?.offer || cancelled) return;
            const ep = Number(data.offer.epoch || data.epoch || 0);
            if (answeredEpoch && ep === answeredEpoch) return;
            answeredEpoch = ep;
            offerEpoch = ep;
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
                  astrologerName: userName,
                  updatedAt: serverTimestamp(),
                },
                { merge: true }
              );
              // Fetch any existing offerCandidates right away
              const existingSnap = await getDocs(offerCandidatesCol);
              existingSnap.forEach(async (docSnap) => {
                if (seenCandidates.has(docSnap.id)) return;
                seenCandidates.add(docSnap.id);
                const c = docSnap.data();
                if (c.epoch && c.epoch !== ep) return;
                try {
                  await pc.addIceCandidate(new RTCIceCandidate(c));
                } catch {}
              });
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
              seenCandidates.add(change.doc.id);
              const d = change.doc.data();
              if (offerEpoch && d.epoch && d.epoch !== offerEpoch) continue;
              if (pc.remoteDescription) {
                try {
                  await pc.addIceCandidate(new RTCIceCandidate(d));
                } catch {}
              } else {
                pendingRemoteIce.push(d as RTCIceCandidateInit);
              }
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
      }
      cleanupMedia();
    };
  }, [roomID, role, isAudioCall, userName]);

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

  return (
    <div className="relative w-full h-full bg-[#060B16] flex flex-col items-center justify-center overflow-hidden">
      <audio ref={remoteAudioRef} autoPlay playsInline className="hidden" />

      {!isAudioCall && (
        <video
          ref={remoteVideoRef}
          autoPlay
          playsInline
          className={`w-full h-full object-cover ${peerConnected ? 'opacity-100' : 'opacity-20'}`}
        />
      )}

      {(!peerConnected || isAudioCall) && (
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
          onClick={() => {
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
