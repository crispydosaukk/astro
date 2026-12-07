import { NextRequest, NextResponse } from 'next/server';
import { adminDb } from '@/lib/firebase/admin';
import {
  calculateBirthChartData,
  extractBirthDetailsFromText,
  generatePersonalAstrologyProfile,
  generateYearComparison,
  generateInteractiveTimeline,
} from '@/lib/vedicAstrologyEngine';
import { runUnifiedAiConsultation } from '@/lib/unifiedAiChatCore';

const corsHeaders = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Methods': 'GET, POST, OPTIONS',
  'Access-Control-Allow-Headers': 'Content-Type, Authorization',
};

export async function OPTIONS() {
  return NextResponse.json({}, { headers: corsHeaders });
}

const QUICK_PROMPTS_BY_LANG: Record<string, string[]> = {
  Telugu: [
    '🔮 2026లో నా గ్రహ సంచారాల ఫలితాలు ఎలా ఉన్నాయి?',
    '❤️ నా జాతకంలో వివాహ యోగం ఎప్పుడు ఉంది?',
    '💼 కెరీర్ మార్పు లేదా ప్రమోషన్‌కు సరైన సమయం ఎప్పుడు?',
    '✨ నా అదృష్ట రత్నం, రుద్రాక్ష మరియు నిత్య మంత్రం ఏమిటి?',
    '🪐 నాకు శని సాడే సాతి లేదా రాహు మహర్దశ నడుస్తుందా?',
    '🙏 నా జాతక దోష నివారణకు ఎలాంటి పరిహారాలు లేదా దానం చేయాలి?',
  ],
  Hindi: [
    '🔮 2026 में मेरे मुख्य ग्रह गोचर का क्या प्रभाव रहेगा?',
    '❤️ मेरे विवाह का शुभ योग कब बनेगा?',
    '💼 करियर में पदोन्नति या व्यापार विस्तार का सबसे शुभ समय कब है?',
    '✨ मेरे लिए भाग्यशाली रत्न, रुद्राक्ष और दैनिक मंत्र क्या है?',
    '🪐 क्या मुझ पर शनि की साढ़ेसाती या राहु की महादशा चल रही है?',
    '🙏 ग्रह शांति के लिए मुझे कौन सा विशेष दान या उपाय करना चाहिए?',
  ],
  Tamil: [
    '🔮 2026-ல் எனது கிரக பெயர்ச்சி பலன்கள் எப்படி உள்ளன?',
    '❤️ எனது திருமண யோகம் மற்றும் வாழ்க்கை எப்போது அமையும்?',
    '💼 தொழில் வளர்ச்சி அல்லது வேலை மாற்றத்திற்கு உகந்த நேரம் எப்போது?',
    '✨ எனது அதிர்ஷ்ட ரத்தினம், ருத்ராட்சம் மற்றும் தினசரி மந்திரம் எது?',
    '🪐 எனக்கு ஏழரை சனி அல்லது ராகு தசை நடக்கிறதா?',
    '🙏 கிரக தோஷ நிவர்த்திக்கு என்ன பரிகாரம் அல்லது தானம் செய்ய வேண்டும்?',
  ],
  Kannada: [
    '🔮 2026ರಲ್ಲಿ ನನ್ನ ಗ್ರಹ ಸಂಚಾರದ ಫಲಗಳು ಹೇಗಿವೆ?',
    '❤️ ನನ್ನ ವಿವಾಹ ಯೋಗ ಮತ್ತು ಹೊಂದಾಣಿಕೆ ಯಾವಾಗ ಬರುತ್ತದೆ?',
    '💼 ವೃತ್ತಿ ಬೆಳವಣಿಗೆ ಅಥವಾ ಉದ್ಯೋಗ ಬದಲಾವಣೆಗೆ ಶುಭ ಸಮಯ ಯಾವುದು?',
    '✨ ನನ್ನ ಅದೃಷ್ಟ ರತ್ನ, ರುದ್ರಾಕ್ಷಿ ಮತ್ತು ನಿತ್ಯ ಮಂತ್ರ ಯಾವುದು?',
    '🪐 ನನಗೆ ಸಾಡೇ ಸಾತಿ ಅಥವಾ ರಾಹು ಮಹಾದಶ ನಡೆಯುತ್ತಿದೆಯೇ?',
    '🙏 ಗ್ರಹ ಶಾಂತಿ ಮತ್ತು ದೋಷ ನಿವಾರಣೆಗೆ ಯಾವ ಪರಿಹಾರ ಮಾಡಬೇಕು?',
  ],
  Malayalam: [
    '🔮 2026-ൽ എന്റെ ഗ്രഹ സഞ്ചാര ഫലങ്ങൾ എങ്ങനെയാണ്?',
    '❤️ എന്റെ ജാതകത്തിൽ വിവാഹ യോഗം എപ്പോഴാണ്?',
    '💼 കരിയർ മാറ്റത്തിനോ പ്രമോഷനോ അനുയോജ്യമായ സമയം എപ്പോഴാണ്?',
    '✨ എന്റെ ഭാഗ്യ രത്നം, രുദ್ರಾക്ഷം, നിത്യ മന്ത്രം എന്നിവ ഏതാണ്?',
    '🪐 എനിക്ക് ഇപ്പോൾ ഏഴര ശനിയോ രാഹു മഹാദശയോ നടക്കുന്നുണ്ടോ?',
    '🙏 ഗ്രഹ ദോഷ പരിഹാരത്തിനായി എന്തെല്ലാം പൂജകളും ദാനവുമാണ് ചെയ്യേണ്ടത്?',
  ],
  English: [
    '🔮 What do planetary transits say for me in 2026?',
    '❤️ When will I meet my compatible life partner?',
    '💼 When is the best time for a career change or promotion?',
    '✨ What is my lucky gemstone, rudraksha & daily mantra?',
    '🪐 Am I currently running Shani Sade Sati or Rahu Mahadasha?',
    '🙏 What specific Vedic remedies or charity should I perform?',
  ],
};

