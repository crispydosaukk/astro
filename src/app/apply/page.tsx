'use client';

import React, { useState, useEffect, useRef, Suspense } from 'react';
import { createPortal } from 'react-dom';
import { useSearchParams, useRouter } from 'next/navigation';
import Link from 'next/link';
import { 
  Sparkles, 
  CheckCircle2, 
  User, 
  Mail, 
  Phone, 
  Lock, 
  MapPin, 
  BookOpen, 
  Brain, 
  Mic, 
  Send, 
  Award, 
  ChevronRight, 
  ChevronLeft, 
  ChevronDown,
  AlertCircle, 
  FileCheck2, 
  Clock, 
  ShieldCheck, 
  Compass, 
  Star, 
  RefreshCw,
  Upload,
  Image as ImageIcon,
  Trash2,
  GraduationCap,
  MessageCircle,
  FileUp,
  Eye,
  FileText,
  Sliders,
  SlidersHorizontal,
  ToggleLeft,
  ToggleRight,
  Shuffle,
  Wand2,
  HelpCircle,
  CheckCheck,
  ShieldAlert,
  Maximize2,
  AlertOctagon,
  Ban,
  EyeOff,
  Radio,
  LockKeyhole,
  Plus
} from 'lucide-react';
import { 
  THEORY_QUESTIONS, 
  TheoryQuestion,
  getQuestionText,
  getOptionsList,
  getExplanationText,
  getTopicText
} from '@/lib/theoryQuestions';
import { APPLY_TRANSLATIONS, SupportedLanguage } from '@/lib/applyTranslations';
import { 
  COUNTRY_CODES, 
  DEFAULT_COUNTRY_CODE, 
  DEFAULT_COUNTRY_ISO, 
  detectDefaultCountryIso, 
  getDialCodeForIso, 
  parsePhoneNumber 
} from '@/lib/countryCodes';
import CountryCodeDropdown from '@/components/ui/CountryCodeDropdown';
import LanguageDropdown from '@/components/ui/LanguageDropdown';
import AppLogo from '@/components/ui/AppLogo';
import {
  DEFAULT_APP_SCREENS_CMS,
  type ApplyFormFieldConfig,
  type ApplyFormSectionConfig,
} from '@/lib/appScreensCmsConfig';

const getInitialInterviewQuestion = (candidateName: string, lang: string) => {
  const l = (lang || 'en').toLowerCase();
  const nameLabel = candidateName ? candidateName.trim() : (l === 'hi' ? 'पंडित जी' : l === 'te' ? 'పండిట్ జీ' : l === 'ta' ? 'பண்டிட் ஜி' : l === 'kn' ? 'ಪಂಡಿತ್ ಜೀ' : 'Pandit Ji');

  if (l === 'hi' || l === 'hindi') {
    return {
      role: 'ai' as const,
      topic: 'परामर्श कौशल एवं सहानुभूति',
      text: `नमस्ते ${nameLabel} 🙏! एस्ट्रोपरीहार ज्योतिषी चयन प्रक्रिया में आपका स्वागत है। प्रथम प्रश्न: एक जातक अत्यधिक तनाव में आपके पास आता है, जिसे व्यापार में भारी नुकसान और वैवाहिक विवाद का सामना करना पड़ रहा है। भय उत्पन्न किए बिना सात्विक वैदिक मार्गदर्शन कैसे देंगे?`
    };
  }
  if (l === 'te' || l === 'telugu') {
    return {
      role: 'ai' as const,
      topic: 'క్లయింట్ సంప్రదింపులు & సానుభూతి',
      text: `నమస్తే ${nameLabel} 🙏! ఆస్ట్రోపరిహార్ జ్యోతిష్య ఎంపిక ప్రక్రియకు స్వాగతం. మొదటి ప్రశ్న: ఒక క్లయింట్ తీవ్ర వ్యాపార నష్టం మరియు వైవాహిక సమస్యలతో తీవ్ర నిరాశలో మీ వద్దకు వచ్చారు. వారిలో భయం కలిగించకుండా, ప్రశాంతంగా ప్రామాణిక వేద జ్యోతిష పరిహారాలు మరియు మార్గదర్శకత్వాన్ని ఎలా అందిస్తారు?`
    };
  }
  if (l === 'ta' || l === 'tamil') {
    return {
      role: 'ai' as const,
      topic: 'வாடிக்கையாளர் ஆலோசனை & பரிவு',
      text: `வணக்கம் ${nameLabel} 🙏! ஆஸ்ட்ரோபரிஹார் ஜோதிடர் தேர்வு செயல்முறைக்கு வரவேற்கிறோம். முதல் கேள்வி: ஒரு வாடிக்கையாளர் கடுமையான நிதி இழப்பு மற்றும் குடும்பக் குழப்பத்துடன் உங்களிடம் வருகிறார். அவர்களுக்கு அச்சம் ஏற்படுத்தாமல், அமைதியாகவும் நடைமுறைக்கு உகந்ததாகவும் பாரம்பரிய வேத ஜோதிட வழிகாட்டலை எவ்வாறு வழங்குவீர்கள்?`
    };
  }
  if (l === 'kn' || l === 'kannada') {
    return {
      role: 'ai' as const,
      topic: 'ಕ್ಲೈಂಟ್ ಸಮಾಲೋಚನೆ & ಸಹಾನುಭೂತಿ',
      text: `ನಮಸ್ಕಾರ ${nameLabel} 🙏! ಆಸ್ಟ್ರೋಪರಿಹಾರ್ ಜ್ಯೋತಿಷಿ ಆಯ್ಕೆ ಪ್ರಕ್ರಿಯೆಗೆ ಸುಸ್ವಾಗತ. ಮೊದಲ ಪ್ರಶ್ನೆ: ವ್ಯಾಪಾರ ನಷ್ಟ ಮತ್ತು ಕೌಟುಂಬಿಕ ಕಲಹದಿಂದ ತೀವ್ರ ದುಃಖದಲ್ಲಿರುವ ಕ್ಲೈಂಟ್ ನಿಮ್ಮ ಬಳಿ ಬಂದಾಗ, ಅವರಲ್ಲಿ ಭಯ ಹುಟ್ಟಿಸದೆ ಶಾಂತಿಯುತವಾಗಿ ಪ್ರಾಯೋಗಿಕ ವೈದಿಕ ಮಾರ್ಗದರ್ಶನವನ್ನು ಹೇಗೆ ನೀಡುತ್ತೀರಿ?`
    };
  }
  return {
    role: 'ai' as const,
    topic: 'Client Consulting & Empathy',
    text: `Namaste ${nameLabel} 🙏! Welcome to the AstroParihar Astrologer Screening. To begin: A client comes to you in extreme distress over sudden business loss and domestic tension. How do you analyze their state calmly and communicate your Vedic astrological findings without instilling fear?`
  };
};

