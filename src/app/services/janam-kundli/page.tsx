'use client';
import React, { useState, useEffect } from 'react';
import Image from 'next/image';
import Link from 'next/link';
import { motion, AnimatePresence } from 'framer-motion';
import {
  Sparkles,
  Calendar,
  Clock,
  MapPin,
  User,
  Star,
  ArrowRight,
  ShieldCheck,
  ChevronDown,
  BookOpen,
  Compass,
  Sun,
  Globe,
  FileText,
  CheckCircle2,
  Heart,
  Coins,
  Activity,
  PhoneCall,
  Bot,
  Users,
  Plus,
} from 'lucide-react';
import CityLocationInput from '@/components/CityLocationInput';
import AstrologerCtaBanner from '@/components/AstrologerCtaBanner';
import DynamicPageContent from '@/components/DynamicPageContent';
import { useUserData } from '@/lib/useUserData';
import { useBirthProfiles, formatDisplayDob, toDateInputValue, toTimeInputValue } from '@/context/BirthProfileContext';
import { calculateBirthChartData } from '@/lib/vedicAstrologyEngine';
import VedicSquareChart from '@/components/VedicSquareChart';
import { getActiveCustomerProfile, saveActiveCustomerProfile } from '@/lib/customerProfile';

export default function FreeJanamKundliPage() {
  const { user, userData } = useUserData();
  const { profiles, activeProfile, setActiveProfile, openProfileModal } = useBirthProfiles();
  const [formData, setFormData] = useState({
    name: '',
    gender: 'Male',
    dob: '',
    tob: '',
    pob: '',
    lat: '',
    lon: '',
  });

  // Automatically sync with active birth profile whenever selected or updated
  useEffect(() => {
    const profile = getActiveCustomerProfile(userData);
    setFormData((prev) => ({
      ...prev,
      name: activeProfile?.name || profile.name || prev.name,
      gender: activeProfile?.gender || profile.gender || prev.gender || 'Male',
      dob: toDateInputValue(activeProfile?.dob || profile.dob) || prev.dob,
      tob: toTimeInputValue(activeProfile?.time || profile.tob) || prev.tob,
      pob: activeProfile?.place || profile.pob || prev.pob,
      lat: activeProfile?.lat || profile.lat || prev.lat || '',
      lon: activeProfile?.lon || profile.lon || prev.lon || '',
    }));
  }, [activeProfile, userData]);

  const [activeTab, setActiveTab] = useState<
    'overview' | 'd1' | 'd9' | 'planets' | 'dasha' | 'yogas' | 'predictions' | 'remedies'
  >('overview');
  const [horoscopeReport, setHoroscopeReport] = useState<any | null>(null);
  const [apiReportData, setApiReportData] = useState<any | null>(null);
  const [isCalculating, setIsCalculating] = useState(false);

  const handleLocationChange = (city: string, details?: { lat?: string; lon?: string }) => {
    setFormData((prev) => ({
      ...prev,
      pob: city,
      lat: details?.lat || prev.lat,
      lon: details?.lon || prev.lon,
    }));
  };

  const handleCalculate = async (e: React.FormEvent) => {
    e.preventDefault();
    setIsCalculating(true);

    saveActiveCustomerProfile({
      name: formData.name,
      dob: formData.dob,
      tob: formData.tob,
      pob: formData.pob,
      gender: formData.gender,
      lat: formData.lat,
      lon: formData.lon,
    });

    const calculatedBase = calculateBirthChartData(
      formData.dob || new Date().toISOString().split('T')[0],
      formData.tob || '12:00 PM',
      formData.pob || 'India',
      formData.lat || '20.59',
      formData.lon || '78.96',
      formData.name || 'Devotee',
      formData.gender || 'Male'
    );

    const computedHoroscope = {
      recommendationTitle: 'Free Janam Kundli Report',
      recommendationName: `${formData.name || 'Devotee'}'s Personalized Vedic Chart Analysis`,
      timing: `Generated on ${new Date().toLocaleDateString('en-US', { day: 'numeric', month: 'short', year: 'numeric' })}`,
      duration: 'Lifetime Kundli Insights',
      ...calculatedBase,
    };

    setHoroscopeReport(computedHoroscope);

    try {
      const res = await fetch('/api/generate-report', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          userId: user?.uid || 'guest-user',
          userEmail: user?.email || '',
          type: 'Free Janam Kundli Report',
          details: {
            name: formData.name,
            gender: formData.gender,
            dob: formData.dob,
            time: formData.tob,
            place: formData.pob,
            lat: formData.lat,
            lon: formData.lon,
          },
          reportData: computedHoroscope,
        }),
      });

      const data = await res.json();
      if (data?.reportData) {
        const activeLagna = data.reportData.ascendant || computedHoroscope.ascendant;
        const activeMoon = data.reportData.moonSign || computedHoroscope.moonSign;
        const activeNakshatra = data.reportData.nakshatra || computedHoroscope.nakshatra;
        const activeDasha = data.reportData.dasha || computedHoroscope.dasha;
        const safeAnalysis = data.reportData.astrologicalAnalysis || computedHoroscope.astrologicalAnalysis;

        const safeReportData = {
          ...data.reportData,
          ascendant: activeLagna,
          moonSign: activeMoon,
          nakshatra: activeNakshatra,
          dasha: activeDasha,
          astrologicalAnalysis: safeAnalysis,
        };

        setApiReportData(safeReportData);
        setHoroscopeReport((prev: any) => ({
          ...prev,
          ...safeReportData,
          predictions: data.reportData.predictions || prev?.predictions,
          astrologicalAnalysis: safeAnalysis,
        }));
      }
    } catch (err) {
      console.warn('API report call error:', err);
    }

    setIsCalculating(false);
    setTimeout(() => {
      document.getElementById('report-section')?.scrollIntoView({ behavior: 'smooth' });
    }, 100);
  };

  const houseGuide = [
    {
      num: '1st House',
      title: 'Lagna (Ascendant)',
      desc: 'Personality, physical constitution, self-expression, and general life orientation.',
    },
    {
      num: '2nd House',
      title: 'Dhan Bhava',
      desc: 'Wealth, family lineage, speech, liquid assets, and early childhood values.',
    },
    {
      num: '3rd House',
      title: 'Sahaj Bhava',
      desc: 'Courage, communication, siblings, short-distance travels, and mental initiative.',
    },
    {
      num: '4th House',
      title: 'Sukha Bhava',
      desc: 'Home, domestic tranquility, mother, land, vehicles, and inner emotional peace.',
    },
    {
      num: '5th House',
      title: 'Putra & Trikona',
      desc: 'Creativity, education, romance, intelligence, children, and past-life karma (Purva Punya).',
    },
    {
      num: '6th House',
      title: 'Shatru Bhava',
      desc: 'Health challenges, debts, daily work routine, competition, and overcoming obstacles.',
    },
    {
      num: '7th House',
      title: 'Yuvati Bhava',
      desc: 'Marriage, life partner, legal partnerships, contracts, and public relations.',
    },
    {
      num: '8th House',
      title: 'Aayu Bhava',
      desc: 'Transformation, longevity, sudden gains, occult knowledge, and hidden mysteries.',
    },
    {
      num: '9th House',
      title: 'Bhagya Bhava',
      desc: 'Luck, higher wisdom, spiritual dharma, mentors/father, and long-distance travel.',
    },
    {
      num: '10th House',
      title: 'Karma Bhava',
      desc: 'Career, status, authority, public recognition, karma, and executive strength.',
    },
    {
      num: '11th House',
      title: 'Labha Bhava',
      desc: 'Income, financial gains, social networks, fulfillment of desires, and elder siblings.',
    },
    {
      num: '12th House',
      title: 'Vyaya Bhava',
      desc: 'Moksha (liberation), spiritual retreat, foreign connections, subconscious mind, and expenditure.',
    },
  ];

  return (
    <div className="min-h-screen bg-background dark text-foreground">
      {/* Fullscreen Hero Section with Image as Background */}
      <section className="relative overflow-hidden border-b border-[#B88A44]/20 flex flex-col justify-center min-h-[85vh] lg:min-h-[90vh] pt-24 lg:pt-28 pb-16 lg:pb-24">
        {/* Background Image with Vedic Cosmic Overlay */}
        <div className="absolute inset-0 z-0 select-none pointer-events-none">
          <Image
            src="/images/horoscope_banner.jpg"
            alt="Vedic Janam Kundli Background"
            fill
            className="object-cover object-center lg:object-right scale-100"
            priority
          />
          {/* Targeted overlays: dark gradient on left for crisp readability, open on right for vivid zodiac mandala */}
          <div className="absolute inset-0 bg-gradient-to-r from-[#170b16]/95 via-[#230f20]/85 to-[#170b16]/40" />
          <div className="absolute inset-0 bg-gradient-to-t from-[#1b0d1a] via-transparent to-[#150914]/50" />
        </div>

        {/* Ambient Glows */}
        <div className="absolute top-1/4 left-1/4 w-96 h-96 rounded-full bg-[#713B32]/30 blur-3xl pointer-events-none z-0" />
        <div className="absolute bottom-1/3 right-1/4 w-96 h-96 rounded-full bg-[#C9952B]/20 blur-3xl pointer-events-none z-0" />

        <div className="relative z-10 flex-1 flex items-center">
          <div className="max-w-screen-2xl mx-auto px-6 lg:px-10 w-full">
            <div className="max-w-3xl space-y-6">
              {/* Badge */}
              <motion.div
                initial={{ opacity: 0, y: -15 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ duration: 0.6 }}
              >
                <span className="inline-flex items-center gap-2 px-4 py-2 rounded-full text-xs sm:text-sm font-bold tracking-wide bg-[#B88A44]/20 text-[#F6D075] border border-[#B88A44]/40 shadow-xl shadow-black/20 backdrop-blur-md">
                  <Sparkles size={15} className="text-[#F6D075] animate-pulse" />
                  Free Authentic Vedic Janam Kundli
                </span>
              </motion.div>

              {/* Main Headline */}
              <motion.div
                initial={{ opacity: 0, x: -30 }}
                animate={{ opacity: 1, x: 0 }}
                transition={{ duration: 0.7, delay: 0.1 }}
                className="space-y-4"
              >
                <h1 className="text-4xl sm:text-5xl md:text-6xl lg:text-7xl font-extrabold text-white tracking-tight leading-[1.12] drop-shadow-lg">
                  Free Online <br />
                  <span className="text-transparent bg-clip-text bg-gradient-to-r from-[#F6D075] via-[#FFE29F] to-[#D4A03D] drop-shadow-sm">
                    Janam Kundli
                  </span>
                </h1>
                <p className="text-base sm:text-lg md:text-xl text-[#F8F3EA]/90 font-medium leading-relaxed max-w-2xl drop-shadow">
                  Generate your authentic Vedic birth chart (Kundli) with exact Lagna, Moon Rashi,
                  Nakshatra, planetary positions, D9 Navamsha, and lifetime Dasha predictions.
                </p>
              </motion.div>

              {/* Feature Highlights */}
              <motion.div
                initial={{ opacity: 0, y: 15 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ duration: 0.7, delay: 0.2 }}
                className="flex flex-wrap gap-3 pt-2"
              >
                <div className="flex items-center gap-2.5 px-4 py-2.5 rounded-2xl bg-black/45 border border-white/15 backdrop-blur-md shadow-lg">
                  <Star size={16} className="text-[#F6D075]" />
                  <span className="text-xs sm:text-sm font-semibold text-white/95">
                    100% Accurate Vedic Math
                  </span>
                </div>
                <div className="flex items-center gap-2.5 px-4 py-2.5 rounded-2xl bg-black/45 border border-white/15 backdrop-blur-md shadow-lg">
                  <Sun size={16} className="text-[#F6D075]" />
                  <span className="text-xs sm:text-sm font-semibold text-white/95">
                    Lagna & D9 Navamsha
                  </span>
                </div>
                <div className="flex items-center gap-2.5 px-4 py-2.5 rounded-2xl bg-black/45 border border-white/15 backdrop-blur-md shadow-lg">
                  <Compass size={16} className="text-[#F6D075]" />
                  <span className="text-xs sm:text-sm font-semibold text-white/95">
                    Vimshottari Dasha Analysis
                  </span>
                </div>
              </motion.div>

              {/* Action Buttons */}
              <motion.div
                initial={{ opacity: 0, y: 15 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ duration: 0.7, delay: 0.3 }}
                className="flex flex-wrap items-center gap-3.5 pt-3"
              >
                <button
                  onClick={() => {
                    document.getElementById('form-section')?.scrollIntoView({ behavior: 'smooth' });
                  }}
                  className="px-8 py-4 rounded-full gold-gradient-bg text-[#292522] font-extrabold flex items-center gap-2.5 hover:brightness-110 hover:scale-[1.02] active:scale-[0.98] transition-all shadow-2xl shadow-[#C9952B]/40 text-sm sm:text-base"
                >
                  Check Your Kundli <ArrowRight size={18} />
                </button>
                <Link
                  href="/services/horoscope/love"
                  className="px-5 py-3.5 rounded-full bg-rose-500/20 border border-rose-500/40 text-rose-100 font-bold hover:bg-rose-500/30 hover:scale-[1.02] transition-all flex items-center gap-2 text-xs sm:text-sm backdrop-blur-md shadow-md"
                >
                  <Heart size={15} className="text-rose-400" /> Love
                </Link>
                <Link
                  href="/services/horoscope/finance"
                  className="px-5 py-3.5 rounded-full bg-emerald-500/20 border border-emerald-500/40 text-emerald-100 font-bold hover:bg-emerald-500/30 hover:scale-[1.02] transition-all flex items-center gap-2 text-xs sm:text-sm backdrop-blur-md shadow-md"
                >
                  <Coins size={15} className="text-emerald-400" /> Finance
                </Link>
                <Link
                  href="/services/horoscope/health"
                  className="px-5 py-3.5 rounded-full bg-cyan-500/20 border border-cyan-500/40 text-cyan-100 font-bold hover:bg-cyan-500/30 hover:scale-[1.02] transition-all flex items-center gap-2 text-xs sm:text-sm backdrop-blur-md shadow-md"
                >
                  <Activity size={15} className="text-cyan-400" /> Health
                </Link>
              </motion.div>
            </div>
          </div>
        </div>
      </section>

      {/* Input Form Section */}
      <section id="form-section" className="py-12 lg:py-16 bg-background relative z-10">
        <div className="max-w-6xl mx-auto px-6 lg:px-10">
          <div className="grid lg:grid-cols-12 gap-8 items-start">
            {/* Left/Main Compact Form Card */}
            <div className="lg:col-span-7 glass-card border border-[#B88A44]/30 rounded-3xl p-6 sm:p-8 space-y-6 shadow-2xl">
              <div className="space-y-1">
                <span className="text-xs font-bold text-[#713B32] uppercase tracking-widest bg-[#EDE4D5] px-3 py-1 rounded-full border border-[#E5D9C8] inline-block">
                  New Kundli Generation
                </span>
                <h2 className="text-2xl sm:text-3xl font-bold text-[#292522] pt-1">
                  Enter Birth Details
                </h2>
                <p className="text-xs sm:text-sm text-[#6B5E55]">
                  Accurate birth parameters unlock exact Lagna, Nakshatra & Dasha predictions
                </p>
              </div>

              {profiles.length > 0 && (
                <div className="mb-4 p-3 rounded-2xl bg-[#F8F3EA] border border-[#E5D9C8] flex flex-wrap items-center justify-between gap-2">
                  <div className="flex items-center gap-1.5 overflow-x-auto">
                    <Users size={14} className="text-[#C9952B] shrink-0" />
                    {profiles.map((bp) => {
                      const isSel = activeProfile?.id === bp.id || bp.active;
                      return (
                        <button
                          key={bp.id}
                          type="button"
                          onClick={() => setActiveProfile(bp.id)}
                          className={`px-2.5 py-1 rounded-full text-xs font-bold whitespace-nowrap border flex items-center gap-1 cursor-pointer transition-all ${
                            isSel
                              ? 'bg-[#713B32] text-white border-[#713B32]'
                              : 'bg-white text-[#292522] border-[#E5D9C8] hover:border-[#C9952B]'
                          }`}
                        >
                          <span>{bp.emoji}</span>
                          <span>{bp.name}</span>
                          {bp.dob && <span className="opacity-75 text-[10px]">({formatDisplayDob(bp.dob)})</span>}
                        </button>
                      );
                    })}
                  </div>
                  <button
                    type="button"
                    onClick={() => openProfileModal('add')}
                    className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-[#713B32] text-white text-xs font-bold hover:bg-[#5B2E27] cursor-pointer"
                  >
                    <Plus size={12} /> Add Profile
                  </button>
                </div>
              )}

              <form onSubmit={handleCalculate} className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div className="space-y-1.5">
                  <label className="text-xs font-bold text-[#713B32] uppercase tracking-wider flex items-center gap-1.5">
                    <User size={14} className="text-[#B88A44]" /> Full Name*
                  </label>
                  <input
                    type="text"
                    required
                    placeholder="e.g. Rahul Sharma"
                    value={formData.name}
                    onChange={(e) => setFormData({ ...formData, name: e.target.value })}
                    className="w-full px-4 py-3 rounded-xl bg-[#FFFDFC] border border-[#E5D9C8] focus:border-[#B88A44] focus:ring-2 focus:ring-[#B88A44]/20 text-[#292522] placeholder:text-[#6B5E55]/60 text-sm outline-none shadow-sm transition-all"
                  />
                </div>

                <div className="space-y-1.5">
                  <label className="text-xs font-bold text-[#713B32] uppercase tracking-wider flex items-center gap-1.5">
                    <User size={14} className="text-[#B88A44]" /> Gender*
                  </label>
                  <select
                    value={formData.gender}
                    onChange={(e) => setFormData({ ...formData, gender: e.target.value })}
                    className="w-full px-4 py-3 rounded-xl bg-[#FFFDFC] border border-[#E5D9C8] focus:border-[#B88A44] focus:ring-2 focus:ring-[#B88A44]/20 text-[#292522] text-sm outline-none shadow-sm transition-all cursor-pointer"
                  >
                    <option value="Male" className="bg-[#FFFDFC] text-[#292522]">
                      Male
                    </option>
                    <option value="Female" className="bg-[#FFFDFC] text-[#292522]">
                      Female
                    </option>
                  </select>
                </div>

                <div className="space-y-1.5">
                  <label className="text-xs font-bold text-[#713B32] uppercase tracking-wider flex items-center gap-1.5">
                    <Calendar size={14} className="text-[#B88A44]" /> Birth Date*
                  </label>
                  <input
                    type="date"
                    required
                    value={formData.dob}
                    onChange={(e) => setFormData({ ...formData, dob: e.target.value })}
                    onClick={(e) => (e.target as HTMLInputElement).showPicker?.()}
                    className="w-full px-4 py-3 rounded-xl bg-[#FFFDFC] border border-[#E5D9C8] focus:border-[#B88A44] focus:ring-2 focus:ring-[#B88A44]/20 text-[#292522] text-sm outline-none shadow-sm transition-all cursor-pointer"
                  />
                </div>

                <div className="space-y-1.5">
                  <label className="text-xs font-bold text-[#713B32] uppercase tracking-wider flex items-center gap-1.5">
                    <Clock size={14} className="text-[#B88A44]" /> Birth Time*
                  </label>
                  <input
                    type="time"
                    required
                    value={formData.tob}
                    onChange={(e) => setFormData({ ...formData, tob: e.target.value })}
                    onClick={(e) => (e.target as HTMLInputElement).showPicker?.()}
                    className="w-full px-4 py-3 rounded-xl bg-[#FFFDFC] border border-[#E5D9C8] focus:border-[#B88A44] focus:ring-2 focus:ring-[#B88A44]/20 text-[#292522] text-sm outline-none shadow-sm transition-all cursor-pointer"
                  />
                </div>

                {/* City Autocomplete with OpenStreetMap Coordinates */}
                <div className="sm:col-span-2 space-y-1.5">
                  <CityLocationInput
                    label="Birth Place (City Search & Map Location)*"
                    value={formData.pob}
                    onChange={handleLocationChange}
                    required
                  />
                </div>

                <div className="sm:col-span-2 pt-2">
                  <button
                    type="submit"
                    disabled={isCalculating}
                    className="w-full py-3.5 rounded-full gold-gradient-bg text-[#292522] font-extrabold text-sm sm:text-base shadow-xl hover:brightness-110 active:scale-[0.98] transition-all flex items-center justify-center gap-2 cursor-pointer"
                  >
                    <Sparkles size={18} />
                    <span>
                      {isCalculating
                        ? 'Generating AI Kundli Report...'
                        : 'Generate Free Janam Kundli'}
                    </span>
                  </button>
                </div>
              </form>
            </div>

            {/* Right Information & Value Card */}
            <div className="lg:col-span-5 space-y-4">
              <div className="glass-card border border-[#B88A44]/20 rounded-3xl p-6 sm:p-7 space-y-4 shadow-lg">
                <div className="flex items-center gap-2 text-[#713B32] font-bold text-sm">
                  <Sparkles size={16} className="text-[#B88A44]" />
                  <span>What Your Free Kundli Includes</span>
                </div>

                <ul className="space-y-3 text-xs sm:text-sm text-[#292522]">
                  <li className="flex items-start gap-2.5">
                    <span className="w-5 h-5 rounded-full bg-[#B88A44]/20 text-[#713B32] font-bold flex items-center justify-center flex-shrink-0 text-xs mt-0.5">
                      ✓
                    </span>
                    <div>
                      <strong className="text-[#713B32]">Lagna Chart (D1) & Moon Chart</strong>
                      <p className="text-[#6B5E55] text-xs mt-0.5">
                        Exact planetary house placements, signs & exact degrees.
                      </p>
                    </div>
                  </li>
                  <li className="flex items-start gap-2.5">
                    <span className="w-5 h-5 rounded-full bg-[#B88A44]/20 text-[#713B32] font-bold flex items-center justify-center flex-shrink-0 text-xs mt-0.5">
                      ✓
                    </span>
                    <div>
                      <strong className="text-[#713B32]">D9 Navamsha Chart</strong>
                      <p className="text-[#6B5E55] text-xs mt-0.5">
                        Crucial divisional chart revealing spouse & second-half life destiny.
                      </p>
                    </div>
                  </li>
                  <li className="flex items-start gap-2.5">
                    <span className="w-5 h-5 rounded-full bg-[#B88A44]/20 text-[#713B32] font-bold flex items-center justify-center flex-shrink-0 text-xs mt-0.5">
                      ✓
                    </span>
                    <div>
                      <strong className="text-[#713B32]">Vimshottari Dasha Analysis</strong>
                      <p className="text-[#6B5E55] text-xs mt-0.5">
                        Detailed current Mahadasha, Antardasha & timeline forecasts.
                      </p>
                    </div>
                  </li>
                  <li className="flex items-start gap-2.5">
                    <span className="w-5 h-5 rounded-full bg-[#B88A44]/20 text-[#713B32] font-bold flex items-center justify-center flex-shrink-0 text-xs mt-0.5">
                      ✓
                    </span>
                    <div>
                      <strong className="text-[#713B32]">Manglik & Planetary Dosha Checks</strong>
                      <p className="text-[#6B5E55] text-xs mt-0.5">
                        In-depth evaluations of Manglik, Sade Sati & Kaal Sarp Yogas.
                      </p>
                    </div>
                  </li>
                </ul>

                <div className="pt-2 border-t border-[#E5D9C8] flex items-center justify-between text-xs text-[#6B5E55]">
                  <span className="flex items-center gap-1 font-semibold text-[#713B32]">
                    <ShieldCheck size={14} className="text-emerald-600" /> 100% Private & Free
                  </span>
                  <span>Vedic Astronomical Math</span>
                </div>
              </div>

              {/* Quick Astrologer CTA */}
              <div className="p-5 rounded-2xl bg-gradient-to-br from-[#281123] to-[#170b16] text-white border border-[#B88A44]/30 space-y-2.5 shadow-xl">
                <div className="flex items-center justify-between">
                  <span className="text-xs font-bold text-[#F6D075] uppercase tracking-wider">
                    Need Personal Guidance?
                  </span>
                  <span className="px-2 py-0.5 rounded-full bg-emerald-500/20 text-emerald-300 text-[10px] font-bold">
                    Online Now
                  </span>
                </div>
                <p className="text-xs text-[#F8F3EA]/90 leading-relaxed">
                  Have a certified Vedic Astrologer review your birth chart live for career,
                  marriage, or financial decisions.
                </p>
                <div className="flex flex-col gap-2">
                  <Link
                    href="/talk-to-ai-astrologer"
                    className="inline-flex items-center justify-center gap-1.5 w-full py-2.5 rounded-xl bg-gradient-to-r from-[#C9952B] to-[#b08022] hover:from-[#b08022] hover:to-[#966b1a] text-white font-extrabold text-xs transition-all shadow-md"
                  >
                    <Bot size={13} className="animate-pulse" /> AI Expert Astrologer
                  </Link>
                  <Link
                    href="/talk-to-astrologer"
                    className="inline-flex items-center justify-center gap-1.5 w-full py-2.5 rounded-xl gold-gradient-bg text-[#292522] font-extrabold text-xs hover:brightness-110 transition-all shadow-md"
                  >
                    <PhoneCall size={13} /> Consult Astrologer Live
                  </Link>
                </div>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* Comprehensive Kundli Report Output */}
      <AnimatePresence>
        {horoscopeReport && (
          <section
            id="report-section"
            className="py-10 bg-background/50 border-t border-white/5 space-y-8"
          >
            <div className="max-w-screen-2xl mx-auto px-6 lg:px-10 space-y-6">
              {/* Header Summary Banner */}
              <div className="glass-card p-6 sm:p-8 rounded-3xl border border-white/10 flex flex-wrap items-center justify-between gap-6 shadow-2xl">
                <div className="space-y-2">
                  <div className="flex items-center gap-2 flex-wrap">
                    <span className="px-3 py-1 rounded-full text-xs font-bold bg-[#C9952B]/20 text-[#C9952B] border border-[#C9952B]/30">
                      JANAM KUNDLI REPORT
                    </span>
                    <span className="px-3 py-1 rounded-full text-xs font-bold bg-emerald-500/20 text-emerald-400 border border-emerald-500/30">
                      Saved to My Reports 📄
                    </span>
                  </div>
                  <h2 className="text-3xl font-extrabold text-foreground">
                    Kundli for <span className="text-gradient-gold">{horoscopeReport.name}</span>
                  </h2>
                  <p className="text-xs text-muted-foreground flex items-center gap-3 flex-wrap">
                    <span>📅 {horoscopeReport.dob}</span>
                    <span>⏰ {horoscopeReport.tob}</span>
                    {horoscopeReport.pob && (
                      <span className="flex items-center gap-1">
                        <MapPin size={12} className="text-[#C9952B]" /> {horoscopeReport.pob}
                      </span>
                    )}
                  </p>
                </div>

                <div className="flex items-center gap-2.5 flex-wrap">
                  <Link
                    href="/talk-to-ai-astrologer"
                    className="px-5 py-2.5 rounded-full bg-gradient-to-r from-[#C9952B] to-[#b08022] hover:from-[#b08022] hover:to-[#966b1a] text-white font-bold transition-all flex items-center gap-1.5 text-xs shadow-lg"
                  >
                    <Bot size={14} className="animate-pulse" /> AI Expert Astrologer
                  </Link>
                  <Link
                    href="/talk-to-astrologer"
                    className="px-5 py-2.5 rounded-full bg-[#713B32] hover:bg-[#552B24] text-white font-bold transition-colors flex items-center gap-1.5 text-xs shadow-lg"
                  >
                    <PhoneCall size={14} className="text-[#D8B66A]" /> Talk to Astrologer 📞
                  </Link>
                  <Link
                    href="/my-reports"
                    className="px-5 py-2.5 rounded-full gold-gradient-bg text-white font-bold hover:opacity-90 transition-opacity flex items-center gap-2 text-xs shadow-lg"
                  >
                    <FileText size={14} /> View in My Reports 📄
                  </Link>
                </div>
              </div>

              {/* Dynamic AI Astrological Analysis from API */}
              {apiReportData && (
                <div className="glass-card p-6 sm:p-8 rounded-3xl border border-[#C9952B]/30 space-y-4 bg-[#C9952B]/5">
                  <h3 className="text-xl font-bold text-[#C9952B] flex items-center gap-2">
                    <Sparkles size={20} /> AI Astrological Analysis
                  </h3>
                  <p className="text-sm text-foreground leading-relaxed whitespace-pre-line">
                    {apiReportData.astrologicalAnalysis}
                  </p>
                  {apiReportData.procedure && (
                    <div className="pt-2 border-t border-white/10 space-y-1">
                      <span className="text-xs font-bold text-[#C9952B] uppercase tracking-wider">
                        Recommended Ritual / Procedure
                      </span>
                      <p className="text-xs text-muted-foreground leading-relaxed whitespace-pre-line">
                        {apiReportData.procedure}
                      </p>
                    </div>
                  )}
                </div>
              )}

              {/* Navigation Tabs */}
              <div className="flex items-center gap-2 overflow-x-auto pb-2 border-b border-white/10 no-scrollbar">
                {[
                  { id: 'overview', label: 'Avakhada & Overview' },
                  { id: 'd1', label: 'Lagna Chart (D1)' },
                  { id: 'd9', label: 'Navamsha Chart (D9)' },
                  { id: 'planets', label: 'Planets & Degrees' },
                  { id: 'dasha', label: 'Vimshottari Dasha' },
                  { id: 'yogas', label: 'Yogas & Doshas' },
                  { id: 'predictions', label: 'Life Predictions' },
                  { id: 'remedies', label: 'Vedic Remedies' },
                ].map((tab) => (
                  <button
                    key={tab.id}
                    onClick={() => setActiveTab(tab.id as any)}
                    className={`px-4 py-2.5 rounded-2xl text-xs font-bold whitespace-nowrap transition-all ${
                      activeTab === tab.id
                        ? 'gold-gradient-bg text-white shadow-lg'
                        : 'bg-white/5 text-muted-foreground hover:bg-white/10 hover:text-foreground'
                    }`}
                  >
                    {tab.label}
                  </button>
                ))}
              </div>

              {/* Tab 1: Overview & Avakhada */}
              {activeTab === 'overview' && (
                <div className="space-y-6">
                  <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                    <div className="glass-card p-4 rounded-2xl border border-white/10 space-y-1">
                      <span className="text-[10px] text-muted-foreground font-bold uppercase">
                        ASCENDANT (LAGNA)
                      </span>
                      <p className="text-base font-bold text-[#C9952B]">
                        {horoscopeReport.ascendant}
                      </p>
                    </div>
                    <div className="glass-card p-4 rounded-2xl border border-white/10 space-y-1">
                      <span className="text-[10px] text-muted-foreground font-bold uppercase">
                        SUN SIGN
                      </span>
                      <p className="text-base font-bold text-[#C9952B]">
                        {horoscopeReport.sunSign}
                      </p>
                    </div>
                    <div className="glass-card p-4 rounded-2xl border border-white/10 space-y-1">
                      <span className="text-[10px] text-muted-foreground font-bold uppercase">
                        MOON SIGN (RASHI)
                      </span>
                      <p className="text-base font-bold text-[#C9952B]">
                        {horoscopeReport.moonSign}
                      </p>
                    </div>
                    <div className="glass-card p-4 rounded-2xl border border-white/10 space-y-1">
                      <span className="text-[10px] text-muted-foreground font-bold uppercase">
                        NAKSHATRA
                      </span>
                      <p className="text-base font-bold text-[#C9952B]">
                        {horoscopeReport.nakshatra}
                      </p>
                    </div>
                  </div>

                  <div className="glass-card rounded-3xl p-6 sm:p-8 border border-white/10 space-y-4">
                    <h3 className="text-lg font-bold text-foreground">
                      Avakhada Chakra & Panchang Details
                    </h3>
                    <div className="grid grid-cols-2 sm:grid-cols-4 gap-4 text-xs">
                      <div className="p-3 rounded-xl bg-white/5">
                        <span className="text-muted-foreground block">Nakshatra Lord</span>
                        <span className="font-bold text-foreground">
                          {horoscopeReport.nakshatraLord}
                        </span>
                      </div>
                      <div className="p-3 rounded-xl bg-white/5">
                        <span className="text-muted-foreground block">Tithi</span>
                        <span className="font-bold text-foreground">{horoscopeReport.tithi}</span>
                      </div>
                      <div className="p-3 rounded-xl bg-white/5">
                        <span className="text-muted-foreground block">Yoga</span>
                        <span className="font-bold text-foreground">{horoscopeReport.yoga}</span>
                      </div>
                      <div className="p-3 rounded-xl bg-white/5">
                        <span className="text-muted-foreground block">Karana</span>
                        <span className="font-bold text-foreground">{horoscopeReport.karana}</span>
                      </div>
                    </div>
                  </div>
                </div>
              )}

              {/* Tab 2: D1 Lagna Chart */}
              {activeTab === 'd1' && (
                <div className="glass-card rounded-3xl p-6 sm:p-8 border border-white/10 space-y-8">
                  {/* Square Vedic Birth Chart (South Indian / North Indian) */}
                  <VedicSquareChart chartData={horoscopeReport} chartType="D1" />

                  {/* Detailed 12-House Breakdown */}
                  <div className="space-y-4 pt-4 border-t border-white/10">
                    <div className="flex justify-between items-center flex-wrap gap-2">
                      <h4 className="text-base font-bold text-foreground">
                        12 Bhavas (House-wise Breakdown)
                      </h4>
                      <span className="text-xs font-bold text-[#C9952B] bg-[#C9952B]/10 px-3 py-1 rounded-full border border-[#C9952B]/20">
                        Ascendant: {horoscopeReport.ascendant}
                      </span>
                    </div>

                    <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                      {(horoscopeReport.d1Houses || []).map((item: any) => (
                        <div
                          key={item.house}
                          className="p-4 rounded-2xl bg-white/5 border border-white/10 space-y-1"
                        >
                          <div className="flex justify-between text-xs font-bold">
                            <span className="text-[#C9952B]">{item.house}</span>
                            <span className="text-muted-foreground">{item.sign}</span>
                          </div>
                          <p className="text-xs font-semibold text-foreground pt-1">
                            {item.planets === 'Empty' ? (
                              <span className="text-muted-foreground/60">No Planets</span>
                            ) : (
                              item.planets
                            )}
                          </p>
                        </div>
                      ))}
                    </div>
                  </div>
                </div>
              )}

              {/* Tab 3: D9 Navamsha Chart */}
              {activeTab === 'd9' && (
                <div className="glass-card rounded-3xl p-6 sm:p-8 border border-white/10 space-y-8">
                  {/* Square Vedic Navamsha Chart (South Indian / North Indian) */}
                  <VedicSquareChart chartData={horoscopeReport} chartType="D9" />

                  {/* Detailed 12-House Breakdown */}
                  <div className="space-y-4 pt-4 border-t border-white/10">
                    <div className="flex justify-between items-center flex-wrap gap-2">
                      <h4 className="text-base font-bold text-foreground">
                        D9 Navamsha Bhavas Breakdown
                      </h4>
                      <span className="text-xs font-bold text-rose-400 bg-rose-500/10 px-3 py-1 rounded-full border border-rose-500/20">
                        Spousal & Karmic Strength
                      </span>
                    </div>

                    <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                      {(horoscopeReport.d9Houses || []).map((item: any) => (
                        <div
                          key={item.house}
                          className="p-4 rounded-2xl bg-white/5 border border-white/10 space-y-1"
                        >
                          <div className="flex justify-between text-xs font-bold">
                            <span className="text-[#C9952B]">{item.house}</span>
                            <span className="text-muted-foreground">{item.sign}</span>
                          </div>
                          <p className="text-xs font-semibold text-foreground pt-1">
                            {item.planets === 'Empty' ? (
                              <span className="text-muted-foreground/60">No Planets</span>
                            ) : (
                              item.planets
                            )}
                          </p>
                        </div>
                      ))}
                    </div>
                  </div>
                </div>
              )}

              {/* Tab 4: Planetary Degrees */}
              {activeTab === 'planets' && (
                <div className="glass-card rounded-3xl p-6 sm:p-8 border border-white/10 space-y-4">
                  <h3 className="text-xl font-bold text-foreground">
                    Planetary Degrees & Status Table
                  </h3>
                  <div className="overflow-x-auto">
                    <table className="w-full text-left text-xs">
                      <thead>
                        <tr className="border-b border-white/10 text-muted-foreground uppercase font-bold">
                          <th className="py-3 px-3">Planet</th>
                          <th className="py-3 px-3">Rashi (Sign)</th>
                          <th className="py-3 px-3">Degree</th>
                          <th className="py-3 px-3">House Placement</th>
                          <th className="py-3 px-3">Status</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-white/5">
                        {horoscopeReport.planetaryDegrees.map((p: any) => (
                          <tr key={p.planet} className="hover:bg-white/5 transition-colors">
                            <td className="py-3 px-3 font-bold text-[#C9952B]">{p.planet}</td>
                            <td className="py-3 px-3 font-semibold text-foreground">{p.rashi}</td>
                            <td className="py-3 px-3 font-mono">{p.degree}</td>
                            <td className="py-3 px-3 text-muted-foreground">{p.house}</td>
                            <td className="py-3 px-3 font-bold text-emerald-400">{p.status}</td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                </div>
              )}

              {/* Tab 5: Vimshottari Dasha */}
              {activeTab === 'dasha' && (
                <div className="glass-card rounded-3xl p-6 sm:p-8 border border-white/10 space-y-6">
                  <div className="flex justify-between items-center flex-wrap gap-2">
                    <h3 className="text-xl font-bold text-foreground">Active Vimshottari Dasha</h3>
                    <span className="text-xs font-bold text-[#C9952B] bg-[#C9952B]/20 px-3 py-1 rounded-full">
                      Current: {horoscopeReport.dasha.currentMahadasha} -{' '}
                      {horoscopeReport.dasha.currentAntardasha}
                    </span>
                  </div>

                  <div className="space-y-3">
                    {horoscopeReport.dasha.timeline.map((t: any) => (
                      <div
                        key={t.dasha}
                        className="p-4 rounded-2xl bg-white/5 border border-white/10 flex flex-wrap justify-between items-center gap-2"
                      >
                        <div>
                          <h4 className="font-bold text-foreground text-sm">{t.dasha}</h4>
                          <p className="text-xs text-muted-foreground">{t.effect}</p>
                        </div>
                        <span className="text-xs font-mono font-bold px-3 py-1 rounded-full bg-white/10 text-[#C9952B]">
                          {t.period}
                        </span>
                      </div>
                    ))}
                  </div>
                </div>
              )}

              {/* Tab 6: Yogas & Doshas */}
              {activeTab === 'yogas' && (
                <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                  <div className="glass-card p-6 rounded-3xl border border-white/10 space-y-4">
                    <h3 className="text-lg font-bold text-[#C9952B] flex items-center gap-2">
                      <Sparkles size={18} /> Prominent Yogas
                    </h3>
                    <div className="space-y-3">
                      {horoscopeReport.yogas.map((y: any) => (
                        <div
                          key={y.name}
                          className="p-4 rounded-2xl bg-white/5 border border-white/10 space-y-1"
                        >
                          <h4 className="font-bold text-foreground text-sm">{y.name}</h4>
                          <p className="text-xs text-muted-foreground leading-relaxed">{y.desc}</p>
                        </div>
                      ))}
                    </div>
                  </div>

                  <div className="glass-card p-6 rounded-3xl border border-white/10 space-y-4">
                    <h3 className="text-lg font-bold text-rose-400 flex items-center gap-2">
                      <ShieldCheck size={18} /> Dosha Analysis
                    </h3>
                    <div className="space-y-3">
                      {horoscopeReport.doshas.map((d: any) => (
                        <div
                          key={d.name}
                          className="p-4 rounded-2xl bg-white/5 border border-white/10 space-y-1"
                        >
                          <div className="flex justify-between items-center">
                            <h4 className="font-bold text-foreground text-sm">{d.name}</h4>
                            <span
                              className={`text-[10px] font-bold px-2 py-0.5 rounded ${
                                d.cancelled
                                  ? 'bg-emerald-500/20 text-emerald-400'
                                  : 'bg-rose-500/20 text-rose-400'
                              }`}
                            >
                              {d.status}
                            </span>
                          </div>
                          <p className="text-xs text-muted-foreground leading-relaxed">
                            {d.remedy}
                          </p>
                        </div>
                      ))}
                    </div>
                  </div>
                </div>
              )}

              {/* Tab 7: Life Predictions */}
              {activeTab === 'predictions' && (
                <div className="space-y-6">
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                    <div className="glass-card p-6 rounded-3xl border border-white/10 space-y-2">
                      <h4 className="font-bold text-[#C9952B] text-base">💼 Career & Profession</h4>
                      <p className="text-xs text-muted-foreground leading-relaxed">
                        {horoscopeReport.predictions.career}
                      </p>
                    </div>
                    <div className="glass-card p-6 rounded-3xl border border-emerald-500/20 bg-emerald-500/5 space-y-3">
                      <div className="flex justify-between items-center">
                        <h4 className="font-bold text-emerald-400 text-base flex items-center gap-1.5">
                          <Coins size={16} /> Finance & Wealth
                        </h4>
                        <Link
                          href="/services/horoscope/finance"
                          className="text-[11px] font-bold text-emerald-400 hover:underline flex items-center gap-1"
                        >
                          Deep Dive →
                        </Link>
                      </div>
                      <p className="text-xs text-muted-foreground leading-relaxed">
                        {horoscopeReport.predictions.finance}
                      </p>
                    </div>
                    <div className="glass-card p-6 rounded-3xl border border-rose-500/20 bg-rose-500/5 space-y-3">
                      <div className="flex justify-between items-center">
                        <h4 className="font-bold text-rose-400 text-base flex items-center gap-1.5">
                          <Heart size={16} /> Marriage & Relationships
                        </h4>
                        <Link
                          href="/services/horoscope/love"
                          className="text-[11px] font-bold text-rose-400 hover:underline flex items-center gap-1"
                        >
                          Deep Dive →
                        </Link>
                      </div>
                      <p className="text-xs text-muted-foreground leading-relaxed">
                        {horoscopeReport.predictions.marriage}
                      </p>
                    </div>
                    <div className="glass-card p-6 rounded-3xl border border-cyan-500/20 bg-cyan-500/5 space-y-3">
                      <div className="flex justify-between items-center">
                        <h4 className="font-bold text-cyan-400 text-base flex items-center gap-1.5">
                          <Activity size={16} /> Health & Vitality
                        </h4>
                        <Link
                          href="/services/horoscope/health"
                          className="text-[11px] font-bold text-cyan-400 hover:underline flex items-center gap-1"
                        >
                          Deep Dive →
                        </Link>
                      </div>
                      <p className="text-xs text-muted-foreground leading-relaxed">
                        {horoscopeReport.predictions.health}
                      </p>
                    </div>
                  </div>
                </div>
              )}

              {/* Tab 8: Vedic Remedies */}
              {activeTab === 'remedies' && (
                <div className="glass-card rounded-3xl p-6 sm:p-8 border border-white/10 space-y-4">
                  <h3 className="text-xl font-bold text-foreground">Personalized Vedic Remedies</h3>
                  <div className="space-y-3">
                    {horoscopeReport.remedies.map((rem: string, idx: number) => (
                      <div
                        key={idx}
                        className="p-4 rounded-2xl bg-white/5 border border-white/10 flex items-start gap-3"
                      >
                        <CheckCircle2 size={18} className="text-[#C9952B] shrink-0 mt-0.5" />
                        <p className="text-xs text-muted-foreground leading-relaxed">{rem}</p>
                      </div>
                    ))}
                  </div>
                </div>
              )}

              {/* Dynamic Content Managed via Admin Panel */}
              <DynamicPageContent pageId="janam-kundli" />

              {/* Consultation CTA Banner */}
              <AstrologerCtaBanner
                theme="gold"
                title="Need In-Depth Interpretation of Your Kundli?"
                subtitle="Discuss your D1 Lagna, D9 Navamsha, Vimshottari Mahadasha, and key planetary yogas with a verified Master Astrologer on live call or chat."
                badge="Talk to Senior Vedic Astrologer"
              />
            </div>
          </section>
        )}
      </AnimatePresence>

      {/* SPECIALIZED HOROSCOPES NAVIGATION SECTION */}
      <section className="py-16 bg-background/50 border-t border-white/5">
        <div className="max-w-screen-2xl mx-auto px-6 lg:px-10 space-y-8">
          <div className="text-center space-y-2">
            <span className="text-xs font-bold text-[#C9952B] uppercase tracking-widest">
              Targeted Vedic Forecasts
            </span>
            <h2 className="text-2xl sm:text-3xl font-bold text-foreground">
              Explore Specialized Horoscopes
            </h2>
            <p className="text-xs sm:text-sm text-muted-foreground">
              Select a category below for in-depth astrological analysis and remedies
            </p>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
            {/* Love Card */}
            <Link
              href="/services/horoscope/love"
              className="glass-card p-6 lg:p-8 rounded-3xl border border-rose-500/20 hover:border-rose-500/50 transition-all group flex flex-col justify-between space-y-4 hover:shadow-2xl hover:shadow-rose-500/10"
            >
              <div className="space-y-3">
                <div className="w-14 h-14 rounded-2xl bg-rose-500/10 border border-rose-500/20 flex items-center justify-center text-rose-400 group-hover:scale-110 transition-transform">
                  <Heart size={28} />
                </div>
                <h3 className="text-xl font-bold text-foreground group-hover:text-rose-400 transition-colors">
                  Love & Relationship Horoscope
                </h3>
                <p className="text-xs sm:text-sm text-muted-foreground leading-relaxed">
                  Discover 7th House (Kalatra Bhava), Venusian strength, Manglik alignment,
                  relationship synergy, and marriage timing.
                </p>
              </div>
              <div className="text-xs font-bold text-rose-400 flex items-center gap-1 pt-2">
                Open Love Horoscope{' '}
                <ArrowRight size={14} className="group-hover:translate-x-1 transition-transform" />
              </div>
            </Link>

            {/* Finance Card */}
            <Link
              href="/services/horoscope/finance"
              className="glass-card p-6 lg:p-8 rounded-3xl border border-emerald-500/20 hover:border-emerald-500/50 transition-all group flex flex-col justify-between space-y-4 hover:shadow-2xl hover:shadow-emerald-500/10"
            >
              <div className="space-y-3">
                <div className="w-14 h-14 rounded-2xl bg-emerald-500/10 border border-emerald-500/20 flex items-center justify-center text-emerald-400 group-hover:scale-110 transition-transform">
                  <Coins size={28} />
                </div>
                <h3 className="text-xl font-bold text-foreground group-hover:text-emerald-400 transition-colors">
                  Finance & Wealth Horoscope
                </h3>
                <p className="text-xs sm:text-sm text-muted-foreground leading-relaxed">
                  Analyze Dhana Bhava (2nd House), Labha Bhava (11th House), Jupiter&apos;s wealth
                  yogas, and favorable investment timing.
                </p>
              </div>
              <div className="text-xs font-bold text-emerald-400 flex items-center gap-1 pt-2">
                Open Finance Horoscope{' '}
                <ArrowRight size={14} className="group-hover:translate-x-1 transition-transform" />
              </div>
            </Link>

            {/* Health Card */}
            <Link
              href="/services/horoscope/health"
              className="glass-card p-6 lg:p-8 rounded-3xl border border-cyan-500/20 hover:border-cyan-500/50 transition-all group flex flex-col justify-between space-y-4 hover:shadow-2xl hover:shadow-cyan-500/10"
            >
              <div className="space-y-3">
                <div className="w-14 h-14 rounded-2xl bg-cyan-500/10 border border-cyan-500/20 flex items-center justify-center text-cyan-400 group-hover:scale-110 transition-transform">
                  <Activity size={28} />
                </div>
                <h3 className="text-xl font-bold text-foreground group-hover:text-cyan-400 transition-colors">
                  Health & Vitality Horoscope
                </h3>
                <p className="text-xs sm:text-sm text-muted-foreground leading-relaxed">
                  Evaluate Lagna vitality, 6th House (Roga Bhava), Ayurvedic Tridosha balance
                  (Vata/Pitta/Kapha), and longevity remedies.
                </p>
              </div>
              <div className="text-xs font-bold text-cyan-400 flex items-center gap-1 pt-2">
                Open Health Horoscope{' '}
                <ArrowRight size={14} className="group-hover:translate-x-1 transition-transform" />
              </div>
            </Link>
          </div>
        </div>
      </section>

      {/* Educational Guide */}
      <section className="py-8 lg:py-12 bg-background border-t border-white/5">
        <div className="max-w-screen-2xl mx-auto px-6 lg:px-10 space-y-8">
          <div className="glass-card p-6 lg:p-8 rounded-3xl border border-white/10 space-y-4">
            <h2 className="text-2xl font-bold text-foreground">The 12 Houses Explained</h2>
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
              {houseGuide.map((h) => (
                <div
                  key={h.num}
                  className="p-4 rounded-xl bg-white/5 border border-white/10 space-y-1"
                >
                  <div className="flex items-center justify-between">
                    <span className="text-xs font-bold text-[#C9952B]">{h.num}</span>
                    <span className="text-xs font-semibold text-foreground">{h.title}</span>
                  </div>
                  <p className="text-xs text-muted-foreground leading-relaxed">{h.desc}</p>
                </div>
              ))}
            </div>
          </div>
        </div>
      </section>
    </div>
  );
}
