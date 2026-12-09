import { NextResponse } from 'next/server';
import { getSettings } from '@/lib/settings';
import { adminDb } from '@/lib/firebase/admin';
import { extractBirthDetailsFromText } from '@/lib/vedicAstrologyEngine';
import { runUnifiedAiConsultation } from '@/lib/unifiedAiChatCore';

export async function GET(req: Request) {
  try {
    const settings = await getSettings();
    const pricePerPrompt =
      Number(settings.aiChatPricePerMinute ?? settings.aiChatPricePerPrompt) >= 0
        ? Number(settings.aiChatPricePerMinute ?? settings.aiChatPricePerPrompt)
        : 5;
    const pricePerPromptUSD =
      Number(settings.aiChatPricePerMinuteUSD ?? settings.aiChatPricePerPromptUSD) >= 0
        ? Number(settings.aiChatPricePerMinuteUSD ?? settings.aiChatPricePerPromptUSD)
        : 0.1;

    try {
      await adminDb.collection('settings').doc('general').set(
        {
          aiChatPricePerPrompt: pricePerPrompt,
          aiChatPricePerPromptUSD: pricePerPromptUSD,
        },
        { merge: true }
      );
    } catch (dbErr) {
      console.warn('Could not persist price setting to db:', dbErr);
    }

    const { searchParams } = new URL(req.url);
    const userId = searchParams.get('userId');
    let pendingPrediction = null;

    if (userId && userId !== 'guest' && userId !== 'guest-user') {
      try {
        const predSnap = await adminDb
          .collection('users')
          .doc(userId)
          .collection('predictions')
          .where('status', '==', 'pending')
          .limit(1)
          .get();
        if (!predSnap.empty) {
          const doc = predSnap.docs[0];
          pendingPrediction = { id: doc.id, ...doc.data() };
        }
      } catch (err) {
        console.warn('Could not fetch pending predictions:', err);
      }
    }

    return NextResponse.json({
      success: true,
      pricePerPrompt,
      pricePerPromptUSD,
      pendingPrediction,
    });
  } catch {
    return NextResponse.json({ success: true, pricePerPrompt: 5 });
  }
}

// Prediction Outcome Verification Handler (Did it work?)
export async function PATCH(req: Request) {
  try {
    const body = await req.json();
    const { userId, predictionId, outcome, userNote } = body;

    if (!userId || !predictionId || !outcome) {
      return NextResponse.json({ error: 'Missing required verification fields' }, { status: 400 });
    }

    const predRef = adminDb
      .collection('users')
      .doc(userId)
      .collection('predictions')
      .doc(predictionId);

    await predRef.set(
      {
        status: outcome,
        verifiedAt: new Date().toISOString(),
        userFeedbackNote: userNote || '',
      },
      { merge: true }
    );

    return NextResponse.json({
      success: true,
      message:
        'Thank you for verifying your astrological outcome. Your feedback helps strengthen AstroParihar Jyotish accuracy.',
    });
  } catch (err: any) {
    return NextResponse.json(
      { error: err.message || 'Failed to update prediction outcome' },
      { status: 500 }
    );
  }
}

