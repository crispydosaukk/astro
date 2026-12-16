'use client';
import React, { useState, useEffect, useMemo, useRef, useCallback } from 'react';
import { createPortal } from 'react-dom';

import { motion, AnimatePresence } from 'framer-motion';
import Link from 'next/link';
import {
  Search,
  Star,
  Video,
  Phone,
  X,
  ChevronRight,
  Check,
  CreditCard,
  Globe,
  SlidersHorizontal,
  ChevronUp,
  ChevronDown,
  RotateCcw,
  Sparkles,
  Award,
  Users,
  Bot,
} from 'lucide-react';
import AppImage from '@/components/ui/AppImage';
import { toast } from 'sonner';
import Navbar from '@/components/Navbar';
import { getActiveCustomerProfile } from '@/lib/customerProfile';
import RemediesFilterBar, { REMEDIES_NAV_LIST } from '@/components/RemediesFilterBar';
import AstrologerFilterModal, {
  AstrologerFilterState,
  defaultFilterState,
} from '@/components/AstrologerFilterModal';
import { db } from '@/lib/firebase/config';
import {
  collection,
  query,
  where,
  getDocs,
  addDoc,
  serverTimestamp,
  updateDoc,
  doc,
  increment,
  onSnapshot,
} from 'firebase/firestore';
import { useRouter } from 'next/navigation';
import { useUserData } from '@/lib/useUserData';
import { useCurrency } from '@/lib/CurrencyContext';

const timeSlots = [
  '9:00 AM',
  '9:30 AM',
  '10:00 AM',
  '10:30 AM',
  '11:00 AM',
  '11:30 AM',
  '12:00 PM',
  '2:00 PM',
  '2:30 PM',
  '3:00 PM',
  '3:30 PM',
  '4:00 PM',
  '4:30 PM',
  '5:00 PM',
  '6:00 PM',
  '6:30 PM',
  '7:00 PM',
  '7:30 PM',
];
const bookedSlots = ['10:00 AM', '11:30 AM', '3:00 PM', '6:00 PM'];

const REMEDY_KEYWORDS: Record<string, string[]> = {
  gemstone: ['gemstone', 'gemstones', 'ratna', 'gem therapy', 'gems', 'gemology'],
  rudraksha: ['rudraksha', 'rudraksh', 'sacred bead'],
  yantra: ['yantra', 'yantras', 'sacred yantra', 'sri yantra', 'meru'],
  mantra: ['mantra', 'mantras', 'japa', 'vedic mantra', 'beej mantra', 'stotra', 'paath'],
  homa: ['homa', 'homam', 'puja', 'pooja', 'havan', 'anushthan', 'yajna', 'shanti'],
  vastu: ['vastu', 'vaastu', 'vastu shastra'],
  'ishta-devata': ['ishta-devata', 'ishta devata', 'upasana', 'devata', 'deity', 'bhakti'],
  fasting: ['fasting', 'vrat', 'vrata', 'upavasa', 'ekadashi'],
  charity: ['charity', 'dana', 'daan', 'seva', 'gau seva', 'anna daan'],
};

function matchHumanRemedy(ast: any, remedyId: string): boolean {
  if (!remedyId || remedyId === 'all') return true;
  const keywords = REMEDY_KEYWORDS[remedyId] || [remedyId];
  const specialties = Array.isArray(ast.specialty) ? ast.specialty : [ast.specialty || ''];
  const skills = Array.isArray(ast.skills)
    ? ast.skills
    : typeof ast.skills === 'string'
    ? ast.skills.split(',')
    : [];
  const about = (ast.about || ast.bio || '').toLowerCase();
  const allText = [...specialties, ...skills, about].join(' ').toLowerCase();

  return keywords.some((kw) => allText.includes(kw.toLowerCase()));
}