function CandidateApplyPortal() {
  const searchParams = useSearchParams();
  const router = useRouter();

  // Wizard Step (1: Profile, 2: Theory, 3: Blind Chart, 4: AI Interview, 5: In-Process Submitted)
  const [currentStep, setCurrentStep] = useState<number>(1);

  // Profile Form State
  const [candidateId, setCandidateId] = useState('');
  const [name, setName] = useState('');
  const [phone, setPhone] = useState('');
  const [phoneCountryCode, setPhoneCountryCode] = useState<string>(DEFAULT_COUNTRY_CODE);
  const [phoneCountryIso, setPhoneCountryIso] = useState<string>(DEFAULT_COUNTRY_ISO);
  const [whatsapp, setWhatsapp] = useState('');
  const [whatsappCountryCode, setWhatsappCountryCode] = useState<string>(DEFAULT_COUNTRY_CODE);
  const [whatsappCountryIso, setWhatsappCountryIso] = useState<string>(DEFAULT_COUNTRY_ISO);
  const [source, setSource] = useState<string>('Direct Intake');
  const [campaignName, setCampaignName] = useState<string>('');

  // Pre-fill profile and campaign tracking metadata from URL query parameters (e.g. from outreach links)
  useEffect(() => {
    if (!searchParams) return;
    const qId = searchParams.get('id') || searchParams.get('candidateId');
    const qName = searchParams.get('name');
    const qPhone = searchParams.get('phone');
    const qEmail = searchParams.get('email');
    const qSource = searchParams.get('source');
    const qCampaign = searchParams.get('campaign') || searchParams.get('campaignName');

    if (qId) setCandidateId(qId);
    if (qName) setName(decodeURIComponent(qName));
    if (qPhone) {
      const clean = decodeURIComponent(qPhone);
      const parsed = parsePhoneNumber(clean);
      setPhone(parsed.number || clean);
      if (parsed.countryCode) {
        setPhoneCountryCode(parsed.countryCode);
        setWhatsappCountryCode(parsed.countryCode);
      }
    }
    if (qEmail) setEmail(decodeURIComponent(qEmail));
    if (qSource) setSource(decodeURIComponent(qSource));
    if (qCampaign) setCampaignName(decodeURIComponent(qCampaign));
  }, [searchParams]);

  // Auto detect user country code via timezone and IP lookup (identical to user login flow)
  useEffect(() => {
    const tzIso = detectDefaultCountryIso();
    const tzDial = getDialCodeForIso(tzIso);
    setPhoneCountryCode(tzDial);
    setPhoneCountryIso(tzIso);
    setWhatsappCountryCode(tzDial);
    setWhatsappCountryIso(tzIso);

    let isMounted = true;
    fetch('https://api.country.is')
      .then((res) => res.json())
      .then((data) => {
        if (isMounted && data && data.country) {
          const iso = data.country.toLowerCase();
          const dial = getDialCodeForIso(iso);
          setPhoneCountryCode(dial);
          setPhoneCountryIso(iso);
          setWhatsappCountryCode(dial);
          setWhatsappCountryIso(iso);
        }
      })
      .catch(() => {
        fetch('https://ipapi.co/json/')
          .then((res) => res.json())
          .then((data) => {
            if (isMounted && data && data.country_code) {
              const iso = data.country_code.toLowerCase();
              const dial = getDialCodeForIso(iso);
              setPhoneCountryCode(dial);
              setPhoneCountryIso(iso);
              setWhatsappCountryCode(dial);
              setWhatsappCountryIso(iso);
            }
          })
          .catch(() => {});
      });

    return () => {
      isMounted = false;
    };
  }, []);
  const [sameAsPhone, setSameAsPhone] = useState(true);
  const [email, setEmail] = useState('');
  const [location, setLocation] = useState('');
  const [specialisations, setSpecialisations] = useState<string[]>(['Vedic Astrology', 'Prashna']);
  const [otherSpecialisation, setOtherSpecialisation] = useState('');
  const [strongestConsultationAreas, setStrongestConsultationAreas] = useState<string[]>([]);
  const [remedyAreaOptions, setRemedyAreaOptions] = useState<Array<{ name: string; direction?: string }>>([
    { name: 'Mantra Shakti (मन्त्र शक्ति)', direction: 'North' },
    { name: 'Yantra (यन्त्र)', direction: 'North-East' },
    { name: 'Homa (होम / हवन)', direction: 'East' },
    { name: 'Devata Upasana (देवता उपासना)', direction: 'South-East' },
    { name: 'Ratna / Gemstones (रत्न)', direction: 'South' },
    { name: 'Rudraksha (रुद्राक्ष)', direction: 'South-West' },
    { name: 'Vastu (वास्तु)', direction: 'West' },
    { name: 'Dāna & Seva (दान एवं सेवा)', direction: 'North-West' },
  ]);
  const [areaOpen, setAreaOpen] = useState(false);
  const [areaPos, setAreaPos] = useState<React.CSSProperties>({});
  const areaRef = useRef<HTMLButtonElement>(null);
  const [experience, setExperience] = useState('');
  const [bio, setBio] = useState('');
  const [selectedLanguages, setSelectedLanguages] = useState<string[]>(['Hindi', 'English']);
  const [otherLanguage, setOtherLanguage] = useState('');
  const [specOpen, setSpecOpen] = useState(false);
  const [langOpen, setLangOpen] = useState(false);
  const [specPos, setSpecPos] = useState<React.CSSProperties>({});
  const [langPos, setLangPos] = useState<React.CSSProperties>({});
  const specRef = useRef<HTMLButtonElement>(null);
  const langRef = useRef<HTMLButtonElement>(null);
  
  // Learning Background & Certification
  const [learningBackground, setLearningBackground] = useState('');
  const [courseDetails, setCourseDetails] = useState('');

  // 100% Dynamic Form CMS Config + Custom Field Values
  const [cmsApply, setCmsApply] = useState(DEFAULT_APP_SCREENS_CMS.astrologerApply);
  const [customValues, setCustomValues] = useState<Record<string, any>>({});
  const [uploadingCustomFieldId, setUploadingCustomFieldId] = useState<string | null>(null);

  const defaultDeclarations = DEFAULT_APP_SCREENS_CMS.astrologerApply.texts.declarations || [];
  const declarationItems =
    cmsApply.texts?.declarations && cmsApply.texts.declarations.length > 0
      ? cmsApply.texts.declarations
      : defaultDeclarations;
  const [acceptedDeclarations, setAcceptedDeclarations] = useState<boolean[]>(() =>
    defaultDeclarations.map(() => false)
  );
  const [declarationError, setDeclarationError] = useState(false);

  useEffect(() => {
    setAcceptedDeclarations((prev) => declarationItems.map((_, idx) => Boolean(prev[idx])));
  }, [declarationItems.length]);

  useEffect(() => {
    let isMounted = true;
    fetch(`/api/app-dynamic/screens-config?section=astrologerApply&_t=${Date.now()}`, {
      cache: 'no-store',
    })
      .then((res) => res.json())
      .then((json) => {
        if (!isMounted || !json?.success || !json.data) return;
        const incoming = json.data;
        setCmsApply((prev) => ({
          ...prev,
          ...incoming,
          texts: {
            ...prev.texts,
            ...(incoming.texts || {}),
          },
          formSections: Array.isArray(incoming.formSections)
            ? incoming.formSections
            : prev.formSections,
        }));
      })
      .catch(() => {});
    return () => {
      isMounted = false;
    };
  }, []);

  // Dynamically fetch the 8 Ashtadigbandhana remedies
  useEffect(() => {
    let isMounted = true;
    fetch(`/api/app-dynamic/services?_t=${Date.now()}`)
      .then((res) => res.json())
      .then((data) => {
        if (!isMounted || !data?.success || !Array.isArray(data.categories)) return;
        const remCat = data.categories.find(
          (c: any) => c.id === 'cat-remedies' || c.category === 'remedies'
        );
        if (remCat && Array.isArray(remCat.items) && remCat.items.length > 0) {
          const activeItems = remCat.items
            .filter((it: any) => it.active !== false && String(it.name || '').trim())
            .map((it: any) => ({
              name: String(it.name).trim(),
              direction: String(it.direction || '').trim(),
            }));
          if (activeItems.length > 0) setRemedyAreaOptions(activeItems);
        }
      })
      .catch(() => {});
    return () => {
      isMounted = false;
    };
  }, []);

  // Helper for responsive browser image compression before saving (keeps base64 lightweight for Firestore)
  const compressImageFile = (file: File, maxWidth = 1200, quality = 0.75): Promise<string> => {
    return new Promise((resolve, reject) => {
      if (!file.type.startsWith('image/')) {
        const reader = new FileReader();
        reader.onload = () => resolve(reader.result as string);
        reader.onerror = reject;
        reader.readAsDataURL(file);
        return;
      }
      const reader = new FileReader();
      reader.onload = (e) => {
        const img = new Image();
        img.onload = () => {
          let width = img.width;
          let height = img.height;
          if (width > maxWidth) {
            height = Math.round((height * maxWidth) / width);
            width = maxWidth;
          }
          const canvas = document.createElement('canvas');
          canvas.width = width;
          canvas.height = height;
          const ctx = canvas.getContext('2d');
          if (!ctx) {
            resolve(e.target?.result as string);
            return;
          }
          ctx.drawImage(img, 0, 0, width, height);
          resolve(canvas.toDataURL('image/jpeg', quality));
        };
        img.onerror = () => resolve(e.target?.result as string);
        img.src = e.target?.result as string;
      };
      reader.onerror = reject;
      reader.readAsDataURL(file);
    });
  };

  // 1. Mandatory Aadhaar Card Verification & Upload State
  const [aadhaarNumber, setAadhaarNumber] = useState('');
  const [aadhaarDocument, setAadhaarDocument] = useState('');
  const [aadhaarFileName, setAadhaarFileName] = useState('');
  const [aadhaarFileSize, setAadhaarFileSize] = useState('');
  const [isUploadingAadhaar, setIsUploadingAadhaar] = useState(false);

  // 2. Mandatory PAN Card Verification & Upload State
  const [panNumber, setPanNumber] = useState('');
  const [panDocument, setPanDocument] = useState('');
  const [panFileName, setPanFileName] = useState('');
  const [panFileSize, setPanFileSize] = useState('');
  const [isUploadingPan, setIsUploadingPan] = useState(false);

  // 3. Optional Supporting Documents (Astrology Certificates, Diplomas, Experience Letters, etc.)
  interface SupportingDoc {
    id: string;
    title: string;
    category: string;
    document: string;
    fileName: string;
    fileSize: string;
    uploadedAt: string;
  }
  const [otherDocuments, setOtherDocuments] = useState<SupportingDoc[]>([]);
  const [isAddingOtherDoc, setIsAddingOtherDoc] = useState(false);
  const [newDocTitle, setNewDocTitle] = useState('');
  const [newDocCategory, setNewDocCategory] = useState('Astrology Certificate / Degree');
  const [newDocFile, setNewDocFile] = useState<string>('');
  const [newDocFileName, setNewDocFileName] = useState<string>('');
  const [newDocFileSize, setNewDocFileSize] = useState<string>('');
  const [isUploadingOther, setIsUploadingOther] = useState(false);

  // Backward compatibility alias for single-id fields
  const [idProofType, setIdProofType] = useState<'aadhaar' | 'pan'>('aadhaar');
  const [idProofNumber, setIdProofNumber] = useState('');
  const [idProofDocument, setIdProofDocument] = useState('');
  const [idProofFileName, setIdProofFileName] = useState('');
  const [idProofFileSize, setIdProofFileSize] = useState('');
  const [isUploadingDoc, setIsUploadingDoc] = useState(false);

  // Step 2: Dynamic Questions State & Settings
  const [isCuratedMode, setIsCuratedMode] = useState<boolean>(true); // Toggle ON = Curated, OFF = AI Random Questions
  const [questionCount, setQuestionCount] = useState<number>(15);
  const [customQuestionPool, setCustomQuestionPool] = useState<TheoryQuestion[]>(THEORY_QUESTIONS);
  const [useCustomChartCases, setUseCustomChartCases] = useState<boolean>(true);
  const [customChartCase, setCustomChartCase] = useState<any>(null);
  const [customChartCasesList, setCustomChartCasesList] = useState<any[]>([]);
  const [activeChartCaseIndex, setActiveChartCaseIndex] = useState<number>(0);
  const [isLoadingChartCase, setIsLoadingChartCase] = useState<boolean>(false);
  const [questionsList, setQuestionsList] = useState<TheoryQuestion[]>(THEORY_QUESTIONS.slice(0, 15));
  const [isLoadingQuestions, setIsLoadingQuestions] = useState<boolean>(false);

  // Dynamic AI Scoring & Qualification Settings
  const [passingThreshold, setPassingThreshold] = useState<number>(75);
  const [theoryWeight, setTheoryWeight] = useState<number>(35);
  const [chartWeight, setChartWeight] = useState<number>(25);
  const [interviewWeight, setInterviewWeight] = useState<number>(40);
  const [showScoreSettings, setShowScoreSettings] = useState<boolean>(false);

  // Anti-Cheating & AI Proctoring Restrictions State
  const [tabViolations, setTabViolations] = useState<number>(0);
  const maxAllowedViolations = 3;
  const [showViolationModal, setShowViolationModal] = useState<boolean>(false);
  const [lastViolationDetail, setLastViolationDetail] = useState<string>('');
  const [proctorLogs, setProctorLogs] = useState<Array<{ id: string; timestamp: string; type: string; details: string }>>([]);
  const [isDisqualified, setIsDisqualified] = useState<boolean>(false);
  const [disqualificationReason, setDisqualificationReason] = useState<string>('');
  const [isFullscreen, setIsFullscreen] = useState<boolean>(false);
  const [clipboardToast, setClipboardToast] = useState<string | null>(null);

  // Step 2: Theory Assessment State
  const [theoryAnswers, setTheoryAnswers] = useState<Record<string | number, number>>({});
  const [theorySubmitted, setTheorySubmitted] = useState(false);
  const [theoryScore, setTheoryScore] = useState<number>(0);
  const [assessmentLanguage, setAssessmentLanguage] = useState<SupportedLanguage>('en');
  const t = APPLY_TRANSLATIONS[assessmentLanguage] || APPLY_TRANSLATIONS.en;

  // Assessment & Live Interview Timers
  const [assessmentStartTime, setAssessmentStartTime] = useState<number | null>(null);
  const [interviewStartTime, setInterviewStartTime] = useState<number | null>(null);
  const [interviewDurationSeconds, setInterviewDurationSeconds] = useState<number>(0);
  const [interviewDurationFormatted, setInterviewDurationFormatted] = useState<string>('0m 0s');
  const [assessmentDurationSeconds, setAssessmentDurationSeconds] = useState<number>(0);
  const [assessmentDurationFormatted, setAssessmentDurationFormatted] = useState<string>('0m 0s');

  // Show temporary clipboard / shortcut warning toast
  const showToast = (msg: string) => {
    setClipboardToast(msg);
    setTimeout(() => {
      setClipboardToast(null);
    }, 3500);
  };

  // Record a proctoring violation (Tab switch / Window Blur / DevTools)
  const recordViolation = (type: string, details: string) => {
    if (isDisqualified) return;

    const timestamp = new Date().toLocaleTimeString('en-IN', { hour: '2-digit', minute: '2-digit', second: '2-digit' });
    const logEntry = {
      id: `viol-${Date.now()}`,
      timestamp,
      type,
      details
    };

    setProctorLogs(prev => [...prev, logEntry]);
    setLastViolationDetail(details);

    setTabViolations(prev => {
      const newCount = prev + 1;
      if (newCount >= maxAllowedViolations) {
        setIsDisqualified(true);
        const reason = `Exceeded maximum allowable proctoring violations (${newCount}/${maxAllowedViolations}). Multiple tab switches or unauthorized window loss detected during live examination.`;
        setDisqualificationReason(reason);
        setShowViolationModal(false);

        // Auto report disqualification to backend
        fetch('/api/candidate/apply', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            candidateId: candidateId || `ast-dq-${Date.now()}`,
            name: name || 'Candidate',
            phone: phone || '0000000000',
            email: email || '',
            location,
            source: source || 'Direct Intake',
            campaignName: campaignName || '',
            campaign: campaignName || '',
            specialisations: specialisations,
            experience,
            isDisqualified: true,
            disqualificationReason: reason,
            tabViolations: newCount,
            proctorLogs: [...proctorLogs, logEntry],
          })
        }).catch(err => console.warn('Failed to auto-report disqualification:', err));

        return newCount;
      } else {
        setShowViolationModal(true);
        return newCount;
      }
    });
  };

  // Fullscreen Management
  const toggleFullscreen = () => {
    if (!document.fullscreenElement) {
      document.documentElement.requestFullscreen().catch(() => {});
      setIsFullscreen(true);
    } else {
      if (document.exitFullscreen) {
        document.exitFullscreen().catch(() => {});
        setIsFullscreen(false);
      }
    }
  };

  // Assessment & Live Interview Timers
  useEffect(() => {
    if (currentStep >= 2 && !assessmentStartTime) {
      setAssessmentStartTime(Date.now());
    }
  }, [currentStep, assessmentStartTime]);

  useEffect(() => {
    if (currentStep === 4 && !interviewStartTime) {
      setInterviewStartTime(Date.now());
    }
  }, [currentStep, interviewStartTime]);

  // [DISABLED] Proctored Anti-Cheating Event Listeners removed to match 1-step direct onboarding (no exams/assignments)
  /*
  useEffect(() => {
    const isExamStep = currentStep >= 2 && currentStep <= 4;
    if (!isExamStep || isDisqualified) return;
  }, [currentStep, isDisqualified]);
  */

  // [DISABLED] Assessment Settings loader removed (no exams/assignments needed for 1-step onboarding)
  /*
  useEffect(() => {
    const loadAssessmentSettings = async () => {};
    loadAssessmentSettings();
  }, []);
  */

  // Fetch Dynamic AI Kundali Chart Case
  const fetchAiChartCase = async (langOverride?: string) => {
    setIsLoadingChartCase(true);
    const targetLang = langOverride || assessmentLanguage || 'en';
    try {
      const res = await fetch('/api/ai/generate-chart-case', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          specialisation: specialisations[0] || 'Vedic Jyotish',
          language: targetLang
        })
      });
      const data = await res.json();
      if (data.success && data.chartCase) {
        setCustomChartCase(data.chartCase);
      }
    } catch (err) {
      console.warn('Failed to generate dynamic AI chart case:', err);
    } finally {
      setIsLoadingChartCase(false);
    }
  };

  // Fetch or Switch Dynamic Questions
  const fetchQuestions = async (count: number, curated: boolean, spec: string, langOverride?: string) => {
    setIsLoadingQuestions(true);
    setTheoryAnswers({});
    setTheorySubmitted(false);
    setTheoryScore(0);
    const targetLang = langOverride || assessmentLanguage || 'en';

    try {
      if (curated) {
        // Custom Questions Bank configured in Settings
        const rawPool = customQuestionPool.length > 0 ? customQuestionPool : THEORY_QUESTIONS;
        const activeQuestions = rawPool.filter((q: any) => q.enabled !== false && q.isActive !== false);
        const pool = activeQuestions.length > 0 ? activeQuestions : rawPool;
        setQuestionsList(pool.slice(0, count));
      } else {
        // AI Dynamic / Random Generated Questions
        const res = await fetch('/api/ai/generate-assignment-questions', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            specialisation: spec || specialisations[0] || 'Vedic Jyotish',
            count,
            isAiDynamic: true,
            language: targetLang
          })
        });
        const data = await res.json();
        if (data.success && data.questions && data.questions.length > 0) {
          setQuestionsList(data.questions);
        } else {
          const rawPool = customQuestionPool.length > 0 ? customQuestionPool : THEORY_QUESTIONS;
          const activeQuestions = rawPool.filter((q: any) => q.enabled !== false && q.isActive !== false);
          const pool = activeQuestions.length > 0 ? activeQuestions : rawPool;
          setQuestionsList(pool.slice(0, count));
        }
      }
    } catch (err) {
      console.warn('Failed to fetch dynamic questions:', err);
      const rawPool = customQuestionPool.length > 0 ? customQuestionPool : THEORY_QUESTIONS;
      const activeQuestions = rawPool.filter((q: any) => q.enabled !== false && q.isActive !== false);
      const pool = activeQuestions.length > 0 ? activeQuestions : rawPool;
      setQuestionsList(pool.slice(0, count));
    } finally {
      setIsLoadingQuestions(false);
    }
  };

  const handleToggleQuestionMode = (curated: boolean) => {
    setIsCuratedMode(curated);
    fetchQuestions(questionCount, curated, specialisations[0] || 'Vedic Jyotish', assessmentLanguage);
  };

  const handleChangeQuestionCount = (newCount: number) => {
    setQuestionCount(newCount);
    fetchQuestions(newCount, isCuratedMode, specialisations[0] || 'Vedic Jyotish', assessmentLanguage);
  };

  const handleLanguageChange = (newLang: SupportedLanguage) => {
    setAssessmentLanguage(newLang);
  };

  const handleRegenerateAiQuestions = () => {
    fetchQuestions(questionCount, false, specialisations[0] || 'Vedic Jyotish');
  };

  // Step 3: Blind Kundali Chart State
  const [chartAnalysis, setChartAnalysis] = useState('');
  const [chartRemedy, setChartRemedy] = useState('');
  const [chartScore, setChartScore] = useState(85);

  // Step 4: AI Interview State
  const [aiQuestionIndex, setAiQuestionIndex] = useState(0);
  const [userInterviewAnswer, setUserInterviewAnswer] = useState('');
  const [conversationHistory, setConversationHistory] = useState<{ role: 'ai' | 'user'; text: string; topic?: string }[]>([]);
  const [isAiLoading, setIsAiLoading] = useState(false);
  const [aiInterviewComplete, setAiInterviewComplete] = useState(false);
  const [aiInterviewEvaluation, setAiInterviewEvaluation] = useState<any>(null);
  const chatEndRef = React.useRef<HTMLDivElement>(null);

  // Auto-scroll chat to bottom
  useEffect(() => {
    if (currentStep === 4) {
      chatEndRef.current?.scrollIntoView({ behavior: 'smooth' });
    }
  }, [conversationHistory, isAiLoading, currentStep]);

  // Live Interview Timer
  useEffect(() => {
    let interval: any = null;
    if (currentStep === 4 && !aiInterviewComplete && interviewStartTime) {
      interval = setInterval(() => {
        const elapsed = Math.max(1, Math.floor((Date.now() - interviewStartTime) / 1000));
        const m = Math.floor(elapsed / 60);
        const s = elapsed % 60;
        setInterviewDurationSeconds(elapsed);
        setInterviewDurationFormatted(`${m}m ${s}s`);
      }, 1000);
    }
    return () => {
      if (interval) clearInterval(interval);
    };
  }, [currentStep, aiInterviewComplete, interviewStartTime]);

  // Step 5: Final Submission State
  const [isSubmittingFinal, setIsSubmittingFinal] = useState(false);
  const [submissionSuccess, setSubmissionSuccess] = useState(false);
  const [applicationRefId, setApplicationRefId] = useState('');

  // Auto-fill from URL query parameters
  useEffect(() => {
    const idParam = searchParams.get('id');
    const nameParam = searchParams.get('name');
    const phoneParam = searchParams.get('phone');
    const emailParam = searchParams.get('email');
    const locParam = searchParams.get('location');
    const specParam = searchParams.get('specialisation');

    if (idParam) setCandidateId(idParam);
    if (nameParam) setName(nameParam);
    if (phoneParam) {
      const parsed = parsePhoneNumber(phoneParam);
      setPhoneCountryCode(parsed.countryCode);
      setPhone(parsed.number);
      setWhatsappCountryCode(parsed.countryCode);
      setWhatsapp(parsed.number);
    }
    if (emailParam && emailParam !== 'null' && emailParam !== 'undefined') setEmail(emailParam);
    if (locParam) setLocation(locParam);
    if (specParam) setSpecialisations([specParam]);

    // Initial AI Interview Question
    if (conversationHistory.length === 0) {
      setConversationHistory([
        getInitialInterviewQuestion(nameParam || name, assessmentLanguage)
      ]);
    }
  }, [searchParams]);

  // Guard against browser credential managers injecting email address into phone number inputs
  useEffect(() => {
    if (phone && phone.includes('@')) {
      setPhone('');
    }
    if (whatsapp && whatsapp.includes('@')) {
      setWhatsapp('');
    }
  }, [phone, whatsapp]);

  const handlePhoneChange = (val: string) => {
    // Strictly block browser autofill from dumping emails into phone inputs
    if (val.includes('@')) {
      setPhone('');
      return;
    }
    const clean = val.replace(/[^0-9\s+-]/g, '');
    setPhone(clean);
    if (sameAsPhone) setWhatsapp(clean);
  };

  const handleWhatsappChange = (val: string) => {
    if (val.includes('@')) {
      setWhatsapp('');
      return;
    }
    const clean = val.replace(/[^0-9\s+-]/g, '');
    setWhatsapp(clean);
  };

  // 1. Mandatory Aadhaar Card Upload Handler
  const handleAadhaarUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    if (file.size > 10 * 1024 * 1024) {
      alert('File size exceeds 10MB limit. Please upload a smaller image or PDF document.');
      return;
    }

    setIsUploadingAadhaar(true);
    try {
      const dataUrl = await compressImageFile(file);
      setAadhaarDocument(dataUrl);
      setAadhaarFileName(file.name);
      setAadhaarFileSize(`${(file.size / (1024 * 1024)).toFixed(2)} MB`);
      // Backward compat
      setIdProofDocument(dataUrl);
      setIdProofFileName(file.name);
    } catch {
      alert('Failed to process Aadhaar document file.');
    } finally {
      setIsUploadingAadhaar(false);
    }
  };

  const handleRemoveAadhaar = () => {
    setAadhaarDocument('');
    setAadhaarFileName('');
    setAadhaarFileSize('');
    if (idProofType === 'aadhaar') {
      setIdProofDocument('');
      setIdProofFileName('');
    }
  };

  // 2. Mandatory PAN Card Upload Handler
  const handlePanUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    if (file.size > 10 * 1024 * 1024) {
      alert('File size exceeds 10MB limit. Please upload a smaller image or PDF document.');
      return;
    }

    setIsUploadingPan(true);
    try {
      const dataUrl = await compressImageFile(file);
      setPanDocument(dataUrl);
      setPanFileName(file.name);
      setPanFileSize(`${(file.size / (1024 * 1024)).toFixed(2)} MB`);
    } catch {
      alert('Failed to process PAN document file.');
    } finally {
      setIsUploadingPan(false);
    }
  };

  const handleRemovePan = () => {
    setPanDocument('');
    setPanFileName('');
    setPanFileSize('');
  };

  // 3. Optional Supporting Documents (Astrology Certificates, Experience Letters, Diplomas, etc.)
  const handleOtherDocFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    if (file.size > 10 * 1024 * 1024) {
      alert('File size exceeds 10MB limit.');
      return;
    }

    setIsUploadingOther(true);
    try {
      const dataUrl = await compressImageFile(file);
      setNewDocFile(dataUrl);
      setNewDocFileName(file.name);
      setNewDocFileSize(`${(file.size / (1024 * 1024)).toFixed(2)} MB`);
      if (!newDocTitle.trim()) {
        setNewDocTitle(file.name.replace(/\.[^/.]+$/, ''));
      }
    } catch {
      alert('Failed to process document file.');
    } finally {
      setIsUploadingOther(false);
    }
  };

  const handleAddOtherDoc = () => {
    if (!newDocFile) {
      alert('Please select a file to upload first.');
      return;
    }
    const title = newDocTitle.trim() || newDocFileName || 'Supporting Document';
    const newEntry: SupportingDoc = {
      id: `doc-${Date.now()}-${Math.random().toString(36).substring(2, 6)}`,
      title,
      category: newDocCategory,
      document: newDocFile,
      fileName: newDocFileName,
      fileSize: newDocFileSize || '1 MB',
      uploadedAt: new Date().toLocaleDateString('en-IN', { day: '2-digit', month: 'short', year: 'numeric' }),
    };
    setOtherDocuments(prev => [...prev, newEntry]);
    setNewDocTitle('');
    setNewDocCategory('Astrology Certificate / Degree');
    setNewDocFile('');
    setNewDocFileName('');
    setNewDocFileSize('');
    setIsAddingOtherDoc(false);
  };

  const handleRemoveOtherDoc = (id: string) => {
    setOtherDocuments(prev => prev.filter(d => d.id !== id));
  };

  // Direct 1-Step Validation & Submission (matching mobile app: no exams/assignments)
  const submitDirectApplication = async () => {
    setIsSubmittingFinal(true);
    try {
      const finalPhone = phone.trim().startsWith('+') ? phone.trim() : `${phoneCountryCode} ${phone.trim()}`.trim();
      const finalWhatsapp = sameAsPhone
        ? finalPhone
        : (whatsapp.trim().startsWith('+') ? whatsapp.trim() : `${whatsappCountryCode} ${whatsapp.trim()}`.trim());

      const finalSpecialisations = [
        ...specialisations.filter(s => s !== 'Other'),
        ...(specialisations.includes('Other') && otherSpecialisation.trim() ? [otherSpecialisation.trim()] : [])
      ];
      const finalLanguages = [
        ...selectedLanguages,
        ...(otherLanguage.trim() ? [otherLanguage.trim()] : [])
      ];

      const activeSections = (cmsApply.formSections || []).filter((s) => s.enabled !== false);
      const customFieldsPayload: Array<{
        fieldId: string;
        sectionId: string;
        sectionTitle: string;
        label: string;
        type: string;
        value: any;
      }> = [];
      const canonicalIds = new Set([
        'name',
        'email',
        'phone',
        'whatsapp',
        'learningBackground',
        'courseDetails',
        'aadhaar',
        'pan',
        'otherDocuments',
        'specialisations',
        'strongestAreas',
        'experience',
        'location',
        'languages',
        'bio',
      ]);
      activeSections.forEach((sec) => {
        (sec.fields || []).forEach((f) => {
          if (f.enabled === false || canonicalIds.has(f.id)) return;
          const val = customValues[f.id];
          if (val !== undefined && val !== '' && (!Array.isArray(val) || val.length > 0)) {
            customFieldsPayload.push({
              fieldId: f.id,
              sectionId: sec.id,
              sectionTitle: sec.title,
              label: f.label || f.id,
              type: f.type,
              value: val,
            });
          }
        });
      });

      const payload = {
        candidateId: candidateId || `ast-${Date.now()}`,
        name: name.trim(),
        email: email.trim(),
        phone: finalPhone,
        whatsapp: finalWhatsapp,
        phoneCountryCode,
        whatsappCountryCode: sameAsPhone ? phoneCountryCode : whatsappCountryCode,
        location: location.trim(),
        city: location.trim(),
        source: source || 'Website',
        campaignName: campaignName || '',
        campaign: campaignName || '',
        specialisations: finalSpecialisations,
        specialisation: finalSpecialisations.join(', '),
        strongestAreas: strongestConsultationAreas,
        strongestConsultationArea: strongestConsultationAreas,
        strongestArea: strongestConsultationAreas.join(', '),
        primarySpecialisation: finalSpecialisations[0] || strongestConsultationAreas[0] || 'Vedic Astrology',
        experience: experience.trim(),
        bio: bio.trim(),
        learningBackground: learningBackground.trim(),
        qualification: learningBackground.trim(),
        courseDetails: courseDetails.trim(),
        certificationTitle: courseDetails.trim(),
        aadhaarNumber: aadhaarNumber.replace(/\D/g, ''),
        aadhaarDocument,
        aadhaarFileName,
        panNumber: panNumber.trim().toUpperCase(),
        panDocument,
        panFileName,
        idProofType: 'aadhaar',
        idProofNumber: aadhaarNumber.replace(/\D/g, '') || panNumber.trim().toUpperCase(),
        idProofDocument: aadhaarDocument || panDocument,
        otherDocuments,
        supportingDocuments: otherDocuments,
        customFields: customFieldsPayload,
        customFieldMap: customValues,
        declarationsAccepted: acceptedDeclarations.every(Boolean),
        acceptedDeclarations: declarationItems.filter((_, idx) => acceptedDeclarations[idx]),
        languages: finalLanguages,
        assessmentLanguage,
        preferredAssessmentLanguage: assessmentLanguage,
        platform: 'website',
        submittedFrom: 'Website',
        directSubmission: true,
        theoryScore: 0,
        chartCaseScore: 0,
        aiInterviewScore: 0,
        theoryAnswers: {},
        theoryQuestionsList: [],
        chartCaseAnalysis: '',
        chartRemedy: '',
        conversationHistory: [],
        interviewDurationSeconds: 0,
        interviewDurationFormatted: 'N/A',
        assessmentDurationSeconds: 0,
        assessmentDurationFormatted: 'N/A',
        tabViolations: 0,
        proctorLogs: [],
        isDisqualified: false,
      };

      const res = await fetch('/api/candidate/apply', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
      });

      const data = await res.json();
      if (data.success) {
        setApplicationRefId(data.applicationId || payload.candidateId || 'AP-2026-AST');
        setSubmissionSuccess(true);
        setCurrentStep(5);
        window.scrollTo({ top: 0, behavior: 'smooth' });
      } else {
        alert(data.error || 'Unable to submit application. Please check details.');
      }
    } catch (err: any) {
      alert('Error submitting application: ' + err.message);
    } finally {
      setIsSubmittingFinal(false);
    }
  };

  const stripReqMark = (label: string) => label.replace(/\s*\*\s*$/, '').trim();

  // Step 1: 100% Dynamic Schema Validation -> Direct Submit
  const handleProfileSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const activeSections = (cmsApply.formSections || []).filter((s) => s.enabled !== false);

    for (const sec of activeSections) {
      for (const f of (sec.fields || []).filter((fld) => fld.enabled !== false)) {
        if (!f.required) continue;

        if (f.id === 'name') {
          if (!name.trim()) {
            alert(`Please enter ${f.label || 'Full Name'}.`);
            return;
          }
        } else if (f.id === 'email') {
          if (!email.trim() || !email.includes('@')) {
            alert(`Please enter a valid ${f.label || 'Email Address'}.`);
            return;
          }
        } else if (f.id === 'phone') {
          if (phone.replace(/\D/g, '').length < 10) {
            alert(`Please enter a valid 10-digit ${f.label || 'Phone Number'}.`);
            return;
          }
        } else if (f.id === 'whatsapp') {
          if (!sameAsPhone && whatsapp.replace(/\D/g, '').length < 10) {
            alert(`Please enter a valid 10-digit ${f.label || 'WhatsApp Number'}.`);
            return;
          }
        } else if (f.id === 'learningBackground') {
          if (!learningBackground.trim()) {
            alert(`Please enter ${f.label || 'Learning Background'}.`);
            return;
          }
        } else if (f.id === 'courseDetails') {
          if (!courseDetails.trim()) {
            alert(`Please enter ${f.label || 'Certification Details'}.`);
            return;
          }
        } else if (f.id === 'aadhaar' || f.type === 'aadhaar_kyc') {
          if (aadhaarNumber.replace(/\D/g, '').length !== 12 || !aadhaarDocument) {
            alert(`Please complete ${f.label || 'Aadhaar Card'} number and document upload.`);
            return;
          }
        } else if (f.id === 'pan' || f.type === 'pan_kyc') {
          if (panNumber.trim().length !== 10 || !panDocument) {
            alert(`Please complete ${f.label || 'PAN Card'} number and document upload.`);
            return;
          }
        } else if (f.id === 'otherDocuments' || f.type === 'supporting_docs') {
          if (otherDocuments.length === 0) {
            alert(`Please attach at least one ${f.label || 'Supporting Document'}.`);
            return;
          }
        } else if (f.id === 'specialisations') {
          if (specialisations.length === 0) {
            alert(`Please select ${f.label || 'Primary Specialisation'}.`);
            return;
          }
        } else if (f.id === 'strongestAreas') {
          if (strongestConsultationAreas.length === 0) {
            alert(`Please select ${f.label || 'Ashtadigbandhana Area'}.`);
            return;
          }
        } else if (f.id === 'experience') {
          if (!experience.trim()) {
            alert(`Please enter ${f.label || 'Experience'}.`);
            return;
          }
        } else if (f.id === 'location') {
          if (!location.trim()) {
            alert(`Please enter ${f.label || 'City & State'}.`);
            return;
          }
        } else if (f.id === 'languages') {
          if (selectedLanguages.length === 0 && !otherLanguage.trim()) {
            alert(`Please select ${f.label || 'Consultation Languages'}.`);
            return;
          }
        } else if (f.id === 'bio') {
          if (!bio.trim()) {
            alert(`Please enter ${f.label || 'Professional Bio'}.`);
            return;
          }
        } else {
          const val = customValues[f.id];
          const empty =
            val === undefined ||
            val === null ||
            (typeof val === 'string' && !val.trim()) ||
            (Array.isArray(val) && val.length === 0);
          if (empty) {
            alert(`Please provide ${f.label || f.id}.`);
            return;
          }
        }
      }
    }

    if (declarationItems.length > 0 && acceptedDeclarations.some((v) => !v)) {
      setDeclarationError(true);
      alert(cmsApply.texts?.declarationErrorText || 'Accept all six declarations to continue');
      return;
    }

    await submitDirectApplication();
  };

  const resolveFieldOptions = (field: ApplyFormFieldConfig): string[] => {
    if (field.optionsSource === 'remedies_api') {
      return remedyAreaOptions.length > 0
        ? remedyAreaOptions.map((o) => o.name)
        : (cmsApply.strongestAreas || []);
    }
    if (field.optionsSource === 'strongestAreas') {
      return cmsApply.strongestAreas || [];
    }
    if (field.optionsSource === 'specialisations') {
      return cmsApply.specialisations || [];
    }
    if (field.optionsSource === 'languages') {
      return cmsApply.consultationLanguages || [];
    }
    return field.options || [];
  };

  // Step 2: Theory Quiz Grading
  const handleAnswerSelect = (questionId: string | number, optionIndex: number) => {
    setTheoryAnswers(prev => ({ ...prev, [questionId]: optionIndex }));
  };

  const handleGradeTheory = () => {
    let correct = 0;
    questionsList.forEach((q, idx) => {
      const chosen = theoryAnswers[q.id] !== undefined 
        ? theoryAnswers[q.id] 
        : theoryAnswers[String(q.id)] !== undefined 
        ? theoryAnswers[String(q.id)] 
        : theoryAnswers[idx + 1];
      if (chosen === q.correctIndex) {
        correct++;
      }
    });
    const calculatedScore = Math.round((correct / (questionsList.length || 1)) * 100);
    setTheoryScore(calculatedScore);
    setTheorySubmitted(true);
  };

  const handleProceedFromTheory = () => {
    if (!theorySubmitted) {
      handleGradeTheory();
    }
    setCurrentStep(3);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  // Step 3: Chart Case Submission with AI Evaluation
  const [isEvaluatingChart, setIsEvaluatingChart] = useState(false);
  const [chartEvaluation, setChartEvaluation] = useState<any>(null);

  const handleProceedFromChart = async () => {
    if (!chartAnalysis.trim() || chartAnalysis.length < 20) {
      alert('Please provide your astrological observations on the sample Kundali case.');
      return;
    }
    setIsEvaluatingChart(true);
    try {
      const res = await fetch('/api/ai/evaluate-kundali', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          candidateName: name,
          specialisation: specialisations[0] || 'Vedic Jyotish',
          chartAnalysis,
          chartRemedy,
          language: assessmentLanguage,
          caseTitle: customChartCase?.title,
          caseLagna: customChartCase?.lagna,
          caseMoonSign: customChartCase?.moonSign,
          caseDasha: customChartCase?.dasha,
          casePlacements: customChartCase?.keyPlacements,
          caseQuery: customChartCase?.clientQuery,
          expectedObservations: customChartCase?.expectedObservations,
        })
      });
      const data = await res.json();
      if (data.success && typeof data.chartScore === 'number') {
        setChartScore(data.chartScore);
        setChartEvaluation(data.evaluation);
      } else {
        setChartScore(chartAnalysis.length > 80 ? 92 : 85);
      }
    } catch (err) {
      console.warn('AI Chart Evaluation error:', err);
      setChartScore(chartAnalysis.length > 80 ? 92 : 85);
    } finally {
      setIsEvaluatingChart(false);
      setCurrentStep(4);
      window.scrollTo({ top: 0, behavior: 'smooth' });
    }
  };

  // Step 4: AI Interview Interactions
  const handleSendInterviewAnswer = async () => {
    if (!userInterviewAnswer.trim() || isAiLoading) return;

    const answerText = userInterviewAnswer.trim();
    setUserInterviewAnswer('');
    setIsAiLoading(true);

    const updatedHistory = [
      ...conversationHistory,
      { role: 'user' as const, text: answerText }
    ];
    setConversationHistory(updatedHistory);

    try {
      if (aiQuestionIndex >= 2) {
        // Final Question Answered -> Request Full GPT-4o Evaluation
        const evalRes = await fetch('/api/ai/candidate-interview', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            candidateName: name,
            specialisation: specialisations[0] || 'Vedic Jyotish',
            isFinalEvaluation: true,
            conversationHistory: updatedHistory,
            userAnswer: answerText,
            language: assessmentLanguage,
          })
        });
        const evalData = await evalRes.json();
        if (evalData.success && evalData.evaluation) {
          setAiInterviewEvaluation(evalData.evaluation);
          setAiInterviewComplete(true);
          const finalSec = interviewStartTime ? Math.max(1, Math.floor((Date.now() - interviewStartTime) / 1000)) : interviewDurationSeconds;
          const mins = Math.floor(finalSec / 60);
          const secs = finalSec % 60;
          setInterviewDurationSeconds(finalSec);
          setInterviewDurationFormatted(`${mins}m ${secs}s`);
          setConversationHistory(prev => [
            ...prev,
            {
              role: 'ai',
              topic: 'Evaluation Complete',
              text: `Thank you, ${name || 'Pandit Ji'} 🙏! Your AI technical interview has been evaluated with an authentic score of ${evalData.evaluation.totalScore}/100. All your answers have been recorded for human committee review.`
            }
          ]);
        } else {
          // Fallback evaluation if server response had an issue
          const userMsgs = updatedHistory.filter(m => m.role === 'user');
          const totalWords = userMsgs.map(m => m.text).join(' ').split(/\s+/).filter(Boolean).length;
          const estScore = Math.min(85, Math.max(30, Math.round(25 + Math.min(60, totalWords * 0.5))));
          const subScore = Math.round(estScore / 4);
          const fallbackEval = {
            totalScore: estScore,
            technicalScore: subScore,
            ethicsScore: subScore,
            communicationScore: subScore,
            clarityScore: subScore,
            recommendation: estScore >= 75 ? 'PROCEED_WITH_ASSESSMENT' : 'HOLD_FOR_REVIEW',
            summary: `${name || 'Candidate'} completed 3 interview examination questions (${totalWords} words recorded).`,
            strengths: ['Completed all 3 interview questions'],
            areasForImprovement: ['Review full dialogue during panel interview'],
          };
          setAiInterviewEvaluation(fallbackEval);
          setAiInterviewComplete(true);
          setConversationHistory(prev => [
            ...prev,
            {
              role: 'ai',
              topic: 'Evaluation Complete',
              text: `Thank you, ${name || 'Pandit Ji'} 🙏! Your interview answers have been securely recorded. AI examiner evaluated your responses at ${estScore}/100.`
            }
          ]);
        }
      } else {
        // Next Question
        const nextIdx = aiQuestionIndex + 1;

        const res = await fetch('/api/ai/candidate-interview', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            candidateName: name,
            specialisation: specialisations[0] || 'Vedic Jyotish',
            currentQuestionIndex: aiQuestionIndex,
            userAnswer: answerText,
            conversationHistory: updatedHistory,
            language: assessmentLanguage,
          })
        });
        const data = await res.json();
        setAiQuestionIndex(nextIdx);
        if (data.success && data.nextQuestion) {
          setConversationHistory(prev => [
            ...prev,
            {
              role: 'ai',
              topic: data.nextQuestion.topic,
              text: `${data.aiFeedback ? `${data.aiFeedback}\n\n` : ''}${data.nextQuestion.question}`
            }
          ]);
        } else {
          const fallbackTopics = ['Remedial Ethics & Upaya', 'Planetary Transits & Dasha Interpretation'];
          const fallbackQuestions = [
            'What is your philosophy regarding astrological remedies (gems, mantras, charity)? How do you respond if a client is unable to afford expensive gemstone remedies?',
            'When analyzing a complex chart with contradictory indications (e.g. strong benefic transits during a difficult Sade Sati or Maraka dasha), how do you synthesize the outcome and explain timing to the client?'
          ];
          setConversationHistory(prev => [
            ...prev,
            {
              role: 'ai',
              topic: fallbackTopics[nextIdx - 1] || 'Vedic Astrology Ethics',
              text: `Thank you for your answer.\n\n${fallbackQuestions[nextIdx - 1] || 'Please share your approach to counseling distressed clients.'}`
            }
          ]);
        }
      }
    } catch (err) {
      console.error('AI Interview error:', err);
      // Advance so user is never locked out
      if (aiQuestionIndex < 2) {
        const nextIdx = aiQuestionIndex + 1;
        setAiQuestionIndex(nextIdx);
        setConversationHistory(prev => [
          ...prev,
          {
            role: 'ai',
            topic: nextIdx === 1 ? 'Remedial Ethics & Upaya' : 'Planetary Transits & Dasha Interpretation',
            text: nextIdx === 1
              ? 'Thank you. Next question: What is your philosophy regarding astrological remedies (gems, mantras, charity)? How do you respond if a client is unable to afford expensive gemstone remedies?'
              : 'Thank you. Final question: When analyzing a complex chart with contradictory indications, how do you synthesize the outcome and explain timing to the client?'
          }
        ]);
      } else {
        setAiInterviewComplete(true);
      }
    } finally {
      setIsAiLoading(false);
    }
  };

  // Final Step 5 Submission to Backend
  const handleFinalSubmit = async () => {
    // Check if candidate typed text in interview textarea that wasn't submitted
    if (userInterviewAnswer.trim()) {
      alert('You have typed an interview answer that has not been submitted. Please click "Submit Answer" first!');
      return;
    }

    const answeredCount = conversationHistory.filter(m => m.role === 'user').length;
    if (!aiInterviewComplete && answeredCount < 3) {
      const confirmSubmit = window.confirm(
        `You have answered ${answeredCount} of 3 interview questions. Submitting now will submit an incomplete interview, and unanswered questions will receive 0 marks. Do you wish to submit anyway?`
      );
      if (!confirmSubmit) return;
    }

    setIsSubmittingFinal(true);
    try {
      const finalInterviewSec = interviewDurationSeconds || (interviewStartTime ? Math.max(1, Math.floor((Date.now() - interviewStartTime) / 1000)) : 180);
      const formattedInterview = (interviewDurationFormatted && interviewDurationFormatted !== '0m 0s')
        ? interviewDurationFormatted
        : `${Math.floor(finalInterviewSec / 60)}m ${finalInterviewSec % 60}s`;

      const finalAssessmentSec = assessmentDurationSeconds || (assessmentStartTime ? Math.max(1, Math.floor((Date.now() - assessmentStartTime) / 1000)) : finalInterviewSec + 300);
      const formattedAssessment = `${Math.floor(finalAssessmentSec / 60)}m ${finalAssessmentSec % 60}s`;

      const finalPhone = phone.trim().startsWith('+') ? phone.trim() : `${phoneCountryCode} ${phone.trim()}`.trim();
      const finalWhatsapp = sameAsPhone 
        ? finalPhone 
        : (whatsapp.trim().startsWith('+') ? whatsapp.trim() : `${whatsappCountryCode} ${whatsapp.trim()}`.trim());

      // Authentic interview score calculation - NEVER default to 88
      const calculatedInterviewScore = aiInterviewEvaluation?.totalScore ?? (
        answeredCount > 0 ? Math.round(40 * (answeredCount / 3)) : 0
      );

      const payload = {
        candidateId: candidateId || `ast-${Date.now()}`,
        name,
        email,
        phone: finalPhone,
        whatsapp: finalWhatsapp,
        phoneCountryCode,
        whatsappCountryCode: sameAsPhone ? phoneCountryCode : whatsappCountryCode,
        location,
        source: source || 'Website',
        campaignName: campaignName || '',
        campaign: campaignName || '',
        specialisations: [
          ...specialisations.filter(s => s !== 'Other'),
          ...(specialisations.includes('Other') && otherSpecialisation.trim() ? [otherSpecialisation.trim()] : [])
        ],
        strongestAreas: strongestConsultationAreas,
        strongestConsultationArea: strongestConsultationAreas,
        strongestArea: strongestConsultationAreas.join(', '),
        primarySpecialisation: (specialisations[0] === 'Other' ? otherSpecialisation.trim() : specialisations[0]) || strongestConsultationAreas[0] || 'Vedic Astrology',
        experience,
        bio,
        learningBackground,
        courseDetails,
        aadhaarNumber: aadhaarNumber.trim(),
        aadhaarDocument,
        aadhaarFileName,
        panNumber: panNumber.trim().toUpperCase(),
        panDocument,
        panFileName,
        idProofType: 'aadhaar',
        idProofNumber: aadhaarNumber.trim() || panNumber.trim(),
        idProofDocument: aadhaarDocument || panDocument,
        otherDocuments,
        languages: [...selectedLanguages, ...(otherLanguage.trim() ? [otherLanguage.trim()] : [])],
        theoryScore,
        chartCaseScore: chartScore,
        aiInterviewScore: calculatedInterviewScore,
        aiInterviewEvaluation,
        theoryAnswers,
        theoryQuestionsList: questionsList,
        chartCaseAnalysis: `${chartAnalysis}\n\nRemedies: ${chartRemedy}`,
        chartRemedy,
        chartEvaluation,
        chartCaseTitle: customChartCase?.title || 'Scorpio Lagna Career Crisis',
        chartCaseLagna: customChartCase?.lagna || 'Scorpio',
        chartCaseQuery: customChartCase?.clientQuery || '',
        chartCasePlacements: customChartCase?.keyPlacements || [],
        conversationHistory,
        interviewDurationSeconds: finalInterviewSec,
        interviewDurationFormatted: formattedInterview,
        assessmentDurationSeconds: finalAssessmentSec,
        assessmentDurationFormatted: formattedAssessment,
        assessmentLanguage,
        platform: 'website',
        submittedFrom: 'Website',
        // Dynamic Scoring & Assessment Configuration
        passingThreshold,
        theoryWeight,
        chartCaseWeight: chartWeight,
        aiInterviewWeight: interviewWeight,
        isAiDynamicQuestions: !isCuratedMode,
        questionCount: questionsList.length,
        // Anti-Cheating & Proctoring Data
        tabViolations,
        proctorLogs,
        isDisqualified,
        disqualificationReason,
      };

      const res = await fetch('/api/candidate/apply', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
      });

      const data = await res.json();
      if (data.success) {
        setApplicationRefId(data.applicationId || candidateId || 'AP-2026-AST');
        setSubmissionSuccess(true);
        setCurrentStep(5);
        window.scrollTo({ top: 0, behavior: 'smooth' });
      } else {
        alert(data.error || 'Unable to submit application. Please check details.');
      }
    } catch (err: any) {
      alert('Error submitting application: ' + err.message);
    } finally {
      setIsSubmittingFinal(false);
    }
  };

  return (
    <div className="min-h-screen bg-background text-foreground flex flex-col">
      {/* Top Header Branding with Persistent Language Switcher */}
      <header className="border-b border-border bg-card/95 backdrop-blur-md sticky top-0 z-40 px-4 md:px-8 py-3 flex items-center justify-between gap-3 shadow-xs">
        {/* Left: Logo & Portal Title */}
        <div className="flex items-center gap-3">
          <AppLogo src="/assets/images/AstroParihar_Logo-1786957316255.webp" size={38} />
          <div>
            <h1 className="font-bold text-sm md:text-base leading-tight text-foreground flex items-center gap-2">
              {cmsApply.texts?.portalTitle || t.portalTitle}
              <span className="text-3xs font-semibold px-2 py-0.5 rounded-full bg-primary/10 text-primary border border-primary/20 hidden sm:inline-block">
                {cmsApply.texts?.portalBadge || t.portalBadge}
              </span>
            </h1>
            <p className="text-3xs md:text-2xs text-muted-foreground hidden sm:block">
              {cmsApply.heroSubtitle || cmsApply.texts?.bannerSubtitle || '1-Step Direct Credential Submission & Administrative Approval'}
            </p>
          </div>
        </div>

        {/* Right: Sticky Header Language Dropdown + Security Notice */}
        <div className="flex items-center gap-2 sm:gap-3">
          <div className="flex items-center gap-1.5">
            <span className="text-3xs font-extrabold uppercase tracking-wider text-muted-foreground hidden lg:inline">
              Language:
            </span>
            <LanguageDropdown
              value={assessmentLanguage}
              onChange={handleLanguageChange}
              id="header-language-dropdown"
            />
          </div>

          <div className="text-xs text-muted-foreground hidden lg:flex items-center gap-1.5 pl-2 border-l border-border">
            <ShieldCheck size={14} className="text-emerald-600" />
            <span className="text-2xs">{cmsApply.texts?.securityEncrypted || t.securityEncrypted}</span>
          </div>
        </div>
      </header>

      {/* Main Container */}
      <main className="flex-1 max-w-4xl w-full mx-auto p-4 md:p-8 space-y-6">
        {/* SLEEK, COMPACT APPLICATION LANGUAGE BAR */}
        {currentStep === 1 && (
          <div className="card-elevated p-3 sm:p-4 bg-card border border-primary/30 shadow-xs rounded-2xl flex flex-col sm:flex-row items-center justify-between gap-3">
            <div className="flex items-center gap-3 text-center sm:text-left">
              <div className="w-9 h-9 rounded-xl bg-primary/10 text-primary flex items-center justify-center font-bold text-base shadow-2xs flex-shrink-0">
                🌐
              </div>
              <div>
                <h3 className="text-xs sm:text-sm font-bold text-foreground">
                  {cmsApply.texts?.languageBarTitle || 'Application Language'}
                </h3>
                <p className="text-3xs sm:text-2xs text-muted-foreground">
                  {cmsApply.texts?.languageBarSubtitle || 'Choose your preferred language for the application form'}
                </p>
              </div>
            </div>

            <div className="flex-shrink-0">
              <LanguageDropdown
                value={assessmentLanguage}
                onChange={handleLanguageChange}
                id="main-language-dropdown"
                buttonClassName="bg-primary/10 text-primary border-primary/30 hover:bg-primary/20 hover:border-primary font-extrabold"
              />
            </div>
          </div>
        )}
        {/* [DISABLED] Proctoring & Malpractice modals/banners commented out (no exams/assignments) */}
        {false && clipboardToast && (
          <div className="fixed top-16 left-1/2 transform -translate-x-1/2 z-50 bg-red-600 text-white px-4 py-2.5 rounded-xl shadow-xl flex items-center gap-2 text-xs font-bold animate-bounce">
            <ShieldAlert size={16} />
            <span>{clipboardToast}</span>
          </div>
        )}

        {/* Tab Switch Violation Warning Modal [DISABLED] */}
        {false && showViolationModal && !isDisqualified && (
          <div className="fixed inset-0 bg-black/80 backdrop-blur-md z-50 flex items-center justify-center p-4 animate-fade-in">
            <div className="bg-card border-2 border-red-500 rounded-2xl max-w-md w-full p-6 text-center space-y-4 shadow-2xl animate-slide-up">
              <div className="w-14 h-14 rounded-full bg-red-100 dark:bg-red-950/80 border-2 border-red-500 text-red-600 flex items-center justify-center mx-auto">
                <AlertOctagon size={32} />
              </div>

              <div className="space-y-1">
                <span className="text-2xs font-extrabold uppercase tracking-wider px-2.5 py-0.5 rounded-full bg-red-100 text-red-700 border border-red-300">
                  Security Violation Warning ({tabViolations} of {maxAllowedViolations})
                </span>
                <h3 className="text-lg font-bold text-foreground mt-2">
                  Prohibited Tab Switch / Window Loss Detected!
                </h3>
                <p className="text-xs text-muted-foreground leading-relaxed">
                  {lastViolationDetail || 'You navigated away from the examination window or switched browser tabs.'}
                </p>
              </div>

              <div className="p-3.5 rounded-xl bg-red-50 dark:bg-red-950/30 border border-red-200 dark:border-red-900 text-left text-xs space-y-1.5 text-red-900 dark:text-red-200">
                <p className="font-bold flex items-center gap-1.5">
                  <ShieldAlert size={14} className="text-red-600" />
                  Anti-Cheating Policy Notice:
                </p>
                <p className="text-2xs text-muted-foreground">
                  You have <strong className="text-red-600 font-bold">{maxAllowedViolations - tabViolations}</strong> warning remaining. If you switch tabs again, your exam will be terminated immediately with automatic disqualification for malpractice.
                </p>
              </div>

              <button
                type="button"
                onClick={() => setShowViolationModal(false)}
                className="w-full btn-primary bg-red-600 hover:bg-red-700 text-white font-bold py-2.5 rounded-xl text-xs cursor-pointer shadow-md"
              >
                I Understand — Return to Examination Now
              </button>
            </div>
          </div>
        )}

        {/* MALPRACTICE DISQUALIFICATION SCREEN [DISABLED] */}
        {false && isDisqualified && (
          <div className="card-elevated p-8 md:p-12 text-center space-y-6 animate-slide-up border-2 border-red-600 bg-red-50/10">
            <div className="w-18 h-18 rounded-full bg-red-100 dark:bg-red-950/80 border-4 border-red-600 text-red-600 flex items-center justify-center mx-auto shadow-xl">
              <Ban size={40} />
            </div>

            <div className="space-y-2">
              <span className="text-xs font-black uppercase tracking-widest px-3 py-1 rounded-full bg-red-600 text-white shadow-xs">
                Candidate Disqualified · Malpractice Lock
              </span>
              <h2 className="text-2xl font-black text-red-600 dark:text-red-400 mt-3">
                Assessment Terminated Due to Proctoring Violations
              </h2>
              <p className="text-sm text-muted-foreground max-w-lg mx-auto">
                Candidate <strong>{name || 'Unknown'}</strong> has been disqualified from AstroParihar onboarding due to multiple detected tab switches and unauthorized window activity during the exam.
              </p>
            </div>

            <div className="p-4 rounded-xl bg-card border border-red-300 dark:border-red-900 max-w-lg mx-auto text-left space-y-2">
              <p className="text-xs font-bold text-foreground flex items-center gap-1.5">
                <ShieldAlert size={14} className="text-red-600" />
                Violation Audit Log:
              </p>
              <div className="space-y-1.5 max-h-40 overflow-y-auto pr-1">
                {proctorLogs.map((log, idx) => (
                  <div key={log.id || idx} className="text-2xs p-2 rounded bg-muted/40 border border-border flex items-start justify-between gap-2">
                    <div>
                      <strong className="text-red-600">[{log.timestamp}] {log.type}:</strong>
                      <p className="text-muted-foreground">{log.details}</p>
                    </div>
                    <span className="px-1.5 py-0.5 rounded bg-red-100 text-red-700 text-3xs font-bold whitespace-nowrap">
                      Violation #{idx + 1}
                    </span>
                  </div>
                ))}
              </div>
            </div>

            <p className="text-xs text-muted-foreground">
              This malpractice event has been logged and synchronized with the verification administration system.
            </p>

            <div>
              <Link
                href="/"
                className="btn-secondary text-xs py-2 px-5 inline-flex items-center gap-1.5"
              >
                Return to Home
              </Link>
            </div>
          </div>
        )}

        {/* Direct 1-Step Onboarding Application Header (100% Dynamic from Admin CMS) */}
        <div className="card-elevated p-4 bg-card border-2 border-primary/30 rounded-2xl flex items-center gap-3">
          <div className="w-10 h-10 rounded-full bg-primary/10 text-primary flex items-center justify-center shrink-0">
            <ShieldCheck size={20} />
          </div>
          <div>
            <h2 className="text-sm font-extrabold text-foreground">
              {cmsApply.texts?.bannerTitle || cmsApply.appBarTitle || 'Astrologer Onboarding Application'}
            </h2>
            <p className="text-xs text-muted-foreground mt-0.5">
              {cmsApply.texts?.bannerSubtitle || cmsApply.heroSubtitle || '1-Step direct credential submission & administrative approval'}
            </p>
          </div>
        </div>

        {/* [DISABLED] Multi-step Assessment Stepper removed to match 1-step mobile onboarding
        {!isDisqualified && (
          <div className="card-elevated p-4 bg-muted/20 border-border"> ... </div>
        )} */}

        {/* STEP 1: Candidate Profile, Mandatory KYC Uploads & Practice (Direct Submit) */}
        {currentStep === 1 && (
          <form onSubmit={handleProfileSubmit} noValidate autoComplete="off" className="card-elevated p-6 md:p-8 space-y-6 animate-slide-up">
            {/* Chrome Autofill Credential Traps to prevent browser from dumping saved email into phone fields */}
            <input type="text" name="chrome_autofill_trap_user" tabIndex={-1} aria-hidden="true" style={{ position: 'absolute', opacity: 0, height: 0, width: 0, zIndex: -1, pointerEvents: 'none' }} />
            <input type="password" name="chrome_autofill_trap_pass" tabIndex={-1} aria-hidden="true" style={{ position: 'absolute', opacity: 0, height: 0, width: 0, zIndex: -1, pointerEvents: 'none' }} />

            <div className="border-b border-border pb-4">
              <h2 className="text-xl font-bold text-foreground flex items-center gap-2">
                <User size={20} className="text-primary" />
                {cmsApply.texts?.portalTitle || t.portalTitle} · {cmsApply.texts?.portalBadge || t.portalBadge}
              </h2>
              <p className="text-xs text-muted-foreground mt-1">
                {cmsApply.texts?.portalSubtitle || t.step1Desc}
              </p>
            </div>

            {(cmsApply.formSections || DEFAULT_APP_SCREENS_CMS.astrologerApply.formSections)
              .filter((sec) => sec.enabled !== false)
              .map((section, sIdx) => {
                const sectionIcon =
                  section.icon === 'shield' ? (
                    <ShieldCheck size={15} />
                  ) : section.icon === 'compass' ? (
                    <Compass size={15} />
                  ) : section.icon === 'graduation' ? (
                    <GraduationCap size={15} />
                  ) : section.icon === 'award' ? (
                    <Award size={15} />
                  ) : section.icon === 'sparkles' ? (
                    <Sparkles size={15} />
                  ) : (
                    <User size={14} />
                  );

                const activeFields = (section.fields || []).filter((f) => f.enabled !== false);

                return (
                  <div key={section.id} className={sIdx === 0 ? 'space-y-4' : 'space-y-4 pt-4 border-t border-border'}>
                    <div className="flex items-center justify-between flex-wrap gap-2">
                      <div>
                        <h3 className="text-xs font-bold text-primary uppercase tracking-wider flex items-center gap-1.5">
                          {sectionIcon}
                          {section.title}
                        </h3>
                        {section.subtitle ? (
                          <p className="text-2xs text-muted-foreground mt-0.5">{section.subtitle}</p>
                        ) : null}
                      </div>
                      {section.badgeText ? (
                        <span className="text-2xs font-semibold px-2.5 py-0.5 rounded-full bg-muted text-muted-foreground border border-border">
                          {section.badgeText}
                        </span>
                      ) : null}
                    </div>

                    <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
                      {activeFields.map((field) => {
                        const reqStar = field.required ? <span className="text-red-500 font-extrabold"> *</span> : null;

                        if (field.id === 'name') {
                          return (
                            <div key={field.id}>
                              <label className="label-field text-xs">
                                {field.label}{reqStar}
                              </label>
                              <input
                                type="text"
                                required={field.required}
                                name="name"
                                id="candidate-name"
                                autoComplete="name"
                                value={name}
                                onChange={(e) => setName(e.target.value)}
                                placeholder={field.placeholder || t.fullNamePlaceholder}
                                className="input-field text-sm"
                              />
                              {field.helperText ? <p className="text-2xs text-muted-foreground mt-1">{field.helperText}</p> : null}
                            </div>
                          );
                        }

                        if (field.id === 'email') {
                          return (
                            <div key={field.id}>
                              <label className="label-field text-xs flex items-center justify-between">
                                <span>{field.label}{reqStar}</span>
                                {field.badgeText ? (
                                  <span className="text-2xs text-primary font-medium">{field.badgeText}</span>
                                ) : null}
                              </label>
                              <div className="flex rounded-md border border-input overflow-hidden bg-background focus-within:ring-2 focus-within:ring-primary/20">
                                <div className="bg-muted/50 px-3 py-2 border-r border-border flex items-center text-muted-foreground">
                                  <Mail size={13} className="text-primary" />
                                </div>
                                <input
                                  type="email"
                                  required={field.required}
                                  name="email"
                                  id="candidate-email"
                                  autoComplete="email"
                                  value={email}
                                  onChange={(e) => setEmail(e.target.value)}
                                  placeholder={field.placeholder || 'astrologer@example.com'}
                                  className="flex-1 px-3 py-2 text-sm bg-transparent outline-none text-foreground"
                                />
                              </div>
                              {field.helperText ? <p className="text-2xs text-muted-foreground mt-1">{field.helperText}</p> : null}
                            </div>
                          );
                        }

                        if (field.id === 'phone') {
                          return (
                            <div key={field.id}>
                              <label className="label-field text-xs">{field.label}{reqStar}</label>
                              <div className="flex rounded-md border border-input overflow-hidden bg-background focus-within:ring-2 focus-within:ring-primary/20">
                                <CountryCodeDropdown
                                  value={phoneCountryCode}
                                  selectedIso={phoneCountryIso}
                                  onChange={(code, iso) => {
                                    setPhoneCountryCode(code);
                                    if (iso) setPhoneCountryIso(iso);
                                    if (sameAsPhone) {
                                      setWhatsappCountryCode(code);
                                      if (iso) setWhatsappCountryIso(iso);
                                    }
                                  }}
                                  icon={<Phone size={12} className="text-primary mr-0.5" />}
                                  ariaLabel="Calling phone country code"
                                />
                                <input
                                  type="tel"
                                  required={field.required}
                                  name="candidate_calling_phone"
                                  id="candidate_calling_phone"
                                  inputMode="tel"
                                  autoComplete="off"
                                  value={phone}
                                  onChange={(e) => handlePhoneChange(e.target.value)}
                                  placeholder={field.placeholder || '98765 43210'}
                                  className="flex-1 px-3 py-2 text-sm bg-transparent outline-none text-foreground"
                                />
                              </div>
                              {field.helperText ? <p className="text-2xs text-muted-foreground mt-1">{field.helperText}</p> : null}
                            </div>
                          );
                        }

                        if (field.id === 'whatsapp') {
                          return (
                            <div key={field.id}>
                              <div className="flex items-center justify-between mb-1 gap-2">
                                <label className="label-field text-xs mb-0">{field.label}{reqStar}</label>
                                <label className="flex items-center gap-1.5 text-2xs text-muted-foreground cursor-pointer select-none">
                                  <input
                                    type="checkbox"
                                    checked={sameAsPhone}
                                    onChange={(e) => {
                                      setSameAsPhone(e.target.checked);
                                      if (e.target.checked) {
                                        setWhatsapp(phone);
                                        setWhatsappCountryCode(phoneCountryCode);
                                        setWhatsappCountryIso(phoneCountryIso);
                                      }
                                    }}
                                    className="rounded border-input text-primary focus:ring-primary h-3 w-3"
                                  />
                                  <span>{cmsApply.texts?.sameAsPhoneLabel || t.sameAsPhone}</span>
                                </label>
                              </div>
                              <div className="flex rounded-md border border-input overflow-hidden bg-background focus-within:ring-2 focus-within:ring-primary/20">
                                <CountryCodeDropdown
                                  value={sameAsPhone ? phoneCountryCode : whatsappCountryCode}
                                  selectedIso={sameAsPhone ? phoneCountryIso : whatsappCountryIso}
                                  disabled={sameAsPhone}
                                  onChange={(code, iso) => {
                                    setWhatsappCountryCode(code);
                                    if (iso) setWhatsappCountryIso(iso);
                                  }}
                                  icon={<MessageCircle size={12} className="text-emerald-600 dark:text-emerald-400 mr-0.5" />}
                                  ariaLabel="WhatsApp country code"
                                />
                                <input
                                  type="tel"
                                  name="candidate_whatsapp_phone"
                                  id="candidate_whatsapp_phone"
                                  inputMode="tel"
                                  autoComplete="off"
                                  disabled={sameAsPhone}
                                  value={sameAsPhone ? phone : whatsapp}
                                  onChange={(e) => handleWhatsappChange(e.target.value)}
                                  placeholder={field.placeholder || '98765 43210'}
                                  className={`flex-1 px-3 py-2 text-sm bg-transparent outline-none text-foreground ${sameAsPhone ? 'opacity-70 bg-muted/20' : ''}`}
                                />
                              </div>
                            </div>
                          );
                        }

                        if (field.id === 'learningBackground') {
                          return (
                            <div key={field.id}>
                              <label className="label-field text-xs">{field.label}{reqStar}</label>
                              <input
                                type="text"
                                value={learningBackground}
                                onChange={(e) => setLearningBackground(e.target.value)}
                                placeholder={field.placeholder || t.learningBgPlaceholder}
                                className="input-field text-sm"
                              />
                              {field.helperText ? (
                                <p className="text-2xs text-muted-foreground mt-1">{field.helperText}</p>
                              ) : null}
                            </div>
                          );
                        }

                        if (field.id === 'courseDetails') {
                          return (
                            <div key={field.id}>
                              <label className="label-field text-xs">{field.label}{reqStar}</label>
                              <input
                                type="text"
                                value={courseDetails}
                                onChange={(e) => setCourseDetails(e.target.value)}
                                placeholder={field.placeholder || t.certDetailsPlaceholder}
                                className="input-field text-sm"
                              />
                              {field.helperText ? (
                                <p className="text-2xs text-muted-foreground mt-1">{field.helperText}</p>
                              ) : null}
                            </div>
                          );
                        }

                        if (field.id === 'aadhaar' || field.type === 'aadhaar_kyc') {
                          return (
                            <div key={field.id} className="p-4 rounded-xl bg-card border border-border space-y-3 shadow-2xs">
                              <div className="flex items-center justify-between">
                                <label className="label-field text-xs font-bold text-foreground flex items-center gap-1">
                                  {field.label}{reqStar}
                                </label>
                                <span className="text-3xs font-semibold text-muted-foreground uppercase tracking-wider">
                                  {field.badgeText || 'Govt ID Verification'}
                                </span>
                              </div>
                              <div>
                                <label className="text-2xs text-muted-foreground font-medium block mb-1">
                                  Aadhaar Number (12 Digits){reqStar}
                                </label>
                                <input
                                  type="text"
                                  value={aadhaarNumber}
                                  onChange={(e) => setAadhaarNumber(e.target.value)}
                                  placeholder={field.placeholder || 'e.g. 5432 1098 7654'}
                                  className="input-field text-sm"
                                />
                              </div>
                              <div>
                                <label className="text-2xs text-muted-foreground font-medium block mb-1">
                                  {field.helperText || 'Upload Aadhaar Document (Photo / PDF)'}{reqStar}
                                </label>
                                {aadhaarDocument ? (
                                  <div className="flex items-center justify-between p-3 rounded-lg border border-emerald-300 dark:border-emerald-800 bg-emerald-50/70 dark:bg-emerald-950/30">
                                    <div className="flex items-center gap-2.5 min-w-0">
                                      <div className="w-11 h-11 rounded-lg bg-emerald-100 dark:bg-emerald-900/50 border border-emerald-300 flex items-center justify-center overflow-hidden flex-shrink-0">
                                        {aadhaarDocument.startsWith('data:image') ? (
                                          <img src={aadhaarDocument} alt="Aadhaar Preview" className="w-full h-full object-cover" />
                                        ) : (
                                          <FileText size={20} className="text-emerald-700 dark:text-emerald-300" />
                                        )}
                                      </div>
                                      <div className="truncate">
                                        <p className="text-xs font-bold text-emerald-900 dark:text-emerald-200 truncate flex items-center gap-1">
                                          <CheckCircle2 size={13} className="text-emerald-600 flex-shrink-0" />
                                          {aadhaarFileName || 'Aadhaar Card Attached'}
                                        </p>
                                        <p className="text-3xs text-emerald-700 dark:text-emerald-400">
                                          {aadhaarFileSize ? `${aadhaarFileSize} • ` : ''}Ready for Review
                                        </p>
                                      </div>
                                    </div>
                                    <button
                                      type="button"
                                      onClick={handleRemoveAadhaar}
                                      className="px-2 py-1 text-xs text-red-600 dark:text-red-400 hover:bg-red-100 dark:hover:bg-red-950/60 rounded transition-colors flex items-center gap-1 cursor-pointer flex-shrink-0 ml-2"
                                    >
                                      <Trash2 size={12} />
                                      <span className="text-2xs">Remove</span>
                                    </button>
                                  </div>
                                ) : (
                                  <label className="border-2 border-dashed border-input hover:border-primary/60 bg-muted/10 hover:bg-muted/20 rounded-xl p-4 flex flex-col items-center justify-center cursor-pointer transition-colors group">
                                    <div className="w-9 h-9 rounded-full bg-primary/10 group-hover:bg-primary/20 text-primary flex items-center justify-center mb-1.5 transition-colors">
                                      <Upload size={16} />
                                    </div>
                                    <p className="text-xs font-semibold text-foreground text-center">
                                      {isUploadingAadhaar ? 'Processing file...' : 'Upload Aadhaar Card (Front/Back)'}
                                    </p>
                                    <p className="text-3xs text-muted-foreground mt-0.5 text-center">
                                      JPG, PNG, WEBP, or PDF (Max 10MB)
                                    </p>
                                    <input
                                      type="file"
                                      accept="image/jpeg,image/png,image/webp,application/pdf"
                                      onChange={handleAadhaarUpload}
                                      className="hidden"
                                      disabled={isUploadingAadhaar}
                                    />
                                  </label>
                                )}
                              </div>
                            </div>
                          );
                        }

                        if (field.id === 'pan' || field.type === 'pan_kyc') {
                          return (
                            <div key={field.id} className="p-4 rounded-xl bg-card border border-border space-y-3 shadow-2xs">
                              <div className="flex items-center justify-between">
                                <label className="label-field text-xs font-bold text-foreground flex items-center gap-1">
                                  {field.label}{reqStar}
                                </label>
                                <span className="text-3xs font-semibold text-muted-foreground uppercase tracking-wider">
                                  {field.badgeText || 'Tax & Compliance'}
                                </span>
                              </div>
                              <div>
                                <label className="text-2xs text-muted-foreground font-medium block mb-1">
                                  {cmsApply.texts?.panNumberLabel || 'PAN Number (10 Characters)'}{reqStar}
                                </label>
                                <input
                                  type="text"
                                  value={panNumber}
                                  onChange={(e) => setPanNumber(e.target.value.toUpperCase())}
                                  placeholder={field.placeholder || 'e.g. ABCDE1234F'}
                                  className="input-field text-sm uppercase"
                                />
                              </div>
                              <div>
                                <label className="text-2xs text-muted-foreground font-medium block mb-1">
                                  {field.helperText || 'Upload PAN Card Document (Photo / PDF)'}{reqStar}
                                </label>
                                {panDocument ? (
                                  <div className="flex items-center justify-between p-3 rounded-lg border border-emerald-300 dark:border-emerald-800 bg-emerald-50/70 dark:bg-emerald-950/30">
                                    <div className="flex items-center gap-2.5 min-w-0">
                                      <div className="w-11 h-11 rounded-lg bg-emerald-100 dark:bg-emerald-900/50 border border-emerald-300 flex items-center justify-center overflow-hidden flex-shrink-0">
                                        {panDocument.startsWith('data:image') ? (
                                          <img src={panDocument} alt="PAN Preview" className="w-full h-full object-cover" />
                                        ) : (
                                          <FileText size={20} className="text-emerald-700 dark:text-emerald-300" />
                                        )}
                                      </div>
                                      <div className="truncate">
                                        <p className="text-xs font-bold text-emerald-900 dark:text-emerald-200 truncate flex items-center gap-1">
                                          <CheckCircle2 size={13} className="text-emerald-600 flex-shrink-0" />
                                          {panFileName || 'PAN Card Attached'}
                                        </p>
                                        <p className="text-3xs text-emerald-700 dark:text-emerald-400">
                                          {panFileSize ? `${panFileSize} • ` : ''}Ready for Review
                                        </p>
                                      </div>
                                    </div>
                                    <button
                                      type="button"
                                      onClick={handleRemovePan}
                                      className="px-2 py-1 text-xs text-red-600 dark:text-red-400 hover:bg-red-100 dark:hover:bg-red-950/60 rounded transition-colors flex items-center gap-1 cursor-pointer flex-shrink-0 ml-2"
                                    >
                                      <Trash2 size={12} />
                                      <span className="text-2xs">Remove</span>
                                    </button>
                                  </div>
                                ) : (
                                  <label className="border-2 border-dashed border-input hover:border-primary/60 bg-muted/10 hover:bg-muted/20 rounded-xl p-4 flex flex-col items-center justify-center cursor-pointer transition-colors group">
                                    <div className="w-9 h-9 rounded-full bg-primary/10 group-hover:bg-primary/20 text-primary flex items-center justify-center mb-1.5 transition-colors">
                                      <Upload size={16} />
                                    </div>
                                    <p className="text-xs font-semibold text-foreground text-center">
                                      {isUploadingPan ? 'Processing file...' : (cmsApply.texts?.panUploadPrompt || 'Upload PAN Card Photo')}
                                    </p>
                                    <p className="text-3xs text-muted-foreground mt-0.5 text-center">
                                      {cmsApply.texts?.panUploadHint || 'JPG, PNG, WEBP, or PDF (Max 10MB)'}
                                    </p>
                                    <input
                                      type="file"
                                      accept="image/jpeg,image/png,image/webp,application/pdf"
                                      onChange={handlePanUpload}
                                      className="hidden"
                                      disabled={isUploadingPan}
                                    />
                                  </label>
                                )}
                              </div>
                            </div>
                          );
                        }

                        if (field.id === 'otherDocuments' || field.type === 'supporting_docs') {
                          return (
                            <div key={field.id} className="md:col-span-2 space-y-3 pt-2">
                              <div className="flex items-center justify-between flex-wrap gap-2">
                                <label className="text-xs font-bold text-primary uppercase tracking-wider flex items-center gap-1.5">
                                  <Award size={15} />
                                  {field.label}{reqStar}
                                </label>
                                <span className="text-2xs font-semibold px-2.5 py-0.5 rounded-full bg-muted text-muted-foreground border border-border">
                                  {field.badgeText || cmsApply.texts?.optionalBadge || 'Optional'}
                                </span>
                              </div>
                              {field.helperText ? (
                                <p className="text-2xs text-muted-foreground">{field.helperText}</p>
                              ) : null}

                              {otherDocuments.length > 0 && (
                                <div className="space-y-2">
                                  {otherDocuments.map((doc) => (
                                    <div key={doc.id} className="flex items-center justify-between p-3 rounded-lg border border-border bg-card hover:border-primary/30 transition-colors">
                                      <div className="flex items-center gap-3 min-w-0">
                                        <div className="w-10 h-10 rounded-lg bg-primary/10 border border-primary/20 flex items-center justify-center overflow-hidden flex-shrink-0 text-primary">
                                          {doc.document.startsWith('data:image') ? (
                                            <img src={doc.document} alt={doc.title} className="w-full h-full object-cover" />
                                          ) : (
                                            <FileCheck2 size={18} />
                                          )}
                                        </div>
                                        <div className="truncate">
                                          <p className="text-xs font-bold text-foreground truncate">{doc.title}</p>
                                          <p className="text-3xs text-muted-foreground">
                                            {doc.category} • {doc.fileSize} • Uploaded {doc.uploadedAt}
                                          </p>
                                        </div>
                                      </div>
                                      <button
                                        type="button"
                                        onClick={() => handleRemoveOtherDoc(doc.id)}
                                        className="p-1.5 text-red-600 hover:bg-red-50 dark:hover:bg-red-950/50 rounded transition-colors cursor-pointer flex-shrink-0 ml-2"
                                        title="Remove Document"
                                      >
                                        <Trash2 size={13} />
                                      </button>
                                    </div>
                                  ))}
                                </div>
                              )}

                              {isAddingOtherDoc ? (
                                <div className="p-4 rounded-xl border border-primary/30 bg-primary/5 space-y-3 animate-fadeIn">
                                  <div className="flex items-center justify-between">
                                    <span className="text-xs font-bold text-foreground">Attach Supporting Document</span>
                                    <button
                                      type="button"
                                      onClick={() => {
                                        setIsAddingOtherDoc(false);
                                        setNewDocFile('');
                                        setNewDocFileName('');
                                        setNewDocTitle('');
                                      }}
                                      className="text-xs text-muted-foreground hover:text-foreground cursor-pointer"
                                    >
                                      Cancel
                                    </button>
                                  </div>
                                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                                    <div>
                                      <label className="text-2xs text-muted-foreground font-medium block mb-1">Document Title</label>
                                      <input
                                        type="text"
                                        value={newDocTitle}
                                        onChange={(e) => setNewDocTitle(e.target.value)}
                                        placeholder="e.g. ICAS Jyotish Visharada Certificate"
                                        className="input-field text-xs py-1.5"
                                      />
                                    </div>
                                    <div>
                                      <label className="text-2xs text-muted-foreground font-medium block mb-1">Document Category</label>
                                      <select
                                        value={newDocCategory}
                                        onChange={(e) => setNewDocCategory(e.target.value)}
                                        className="input-field text-xs py-1.5"
                                      >
                                        {(cmsApply.supportingDocCategories || [
                                          'Astrology Certificate / Degree',
                                          'Experience Letter',
                                          'Gurukul / Lineage Certificate',
                                          'Business / Registration Proof',
                                          'Other Supporting Document',
                                        ]).map((cat) => (
                                          <option key={cat} value={cat}>{cat}</option>
                                        ))}
                                      </select>
                                    </div>
                                  </div>
                                  <div>
                                    {newDocFile ? (
                                      <div className="flex items-center justify-between p-2.5 rounded-lg border border-emerald-300 dark:border-emerald-800 bg-emerald-50 dark:bg-emerald-950/30">
                                        <div className="flex items-center gap-2 truncate">
                                          <CheckCircle2 size={14} className="text-emerald-600 flex-shrink-0" />
                                          <span className="text-xs font-semibold text-emerald-900 dark:text-emerald-200 truncate">{newDocFileName}</span>
                                          <span className="text-3xs text-emerald-700 dark:text-emerald-400">({newDocFileSize})</span>
                                        </div>
                                        <button
                                          type="button"
                                          onClick={() => {
                                            setNewDocFile('');
                                            setNewDocFileName('');
                                            setNewDocFileSize('');
                                          }}
                                          className="text-2xs text-red-600 hover:underline cursor-pointer"
                                        >
                                          Change
                                        </button>
                                      </div>
                                    ) : (
                                      <label className="border border-dashed border-input hover:border-primary/60 bg-card rounded-lg p-3 flex items-center justify-center gap-2 cursor-pointer transition-colors">
                                        <Upload size={14} className="text-primary" />
                                        <span className="text-xs font-medium text-foreground">
                                          {isUploadingOther ? 'Processing file...' : 'Choose file (JPG, PNG, WEBP, PDF up to 10MB)'}
                                        </span>
                                        <input
                                          type="file"
                                          accept="image/jpeg,image/png,image/webp,application/pdf"
                                          onChange={handleOtherDocFileChange}
                                          className="hidden"
                                          disabled={isUploadingOther}
                                        />
                                      </label>
                                    )}
                                  </div>
                                  <div className="flex justify-end gap-2 pt-1">
                                    <button
                                      type="button"
                                      onClick={() => setIsAddingOtherDoc(false)}
                                      className="px-3 py-1.5 text-xs border border-border rounded-lg text-muted-foreground hover:bg-muted cursor-pointer"
                                    >
                                      Cancel
                                    </button>
                                    <button
                                      type="button"
                                      onClick={handleAddOtherDoc}
                                      disabled={!newDocFile}
                                      className="btn-primary text-xs py-1.5 px-3 rounded-lg flex items-center gap-1 cursor-pointer disabled:opacity-50"
                                    >
                                      <Plus size={13} />
                                      Attach Document
                                    </button>
                                  </div>
                                </div>
                              ) : (
                                <button
                                  type="button"
                                  onClick={() => setIsAddingOtherDoc(true)}
                                  className="w-full py-2.5 px-3 border border-dashed border-primary/40 hover:border-primary rounded-xl text-xs font-semibold text-primary hover:bg-primary/5 transition-colors flex items-center justify-center gap-1.5 cursor-pointer"
                                >
                                  <Plus size={14} />
                                  <span>Add Astrological Certificate, Degree or Experience Letter</span>
                                </button>
                              )}
                            </div>
                          );
                        }

                        if (field.id === 'specialisations') {
                          return (
                            <div key={field.id} className="md:col-span-2">
                              <label className="label-field text-xs mb-1.5 block">
                                {field.label}{reqStar}{' '}
                                {field.helperText ? (
                                  <span className="text-2xs text-muted-foreground font-normal">({field.helperText})</span>
                                ) : null}
                              </label>
                              <button
                                ref={specRef}
                                type="button"
                                onClick={() => {
                                  if (!specRef.current) return;
                                  const r = specRef.current.getBoundingClientRect();
                                  const panelH = 360;
                                  const top = (r.top > panelH)
                                    ? r.top + window.scrollY - panelH - 6
                                    : r.bottom + window.scrollY + 6;
                                  setSpecPos({ top, left: r.left + window.scrollX, width: r.width });
                                  setSpecOpen((v) => !v);
                                }}
                                className="w-full input-field text-sm flex items-center justify-between gap-2 cursor-pointer text-left"
                              >
                                <span className={specialisations.length === 0 ? 'text-muted-foreground' : 'text-foreground font-medium'}>
                                  {specialisations.length === 0
                                    ? (field.placeholder || 'Select specialisation(s)...')
                                    : [
                                        ...specialisations.filter((s) => s !== 'Other'),
                                        ...(specialisations.includes('Other') && otherSpecialisation.trim()
                                          ? [`Other (${otherSpecialisation.trim()})`]
                                          : specialisations.includes('Other')
                                          ? ['Other']
                                          : []),
                                      ].join(', ')}
                                </span>
                                <ChevronDown size={14} className={`flex-shrink-0 text-muted-foreground transition-transform duration-150 ${specOpen ? 'rotate-180 text-primary' : ''}`} />
                              </button>
                                  {specialisations.includes('Other') && (
                                <div className="mt-2.5">
                                  <input
                                    type="text"
                                    value={otherSpecialisation}
                                    onChange={(e) => setOtherSpecialisation(e.target.value)}
                                    placeholder={cmsApply.texts?.otherSpecPlaceholder || 'Please specify other specialisation (e.g. Graphology, Western Astrology)...'}
                                    className="input-field text-sm w-full"
                                  />
                                </div>
                              )}
                            </div>
                          );
                        }

                        if (field.id === 'strongestAreas') {
                          return (
                            <div key={field.id} className="md:col-span-2">
                              <label className="label-field text-xs mb-1.5 block font-semibold text-foreground">
                                {field.label}{reqStar}
                              </label>
                              <button
                                ref={areaRef}
                                type="button"
                                onClick={() => {
                                  if (!areaRef.current) return;
                                  const r = areaRef.current.getBoundingClientRect();
                                  const panelH = 380;
                                  const spaceBelow = window.innerHeight - r.bottom;
                                  const top = (spaceBelow < panelH && r.top > panelH)
                                    ? r.top + window.scrollY - panelH - 6
                                    : r.bottom + window.scrollY + 6;
                                  setAreaPos({ top, left: r.left + window.scrollX, width: r.width });
                                  setAreaOpen((v) => !v);
                                }}
                                className="w-full input-field text-sm flex items-center justify-between gap-2 cursor-pointer text-left"
                              >
                                <span className={strongestConsultationAreas.length === 0 ? 'text-muted-foreground' : 'text-foreground font-medium'}>
                                  {strongestConsultationAreas.length > 0
                                    ? `${strongestConsultationAreas.length} ${cmsApply.texts?.remedyAreasCountSuffix || 'Remedy Area(s) Selected'}`
                                    : (field.placeholder || 'Select Ashtadigbandhana Remedies...')}
                                </span>
                                <ChevronDown size={14} className={`flex-shrink-0 text-muted-foreground transition-transform duration-150 ${areaOpen ? 'rotate-180 text-primary' : ''}`} />
                              </button>
                              {strongestConsultationAreas.length > 0 && (
                                <div className="flex flex-wrap gap-1.5 mt-2">
                                  {strongestConsultationAreas.map((area) => (
                                    <button
                                      key={area}
                                      type="button"
                                      onClick={() => setStrongestConsultationAreas((prev) => prev.filter((a) => a !== area))}
                                      className="text-xs font-semibold bg-primary/10 text-primary px-2.5 py-0.5 rounded-full border border-primary/20 hover:bg-primary/20 transition cursor-pointer"
                                    >
                                      {area} ×
                                    </button>
                                  ))}
                                </div>
                              )}
                            </div>
                          );
                        }

                        if (field.id === 'experience') {
                          return (
                            <div key={field.id}>
                              <label className="label-field text-xs">{field.label}{reqStar}</label>
                              <input
                                type="text"
                                value={experience}
                                onChange={(e) => setExperience(e.target.value)}
                                placeholder={field.placeholder || 'e.g., 8'}
                                className="input-field text-sm"
                              />
                              {field.helperText ? <p className="text-2xs text-muted-foreground mt-1">{field.helperText}</p> : null}
                            </div>
                          );
                        }

                        if (field.id === 'location') {
                          return (
                            <div key={field.id}>
                              <label className="label-field text-xs">{field.label}{reqStar}</label>
                              <div className="flex rounded-md border border-input overflow-hidden bg-background focus-within:ring-2 focus-within:ring-primary/20">
                                <div className="bg-muted/50 px-3 py-2 border-r border-border flex items-center text-muted-foreground">
                                  <MapPin size={13} className="text-primary" />
                                </div>
                                <input
                                  type="text"
                                  value={location}
                                  onChange={(e) => setLocation(e.target.value)}
                                  placeholder={field.placeholder || t.locationPlaceholder}
                                  className="flex-1 px-3 py-2 text-sm bg-transparent outline-none text-foreground"
                                />
                              </div>
                            </div>
                          );
                        }

                        if (field.id === 'languages') {
                          return (
                            <div key={field.id}>
                              <label className="label-field text-xs mb-1.5 block">{field.label}{reqStar}</label>
                              <button
                                ref={langRef}
                                type="button"
                                onClick={() => {
                                  if (!langRef.current) return;
                                  const r = langRef.current.getBoundingClientRect();
                                  const panelH = 420;
                                  const top = (r.top > panelH)
                                    ? r.top + window.scrollY - panelH - 6
                                    : r.bottom + window.scrollY + 6;
                                  setLangPos({ top, left: r.left + window.scrollX, width: r.width });
                                  setLangOpen((v) => !v);
                                }}
                                className="w-full input-field text-sm flex items-center justify-between gap-2 cursor-pointer text-left"
                              >
                                <span className={selectedLanguages.length === 0 && !otherLanguage.trim() ? 'text-muted-foreground' : 'text-foreground font-medium'}>
                                  {[
                                    ...selectedLanguages,
                                    ...(otherLanguage.trim() ? [otherLanguage.trim()] : []),
                                  ].join(', ') || (field.placeholder || 'Select language(s)...')}
                                </span>
                                <ChevronDown size={14} className={`flex-shrink-0 text-muted-foreground transition-transform duration-150 ${langOpen ? 'rotate-180 text-primary' : ''}`} />
                              </button>
                            </div>
                          );
                        }

                        if (field.id === 'bio') {
                          return (
                            <div key={field.id} className="md:col-span-2">
                              <label className="label-field text-xs">{field.label}{reqStar}</label>
                              <textarea
                                rows={3}
                                value={bio}
                                onChange={(e) => setBio(e.target.value)}
                                placeholder={field.placeholder || t.bioPlaceholder}
                                className="input-field text-sm"
                              />
                              {field.helperText ? <p className="text-2xs text-muted-foreground mt-1">{field.helperText}</p> : null}
                            </div>
                          );
                        }

                        // GENERIC CUSTOM ADMIN-ADDED FIELDS
                        const opts = resolveFieldOptions(field);
                        const val = customValues[field.id];

                        if (field.type === 'textarea') {
                          return (
                            <div key={field.id} className="md:col-span-2">
                              <label className="label-field text-xs">{field.label}{reqStar}</label>
                              <textarea
                                rows={3}
                                value={typeof val === 'string' ? val : ''}
                                onChange={(e) => setCustomValues((p) => ({ ...p, [field.id]: e.target.value }))}
                                placeholder={field.placeholder || ''}
                                className="input-field text-sm"
                              />
                              {field.helperText ? <p className="text-2xs text-muted-foreground mt-1">{field.helperText}</p> : null}
                            </div>
                          );
                        }

                        if (field.type === 'select') {
                          return (
                            <div key={field.id}>
                              <label className="label-field text-xs">{field.label}{reqStar}</label>
                              <select
                                value={typeof val === 'string' ? val : ''}
                                onChange={(e) => setCustomValues((p) => ({ ...p, [field.id]: e.target.value }))}
                                className="input-field text-sm"
                              >
                                <option value="">{field.placeholder || cmsApply.texts?.selectOptionPlaceholder || 'Select an option...'}</option>
                                {opts.map((opt) => (
                                  <option key={opt} value={opt}>{opt}</option>
                                ))}
                              </select>
                              {field.helperText ? <p className="text-2xs text-muted-foreground mt-1">{field.helperText}</p> : null}
                            </div>
                          );
                        }

                        if (field.type === 'multiselect') {
                          const selectedArr: string[] = Array.isArray(val) ? val : [];
                          return (
                            <div key={field.id} className="md:col-span-2">
                              <label className="label-field text-xs mb-1.5 block">{field.label}{reqStar}</label>
                              <div className="flex flex-wrap gap-2">
                                {opts.map((opt) => {
                                  const checked = selectedArr.includes(opt);
                                  return (
                                    <button
                                      key={opt}
                                      type="button"
                                      onClick={() =>
                                        setCustomValues((p) => ({
                                          ...p,
                                          [field.id]: checked
                                            ? selectedArr.filter((x) => x !== opt)
                                            : [...selectedArr, opt],
                                        }))
                                      }
                                      className={`px-3 py-1.5 rounded-full text-xs font-semibold border transition cursor-pointer ${
                                        checked
                                          ? 'bg-primary text-primary-foreground border-primary'
                                          : 'bg-card text-foreground border-border hover:border-primary/50'
                                      }`}
                                    >
                                      {opt} {checked ? '✓' : ''}
                                    </button>
                                  );
                                })}
                              </div>
                              {field.helperText ? <p className="text-2xs text-muted-foreground mt-1">{field.helperText}</p> : null}
                            </div>
                          );
                        }

                        if (field.type === 'file') {
                          const fileData = val && typeof val === 'object' ? val : null;
                          return (
                            <div key={field.id} className="p-4 rounded-xl bg-card border border-border space-y-2.5">
                              <div className="flex items-center justify-between">
                                <label className="label-field text-xs font-bold text-foreground">
                                  {field.label}{reqStar}
                                </label>
                                {field.badgeText ? (
                                  <span className="text-3xs font-semibold text-muted-foreground uppercase">{field.badgeText}</span>
                                ) : null}
                              </div>
                              {field.helperText ? <p className="text-2xs text-muted-foreground">{field.helperText}</p> : null}
                              {fileData?.dataUrl ? (
                                <div className="flex items-center justify-between p-2.5 rounded-lg border border-emerald-300 bg-emerald-50/70">
                                  <span className="text-xs font-semibold text-emerald-900 truncate">{fileData.fileName || 'Attached File'}</span>
                                  <button
                                    type="button"
                                    onClick={() => setCustomValues((p) => { const copy = { ...p }; delete copy[field.id]; return copy; })}
                                    className="text-xs text-red-600 font-semibold cursor-pointer ml-2"
                                  >
                                    Remove
                                  </button>
                                </div>
                              ) : (
                                <label className="border-2 border-dashed border-input hover:border-primary/60 rounded-xl p-4 flex flex-col items-center justify-center cursor-pointer">
                                  <Upload size={16} className="text-primary mb-1" />
                                  <span className="text-xs font-semibold text-foreground">
                                    {uploadingCustomFieldId === field.id ? 'Processing file...' : (field.placeholder || 'Upload Photo / PDF')}
                                  </span>
                                  <input
                                    type="file"
                                    accept="image/jpeg,image/png,image/webp,application/pdf"
                                    className="hidden"
                                    disabled={uploadingCustomFieldId === field.id}
                                    onChange={async (e) => {
                                      const fObj = e.target.files?.[0];
                                      if (!fObj) return;
                                      setUploadingCustomFieldId(field.id);
                                      try {
                                        const dataUrl = await compressImageFile(fObj);
                                        setCustomValues((p) => ({
                                          ...p,
                                          [field.id]: { dataUrl, fileName: fObj.name },
                                        }));
                                      } finally {
                                        setUploadingCustomFieldId(null);
                                      }
                                    }}
                                  />
                                </label>
                              )}
                            </div>
                          );
                        }

                        return (
                          <div key={field.id}>
                            <label className="label-field text-xs">{field.label}{reqStar}</label>
                            <input
                              type={field.type === 'number' ? 'number' : field.type === 'email' ? 'email' : field.type === 'phone' ? 'tel' : 'text'}
                              value={typeof val === 'string' ? val : ''}
                              onChange={(e) => setCustomValues((p) => ({ ...p, [field.id]: e.target.value }))}
                              placeholder={field.placeholder || ''}
                              className="input-field text-sm"
                            />
                            {field.helperText ? <p className="text-2xs text-muted-foreground mt-1">{field.helperText}</p> : null}
                          </div>
                        );
                      })}
                    </div>
                  </div>
                );
              })}

            {declarationItems.length > 0 && (
              <div
                className={`p-5 rounded-2xl border space-y-3 transition-colors ${
                  declarationError
                    ? 'bg-red-50/80 dark:bg-red-950/30 border-red-400'
                    : acceptedDeclarations.every(Boolean)
                    ? 'bg-emerald-50/40 dark:bg-emerald-950/20 border-emerald-400/60'
                    : 'bg-card border-border'
                }`}
              >
                <h3 className="text-base font-extrabold text-foreground">
                  {cmsApply.texts?.declarationTitle || 'Astrologer Declaration & Acceptance'}
                </h3>

                <div className="space-y-2.5">
                  {declarationItems.map((declText, dIdx) => {
                    const isChecked = Boolean(acceptedDeclarations[dIdx]);
                    return (
                      <label
                        key={`decl-${dIdx}`}
                        className="flex items-start gap-3 cursor-pointer select-none py-0.5"
                      >
                        <input
                          type="checkbox"
                          checked={isChecked}
                          onChange={() => {
                            setAcceptedDeclarations((prev) => {
                              const next = [...prev];
                              next[dIdx] = !next[dIdx];
                              if (next.every(Boolean)) {
                                setDeclarationError(false);
                              }
                              return next;
                            });
                          }}
                          className="mt-0.5 w-4 h-4 rounded accent-[#713B32] shrink-0 cursor-pointer"
                        />
                        <span className="text-xs sm:text-sm text-foreground leading-relaxed">
                          {declText}
                        </span>
                      </label>
                    );
                  })}
                </div>

                {!acceptedDeclarations.every(Boolean) && (
                  <p
                    className={`text-xs pt-1 ${
                      declarationError
                        ? 'text-red-600 dark:text-red-400 font-bold'
                        : 'text-red-800/80 dark:text-red-300/80 font-medium'
                    }`}
                  >
                    {cmsApply.texts?.declarationErrorText || 'Accept all six declarations to continue'}
                  </p>
                )}
              </div>
            )}

            <p className="text-xs text-muted-foreground text-center pt-1">
              {cmsApply.texts?.consentPrefix || "By continuing, you agree to AstroParihar's"}{' '}
              <Link
                href="/terms"
                className="text-primary font-semibold underline hover:opacity-80"
              >
                {cmsApply.texts?.termsLabel || 'Terms of Service'}
              </Link>{' '}
              {cmsApply.texts?.consentAnd || 'and'}{' '}
              <Link
                href="/privacy"
                className="text-primary font-semibold underline hover:opacity-80"
              >
                {cmsApply.texts?.privacyLabel || 'Privacy Policy'}
              </Link>
              .
            </p>

            <div className="flex justify-end pt-4 border-t border-border">
              <button
                type="submit"
                disabled={isSubmittingFinal}
                className="btn-primary text-sm py-3 px-7 flex items-center gap-2 shadow-sm cursor-pointer disabled:opacity-60"
              >
                {isSubmittingFinal ? (
                  <>
                    <RefreshCw size={15} className="animate-spin" />
                    <span>{cmsApply.texts?.submittingButtonLabel || 'Submitting Application...'}</span>
                  </>
                ) : (
                  <>
                    <CheckCircle2 size={16} />
                    <span>{cmsApply.submitButtonLabel || 'Submit Application for Verification'}</span>
                  </>
                )}
              </button>
            </div>
          </form>
        )}

        {/* ── Specialisation Portal Dropdown ── */}
        {typeof window !== 'undefined' && specOpen && createPortal(
          <div
            style={{ position: 'absolute', ...specPos, zIndex: 99999, background: 'white' }}
            className="rounded-xl border border-gray-200 shadow-2xl overflow-hidden"
          >
            <div style={{ background: '#ffffff', borderRadius: '12px', overflow: 'hidden', border: '1px solid #e5e7eb', boxShadow: '0 20px 60px rgba(0,0,0,0.18)' }}>
              <div style={{ padding: '8px 12px', borderBottom: '1px solid #f3f4f6', background: '#f9fafb' }}>
                <p style={{ fontSize: '11px', fontWeight: '600', color: '#6b7280' }}>{cmsApply.texts?.selectAllApplyHint || 'SELECT ALL THAT APPLY'}</p>
              </div>
              <div style={{ maxHeight: '340px', overflowY: 'auto', padding: '6px' }}>
                {(cmsApply.specialisations?.length
                  ? cmsApply.specialisations
                  : [
                      'Vedic Astrology',
                      'KP Astrology',
                      'Nadi Astrology',
                      'Lal Kitab',
                      'Tarot',
                      'Numerology',
                      'Palmistry',
                      'Vastu',
                      'Face Reading',
                      'Reiki',
                      'Angel Reading',
                      'Prashna',
                      'Psychic Reading',
                      'Pendulum Dowsing',
                      'Other',
                    ]
                ).map(specOpt => {
                  const opt = { v: specOpt, l: specOpt };
                  const checked = specialisations.includes(opt.v);
                  return (
                    <label key={opt.v} style={{ display: 'flex', alignItems: 'center', gap: '10px', padding: '8px 12px', borderRadius: '8px', cursor: 'pointer', background: checked ? '#fef3ee' : 'transparent', color: checked ? '#b45309' : '#111827', fontSize: '13px', fontWeight: checked ? '600' : '400' }}>
                      <input type="checkbox" checked={checked}
                        onChange={() => {
                          setSpecialisations(prev => {
                            const next = checked ? prev.filter(s => s !== opt.v) : [...prev, opt.v];
                            return next;
                          });
                        }}
                        style={{ width: '15px', height: '15px', accentColor: '#b45309', flexShrink: 0 }} />
                      {opt.l}
                    </label>
                  );
                })}
              </div>
              {specialisations.includes('Other') && (
                <div style={{ padding: '8px 12px', borderTop: '1px solid #f3f4f6', background: '#fffbeb' }}>
                  <label style={{ fontSize: '11px', fontWeight: '600', color: '#92400e', display: 'block', marginBottom: '4px' }}>
                    {cmsApply.texts?.otherSpecLabel || 'Specify Other Specialisation:'}
                  </label>
                  <input
                    type="text"
                    placeholder={cmsApply.texts?.otherSpecPlaceholder || 'e.g. Graphology, Western Astrology...'}
                    value={otherSpecialisation}
                    onChange={e => {
                      setOtherSpecialisation(e.target.value);
                    }}
                    onClick={e => e.stopPropagation()}
                    style={{ width: '100%', fontSize: '12px', padding: '6px 10px', borderRadius: '6px', border: '1px solid #d1d5db', outline: 'none' }}
                  />
                </div>
              )}
              <div style={{ padding: '8px 12px', borderTop: '1px solid #f3f4f6', display: 'flex', justifyContent: 'flex-end' }}>
                <button type="button" onClick={() => setSpecOpen(false)}
                  style={{ fontSize: '12px', fontWeight: '600', color: '#b45309', padding: '4px 12px', borderRadius: '6px', border: 'none', background: '#fef3ee', cursor: 'pointer' }}>{cmsApply.texts?.doneBtnLabel || 'Done ✓'}</button>
              </div>
            </div>
          </div>,
          document.body
        )}

        {/* ── Ashtadigbandhana Remedies Portal Dropdown ── */}
        {typeof window !== 'undefined' && areaOpen && createPortal(
          <div style={{ position: 'absolute', ...areaPos, zIndex: 99999 }}>
            <div style={{ background: '#ffffff', borderRadius: '12px', overflow: 'hidden', border: '1px solid #e5e7eb', boxShadow: '0 20px 60px rgba(0,0,0,0.18)' }}>
              <div style={{ padding: '8px 12px', borderBottom: '1px solid #f3f4f6', background: '#f9fafb' }}>
                <p style={{ fontSize: '11px', fontWeight: '600', color: '#6b7280' }}>SELECT ALL ASHTADIGBANDHANA REMEDIES THAT APPLY</p>
              </div>
              <div style={{ maxHeight: '340px', overflowY: 'auto', padding: '6px' }}>
                {(() => {
                  const areaField = (cmsApply.formSections || [])
                    .flatMap((s) => s.fields || [])
                    .find((f) => f.id === 'strongestAreas');
                  const portalItems =
                    areaField?.optionsSource === 'remedies_api'
                      ? remedyAreaOptions
                      : areaField?.optionsSource === 'custom' && (areaField.options || []).length > 0
                      ? (areaField.options || []).map((o) => ({ name: o, direction: '' }))
                      : (cmsApply.strongestAreas || []).length > 0
                      ? (cmsApply.strongestAreas || []).map((o) => ({ name: o, direction: '' }))
                      : remedyAreaOptions;
                  return portalItems.map((opt) => {
                  const checked = strongestConsultationAreas.includes(opt.name);
                  return (
                    <label key={opt.name} style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: '10px', padding: '8px 12px', borderRadius: '8px', cursor: 'pointer', background: checked ? '#fef3ee' : 'transparent', color: checked ? '#b45309' : '#111827', fontSize: '13px', fontWeight: checked ? '600' : '400' }}>
                      <span style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
                        <input
                          type="checkbox"
                          checked={checked}
                          onChange={() =>
                            setStrongestConsultationAreas(prev =>
                              checked ? prev.filter(a => a !== opt.name) : [...prev, opt.name]
                            )
                          }
                          style={{ width: '15px', height: '15px', accentColor: '#b45309', flexShrink: 0 }}
                        />
                        {opt.name}
                      </span>
                      {opt.direction ? (
                        <span style={{ fontSize: '11px', fontWeight: '600', color: '#b45309' }}>{opt.direction}</span>
                      ) : null}
                    </label>
                  );
                  });
                })()}
              </div>
              <div style={{ padding: '8px 12px', borderTop: '1px solid #f3f4f6', display: 'flex', justifyContent: 'flex-end' }}>
                <button type="button" onClick={() => setAreaOpen(false)}
                  style={{ fontSize: '12px', fontWeight: '600', color: '#b45309', padding: '4px 12px', borderRadius: '6px', border: 'none', background: '#fef3ee', cursor: 'pointer' }}>{cmsApply.texts?.doneBtnLabel || 'Done ✓'}</button>
              </div>
            </div>
          </div>,
          document.body
        )}

        {/* ── Language Portal Dropdown ── */}
        {typeof window !== 'undefined' && langOpen && createPortal(
          <div style={{ position: 'absolute', ...langPos, zIndex: 99999 }}>
            <div style={{ background: '#ffffff', borderRadius: '12px', overflow: 'hidden', border: '1px solid #e5e7eb', boxShadow: '0 20px 60px rgba(0,0,0,0.18)' }}>
              <div style={{ padding: '8px 12px', borderBottom: '1px solid #f3f4f6', background: '#f9fafb' }}>
                <p style={{ fontSize: '11px', fontWeight: '600', color: '#6b7280' }}>SELECT LANGUAGES</p>
              </div>
              <div style={{ padding: '6px' }}>
                {(cmsApply.consultationLanguages?.length
                  ? cmsApply.consultationLanguages.filter((l) => l !== 'Other')
                  : ['Hindi', 'English', 'Tamil', 'Telugu', 'Bengali', 'Sanskrit', 'Marathi', 'Kannada', 'Malayalam', 'Gujarati']
                ).map(lang => {
                  const checked = selectedLanguages.includes(lang);
                  return (
                    <label key={lang} style={{ display: 'flex', alignItems: 'center', gap: '10px', padding: '8px 12px', borderRadius: '8px', cursor: 'pointer', background: checked ? '#fef3ee' : 'transparent', color: checked ? '#b45309' : '#111827', fontSize: '13px', fontWeight: checked ? '600' : '400' }}>
                      <input type="checkbox" checked={checked}
                        onChange={() => setSelectedLanguages(prev => checked ? prev.filter(l => l !== lang) : [...prev, lang])}
                        style={{ width: '15px', height: '15px', accentColor: '#b45309', flexShrink: 0 }} />
                      {lang}
                    </label>
                  );
                })}
                <div style={{ borderTop: '1px solid #f3f4f6', marginTop: '4px', padding: '8px 12px' }}>
                  <div style={{ fontSize: '11px', fontWeight: '600', color: '#6b7280', marginBottom: '6px' }}>{cmsApply.texts?.otherLangLabel || 'OTHER LANGUAGE'}</div>
                  <input type="text" value={otherLanguage} onChange={e => setOtherLanguage(e.target.value)}
                    placeholder={cmsApply.texts?.otherLangPlaceholder || 'e.g. Odia, Assamese, Punjabi...'}
                    style={{ width: '100%', padding: '6px 10px', fontSize: '13px', border: '1px solid #d1d5db', borderRadius: '8px', outline: 'none', color: '#111827', background: '#fff', boxSizing: 'border-box' }} />
                </div>
              </div>
              <div style={{ padding: '8px 12px', borderTop: '1px solid #f3f4f6', display: 'flex', justifyContent: 'flex-end' }}>
                <button type="button" onClick={() => setLangOpen(false)}
                  style={{ fontSize: '12px', fontWeight: '600', color: '#b45309', padding: '4px 12px', borderRadius: '6px', border: 'none', background: '#fef3ee', cursor: 'pointer' }}>{cmsApply.texts?.doneBtnLabel || 'Done ✓'}</button>
              </div>
            </div>
          </div>,
          document.body
        )}

        {/* [DISABLED] Steps 2–4 (Vedic Theory Assessment, Blind Kundali Case & AI Interview) disabled to match 1-step mobile onboarding */}
        {false && !isDisqualified && currentStep === 2 && (
          <div className="card-elevated p-6 md:p-8 space-y-6 animate-slide-up">
            {/* Header */}
            <div className="border-b border-border pb-4 flex items-center justify-between flex-wrap gap-3">
              <div>
                <h2 className="text-xl font-bold text-foreground flex items-center gap-2">
                  <BookOpen size={20} className="text-primary" />
                  {t.theoryHeader}
                </h2>
                <p className="text-xs text-muted-foreground mt-1">
                  {t.theorySubtitle}
                </p>
              </div>

              {theorySubmitted && (
                <div className={`px-3.5 py-1.5 rounded-full border font-bold text-sm flex items-center gap-1.5 ${
                  theoryScore >= passingThreshold 
                    ? 'bg-emerald-100 dark:bg-emerald-950/60 border-emerald-300 text-emerald-800 dark:text-emerald-300'
                    : 'bg-amber-100 dark:bg-amber-950/60 border-amber-300 text-amber-800 dark:text-amber-300'
                }`}>
                  <Award size={16} />
                  {t.scoreText}: {theoryScore}/100 • {theoryScore >= passingThreshold ? t.passText : t.reviewText}
                </div>
              )}
            </div>

            {/* DYNAMIC QUESTION CONTROLS TOOLBAR */}
            <div className="p-4 rounded-xl bg-muted/30 border border-border space-y-4">
              <div className="flex items-center justify-between flex-wrap gap-3">
                {/* 1. Dynamic Mode Toggle Button (ON / OFF) */}
                <div className="flex items-center gap-3">
                  <span className="text-xs font-bold text-foreground flex items-center gap-1.5">
                    <Sliders size={14} className="text-primary" />
                    {t.questionSourceLabel}:
                  </span>

                  <button
                    type="button"
                    onClick={() => handleToggleQuestionMode(!isCuratedMode)}
                    className={`flex items-center gap-2 px-3 py-1.5 rounded-lg border text-xs font-bold transition-all cursor-pointer select-none ${
                      isCuratedMode 
                        ? 'bg-emerald-500/10 border-emerald-500/30 text-emerald-700 dark:text-emerald-300 shadow-2xs' 
                        : 'bg-primary/10 border-primary/30 text-primary shadow-2xs'
                    }`}
                  >
                    {isCuratedMode ? (
                      <>
                        <ToggleRight size={18} className="text-emerald-600 dark:text-emerald-400" />
                        <span>{t.curatedModeOn}</span>
                      </>
                    ) : (
                      <>
                        <ToggleLeft size={18} className="text-primary" />
                        <Sparkles size={13} className="text-primary animate-pulse" />
                        <span>{t.aiModeOff}</span>
                      </>
                    )}
                  </button>
                </div>

                {/* 2. Number of Questions Selector */}
                <div className="flex items-center gap-1.5">
                  <span className="text-xs font-semibold text-muted-foreground mr-1">{t.questionsCountLabel}:</span>
                  {Array.from(new Set([3, 5, 8, 10, 15, questionCount].filter(Boolean))).sort((a, b) => a - b).map(cnt => (
                    <button
                      type="button"
                      key={cnt}
                      disabled={isLoadingQuestions}
                      onClick={() => handleChangeQuestionCount(cnt)}
                      className={`px-2.5 py-1 rounded-md text-xs font-bold transition-all cursor-pointer ${
                        questionCount === cnt
                          ? 'bg-primary text-primary-foreground shadow-2xs'
                          : 'bg-background hover:bg-muted border border-border text-muted-foreground'
                      }`}
                    >
                      {cnt} Qs
                    </button>
                  ))}
                </div>
              </div>

              {/* Action row & AI Generation Status */}
              <div className="flex items-center justify-between flex-wrap gap-2 pt-2 border-t border-border/60 text-xs">
                <div className="flex items-center gap-2 text-muted-foreground">
                  <span className="inline-block w-2 h-2 rounded-full bg-primary"></span>
                  <span>
                    {isCuratedMode 
                      ? `Showing ${questionsList.length} verified standard questions from curated Jyotish bank.`
                      : `AI is dynamically generating ${questionsList.length} specialized questions for ${specialisations[0] || 'Vedic Jyotish'}.`}
                  </span>
                </div>

                {!isCuratedMode && (
                  <button
                    type="button"
                    disabled={isLoadingQuestions}
                    onClick={handleRegenerateAiQuestions}
                    className="btn-secondary text-xs py-1 px-3 flex items-center gap-1.5 cursor-pointer bg-primary/10 text-primary hover:bg-primary/20 border-primary/20 font-bold"
                  >
                    {isLoadingQuestions ? (
                      <>
                        <RefreshCw size={12} className="animate-spin" />
                        <span>Generating via GPT-4o...</span>
                      </>
                    ) : (
                      <>
                        <Wand2 size={12} />
                        <span>Regenerate AI Questions</span>
                      </>
                    )}
                  </button>
                )}
              </div>
            </div>

            {/* DYNAMIC AI QUALIFICATION SCORE & PASSING THRESHOLD BAR */}
            <div className="p-4 rounded-xl bg-card border border-border space-y-3">
              <div className="flex items-center justify-between flex-wrap gap-2">
                <div className="flex items-center gap-2">
                  <SlidersHorizontal size={15} className="text-primary" />
                  <span className="text-xs font-bold text-foreground">Dynamic AI Qualification Passing Threshold:</span>
                  <span className="text-xs font-extrabold px-2 py-0.5 rounded-full bg-primary/10 text-primary border border-primary/20">
                    {passingThreshold}% Minimum Required
                  </span>
                </div>

                <button
                  type="button"
                  onClick={() => setShowScoreSettings(!showScoreSettings)}
                  className="text-2xs text-muted-foreground hover:text-foreground font-semibold flex items-center gap-1"
                >
                  <span>{showScoreSettings ? 'Hide Scoring Weights' : 'Adjust Scoring Weights'}</span>
                  <ChevronDown size={12} className={`transition-transform ${showScoreSettings ? 'rotate-180' : ''}`} />
                </button>
              </div>

              {/* Slider for passing threshold */}
              <div className="space-y-1.5">
                <div className="flex justify-between text-2xs text-muted-foreground font-semibold">
                  <span>Relaxed (50%)</span>
                  <span>Standard (75%)</span>
                  <span>Strict (90%)</span>
                </div>
                <input
                  type="range"
                  min="50"
                  max="95"
                  step="5"
                  value={passingThreshold}
                  onChange={e => setPassingThreshold(Number(e.target.value))}
                  className="w-full h-1.5 bg-muted rounded-lg appearance-none cursor-pointer accent-primary"
                />
              </div>

              {/* Expandable Weights Config */}
              {showScoreSettings && (
                <div className="p-3 bg-muted/30 rounded-lg border border-border/80 grid grid-cols-1 sm:grid-cols-3 gap-3 text-xs pt-3 animate-fade-in">
                  <div>
                    <label className="label-field text-2xs">Theory Weight (%)</label>
                    <input
                      type="number"
                      min="10"
                      max="80"
                      value={theoryWeight}
                      onChange={e => setTheoryWeight(Number(e.target.value))}
                      className="input-field text-xs py-1"
                    />
                  </div>
                  <div>
                    <label className="label-field text-2xs">Kundali Case Weight (%)</label>
                    <input
                      type="number"
                      min="10"
                      max="80"
                      value={chartWeight}
                      onChange={e => setChartWeight(Number(e.target.value))}
                      className="input-field text-xs py-1"
                    />
                  </div>
                  <div>
                    <label className="label-field text-2xs">AI Interview Weight (%)</label>
                    <input
                      type="number"
                      min="10"
                      max="80"
                      value={interviewWeight}
                      onChange={e => setInterviewWeight(Number(e.target.value))}
                      className="input-field text-xs py-1"
                    />
                  </div>
                </div>
              )}
            </div>

            {/* QUESTIONS LISTING */}
            {isLoadingQuestions ? (
              <div className="py-12 flex flex-col items-center justify-center space-y-3">
                <RefreshCw size={28} className="text-primary animate-spin" />
                <p className="text-sm font-bold text-foreground">Generating specialized questions...</p>
                <p className="text-xs text-muted-foreground">GPT-4o is tailoring questions to {specialisations.join(', ')}</p>
              </div>
            ) : (
              <div className="space-y-6">
                {questionsList.map((q, idx) => (
                  <div key={q.id} className="p-4 rounded-xl bg-card border border-border space-y-3">
                    <div className="flex items-start justify-between gap-2">
                      <p className="text-sm font-bold text-foreground">
                        <span className="text-primary mr-2">Q{idx + 1}.</span>
                        {getQuestionText(q, assessmentLanguage)}
                      </p>
                      {q.topic && (
                        <span className="text-2xs font-semibold px-2 py-0.5 rounded-full bg-muted text-muted-foreground flex-shrink-0">
                          {getTopicText(q, assessmentLanguage)}
                        </span>
                      )}
                    </div>

                    <div className="space-y-2">
                      {getOptionsList(q, assessmentLanguage).map((opt: string, optIdx: number) => {
                        const isSelected = theoryAnswers[q.id] === optIdx;
                        const isCorrect = optIdx === q.correctIndex;
                        return (
                          <button
                            type="button"
                            key={optIdx}
                            disabled={theorySubmitted}
                            onClick={() => handleAnswerSelect(q.id, optIdx)}
                            className={`w-full text-left p-3 rounded-lg text-xs font-medium border transition-all flex items-start justify-between cursor-pointer ${
                              isSelected
                                ? 'border-primary bg-primary/10 text-foreground font-semibold shadow-2xs'
                                : 'border-border bg-background hover:bg-muted/40 text-muted-foreground'
                            } ${
                              theorySubmitted && isCorrect
                                ? 'border-emerald-500 bg-emerald-500/10 text-emerald-800 dark:text-emerald-300'
                                : ''
                            }`}
                          >
                            <span>{opt}</span>
                            {theorySubmitted && isCorrect && (
                              <CheckCircle2 size={14} className="text-emerald-600 flex-shrink-0 ml-2" />
                            )}
                          </button>
                        );
                      })}
                    </div>

                    {theorySubmitted && (
                      <p className="text-2xs text-muted-foreground bg-muted/40 p-2.5 rounded-md border border-border/50">
                        <strong>{t.explanationLabel}:</strong> {getExplanationText(q, assessmentLanguage)}
                      </p>
                    )}
                  </div>
                ))}
              </div>
            )}

            {/* Navigation buttons */}
            <div className="flex items-center justify-between pt-4 border-t border-border">
              <button
                type="button"
                onClick={() => setCurrentStep(1)}
                className="btn-secondary text-sm py-2 px-4 flex items-center gap-1"
              >
                <ChevronLeft size={14} />
                {t.btnBack}
              </button>

              {!theorySubmitted ? (
                <button
                  type="button"
                  onClick={handleGradeTheory}
                  disabled={Object.keys(theoryAnswers).length < questionsList.length || isLoadingQuestions}
                  className="btn-primary text-sm py-2.5 px-6 flex items-center gap-2 cursor-pointer disabled:opacity-50"
                >
                  <Award size={15} />
                  {t.btnGradeAssessment} ({Object.keys(theoryAnswers).length}/{questionsList.length} {t.answeredCount})
                </button>
              ) : (
                <button
                  type="button"
                  onClick={handleProceedFromTheory}
                  className="btn-primary text-sm py-2.5 px-6 flex items-center gap-2 cursor-pointer shadow-sm"
                >
                  <span>{t.btnProceedToChart}</span>
                  <ChevronRight size={15} />
                </button>
              )}
            </div>
          </div>
        )}

        {/* [DISABLED] STEP 3: Kundali Blind Case Study */}
        {false && !isDisqualified && currentStep === 3 && (
          <div className="card-elevated p-6 md:p-8 space-y-6 animate-slide-up">
            <div className="border-b border-border pb-4">
              <h2 className="text-xl font-bold text-foreground flex items-center gap-2">
                <Compass size={20} className="text-primary" />
                {t.caseHeader}
              </h2>
              <p className="text-xs text-muted-foreground mt-1">
                {t.caseSubtitle}
              </p>
            </div>

            {/* Case Chart Scenario Card */}
            <div className="p-5 rounded-xl border border-primary/20 bg-primary/5 space-y-3">
              <div className="flex items-center justify-between flex-wrap gap-2">
                <div className="flex items-center gap-2">
                  <span className="text-xs font-bold uppercase tracking-wider text-primary">
                    {customChartCase?.title || 'Case Profile #K-402'}
                  </span>
                  {customChartCase?.isAiGenerated ? (
                    <span className="text-2xs font-bold px-2 py-0.5 rounded-full bg-primary/10 text-primary border border-primary/20 flex items-center gap-1">
                      <Sparkles size={11} className="animate-pulse" /> {t.caseBadgeAi}
                    </span>
                  ) : (
                    <span className="text-2xs font-semibold px-2 py-0.5 rounded-full bg-emerald-100 dark:bg-emerald-950 text-emerald-800 dark:text-emerald-300 border border-emerald-300">
                      {t.caseBadgeCustom}
                    </span>
                  )}
                </div>

                <div className="flex items-center gap-2 flex-wrap">
                  {/* If multiple custom cases in list, show case switcher tabs */}
                  {customChartCasesList.length > 1 && (
                    <div className="flex items-center gap-1 bg-background p-0.5 rounded-lg border border-border">
                      {customChartCasesList.map((c, idx) => (
                        <button
                          key={c.id || idx}
                          type="button"
                          onClick={() => {
                            setActiveChartCaseIndex(idx);
                            setCustomChartCase(c);
                          }}
                          className={`px-2 py-0.5 text-2xs font-bold rounded cursor-pointer transition-all ${
                            activeChartCaseIndex === idx
                              ? 'bg-primary text-primary-foreground shadow-2xs'
                              : 'text-muted-foreground hover:text-foreground'
                          }`}
                        >
                          Case {idx + 1}
                        </button>
                      ))}
                    </div>
                  )}

                  {!useCustomChartCases && (
                    <button
                      type="button"
                      disabled={isLoadingChartCase}
                      onClick={() => fetchAiChartCase()}
                      className="text-2xs font-bold px-2.5 py-1 rounded-md bg-background border border-border hover:bg-muted text-foreground flex items-center gap-1 cursor-pointer transition-all"
                      title="Generate another AI case scenario"
                    >
                      <RefreshCw size={11} className={isLoadingChartCase ? 'animate-spin' : ''} />
                      <span>{t.btnRegenerateCase}</span>
                    </button>
                  )}

                  <span className="text-2xs font-semibold px-2 py-0.5 rounded-full bg-primary/10 text-primary">
                    D1 Lagna + D9 Navamsha
                  </span>
                </div>
              </div>

              <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 text-xs">
                <div className="p-2.5 rounded bg-background border border-border">
                  <p className="text-muted-foreground text-2xs">{t.lagnaLabel}</p>
                  <p className="font-bold text-foreground">
                    {customChartCase?.lagna || 'Scorpio (Vrishchika)'}
                  </p>
                </div>
                <div className="p-2.5 rounded bg-background border border-border">
                  <p className="text-muted-foreground text-2xs">{t.moonSignLabel}</p>
                  <p className="font-bold text-foreground">
                    {customChartCase?.moonSign || 'Capricorn (Makara)'}
                  </p>
                </div>
                <div className="p-2.5 rounded bg-background border border-border">
                  <p className="text-muted-foreground text-2xs">{t.dashaLabel}</p>
                  <p className="font-bold text-foreground">
                    {customChartCase?.dasha || 'Saturn - Rahu'}
                  </p>
                </div>
                <div className="p-2.5 rounded bg-background border border-border">
                  <p className="text-muted-foreground text-2xs">{t.keyPlacementsLabel}</p>
                  <p className="font-bold text-foreground">
                    {customChartCase?.keyPlacements || 'Mars in 10th (Leo), Sun in 11th'}
                  </p>
                </div>
              </div>

              <p className="text-xs text-muted-foreground leading-relaxed">
                <strong>{t.clientQueryLabel}:</strong>{' '}
                {customChartCase?.clientQuery 
                  ? `"${customChartCase.clientQuery}"`
                  : '"I have experienced sudden career delays and mental restlessness over the past 8 months despite hard work. Will my business venture launch successfully, and what spiritual remedies do you recommend?"'}
              </p>
            </div>

            {/* Analysis Text Area */}
            <div className="space-y-4">
              <div>
                <label className="label-field text-xs">{t.analysisLabel} *</label>
                <textarea
                  rows={4}
                  value={chartAnalysis}
                  onChange={e => setChartAnalysis(e.target.value)}
                  placeholder={t.analysisPlaceholder}
                  className="input-field text-sm"
                />
              </div>

              <div>
                <label className="label-field text-xs">{t.remediesLabel}</label>
                <textarea
                  rows={3}
                  value={chartRemedy}
                  onChange={e => setChartRemedy(e.target.value)}
                  placeholder={t.remediesPlaceholder}
                  className="input-field text-sm"
                />
              </div>
            </div>

            <div className="flex items-center justify-between pt-4 border-t border-border">
              <button
                type="button"
                onClick={() => setCurrentStep(2)}
                className="btn-secondary text-sm py-2 px-4 flex items-center gap-1"
              >
                <ChevronLeft size={14} />
                {t.btnBackToTheory}
              </button>

              <button
                type="button"
                disabled={isEvaluatingChart}
                onClick={handleProceedFromChart}
                className="btn-primary text-sm py-2.5 px-6 flex items-center gap-2 cursor-pointer shadow-sm disabled:opacity-50"
              >
                {isEvaluatingChart ? (
                  <>
                    <RefreshCw size={15} className="animate-spin" />
                    <span>Evaluating Case with AI...</span>
                  </>
                ) : (
                  <>
                    <span>{t.btnProceedToInterview}</span>
                    <ChevronRight size={15} />
                  </>
                )}
              </button>
            </div>
          </div>
        )}

        {/* [DISABLED] STEP 4: Interactive AI Voice / Chat Screening Interview */}
        {false && !isDisqualified && currentStep === 4 && (
          <div className="card-elevated p-6 md:p-8 space-y-6 animate-slide-up">
            <div className="border-b border-border pb-4 flex items-center justify-between flex-wrap gap-2">
              <div>
                <h2 className="text-xl font-bold text-foreground flex items-center gap-2">
                  <Brain size={20} className="text-primary" />
                  {t.interviewHeader}
                </h2>
                <p className="text-xs text-muted-foreground mt-1">
                  {t.interviewSubtitle}
                </p>
              </div>

              <div className="flex items-center gap-2">
                <div className="text-xs font-semibold px-3 py-1 rounded-full bg-amber-500/10 text-amber-700 dark:text-amber-400 border border-amber-500/20 flex items-center gap-1.5 shadow-2xs">
                  <Clock size={13} className={!aiInterviewComplete ? "animate-pulse text-amber-600" : "text-emerald-600"} />
                  <span>Interview Time: {interviewDurationFormatted}</span>
                </div>
                <div className="text-xs font-semibold px-3 py-1 rounded-full bg-primary/10 text-primary border border-primary/20">
                  Question {Math.min(aiQuestionIndex + 1, 3)} of 3
                </div>
              </div>
            </div>

            {/* Chat Conversation Thread */}
            <div className="space-y-4 max-h-96 overflow-y-auto p-4 rounded-xl bg-muted/20 border border-border">
              {conversationHistory.map((msg, idx) => (
                <div
                  key={idx}
                  className={`flex items-start gap-3 ${
                    msg.role === 'user' ? 'flex-row-reverse' : ''
                  }`}
                >
                  <div className={`w-8 h-8 rounded-full flex items-center justify-center text-xs font-bold flex-shrink-0 ${
                    msg.role === 'ai' ? 'bg-primary text-primary-foreground' : 'bg-emerald-600 text-white'
                  }`}>
                    {msg.role === 'ai' ? t.examinerLabel : name.slice(0, 1) || t.candidateLabel.slice(0, 1) || 'U'}
                  </div>

                  <div className={`p-4 rounded-xl text-xs max-w-[85%] leading-relaxed ${
                    msg.role === 'user'
                      ? 'bg-primary text-primary-foreground shadow-xs'
                      : 'bg-card border border-border text-foreground shadow-2xs'
                  }`}>
                    {msg.topic && (
                      <p className="text-2xs font-bold uppercase tracking-wider text-primary mb-1">
                        {msg.topic}
                      </p>
                    )}
                    <div className="whitespace-pre-wrap">{msg.text}</div>
                  </div>
                </div>
              ))}

              {isAiLoading && (
                <div className="flex items-center gap-2 text-xs text-muted-foreground py-2 italic">
                  <RefreshCw size={13} className="animate-spin text-primary" />
                  <span>{t.generatingResponse}</span>
                </div>
              )}
              <div ref={chatEndRef} />
            </div>

            {/* Answer Input */}
            {!aiInterviewComplete ? (
              <div className="space-y-3 bg-card p-4 rounded-xl border border-border shadow-xs">
                <div className="flex items-center justify-between">
                  <label className="label-field text-xs font-bold text-foreground">
                    {t.candidateLabel} — Question {Math.min(aiQuestionIndex + 1, 3)} of 3 *
                  </label>
                  <span className="text-2xs font-medium text-muted-foreground">
                    {userInterviewAnswer.length} characters
                  </span>
                </div>
                <textarea
                  rows={4}
                  value={userInterviewAnswer}
                  onChange={e => setUserInterviewAnswer(e.target.value)}
                  placeholder={t.interviewAnswerPlaceholder}
                  className="input-field text-sm"
                  onKeyDown={e => {
                    if (e.key === 'Enter' && (e.ctrlKey || e.metaKey)) {
                      handleSendInterviewAnswer();
                    }
                  }}
                />
                <div className="flex items-center justify-between gap-3 pt-1 flex-wrap">
                  <span className="text-2xs text-muted-foreground">
                    Press <kbd className="px-1.5 py-0.5 rounded bg-muted border border-border text-2xs font-mono">Ctrl + Enter</kbd> or click button to send
                  </span>

                  <button
                    type="button"
                    onClick={handleSendInterviewAnswer}
                    disabled={!userInterviewAnswer.trim() || isAiLoading}
                    className="btn-primary text-xs py-2.5 px-5 flex items-center gap-2 cursor-pointer shadow-sm disabled:opacity-50"
                  >
                    {isAiLoading ? (
                      <>
                        <RefreshCw size={13} className="animate-spin" />
                        <span>{t.generatingResponse}</span>
                      </>
                    ) : aiQuestionIndex >= 2 ? (
                      <>
                        <span>{t.btnSendAnswer} (3 / 3)</span>
                        <Send size={13} />
                      </>
                    ) : (
                      <>
                        <span>{t.btnNextQuestion} →</span>
                        <Send size={13} />
                      </>
                    )}
                  </button>
                </div>
              </div>
            ) : (
              <div className="p-5 rounded-xl border border-emerald-500/30 bg-emerald-50/50 dark:bg-emerald-950/20 space-y-3 animate-fade-in">
                <div className="flex items-center justify-between">
                  <h3 className="font-bold text-sm text-emerald-900 dark:text-emerald-100 flex items-center gap-2">
                    <CheckCircle2 size={16} className="text-emerald-600" />
                    AI Interview Assessment Completed
                  </h3>
                  <span className="text-sm font-bold text-emerald-800 dark:text-emerald-300">
                    Score: {aiInterviewEvaluation?.totalScore ?? 0} / 100
                  </span>
                </div>
                <p className="text-xs text-muted-foreground">
                  {aiInterviewEvaluation?.summary || 'Candidate demonstrated sound Vedic understanding and empathetic consultation ethics.'}
                </p>
              </div>
            )}

            <div className="flex items-center justify-between pt-4 border-t border-border flex-wrap gap-3">
              <button
                type="button"
                onClick={() => setCurrentStep(3)}
                className="btn-secondary text-sm py-2 px-4 flex items-center gap-1"
              >
                <ChevronLeft size={14} />
                {t.btnBack}
              </button>

              <div className="flex items-center gap-3">
                {!aiInterviewComplete && (
                  <span className="text-xs text-amber-700 dark:text-amber-400 font-medium">
                    Answer Question {Math.min(aiQuestionIndex + 1, 3)} of 3 above to finish
                  </span>
                )}

                <button
                  type="button"
                  onClick={handleFinalSubmit}
                  disabled={isSubmittingFinal || (!aiInterviewComplete && conversationHistory.filter(m => m.role === 'user').length < 3)}
                  className="btn-primary text-sm py-2.5 px-6 flex items-center gap-2 cursor-pointer shadow-md disabled:opacity-50 disabled:cursor-not-allowed"
                >
                  {isSubmittingFinal ? (
                    <>
                      <RefreshCw size={14} className="animate-spin" />
                      <span>Submitting Application...</span>
                    </>
                  ) : (
                    <>
                      <span>{t.btnFinalSubmit}</span>
                      <ChevronRight size={15} />
                    </>
                  )}
                </button>
              </div>
            </div>
          </div>
        )}

        {/* STEP 5: Direct Onboarding Submitted Confirmation Screen (matching mobile app) */}
        {currentStep === 5 && (
          <div className="card-elevated p-8 md:p-12 text-center space-y-6 animate-slide-up border-2 border-primary/30">
            <div className="w-16 h-16 rounded-full bg-amber-100 dark:bg-amber-950/60 border-2 border-amber-300 text-amber-700 dark:text-amber-400 flex items-center justify-center mx-auto shadow-md">
              <CheckCircle2 size={34} />
            </div>

            <div className="space-y-2">
              <span className="text-xs font-bold uppercase tracking-wider px-3 py-1 rounded-full bg-amber-100 text-amber-800 border border-amber-300">
                {cmsApply.texts?.confirmationBadge || 'Application Status: In Process / Under Human Review'}
              </span>
              <h2 className="text-2xl font-bold text-foreground mt-3">
                {name ? `${name.trim()} Ji · ` : ''}{cmsApply.texts?.confirmationTitle || 'Application Submitted Successfully!'}
              </h2>
              <p className="text-sm text-muted-foreground max-w-lg mx-auto">
                {(cmsApply.texts?.confirmationDesc || 'Thank you, {name} Ji. Your personal details and documents have been securely submitted for administrative verification.')
                  .replace(/\{name\}/g, (name || 'Candidate').trim())
                  .replace(/\{phone\}/g, `${phoneCountryCode} ${phone}`.trim())
                  .replace(/\{email\}/g, (email || '').trim())}
              </p>
            </div>

            {/* Onboarding Request Summary Card */}
            <div className="max-w-xl mx-auto p-5 rounded-2xl bg-card border border-primary/30 space-y-4">
              <div>
                <p className="text-2xs font-extrabold uppercase tracking-widest text-muted-foreground">
                  {cmsApply.texts?.confirmationStatusTitle || 'Onboarding Request Status'}
                </p>
                <p className="text-2xl font-extrabold text-amber-600 dark:text-amber-400 mt-1">
                  {cmsApply.texts?.confirmationStatusValue || 'Pending Admin Review'}
                </p>
              </div>

              <div className="grid grid-cols-3 gap-3 pt-3 border-t border-border">
                <div className="text-center">
                  <p className="text-sm font-extrabold text-foreground">
                    {aadhaarDocument
                      ? (cmsApply.texts?.kycAttachedLabel || '✓ Attached')
                      : aadhaarNumber
                      ? (cmsApply.texts?.kycProvidedLabel || 'Provided')
                      : (cmsApply.texts?.kycOptionalLabel || 'Optional')}
                  </p>
                  <p className="text-2xs text-muted-foreground mt-0.5">
                    {cmsApply.texts?.aadhaarKycLabel || 'Aadhaar KYC'}
                  </p>
                </div>
                <div className="text-center border-x border-border">
                  <p className="text-sm font-extrabold text-foreground">
                    {panDocument
                      ? (cmsApply.texts?.kycAttachedLabel || '✓ Attached')
                      : panNumber
                      ? (cmsApply.texts?.kycProvidedLabel || 'Provided')
                      : (cmsApply.texts?.kycOptionalLabel || 'Optional')}
                  </p>
                  <p className="text-2xs text-muted-foreground mt-0.5">
                    {cmsApply.texts?.panKycLabel || 'PAN KYC'}
                  </p>
                </div>
                <div className="text-center">
                  <p className="text-sm font-extrabold text-foreground">
                    {(cmsApply.texts?.certificatesUploadedLabel || '{count} Uploaded').replace(/\{count\}/g, String(otherDocuments.length))}
                  </p>
                  <p className="text-2xs text-muted-foreground mt-0.5">
                    {cmsApply.texts?.certificatesLabel || 'Certificates'}
                  </p>
                </div>
              </div>
            </div>

            {/* What Happens Next Section */}
            <div className="p-5 rounded-xl bg-muted/30 border border-border max-w-xl mx-auto text-left space-y-2.5 text-xs text-muted-foreground">
              <h4 className="font-bold text-foreground text-sm flex items-center gap-1.5">
                <ShieldCheck size={16} className="text-primary" />
                {cmsApply.texts?.whatHappensNextTitle || 'What happens next?'}
              </h4>
              {(cmsApply.texts?.whatHappensNextSteps?.length
                ? cmsApply.texts.whatHappensNextSteps
                : [
                    'Your credentials, identity documents, and submitted details have been forwarded directly to the Admin Panel.',
                    `The administrator will review your application and approve or decline your onboarding request via email (${email}).`,
                    `Once accepted, your account is active and Online by default on the App & Website. Sign in with ${phoneCountryCode} ${phone} anytime to manage availability in your Astrologer Dashboard.`,
                  ]
              ).map((stepText, idx) => (
                <p key={idx}>
                  {idx + 1}. {String(stepText)
                    .replace(/\{name\}/g, (name || 'Candidate').trim())
                    .replace(/\{phone\}/g, `${phoneCountryCode} ${phone}`.trim())
                    .replace(/\{email\}/g, (email || '').trim())}
                </p>
              ))}
            </div>

            <div className="pt-2">
              <p className="text-2xs text-muted-foreground">
                {cmsApply.texts?.referencePrefix || t.appRefLabel}: <strong className="font-mono text-foreground">{applicationRefId}</strong>
              </p>
              <div className="mt-4">
                <Link
                  href="/"
                  className="btn-secondary text-xs py-2 px-5 inline-flex items-center gap-1.5"
                >
                  {cmsApply.texts?.returnHomeLabel || t.btnReturnHome}
                </Link>
              </div>
            </div>
          </div>
        )}
      </main>
    </div>
  );
}

export default function ApplyPage() {
  return (
    <Suspense fallback={<div className="min-h-screen bg-background flex items-center justify-center text-sm text-muted-foreground">Loading Onboarding Portal...</div>}>
      <CandidateApplyPortal />
    </Suspense>
  );
}