export async function GET(req: NextRequest) {
  const sp = req.nextUrl.searchParams;
  const dob = sp.get('dob');
  let profile: any = null;
  let yearComparison: any[] = [];
  let timeline: any[] = [];

  if (dob) {
    try {
      const chart = calculateBirthChartData(
        dob,
        sp.get('tob') || '12:00 PM',
        sp.get('pob') || 'New Delhi, India',
        sp.get('lat') || '28.6139',
        sp.get('lon') || '77.2090',
        sp.get('name') || 'Devotee',
        sp.get('gender') || 'Male'
      );
      if (chart) {
        profile = generatePersonalAstrologyProfile(chart);
        yearComparison = generateYearComparison(chart, new Date().getFullYear(), 4);
        timeline = generateInteractiveTimeline(chart);
      }
    } catch (err) {
      console.warn('Error computing GET insights in app-dynamic ai-chat route:', err);
    }
  }

  return NextResponse.json(
    {
      success: true,
      availableModels: [
        {
          id: 'vedika-ai',
          name: 'Vedika AI Engine',
          badge: 'Vedic Ephemeris & Kundli Specialist',
          recommended: true,
        },
        {
          id: 'openai-gpt4o',
          name: 'OpenAI GPT-4o',
          badge: 'High-Precision Astrological Reasoning',
        },
      ],
      languages: [
        { code: 'Telugu', label: 'తెలుగు (Telugu)', short: 'తె' },
        { code: 'Hindi', label: 'हिन्दी (Hindi)', short: 'हि' },
        { code: 'Tamil', label: 'தமிழ் (Tamil)', short: 'த' },
        { code: 'Kannada', label: 'ಕನ್ನಡ (Kannada)', short: 'ಕ' },
        { code: 'Malayalam', label: 'മലയാളം (Malayalam)', short: 'മ' },
        { code: 'English', label: 'English', short: 'Eng' },
      ],
      quickPrompts: QUICK_PROMPTS_BY_LANG,
      ...(profile ? { profile, yearComparison, timeline } : {}),
    },
    { headers: corsHeaders }
  );
}