export default function TalkToAstrologerPage() {
  const [mounted, setMounted] = useState(false);
  const router = useRouter();

  useEffect(() => {
    setMounted(true);
  }, []);

  const { user, userData } = useUserData();
  const [astrologers, setAstrologers] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState('');
  const [activeCategory, setActiveCategory] = useState<string>('All');
  const [selectedRemedy, setSelectedRemedy] = useState<string>('all');
  const [filterModalState, setFilterModalState] =
    useState<AstrologerFilterState>(defaultFilterState);
  const [isFilterModalOpen, setIsFilterModalOpen] = useState(false);

  const [selectedAstrologer, setSelectedAstrologer] = useState<any>(null);
  const [bookingStep, setBookingStep] = useState<1 | 2>(1);
  const [consultationType, setConsultationType] = useState<'video' | 'call'>('video');
  const [selectedDuration, setSelectedDuration] = useState<number>(5);
  const [isBooking, setIsBooking] = useState(false);
  const [isWaiting, setIsWaiting] = useState(false);
  const { currencyCode, currencySymbol, formatPrice, convertPrice } = useCurrency();
  const waitTimeoutRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const waitUnsubRef = useRef<(() => void) | null>(null);
  const pendingConsultIdRef = useRef<string | null>(null);

  const cancelPendingWait = useCallback(async (markCancelled = true) => {
    if (waitTimeoutRef.current) {
      clearTimeout(waitTimeoutRef.current);
      waitTimeoutRef.current = null;
    }
    if (waitUnsubRef.current) {
      try { waitUnsubRef.current(); } catch {}
      waitUnsubRef.current = null;
    }
    const cId = pendingConsultIdRef.current;
    pendingConsultIdRef.current = null;
    if (markCancelled && cId) {
      try {
        await updateDoc(doc(db, 'consultations', cId), {
          status: 'cancelled',
          endedBy: 'customer',
        });
      } catch {}
    }
    setIsWaiting(false);
    setIsBooking(false);
  }, []);

  useEffect(() => {
    return () => {
      cancelPendingWait(false);
    };
  }, [cancelPendingWait]);

  useEffect(() => {
    const mapDocList = (docs: any[]) => {
      const activeDocs = docs.filter((docSnap: any) => {
        const d = typeof docSnap.data === 'function' ? docSnap.data() : docSnap;
        if (!d || typeof d !== 'object') return false;
        if (d.isSuspended === true || d.isActive === false || d.dashboardDisabled === true) {
          return false;
        }
        if (d.showOnWebsite === false || d.isPublished === false) return false;
        return true;
      });
      return activeDocs
        .map((docSnap: any) => {
          const id = docSnap.id;
          const data = typeof docSnap.data === 'function' ? docSnap.data() : docSnap;
          const skillsList = Array.isArray(data.skills)
            ? data.skills
            : typeof data.skills === 'string'
            ? data.skills.split(',').map((s: string) => s.trim()).filter(Boolean)
            : Array.isArray(data.specialisations)
            ? data.specialisations
            : [data.speciality || data.specialization || 'Vedic Astrology'];

          const langsList = Array.isArray(data.languages)
            ? data.languages
            : typeof data.languages === 'string'
            ? data.languages.split(',').map((l: string) => l.trim()).filter(Boolean)
            : ['English', 'Hindi'];

          const expNum =
            Number(data.experienceYears) ||
            (typeof data.experience === 'string'
              ? Number(data.experience.replace(/[^0-9]/g, ''))
              : Number(data.experience)) ||
            10;

          const cleanName = String(data.name || 'Astrologer')
            .split(' ')
            .map((w: string) => (w.length > 0 ? w[0].toUpperCase() + w.slice(1).toLowerCase() : ''))
            .join(' ')
            .trim();

          return {
            id,
            name: cleanName,
            specialty: skillsList.length > 0 ? skillsList : ['Vedic Astrology'],
            experience: expNum,
            rating: Number(data.rating) || 4.9,
            reviews: Number(data.reviewsCount || data.reviews) || 0,
            consultations:
              Number(data.totalConsultations || data.consultations || data.consultationsCount) || 0,
            pricePerMin: Number(data.amount || data.pricePerMin || data.pricePerMinute) || 25,
            languages: langsList.length > 0 ? langsList : ['English', 'Hindi'],
            gender:
              data.gender ||
              (cleanName.toLowerCase().includes('dr. kavya') ||
              cleanName.toLowerCase().includes('meera') ||
              cleanName.toLowerCase().includes('priya') ||
              cleanName.toLowerCase().includes('ananya')
                ? 'Female'
                : 'Male'),
            country: data.country || 'India',
            city: data.city || data.location || '',
            status: Boolean(data.isOnline) ? 'online' : 'offline',
            image:
              data.profileImageUrl ||
              data.photoURL ||
              data.avatar ||
              data.imageUrl ||
              `https://ui-avatars.com/api/?name=${encodeURIComponent(cleanName)}&background=713B32&color=fff&size=512`,
            showOnWebsite:
              data.showOnWebsite !== undefined
                ? Boolean(data.showOnWebsite)
                : data.isPublished !== undefined
                ? Boolean(data.isPublished)
                : true,
            isPublished: data.isPublished !== undefined ? Boolean(data.isPublished) : true,
            badge:
              data.badge !== undefined
                ? data.badge
                : String(data.status || '').toLowerCase() === 'probation'
                ? 'PROBATION'
                : 'VERIFIED',
            about:
              data.about || data.bio || 'Experienced astrologer offering insightful guidance.',
          };
        })
        .sort((a: any, b: any) => Number(b.status === 'online') - Number(a.status === 'online'));
    };

    const q = query(
      collection(db, 'astrologers'),
      where('status', 'in', [
        'approved',
        'active',
        'probation',
        'verified',
        'full_time',
        'full-time active',
      ])
    );

    const unsubscribe = onSnapshot(
      q,
      (querySnapshot) => {
        if (!querySnapshot.empty) {
          setAstrologers(mapDocList(querySnapshot.docs));
        } else {
          setAstrologers([]);
        }
        setLoading(false);
      },
      async () => {
        try {
          const res = await fetch('/api/app-dynamic/astrologers?type=real', { cache: 'no-store' });
          const json = await res.json();
          if (json?.success && Array.isArray(json.realAstrologers)) {
            setAstrologers(
              json.realAstrologers.map((r: any) => ({
                id: r.id,
                name: r.name,
                specialty: String(r.specialty || 'Vedic Astrology')
                  .split(',')
                  .map((s: string) => s.trim())
                  .filter(Boolean),
                experience: parseInt(String(r.experience || '10').replace(/[^0-9]/g, ''), 10) || 10,
                rating: Number(r.rating) || 4.9,
                reviews: Number(r.reviews) || 0,
                consultations: Number(r.consultations) || 0,
                pricePerMin: Number(r.price) || 25,
                languages: String(r.languages || 'English, Hindi')
                  .split(',')
                  .map((l: string) => l.trim())
                  .filter(Boolean),
                gender: 'Male',
                country: 'India',
                city: r.city || '',
                status: r.isOnline ? 'online' : 'offline',
                image: r.imageUrl,
                showOnWebsite: true,
                isPublished: true,
                badge: r.badge || 'VERIFIED',
                about: r.about || r.bio || '',
              }))
            );
          }
        } catch (err) {
          console.error('Failed to fetch astrologers', err);
        } finally {
          setLoading(false);
        }
      }
    );

    return () => unsubscribe();
  }, []);

  // Dynamically extract all unique skills/talents from registered astrologers with count
  const dynamicSkills = useMemo(() => {
    const map = new Map<string, number>();
    astrologers.forEach((ast) => {
      const list = Array.isArray(ast.specialty)
        ? ast.specialty
        : typeof ast.specialty === 'string'
          ? ast.specialty.split(',')
          : [];
      list.forEach((s: string) => {
        const cleaned = s.trim();
        if (cleaned) {
          map.set(cleaned, (map.get(cleaned) || 0) + 1);
        }
      });
    });
    return Array.from(map.entries())
      .map(([name, count]) => ({ name, count }))
      .sort((a, b) => b.count - a.count);
  }, [astrologers]);

  // Dynamically extract all spoken languages from registered astrologers with count
  const dynamicLanguages = useMemo(() => {
    const map = new Map<string, number>();
    astrologers.forEach((ast) => {
      const list = Array.isArray(ast.languages)
        ? ast.languages
        : typeof ast.languages === 'string'
          ? ast.languages.split(',')
          : [];
      list.forEach((l: string) => {
        const cleaned = l.trim();
        if (cleaned) {
          map.set(cleaned, (map.get(cleaned) || 0) + 1);
        }
      });
    });
    return Array.from(map.entries())
      .map(([name, count]) => ({ name, count }))
      .sort((a, b) => b.count - a.count);
  }, [astrologers]);

  // Dynamically extract all registered countries & cities with count
  const dynamicCountries = useMemo(() => {
    const map = new Map<string, number>();
    astrologers.forEach((ast) => {
      if (ast.country && typeof ast.country === 'string') {
        const c = ast.country.trim();
        if (c) map.set(c, (map.get(c) || 0) + 1);
      }
      if (ast.city && typeof ast.city === 'string' && ast.city.trim() !== ast.country) {
        const city = ast.city.trim();
        if (city) map.set(city, (map.get(city) || 0) + 1);
      }
    });
    return Array.from(map.entries())
      .map(([name, count]) => ({ name, count }))
      .sort((a, b) => b.count - a.count);
  }, [astrologers]);

  // Dynamically compute gender counts
  const dynamicGenders = useMemo(() => {
    const maleCount = astrologers.filter((a) => a.gender?.toLowerCase() === 'male').length;
    const femaleCount = astrologers.filter((a) => a.gender?.toLowerCase() === 'female').length;
    return [
      { id: 'male', label: 'Male', count: maleCount },
      { id: 'female', label: 'Female', count: femaleCount },
    ];
  }, [astrologers]);

  // Dynamically generate top horizontal category pills from registered skills/talents
  const quickTopics = useMemo(() => {
    const topics = ['All'];
    dynamicSkills.forEach((s) => {
      if (!topics.includes(s.name) && topics.length < 20) {
        topics.push(s.name);
      }
    });
    return topics;
  }, [dynamicSkills]);

  // Active filters count calculation
  const activeFiltersCount =
    (filterModalState.sortBy !== 'popularity' ? 1 : 0) +
    filterModalState.skills.length +
    filterModalState.languages.length +
    (filterModalState.gender !== 'all' ? 1 : 0) +
    filterModalState.countries.length +
    (filterModalState.topAstrologer !== 'all' ? 1 : 0) +
    (activeCategory !== 'All' ? 1 : 0) +
    (selectedRemedy !== 'all' ? 1 : 0);

  // Dynamically compute counts for remedies
  const remedyCounts = useMemo(() => {
    const counts: Record<string, number> = {};
    REMEDIES_NAV_LIST.forEach((item) => {
      if (item.id === 'all') {
        counts['all'] = astrologers.length;
      } else {
        counts[item.id] = astrologers.filter((a: any) => matchHumanRemedy(a, item.id)).length;
      }
    });
    return counts;
  }, [astrologers]);

  // Filtering Engine
  const filtered = astrologers
    .filter((a: any) => {
      // 1. Search filter
      const term = search.toLowerCase();
      const matchSearch =
        !term ||
        a.name.toLowerCase().includes(term) ||
        a.about?.toLowerCase().includes(term) ||
        a.specialty.some((s: string) => s.toLowerCase().includes(term)) ||
        a.languages.some((l: string) => l.toLowerCase().includes(term));

      // 2. Quick Category Topic Pill
      let matchCategory = true;
      if (activeCategory !== 'All') {
        const cat = activeCategory.toLowerCase();
        matchCategory =
          a.specialty.some((s: string) => s.toLowerCase().includes(cat)) ||
          a.about?.toLowerCase().includes(cat);
      }

      // 3. Skills Filter from Modal
      let matchSkills = true;
      if (filterModalState.skills.length > 0) {
        matchSkills = filterModalState.skills.some(
          (sk) =>
            a.specialty.some((s: string) => s.toLowerCase().includes(sk.toLowerCase())) ||
            a.about?.toLowerCase().includes(sk.toLowerCase())
        );
      }

      // 4. Languages Filter from Modal
      let matchLanguages = true;
      if (filterModalState.languages.length > 0) {
        matchLanguages = filterModalState.languages.some((lang) =>
          a.languages.some((l: string) => l.toLowerCase().includes(lang.toLowerCase()))
        );
      }

      // 5. Gender Filter
      let matchGender = true;
      if (filterModalState.gender !== 'all') {
        matchGender = a.gender?.toLowerCase() === filterModalState.gender.toLowerCase();
      }

      // 6. Country Filter
      let matchCountry = true;
      if (filterModalState.countries.length > 0) {
        matchCountry = filterModalState.countries.some((c) =>
          a.country?.toLowerCase().includes(c.toLowerCase())
        );
      }

      // 7. Top Astrologer Filter
      let matchTop = true;
      if (filterModalState.topAstrologer === 'celebrity') {
        matchTop =
          a.badge?.toLowerCase().includes('celebrity') ||
          a.badge?.toLowerCase().includes('master') ||
          a.rating >= 4.9;
      } else if (filterModalState.topAstrologer === 'rising-star') {
        matchTop = a.rating >= 4.8;
      } else if (filterModalState.topAstrologer === 'master') {
        matchTop = a.experience >= 15;
      } else if (filterModalState.topAstrologer === 'online-now') {
        matchTop = a.status === 'online';
      }

      // 8. Remedy Filter
      const matchRemedy = matchHumanRemedy(a, selectedRemedy);

      return (
        matchSearch &&
        matchCategory &&
        matchSkills &&
        matchLanguages &&
        matchGender &&
        matchCountry &&
        matchTop &&
        matchRemedy
      );
    })
    .sort((a: any, b: any) => {
      const mode = filterModalState.sortBy;
      if (mode === 'popularity') {
        const onlineDiff = Number(b.status === 'online') - Number(a.status === 'online');
        if (onlineDiff !== 0) return onlineDiff;
        return (b.consultations || b.reviews || 0) - (a.consultations || a.reviews || 0);
      }
      if (mode === 'orders-high') {
        return (b.consultations || b.reviews || 0) - (a.consultations || a.reviews || 0);
      }
      if (mode === 'orders-low') {
        return (a.consultations || a.reviews || 0) - (b.consultations || b.reviews || 0);
      }
      if (mode === 'exp-high') return (b.experience || 0) - (a.experience || 0);
      if (mode === 'exp-low') return (a.experience || 0) - (b.experience || 0);
      if (mode === 'price-high') return (b.pricePerMin || 0) - (a.pricePerMin || 0);
      if (mode === 'price-low') return (a.pricePerMin || 0) - (b.pricePerMin || 0);
      if (mode === 'rating-high') return (b.rating || 0) - (a.rating || 0);
      return 0;
    });

  const handleBook = async () => {
    if (!user || !userData) {
      toast.error('Please log in to book a consultation');
      router.push(`/sign-up-login-screen?redirect=${encodeURIComponent('/talk-to-astrologer')}`);
      return;
    }

    const pricePerMin = selectedAstrologer?.pricePerMin || 25;
    const currentBalance = userData.walletBalance || 0;
    const minRequired = pricePerMin * Math.max(5, selectedDuration);

    if (currentBalance < minRequired) {
      toast.error(`Minimum wallet balance of ${formatPrice(minRequired)} (${Math.max(5, selectedDuration)} mins) required.`);
      router.push(`/wallet?redirect=${encodeURIComponent('/talk-to-astrologer')}`);
      return;
    }

    const affordableDuration = Math.floor(currentBalance / pricePerMin);
    const bookedDuration = Math.max(5, Math.min(selectedDuration, affordableDuration));
    const estimatedTotal = Math.round(pricePerMin * bookedDuration);

    setIsBooking(true);

    try {
      const roomID = `room_${Date.now()}_${Math.random().toString(36).substring(2, 9)}`;
      const activeProfile = getActiveCustomerProfile(userData);

      // Create a consultation record in Firestore with pending status
      const docRef = await addDoc(collection(db, 'consultations'), {
        astrologerId: selectedAstrologer?.id,
        astrologerName: selectedAstrologer?.name,
        customerId: user.uid,
        customerName: activeProfile.name || userData?.name || user.displayName || user.email,
        customerPhone: activeProfile.phone || user.phoneNumber || userData?.phone || '',
        customerDob: activeProfile.dob || userData?.dob || '',
        customerTob: activeProfile.tob || userData?.tob || userData?.birthTime || '',
        customerPob: activeProfile.pob || userData?.pob || userData?.birthPlace || '',
        customerGender: activeProfile.gender || userData?.gender || '',
        customerRelation: activeProfile.type || 'Myself',
        roomID,
        type: consultationType,
        date: new Date().toISOString().split('T')[0],
        time: new Date().toLocaleTimeString('en-US', { hour12: false }).slice(0, 5), // HH:MM
        duration: bookedDuration,
        price: pricePerMin, // Saving the per-minute price for dynamic billing
        ratePerMin: pricePerMin,
        totalAmount: estimatedTotal,
        status: 'pending',
        createdAt: serverTimestamp(),
      });

      // Notify Astrologer's mobile app immediately via push notification
      fetch('/api/consultations/notify-astrologer', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          astrologerId: selectedAstrologer?.id,
          astrologerName: selectedAstrologer?.name,
          customerName: userData?.name || user.displayName || 'Customer',
          consultationId: docRef.id,
          roomID,
          type: consultationType,
          price: pricePerMin,
          duration: bookedDuration,
          totalAmount: estimatedTotal,
        }),
      }).catch(() => {});

      await cancelPendingWait(false);
      pendingConsultIdRef.current = docRef.id;
      setIsWaiting(true);
      toast.success('Request sent! Waiting for astrologer to accept...');

      let resolved = false;
      // Setup timeout to cancel if not accepted in 60 seconds
      waitTimeoutRef.current = setTimeout(async () => {
        if (resolved) return;
        resolved = true;
        if (waitUnsubRef.current) {
          try { waitUnsubRef.current(); } catch {}
          waitUnsubRef.current = null;
        }
        pendingConsultIdRef.current = null;
        setIsWaiting(false);
        setIsBooking(false);
        toast.error('Astrologer did not respond in time. Please try another astrologer.');
        try {
          await updateDoc(doc(db, 'consultations', docRef.id), {
            status: 'cancelled',
            endedBy: 'system',
          });
        } catch (e) {
          console.error(e);
        }
      }, 60000);

      // Listen for astrologer acceptance
      waitUnsubRef.current = onSnapshot(doc(db, 'consultations', docRef.id), (snapshot) => {
        if (resolved) return;
        const data = snapshot.data();
        if (data && data.status === 'active') {
          resolved = true;
          if (waitTimeoutRef.current) {
            clearTimeout(waitTimeoutRef.current);
            waitTimeoutRef.current = null;
          }
          if (waitUnsubRef.current) {
            try { waitUnsubRef.current(); } catch {}
            waitUnsubRef.current = null;
          }
          pendingConsultIdRef.current = null;
          setIsWaiting(false);
          setIsBooking(false);
          router.push(`/call/${roomID}?role=customer`);
        } else if (data && (data.status === 'cancelled' || data.status === 'declined')) {
          resolved = true;
          if (waitTimeoutRef.current) {
            clearTimeout(waitTimeoutRef.current);
            waitTimeoutRef.current = null;
          }
          if (waitUnsubRef.current) {
            try { waitUnsubRef.current(); } catch {}
            waitUnsubRef.current = null;
          }
          pendingConsultIdRef.current = null;
          setIsWaiting(false);
          setIsBooking(false);
          toast.error(
            data.status === 'declined'
              ? 'Astrologer declined the request. Please try another astrologer.'
              : 'Astrologer is currently unavailable.'
          );
        }
      });
    } catch (error) {
      console.error('Error booking consultation:', error);
      toast.error('Failed to book consultation. Please try again.');
      setIsBooking(false);
      setIsWaiting(false);
    }
  };

  return (
    <div className="min-h-screen bg-background">
      <Navbar />
      {/* Hero Banner */}
      <section className="relative pt-32 py-16 cosmic-bg overflow-hidden">
        <div className="absolute inset-0 pointer-events-none">
          <div className="absolute top-1/4 left-1/4 w-80 h-80 rounded-full bg-[#713B32]/20 blur-3xl" />
          <div className="absolute bottom-1/4 right-1/4 w-64 h-64 rounded-full bg-[#C9952B]/15 blur-3xl" />
        </div>
        <div className="relative max-w-screen-2xl mx-auto px-6 lg:px-10 text-center">
          <motion.div
            initial={{ opacity: 0, y: 20 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.6 }}
          >
            <span className="inline-flex items-center gap-2 px-4 py-1.5 rounded-full text-xs font-semibold glass-card border border-[#C9952B]/30 text-[#C9952B] mb-5">
              ✦ 500+ Verified Astrologers
            </span>
            <h1 className="text-4xl lg:text-5xl font-bold text-white mb-4">
              Talk to an <span className="text-gradient-gold">Expert Astrologer</span>
            </h1>
            <p className="text-lg text-white/70 max-w-2xl mx-auto mb-6">
              Connect instantly with India&apos;s most trusted Vedic astrologers. Get personalized
              guidance on career, marriage, health, and life&apos;s important decisions.
            </p>

            {/* Quick Switcher: Human vs AI */}
            <div className="inline-flex items-center p-1.5 rounded-2xl glass-card border border-[#C9952B]/30 shadow-2xl mb-6">
              <div className="px-5 py-2 rounded-xl text-xs font-bold bg-[#C9952B] text-white shadow-md flex items-center gap-1.5">
                <Users size={14} /> Human Astrologers
              </div>
              <Link
                href="/talk-to-ai-astrologer"
                className="px-5 py-2 rounded-xl text-xs font-bold text-[#292522] hover:text-[#C9952B] hover:bg-[#C9952B]/10 transition-all flex items-center gap-1.5"
              >
                <Sparkles size={14} className="text-[#C9952B]" /> ✦ AI Expert Astrologers (Instant Voice)
              </Link>
            </div>

            <div className="flex flex-wrap items-center justify-center gap-6 text-sm text-white/60">
              <div className="flex items-center gap-2">
                <div className="w-2 h-2 rounded-full bg-green-400 animate-pulse" />
                {astrologers.filter((a) => a.status === 'online').length} Online Now
              </div>
              <div className="flex items-center gap-2">⭐ 4.8 Average Rating</div>
              <div className="flex items-center gap-2">🌍 42+ Countries Served</div>
            </div>
          </motion.div>
        </div>
      </section>

      {/* Sticky Filters & Topic Pills Bar */}
      <div className="sticky top-0 z-30 bg-card/95 backdrop-blur-xl border-b border-border px-6 lg:px-8 py-3.5 space-y-3 shadow-md">
        <div className="max-w-screen-2xl mx-auto flex flex-col gap-3">
          {/* Row 1: Filter Trigger Button, Search, Currency & Counter */}
          <div className="flex flex-wrap items-center gap-3">
            {/* Main Filters Modal Trigger (Yellow pill like screenshot) */}
            <button
              type="button"
              onClick={() => setIsFilterModalOpen(true)}
              className={`flex items-center gap-2 px-5 py-2.5 rounded-full text-xs sm:text-sm font-bold border transition-all shadow-sm shrink-0 ${
                activeFiltersCount > 0
                  ? 'bg-[#FACC15] hover:bg-[#EAB308] text-black border-yellow-400 font-extrabold shadow-yellow-500/20'
                  : 'bg-muted/90 hover:bg-muted text-foreground border-border'
              }`}
            >
              <SlidersHorizontal
                size={14}
                className={activeFiltersCount > 0 ? 'text-black' : 'text-[#C9952B]'}
              />
              <span>Filters {activeFiltersCount > 0 ? `· ${activeFiltersCount}` : ''}</span>
              <ChevronDown size={14} className="ml-0.5" />
            </button>

            {/* Quick Horizontal Topic Pills Bar (Scrollable) */}
            <div className="flex-1 flex items-center gap-2 overflow-x-auto scrollbar-hide py-0.5">
              {quickTopics.map((topic) => {
                const isActive = activeCategory === topic;
                return (
                  <button
                    key={topic}
                    type="button"
                    onClick={() => setActiveCategory(topic)}
                    className={`px-4 py-2 rounded-full text-xs sm:text-sm font-bold shrink-0 transition-all ${
                      isActive
                        ? 'bg-[#FACC15] text-black shadow-sm'
                        : 'bg-muted/60 hover:bg-muted text-foreground/80 hover:text-foreground border border-border/50'
                    }`}
                  >
                    {topic}
                  </button>
                );
              })}
            </div>

            {/* Search Input */}
            <div className="relative min-w-48 sm:min-w-64">
              <Search
                size={15}
                className="absolute left-3.5 top-1/2 -translate-y-1/2 text-muted-foreground"
              />
              <input
                type="text"
                placeholder="Search astrologer, skill..."
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                className="w-full pl-9 pr-8 py-2 rounded-full bg-muted border border-border focus:border-[#C9952B] outline-none text-xs sm:text-sm transition-all"
              />
              {search && (
                <button
                  type="button"
                  onClick={() => setSearch('')}
                  className="absolute right-2.5 top-1/2 -translate-y-1/2 text-muted-foreground hover:text-foreground"
                >
                  <X size={13} />
                </button>
              )}
            </div>

            {/* Currency Pill */}
            <div className="hidden sm:flex items-center gap-1.5 px-3 py-2 rounded-full bg-[#C9952B]/10 border border-[#C9952B]/30 shrink-0">
              <Globe size={13} className="text-[#C9952B]" />
              <span className="text-xs font-bold text-[#C9952B]">
                {currencyCode} ({currencySymbol})
              </span>
            </div>

            {/* Count */}
            <div className="text-xs text-muted-foreground font-medium shrink-0">
              <span className="text-foreground font-bold">{filtered.length}</span> Astrologers
            </div>
          </div>

          {/* Row 2: Active Applied Filter Tags Strip (Shown when any filters are active) */}
          {activeFiltersCount > 0 && (
            <div className="flex items-center gap-2 flex-wrap pt-1 text-xs border-t border-border/40">
              <span className="text-muted-foreground font-medium flex items-center gap-1">
                <Sparkles size={12} className="text-[#C9952B]" /> Active Filters:
              </span>

              {activeCategory !== 'All' && (
                <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-yellow-400/10 text-yellow-500 border border-yellow-400/30 font-semibold">
                  Category: {activeCategory}
                  <button
                    type="button"
                    onClick={() => setActiveCategory('All')}
                    className="hover:text-foreground"
                  >
                    <X size={11} />
                  </button>
                </span>
              )}

              {filterModalState.sortBy !== 'popularity' && (
                <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-[#C9952B]/10 text-[#C9952B] border border-[#C9952B]/30 font-semibold">
                  Sort: {filterModalState.sortBy}
                  <button
                    type="button"
                    onClick={() =>
                      setFilterModalState({ ...filterModalState, sortBy: 'popularity' })
                    }
                    className="hover:text-foreground"
                  >
                    <X size={11} />
                  </button>
                </span>
              )}

              {filterModalState.skills.map((sk) => (
                <span
                  key={sk}
                  className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-muted text-foreground border border-border font-medium"
                >
                  {sk}
                  <button
                    type="button"
                    onClick={() =>
                      setFilterModalState({
                        ...filterModalState,
                        skills: filterModalState.skills.filter((s) => s !== sk),
                      })
                    }
                    className="hover:text-rose-400"
                  >
                    <X size={11} />
                  </button>
                </span>
              ))}

              {filterModalState.languages.map((lang) => (
                <span
                  key={lang}
                  className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-muted text-foreground border border-border font-medium"
                >
                  🗣️ {lang}
                  <button
                    type="button"
                    onClick={() =>
                      setFilterModalState({
                        ...filterModalState,
                        languages: filterModalState.languages.filter((l) => l !== lang),
                      })
                    }
                    className="hover:text-rose-400"
                  >
                    <X size={11} />
                  </button>
                </span>
              ))}

              {filterModalState.gender !== 'all' && (
                <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-muted text-foreground border border-border font-medium capitalize">
                  Gender: {filterModalState.gender}
                  <button
                    type="button"
                    onClick={() => setFilterModalState({ ...filterModalState, gender: 'all' })}
                    className="hover:text-rose-400"
                  >
                    <X size={11} />
                  </button>
                </span>
              )}

              {filterModalState.countries.map((c) => (
                <span
                  key={c}
                  className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-muted text-foreground border border-border font-medium"
                >
                  📍 {c}
                  <button
                    type="button"
                    onClick={() =>
                      setFilterModalState({
                        ...filterModalState,
                        countries: filterModalState.countries.filter((x) => x !== c),
                      })
                    }
                    className="hover:text-rose-400"
                  >
                    <X size={11} />
                  </button>
                </span>
              ))}

              {filterModalState.topAstrologer !== 'all' && (
                <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-muted text-[#C9952B] border border-border font-medium capitalize">
                  ⭐ {filterModalState.topAstrologer}
                  <button
                    type="button"
                    onClick={() =>
                      setFilterModalState({ ...filterModalState, topAstrologer: 'all' })
                    }
                    className="hover:text-rose-400"
                  >
                    <X size={11} />
                  </button>
                </span>
              )}

              {selectedRemedy !== 'all' && (
                <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-[#C9952B]/15 text-[#966f33] dark:text-[#E5B54F] border border-[#C9952B]/30 font-medium">
                  ✦ {REMEDIES_NAV_LIST.find((r) => r.id === selectedRemedy)?.name}
                  <button
                    type="button"
                    onClick={() => setSelectedRemedy('all')}
                    className="hover:text-rose-400 cursor-pointer"
                  >
                    <X size={11} />
                  </button>
                </span>
              )}

              <button
                type="button"
                onClick={() => {
                  setFilterModalState(defaultFilterState);
                  setActiveCategory('All');
                  setSelectedRemedy('all');
                  setSearch('');
                }}
                className="inline-flex items-center gap-1 px-3 py-1 rounded-full text-xs font-bold text-rose-400 hover:bg-rose-500/10 transition-colors ml-auto cursor-pointer"
              >
                <RotateCcw size={11} /> Clear All
              </button>
            </div>
          )}
        </div>
      </div>

      {/* Astrologer Grid & Remedies Bar */}
      <div className="px-6 lg:px-8 py-8 max-w-screen-2xl mx-auto space-y-6">
        {/* Vedic Remedies Filter Bar */}
        <RemediesFilterBar
          selectedRemedy={selectedRemedy}
          onSelectRemedy={(remedyId) => {
            setSelectedRemedy((prev) => (prev === remedyId ? 'all' : remedyId));
          }}
          remedyCounts={remedyCounts}
        />

        {selectedRemedy !== 'all' && (
          <div className="flex items-center justify-between gap-2 bg-[#F8F3EA] border border-[#E5D9C8] px-4 py-2.5 rounded-xl text-xs text-foreground animate-in fade-in duration-200">
            <div className="flex items-center gap-2">
              <Sparkles size={14} className="text-[#B88A44]" />
              <span>
                Filtered by Remedy:{' '}
                <strong className="text-[#713B32]">
                  {REMEDIES_NAV_LIST.find((r) => r.id === selectedRemedy)?.name} (
                  {REMEDIES_NAV_LIST.find((r) => r.id === selectedRemedy)?.sanskrit})
                </strong>
              </span>
            </div>
            <div className="flex items-center gap-3">
              <span className="text-muted-foreground text-[11px]">
                {filtered.length === 0 ? '0 onboarded specialists' : `${filtered.length} specialist${filtered.length === 1 ? '' : 's'} available`}
              </span>
              <button
                onClick={() => setSelectedRemedy('all')}
                className="px-2.5 py-1 rounded-lg bg-[#E5D9C8]/60 hover:bg-[#E5D9C8] text-[#713B32] font-bold text-[11px] transition-colors flex items-center gap-1 cursor-pointer"
              >
                <X size={12} /> Clear Filter
              </button>
            </div>
          </div>
        )}

        <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 lg:grid-cols-4 xl:grid-cols-5 gap-6 lg:gap-8">
          {filtered.map((ast, i) => (
            <motion.div
              key={ast.id}
              initial={{ opacity: 0, y: 20 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ delay: i * 0.05 }}
              className="bg-[#FFFDFC] rounded-2xl border border-[#E5D9C8] hover:border-[#B88A44] transition-all duration-300 shadow-sm hover:shadow-xl card-hover flex flex-col overflow-hidden group w-full"
            >
              {/* Profile Image (Complete Image Visible) */}
              <div className="relative w-full aspect-[4/3] bg-[#F8F3EA] p-2 overflow-hidden flex items-center justify-center">
                <img
                  src={
                    ast.image && typeof ast.image === 'string' && ast.image.trim() !== ''
                      ? ast.image
                      : `https://ui-avatars.com/api/?name=${encodeURIComponent(ast.name || 'Astrologer')}&background=713B32&color=fff&size=512`
                  }
                  alt={`${ast.name} - verified astrologer`}
                  className="w-full h-full object-contain rounded-xl group-hover:scale-105 transition-transform duration-300"
                  onError={(e) => {
                    (e.currentTarget as HTMLImageElement).src =
                      `https://ui-avatars.com/api/?name=${encodeURIComponent(ast.name || 'Astrologer')}&background=713B32&color=fff&size=512`;
                  }}
                />
                {/* Verified / Probation Badge */}
                <div className="absolute top-3 left-3 z-10 bg-[#15803d] text-white text-[9px] font-bold px-2 py-0.5 rounded tracking-wider uppercase shadow-md flex items-center gap-1">
                  {ast.badge || 'VERIFIED'}
                </div>

                {/* Online Status Pill */}
                <div className="absolute top-3 right-3 z-10">
                  <span
                    className={`inline-flex items-center px-1.5 py-0.5 rounded-full text-[9px] font-semibold backdrop-blur-md ${
                      ast.status === 'online'
                        ? 'bg-black/60 text-green-400 border border-green-500/30'
                        : 'bg-black/60 text-gray-300'
                    }`}
                  >
                    <span
                      className={`w-1.5 h-1.5 rounded-full mr-1 ${
                        ast.status === 'online' ? 'bg-green-400 animate-pulse' : 'bg-gray-400'
                      }`}
                    />
                    {ast.status === 'online' ? 'Online' : 'Offline'}
                  </span>
                </div>
              </div>

              {/* Content Section (Centered, Clean & Balanced) */}
              <div className="p-3.5 text-center flex-1 flex flex-col justify-between space-y-1.5 bg-[#FFFDFC]">
                <div className="space-y-1">
                  {/* Name */}
                  <h3 className="font-bold text-[#292522] text-sm sm:text-base leading-tight truncate capitalize">
                    {ast.name}
                  </h3>

                  {/* Specialty */}
                  <p className="text-xs text-[#6B5E55] font-medium truncate capitalize">
                    {Array.isArray(ast.specialty) ? ast.specialty.join(', ') : ast.specialty}
                  </p>

                  {/* Experience */}
                  <p className="text-[11px] text-[#6B5E55]/90 font-medium">
                    {ast.experience}+ Years Exp.
                  </p>

                  {/* Rating */}
                  <div className="flex items-center justify-center gap-1 text-xs font-bold text-[#292522] pt-0.5">
                    <Star size={13} fill="#D8B66A" className="text-[#B88A44] flex-shrink-0" />
                    <span className="font-bold text-[#292522]">{ast.rating}</span>
                    <span className="text-[#6B5E55] font-normal text-[11px]">
                      ({ast.reviews.toLocaleString()})
                    </span>
                  </div>

                  {/* Price & Languages */}
                  <div className="flex items-center justify-center gap-1.5 text-xs text-[#6B5E55] pt-1.5 border-t border-[#E5D9C8] mt-1">
                    <span className="font-extrabold text-[#713B32] text-sm tabular-nums">
                      {formatPrice(ast.pricePerMin)}/min
                    </span>
                    {ast.languages && ast.languages.length > 0 && (
                      <>
                        <span className="text-[#E5D9C8]">•</span>
                        <span className="truncate max-w-[100px] text-[#6B5E55] font-medium">
                          {ast.languages.slice(0, 2).join(', ')}
                        </span>
                      </>
                    )}
                  </div>
                </div>

                {/* Consult Now Button & Profile Link */}
                <div className="pt-1.5 space-y-1">
                  <button
                    onClick={() => {
                      setSelectedAstrologer(ast);
                      setConsultationType('call');
                      setBookingStep(1);
                    }}
                    disabled={ast.status === 'offline'}
                    className="w-full inline-flex items-center justify-center py-2 px-3 rounded-full font-bold text-xs text-white uppercase tracking-wider bg-[#713B32] hover:bg-[#552B24] shadow-md hover:shadow-lg transition-all active:scale-[0.98] disabled:opacity-40 disabled:cursor-not-allowed"
                  >
                    CONSULT NOW
                  </button>
                  <Link
                    href={`/astrologer/${ast.id}`}
                    className="block text-center text-[11px] font-semibold text-[#713B32] hover:text-[#B88A44] transition-colors pt-0.5"
                  >
                    View Full Profile →
                  </Link>
                </div>
              </div>
            </motion.div>
          ))}
        </div>

        {filtered.length === 0 && (
          <div className="bg-[#FFFDFC] rounded-2xl border border-[#E5D9C8] p-8 sm:p-12 text-center max-w-lg mx-auto shadow-sm space-y-4 my-8">
            <div className="w-16 h-16 rounded-2xl bg-[#F8F3EA] text-[#B88A44] flex items-center justify-center mx-auto border border-[#E5D9C8]">
              {selectedRemedy !== 'all' ? (
                (() => {
                  const CurrentIcon = REMEDIES_NAV_LIST.find((r) => r.id === selectedRemedy)?.icon || Sparkles;
                  return <CurrentIcon size={28} />;
                })()
              ) : (
                <Users size={28} />
              )}
            </div>
            <div className="space-y-1.5">
              <h3 className="text-base sm:text-lg font-bold text-[#713B32]">
                {selectedRemedy !== 'all'
                  ? `No Human Astrologers for ${REMEDIES_NAV_LIST.find((r) => r.id === selectedRemedy)?.name} Yet`
                  : 'No Astrologers Match Your Search'}
              </h3>
              <p className="text-xs text-muted-foreground leading-relaxed">
                {selectedRemedy !== 'all'
                  ? `Presently, there are no verified human astrologers onboarded specializing in ${REMEDIES_NAV_LIST.find((r) => r.id === selectedRemedy)?.name}. Astrologers with this specialization will automatically appear here once onboarded and verified.`
                  : 'Try adjusting your search criteria, category, or filter options.'}
              </p>
            </div>

            <div className="pt-2 flex flex-col sm:flex-row items-center justify-center gap-3">
              {selectedRemedy !== 'all' && (
                <Link
                  href={`/talk-to-ai-astrologer?remedy=${selectedRemedy}`}
                  className="w-full sm:w-auto px-4 py-2 rounded-xl text-xs font-bold bg-gradient-to-r from-[#C9952B] to-[#b08022] hover:from-[#b08022] hover:to-[#966b1a] text-white shadow-md flex items-center justify-center gap-1.5 transition-all"
                >
                  <Bot size={14} />
                  <span>Consult 4 Verified AI Specialists (Instant Call)</span>
                </Link>
              )}
              <button
                type="button"
                onClick={() => {
                  setSelectedRemedy('all');
                  setActiveCategory('All');
                  setSearch('');
                  setFilterModalState(defaultFilterState);
                }}
                className="w-full sm:w-auto px-4 py-2 rounded-xl text-xs font-semibold bg-[#F8F3EA] hover:bg-[#E5D9C8] text-[#713B32] transition-colors cursor-pointer"
              >
                Clear Filters
              </button>
            </div>
          </div>
        )}
      </div>

      {/* Booking Modal */}
      {mounted &&
        createPortal(
          <AnimatePresence>
            {selectedAstrologer && (
              <motion.div
                initial={{ opacity: 0 }}
                animate={{ opacity: 1 }}
                exit={{ opacity: 0 }}
                className="fixed inset-0 z-[100000] bg-black/60 backdrop-blur-sm flex items-center justify-center p-4"
                onClick={(e) => {
                  if (e.target === e.currentTarget) {
                    if (isWaiting) cancelPendingWait(true);
                    setSelectedAstrologer(null);
                    setBookingStep(1);
                  }
                }}
              >
                <motion.div
                  initial={{ scale: 0.95, opacity: 0 }}
                  animate={{ scale: 1, opacity: 1 }}
                  exit={{ scale: 0.95, opacity: 0 }}
                  transition={{ duration: 0.2 }}
                  className="bg-card rounded-2xl border border-border w-full max-w-2xl max-h-[90vh] overflow-y-auto"
                >
                  {/* Modal Header */}
                  <div className="sticky top-0 bg-card border-b border-border p-5 flex items-center justify-between z-10">
                    <div className="flex items-center gap-3">
                      <AppImage
                        src={selectedAstrologer.image}
                        alt={`${selectedAstrologer.name} booking`}
                        width={40}
                        height={40}
                        className="w-10 h-10 rounded-xl object-cover"
                      />
                      <div>
                        <h2 className="font-bold text-foreground">{selectedAstrologer.name}</h2>
                        <p className="text-xs text-muted-foreground">
                          {selectedAstrologer.specialty[0]} ·{' '}
                          {formatPrice(selectedAstrologer.pricePerMin)}/min
                        </p>
                      </div>
                    </div>
                    <button
                      onClick={() => {
                        if (isWaiting) cancelPendingWait(true);
                        setSelectedAstrologer(null);
                        setBookingStep(1);
                      }}
                      className="p-2 rounded-xl hover:bg-muted transition-all"
                    >
                      <X size={18} className="text-muted-foreground" />
                    </button>
                  </div>

                  {/* Step Indicator */}
                  <div className="flex items-center justify-between relative p-5 border-b border-border">
                    <div className="absolute left-0 top-1/2 -translate-y-1/2 w-full h-0.5 bg-border -z-10" />
                    {[
                      { step: 1, label: 'Type' },
                      { step: 2, label: 'Payment' },
                    ].map((s) => (
                      <div key={s.step} className="flex items-center gap-3 bg-card px-2">
                        <div
                          className={`w-6 h-6 rounded-full flex items-center justify-center text-xs font-bold ${bookingStep >= s.step ? 'gold-gradient-bg text-white' : 'bg-muted text-muted-foreground'}`}
                        >
                          {s.step}
                        </div>
                        <span
                          className={`text-xs font-semibold ${bookingStep >= s.step ? 'text-foreground' : 'text-muted-foreground'}`}
                        >
                          {s.label}
                        </span>
                      </div>
                    ))}
                  </div>

                  <div className="p-5">
                    {bookingStep === 1 && (
                      <div className="space-y-5">
                        <div>
                          <h3 className="font-semibold text-foreground mb-4">
                            Choose Consultation Type
                          </h3>
                          <div className="grid grid-cols-2 gap-3">
                            {(['video', 'call'] as const).map((type) => (
                              <button
                                key={type}
                                onClick={() => setConsultationType(type)}
                                className={`p-4 rounded-xl border-2 transition-all flex flex-col items-center gap-2 ${consultationType === type ? 'border-[#C9952B] bg-[#C9952B]/10' : 'border-border hover:border-[#C9952B]/50'}`}
                              >
                                {type === 'video' ? (
                                  <Video
                                    size={24}
                                    className={
                                      consultationType === type
                                        ? 'text-[#C9952B]'
                                        : 'text-muted-foreground'
                                    }
                                  />
                                ) : (
                                  <Phone
                                    size={24}
                                    className={
                                      consultationType === type
                                        ? 'text-[#C9952B]'
                                        : 'text-muted-foreground'
                                    }
                                  />
                                )}
                                <span className="font-semibold text-sm text-foreground capitalize">
                                  {type} Consultation
                                </span>
                                <span className="text-xs text-muted-foreground">
                                  {type === 'video' ? 'Face-to-face video call' : 'Audio only'}
                                </span>
                              </button>
                            ))}
                          </div>
                        </div>
                        <div>
                          <h3 className="font-semibold text-foreground mb-3">
                            Select Duration
                          </h3>
                          <div className="grid grid-cols-4 gap-2">
                            {[5, 15, 30, 60].map((mins) => (
                              <button
                                key={mins}
                                type="button"
                                onClick={() => setSelectedDuration(mins)}
                                className={`p-3 rounded-xl border-2 transition-all flex flex-col items-center ${
                                  selectedDuration === mins
                                    ? 'border-[#C9952B] bg-[#C9952B]/10'
                                    : 'border-border hover:border-[#C9952B]/50'
                                }`}
                              >
                                <span className="font-bold text-sm text-foreground">{mins} min</span>
                                <span className="text-[11px] text-muted-foreground tabular-nums">
                                  {formatPrice((selectedAstrologer.pricePerMin || 25) * mins)}
                                </span>
                              </button>
                            ))}
                          </div>
                        </div>
                        <div className="p-4 rounded-xl bg-muted/50 border border-border">
                          <p className="text-xs text-muted-foreground mb-1">
                            About {selectedAstrologer.name}
                          </p>
                          <p className="text-sm text-foreground">{selectedAstrologer.about}</p>
                        </div>
                        <button
                          onClick={() => setBookingStep(2)}
                          className="w-full py-3 rounded-xl font-semibold gold-gradient-bg text-white hover:opacity-90 transition-all flex items-center justify-center gap-2"
                        >
                          Continue to Payment <ChevronRight size={16} />
                        </button>
                      </div>
                    )}

                    {/* Step 2 (Payment) */}
                    {bookingStep === 2 && (
                      <div className="space-y-5">
                        <div className="p-4 rounded-xl bg-muted/50 border border-border space-y-3">
                          <h3 className="font-semibold text-foreground">Booking Summary</h3>
                          {[
                            { label: 'Astrologer', value: selectedAstrologer.name },
                            {
                              label: 'Type',
                              value:
                                consultationType === 'video'
                                  ? 'Video Consultation'
                                  : 'Phone Consultation',
                            },
                            {
                              label: 'Selected Duration',
                              value: `${selectedDuration} mins`,
                            },
                            {
                              label: 'Rate',
                              value: `${formatPrice(selectedAstrologer.pricePerMin)}/min`,
                            },
                          ].map((item) => (
                            <div key={item.label} className="flex justify-between text-sm">
                              <span className="text-muted-foreground">{item.label}</span>
                              <span className="font-medium text-foreground text-right">
                                {item.value}
                              </span>
                            </div>
                          ))}
                          <div className="border-t border-border pt-3 flex justify-between">
                            <span className="font-semibold text-foreground">
                              Estimated Total ({selectedDuration} mins)
                            </span>
                            <span className="text-xl font-bold text-[#C9952B] tabular-nums">
                              {formatPrice(selectedAstrologer.pricePerMin * selectedDuration)}
                            </span>
                          </div>
                        </div>

                        {/* Currency note */}
                        <div className="flex items-center gap-2 p-3 rounded-xl bg-[#C9952B]/10 border border-[#C9952B]/20">
                          <Globe size={14} className="text-[#C9952B]" />
                          <p className="text-xs text-muted-foreground">
                            Paying in{' '}
                            <span className="font-semibold text-[#C9952B]">
                              {currencyCode === 'INR' ? 'Indian Rupee' : 'US Dollar'} (
                              {currencyCode})
                            </span>{' '}
                            · Automatically detected for your region
                          </p>
                        </div>

                        <div>
                          <h3 className="font-semibold text-foreground mb-3">Payment Method</h3>
                          {!user ? (
                            <div className="p-4 rounded-xl border border-amber-500/30 bg-amber-500/10 text-center space-y-2">
                              <p className="text-sm font-medium text-foreground">
                                Please sign in to connect using your AstroParihar wallet.
                              </p>
                              <p className="text-xs text-muted-foreground">
                                Your balance and live consultation room are linked to your account.
                              </p>
                            </div>
                          ) : (
                            <>
                              <div className="p-4 rounded-xl border border-border flex items-center justify-between">
                                <div className="flex items-center gap-3">
                                  <div className="w-10 h-10 rounded-full bg-[#C9952B]/20 flex items-center justify-center">
                                    <span className="text-xl">👛</span>
                                  </div>
                                  <div>
                                    <p className="font-medium text-foreground">My Wallet</p>
                                    <p
                                      className={`text-sm ${(userData?.walletBalance || 0) >= selectedAstrologer.pricePerMin * Math.max(5, selectedDuration) ? 'text-green-500' : 'text-red-500'}`}
                                    >
                                      Available: {formatPrice(userData?.walletBalance || 0)}
                                    </p>
                                  </div>
                                </div>
                                {(userData?.walletBalance || 0) <
                                  selectedAstrologer.pricePerMin * Math.max(5, selectedDuration) && (
                                  <button
                                    onClick={() =>
                                      router.push(
                                        `/wallet?redirect=${encodeURIComponent('/talk-to-astrologer')}`
                                      )
                                    }
                                    className="px-4 py-2 rounded-lg bg-red-500/10 text-red-500 text-sm font-semibold hover:bg-red-500/20 transition-colors"
                                  >
                                    Recharge
                                  </button>
                                )}
                              </div>
                              {(userData?.walletBalance || 0) < selectedAstrologer.pricePerMin * Math.max(5, selectedDuration) && (
                                <p className="text-xs text-red-500 mt-2 text-center">
                                  Minimum {formatPrice(selectedAstrologer.pricePerMin * Math.max(5, selectedDuration))} ({selectedDuration} mins) required. Please recharge your wallet to continue.
                                </p>
                              )}
                            </>
                          )}
                        </div>

                        <div className="flex gap-3">
                          {isWaiting ? (
                            <button
                              type="button"
                              onClick={() => cancelPendingWait(true)}
                              className="flex-1 py-3 rounded-xl border border-red-500/30 bg-red-500/10 text-red-500 text-sm font-semibold hover:bg-red-500/20 transition-all"
                            >
                              Cancel Request
                            </button>
                          ) : (
                            <button
                              onClick={() => setBookingStep(1)}
                              className="flex-1 py-3 rounded-xl border border-border text-sm font-semibold hover:border-[#C9952B]/50 transition-all"
                            >
                              Back
                            </button>
                          )}
                          {!user ? (
                            <button
                              onClick={() =>
                                router.push(
                                  `/sign-up-login-screen?redirect=${encodeURIComponent('/talk-to-astrologer')}`
                                )
                              }
                              className="flex-1 py-3 rounded-xl font-semibold gold-gradient-bg text-white hover:opacity-90 transition-all flex items-center justify-center gap-2"
                            >
                              Sign In to Call
                            </button>
                          ) : (userData?.walletBalance || 0) < selectedAstrologer.pricePerMin * Math.max(5, selectedDuration) ? (
                            <button
                              onClick={() =>
                                router.push(
                                  `/wallet?redirect=${encodeURIComponent('/talk-to-astrologer')}`
                                )
                              }
                              className="flex-1 py-3 rounded-xl font-semibold bg-red-500/10 text-red-500 hover:bg-red-500/20 transition-all flex items-center justify-center gap-2"
                            >
                              Recharge Wallet
                            </button>
                          ) : (
                            <button
                              onClick={handleBook}
                              disabled={isBooking || isWaiting}
                              className="flex-1 py-3 rounded-xl font-semibold gold-gradient-bg text-white hover:opacity-90 transition-all disabled:opacity-60 flex items-center justify-center gap-2"
                            >
                              {isWaiting ? (
                                <>
                                  <div className="w-4 h-4 border-2 border-white/30 border-t-white rounded-full animate-spin" />
                                  Waiting for Astrologer...
                                </>
                              ) : isBooking ? (
                                <div className="w-5 h-5 border-2 border-white/30 border-t-white rounded-full animate-spin" />
                              ) : (
                                <>
                                  <Phone size={16} /> Connect Now
                                </>
                              )}
                            </button>
                          )}
                        </div>
                      </div>
                    )}
                  </div>
                </motion.div>
              </motion.div>
            )}
          </AnimatePresence>,
          document.body
        )}

      {/* Comprehensive Astrologer Filters Modal (Matching Design & Dynamic Data) */}
      <AstrologerFilterModal
        isOpen={isFilterModalOpen}
        onClose={() => setIsFilterModalOpen(false)}
        filterState={filterModalState}
        onApply={(newState) => setFilterModalState(newState)}
        onReset={() => {
          setFilterModalState(defaultFilterState);
          setActiveCategory('All');
          setSearch('');
        }}
        dynamicSkills={dynamicSkills}
        dynamicLanguages={dynamicLanguages}
        dynamicCountries={dynamicCountries}
        dynamicGenders={dynamicGenders}
      />
    </div>
  );
}
