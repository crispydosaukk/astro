'use client';

import { useEffect, useState } from 'react';
import { onAuthStateChanged } from 'firebase/auth';
import { auth } from './firebase/config';

export interface AstrologerSessionInfo {
  astrologerId: string;
  astrologerName: string;
  astrologerEmail: string;
  ready: boolean;
}

function readStoredSession(): any {
  if (typeof window === 'undefined') return null;
  try {
    const raw = localStorage.getItem('astro_verified_session');
    return raw ? JSON.parse(raw) : null;
  } catch {
    return null;
  }
}

/**
 * Resolves the active astrologer ID identically across Overview, Consultations,
 * Earnings, Profile, and Sidebar (preferring verified OTP session ID over any
 * unrelated Firebase customer session UID).
 */
export function useAstrologerSession(): AstrologerSessionInfo {
  const [state, setState] = useState<AstrologerSessionInfo>(() => {
    const stored = readStoredSession();
    if (stored?.authenticated && stored?.id) {
      return {
        astrologerId: String(stored.id),
        astrologerName: String(stored.name || 'Astrologer'),
        astrologerEmail: String(stored.email || ''),
        ready: true,
      };
    }
    return {
      astrologerId: '',
      astrologerName: 'Astrologer',
      astrologerEmail: '',
      ready: false,
    };
  });

  useEffect(() => {
    const unsub = onAuthStateChanged(auth, (currentUser) => {
      const stored = readStoredSession();
      const verifiedId =
        stored?.authenticated && stored?.id ? String(stored.id) : '';
      const activeId = verifiedId || currentUser?.uid || '';

      setState({
        astrologerId: activeId,
        astrologerName: String(stored?.name || currentUser?.displayName || 'Astrologer'),
        astrologerEmail: String(stored?.email || currentUser?.email || ''),
        ready: true,
      });
    });

    return () => unsub();
  }, []);

  return state;
}