export async function POST(req: NextRequest) {
  try {
    const body = await req.json();
    const {
      messages = [],
      language = 'English',
      astrologerId = 'acharya-devavrat',
      persona,
      userInfo: rawUserInfo = null,
      birthDetails = null,
      userId = '',
    } = body;
    const userInfo = rawUserInfo || birthDetails || null;

    // 1. Insights-only fast mode
    if (body?.mode === 'insights') {
      let profile: any = null;
      let yearComparison: any[] = [];
      let timeline: any[] = [];
      if (userInfo?.dob) {
        try {
          const chart = calculateBirthChartData(
            userInfo.dob,
            userInfo?.tob || userInfo?.time || '12:00 PM',
            userInfo?.pob || userInfo?.place || 'New Delhi, India',
            userInfo?.lat || '28.6139',
            userInfo?.lon || '77.2090',
            userInfo?.name || 'Devotee',
            userInfo?.gender || 'Male'
          );
          if (chart) {
            profile = generatePersonalAstrologyProfile(chart);
            yearComparison = generateYearComparison(chart, new Date().getFullYear(), 4);
            timeline = generateInteractiveTimeline(chart);
          }
        } catch {}
      }
      return NextResponse.json(
        { success: true, profile, yearComparison, timeline },
        { headers: corsHeaders }
      );
    }

    // 2. Load saved Firestore user profile (longitudinal memory filtered cleanly after active birthInfo resolves)
    let userData: any = null;
    let userRef: any = null;
    let userMemoryContext = '';

    if (userId && userId !== 'guest' && userId !== 'guest-user') {
      try {
        userRef = adminDb.collection('users').doc(userId);
        const snap = await userRef.get();
        if (snap.exists) {
          userData = snap.data();
        }
      } catch (err) {
        console.warn('App ai-chat user/memory lookup notice:', err);
      }
    }

    // 3. Resolve REAL birth details (userInfo -> Firestore user doc -> extracted from chat messages; NEVER inject dummy 1995-10-15)
    const sanitizeField = (val: any): string => {
      const s = typeof val === 'string' ? val.trim() : '';
      return !s || /not\s+specified|sign\s+in/i.test(s) ? '' : s;
    };
    const rawName = sanitizeField(userInfo?.name) || sanitizeField(userData?.name) || '';
    const cleanName = !rawName || /admin|super/i.test(rawName) ? 'Devotee' : rawName;
    const birthInfo = {
      name: cleanName,
      gender: sanitizeField(userInfo?.gender) || sanitizeField(userData?.gender) || 'Devotee',
      dob: sanitizeField(userInfo?.dob) || sanitizeField(userData?.dob) || undefined,
      tob: sanitizeField(userInfo?.tob) || sanitizeField(userInfo?.time) || sanitizeField(userData?.tob) || '12:00 PM',
      pob: sanitizeField(userInfo?.pob) || sanitizeField(userInfo?.place) || sanitizeField(userData?.pob) || 'New Delhi, India',
      lat: sanitizeField(userInfo?.lat) || sanitizeField(userData?.lat) || '',
      lon: sanitizeField(userInfo?.lon) || sanitizeField(userData?.lon) || '',
    };
    const activeProfileKey = `${cleanName.toLowerCase()}|${birthInfo.dob || ''}`;

    // Re-scope longitudinal memory to the active profile so updated/switched DOBs never inherit old profile predictions
    if (userId && userId !== 'guest' && userId !== 'guest-user' && userRef) {
      try {
        const memorySnap = await userRef
          .collection('ai_astrology_memory')
          .orderBy('createdAt', 'desc')
          .limit(8)
          .get();
        if (!memorySnap.empty) {
          const matchingDocs = memorySnap.docs
            .map((d: any) => d.data())
            .filter((s: any) => !s.profileKey || s.profileKey === activeProfileKey)
            .slice(0, 3);
          if (matchingDocs.length > 0) {
            const lines = matchingDocs
              .map(
                (s: any) =>
                  `- [${s.date || 'Previous Session'}]: Devotee asked about "${s.topic || s.inquiry}". Prediction given: "${s.prediction || 'Guided'}". Active Remedy: ${s.prescribedHomam || 'Vedic Upaya'}.`
              )
              .join('\n');
            userMemoryContext = `\n\nLONGITUDINAL DEVOTEE MEMORY (PAST SESSIONS FOR ${cleanName}):\n${lines}\n*DIRECTIVE: Acknowledge their continuing spiritual journey when relevant. Do not ask for birth details again if they are already recorded.*`;
          } else {
            userMemoryContext = '';
          }
        }
      } catch {}
    }

    if (Array.isArray(messages) && messages.length > 0) {
      const allUserTexts = messages
        .filter((m: any) => m.role === 'user')
        .map((m: any) => m.content)
        .join('\n');
      const extracted = extractBirthDetailsFromText(allUserTexts);
      if (extracted?.dob) {
        birthInfo.dob = extracted.dob;
        birthInfo.tob = extracted.tob || birthInfo.tob;
        birthInfo.pob = extracted.pob || birthInfo.pob;
        if (extracted.lat && extracted.lon) {
          birthInfo.lat = extracted.lat;
          birthInfo.lon = extracted.lon;
        }
        if (userRef) {
          userRef
            .set(
              {
                dob: birthInfo.dob,
                tob: birthInfo.tob,
                pob: birthInfo.pob,
                lat: birthInfo.lat,
                lon: birthInfo.lon,
              },
              { merge: true }
            )
            .catch(() => {});
        }
      }
    }

    // 4. Invoke Shared Unified Jyotish + AI Engine (identical to Web /api/ai-chat)
    const result = await runUnifiedAiConsultation({
      messages,
      language,
      astrologerId,
      persona,
      birthInfo,
      userMemoryContext,
    });

    // 5. Persist longitudinal memory if authenticated
    if (userRef) {
      try {
        const sessionDate = new Date().toLocaleDateString('en-US', {
          month: 'short',
          day: 'numeric',
          year: 'numeric',
        });
        await userRef.collection('ai_astrology_memory').add({
          date: sessionDate,
          profileKey: activeProfileKey,
          topic: result.evidence?.domainTitle || result.latestUserMessage.slice(0, 60),
          inquiry: result.latestUserMessage.slice(0, 150),
          conclusion: result.parsed?.conclusion || result.replyContent.slice(0, 200),
          prediction: result.parsed?.timingWindow || result.evidence?.timingWindow || '',
          prescribedHomam:
            result.isRemedyRequested && result.pariharProtocol
              ? result.pariharProtocol.recommendedHomam
              : '',
          confidence: result.evidence?.confidence || result.parsed?.confidence || 'Moderate',
          createdAt: new Date().toISOString(),
        });
      } catch {}
    }

    return NextResponse.json(
      {
        success: true,
        reply: result.replyContent,
        message: {
          role: 'assistant',
          content: result.replyContent,
          timestamp: new Date().toISOString(),
          recommendations: result.recommendations,
          structured: result.structuredPayload,
        },
        conclusion: result.conclusion,
        timingWindow: result.timingWindow,
        structured: result.structuredPayload,
        recommendations: result.recommendations,
        modelUsed: result.modelUsed,
        language,
        astrologer: result.astrologer,
        profile: result.personalProfile,
        yearComparison: result.yearComparison,
        timeline: result.interactiveTimeline,
      },
      { headers: corsHeaders }
    );
  } catch (err: any) {
    console.error('Error in unified app-dynamic ai-chat route:', err);
    return NextResponse.json(
      {
        success: false,
        error: err.message || 'Internal AI service error',
      },
      { status: 500, headers: corsHeaders }
    );
  }
}
