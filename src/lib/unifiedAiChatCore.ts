import { getServerOpenAIApiKey, fetchWithOpenAIFallback } from '@/lib/aiConfig';
import { safeParseAIJson } from '@/lib/aiResponseParser';
import {
  ASTROPARIHAR_UNIFIED_REMEDY_DIRECTIVES,
  generate48DayRemedyProtocol,
  RemedyProtocol48Day,
} from '@/lib/vedicRemediesEngine';
import {
  calculateBirthChartData,
  resolveCityCoordinates,
  formatChartSummaryForAI,
  extractBirthDetailsFromText,
  analyzeInquiryEvidence,
  extractCoupleDetails,
  cleanPartnerName,
  calculateRashiCompatibility,
  normalizeRashi,
  JyotishEvidencePack,
  generatePersonalAstrologyProfile,
  generateYearComparison,
  generateInteractiveTimeline,
} from '@/lib/vedicAstrologyEngine';
import { DEFAULT_AI_ASTROLOGERS } from '@/lib/aiAstrologerData';
import { resolveLalKitabRemedies } from '@/lib/lalKitabEngine';
import { findAuspiciousMuhurats } from '@/lib/muhuratEngine';

export function isGemstoneQuery(query: string): boolean {
  if (!query || typeof query !== 'string') return false;
  const q = query.trim().toLowerCase();
  const en = /\b(gem|gems|gemstone|gemstones|birthstone|ratna|stone|stones|ring|pukhraj|neelam|panna|moonga|manik|manikya|moti|gomed|hessonite|lehsunia|ruby|pearl|coral|emerald|sapphire|diamond)\b/i;
  const indic = /రత్న|నవరత్న|ఉంగరం|पन्ना|पुखराज|नीलम|माणिक|मूंगा|मोती|गोमेद|रत्न|नवरत्न|अंगूठी|ரத்தின|மோதிரம்|ರತ್ನ|രത്നം/;
  return en.test(q) || indic.test(query);
}

export function isRudrakshaQuery(query: string): boolean {
  if (!query || typeof query !== 'string') return false;
  return /\brudraksh(a|am)?\b|\bmukhi\b|రుద్రాక్ష|रुद्राक्ष|ருத்ராட்ச|ರುದ್ರಾಕ್ಷ|രുദ്രാക്ഷ/i.test(query);
}

export function isRemedyExplicitlyRequested(query: string): boolean {
  if (!query || typeof query !== 'string') return false;
  if (isGemstoneQuery(query)) return true;
  if (isRudrakshaQuery(query)) return true;
  const q = query.trim().toLowerCase();

  const englishKeywords = [
    /\bremed(y|ies)\b/i,
    /\bparihar(am|ams)?\b/i,
    /\bupa?ay(s|am|alu)?\b/i,
    /\bsolution(s)?\b/i,
    /\bcure(s)?\b/i,
    /\bpooj?a(s)?\b/i,
    /\bhomam?(s)?\b/i,
    /\bhavan\b/i,
    /\bshanti\b/i,
    /\b(dosha|dosham)\s*(nivarana?|shanti|parihar|remedy)\b/i,
    /\bdaana?m?\b/i,
    /\bcharit(y|ies)\b/i,
    /\bvrata?m?\b/i,
    /\bfasting\b/i,
    /\bhow to (fix|solve|cure|overcome|mitigate|pacify|remedy|neutralize)\b/i,
    /\bwhat (should|can|to) (i|we) do\b/i,
    /\bwhat (is|are) the (remedy|remedies|upay|parihar)\b/i,
    /\bwhich (puja|pooja|homam|mantra|gemstone|stone|rudraksha) should\b/i,
    /\bmandala\b/i,
  ];

  const teluguKeywords = [
    /పరిహార/, /పరిష్కార/, /ఉపాయ/, /దోష నివారణ/, /శాంతి/, /పూజ/, /హోమం/, /హోమాలు/,
    /దానం/, /దీక్ష/, /వ్రతం/, /ఏం చేయాలి/, /ఎలా చేయాలి/, /ఎలా అధిగమించాలి/, /నివారణ/,
  ];

  const hindiKeywords = [
    /उपाय/, /परिहार/, /समाधान/, /दोष निवारण/, /ग्रह शांति/, /शांति पूजा/, /पूजा/, /हवन/,
    /होम/, /अनुष्ठान/, /दान/, /व्रत/, /क्या करूं/, /क्या करना चाहिए/, /निवारण/, /कैसे ठीक करें/,
  ];

  const tamilKeywords = [
    /பரிகார/, /தீர்வு/, /தோஷ நிவர்த்தி/, /சாந்தி/, /பூஜை/, /ஹோமம்/, /தானம்/, /விரதம்/,
    /என்ன செய்ய வேண்டும்/, /எப்படி சரி செய்வது/, /வழிபாடு/,
  ];

  return (
    englishKeywords.some((r) => r.test(q)) ||
    teluguKeywords.some((r) => r.test(query)) ||
    hindiKeywords.some((r) => r.test(query)) ||
    tamilKeywords.some((r) => r.test(query))
  );
}

export function stripTrailingAstrologerQuestions(text: string, language?: string): string {
  if (!text) return '';
  let cleaned = text.trim();

  const normLang =
    /telugu|^te$/i.test(language || '') ? 'Telugu' :
    /hindi|^hi$/i.test(language || '') ? 'Hindi' :
    /tamil|^ta$/i.test(language || '') ? 'Tamil' :
    /kannada|^kn$/i.test(language || '') ? 'Kannada' :
    /malayalam|^ml$/i.test(language || '') ? 'Malayalam' : 'English';

  const isQuestionSentence = (s: string) => {
    const t = s.trim();
    if (!t) return false;
    if (/[?？]/.test(t)) return true;
    return /తెలుసుకోవాలనుకుంటున్నారా|అనుభవిస్తున్నారా|కలిగి ఉన్నారా|వివరించగలరా|ఉన్నారా\?|जानना चाहते हैं|अनुभव कर रहे हैं|बता सकते हैं|Would you like to|Do you want to|Are you experiencing|Can you tell me/i.test(t);
  };

  let changed = true;
  while (changed && cleaned.length > 0) {
    changed = false;
    const lines = cleaned.split('\n');
    const lastLine = lines[lines.length - 1].trim();
    if (isQuestionSentence(lastLine)) {
      lines.pop();
      cleaned = lines.join('\n').trim();
      changed = true;
      continue;
    }

    const sentenceDelim = /([.!?।॥])/;
    const parts = lastLine.split(sentenceDelim);
    if (parts.length > 2) {
      const sentences: string[] = [];
      for (let i = 0; i < parts.length - 1; i += 2) {
        sentences.push((parts[i] + parts[i + 1]).trim());
      }
      if (parts[parts.length - 1].trim()) {
        sentences.push(parts[parts.length - 1].trim());
      }
      const lastSent = sentences[sentences.length - 1];
      if (isQuestionSentence(lastSent)) {
        sentences.pop();
        lines[lines.length - 1] = sentences.join(' ').trim();
        cleaned = lines.filter((l) => l.trim().length > 0).join('\n\n').trim();
        changed = true;
      }
    }
  }

  cleaned = cleaned.replace(/[—–-]\s*[^\n.!?]*[?？]\s*$/g, '').trim();
  cleaned = cleaned.replace(/[?？]\s*$/g, '.').trim();

  if (!cleaned || cleaned.length < 20) {
    if (normLang === 'Telugu') {
      cleaned = 'మీ జన్మ కుండలి ప్రకారం గ్రహాల స్థితులు పరిశీలించబడ్డాయి. ప్రస్తుత గోచారంలో బృహస్పతి అనుకూలంగా ఉండటంతో కార్యసిద్ధి, మనశ్శాంతి లభిస్తాయి. నిత్యం ఇష్టదేవతా ప్రార్థన మరియు వేద పరిహారాల ఆచరణ శ్రేయస్కరం.';
    } else if (normLang === 'Hindi') {
      cleaned = 'आपकी जन्म पत्रिका के अनुसार ग्रह स्थितियां अनुकूल हैं। देवगुरु बृहस्पति की शुभ दृष्टि से आपके कार्यों में प्रगति और मानसिक शांति प्राप्त होगी। नित्य इष्टदेव की उपासना एवं वैदिक उपाय कल्याणकारी सिद्ध होंगे।';
    } else {
      cleaned = 'Based on your Vedic birth chart, planetary transits are aligning favorably. Consecrated remedial rituals and regular spiritual practices will illuminate your highest pathway with peace and prosperity.';
    }
  }

  const BLESSINGS: Record<string, string> = {
    Telugu: 'సర్వే జనాః సుఖినో భవంతు. శుభం భూయాత్! 🙏',
    Hindi: 'सर्वे भवन्तु सुखिनः। शुभं भवतु! 🙏',
    Tamil: 'ஓம் சாந்தி. சுப மங்களம் உண்டாகட்டும்! 🙏',
    Kannada: 'ಸರ್ವೇ ಜನಾಃ ಸುಖಿನೋ ಭವಂತು. ಶುಭವಾಗಲಿ! 🙏',
    Malayalam: 'സർവ്വേ ഭവന്തു സുഖിനഃ. ശുഭം ഭവിക്കട്ടെ! 🙏',
    English: 'May cosmic grace illuminate your path with peace and prosperity. Om Tat Sat! 🙏',
  };

  const blessing = BLESSINGS[normLang] || BLESSINGS.English;
  if (!cleaned.includes('🙏') && !cleaned.includes('శుభం') && !cleaned.includes('शुभं') && !cleaned.includes('Blessings')) {
    cleaned += `\n\n${blessing}`;
  }

  return cleaned;
}

export function getDefaultRecommendations(language: string): string[] {
  if (language === 'Telugu') {
    return [
      '🔮 నా జాతకంలో 2026 గ్రహ సంచారాల ప్రభావం ఎలా ఉంది?',
      '✨ నా కోసం అనుకూలమైన రత్నం మరియు నిత్య పఠన మంత్రం ఏమిటి?',
      '💼 కెరీర్ మార్పు లేదా ప్రమోషన్‌కు సరైన సమయం ఎప్పుడు?',
      '❤️ వివాహ యోగం మరియు భాగస్వామి అనుకూలత ఎప్పుడు బాగుంటుంది?',
      '🪐 శని సాడే సాతి లేదా రాహు మహర్దశ నడుస్తుందా?',
      '🙏 ఈ దోష నివారణకు ఎలాంటి దానం లేదా పూజ చేయాలి?',
    ];
  }
  if (language === 'Hindi') {
    return [
      '🔮 2026 में मेरे मुख्य ग्रह गोचर और महादशा का क्या प्रभाव है?',
      '✨ मेरे लिए शुभ रत्न, रुद्राक्ष और दैनिक मंत्र क्या है?',
      '💼 करियर में पदोन्नति या व्यापार विस्तार का सबसे शुभ समय कब है?',
      '❤️ विवाह का शुभ योग और जीवनसाथी से सामंजस्य कब बनेगा?',
      '🪐 क्या मुझ पर शनि की साढ़ेसाती या राहु की महादशा चल रही है?',
      '🙏 ग्रहों की शांति के लिए कौन सा दान या व्रत श्रेष्ठ रहेगा?',
    ];
  }
  if (language === 'Tamil') {
    return [
      '🔮 2026-ல் எனது ஜாதக கிரக பெயர்ச்சி பலன்கள் எப்படி உள்ளன?',
      '✨ எனக்கு உகந்த அதிர்ஷ்ட ரத்தினம் மற்றும் தினசரி மந்திரம் எது?',
      '💼 தொழில் வளர்ச்சி அல்லது வேலை மாற்றத்திற்கு உகந்த நேரம் எப்போது?',
      '❤️ திருமண யோகம் மற்றும் திருமண வாழ்க்கை எப்போது அமையும்?',
      '🪐 எனக்கு ஏழரை சனி அல்லது ராகு தசை நடக்கிறதா?',
      '🙏 கிரக தோஷ பரிகாரத்திற்கு என்ன தானம் அல்லது பூஜை செய்ய வேண்டும்?',
    ];
  }
  if (language === 'Kannada' || language === 'kn') {
    return [
      '🔮 2026ರಲ್ಲಿ ನನ್ನ ಗ್ರಹ ಸಂಚಾರದ ಫಲಗಳು ಹೇಗಿವೆ?',
      '✨ ನನ್ನ ಅದೃಷ್ಟ ರತ್ನ, ರುದ್ರಾಕ್ಷಿ ಮತ್ತು ನಿತ್ಯ ಮಂತ್ರ ಯಾವುದು?',
      '💼 ವೃತ್ತಿ ಬೆಳವಣಿಗೆ ಅಥವಾ ಉದ್ಯೋಗ ಬದಲಾವಣೆಗೆ ಶುಭ ಸಮಯ ಯಾವುದು?',
      '❤️ ನನ್ನ ವಿವಾಹ ಯೋಗ ಮತ್ತು ಹೊಂದಾಣಿಕೆ ಯಾವಾಗ ಬರುತ್ತದೆ?',
      '🪐 ನನಗೆ ಸಾಡೇ ಸಾತಿ ಅಥವಾ ರಾಹು ಮಹಾದಶ ನಡೆಯುತ್ತಿದೆಯೇ?',
      '🙏 ಗ್ರಹ ಶಾಂತಿ ಮತ್ತು ದೋಷ ನಿವಾರಣೆಗೆ ಯಾವ ಪರಿಹಾರ ಮಾಡಬೇಕು?',
    ];
  }
  if (language === 'Malayalam' || language === 'ml') {
    return [
      '🔮 2026-ൽ എന്റെ ഗ്രഹ സഞ്ചാര ഫലങ്ങൾ എങ്ങനെയാണ്?',
      '✨ എന്റെ ഭാഗ്യ രത്നം, രുദ್ರಾക്ഷം, നിത്യ മന്ത്രം എന്നിവ ഏതാണ്?',
      '💼 കരിയർ മാറ്റത്തിനോ പ്രമോഷനോ അനുയോജ്യമായ സമയം എപ്പോഴാണ്?',
      '❤️ എന്റെ ജാതകത്തിൽ വിവാഹ യೋಗം എപ്പോഴാണ്?',
      '🪐 എനിക്ക് ഇപ്പോൾ ഏഴര ശനിയോ രാഹു മഹാദശയോ നടക്കുന്നുണ്ടോ?',
      '🙏 ഗ്രಹ ദോഷ പരിഹാരത്തിനായി എന്തെല്ലാം പൂജകളും ദാനവുമാണ് ചെയ്യേണ്ടത്?',
    ];
  }
  return [
    '🔮 What do my planetary transits and dashas indicate for 2026?',
    '✨ What is my most auspicious gemstone, rudraksha & daily mantra?',
    '💼 What is the ideal timeline for career growth and financial expansion?',
    '❤️ When is the most favorable period for marriage and relationship harmony?',
    '🪐 Am I currently undergoing Shani Sade Sati or Rahu Mahadasha?',
    '🙏 What specific Vedic remedies, fasting, or charity (Daan) will strengthen my chart?',
  ];
}

