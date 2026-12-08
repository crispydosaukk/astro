import { useState, useEffect } from 'react';
import { auth, db } from './firebase/config';
import { onAuthStateChanged, User } from 'firebase/auth';
import { doc, onSnapshot } from 'firebase/firestore';
import { PROFILE_CHANGED_EVENT } from './customerProfile';

export interface UserData {
  name: string;
  firstName: string;
  email: string;
  [key: string]: any;
}

export function useUserData() {
  const [user, setUser] = useState<User | null>(null);
  const [userData, setUserData] = useState<UserData | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let unsubscribeDoc: (() => void) | null = null;

    const unsubscribeAuth = onAuthStateChanged(auth, (currentUser) => {
      if (unsubscribeDoc) {
        unsubscribeDoc();
        unsubscribeDoc = null;
      }

      setUser(currentUser);
      if (currentUser) {
        const defaultName = currentUser.displayName || currentUser.email?.split('@')[0] || 'User';
        const defaultFirstName = defaultName.split(' ')[0];

        try {
          const docRef = doc(db, 'users', currentUser.uid);
          unsubscribeDoc = onSnapshot(
            docRef,
            (docSnap) => {
              if (docSnap.exists()) {
                const data = docSnap.data();
                const name = data.name || defaultName;
                const firstName = data.firstName || name.split(' ')[0];
                const email = currentUser.email || data.email || '';
                const phone = currentUser.phoneNumber || data.phone || data.phoneNumber || '';
                setUserData({ ...data, name, firstName, email, phone } as UserData);
              } else {
                const email = currentUser.email || '';
                const phone = currentUser.phoneNumber || '';
                setUserData({
                  name: defaultName,
                  firstName: defaultFirstName,
                  email,
                  phone,
                } as UserData);
              }
              setLoading(false);
            },
            (error) => {
              console.warn('Error listening to user data:', error);
              const email = currentUser.email || '';
              const phone = currentUser.phoneNumber || '';
              setUserData({ name: defaultName, firstName: defaultFirstName, email, phone } as UserData);
              setLoading(false);
            }
          );
        } catch (error) {
          console.error('Error subscribing user data:', error);
          const email = currentUser.email || '';
          const phone = currentUser.phoneNumber || '';
          setUserData({ name: defaultName, firstName: defaultFirstName, email, phone } as UserData);
          setLoading(false);
        }
      } else {
        setUserData(null);
        setLoading(false);
      }
    });

    const handleProfileEvent = (e: Event) => {
      const detail = (e as CustomEvent)?.detail;
      if (!detail || typeof detail !== 'object') return;
      setUserData((prev) => {
        if (!prev) return prev;
        const nextName = detail.name || prev.name;
        return {
          ...prev,
          name: nextName,
          firstName: String(nextName).split(' ')[0] || prev.firstName,
          dob: detail.dob !== undefined ? detail.dob : prev.dob,
          tob: detail.tob !== undefined ? detail.tob : (detail.time !== undefined ? detail.time : prev.tob),
          birthTime: detail.tob !== undefined ? detail.tob : (detail.time !== undefined ? detail.time : prev.birthTime),
          pob: detail.pob !== undefined ? detail.pob : (detail.place !== undefined ? detail.place : prev.pob),
          birthPlace: detail.pob !== undefined ? detail.pob : (detail.place !== undefined ? detail.place : prev.birthPlace),
          gender: detail.gender || prev.gender,
          profileType: detail.type || prev.profileType,
          zodiac: detail.zodiac || prev.zodiac,
          moonSign: detail.moonSign || prev.moonSign,
          nakshatra: detail.nakshatra || prev.nakshatra,
        };
      });
    };

    if (typeof window !== 'undefined') {
      window.addEventListener(PROFILE_CHANGED_EVENT, handleProfileEvent);
    }

    return () => {
      unsubscribeAuth();
      if (unsubscribeDoc) unsubscribeDoc();
      if (typeof window !== 'undefined') {
        window.removeEventListener(PROFILE_CHANGED_EVENT, handleProfileEvent);
      }
    };
  }, []);

  return { user, userData, loading };
}
