export type ApplicationOrigin = 'direct_app' | 'direct_web' | 'ai_agent';

const AI_DISCOVERY_SOURCES = [
  'google places',
  'justdial',
  'web search',
  'web discovery',
  'ai discovery',
  'ai agent',
  'ai outreach',
  'sulekha',
  'urbanpro',
  'instagram',
  'youtube',
  'facebook',
  'linkedin',
  'directory',
  'bulk import',
  'csv import',
  'manual entry',
];

/**
 * Deterministically classify whether an applicant/astrologer record came from:
 * - 'direct_app': Direct submission from AstroParihar Mobile App
 * - 'direct_web': Direct submission from Website /apply form (without AI campaign attribution)
 * - 'ai_agent'  : AI Discovery Scraper, AI Campaign, or AI Agent Outreach funnel
 */
export function classifyApplicationOrigin(
  rec: Record<string, any> | null | undefined
): ApplicationOrigin {
  if (!rec || typeof rec !== 'object') return 'ai_agent';

  const explicit = String(rec.applicationChannel || '').toLowerCase().trim();
  if (explicit === 'direct_app') return 'direct_app';
  if (explicit === 'direct_web') return 'direct_web';
  if (explicit === 'ai_agent') return 'ai_agent';

  const platform = String(rec.platform || '').toLowerCase().trim();
  const submittedFrom = String(rec.submittedFrom || '').toLowerCase().trim();
  const sourceLower = String(rec.source || '').toLowerCase().trim();
  const campaign = String(rec.campaignName || rec.campaign || '').trim();
  const refId = String(rec.referenceId || '').trim();

  // 1. Mobile App submissions are always Direct App unless explicitly flagged as ai_agent
  if (
    platform === 'app' ||
    submittedFrom.includes('mobile app') ||
    submittedFrom === 'app' ||
    sourceLower === 'mobile app' ||
    sourceLower === 'app' ||
    refId.startsWith('AP-') ||
    Boolean(rec.submittedAt)
  ) {
    return 'direct_app';
  }

  // 2. Explicit AI Discovery / AI Campaign attribution stays in AI Agent Dashboard
  const isKnownAiSource = AI_DISCOVERY_SOURCES.some((k) => sourceLower.includes(k));
  if (campaign || isKnownAiSource || (rec.discoveredDate && !rec.directSubmission && platform !== 'website')) {
    return 'ai_agent';
  }

  // 3. Website direct submission (/apply without AI campaign)
  if (
    platform === 'website' ||
    platform === 'web' ||
    submittedFrom.includes('website') ||
    submittedFrom === 'web' ||
    Boolean(rec.directSubmission) ||
    sourceLower === 'website' ||
    sourceLower === 'web' ||
    sourceLower === 'direct intake' ||
    sourceLower === 'admin panel'
  ) {
    return 'direct_web';
  }

  // 4. Existing managed astrologer records without AI discovery/outreach metadata
  // default to Website/Direct so Admin Probation & Applications never lose legacy records.
  if (
    !campaign &&
    !rec.discoveredDate &&
    !rec.outreachStatus &&
    !sourceLower &&
    Boolean(rec.approvedAt || rec.isVerified || rec.tokenNumber)
  ) {
    return 'direct_web';
  }

  // 5. Default for candidate pipeline records without web/app direct signals
  return 'ai_agent';
}

export function isDirectApplicationRecord(
  rec: Record<string, any> | null | undefined
): boolean {
  const origin = classifyApplicationOrigin(rec);
  return origin === 'direct_app' || origin === 'direct_web';
}

export function isAiAgentCandidateRecord(
  rec: Record<string, any> | null | undefined
): boolean {
  return classifyApplicationOrigin(rec) === 'ai_agent';
}

export function formatOriginLabel(origin: ApplicationOrigin): string {
  if (origin === 'direct_app') return 'Mobile App';
  if (origin === 'direct_web') return 'Website';
  return 'AI Agent';
}