export async function POST(req: Request) {
  let userRef: any = null;
  let deductedAmount = 0;
  let initialBalance = 0;

  try {
    const body = await req.json();
    const {
      messages = [],
      userId,
      userInfo = null,
      language = 'English',
      astrologerId,
      persona,
    } = body;

    // 1. Check Authentication
    if (!userId || userId === 'guest-user' || userId === 'guest') {
      return NextResponse.json(
        {
          error: 'Please sign in to your AstroParihar account to chat with Acharya Parihar.',
          isGuest: true,
        },
        { status: 401 }
      );
    }

    // 2. Fetch Dynamic Pricing Setting & Trial
    const settings = await getSettings();
    const currency = body.currency === 'USD' ? 'USD' : 'INR';
    const isUSD = currency === 'USD';
    const exchangeRate = Number((settings as any).exchangeRateINRtoUSD) || 0.012;
    const rawInrPromptPrice = Number(settings.aiChatPricePerMinute ?? settings.aiChatPricePerPrompt);
    const inrPromptSetting = rawInrPromptPrice >= 0 ? rawInrPromptPrice : 25;
    const rawUsdPromptPrice = Number(settings.aiChatPricePerMinuteUSD ?? settings.aiChatPricePerPromptUSD);
    const displayPricePerPrompt = isUSD
      ? (rawUsdPromptPrice >= 0 ? rawUsdPromptPrice : 0.3)
      : inrPromptSetting;
    // Wallet balance is stored in INR base units across Web and Mobile; convert USD fee cleanly to INR deduction
    const deductAmountINR = isUSD
      ? (displayPricePerPrompt === 0 ? 0 : Math.max(1, Math.round(displayPricePerPrompt / exchangeRate)))
      : inrPromptSetting;
    const trialAllowed = Number(settings.newUserTrialMinutes ?? 5);

    // 3. Check & Deduct Wallet Balance
    userRef = adminDb.collection('users').doc(userId);
    const userSnap = await userRef.get();

    let userData = userSnap.exists ? userSnap.data() : null;
    if (!userSnap.exists) {
      const defaultUser = {
        createdAt: new Date().toISOString(),
        walletBalance: 25,
        trialChatPromptsUsed: 0,
        role: 'user',
      };
      await userRef.set(defaultUser, { merge: true });
      userData = defaultUser;
    }

    initialBalance = Number(userData?.walletBalance) || 0;
    const usedTrialPrompts = Number(userData?.trialChatPromptsUsed) || 0;
    const isTrialFreePrompt = trialAllowed > 0 && usedTrialPrompts < trialAllowed;

    if (isTrialFreePrompt) {
      await userRef.set({ trialChatPromptsUsed: usedTrialPrompts + 1 }, { merge: true });
      deductedAmount = 0;
    } else if (deductAmountINR > 0) {
      if (initialBalance < deductAmountINR) {
        const displayAvail = isUSD
          ? `$${(initialBalance * exchangeRate).toFixed(2)}`
          : `₹${initialBalance}`;
        const displayReq = isUSD
          ? `$${displayPricePerPrompt.toFixed(2)}`
          : `₹${deductAmountINR}`;
        return NextResponse.json(
          {
            error: `Insufficient wallet balance. Each prompt costs ${displayReq}, but your available balance is ${displayAvail}. Please recharge your wallet to continue.`,
            isInsufficient: true,
            requiredAmount: isUSD ? displayPricePerPrompt : deductAmountINR,
            requiredAmountINR: deductAmountINR,
            availableBalance: initialBalance,
          },
          { status: 402 }
        );
      }

      const newBalance = Math.max(0, initialBalance - deductAmountINR);
      await userRef.set({ walletBalance: newBalance }, { merge: true });
      deductedAmount = deductAmountINR;

      await userRef.collection('wallet_transactions').add({
        userId,
        amount: deductAmountINR,
        currency: 'INR',
        displayCurrency: currency,
        displayAmount: displayPricePerPrompt,
        type: 'debit',
        description: `AI Astrologer Chat Prompt (${language})`,
        serviceType: 'ai-chat',
        date: new Date().toISOString(),
        createdAt: new Date().toISOString(),
        status: 'success',
        paymentMethod: 'wallet',
      });
    }

    // 4. Build Devotee Birth Profile (Web userInfo + Firestore + text extraction)
    const sanitizeField = (val: any): string => {
      const s = typeof val === 'string' ? val.trim() : '';
      return !s || /not\s+specified|sign\s+in/i.test(s) ? '' : s;
    };
    const rawCandidateName = sanitizeField(userInfo?.name) || sanitizeField(userData?.name) || '';
    const cleanUserName =
      !rawCandidateName || /admin|super/i.test(rawCandidateName) ? 'Devotee' : rawCandidateName;
    const birthInfo = {
      name: cleanUserName,
      gender: sanitizeField(userInfo?.gender) || sanitizeField(userData?.gender) || 'Devotee',
      dob: sanitizeField(userInfo?.dob) || sanitizeField(userData?.dob) || undefined,
      tob: sanitizeField(userInfo?.tob) || sanitizeField(userInfo?.time) || sanitizeField(userData?.tob) || '12:00 PM',
      pob: sanitizeField(userInfo?.pob) || sanitizeField(userInfo?.place) || sanitizeField(userData?.pob) || 'New Delhi, India',
      lat: sanitizeField(userInfo?.lat) || sanitizeField(userData?.lat) || '',
      lon: sanitizeField(userInfo?.lon) || sanitizeField(userData?.lon) || '',
    };
    const activeProfileKey = `${cleanUserName.toLowerCase()}|${birthInfo.dob || ''}`;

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

    // 5. Longitudinal Memory Lookup
    let userMemoryContext = '';
    let pastPendingPrediction: any = null;
    try {
      const memorySnap = await userRef
        .collection('ai_astrology_memory')
        .orderBy('createdAt', 'desc')
        .limit(8)
        .get();

      if (!memorySnap.empty) {
        const pastSessions = memorySnap.docs
          .map((d: any) => d.data())
          .filter((s: any) => !s.profileKey || s.profileKey === activeProfileKey)
          .slice(0, 3);
        const sessionLines = pastSessions
          .map(
            (s: any) =>
              `- [${s.date || 'Previous Session'}]: Devotee asked about "${s.topic || s.inquiry}". Prediction given: "${s.prediction || 'Guided'}". Active Remedy: ${s.prescribedHomam || 'Vedic Upaya'}.`
          )
          .join('\n');
        if (sessionLines) {
          userMemoryContext = `\n\nLONGITUDINAL DEVOTEE MEMORY (PAST SESSIONS FOR ${cleanUserName}):\n${sessionLines}\n*DIRECTIVE: Acknowledge their continuing spiritual journey when relevant. Do not ask for birth details again if they are already recorded.*`;
        }
      }

      const predSnap = await userRef
        .collection('predictions')
        .where('status', '==', 'pending')
        .limit(1)
        .get();
      if (!predSnap.empty) {
        const pDoc = predSnap.docs[0];
        pastPendingPrediction = { id: pDoc.id, ...pDoc.data() };
      }
    } catch (memErr) {
      console.warn('Longitudinal memory lookup notice:', memErr);
    }

    // 6. Run Shared Unified Jyotish + AI Engine
    const result = await runUnifiedAiConsultation({
      messages,
      language,
      astrologerId,
      persona,
      birthInfo,
      userMemoryContext,
    });

    // 7. Persist Longitudinal Memory & Prediction Tracking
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

      if (result.parsed?.timingWindow || result.evidence?.timingWindow) {
        await userRef.collection('predictions').add({
          topic: result.evidence?.domainTitle || 'Cosmic Timing',
          predictedEvent: result.parsed?.conclusion || 'Key Astrological Shift',
          targetPeriod: result.parsed?.timingWindow || result.evidence?.timingWindow || '',
          confidence: result.evidence?.confidence || result.parsed?.confidence || 'Moderate',
          remedyPrescribed:
            result.isRemedyRequested && result.pariharProtocol
              ? result.pariharProtocol.recommendedHomam
              : '',
          status: 'pending',
          createdAt: new Date().toISOString(),
        });
      }
    } catch (persistErr) {
      console.warn('Astrology memory persistence notice:', persistErr);
    }

    const finalBalance = Math.max(0, initialBalance - deductedAmount);

    return NextResponse.json({
      success: true,
      message: {
        role: 'assistant',
        content: result.replyContent,
        timestamp: new Date().toISOString(),
        recommendations: result.recommendations,
        structured: result.structuredPayload,
      },
      structured: result.structuredPayload,
      profile: result.personalProfile,
      yearComparison: result.yearComparison,
      timeline: result.interactiveTimeline,
      pendingVerification: pastPendingPrediction,
      recommendations: result.recommendations,
      deducted: deductedAmount,
      newBalance: finalBalance,
    });
  } catch (error: any) {
    console.error('AI chat endpoint error:', error);
    if (deductedAmount > 0 && userRef) {
      try {
        await userRef.set({ walletBalance: initialBalance }, { merge: true });
      } catch (rErr) {
        console.warn('Refund rollback error:', rErr);
      }
    }
    return NextResponse.json({ error: error.message || 'Internal server error' }, { status: 500 });
  }
}
