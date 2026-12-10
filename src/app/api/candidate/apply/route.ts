import { NextRequest, NextResponse } from 'next/server';
import { db } from '@/lib/firebase/config';
import { doc, setDoc, getDoc, serverTimestamp } from 'firebase/firestore';
import { sendSmtpEmail } from '@/lib/emailSender';
import { classifyApplicationOrigin } from '@/lib/applicationChannel';

export const dynamic = 'force-dynamic';

export async function POST(req: NextRequest) {
  try {
    const body = await req.json();
    const {
      candidateId,
      name,
      email,
      phone,
      whatsapp,
      location,
      source,
      platform,
      submittedFrom,
      referenceId,
      campaignName,
      campaign,
      // Mandatory Documents
      aadhaarNumber = '',
      aadhaarDocument = '',
      aadhaarFileName = '',
      panNumber = '',
      panDocument = '',
      panFileName = '',
      // Optional Supporting Documents (Astro certificates, experience letters, etc.)
      otherDocuments = [],
      specialisations = ['Vedic Jyotish'],
      strongestAreas,
      strongestArea,
      strongestConsultationArea,
      experience = '10+ years',
      bio = '',
      learningBackground = '',
      courseDetails = '',
      idProofType = 'aadhaar',
      idProofNumber = '',
      idProofDocument = '',
      languages = ['Hindi', 'English'],
      theoryScore = 0,
      chartCaseScore = 0,
      aiInterviewScore = 0,
      aiInterviewEvaluation = null,
      theoryAnswers = {},
      theoryQuestionsList = [],
      chartCaseAnalysis = '',
      chartRemedy = '',
      chartEvaluation = null,
      chartCaseTitle = '',
      chartCaseLagna = '',
      chartCaseQuery = '',
      chartCasePlacements = [],
      conversationHistory = [],
      interviewDurationSeconds = 0,
      interviewDurationFormatted = '',
      assessmentDurationSeconds = 0,
      assessmentDurationFormatted = '',
      assessmentLanguage = 'en',
      // Dynamic AI Score & Assessment Settings
      passingThreshold = 75,
      theoryWeight = 35,
      chartCaseWeight = 25,
      aiInterviewWeight = 40,
      isAiDynamicQuestions = false,
      questionCount = 5,
      // Anti-Cheating & Proctoring Metadata
      tabViolations = 0,
      proctorLogs = [],
      isDisqualified = false,
      disqualificationReason = '',
      // 100% Dynamic Custom Form Fields & Declarations
      customFields = [],
      customFieldMap = {},
      declarationsAccepted = false,
      acceptedDeclarations = [],
    } = body;

    if (!name || !phone) {
      return NextResponse.json({
        success: false,
        error: 'Candidate name and phone number are required',
      }, { status: 400 });
    }

    const effectiveId = candidateId || `ast-${Date.now()}-${Math.random().toString(36).substring(2, 7)}`;
    
    // Determine submission source platform (App vs Website)
    const userAgent = (req.headers.get('user-agent') || '').toLowerCase();
    const appHeader = (req.headers.get('x-app-platform') || '').toLowerCase();
    const rawPlatform = String(platform || submittedFrom || appHeader || '').toLowerCase().trim();
    const looksLikeMobileApp =
      rawPlatform === 'app' ||
      rawPlatform.includes('mobile') ||
      rawPlatform === 'ios' ||
      rawPlatform === 'android' ||
      Boolean(body.submittedAt) ||
      String(referenceId || '').startsWith('AP-') ||
      /okhttp|expo|dalvik|cfnetwork/i.test(userAgent);

    const normalizedPlatform: 'app' | 'website' =
      rawPlatform === 'website' || rawPlatform === 'web'
        ? 'website'
        : looksLikeMobileApp
        ? 'app'
        : 'website';
    const normalizedSubmittedFrom = normalizedPlatform === 'app' ? 'Mobile App' : 'Website';

    // Check if candidate already exists in Firestore to retain existing campaign details
    let resolvedSource = source || normalizedSubmittedFrom;
    let resolvedCampaignName = campaignName || campaign || '';
    let existingHadAiOrigin = false;

    if (effectiveId && db) {
      try {
        const existingCandSnap = await getDoc(doc(db, 'candidates', effectiveId));
        if (existingCandSnap.exists()) {
          const existingData = existingCandSnap.data();
          if (
            existingData.applicationChannel === 'ai_agent' ||
            Boolean(existingData.discoveredDate) ||
            Boolean(existingData.campaignName || existingData.campaign)
          ) {
            existingHadAiOrigin = true;
          }
          if (!resolvedSource && existingData.source) {
            resolvedSource = existingData.source;
          }
          if (!resolvedCampaignName && (existingData.campaignName || existingData.campaign)) {
            resolvedCampaignName = existingData.campaignName || existingData.campaign;
          }
        }
      } catch (err) {
        console.warn('Could not read existing candidate doc for campaign preservation:', err);
      }
    }

    const detectedOrigin = existingHadAiOrigin
      ? 'ai_agent'
      : classifyApplicationOrigin({
          platform: normalizedPlatform,
          submittedFrom: normalizedSubmittedFrom,
          source: resolvedSource,
          campaignName: resolvedCampaignName,
          referenceId,
          submittedAt: body.submittedAt,
          directSubmission: body.directSubmission ?? !resolvedCampaignName,
        });
    const isDirectSubmission = detectedOrigin === 'direct_app' || detectedOrigin === 'direct_web';

    // Dynamic Weighted Composite Score Calculation
    const totalWeight = (Number(theoryWeight) || 35) + (Number(chartCaseWeight) || 25) + (Number(aiInterviewWeight) || 40);
    const normalizedTheoryWeight = (Number(theoryWeight) || 35) / totalWeight;
    const normalizedChartWeight = (Number(chartCaseWeight) || 25) / totalWeight;
    const normalizedInterviewWeight = (Number(aiInterviewWeight) || 40) / totalWeight;

    const safeTheory = typeof theoryScore === 'number' && !isNaN(theoryScore) ? theoryScore : Number(theoryScore) || 0;
    const safeChart = typeof chartCaseScore === 'number' && !isNaN(chartCaseScore) ? chartCaseScore : Number(chartCaseScore) || 0;
    const safeInterview = typeof aiInterviewScore === 'number' && !isNaN(aiInterviewScore) ? aiInterviewScore : Number(aiInterviewScore) || 0;

    const calculatedOverall = Math.round(
      (safeTheory * normalizedTheoryWeight) + 
      (safeChart * normalizedChartWeight) + 
      (safeInterview * normalizedInterviewWeight)
    );
    const overallScore = (!isNaN(calculatedOverall) && calculatedOverall >= 0) ? calculatedOverall : 0;

    const isQualifiedByThreshold = !isDisqualified && (overallScore >= (Number(passingThreshold) || 75));

    // Handle large base64 ID document to avoid exceeding Firestore 1MB limit
    const safeIdProofDoc = (typeof idProofDocument === 'string' && idProofDocument.length > 500000)
      ? idProofDocument.slice(0, 500000)
      : idProofDocument;

    const safeAadhaarDoc = (typeof aadhaarDocument === 'string' && aadhaarDocument.length > 500000)
      ? aadhaarDocument.slice(0, 500000)
      : aadhaarDocument || (idProofType === 'aadhaar' ? safeIdProofDoc : '');

    const safePanDoc = (typeof panDocument === 'string' && panDocument.length > 500000)
      ? panDocument.slice(0, 500000)
      : panDocument || (idProofType === 'pan' ? safeIdProofDoc : '');

    const safeOtherDocs = Array.isArray(otherDocuments)
      ? otherDocuments.slice(0, 6).map((d: any, idx: number) => ({
          id: d.id || `doc-${Date.now()}-${idx}`,
          title: d.title || d.name || 'Supporting Document',
          category: d.category || 'Professional Credential',
          document: (typeof d.document === 'string' && d.document.length > 400000) ? d.document.slice(0, 400000) : (d.document || d.fileUrl || ''),
          fileUrl: (typeof d.document === 'string' && d.document.length > 400000) ? d.document.slice(0, 400000) : (d.document || d.fileUrl || ''),
          fileName: d.fileName || 'Document',
          fileSize: d.fileSize || '1 MB',
          uploadedAt: d.uploadedAt || new Date().toISOString(),
        }))
      : [];

    const rawStrongest = strongestAreas ?? strongestConsultationArea ?? strongestArea;
    const normalizedStrongestAreas: string[] = Array.isArray(rawStrongest)
      ? rawStrongest.map((v: any) => String(v || '').trim()).filter(Boolean)
      : typeof rawStrongest === 'string' && rawStrongest.trim()
      ? rawStrongest.split(',').map((s: string) => s.trim()).filter(Boolean)
      : [];
    const strongestAreaText = normalizedStrongestAreas.join(', ');

    const normalizedCustomFields = Array.isArray(customFields)
      ? customFields.slice(0, 40).map((cf: any) => ({
          fieldId: String(cf.fieldId || cf.id || ''),
          sectionId: String(cf.sectionId || ''),
          sectionTitle: String(cf.sectionTitle || ''),
          label: String(cf.label || cf.fieldId || ''),
          type: String(cf.type || 'text'),
          value:
            typeof cf.value === 'string' && cf.value.length > 300000
              ? cf.value.slice(0, 300000)
              : cf.value ?? '',
          fileName: cf.fileName ? String(cf.fileName) : undefined,
        }))
      : [];

    const applicationPayload = {
      id: effectiveId,
      name,
      email: email || '',
      phone: phone || '',
      whatsapp: whatsapp || phone || '',
      location: location || 'India',
      source: resolvedSource || normalizedSubmittedFrom,
      platform: normalizedPlatform,
      submittedFrom: normalizedSubmittedFrom,
      applicationChannel: detectedOrigin,
      directSubmission: isDirectSubmission,
      referenceId: referenceId || '',
      campaignName: resolvedCampaignName || '',
      campaign: resolvedCampaignName || '',
      specialisations: Array.isArray(specialisations) ? specialisations : [specialisations],
      strongestAreas: normalizedStrongestAreas,
      strongestConsultationArea: normalizedStrongestAreas,
      strongestArea: strongestAreaText,
      experience,
      bio,
      learningBackground,
      courseDetails,
      // Government Identity & Compliance Documents
      aadhaarNumber: aadhaarNumber || (idProofType === 'aadhaar' ? idProofNumber : '') || '',
      aadhaarDocument: safeAadhaarDoc,
      aadhaarFileName: aadhaarFileName || 'Aadhaar_Document',
      panNumber: panNumber || (idProofType === 'pan' ? idProofNumber : '') || '',
      panDocument: safePanDoc,
      panFileName: panFileName || 'PAN_Document',
      idProofType: idProofType || 'aadhaar',
      idProofNumber: idProofNumber || aadhaarNumber || panNumber || '',
      idProofDocument: safeIdProofDoc || safeAadhaarDoc || safePanDoc,
      otherDocuments: safeOtherDocs,
      customFields: normalizedCustomFields,
      customFieldMap: customFieldMap && typeof customFieldMap === 'object' ? customFieldMap : {},
      declarationsAccepted: Boolean(declarationsAccepted),
      acceptedDeclarations: Array.isArray(acceptedDeclarations)
        ? acceptedDeclarations.slice(0, 20).map((d: any) => String(d || ''))
        : [],
      declarationsAcceptedAt: declarationsAccepted ? new Date().toISOString() : null,
      languages,
      aiScore: isDisqualified ? 0 : overallScore,
      theoryScore: safeTheory,
      chartCaseScore: safeChart,
      aiInterviewScore: safeInterview,
      // Top-level assessment & interview fields for immediate dashboard access
      chartCaseAnalysis,
      chartRemedy,
      chartEvaluation,
      chartCaseTitle,
      chartCaseLagna,
      chartCaseQuery,
      chartCasePlacements,
      conversationHistory,
      aiInterviewEvaluation,
      theoryAnswers,
      theoryQuestionsList,
      interviewDurationSeconds: Number(interviewDurationSeconds) || 0,
      interviewDurationFormatted: interviewDurationFormatted || (interviewDurationSeconds ? `${Math.floor(interviewDurationSeconds / 60)}m ${interviewDurationSeconds % 60}s` : 'Not recorded'),
      assessmentDurationSeconds: Number(assessmentDurationSeconds) || 0,
      assessmentDurationFormatted: assessmentDurationFormatted || 'Completed',
      assessmentLanguage,
      // Dynamic Score & Threshold Metadata
      passingThreshold: Number(passingThreshold) || 75,
      theoryWeight: Number(theoryWeight) || 35,
      chartCaseWeight: Number(chartCaseWeight) || 25,
      aiInterviewWeight: Number(aiInterviewWeight) || 40,
      isAiDynamicQuestions: Boolean(isAiDynamicQuestions),
      questionCount: Number(questionCount) || 5,
      // Anti-Cheating & Proctoring Fields
      tabViolations: Number(tabViolations) || 0,
      proctorLogs: Array.isArray(proctorLogs) ? proctorLogs : [],
      isDisqualified: Boolean(isDisqualified),
      disqualificationReason: disqualificationReason || '',
      isQualifiedByThreshold,
      lifecycleStatus: isDisqualified ? 'rejected' : 'human-review',
      applicationStatus: isDisqualified 
        ? 'Disqualified (Proctoring Violation / Cheating)' 
        : (isQualifiedByThreshold ? 'Qualified (Under Review)' : 'Review Required'),
      outreachStatus: isDisqualified ? 'Disqualified' : 'Applied & Tested',
      createdAt: new Date().toISOString(),
      appliedAt: new Date().toISOString(),
      updatedAt: serverTimestamp(),
      applicationData: {
        learningBackground,
        courseDetails,
        strongestAreas: normalizedStrongestAreas,
        strongestConsultationArea: normalizedStrongestAreas,
        strongestArea: strongestAreaText,
        idProofType,
        idProofNumber: idProofNumber || aadhaarNumber || panNumber || '',
        aadhaarNumber: aadhaarNumber || (idProofType === 'aadhaar' ? idProofNumber : '') || '',
        aadhaarDocument: safeAadhaarDoc,
        panNumber: panNumber || (idProofType === 'pan' ? idProofNumber : '') || '',
        panDocument: safePanDoc,
        otherDocuments: safeOtherDocs,
        customFields: normalizedCustomFields,
        customFieldMap: customFieldMap && typeof customFieldMap === 'object' ? customFieldMap : {},
        theoryScore: safeTheory,
        chartCaseScore: safeChart,
        aiInterviewScore: safeInterview,
        theoryAnswers,
        theoryQuestionsList,
        chartCaseAnalysis,
        chartRemedy,
        chartEvaluation,
        chartCaseTitle,
        chartCaseLagna,
        chartCaseQuery,
        chartCasePlacements,
        aiInterviewEvaluation,
        conversationHistory,
        interviewDurationSeconds: Number(interviewDurationSeconds) || 0,
        interviewDurationFormatted: interviewDurationFormatted || (interviewDurationSeconds ? `${Math.floor(interviewDurationSeconds / 60)}m ${interviewDurationSeconds % 60}s` : 'Not recorded'),
        assessmentDurationSeconds: Number(assessmentDurationSeconds) || 0,
        assessmentDurationFormatted: assessmentDurationFormatted || 'Completed',
        assessmentLanguage,
        proctoring: {
          tabViolations: Number(tabViolations) || 0,
          proctorLogs: Array.isArray(proctorLogs) ? proctorLogs : [],
          isDisqualified: Boolean(isDisqualified),
          disqualificationReason: disqualificationReason || '',
        },
        scoringConfig: {
          passingThreshold: Number(passingThreshold) || 75,
          theoryWeight: Number(theoryWeight) || 35,
          chartCaseWeight: Number(chartCaseWeight) || 25,
          aiInterviewWeight: Number(aiInterviewWeight) || 40,
          isAiDynamicQuestions: Boolean(isAiDynamicQuestions),
          questionCount: Number(questionCount) || 5,
        }
      },
      history: [
        {
          stage: isDisqualified ? 'Disqualified for Malpractice' : 'Application & Screening Completed',
          timestamp: new Date().toLocaleDateString('en-IN', { day: 'numeric', month: 'short', year: 'numeric' }),
          notes: isDisqualified
            ? `Candidate DISQUALIFIED during online exam. Reason: ${disqualificationReason || '3 Tab switches / unauthorized window loss detected'}. Total Violations: ${tabViolations}.`
            : `Completed Vedic Theory Assessment (${safeTheory}/100, ${theoryWeight}% wt), Blind Kundali Case (${safeChart}/100, ${chartCaseWeight}% wt), and AI Technical Interview (${safeInterview}/100, ${aiInterviewWeight}% wt). Overall Score: ${overallScore}/100 (Threshold: ${passingThreshold}%, Status: ${isQualifiedByThreshold ? 'QUALIFIED' : 'NEEDS REVIEW'}). Proctoring Violations: ${tabViolations}. Question Mode: ${isAiDynamicQuestions ? 'AI Dynamic Random' : 'Curated Bank'} (${questionCount} questions).`,
          actor: isDisqualified ? 'AI Anti-Cheating Proctor Engine' : 'Candidate Self-Service & AI Examiner',
          status: isDisqualified ? 'error' : (isQualifiedByThreshold ? 'success' : 'info'),
        }
      ]
    };

    // Save to Firestore candidates collection and provision astrologer account
    try {
      if (db) {
        const candidateRef = doc(db, 'candidates', effectiveId);
        await setDoc(candidateRef, applicationPayload, { merge: true });

        // Create or update entry in 'astrologers' collection so candidate record exists
        if (email || phone) {
          const astRef = doc(db, 'astrologers', effectiveId);
          await setDoc(astRef, {
            id: effectiveId,
            name,
            email: email || '',
            phone,
            whatsapp: whatsapp || phone || '',
            location: location || 'India',
            city: location || 'India',
            speciality: specialisations[0] || 'Vedic Astrology',
            skills: Array.isArray(specialisations) ? specialisations.join(', ') : (specialisations || 'Vedic Astrology'),
            specialisations: Array.isArray(specialisations) ? specialisations : [specialisations || 'Vedic Astrology'],
            strongestAreas: normalizedStrongestAreas,
            strongestConsultationArea: normalizedStrongestAreas,
            strongestArea: strongestAreaText,
            experience: experience || '5+ Years',
            about: bio || '',
            bio: bio || '',
            qualification: learningBackground || courseDetails || '',
            learningSource: learningBackground || courseDetails || '',
            languages: Array.isArray(languages) ? languages.join(', ') : (languages || 'Hindi, English'),
            isVerified: false,
            isOnline: false, // by default should have offline
            status: 'pending',
            applicationStatus: 'Pending Review',
            tokenNumber: Math.floor(1000 + Math.random() * 9000),
            aadhaarNumber: aadhaarNumber || (idProofType === 'aadhaar' ? idProofNumber : '') || '',
            aadhaarDocument: safeAadhaarDoc,
            aadhaarFileName: aadhaarFileName || 'Aadhaar_Document',
            panNumber: panNumber || (idProofType === 'pan' ? idProofNumber : '') || '',
            panDocument: safePanDoc,
            panFileName: panFileName || 'PAN_Document',
            otherDocuments: safeOtherDocs,
            customFields: normalizedCustomFields,
            customFieldMap: customFieldMap && typeof customFieldMap === 'object' ? customFieldMap : {},
            aiScore: overallScore,
            source: resolvedSource || normalizedSubmittedFrom,
            platform: normalizedPlatform,
            submittedFrom: normalizedSubmittedFrom,
            applicationChannel: detectedOrigin,
            directSubmission: isDirectSubmission,
            referenceId: referenceId || '',
            createdAt: new Date().toISOString(),
            appliedAt: new Date().toISOString(),
          }, { merge: true });
        }
      }
    } catch (dbErr) {
      console.warn('Firestore candidate application save warning:', dbErr);
      // Fallback: If document was too large due to base64 ID proof, retry without the attachment
      try {
        if (db && applicationPayload.idProofDocument) {
          const strippedPayload = { ...applicationPayload, idProofDocument: '[Document Attached - Saved on Staging]' };
          const candidateRef = doc(db, 'candidates', effectiveId);
          await setDoc(candidateRef, strippedPayload, { merge: true });
        }
      } catch (retryErr) {
        console.error('Firestore save retry error:', retryErr);
      }
    }

    // If an email address is provided, dispatch confirmation email via Gmail SMTP
    if (email && email.includes('@')) {
      try {
        const confirmationHtml = `
          <!DOCTYPE html>
          <html lang="en">
          <head>
            <meta charset="utf-8">
            <meta name="viewport" content="width=device-width, initial-scale=1.0">
            <title>Application Received</title>
          </head>
          <body style="margin: 0; padding: 20px; font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, Helvetica, Arial, sans-serif; background-color: #fcfaf8; color: #1e293b;">
            <div style="max-width: 580px; margin: 0 auto; background-color: #ffffff; border: 1px solid #e8dfd8; border-radius: 12px; overflow: hidden; box-shadow: 0 4px 12px rgba(0,0,0,0.03);">
              <div style="background-color: #FFFDFC; padding: 22px 24px 16px 24px; border-bottom: 2px solid #713B32; text-align: center;">
                <a href="https://astroparihar.com" target="_blank" style="text-decoration: none; display: inline-block;">
                  <img src="https://astroparihar.com/astrologo.png" alt="AstroParihar" width="220" style="max-width: 220px; width: 100%; height: auto; display: block; margin: 0 auto; border: 0;" />
                </a>
                <p style="margin: 10px 0 0 0; font-size: 12.5px; color: #713B32; font-weight: 600; letter-spacing: 0.3px;">Astrologer Verification & Onboarding</p>
              </div>
              
              <div style="padding: 26px 28px; line-height: 1.6; color: #1a1a1a;">
                <p style="font-size: 16px; margin-top: 0;">Namaste <strong>${name} Ji</strong> 🙏,</p>
                
                <p>Thank you for completing your self-service profile verification, Vedic knowledge assessment, and AI screening interview for <strong>AstroParihar</strong>.</p>
                
                <div style="background: #f8fafc; border: 1px solid #e2e8f0; border-radius: 8px; padding: 16px; margin: 20px 0;">
                  <h4 style="margin: 0 0 10px 0; color: #1e293b; font-size: 14px; text-transform: uppercase; letter-spacing: 0.05em;">Submission Summary</h4>
                  <ul style="margin: 0; padding-left: 20px; color: #334155; font-size: 14px; line-height: 1.8;">
                    <li><strong>Application ID:</strong> ${effectiveId}</li>
                    <li><strong>Specialisation:</strong> ${Array.isArray(specialisations) ? specialisations.join(', ') : specialisations}</li>
                    ${strongestAreaText ? `<li><strong>Strongest Consultation Area(s) (Ashtadigbandhana):</strong> ${strongestAreaText}</li>` : ''}
                    <li><strong>Theory Assessment:</strong> Completed (${theoryScore}/100)</li>
                    <li><strong>Kundali Chart Case:</strong> Completed (${chartCaseScore}/100)</li>
                    <li><strong>AI Screening Interview:</strong> Completed (${aiInterviewScore}/100)</li>
                    <li><strong>Current Status:</strong> <span style="color: #d97706; font-weight: bold;">Under Human Review</span></li>
                  </ul>
                </div>
                
                <p>Our Astrological Verification Committee is currently reviewing your responses and credentials. Once approved by our team, your astrologer dashboard access will be activated, and you will receive an official welcome notification.</p>
                
                <p style="margin-top: 24px;">Warm regards,<br/>
                <strong>Astrologer Verification & Onboarding Panel</strong><br/>
                AstroParihar</p>
              </div>

              <div style="background-color: #faf7f5; padding: 16px 24px; border-top: 1px solid #ede4dc; font-size: 11.5px; color: #786b63; line-height: 1.5; text-align: center;">
                <p style="margin: 0 0 4px 0;">
                  Official Astrologer Verification & Onboarding Panel · <strong>AstroParihar</strong>
                </p>
                <p style="margin: 0; font-size: 11px; color: #9c8e85;">
                  © 2026 AstroParihar · All rights reserved.
                </p>
              </div>
            </div>
          </body>
          </html>
        `;

        await sendSmtpEmail({
          to: email,
          subject: `Application Received: AstroParihar Astrologer Onboarding (Ref: ${effectiveId})`,
          body: `Namaste ${name} Ji,\n\nThank you for completing your screening for AstroParihar. Your application (Ref: ${effectiveId}) is under review by our Astrological Verification Committee. You will receive an official notification upon approval.\n\nWarm regards,\nAstroParihar Recruitment Team`,
          html: confirmationHtml,
          candidateName: name,
          candidateId: effectiveId,
        });
      } catch (emailErr) {
        console.warn('Application confirmation email dispatch warning:', emailErr);
      }
    }

    return NextResponse.json({
      success: true,
      applicationId: effectiveId,
      message: 'Application and screening assessments submitted successfully for human review.',
      overallScore,
    });
  } catch (error: any) {
    console.error('Apply submission error:', error);
    return NextResponse.json({
      success: false,
      error: error?.message || 'Failed to submit candidate application',
    }, { status: 500 });
  }
}