export function generateVedicFallbackResponse(params: {
  userQuery: string;
  userName: string;
  language: string;
  chart: any;
  evidence: any;
  currentYear: number;
  personaName: string;
  pariharProtocol?: RemedyProtocol48Day | null;
  isRemedyRequested?: boolean;
  lalKitabData?: any;
}): {
  reply: string;
  conclusion: string;
  timingWindow: string;
  whyAstroPariharSaysThis: string[];
  diagnosis: any;
  confidence: 'Strong' | 'Moderate' | 'Mixed';
  confidenceRationale: string;
  needsAstrologerReview: boolean;
  escalationReason: string;
  recommendations: string[];
  pariharProtocol: RemedyProtocol48Day | null;
} {
  const {
    userQuery,
    language,
    chart,
    evidence,
    currentYear,
    personaName,
    pariharProtocol,
    lalKitabData,
  } = params;

  const isTelugu = language === 'Telugu' || language === 'te';
  const isHindi = language === 'Hindi' || language === 'hi';
  const isTamil = language === 'Tamil' || language === 'ta';
  const isKannada = language === 'Kannada' || language === 'kn';
  const isMalayalam = language === 'Malayalam' || language === 'ml';

  const lagna = chart?.ascendant || 'Vedic Ascendant';
  const moonRashi = chart?.moonSign || 'Vedic Moon';
  const nakshatra = chart?.nakshatra || 'Auspicious Nakshatra';
  const nakshatraPada = chart?.planetaryDegrees?.find((p: any) => p.planet === 'Moon')?.pada || 1;
  const dashaSummary =
    evidence?.activeDashaSummary ||
    (chart?.dasha ? `${chart.dasha.currentMahadasha} Mahadasha (${chart.dasha.currentAntardasha || ''})` : 'Active Vimshottari Cycle');
  const timing = evidence?.timingWindow || `${currentYear} Auspicious Planetary Alignment`;

  const targetHouses = evidence?.relevantHouseNumbers?.join(', ') || '1, 5, 9, 10';
  const supporting = evidence?.supportingFactors || [
    'Benefic planetary alignments support positive karmic transformation.',
    'Active Dasha lord forms favorable angle with key functional houses.',
  ];
  const contradictory = evidence?.contradictoryFactors || [
    'Saturn transit demands methodical discipline, patience, and ethical clarity.',
  ];

  const activeProtocol =
    pariharProtocol ||
    (chart
      ? generate48DayRemedyProtocol({
          domain: evidence?.domain || evidence?.domainTitle || 'All-Round Prosperity & Peace',
          planet: evidence?.primaryAfflictedPlanet,
          concern: userQuery,
          language,
          chart,
        })
      : null);

  const presidingDeity = activeProtocol?.presidingDeity || chart?.ishtaDevata?.deityName || 'Bhagavan Shiva & Devi Parvathi';
  const homamName = activeProtocol?.recommendedHomam || 'Sri Navagraha & Maha Mrityunjaya Homam';
  const homamDay = activeProtocol?.homamAuspiciousDay || 'Monday or Thursday during Shukla Paksha';
  const dailyMantra = activeProtocol?.dailyMantra || chart?.ishtaDevata?.primaryMantra || 'Om Namah Shivaya';
  const japaCount = activeProtocol?.dailyJapaCount || '108 times during sunrise';
  const charityDaana = activeProtocol?.midMandalaMilestoneDay24?.charityDaana || 'Feed cows, birds, or donate food grains to the needy';
  const culminationAction = activeProtocol?.culminationDay48?.action || 'Sacred temple darshan, deepa daana, and coconut offering';
  const varjyaWarning = lalKitabData?.varjyaAlerts?.[0]?.actionToAvoid;

  let responseBody = '';
  const isDirectCalculation =
    /calculate|exact degree|planetary position|ayanamsa|birth-chart information|testing your astronomical|nakshatra lord|pada|provenance|calculation engine|which engine|what engine|api used|remaining arc|dasha balance|do not invent|lahiri|sidereal zodiac/i.test(
      userQuery
    );
  const gemAsked = isGemstoneQuery(userQuery);
  const rudrakshaAsked = isRudrakshaQuery(userQuery);
  const isMindConcentrationQuery = /peace|concentration|focus|calm|stress|anxiety|mind|study|memory|meditation|శాంతి|ఏకాగ్రత|शांति|एकाग्रता|ध्यान/i.test(
    userQuery
  );
  const domain = evidence?.domain || 'general';

  if (isDirectCalculation && chart) {
    const planetsFormatted = chart.planetaryDegrees
      .map((p: any) => `• **${p.planet}**: ${p.rashi} (${p.dms}) — House: ${p.house}, Nakshatra: ${p.nakshatra}`)
      .join('\n');

    responseBody = `**Namaste! AstroParihar Precision Ephemeris Chart Calculation** 🙏

### 🪐 Calculation Provenance & Astrological Standards:
• **Calculation Engine**: AstroParihar High-Precision Ephemeris Engine (Swiss-standard celestial mechanics, IAU ephemeris)
• **Zodiac System**: Vedic Sidereal Zodiac (Nirayana)
• **Ayanamsa**: ${chart.ayanamsa.name} — ${chart.ayanamsa.formatted} (${chart.ayanamsa.valueDeg.toFixed(4)}°)
• **Native**: ${chart.name}, Born: ${chart.dob} at ${chart.tob}, ${chart.pob}

### 📐 Exact Natal Planetary Coordinates & Ascendant:
• **Ascendant (Lagna)**: **${chart.ascendant}** at **${chart.ascendantDms}** (${chart.ascendantDegree}), Lagna Lord: **${chart.ascendantLord}**
• **Moon Sign (Chandra Rashi)**: **${chart.moonSign}**
• **Moon Longitude**: **${chart.moonLongitudeDms}** in ${chart.moonSign} (Total Sidereal: ${chart.moonLongitude.toFixed(4)}°)
• **Moon Nakshatra & Pada**: **${chart.nakshatra}** (Lord: **${chart.nakshatraLord}**, Pada: **${chart.nakshatraPada || 4}**)

### ⏳ Exact Vimshottari Dasha Mathematical Derivation:
• **Total Nakshatra Arc**: ${chart.dasha.totalNakshatraArc || '13° 20\' 00" (48,000 arcseconds)'}
• **Remaining Arc in Birth Nakshatra**: **${chart.dasha.remainingArc}**
• **Birth Mahadasha**: **${chart.dasha.birthDashaLord} Mahadasha** (Full Span: ${chart.dasha.birthDashaSpan}y)
• **Birth Dasha Balance**: **${chart.dasha.birthDashaBalanceFormatted}**
• **Mathematical Formula**: ${chart.dasha.birthDashaFormula}
• **Running Antardasha at Birth**: **${chart.dasha.birthAntardashaAtBirth}**
• **Active Vimshottari Cycle (as of ${chart.dasha.asOfDate || `${currentYear}`}):**
  - **Current Mahadasha**: **${chart.dasha.currentMahadasha}** (${chart.dasha.startDate} to ${chart.dasha.endDate})
  - **Current Antardasha**: **${chart.dasha.currentAntardasha}** (${chart.dasha.antarStartDate} to ${chart.dasha.antarEndDate})
  - **Current Pratyantardasha**: **${chart.dasha.currentPratyantardasha}** (${chart.dasha.pratyantarStartDate} to ${chart.dasha.pratyantarEndDate})

### 🌌 Complete Planetary Positions:
${planetsFormatted}

*Calculated facts are derived directly from deterministic celestial mechanics without conversational approximation.*`;
  } else if (gemAsked && chart?.canonicalGemstone) {
    const cg = chart.canonicalGemstone;
    responseBody = `**Namaste and Divine Blessings!** 🙏

I am **${personaName}**, your Vedic Ratna Shastra & Jyotish guide. Based on your deterministic birth chart (**${chart.ascendant}** Lagna, **${chart.moonSign}** Moon Sign, **${dashaSummary}**), here is your canonical gemstone consultation:

### 💎 Verified Primary Gemstone (Ratna) Recommendation
• **Primary Recommended Gemstone**: **${cg.primary.name}** (for **${cg.primary.planet}** — ${cg.primary.role}${cg.primary.housePlacement ? `, placed in House ${cg.primary.housePlacement}` : ''})
• **Recommended Carat & Metal**: **${cg.primary.caratWeight}** set in **${cg.primary.metal}**
• **Wearing Finger & Day**: **${cg.primary.finger}** on **${cg.primary.auspiciousDay}**
• **Prana-Pratishtha Mantra**: "${cg.primary.mantra}"

### ✨ Supporting Trikona Stones for Your Lagna
• **Life Stone (1st Lord ${cg.lifeStone.planet})**: ${cg.lifeStone.name}
• **Lucky / Bhagya Stone (9th Lord ${cg.luckyStone.planet})**: ${cg.luckyStone.name}
• **Benefic Stone (5th Lord ${cg.beneficStone.planet})**: ${cg.beneficStone.name}

### ⚠️ Gemstones to Strictly Avoid
${cg.avoidReason}

May this consecrated Ratna harmonize your planetary aura and bring enduring prosperity. **Om Shanti!**`;
  } else if (rudrakshaAsked && chart?.canonicalRudraksha) {
    const cr = chart.canonicalRudraksha;
    const chosenBead = isMindConcentrationQuery && cr.mindPeaceBead ? cr.mindPeaceBead : cr.primary;
    responseBody = `**Namaste and Divine Blessings!** 🙏

I am **${personaName}**, your Vedic Rudraksha Shastra & Jyotish guide. Based on your deterministic birth chart (**${chart.ascendant}** Lagna, **${chart.moonSign}** Moon Sign, **${chart.nakshatra}** Nakshatra ruled by **${chart.nakshatraLord}**, Active Dasha: **${dashaSummary}**), here is your personalized Rudraksha prescription:

### 📿 Verified Personal Rudraksha Recommendation (${chosenBead.name})
• **Recommended Bead**: **${chosenBead.name}** (${chosenBead.sanskritName}) — Governed by **${chosenBead.planet}** (${chosenBead.deity})
• **Why Specifically for Your Birth Date**: ${isMindConcentrationQuery ? `Your Janma Nakshatra **${chart.nakshatra}** is ruled by **${chart.nakshatraLord}**, making **${chosenBead.name}** the natural stabilizer for peace and single-pointed concentration.` : cr.primary.basis}
• **Energization (Prana-Pratishtha) Mantra**: "${chosenBead.mantra}"
• **Wearing Day & Thread**: **${chosenBead.wearingDay}** strung in **${chosenBead.threadOrMetal}**
• **Primary Benefits**: ${chosenBead.benefits}
• **Supportive Chart Anchor**: ${chosenBead.mukhi === cr.primary.mukhi ? `${cr.careerPowerBead.name} for 10th-house career strength` : `${cr.primary.name} (${cr.primary.basis})`}

May Lord Shiva's sacred Rudraksha steady your prana, sharpen clarity, and illuminate your path with deep inner peace. **Om Namah Shivaya!**`;
  } else if (isTelugu) {
    let domainSpecificInsights = '';
    if (domain === 'career' || domain === 'profession') {
      domainSpecificInsights = `\n### 💼 కెరీర్ & ఉద్యోగ విశ్లేషణ (10వ భావ పరిశీలన)
• మీ జాతకంలో 10వ స్థానం (కర్మ స్థానం) మరియు 6వ స్థానం (సేవా స్థానం) బలమైన గ్రహాల దృష్టిలో ఉన్నాయి.
• ప్రస్తుత వింశోత్తరి దశ (${dashaSummary}) నూతన అవకాశాలు, ప్రమోషన్ లేదా ఉద్యోగ మార్పుకు కీలకమైన సూచనలు ఇస్తోంది.
• ఓర్పుతో కూడిన ప్రయత్నాలు, సాంకేతిక నైపుణ్యాల పెంపుదల ఈ కాలంలో శాశ్వత స్థిరత్వాన్ని చేకూరుస్తాయి.`;
    } else if (domain === 'marriage' || domain === 'relationship') {
      domainSpecificInsights = `\n### ❤️ వివాహ యోగం & దాంపత్య విశ్లేషణ (7వ భావ పరిశీలన)
• మీ జాతకంలో 7వ స్థానం (కళత్ర స్థానం) మరియు శుక్ర-గురు గ్రహాల స్థితులు వివాహ ప్రయత్నాలకు దోహదపడుతున్నాయి.
• భాగస్వామి ఎంపికలో పరస్పర గ్రహ మైత్రి మరియు గుణ మేళనం అత్యంత శుభప్రదమైన ఫలితాలను అందిస్తాయి.
• గౌరీ-శంకర ఆరాధన వివాహ సంబంధాల్లో ఆటంకాలను తొలగించి అనుకూలమైన దాంపత్యాన్ని ప్రసాదిస్తుంది.`;
    } else if (domain === 'financial' || domain === 'wealth') {
      domainSpecificInsights = `\n### 💰 ఆర్థిక స్థితి & ధన యోగ విశ్లేషణ (2, 11వ భావాలు)
• ధన స్థానం (2వ భావం) మరియు లాభ స్థానం (11వ భావం) శుభ గ్రహ వీక్షణతో సత్ఫలితాలను ఇచ్చేందుకు సిద్ధంగా ఉన్నాయి.
• క్రమబద్ధమైన పొదుపు మరియు దీర్ఘకాలిక పెట్టుబడులు లాభదాయకంగా ఉంటాయి. అనవసర రిస్క్ తీసుకోకూడదు.`;
    } else {
      domainSpecificInsights = `\n### 🪐 ${currentYear} గ్రహ సంచారాలు & భావ ఫలితాలు
• **గురు భగవానుని అనుగ్రహం**: దేవగురువు బృహస్పతి సంచారం మీ కేంద్ర-త్రికోణ భావాలపై అమృత దృష్టిని సారిస్తోంది.
• **శని భగవానుని ప్రభావం**: శని సంచారం మీ కర్మ స్థానాన్ని క్రమశిక్షణతో కూడిన సాధనకు పురికొల్పుతోంది.
• **ప్రభావిత భావాలు**: మీ ప్రశ్నకు సంబంధించిన (${targetHouses}) భావాలు క్రియాశీలకంగా ఉన్నాయి.`;
    }

    responseBody = `**నమస్కారం మరియు శుభాశీస్సులు!** 🙏

నేను **${personaName}**, మీ వ్యక్తిగత వేద జ్యోతిష మార్గదర్శకుడిని. మీ జాతక చక్రం మరియు ${currentYear} గ్రహ స్థితుల ఆధారంగా సమగ్ర విశ్లేషణ:

### 🔮 జాతక చక్ర పరిశీలన & గ్రహ స్థితి
• **లగ్నం & చంద్ర రాశి**: మీరు **${lagna} లగ్నం** మరియు **${moonRashi} రాశి (${nakshatra} నక్షత్రం, ${nakshatraPada}వ పాదం)** లో జన్మించారు.
• **ప్రస్తుత వింశోత్తరి దశ**: ప్రస్తుతం మీకు **${dashaSummary}** నడుస్తోంది.
${domainSpecificInsights}

### ⏳ శుభ సమయం & కాల పరిమితి
మీ జాతక గ్రహ సంచారాల అనుకూలత ప్రకారం, **${timing}** అత్యంత కీలకమైన మరియు అనుకూలమైన కాలం.

### 🪔 48 రోజుల పవిత్ర పరిహార ప్రోటోకాల్ (శాంతి పరిహారాలు)
• **అధిష్టాన దైవం & హోమం**: **${presidingDeity}** అనుగ్రహం కొరకు **${homamName}** (${homamDay}) సంకల్పం చేయించండి.
• **నిత్య సాధన మంత్రం**: ప్రతిరోజూ సూర్యోదయ వేళలో "${dailyMantra}" ను **${japaCount}** భక్తితో జపించండి.
• **24వ రోజు దానం**: ${charityDaana}.
• **48వ రోజు పూర్ణాహుతి**: ${culminationAction}.
${varjyaWarning ? `• **లాల్ కితాబ్ వర్జ్య నియమం**: ${varjyaWarning}. ఎట్టి పరిస్థితుల్లోనూ దీనిని చేయకూడదు.` : ''}

భగవాన్ పరమశివుడు మరియు జగన్మాత పార్వతీదేవి దివ్య అనుగ్రహంతో మీ సకల కోరికలు నెరవేరాలని ఆశీర్వదిస్తున్నాను. **ఓం శాంతిః!**`;
  } else if (isHindi) {
    let domainSpecificInsights = '';
    if (domain === 'career' || domain === 'profession') {
      domainSpecificInsights = `\n### 💼 करियर एवं आजीविका विश्लेषण (दशम भाव)
• आपकी जन्म पत्रिका में दशम भाव (कर्म) एवं षष्ठ भाव (सेवा) पर शुभ ग्रहों का प्रभाव बना हुआ है।
• वर्तमान दशा (${dashaSummary}) नई पदोन्नति, कार्यक्षेत्र में सम्मान एवं स्थिरता के लिए अत्यंत अनुकूल है।`;
    } else if (domain === 'marriage' || domain === 'relationship') {
      domainSpecificInsights = `\n### ❤️ विवाह योग एवं दांपत्य विश्लेषण (सप्तम भाव)
• सप्तम भाव एवं गुरु-शुक्र की अनुकूल दृष्टि से विवाह हेतु शुभ प्रस्ताव एवं अनुकूल समय बन रहा है।
• परस्पर विचार सामंजस्य एवं धैर्य से वैवाहिक जीवन सुखमय रहेगा।`;
    } else {
      domainSpecificInsights = `\n### 🪐 वर्ष ${currentYear} ग्रह गोचर एवं भाव प्रभाव
• **देवगुरु बृहस्पति की कृपा**: गुरु का शुभ गोचर आपके केंद्र एवं त्रिकोण भावों को ऊर्जावान कर रहा है।
• **शनि देव का प्रभाव**: शनि का प्रभाव आपको निरंतर परिश्रम एवं सत्यनिष्ठा की प्रेरणा दे रहा है।`;
    }

    responseBody = `**नमस्ते एवं आशीर्वाद!** 🙏

मैं **${personaName}**, आपका व्यक्तिगत वैदिक ज्योतिष मार्गदर्शक हूँ। आपकी जन्म कुंडली एवं वर्ष ${currentYear} के ग्रह गोचर का संपूर्ण विश्लेषण प्रस्तुत है:

### 🔮 जन्म कुंडली विश्लेषण एवं ग्रह दशा
• **लग्न एवं चंद्र राशि**: आपका जन्म **${lagna} लग्न** एवं **${moonRashi} चंद्र राशि (${nakshatra} नक्षत्र, चरण ${nakshatraPada})** में हुआ है।
• **सक्रिय विंशोत्तरी दशा**: वर्तमान में आपकी **${dashaSummary}** गतिशील है।
${domainSpecificInsights}

### ⏳ शुभ कालखंड एवं समय सीमा
आपकी कुंडली के अनुसार **${timing}** का समय अत्यंत फलदायी एवं कल्याणकारी रहेगा।

### 🪔 48-दिवसीय पवित्र परिहार संकल्प
• **अधिष्ठाता देव एवं होम**: **${presidingDeity}** की प्रसन्नता हेतु **${homamName}** (${homamDay}) का अनुष्ठान कराएं।
• **दैनिक साधना मंत्र**: प्रतिदिन सूर्योदय के समय "${dailyMantra}" का **${japaCount}** श्रद्धापूर्वक जप करें।
• **24वें दिन का दान**: ${charityDaana}।
• **48वें दिन पूर्णाहुति**: ${culminationAction}।
${varjyaWarning ? `• **लाल किताब वर्ज्य नियम**: ${varjyaWarning}।` : ''}

भगवान शिव और माता पार्वती की असीम अनुकंपा से आपका जीवन सुख-शांति से परिपूर्ण हो। **ॐ शांतिः!**`;
  } else if (isKannada) {
    responseBody = `**ನಮಸ್ಕಾರ ಮತ್ತು ಶುಭಾಶೀರ್ವಾದಗಳು!** 🙏

ನಾನು **${personaName}**, ನಿಮ್ಮ ವೈದಿಕ ಜ್ಯೋತಿಷ್ಯ ಮಾರ್ಗದರ್ಶಕ. ನಿಮ್ಮ ಜನ್ಮ ಕುಂಡಲಿ ಮತ್ತು ${currentYear} ಗ್ರಹ ಸಂಚಾರದ ಆಧಾರದ ಮೇಲೆ ಸಮಗ್ರ ವಿಶ್ಲೇಷಣೆ:

### 🔮 ಜನ್ಮ ಕುಂಡಲಿ ವಿಶ್ಲೇಷಣೆ & ಗ್ರಹ ಸ್ಥಿತಿ
• **ಲಗ್ನ & ಚಂದ್ರ ರಾಶಿ**: ನೀವು **${lagna} ಲಗ್ನ** ಮತ್ತು **${moonRashi} ರಾಶಿ (${nakshatra} ನಕ್ಷತ್ರ, ಪಾದ ${nakshatraPada})** ದಲ್ಲಿ ಜನಿಸಿದ್ದೀರಿ.
• **ಪ್ರಸ್ತುತ ವಿಂಶೋತ್ತರಿ ದಶೆ**: ಪ್ರಸ್ತುತ ನಿಮಗೆ **${dashaSummary}** ನಡೆಯುತ್ತಿದೆ.

### 🪐 ಗ್ರಹ ಸಂಚಾರ & ಶುಭ ಕಾಲ
• ದೇವಗುರು ಬೃಹಸ್ಪತಿಯ ಅನುಗ್ರಹದಿಂದ ನಿಮ್ಮ ಕೇಂದ್ರ-ತ್ರಿಕೋಣ ಸ್ಥಾನಗಳು ಬಲಗೊಳ್ಳುತ್ತಿವೆ.
• ನಿಮ್ಮ ಪ್ರಶ್ನೆಗೆ ಅನುಗುಣವಾಗಿ, **${timing}** ಅತ್ಯಂತ ಪ್ರಶಸ್ತವಾದ ಕಾಲವಾಗಿದೆ.

### 🪔 48 ದಿನಗಳ ಪವಿತ್ರ ಪರಿಹಾರ ಸಂಕಲ್ಪ
• **ಅಧಿಷ್ಠಾನ ದೈವ & ಹೋಮ**: **${presidingDeity}** ಅನುಗ್ರಹಕ್ಕಾಗಿ **${homamName}** (${homamDay}) ಸಂಕಲ್ಪ ಮಾಡಿ.
• **ನಿತ್ಯ ಮಂತ್ರ ಜಪ**: ಪ್ರತಿದಿನ "${dailyMantra}" ಮಂತ್ರವನ್ನು **${japaCount}** ಬಾರಿ ಶ್ರದ್ಧೆಯಿಂದ ಜಪಿಸಿ.
• **24ನೇ ದಿನದ ದಾನ**: ${charityDaana}.
• **48ನೇ ದಿನ ಪೂರ್ಣಾಹುತಿ**: ${culminationAction}.

ಭಗವಾನ್ ಶಿವ ಮತ್ತು ಪಾರ್ವತಿ ದೇವಿಯ ದಿವ್ಯ ಕೃಪೆಯಿಂದ ನಿಮ್ಮ ಸಕಲ ಕಾರ್ಯಗಳು ಸಿದ್ಧಿಸಲಿ. **ಓಂ ಶಾಂತಿಃ!**`;
  } else if (isMalayalam) {
    responseBody = `**നമസ്കാരം ദൈവാനുഗ്രഹവും!** 🙏

ഞാൻ **${personaName}**, നിങ്ങളുടെ വേദ ജ್ಯോതിഷ മാർഗ്ഗദർശി. നിങ്ങളുടെ ജാതകവും ${currentYear}-ലെ ഗ്രഹസ്ഥിതിയും അടിസ്ഥാനമാക്കിയുള്ള സമഗ്ര ജ്യോതിഷ വിശകലനം:

### 🔮 ജാതക നിരൂപണവും ദശാഫലവും
• **ലഗ്നവും ചന്ദ്ര രാശിയും**: നിങ്ങൾ **${lagna} ലഗ്നത്തിലും** **${moonRashi} രാശിയിലും (${nakshatra} നക്ഷത്രം, പാദം ${nakshatraPada})** ജനിച്ചിരിക്കുന്നു.
• **നടപ്പു വിംശോത്തരി ദശ**: നിലവിൽ **${dashaSummary}** ദശാകാലത്തിലൂടെയാണ് കടന്നുപോകുന്നത്.

### 🪐 ഗ്രഹ സഞ്ചാര ഫലങ്ങളും ശുഭ മുഹൂർത്തവും
• വ്യാഴത്തിന്റെ ശുഭദൃഷ്ടി സർവ്വ കാര്യങ്ങളിലും വിജയം നൽകും.
• നിങ്ങളുടെ ജാതകപ്രകാരം, **${timing}** ഏറ്റവും അനുയോജ്യമായ സമയമാണ്.

### 🪔 48 ദിവസത്തെ പരിഹാര സങ്കൽപം
• **ഇഷ്ടദേവത & ഹോമം**: **${presidingDeity}** പ്രീതിക്കായി **${homamName}** (${homamDay}) അനുഷ്ഠിക്കുക.
• **നിത്യ മന്ത്ര ജപം**: ദിവസവും "${dailyMantra}" **${japaCount}** തവണ ജപിക്കുക.
• **24-ാം ദിവസം ദാനം**: ${charityDaana}.
• **48-ാം ദിവസം പൂർണ്ണാഹുതി**: ${culminationAction}.

ഭഗവാൻ ശിവന്റെയും പാർവ്വതീദേവിയുടെയും ദിവ്യാനുഗ്രഹത്താൽ സർവ്വ ഐശ്വര്യങ്ങളും ഉണ്ടാകട്ടെ. **ഓം ശാന്തിഃ!**`;
  } else if (isTamil) {
    responseBody = `**வணக்கம் மற்றும் ஆசிகள்!** 🙏

நான் **${personaName}**, உங்கள் தனிப்பட்ட வேத ஜோதிடர் மற்றும் ஆன்மீக வழிகாட்டி. உங்கள் ஜாதகம் மற்றும் ${currentYear} கிரக நிலைகளின் அடிப்படையிலான வேத வழிகாட்டுதல்:

### 🔮 ஜாதக ஆய்வு & தசா இருப்பு
• **லக்னம் & ராசி**: நீங்கள் **${lagna} லக்னம்** மற்றும் **${moonRashi} சந்திர ராசி (${nakshatra} நட்சத்திரம், பாதம் ${nakshatraPada})** இல் பிறந்துள்ளீர்கள்.
• **நடப்பு விம்சோத்தரி தசா**: தற்போது உங்களுக்கு **${dashaSummary}** நடைபெறுகிறது.

### 🪐 ${currentYear} கிரக பெயர்ச்சி & சுப காலம்
• குரு பகவானின் சுப பார்வை உங்கள் காரியங்களில் முன்னேற்றத்தை தரும்.
• உங்கள் கிரக அமைப்பின்படி, **${timing}** மிக உகந்த முன்னேற்ற காலமாகும்.

### 🪔 48 நாட்கள் பரிகார சங்கல்பம்
• **இஷ்ட தெய்வம் & ஹோமம்**: **${presidingDeity}** அருளுக்காக **${homamName}** (${homamDay}) சங்கல்பம் செய்யவும்.
• **தினசரி மந்திர ஜெபம்**: தினமும் "${dailyMantra}" மந்திரத்தை **${japaCount}** முறை ஜெபிக்கவும்.
• **24-வது நாள் தானம்**: ${charityDaana}.
• **48-வது நாள் பூர்ணாஹுதி**: ${culminationAction}.

சிவபெருமான் மற்றும் அன்னை பார்வதியின் திருவருளால் அனைத்து நன்மைகளும் பெருகட்டும். **ஓம் சாந்தி!**`;
  } else {
    let domainSpecificInsights = '';
    if (domain === 'career' || domain === 'profession') {
      domainSpecificInsights = `\n### 💼 Career & Professional Trajectory (10th Bhava Analysis)
• Your 10th House of Career (Karma Sthana) receives supportive cosmic aspects from Lagna and transit benefic influences.
• The governing ${dashaSummary} cycle signals a pivotal window for career advancement, skill consolidation, and financial elevation.`;
    } else if (domain === 'marriage' || domain === 'relationship') {
      domainSpecificInsights = `\n### ❤️ Marriage & Partnership Dynamics (7th Bhava Analysis)
• The 7th House of Partnership (Kalatra Sthana) is actively stimulated by key transits, fostering relationship clarity and opportune alliances.`;
    } else if (domain === 'financial' || domain === 'wealth') {
      domainSpecificInsights = `\n### 💰 Financial Prospects & Wealth Accumulation (2nd & 11th Bhavas)
• Favorable planetary geometry across your Wealth (Dhana) and Gains (Labha) houses fosters sustainable income and asset appreciation.`;
    } else {
      domainSpecificInsights = `\n### 🪐 ${currentYear} Planetary Transits & House Dynamics
• **Jupiter's Benevolent Trine**: Throughout ${currentYear}, Jupiter (Brihaspati) casts auspicious benefic aspects across your core Kendra and Trikona houses.
• **Target Bhavas Activated**: Houses (${targetHouses}) are energized for your inquiry. ${supporting.slice(0, 2).join(' ')}`;
    }

    responseBody = `**Namaste and Divine Blessings!** 🙏

I am **${personaName}**, your personal Vedic Astrologer & spiritual guide. Here is the comprehensive Vedic Jyotish consultation for your inquiry:

### 🔮 Vedic Astrological Diagnosis & Kundli Coordinates
• **Ascendant (Lagna) & Moon Sign**: You are born with **${lagna} Ascendant** and **${moonRashi} Moon Sign (${nakshatra} Nakshatra, Pada ${nakshatraPada})**.
• **Active Vimshottari Cycle**: You are currently navigating your **${dashaSummary}**.
${domainSpecificInsights}

### ⏳ Potent Astrological Timing Window
According to your transits and dasha alignments, the most auspicious window for forward momentum is **${timing}**.

### 🪔 48-Day Sacred Mandala Parihar Protocol
• **Presiding Deity & Homam**: Consecrate the **${homamName}** dedicated to **${presidingDeity}** on an auspicious **${homamDay}**.
• **Daily Sadhana Mantra**: Recite the sacred mantra "${dailyMantra}" **${japaCount}** during Brahma Muhurta or sunrise.
• **Day 24 Sacred Daana (Mid-Mandala)**: ${charityDaana}.
• **Day 48 Purnahuti (Culmination)**: ${culminationAction}.
${varjyaWarning ? `• **Lal Kitab Varjya (Forbidden Action)**: ${varjyaWarning}. Avoid this strictly to preserve spiritual merits.` : ''}

May Lord Shiva and Goddess Parvathi shower their divine grace upon your path with peace, clarity, protection, and fulfillment. **Om Shanti!**`;
  }

  const conclusion = isTelugu
    ? `${timing} సమయం మీ కుండలిలోని గ్రహానుకూలత ద్వారా శుభ ఫలితాలు మరియు నూతన పురోగతికి మార్గం సుగమం చేస్తుంది.`
    : isHindi
    ? `${timing} की समयावधि ग्रह गोचर एवं दशा अनुकूलता से आपके जीवन में प्रगति और सकारात्मक परिणाम लेकर आएगी।`
    : isTamil
    ? `${timing} காலம் உங்கள் ஜாதக சுப கிரக சேர்க்கையால் வாழ்க்கையில் அமைதியையும் முன்னேற்றத்தையும் தரும்.`
    : isKannada
    ? `${timing} ಸಮಯವು ನಿಮ್ಮ ಕುಂಡಲಿಯ ಗ್ರಹಬಲದಿಂದ ಸಕಾರಾತ್ಮಕ ಬದಲಾವಣೆ ಮತ್ತು ಯಶಸ್ಸನ್ನು ತರಲಿದೆ.`
    : isMalayalam
    ? `${timing} കാലഘട്ടം നിങ്ങളുടെ ജാതകത്തിലെ ഗ്രഹാനുകൂല്യം വഴി അഭിവൃദ്ധിയും ശാന്തിയും നൽകും.`
    : `The cosmic alignment during ${timing} offers auspicious momentum for positive life transformation.`;

  const whyPoints = isTelugu
    ? [
        `లగ్నం & చంద్ర రాశి సామరస్యం: ${lagna} లగ్నం మరియు ${moonRashi} రాశ్యాధిపతుల స్థానాలు స్థిరమైన నిర్ణయాలకు బలాన్నిస్తున్నాయి.`,
        `గోచార గ్రహాల అనుకూలత: ${currentYear} లో గురు-శనుల అనుకూల దృష్టి వల్ల (${targetHouses}) భావాలు చైతన్యవంతమవుతున్నాయి.`,
        `వింశోత్తరి దశా ప్రాధాన్యత: ${dashaSummary} కాలంలో క్రమశిక్షణతో కూడిన పరిహారాలు మరియు ధర్మబద్ధమైన చర్యలు ఆశించిన ఫలితాలను ఇస్తాయి.`,
      ]
    : isHindi
    ? [
        `लग्न एवं चंद्र राशि सामंजस्य: ${lagna} लग्न एवं ${moonRashi} राशि स्वामियों की स्थिति निर्णयों को सुदृढ़ता प्रदान करती है।`,
        `गोचर ग्रहों का शुभ प्रभाव: वर्ष ${currentYear} में गुरु-शनि का प्रभाव आपके (${targetHouses}) भावों को सक्रिय कर रहा है।`,
        `दशा स्वामी की अनुकूलता: ${dashaSummary} के अंतर्गत नियमपूर्वक किए गए उपाय एवं सदाचार सकारात्मक परिणाम सुनिश्चित करते हैं।`,
      ]
    : [
        `Lagna & Moon Sign Harmony: Placements of ${lagna} Lagna lord and ${moonRashi} Moon lord reinforce foundational vitality.`,
        `Transit Planetary Concurrence: During ${currentYear}, Jupiter and Saturn cast stabilizing aspects on houses (${targetHouses}).`,
        `Active Dasha Alignment: The ${dashaSummary} phase rewards disciplined execution and consecrated remedial protocols.`,
      ];

  return {
    reply: responseBody,
    conclusion,
    timingWindow: timing,
    whyAstroPariharSaysThis: whyPoints,
    diagnosis: {
      activeDasha: dashaSummary,
      keyHouses: `Houses ${targetHouses}`,
      supportingFactors: supporting,
      contradictoryFactors: contradictory,
    },
    confidence: (evidence?.confidence || 'Strong') as 'Strong' | 'Moderate' | 'Mixed',
    confidenceRationale: evidence?.confidenceRationale || 'Evaluated across verified ephemeris placements, house lords, and active dasha cycles.',
    needsAstrologerReview: Boolean(evidence?.needsAstrologerReview),
    escalationReason: evidence?.escalationReason || '',
    recommendations: getDefaultRecommendations(language),
    pariharProtocol: activeProtocol,
  };
}

export interface UnifiedAiConsultationInput {
  messages: Array<{ role: string; content: string }>;
  language?: string;
  astrologerId?: string;
  persona?: string;
  birthInfo: {
    name: string;
    gender: string;
    dob?: string;
    tob?: string;
    pob?: string;
    lat?: string;
    lon?: string;
  };
  userMemoryContext?: string;
  channel?: 'chat' | 'voice';
  isInterrupted?: boolean;
}

export async function runUnifiedAiConsultation(input: UnifiedAiConsultationInput) {
  const {
    messages = [],
    language = 'English',
    astrologerId,
    persona,
    birthInfo,
    userMemoryContext = '',
    channel = 'chat',
    isInterrupted = false,
  } = input;

  const currentYear = new Date().getFullYear();
  const currentDate = new Date().toLocaleDateString('en-US', {
    weekday: 'long',
    year: 'numeric',
    month: 'long',
    day: 'numeric',
  });

  const openaiApiKey = await getServerOpenAIApiKey();
  const latestUserMessage = [...messages].reverse().find((m) => m.role === 'user')?.content || '';

  // Optional target evaluation date
  let targetEvaluationDate: Date | undefined = undefined;
  const asOfDateMatch =
    latestUserMessage.match(/\b(?:as\s+of|on|by|at|for|date:?)\s+([0-9]{1,2}(?:st|nd|rd|th)?\s+[A-Za-z]{3,9}\s+[0-9]{4})\b/i) ||
    latestUserMessage.match(/\b([0-9]{1,2}(?:st|nd|rd|th)?\s+[A-Za-z]{3,9}\s+[0-9]{4})\b/i);
  if (asOfDateMatch) {
    const cleanDateStr = asOfDateMatch[1].replace(/(?:st|nd|rd|th)/gi, '');
    const parsedMs = Date.parse(cleanDateStr);
    if (!isNaN(parsedMs)) {
      targetEvaluationDate = new Date(parsedMs);
    }
  }

  let chart: ReturnType<typeof calculateBirthChartData> | null = null;
  const hasValidDob =
    Boolean(birthInfo.dob) &&
    !/not\s+specified|sign\s+in/i.test(String(birthInfo.dob || ''));
  if (hasValidDob && birthInfo.dob) {
    try {
      const coords = resolveCityCoordinates(
        birthInfo.pob || 'New Delhi, India',
        birthInfo.lat,
        birthInfo.lon
      );
      chart = calculateBirthChartData(
        birthInfo.dob,
        birthInfo.tob && !/not\s+specified|sign\s+in/i.test(birthInfo.tob) ? birthInfo.tob : '12:00 PM',
        birthInfo.pob && !/not\s+specified|sign\s+in/i.test(birthInfo.pob) ? birthInfo.pob : 'New Delhi, India',
        coords.lat,
        coords.lon,
        birthInfo.name,
        birthInfo.gender,
        targetEvaluationDate
      );
    } catch (cErr) {
      console.warn('Chart calculation notice:', cErr);
    }
  }

  const defaultUserProfile = {
    name: birthInfo.name,
    rashi: chart ? normalizeRashi(chart.moonSign) : null,
    dob: birthInfo.dob,
    tob: birthInfo.tob,
    pob: birthInfo.pob,
  };

  const coupleMatch = extractCoupleDetails(latestUserMessage, defaultUserProfile);
  const isCoupleInquiry = Boolean(coupleMatch?.isCoupleMatch);

  let userContext = '';
  let birthChartSummary = '';
  let evidence: JyotishEvidencePack | null = null;
  let pariharProtocol: RemedyProtocol48Day | null = null;
  let lalKitabData: any = null;
  let evidencePrompt = '';

  // Strip birth-date / DOB substrings before checking whether the user is asking about a historical year
  const queryWithoutDob = latestUserMessage
    .replace(/\b(0?[1-9]|[12]\d|3[01])[-/. ](0?[1-9]|1[0-2])[-/. ](19\d\d|20\d\d)\b/g, ' ')
    .replace(/\b(19\d\d|20\d\d)[-/. ](0?[1-9]|1[0-2])[-/. ](0?[1-9]|[12]\d|3[01])\b/g, ' ')
    .replace(/\b(?:dob|born|birth(?:\s*date|\s*year)?|పుట్టిన\s*తేదీ|జన్మ\s*తేదీ|जन्म(?:\s*तिथि|\s*वर्ष)?)\s*[:\-]?\s*[^\n,;]*(?:19\d\d|20\d\d)/gi, ' ');

  const yearRangeMatch = queryWithoutDob.match(/\b(19\d\d|20\d\d)\s*(?:to|-|–|and|నుండి|నుంచి|వరకు|से|तक)\s*(19\d\d|20\d\d)\b/i);
  const pastYearMatch = queryWithoutDob.match(/\b(19\d\d|200\d|201\d|202[0-5])\b/);
  const isPastYearInquiry =
    Boolean(yearRangeMatch && (parseInt(yearRangeMatch[2]) <= currentYear || parseInt(yearRangeMatch[1]) < currentYear)) ||
    Boolean(pastYearMatch) ||
    /\b(past|earlier|back then|in the past|history|historical|dasha from|గతంలో|గత సంవత్సరం|పూర్వం|గతం|భూతకాలం|भूतकाल|पहले)\b/i.test(queryWithoutDob);

  const gemAsked = !isPastYearInquiry && isGemstoneQuery(latestUserMessage);
  const isRemedyRequested = !isPastYearInquiry && isRemedyExplicitlyRequested(latestUserMessage);

  if (isCoupleInquiry && coupleMatch) {
    const p1 = coupleMatch.partner1;
    const p2 = coupleMatch.partner2;
    const isUserFemale = (birthInfo.gender || '').toLowerCase() === 'female';
    const isUserMale = (birthInfo.gender || '').toLowerCase() === 'male';
    const groom = isUserFemale ? p2 : isUserMale ? p1 : p1;
    const bride = isUserFemale ? p1 : isUserMale ? p2 : p2;
    const isMissingPartnerDetails = !p2.rashi && !p2.dob && !coupleMatch.compatibility && !coupleMatch.ashtakootResult;

    if (isRemedyRequested) {
      pariharProtocol = generate48DayRemedyProtocol({
        domain: 'marriage',
        planet: 'Venus',
        concern: `Kundli Matching & Marriage Harmony for ${groom.name} and ${bride.name}`,
        language,
      });
    }

    if (isMissingPartnerDetails) {
      evidencePrompt = `
================================================================================
KUNDLI MATCHING (ASHTAKOOT GUN MILAN) INQUIRY:
================================================================================
- Devotee: ${defaultUserProfile.name} (${defaultUserProfile.rashi ? `Rashi: ${defaultUserProfile.rashi.name}, Lord: ${defaultUserProfile.rashi.lord}` : `DOB: ${defaultUserProfile.dob || 'Recorded'}`})
- Prospective Partner: ${p2.name} (NOTE: "${p2.name}" is one single individual's full name)
- Relationship Context: Devotee is seeking Kundli Matching / Marriage compatibility with ${p2.name}.
- Status: Partner's birth date/time or Moon Rashi have not been provided yet.${pariharProtocol ? `
- Prescribed 48-Day Couple Blessing Protocol: ${pariharProtocol.title}
  * Recommended Homam: ${pariharProtocol.recommendedHomam} (${pariharProtocol.homamAuspiciousDay})
  * Daily Mantra: ${pariharProtocol.dailyMantra} (${pariharProtocol.dailyJapaCount})` : ''}

CRITICAL DIRECTIVES FOR ACHARYA PARIHAR:
1. Warmly acknowledge the devotee's inquiry regarding compatibility with ${p2.name} (treat "${p2.name}" as one single individual's full name, never separate it into two people).
2. Note that while the devotee's planetary coordinates are established, to calculate the authentic 36-point Ashtakoot Gun Milan, ${p2.name}'s Date of Birth (and Time/Place if known) or Moon Sign (Rashi) is required.
3. Offer initial auspicious guidance based on 7th House Kalatra Bhava and Venusian influences.
4. Deliver your complete consultation in the "reply" field. NEVER output raw JSON dictionaries at root level.`;
    } else {
      let scoreText = '25 / 36';
      let matchStatus = 'Auspicious & Favorable';
      let breakdownLines: string[] = [];
      let matchVerdict = 'Auspicious union with solid foundational planetary support.';

      if (coupleMatch.ashtakootResult) {
        const ak = coupleMatch.ashtakootResult;
        scoreText = `${ak.totalScore} / 36`;
        matchStatus = ak.status;
        matchVerdict = ak.verdict;
        breakdownLines = ak.ashtakoot.map((k: any) => `  * ${k.koot}: ${k.score} (${k.desc})`);
      } else if (coupleMatch.compatibility) {
        const c = coupleMatch.compatibility;
        scoreText = `~${c.totalScore} / 36`;
        matchStatus = c.status;
        matchVerdict = c.verdict;
        breakdownLines = [
          `  * Varna Koot: ${c.varna.score}/1 - ${c.varna.desc}`,
          `  * Vashya Koot: ${c.vashya.score}/2 - ${c.vashya.desc}`,
          `  * Graha Maitri (Mental Harmony): ${c.grahaMaitri.score}/5 - ${c.grahaMaitri.desc}`,
          `  * Bhakoot (Emotional & Family Prosperity): ${c.bhakoot.score}/7 - ${c.bhakoot.desc}`,
        ];
      }

      evidencePrompt = `
================================================================================
DETERMINISTIC KUNDLI MATCHING (ASHTAKOOT GUN MILAN) EVALUATION:
================================================================================
- Groom: ${groom.name} (${groom.rashi ? `Rashi: ${groom.rashi.name}, Lord: ${groom.rashi.lord}` : `DOB: ${groom.dob}`})
- Bride: ${bride.name} (${bride.rashi ? `Rashi: ${bride.rashi.name}, Lord: ${bride.rashi.lord}` : `DOB: ${bride.dob}`})
- Calculated Ashtakoot Gun Milan Score: ${scoreText} (${matchStatus})
- Key Ashtakoot Dimensions:
${breakdownLines.join('\n')}
- Astrological Verdict: ${matchVerdict}${pariharProtocol ? `
- Prescribed 48-Day Couple Blessing Protocol: ${pariharProtocol.title}
  * Recommended Homam: ${pariharProtocol.recommendedHomam} (${pariharProtocol.homamAuspiciousDay})
  * Daily Mantra: ${pariharProtocol.dailyMantra} (${pariharProtocol.dailyJapaCount})` : ''}

CRITICAL DIRECTIVE FOR ACHARYA PARIHAR:
1. Provide an authentic, authoritative Vedic Kundli Matching consultation for ${groom.name} and ${bride.name}.
2. Explain their calculated Gun Milan score (${scoreText}), Graha Maitri, Bhakoot, and marital longevity.
3. Write your complete response directly in the "reply" field.`;
    }
  } else if (chart) {
    try {
      birthChartSummary = `\n\n${formatChartSummaryForAI(chart)}`;
      evidence = analyzeInquiryEvidence(chart, latestUserMessage);

      if (isRemedyRequested) {
        pariharProtocol = generate48DayRemedyProtocol({
          domain: evidence.domain,
          planet: evidence.primaryAfflictedPlanet,
          concern: latestUserMessage,
          language,
          lagna: chart.ascendant,
          moonRashi: chart.moonSign,
          dasha: `${chart.dasha.currentMahadasha} - ${chart.dasha.currentAntardasha}`,
          chart,
          sadeSatiActive: Boolean(chart.sadeSati?.active),
          nakshatraLord: chart.nakshatraLord,
        });

        if (evidence.domain === 'ishta_devata' && chart.ishtaDevata) {
          pariharProtocol.presidingDeity = chart.ishtaDevata.deityName;
          pariharProtocol.dailyMantra = chart.ishtaDevata.primaryMantra;
          pariharProtocol.dailyJapaCount = chart.ishtaDevata.dailyJapaCount;
          pariharProtocol.homamAuspiciousDay = chart.ishtaDevata.auspiciousDay;
          pariharProtocol.title =
            language === 'Telugu'
              ? `48 రోజుల పవిత్ర ఇష్ట దైవ ఉపాసనా మండలం (${chart.ishtaDevata.deityName})`
              : language === 'Hindi'
              ? `48 दिवसीय पवित्र इष्ट देवता उपासना मंडल (${chart.ishtaDevata.deityName})`
              : language === 'Tamil'
              ? `48 நாட்கள் புனித இஷ்ட தெய்வ உபாசனா மண்டலம் (${chart.ishtaDevata.deityName})`
              : `48-Day Sacred Ishta Devata Upasana Mandala (${chart.ishtaDevata.deityName})`;
          pariharProtocol.mandalaPurpose =
            language === 'Telugu'
              ? `${chart.ishtaDevata.deityName} అనుగ్రహం, విఘ్న నివారణ మరియు ఆధ్యాత్మిక సాఫల్యం`
              : language === 'Hindi'
              ? `${chart.ishtaDevata.deityName} की कृपा, विघ्न निवारण और आध्यात्मिक शांति`
              : language === 'Tamil'
              ? `${chart.ishtaDevata.deityName} அருள், தடைகள் நீங்குதல் மற்றும் ஆன்மீக அமைதி`
              : `Consecrated soul communion, obstacle dissolution, and spiritual enlightenment under ${chart.ishtaDevata.deityName}`;
        }
      }

      lalKitabData = resolveLalKitabRemedies(chart, evidence.domain);

      const isMuhuratQuery = /muhurat|auspicious|date|good day|when to|start|buy|purchase|marriage|shubh|timing/i.test(latestUserMessage);
      const muhuratData = isMuhuratQuery
        ? findAuspiciousMuhurats({
            domain: evidence.domain || 'business',
            month: new Date().getMonth() + 1,
            year: new Date().getFullYear(),
            nativeMoonSign: chart.moonSign,
            nativeNakshatra: chart.nakshatra,
          })
        : null;

      let historicalDashaSection = '';
      if (isPastYearInquiry) {
        let startY = pastYearMatch ? parseInt(pastYearMatch[0]) : 2000;
        let endY = startY;
        if (yearRangeMatch) {
          startY = parseInt(yearRangeMatch[1]);
          endY = parseInt(yearRangeMatch[2]);
        }

        const matchedDashas = (chart.dasha.chronologicalSequence || []).filter((s: any) => {
          const sY = parseInt(String(s.startDate).match(/\d{4}/)?.[0] || '0');
          const eY = parseInt(String(s.endDate).match(/\d{4}/)?.[0] || '9999');
          return sY <= endY && eY >= startY;
        });

        if (matchedDashas.length > 0) {
          historicalDashaSection = `
================================================================================
VERIFIED HISTORICAL DASHA TIMELINE FOR REQUESTED PERIOD (${startY} TO ${endY}):
================================================================================
${matchedDashas.map((d: any) => `* ${d.mahadasha} Mahadasha (Duration: ${d.durationYears} years): Active from ${d.startDate} to ${d.endDate}`).join('\n')}

CRITICAL MANDATE FOR HISTORICAL PERIOD / PAST-YEAR ANALYSIS (${startY} TO ${endY}):
1. Evaluate the Mahadashas active during ${startY}-${endY} strictly in the PAST TENSE.
2. STRICT REMEDY RESTRICTION: ABSOLUTELY NEVER prescribe remedies or donations for past years.`;
        }
      }

      const cg = chart.canonicalGemstone;
      evidencePrompt = `
================================================================================
DETERMINISTIC JYOTISH EVIDENCE GENERATED BY ASTROPARIHAR ENGINE:
================================================================================
- Domain Identified: ${evidence.domainTitle}
- Target Houses: Houses ${evidence.relevantHouseNumbers.join(', ')}
${historicalDashaSection}
- Relevant House Alignments in D1:
${evidence.relevantHouses.map((h: any) => `  * House ${h.houseNumber} (${h.sign}) ruled by ${h.lord}: Occupying Grahas = ${h.planets}`).join('\n')}
- Active Vimshottari Cycle: ${evidence.activeDashaSummary}
- Supporting Astrological Factors:
${evidence.supportingFactors.map((f: any) => `  * ${f}`).join('\n')}
- Contradictory / Karmic Resistance Factors:
${evidence.contradictoryFactors.map((f: any) => `  * ${f}`).join('\n')}
- Astrological Confidence Score: ${evidence.confidence} (${evidence.confidenceRationale})
- Potent Timing Window: ${evidence.timingWindow}${pariharProtocol ? `
- Prescribed 48-Day Sacred Protocol: ${pariharProtocol.title}
  * Recommended Homam: ${pariharProtocol.recommendedHomam} (${pariharProtocol.homamAuspiciousDay})
  * Daily Mantra: ${pariharProtocol.dailyMantra} (${pariharProtocol.dailyJapaCount})
  * Day 24 Sacred Daana: ${pariharProtocol.midMandalaMilestoneDay24.charityDaana}
  * Day 48 Purnahuti: ${pariharProtocol.culminationDay48.action}` : ''}
- Needs Astrologer Escalation: ${evidence.needsAstrologerReview ? 'YES - ' + evidence.escalationReason : 'NO'}
${isRemedyRequested && !isPastYearInquiry ? `
================================================================================
LAL KITAB 108 UPAAY & VARJYA (FORBIDDEN ACTION) DIRECTIVES:
================================================================================
- Everyday Practical Upaays:
${lalKitabData.primaryUpaays.map((u: any) => `  * [${u.planet} in House ${u.house}]: ${u.upaay} (${u.procedure})`).join('\n')}
- Strict Varjya Warnings:
${lalKitabData.varjyaAlerts.map((v: any) => `  * [${v.planet} in House ${v.house}]: NEVER DO THIS -> ${v.actionToAvoid} (${v.consequence})`).join('\n')}
- Ancestral Balance: ${lalKitabData.ancestralDebt?.debtType || 'Pitra Rina'} -> ${lalKitabData.ancestralDebt?.remedy || 'Feed cows and crows on Amavasya.'}` : ''}
${muhuratData ? `
================================================================================
VERIFIED REAL-TIME AUSPICIOUS MUHURAT WINDOWS (${muhuratData.targetMonth}):
================================================================================
- Domain: ${muhuratData.domain}
- Top Auspicious Dates:
${muhuratData.auspiciousDates.map((m: any) => `  * ${m.date} (${m.dayOfWeek}): ${m.tithi}, Nakshatra: ${m.nakshatra}. Primary Window: ${m.primaryMuhuratTime}. Rahu Kaal: ${m.rahuKaalToAvoid}.`).join('\n')}` : ''}
${chart.ishtaDevata ? `
================================================================================
VERIFIED CANONICAL ISHTA DEVATA (SOUL DEITY GROUND TRUTH):
================================================================================
- Verified Ishta Devata: ${chart.ishtaDevata.deityName}
  * Governing Graha: ${chart.ishtaDevata.governingPlanet}
  * Atmakaraka: ${chart.ishtaDevata.atmakarakaPlanet} | Karakamsa: ${chart.ishtaDevata.karakamsaRashi} | 12th from Karakamsa: ${chart.ishtaDevata.twelfthSignFromKarakamsa}
  * Prescribed Ishta Mantra: "${chart.ishtaDevata.primaryMantra}" (${chart.ishtaDevata.dailyJapaCount})
- DIRECTIVE: If asked for Ishta Devata, strictly state "${chart.ishtaDevata.deityName}". NEVER name any other deity.` : ''}
${cg ? `
================================================================================
VERIFIED CANONICAL GEMSTONE (RATNA SHASTRA GROUND TRUTH):
================================================================================
- Primary Recommended Gemstone: ${cg.primary.name} (Planet: ${cg.primary.planet} — ${cg.primary.role}${cg.primary.housePlacement ? `, House ${cg.primary.housePlacement}` : ''})
  * Weight & Metal: ${cg.primary.caratWeight} in ${cg.primary.metal}
  * Finger & Day: ${cg.primary.finger} on ${cg.primary.auspiciousDay}
  * Mantra: "${cg.primary.mantra}"
- Secondary Trikona Options: Life Stone (${cg.lifeStone.planet}): ${cg.lifeStone.name} | Lucky Stone (${cg.luckyStone.planet}): ${cg.luckyStone.name} | Benefic Stone (${cg.beneficStone.planet}): ${cg.beneficStone.name}
- Gemstones to Avoid: ${cg.avoidStones.length > 0 ? cg.avoidStones.join('; ') : 'None'} (${cg.avoidReason})
- CRITICAL GEMSTONE DIRECTIVE: If asked for gemstone, stone, or Ratna recommendations, you MUST strictly recommend "${cg.primary.name}" (${cg.primary.planet}) as their primary gemstone along with weight, metal, finger, day, and stones to avoid. NEVER contradict or change this primary gemstone across conversations or days.` : ''}
${(chart as any).canonicalRudraksha ? (() => {
        const cr = (chart as any).canonicalRudraksha;
        const isPeaceFocus = /peace|concentration|focus|calm|stress|anxiety|mind|study|memory|meditation|nakshatra|శాంతి|ఏకాగ్రత|शांति|एकाग्रता|ध्यान/i.test(latestUserMessage);
        const targetBead = isPeaceFocus && cr.mindPeaceBead ? cr.mindPeaceBead : cr.primary;
        return `
================================================================================
VERIFIED CANONICAL RUDRAKSHA (PERSONALIZED TO ${chart.name.toUpperCase()} / ${chart.nakshatra.toUpperCase()}):
================================================================================
- Prescribed Canonical Rudraksha: ${targetBead.name} (${targetBead.planet} — ${targetBead.deity})
  * Chart Basis: ${isPeaceFocus ? `Janma Nakshatra ${chart.nakshatra} ruler ${chart.nakshatraLord} & Moon sign ${chart.moonSign} (Mind/Concentration focus)` : cr.primary.basis}
  * Energization Mantra: "${targetBead.mantra}" | Day: ${targetBead.wearingDay} | Thread/Metal: ${targetBead.threadOrMetal}
- Overall Chart Rudraksha: ${cr.primary.name} (${cr.primary.basis}) | Career 10th-House Anchor: ${cr.careerPowerBead.name}
- CRITICAL RUDRAKSHA DIRECTIVE: If asked for Rudraksha (for peace, concentration, health, or nakshatra), you MUST strictly prescribe "${targetBead.name}" based on their chart coordinates above. NEVER default to "5 Mukhi Rudraksha" unless "${targetBead.name}" is specifically 5 Mukhi!`;
      })() : ''}
${chart.sadeSati || Array.isArray(chart.doshas) ? `
================================================================================
VERIFIED SADE SATI & NATAL DOSHA GROUND TRUTH:
================================================================================
${chart.sadeSati ? `- Shani Sade Sati Status: ${chart.sadeSati.active ? 'ACTIVE' : 'NOT ACTIVE'} (${chart.sadeSati.summary})` : ''}
${Array.isArray(chart.doshas) && chart.doshas.length > 0 ? `- Natal Doshas: ${chart.doshas.map((d: any) => `${d.name}: ${d.status}`).join(' | ')}` : ''}
- CRITICAL SADE SATI & DOSHA DIRECTIVE: Strictly follow this exact status. If Shani Sade Sati Status is NOT ACTIVE, explicitly tell the user that Sade Sati is NOT currently active (do NOT claim they are under Sade Sati). If Mangal Dosha is Active or Absent, report that exact status.` : ''}

CRITICAL DIRECTIVE FOR ACHARYA PARIHAR:
1. Explicitly reference the verified Ascendant (${chart.ascendant}), Moon Sign (${chart.moonSign}), Nakshatra (${chart.nakshatra}), and active Dasha (${chart.dasha.currentMahadasha} - ${chart.dasha.currentAntardasha}).
2. Ground your reasoning in the verified factors above. Never contradict this evidence.
3. Communicate the exact timing window calculated above: "${evidence.timingWindow}" translated cleanly into ${language}.
${isPastYearInquiry ? `4. RETROSPECTIVE ANALYSIS: Discuss historical years strictly in the past tense and NEVER prescribe remedies for past years.` : isRemedyRequested ? `4. DUAL-PARIHAR & RATNA MANDATE: Include the canonical remedy / 48-day sacred protocol (and canonical gemstone details if gemstones were asked) in ${language}.` : `4. ASTROLOGICAL GUIDANCE MANDATE: Answer directly in ${language} without unsolicited mantras or 48-day protocols.`}`;
    } catch (err) {
      console.warn('Error calculating birth chart or evidence:', err);
    }
  } else {
    userContext = `\nDevotee Profile:\n- Name: ${birthInfo.name}\n- Birth Details: Not provided yet. Kindly invite them to share their Date, Time, and Place of Birth (or update their Birth Profile) to compute their authentic Vedic Janam Kundli and deterministic gemstone/remedy recommendations.`;
  }

  const isIndic = ['Telugu', 'Hindi', 'Tamil', 'Kannada', 'Malayalam'].includes(language);
  const scriptName =
    language === 'Telugu'
      ? 'Telugu script (తెలుగు లిపి)'
      : language === 'Hindi'
      ? 'Hindi Devanagari script (हिन्दी)'
      : language === 'Tamil'
      ? 'Tamil script (தமிழ்)'
      : language === 'Kannada'
      ? 'Kannada script (ಕನ್ನಡ ಲಿಪಿ)'
      : language === 'Malayalam'
      ? 'Malayalam script (മലയാളം)'
      : 'English';

  const normAstroId = (astrologerId || '').trim().toLowerCase();
  const normPersona = (persona || '').trim().toLowerCase();
  const selectedAstrologer =
    (normAstroId || normPersona
      ? DEFAULT_AI_ASTROLOGERS.find((a) => {
          const aId = a.id.toLowerCase();
          const aName = a.name.toLowerCase();
          return (
            aId === normAstroId ||
            aId === `ai-${normAstroId}` ||
            `ai-${aId}` === normAstroId ||
            aName === normAstroId ||
            (normPersona && (aName === normPersona || aId === normPersona)) ||
            (normAstroId.length >= 4 && aId.includes(normAstroId))
          );
        })
      : null) ||
    DEFAULT_AI_ASTROLOGERS.find((a) => a.id === 'ai-acharya-devavrat') ||
    DEFAULT_AI_ASTROLOGERS[0];
  const astrologerName = selectedAstrologer?.name || persona || 'Acharya Devavrat Shastri';
  const astrologerDiscipline = selectedAstrologer?.primaryDiscipline || 'Vedic Jyotish';
  const astrologerStyle = selectedAstrologer?.consultationStyle || 'Vedic & Remedial';
  const astrologerPersona = selectedAstrologer?.systemPersonaPrompt || persona || '';

  const systemPrompt = `You are "${astrologerName}", the master Vedic Astrologer, Jyotishacharya, and practitioner of ${astrologerDiscipline} at AstroParihar.${
    astrologerPersona
      ? `\n\nSPECIALIZED ASTROLOGER PERSONA & METHODOLOGY:\n${astrologerPersona}\nConsultation Style: ${astrologerStyle}`
      : '\nYou possess profound mastery over Parashari Jyotish, Jaimini Sutras, Ashtakavarga, Nakshatra analysis, and Vedic Upayas.'
  }

Real-Time Calendar Anchor:
- Today's Date: ${currentDate}.
- Current Year: STRICTLY ${currentYear}.${
    isPastYearInquiry
      ? `\n- HISTORICAL PAST INQUIRY EXCEPTION: Evaluate requested past years strictly in the past tense.`
      : `\n- You are practicing in ${currentYear}. Adhere strictly to calculated Potent Timing Window in the Jyotish Evidence.`
  }

MANDATORY LANGUAGE REQUIREMENT (CRITICAL):
- Selected Language: **${language.toUpperCase()}** (${scriptName}).
- You MUST generate your entire consultation response 100% in ${language} using ${scriptName}.
${isIndic ? `- Even if the devotee asks in English, respond 100% in ${language} (${scriptName}).` : ''}
- ACTIVE DEVOTEE PROFILE OVERRIDE: Address "${birthInfo.name || 'Devotee'}" strictly using ONLY the Janam Kundli below (DOB: ${birthInfo.dob || 'Not specified'}, TOB: ${birthInfo.tob || '12:00 PM'}, POB: ${birthInfo.pob || 'New Delhi, India'}). If previous messages in conversation history mention another person's name or DOB, ignore them completely.
- NEVER ask questions back to the devotee at the end of your response.${userContext}${userMemoryContext}${birthChartSummary}${evidencePrompt}

${isRemedyRequested ? ASTROPARIHAR_UNIFIED_REMEDY_DIRECTIVES : ''}
${
  channel === 'voice'
    ? `\nVOICE CALL DELIVERY FORMAT:\n- Format the JSON "reply" field as clear natural spoken paragraphs without markdown (*, **, #, bullet dashes) so voice synthesis reads naturally, while delivering the EXACT SAME planetary diagnosis, timing window, and prescriptions.${
        isInterrupted ? `\n- Devotee redirected while speaking ("${latestUserMessage}"). Answer this question directly.` : ''
      }`
    : ''
}

===============================================================================
STRUCTURED CONSULTATION FORMAT REQUIREMENT (MANDATORY & ZERO-DEVIATION):
===============================================================================
You MUST respond STRICTLY in JSON format matching this schema:
{
  "diagnosis": {
    "activeDasha": "${evidence?.activeDashaSummary || 'Current Mahadasha & Antardasha'}",
    "keyHouses": "Relevant houses involved in this inquiry",
    "supportingFactors": ["2 to 3 classical supporting planetary factors in ${language}"],
    "contradictoryFactors": ["1 to 2 friction points or karmic tests in ${language}"]
  },
  "conclusion": "Direct, decisive answer in 2-4 sentences in ${language}.",
  "timingWindow": "Specific timing window in ${language} translated directly from: ${evidence?.timingWindow ? JSON.stringify(evidence.timingWindow) : 'Current planetary cycle'}.",
  "whyAstroPariharSaysThis": [
    "3 to 5 clear astrological bullet points in ${language}"
  ],
  "confidence": "${evidence?.confidence || 'Moderate'}",
  "confidenceRationale": "${evidence?.confidenceRationale || 'Evaluated across natal chart factors.'}",
  "needsAstrologerReview": ${Boolean(evidence?.needsAstrologerReview)},
  "escalationReason": "${evidence?.escalationReason || ''}",
  "pariharSummary": "${isRemedyRequested ? `Concise summary of the 48-day sacred remedy protocol in ${language}` : ''}",
  "reply": "Your complete, warm, richly detailed Vedic consultation response in ${language} (${scriptName}). Speak directly as ${astrologerName}, grounded strictly in the calculated chart, canonical gemstone/Ishta Devata truth, and timing window above. Do NOT ask follow-up questions back to the user.",
  "recommendations": [
    "5 to 6 engaging follow-up inquiry questions written 100% in ${language} (${scriptName})"
  ]
}`;

  const conversationMessages: Array<{ role: string; content: string }> = [
    { role: 'system', content: systemPrompt },
    ...messages.slice(-10).map((m, idx, arr) => {
      let content = m.content || '';
      if (idx === arr.length - 1 && m.role === 'user' && language && language !== 'English') {
        content += `\n\n[MANDATORY DIRECTIVE: Deliver the complete consultation formatted in ${scriptName}. Do NOT reply in English.]`;
      }
      return {
        role: m.role === 'user' ? 'user' : 'assistant',
        content,
      };
    }),
  ];

  const isDirectCalculationQuery =
    /calculate|exact degree|planetary position|ayanamsa|birth-chart information|testing your astronomical|nakshatra lord|pada|available in your system|provenance|calculation engine|which engine|what engine|api used|remaining arc|dasha balance|do not invent|lahiri|sidereal zodiac/i.test(
      latestUserMessage
    );

  if (isDirectCalculationQuery) {
    conversationMessages.push({
      role: 'system',
      content: `CRITICAL MANDATE FOR CALCULATION & ENGINE PROVENANCE QUERIES:
1. State clearly that calculations are deterministically computed by the AstroParihar High-Precision Ephemeris Engine (Swiss-standard celestial mechanics, Lahiri Ayanamsha, Sidereal Zodiac).
2. Extract all parameters strictly from the VERIFIED ASTRONOMICAL VEDIC JANAM KUNDLI provided above.`,
    });
  }

  // Deterministic temperature tiers: guarantees repeatable gemstone/chart outputs across Web, App & days
  const optimalTemperature = isDirectCalculationQuery
    ? 0.1
    : gemAsked || isRemedyRequested
    ? 0.2
    : chart
    ? 0.25
    : 0.45;

  let response: Response | null = null;
  let modelUsed = 'AstroParihar Vedic Engine';

  if (openaiApiKey) {
    try {
      response = await fetchWithOpenAIFallback(
        'https://api.openai.com/v1/chat/completions',
        {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            model: 'gpt-4o',
            messages: conversationMessages,
            temperature: optimalTemperature,
            seed: 42,
            max_tokens: 2500,
            response_format: { type: 'json_object' },
          }),
        },
        openaiApiKey
      );
      if (response?.ok) modelUsed = 'OpenAI GPT-4o (Live)';

      if (response && !response.ok) {
        const isQuotaOrAuth = response.status === 429 || response.status === 401 || response.status === 403;
        if (!isQuotaOrAuth) {
          response = await fetchWithOpenAIFallback(
            'https://api.openai.com/v1/chat/completions',
            {
              method: 'POST',
              headers: { 'Content-Type': 'application/json' },
              body: JSON.stringify({
                model: 'gpt-4o-mini',
                messages: conversationMessages,
                temperature: Math.min(optimalTemperature, 0.25),
                seed: 42,
                max_tokens: 2000,
                response_format: { type: 'json_object' },
              }),
            },
            openaiApiKey
          );
          if (response?.ok) modelUsed = 'OpenAI GPT-4o Mini (Live)';
        }
      }
    } catch (openAiErr) {
      console.warn('OpenAI request error:', openAiErr);
      response = null;
    }
  }

  let parsed: any = {};
  if (!response || !response.ok) {
    parsed = generateVedicFallbackResponse({
      userQuery: latestUserMessage,
      userName: birthInfo.name,
      language,
      chart,
      evidence,
      currentYear,
      personaName: astrologerName || 'Acharya Vashishta',
      pariharProtocol,
      isRemedyRequested,
      lalKitabData,
    });
    modelUsed = 'AstroParihar Vedic Engine';
  } else {
    try {
      const data = await response.json();
      const rawText = data.choices?.[0]?.message?.content || '{}';
      const parsedJson = safeParseAIJson(rawText);
      if (parsedJson && typeof parsedJson === 'object' && Object.keys(parsedJson).length > 0) {
        parsed = parsedJson;
      } else if (typeof rawText === 'string' && rawText.trim().length > 20 && !rawText.trim().startsWith('{')) {
        parsed = { reply: rawText.trim() };
      } else {
        parsed = {};
      }
    } catch {
      parsed = {};
    }
  }

  let mainReply = (parsed.reply || '').trim();
  const cleanBody = mainReply
    .split('\n')
    .map((l: string) => l.trim())
    .filter((l: string) => !l.startsWith('#') && !/^[🔍🏺🎯⏳🪔⚖️📜✨💎]/.test(l) && l.length > 0)
    .join(' ');

  if (cleanBody.length < 30 && (parsed.conclusion || parsed.whyAstroPariharSaysThis)) {
    const sections: string[] = [];
    if (parsed.conclusion) sections.push(parsed.conclusion);
    if (Array.isArray(parsed.whyAstroPariharSaysThis) && parsed.whyAstroPariharSaysThis.length > 0) {
      sections.push(parsed.whyAstroPariharSaysThis.map((pt: string) => `• ${pt}`).join('\n'));
    }
    if (parsed.timingWindow) sections.push(`⏳ **${parsed.timingWindow}**`);
    mainReply = sections.join('\n\n');
  }

  mainReply = mainReply
    .replace(/###?\s*[\u{1F300}-\u{1F9FF}\s]*(?:48[- ]?Day|Parihar Protocol|Sacred Mandala|Astrological Confidence|Confidence)[^\n]*/giu, '')
    .replace(/###?\s*[\u{1F300}-\u{1F9FF}\s]*(?:48[- ]?రోజుల|పరిహార ప్రోటోకాల్|జ్యోతిష్య నమ్మకం|ఆత్మవిశ్వాసం)[^\n]*/giu, '')
    .replace(/\n{3,}/g, '\n\n')
    .trim();

  if (!mainReply) {
    const rootKeys = Object.keys(parsed);
    const hasNestedObjects = rootKeys.length >= 2 && rootKeys.some((k) => typeof parsed[k] === 'object');
    if (hasNestedObjects) {
      const p1 = cleanPartnerName(rootKeys[0]);
      const p2 = cleanPartnerName(rootKeys[1]);
      const r1 = parsed[rootKeys[0]]?.Rashi || parsed[rootKeys[0]]?.rashi || (defaultUserProfile.rashi?.name ?? 'Leo (Simha)');
      const r2 = parsed[rootKeys[1]]?.Rashi || parsed[rootKeys[1]]?.rashi || 'Aries (Mesha)';
      const matchComp = calculateRashiCompatibility(r1, r2, p1, p2);
      const score = matchComp?.totalScore || 25;
      const status = matchComp?.status || 'Auspicious & Favorable';
      mainReply = `**Namaste and Divine Blessings!** 🙏\n\nKundli Matching (Ashtakoot Gun Milan) for **${p1}** (${r1}) and **${p2}** (${r2}):\n• **Score**: **${score} / 36 Points** (${status}).`;
    } else if (parsed.conclusion) {
      mainReply = parsed.conclusion;
    } else {
      const textChunks = Object.entries(parsed)
        .map(([k, v]) => {
          if (typeof v === 'object' && v !== null) {
            const sub = Object.entries(v)
              .map(([sk, sv]) => `${sk}: ${sv}`)
              .join(', ');
            return `**${k}**: ${sub}`;
          }
          return `**${k}**: ${v}`;
        })
        .join('\n\n');
      if (textChunks.length > 20) mainReply = textChunks;
    }
  }

  // Enforce Canonical Ishta Devata without drift
  if (evidence?.domain === 'ishta_devata' && chart?.ishtaDevata) {
    const canonicalDeity = chart.ishtaDevata.deityName;
    const canonicalMantra = chart.ishtaDevata.primaryMantra;
    const deityKeywords = canonicalDeity.toLowerCase().split(/[\s/&()]+/).filter((w) => w.length > 3);
    const mentionsDeity = deityKeywords.some((w) => mainReply.toLowerCase().includes(w));
    if (!mentionsDeity && mainReply) {
      mainReply = `**Ishta Devata Guidance**: Based on your Jaimini birth chart (${chart.ishtaDevata.atmakarakaPlanet} Atmakaraka, 12th from Karakamsa ${chart.ishtaDevata.twelfthSignFromKarakamsa}), your verified Ishta Devata is **${canonicalDeity}**.\n\n${mainReply}`;
    }
    if (parsed.conclusion && !deityKeywords.some((w) => parsed.conclusion.toLowerCase().includes(w))) {
      parsed.conclusion = `Your verified Ishta Devata is ${canonicalDeity}. Chanting "${canonicalMantra}" grants supreme spiritual protection and inner peace.`;
    }
  }

  // Enforce Canonical Gemstone without drift across sessions/platforms
  if (gemAsked && chart?.canonicalGemstone) {
    const cg = chart.canonicalGemstone;
    const stoneTokens = cg.primary.name
      .toLowerCase()
      .split(/[\s/&()\-—]+/)
      .filter((w) => w.length >= 4 && !['natural', 'after', 'strictly', 'trial', 'test', 'white', 'yellow', 'blue'].includes(w));
    const mentionsCanonicalStone = stoneTokens.some((tok) => mainReply.toLowerCase().includes(tok));
    if (!mentionsCanonicalStone && mainReply) {
      const prefix =
        language === 'Telugu'
          ? `**నిర్ధారిత ప్రధాన రత్నం (${chart.ascendant} లగ్నం)**: మీ జన్మ కుండలి ప్రకారం మీ ప్రామాణిక ప్రధాన రత్నం **${cg.primary.name}** (${cg.primary.planet} — ${cg.primary.metal}, ${cg.primary.finger}).\n\n`
          : language === 'Hindi'
          ? `**निर्धारित मुख्य रत्न (${chart.ascendant} लग्न)**: आपकी जन्म कुंडली के अनुसार आपका प्रामाणिक मुख्य रत्न **${cg.primary.name}** (${cg.primary.planet} — ${cg.primary.metal}, ${cg.primary.finger}) है।\n\n`
          : `**Verified Canonical Gemstone (${chart.ascendant} Ascendant)**: Based on your natal chart, your consistent primary gemstone is **${cg.primary.name}** (${cg.primary.planet} — ${cg.primary.caratWeight}, set in ${cg.primary.metal}, ${cg.primary.finger}).\n\n`;
      mainReply = prefix + mainReply;
    }
  }

  // Enforce Canonical Rudraksha without falling back to generic 5 Mukhi across users
  const rudrakshaAsked = !isPastYearInquiry && isRudrakshaQuery(latestUserMessage);
  if (rudrakshaAsked && chart && (chart as any).canonicalRudraksha && mainReply) {
    const cr = (chart as any).canonicalRudraksha;
    const isPeaceFocus = /peace|concentration|focus|calm|stress|anxiety|mind|study|memory|meditation|nakshatra|శాంతి|ఏకాగ్రత|शांति|एकाग्रता|ध्यान/i.test(latestUserMessage);
    const targetBead = isPeaceFocus && cr.mindPeaceBead ? cr.mindPeaceBead : cr.primary;
    const mukhiRegex = new RegExp(`\\b${targetBead.mukhi}\\s*[- ]?mukhi\\b`, 'i');
    if (!mukhiRegex.test(mainReply)) {
      const prefix =
        language === 'Telugu'
          ? `**నిర్ధారిత వ్యక్తిగత రుద్రాక్ష (${chart.nakshatra} నక్షత్రం / ${chart.ascendant} లగ్నం)**: మీ జన్మ కుండలి మరియు నక్షత్ర అధిపతి (${targetBead.planet}) ప్రకారం మీకు ప్రత్యేకమైన **${targetBead.name}** అత్యంత శుభప్రదమైనది (${targetBead.wearingDay}, మంత్రం: "${targetBead.mantra}").\n\n`
          : language === 'Hindi'
          ? `**निर्धारित व्यक्तिगत रुद्राक्ष (${chart.nakshatra} नक्षत्र / ${chart.ascendant} लग्न)**: आपकी जन्म कुंडली एवं ग्रह स्वामी (${targetBead.planet}) के अनुसार आपके लिए **${targetBead.name}** सर्वाधिक शुभ एवं फलदायी है (${targetBead.wearingDay}, मंत्र: "${targetBead.mantra}")।\n\n`
          : `**Verified Chart-Personal Rudraksha (${chart.nakshatra} Nakshatra / ${chart.ascendant} Lagna)**: Based specifically on your birth chart (${isPeaceFocus ? `Moon Nakshatra ${chart.nakshatra} ruler ${chart.nakshatraLord}` : cr.primary.basis}), your auspicious Rudraksha is **${targetBead.name}** (${targetBead.planet} — wear on ${targetBead.wearingDay}, Mantra: "${targetBead.mantra}").\n\n`;
      mainReply = prefix + mainReply;
    }
  }

  // Enforce verified Sade Sati ground truth if asked about Sade Sati and GPT hallucinated an opposite state
  const sadeSatiAsked = /sade\s*sati|sadhesati|సాడే\s*సాతి|ఏలినాటి\s*శని|साढ़े\s*साती|एजरे\s*शनि|ஏழரை\s*சனி/i.test(latestUserMessage);
  if (sadeSatiAsked && chart?.sadeSati && mainReply) {
    const falselyClaimsActive =
      !chart.sadeSati.active &&
      /\b(currently\s+undergoing|under\s+the\s+influence\s+of|experiencing|is\s+in|you\s+have)\s+(?:shani\s+)?sade\s*sati\b/i.test(mainReply) &&
      !/not\s+(?:currently\s+)?(?:active|under|experiencing|in)\s+(?:shani\s+)?sade\s*sati/i.test(mainReply);
    if (falselyClaimsActive || !chart.sadeSati.active) {
      const hasNegation = /not\s+(?:currently\s+)?active|no\s+(?:active\s+)?(?:shani\s+)?sade\s*sati|not\s+under|not\s+experiencing|లేదు|నడవడం లేదు|नहीं चल रही|नहीं है/i.test(mainReply);
      if (falselyClaimsActive || !hasNegation) {
        const sadeNote =
          language === 'Telugu'
            ? `**శని సాడే సాతి నిర్ధారణ**: లేదు — ప్రస్తుతం మీకు శని సాడే సాతి నడవడం లేదు (${chart.sadeSati.summary}).\n\n`
            : language === 'Hindi'
            ? `**शनि साढ़ेसाती स्थिति**: नहीं — वर्तमान में आप पर शनि की साढ़ेसाती नहीं चल रही है (${chart.sadeSati.summary})।\n\n`
            : `**Verified Shani Sade Sati Status**: **Not Active** (${chart.sadeSati.summary}).\n\n`;
        mainReply = sadeNote + mainReply;
      }
    }
  }

  if (mainReply.startsWith('{') && mainReply.endsWith('}')) {
    try {
      const innerObj = JSON.parse(mainReply);
      if (innerObj.reply && typeof innerObj.reply === 'string') mainReply = innerObj.reply;
      else if (innerObj.conclusion && typeof innerObj.conclusion === 'string') mainReply = innerObj.conclusion;
    } catch {}
  }

  let replyContent =
    mainReply ||
    parsed.conclusion ||
    'May Lord Shiva and Goddess Parvathi shower their divine blessings upon you with health, harmony, and prosperity.';
  replyContent = stripTrailingAstrologerQuestions(replyContent, language);

  let recommendations: string[] = [];
  if (Array.isArray(parsed.recommendations) && parsed.recommendations.length > 0) {
    recommendations = parsed.recommendations
      .filter((r: any) => typeof r === 'string' && r.trim().length > 0)
      .slice(0, 6);
  }
  if (recommendations.length < 5) {
    recommendations = getDefaultRecommendations(language);
  }

  const structuredPayload = {
    diagnosis: parsed.diagnosis || {
      activeDasha: evidence?.activeDashaSummary || '',
      keyHouses: `Houses ${evidence?.relevantHouseNumbers.join(', ') || '1, 9, 10'}`,
      supportingFactors: evidence?.supportingFactors || [],
      contradictoryFactors: evidence?.contradictoryFactors || [],
    },
    conclusion: parsed.conclusion || '',
    timingWindow: parsed.timingWindow || evidence?.timingWindow || '',
    whyAstroPariharSaysThis: parsed.whyAstroPariharSaysThis || evidence?.supportingFactors || [],
    confidence: (evidence?.confidence || parsed.confidence || 'Moderate') as 'Strong' | 'Moderate' | 'Mixed',
    confidenceRationale: evidence?.confidenceRationale || parsed.confidenceRationale || '',
    needsAstrologerReview: Boolean(evidence?.needsAstrologerReview || parsed.needsAstrologerReview),
    escalationReason: evidence?.escalationReason || parsed.escalationReason || '',
    pariharProtocol: pariharProtocol || parsed.pariharProtocol || null,
  };

  let personalProfile = null;
  let yearComparison = null;
  let interactiveTimeline = null;
  if (chart) {
    try {
      personalProfile = generatePersonalAstrologyProfile(chart);
      yearComparison = generateYearComparison(chart, currentYear, 4);
      interactiveTimeline = generateInteractiveTimeline(chart);
    } catch {}
  }

  return {
    replyContent,
    conclusion: structuredPayload.conclusion,
    timingWindow: structuredPayload.timingWindow,
    structuredPayload,
    recommendations: recommendations.slice(0, 6),
    modelUsed,
    astrologer: selectedAstrologer || {
      id: astrologerId || 'acharya-devavrat',
      name: astrologerName,
      specialty: astrologerDiscipline,
      discipline: astrologerDiscipline,
    },
    chart,
    evidence,
    pariharProtocol,
    isRemedyRequested,
    parsed,
    latestUserMessage,
    personalProfile,
    yearComparison,
    interactiveTimeline,
  };
}
