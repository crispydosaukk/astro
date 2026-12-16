import { adminDb, adminMessaging } from './firebase/admin';
import { db as clientDb } from './firebase/config';
import {
  collection,
  doc,
  getDoc,
  getDocs,
  setDoc,
  deleteDoc,
  query,
  orderBy,
  limit,
} from 'firebase/firestore';

import {
  DEFAULT_APP_NOTIFICATION_SETTINGS_SCREEN,
  DEFAULT_NOTIFICATION_CATEGORIES,
  sanitizeNotificationConfig,
  type AppNotificationSettingsScreenConfig,
  type DynamicNotificationCategory,
  type NotificationDeliveryMode,
  type NotificationPriority,
} from './notificationTemplatesConfig';

export type BuiltInNotificationCategory =
  | 'horoscope'
  | 'panchang'
  | 'consultation'
  | 'offers'
  | 'remedies'
  | 'system';

export type NotificationCategory = string;

export type NotificationAudience = 'all' | 'specific';
export type { NotificationDeliveryMode, NotificationPriority, DynamicNotificationCategory };

export interface UserNotificationPreferences {
  enabled: boolean;
  horoscope: boolean;
  panchang: boolean;
  consultation: boolean;
  offers: boolean;
  remedies: boolean;
  system: boolean;
  sound: boolean;
  vibration: boolean;
  quietHoursEnabled: boolean;
  quietStart: string;
  quietEnd: string;
  [key: string]: boolean | string | undefined;
}

export const DEFAULT_NOTIFICATION_PREFERENCES: UserNotificationPreferences = {
  enabled: true,
  horoscope: true,
  panchang: true,
  consultation: true,
  offers: true,
  remedies: true,
  system: true,
  sound: true,
  vibration: true,
  quietHoursEnabled: false,
  quietStart: '22:00',
  quietEnd: '07:00',
};

export interface NotificationDeliveryStats {
  totalTargets: number;
  pushAttempted: number;
  pushDelivered: number;
  pushFailed: number;
  expoDelivered: number;
  fcmDelivered: number;
  errorDetail?: string;
}

export interface AppNotificationItem {
  id: string;
  title: string;
  subtitle?: string;
  body: string;
  ctaText?: string;
  deliveryMode: NotificationDeliveryMode;
  category: NotificationCategory;
  audience: NotificationAudience;
  recipientUids: string[];
  recipientNames?: string[];
  imageUrl?: string;
  actionRoute?: string;
  priority: NotificationPriority;
  createdAt: string;
  createdAtMs: number;
  sentBy?: string;
  stats: NotificationDeliveryStats;
}

export interface PushTokenRecord {
  id: string;
  uid?: string;
  phone?: string;
  name?: string;
  portal?: 'customer' | 'astrologer';
  expoPushToken?: string;
  nativeToken?: string;
  platform: 'ios' | 'android' | 'web';
  deviceName?: string;
  active: boolean;
  updatedAt: string;
}

export interface SendNotificationPayload {
  title: string;
  subtitle?: string;
  body: string;
  ctaText?: string;
  deliveryMode?: NotificationDeliveryMode;
  category: NotificationCategory;
  audience: NotificationAudience;
  targetPortal?: 'customer' | 'astrologer';
  recipientUids?: string[];
  recipientNames?: string[];
  imageUrl?: string;
  actionRoute?: string;
  priority?: NotificationPriority;
  sentBy?: string;
}

const NOTIFICATIONS_COLLECTION = 'app_notifications';
const PUSH_TOKENS_COLLECTION = 'app_push_tokens';
const USERS_COLLECTION = 'users';

function hasValidAdminCreds(): boolean {
  return true;
}

function isExpoToken(token?: string): boolean {
  if (!token || typeof token !== 'string') return false;
  return token.startsWith('ExponentPushToken[') || token.startsWith('ExpoPushToken[');
}

function isLikelyFcmToken(token?: string): boolean {
  if (!token || typeof token !== 'string') return false;
  const trimmed = token.trim();
  if (isExpoToken(trimmed)) return false;
  // Exclude raw 64-char hex APNs device tokens; Firebase FCM registration tokens are longer (~140+ chars)
  if (/^[0-9a-fA-F]{64}$/.test(trimmed)) return false;
  return trimmed.length >= 80;
}

export async function exchangeApnsTokenForFcm(apnsToken: string): Promise<string | null> {
  if (!apnsToken || !/^[0-9a-fA-F]{64}$/.test(apnsToken.trim())) return null;
  try {
    const { getApps } = await import('firebase-admin/app');
    const apps = getApps();
    if (!apps || apps.length === 0) return null;
    const app = apps[0];
    const credential = app.options.credential as any;
    if (!credential || typeof credential.getAccessToken !== 'function') return null;
    const tokenObj = await credential.getAccessToken();
    if (!tokenObj?.access_token) return null;

    for (const sandbox of [false, true]) {
      const resp = await fetch('https://iid.googleapis.com/iid/v1:batchImport', {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${tokenObj.access_token}`,
          access_token_auth: 'true',
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          application: 'com.astroparihar.astroapp',
          sandbox,
          apns_tokens: [apnsToken.trim()],
        }),
      });
      if (resp.ok) {
        const data = (await resp.json()) as any;
        const res = data?.results?.[0];
        if (res?.status === 'OK' && typeof res?.registration_token === 'string') {
          return res.registration_token;
        }
      }
    }
  } catch (err) {
    console.warn('[notifications] failed to exchange APNs token for FCM:', err);
  }
  return null;
}

function sanitizeDocId(raw: string): string {
  return raw.replace(/[^a-zA-Z0-9_-]/g, '_').slice(0, 120);
}

async function listDocs(colName: string, maxItems = 150): Promise<Record<string, any>[]> {
  if (hasValidAdminCreds()) {
    try {
      const snap = await adminDb.collection(colName).limit(maxItems).get();
      return snap.docs.map((d: any) => ({ id: d.id, ...d.data() }));
    } catch (err) {
      console.warn(`[notifications] adminDb listDocs(${colName}) failed, trying client SDK:`, err);
    }
  }
  if (clientDb) {
    try {
      const snap = await getDocs(collection(clientDb, colName));
      return snap.docs.slice(0, maxItems).map((d) => ({ id: d.id, ...d.data() }));
    } catch (err) {
      console.warn(`[notifications] clientDb listDocs(${colName}) failed:`, err);
    }
  }
  return [];
}

async function readDoc(colName: string, docId: string): Promise<Record<string, any> | null> {
  if (hasValidAdminCreds()) {
    try {
      const snap = await adminDb.collection(colName).doc(docId).get();
      if (snap.exists) return { id: snap.id, ...snap.data() };
      return null;
    } catch (err) {
      console.warn(`[notifications] adminDb readDoc(${colName}/${docId}) failed:`, err);
    }
  }
  if (clientDb) {
    try {
      const snap = await getDoc(doc(clientDb, colName, docId));
      if (snap.exists()) return { id: snap.id, ...snap.data() };
    } catch (err) {
      console.warn(`[notifications] clientDb readDoc(${colName}/${docId}) failed:`, err);
    }
  }
  return null;
}

async function writeDoc(colName: string, docId: string, data: Record<string, any>, merge = true): Promise<void> {
  if (hasValidAdminCreds()) {
    try {
      await adminDb.collection(colName).doc(docId).set(data, { merge });
      return;
    } catch (err) {
      console.warn(`[notifications] adminDb writeDoc(${colName}/${docId}) failed, trying client SDK:`, err);
    }
  }
  if (clientDb) {
    await setDoc(doc(clientDb, colName, docId), data, { merge });
    return;
  }
  throw new Error('Firestore database not initialized');
}

async function removeDoc(colName: string, docId: string): Promise<void> {
  if (hasValidAdminCreds()) {
    try {
      await adminDb.collection(colName).doc(docId).delete();
      return;
    } catch (err) {
      console.warn(`[notifications] adminDb removeDoc(${colName}/${docId}) failed, trying client SDK:`, err);
    }
  }
  if (clientDb) {
    await deleteDoc(doc(clientDb, colName, docId));
  }
}

export async function registerDevicePushToken(input: {
  uid?: string;
  phone?: string;
  name?: string;
  portal?: 'customer' | 'astrologer';
  hasActiveAstrologerSession?: boolean;
  expoPushToken?: string;
  nativeToken?: string;
  platform: 'ios' | 'android' | 'web';
  deviceName?: string;
}): Promise<PushTokenRecord> {
  let finalNativeToken = input.nativeToken || '';

  // If iOS registered with Apple's 64-char APNs device token, automatically exchange it for an FCM registration token
  if (input.platform === 'ios' && /^[0-9a-fA-F]{64}$/.test(finalNativeToken.trim())) {
    try {
      const convertedFcm = await exchangeApnsTokenForFcm(finalNativeToken);
      if (convertedFcm) {
        finalNativeToken = convertedFcm;
      }
    } catch (err) {
      console.warn('[notifications] APNs to FCM exchange error in registerDevicePushToken:', err);
    }
  }

  const resolvedPortal: 'customer' | 'astrologer' =
    input.portal === 'astrologer' ||
    String(input.uid || '').startsWith('astro_')
      ? 'astrologer'
      : 'customer';

  const tokenSeed = input.expoPushToken || finalNativeToken || input.uid || `anon_${Date.now()}`;
  const docId = sanitizeDocId(
    input.uid
      ? resolvedPortal === 'astrologer'
        ? `astro_${input.uid}_${input.platform}`
        : `${input.uid}_${input.platform}`
      : tokenSeed
  );
  const nowIso = new Date().toISOString();

  const record: PushTokenRecord = {
    id: docId,
    uid: input.uid || '',
    phone: input.phone || '',
    name: input.name || '',
    portal: resolvedPortal,
    expoPushToken: input.expoPushToken || '',
    nativeToken: finalNativeToken,
    platform: input.platform || 'ios',
    deviceName: input.deviceName || '',
    active: true,
    updatedAt: nowIso,
  };

  await writeDoc(PUSH_TOKENS_COLLECTION, docId, record, true);

  // If a customer signs in on a device where NO astrologer session is active,
  // automatically deactivate any stale astrologer token records holding this physical device's token.
  if (
    resolvedPortal === 'customer' &&
    input.hasActiveAstrologerSession === false &&
    (record.expoPushToken || record.nativeToken || input.nativeToken)
  ) {
    await unregisterDevicePushToken({
      portal: 'astrologer',
      expoPushToken: record.expoPushToken || undefined,
      nativeToken: record.nativeToken || input.nativeToken || undefined,
    }).catch(() => {});
  }

  // Mirror latest push tokens onto users/{uid} when logged into customer portal
  if (input.uid && resolvedPortal !== 'astrologer') {
    try {
      const userPatch: Record<string, any> = {
        pushPlatform: record.platform,
        pushUpdatedAt: nowIso,
        pushTokenActive: true,
        lastPortal: resolvedPortal,
      };
      if (record.expoPushToken) userPatch.expoPushToken = record.expoPushToken;
      if (record.nativeToken) userPatch.fcmToken = record.nativeToken;
      await writeDoc(USERS_COLLECTION, input.uid, userPatch, true);
    } catch (err) {
      console.warn('[notifications] failed mirroring token to user doc:', err);
    }
  }

  return record;
}

export async function unregisterDevicePushToken(input: {
  uid?: string;
  phone?: string;
  portal?: 'customer' | 'astrologer' | 'all';
  expoPushToken?: string;
  nativeToken?: string;
}): Promise<{ deactivated: number }> {
  const targetPortal = input.portal || 'all';
  const targetUid = String(input.uid || '').trim();
  const targetPhoneDigits = String(input.phone || '').replace(/\D/g, '').slice(-10);
  const targetExpo = String(input.expoPushToken || '').trim();
  let targetNative = String(input.nativeToken || '').trim();

  if (/^[0-9a-fA-F]{64}$/.test(targetNative)) {
    const converted = await exchangeApnsTokenForFcm(targetNative).catch(() => null);
    if (converted) targetNative = converted;
  }

  if (!targetUid && !targetPhoneDigits && !targetExpo && !targetNative) {
    return { deactivated: 0 };
  }

  const nowIso = new Date().toISOString();
  const tokenDocs = await listDocs(PUSH_TOKENS_COLLECTION, 500);
  let deactivated = 0;

  for (const t of tokenDocs) {
    if (t.active === false) continue;

    const docUid = String(t.uid || '').trim();
    const docPhoneDigits = String(t.phone || '').replace(/\D/g, '').slice(-10);
    const docExpo = String(t.expoPushToken || '').trim();
    const docNative = String(t.nativeToken || '').trim();
    const docPortal: 'customer' | 'astrologer' =
      t.portal === 'astrologer' || docUid.startsWith('astro_') || String(t.id || '').startsWith('astro_')
        ? 'astrologer'
        : 'customer';

    if (targetPortal !== 'all' && docPortal !== targetPortal) {
      // For astrologer cleanup by uid/token, also catch legacy un-tagged docs sharing the UID or token
      const isExplicitAstroToken =
        targetPortal === 'astrologer' &&
        (Boolean(targetUid && (docUid === targetUid || docUid === `astro_${targetUid}`)) ||
          String(t.name || '').toLowerCase() === 'astrologer');
      if (!isExplicitAstroToken) continue;
    }

    const tokenMatches =
      Boolean(targetExpo && docExpo && docExpo === targetExpo) ||
      Boolean(targetNative && docNative && docNative === targetNative);
    const accountMatches =
      Boolean(
        targetUid &&
          (docUid === targetUid ||
            docUid === `astro_${targetUid}` ||
            (targetPhoneDigits && docUid === `astro_${targetPhoneDigits}`))
      ) ||
      Boolean(targetPhoneDigits && docPhoneDigits && docPhoneDigits === targetPhoneDigits);

    if (tokenMatches || accountMatches) {
      await writeDoc(
        PUSH_TOKENS_COLLECTION,
        t.id,
        {
          active: false,
          unregisteredAt: nowIso,
          updatedAt: nowIso,
        },
        true
      ).catch(() => {});
      deactivated += 1;
    }
  }

  // Also clear fallback tokens on matching users/{uid} docs so sendDynamicNotification cannot fall back to stale user docs
  const userDocs = await listDocs(USERS_COLLECTION, 500);
  for (const u of userDocs) {
    const uid = String(u.id || u.uid || '').trim();
    if (!uid) continue;
    const uPhoneDigits = String(u.phone || '').replace(/\D/g, '').slice(-10);
    const uExpo = String(u.expoPushToken || '').trim();
    const uFcm = String(u.fcmToken || '').trim();

    const tokenMatches =
      Boolean(targetExpo && uExpo && uExpo === targetExpo) ||
      Boolean(targetNative && uFcm && uFcm === targetNative);
    const uidMatches =
      Boolean(targetUid && (uid === targetUid || uid === `astro_${targetUid}`)) ||
      Boolean(
        targetPortal !== 'astrologer' &&
          targetPhoneDigits &&
          uPhoneDigits &&
          uPhoneDigits === targetPhoneDigits
      );

    if (tokenMatches || uidMatches) {
      if (targetPortal === 'astrologer') {
        await writeDoc(
          USERS_COLLECTION,
          uid,
          {
            astrologerPushActive: false,
            ...(uid === targetUid || uid.startsWith('astro_')
              ? { expoPushToken: '', fcmToken: '', pushTokenActive: false }
              : {}),
            pushUpdatedAt: nowIso,
          },
          true
        ).catch(() => {});
      } else {
        await writeDoc(
          USERS_COLLECTION,
          uid,
          {
            expoPushToken: '',
            fcmToken: '',
            pushTokenActive: false,
            pushUpdatedAt: nowIso,
          },
          true
        ).catch(() => {});
      }
    }
  }

  return { deactivated };
}

export async function getUserNotificationPreferences(uid?: string): Promise<UserNotificationPreferences> {
  if (!uid) return DEFAULT_NOTIFICATION_PREFERENCES;
  const userDoc = await readDoc(USERS_COLLECTION, uid);
  if (userDoc?.notificationPreferences && typeof userDoc.notificationPreferences === 'object') {
    return {
      ...DEFAULT_NOTIFICATION_PREFERENCES,
      ...userDoc.notificationPreferences,
    };
  }
  return DEFAULT_NOTIFICATION_PREFERENCES;
}

export async function saveUserNotificationPreferences(
  uid: string,
  preferences: Partial<UserNotificationPreferences>
): Promise<UserNotificationPreferences> {
  const merged: UserNotificationPreferences = {
    ...DEFAULT_NOTIFICATION_PREFERENCES,
    ...preferences,
  };
  await writeDoc(
    USERS_COLLECTION,
    uid,
    {
      notificationPreferences: merged,
      notificationPreferencesUpdatedAt: new Date().toISOString(),
    },
    true
  );
  return merged;
}

export async function updateUserNotificationState(input: {
  uid: string;
  action: 'markRead' | 'markAllRead' | 'delete' | 'clearAll';
  notificationId?: string;
  notificationIds?: string[];
}): Promise<{ readIds: string[]; deletedIds: string[] }> {
  const userDoc = (await readDoc(USERS_COLLECTION, input.uid)) || {};
  const readSet = new Set<string>(Array.isArray(userDoc.notificationReadIds) ? userDoc.notificationReadIds : []);
  const delSet = new Set<string>(Array.isArray(userDoc.notificationDeletedIds) ? userDoc.notificationDeletedIds : []);

  if (input.action === 'markRead' && input.notificationId) {
    readSet.add(input.notificationId);
  } else if (input.action === 'markAllRead' && Array.isArray(input.notificationIds)) {
    input.notificationIds.forEach((id) => readSet.add(id));
  } else if (input.action === 'delete' && input.notificationId) {
    delSet.add(input.notificationId);
    readSet.add(input.notificationId);
  } else if (input.action === 'clearAll' && Array.isArray(input.notificationIds)) {
    input.notificationIds.forEach((id) => {
      delSet.add(id);
      readSet.add(id);
    });
  }

  const readIds = Array.from(readSet).slice(-500);
  const deletedIds = Array.from(delSet).slice(-500);

  await writeDoc(
    USERS_COLLECTION,
    input.uid,
    {
      notificationReadIds: readIds,
      notificationDeletedIds: deletedIds,
    },
    true
  );

  return { readIds, deletedIds };
}

export async function getAllNotifications(maxItems = 100): Promise<AppNotificationItem[]> {
  let raw: Record<string, any>[] = [];
  if (hasValidAdminCreds()) {
    try {
      const snap = await adminDb
        .collection(NOTIFICATIONS_COLLECTION)
        .orderBy('createdAtMs', 'desc')
        .limit(maxItems)
        .get();
      raw = snap.docs.map((d: any) => ({ id: d.id, ...d.data() }));
    } catch {
      raw = await listDocs(NOTIFICATIONS_COLLECTION, maxItems);
    }
  } else if (clientDb) {
    try {
      const q = query(
        collection(clientDb, NOTIFICATIONS_COLLECTION),
        orderBy('createdAtMs', 'desc'),
        limit(maxItems)
      );
      const snap = await getDocs(q);
      raw = snap.docs.map((d) => ({ id: d.id, ...d.data() }));
    } catch {
      raw = await listDocs(NOTIFICATIONS_COLLECTION, maxItems);
    }
  }

  return raw
    .map((d) => ({
      id: String(d.id),
      title: String(d.title || ''),
      subtitle: d.subtitle ? String(d.subtitle) : undefined,
      body: String(d.body || ''),
      ctaText: d.ctaText ? String(d.ctaText) : undefined,
      deliveryMode: (d.deliveryMode || 'push_and_inapp') as NotificationDeliveryMode,
      category: (d.category || 'system') as NotificationCategory,
      audience: (d.audience || 'all') as NotificationAudience,
      recipientUids: Array.isArray(d.recipientUids) ? d.recipientUids : [],
      recipientNames: Array.isArray(d.recipientNames) ? d.recipientNames : [],
      imageUrl: d.imageUrl || undefined,
      actionRoute: d.actionRoute || undefined,
      priority: (d.priority || 'normal') as NotificationPriority,
      createdAt: String(d.createdAt || new Date().toISOString()),
      createdAtMs: Number(d.createdAtMs || Date.parse(d.createdAt || '') || Date.now()),
      sentBy: d.sentBy || 'Admin',
      stats: d.stats || {
        totalTargets: 0,
        pushAttempted: 0,
        pushDelivered: 0,
        pushFailed: 0,
        expoDelivered: 0,
        fcmDelivered: 0,
      },
    }))
    .sort((a, b) => b.createdAtMs - a.createdAtMs);
}

export async function getDynamicNotificationAppConfig(): Promise<{
  categories: DynamicNotificationCategory[];
  settingsScreen: AppNotificationSettingsScreenConfig;
}> {
  try {
    const configDoc = await readDoc('app_notifications_config', 'templates_and_categories');
    if (configDoc) {
      const sanitized = sanitizeNotificationConfig(configDoc as any);
      return {
        categories: sanitized.categories,
        settingsScreen: sanitized.settingsScreen,
      };
    }
  } catch (err) {
    console.warn('[notifications] Failed loading dynamic app notification config:', err);
  }
  return {
    categories: DEFAULT_NOTIFICATION_CATEGORIES,
    settingsScreen: DEFAULT_APP_NOTIFICATION_SETTINGS_SCREEN,
  };
}

export async function getDynamicNotificationCategories(): Promise<DynamicNotificationCategory[]> {
  const cfg = await getDynamicNotificationAppConfig();
  return cfg.categories;
}

export async function getCustomerNotifications(uid?: string, phone?: string): Promise<{
  notifications: AppNotificationItem[];
  readIds: string[];
  deletedIds: string[];
  preferences: UserNotificationPreferences;
  categories: DynamicNotificationCategory[];
  settingsScreen: AppNotificationSettingsScreenConfig;
}> {
  const [all, userDoc, appConfig] = await Promise.all([
    getAllNotifications(80),
    uid ? readDoc(USERS_COLLECTION, uid) : Promise.resolve(null),
    getDynamicNotificationAppConfig(),
  ]);

  const readIds: string[] = Array.isArray(userDoc?.notificationReadIds) ? userDoc.notificationReadIds : [];
  const deletedIds: string[] = Array.isArray(userDoc?.notificationDeletedIds) ? userDoc.notificationDeletedIds : [];
  const delSet = new Set(deletedIds);

  const preferences: UserNotificationPreferences = {
    ...DEFAULT_NOTIFICATION_PREFERENCES,
    sound: appConfig.settingsScreen.defaultSoundEnabled,
    vibration: appConfig.settingsScreen.defaultVibrationEnabled,
    quietHoursEnabled: appConfig.settingsScreen.defaultQuietHoursEnabled,
    quietStart: appConfig.settingsScreen.quietHoursStart,
    quietEnd: appConfig.settingsScreen.quietHoursEnd,
    ...(userDoc?.notificationPreferences || {}),
  };

  const cleanPhone = (phone || '').replace(/\D/g, '');
  const phoneUid = cleanPhone ? `phone_${cleanPhone}` : '';

  const filtered = all.filter((n) => {
    if (delSet.has(n.id)) return false;
    if (n.deliveryMode === 'push_only') return false;
    if (n.audience === 'all') return true;
    if (!uid && !cleanPhone) return false;
    return n.recipientUids.some((target) => {
      if (uid && target === uid) return true;
      if (phoneUid && target === phoneUid) return true;
      if (cleanPhone && target.replace(/\D/g, '') === cleanPhone) return true;
      return false;
    });
  });

  return {
    notifications: filtered,
    readIds,
    deletedIds,
    preferences,
    categories: appConfig.categories,
    settingsScreen: appConfig.settingsScreen,
  };
}

export async function getAdminNotificationOverview() {
  const [notifications, tokenDocs, userDocs] = await Promise.all([
    getAllNotifications(100),
    listDocs(PUSH_TOKENS_COLLECTION, 500),
    listDocs(USERS_COLLECTION, 500),
  ]);

  const activeTokens = tokenDocs.filter((t) => t.active !== false && (t.expoPushToken || t.nativeToken));
  const iosDevices = activeTokens.filter((t) => t.platform === 'ios').length;
  const androidDevices = activeTokens.filter((t) => t.platform === 'android').length;

  const tokenByUid = new Map<string, boolean>();
  activeTokens.forEach((t) => {
    if (t.uid) tokenByUid.set(String(t.uid), true);
  });

  const users = userDocs
    .map((u) => {
      const uid = String(u.id || u.uid || '');
      const hasPush = Boolean(tokenByUid.get(uid) || u.expoPushToken || u.fcmToken);
      return {
        uid,
        name: String(u.name || u.fullName || u.displayName || 'Seeker'),
        phone: String(u.phone || u.phoneNumber || ''),
        email: String(u.email || ''),
        hasPushToken: hasPush,
        platform: String(u.pushPlatform || ''),
      };
    })
    .filter((u) => u.uid)
    .sort((a, b) => Number(b.hasPushToken) - Number(a.hasPushToken));

  return {
    notifications,
    users,
    stats: {
      totalSent: notifications.length,
      totalDevices: activeTokens.length,
      iosDevices,
      androidDevices,
      totalUsers: users.length,
    },
  };
}

export async function deleteNotificationById(id: string): Promise<void> {
  await removeDoc(NOTIFICATIONS_COLLECTION, id);
}

async function dispatchExpoPush(
  tokens: string[],
  payload: {
    id: string;
    title: string;
    subtitle?: string;
    body: string;
    ctaText?: string;
    category: NotificationCategory;
    actionRoute?: string;
    targetRole?: string;
    imageUrl?: string;
    priority: NotificationPriority;
  }
): Promise<{ delivered: number; failed: number; invalidTokens: string[] }> {
  let delivered = 0;
  let failed = 0;
  const invalidTokens: string[] = [];

  const customImageUrl =
    payload.imageUrl && payload.imageUrl.trim().length > 0
      ? payload.imageUrl.trim()
      : undefined;

  for (let i = 0; i < tokens.length; i += 100) {
    const chunk = tokens.slice(i, i + 100);
    const messages = chunk.map((to) => ({
      to,
      sound: 'default',
      title: payload.title,
      ...(payload.subtitle ? { subtitle: payload.subtitle } : {}),
      body: payload.body,
      priority: payload.priority === 'high' ? 'high' : 'default',
      interruptionLevel: payload.priority === 'high' ? 'time-sensitive' : 'active',
      ...(customImageUrl
        ? { mutableContent: true, richContent: { image: customImageUrl } }
        : {}),
      channelId: 'astroparihar_default',
      data: {
        notificationId: payload.id,
        category: payload.category,
        actionRoute: payload.actionRoute || '/notifications-screen',
        targetRole: payload.targetRole || '',
        imageUrl: payload.imageUrl || '',
        subtitle: payload.subtitle || '',
        ctaText: payload.ctaText || '',
      },
    }));

    try {
      const res = await fetch('https://exp.host/--/api/v2/push/send', {
        method: 'POST',
        headers: {
          Accept: 'application/json',
          'Accept-encoding': 'gzip, deflate',
          'Content-Type': 'application/json',
        },
        body: JSON.stringify(messages),
      });
      const json = await res.json();
      const tickets: any[] = Array.isArray(json?.data) ? json.data : [];
      tickets.forEach((ticket, idx) => {
        if (ticket?.status === 'ok') {
          delivered += 1;
        } else {
          failed += 1;
          if (ticket?.details?.error === 'DeviceNotRegistered') {
            invalidTokens.push(chunk[idx]);
          }
        }
      });
      if (tickets.length === 0 && !res.ok) {
        failed += chunk.length;
      }
    } catch (err) {
      console.warn('[notifications] Expo push batch error:', err);
      failed += chunk.length;
    }
  }

  return { delivered, failed, invalidTokens };
}

async function dispatchFcmPush(
  tokens: string[],
  payload: {
    id: string;
    title: string;
    subtitle?: string;
    body: string;
    ctaText?: string;
    category: NotificationCategory;
    actionRoute?: string;
    targetRole?: string;
    imageUrl?: string;
    priority: NotificationPriority;
  }
): Promise<{ delivered: number; failed: number; invalidTokens: string[]; errorDetail?: string }> {
  if (tokens.length === 0) {
    return { delivered: 0, failed: 0, invalidTokens: [] };
  }
  if (!hasValidAdminCreds()) {
    return {
      delivered: 0,
      failed: tokens.length,
      invalidTokens: [],
      errorDetail: 'Firebase Admin credentials missing or invalid in server environment',
    };
  }

  let delivered = 0;
  let failed = 0;
  let errorDetail: string | undefined;
  const invalidTokens: string[] = [];

  // Only attach a right-side/expanded image when the admin explicitly provides a custom Banner Image URL
  const customImageUrl =
    payload.imageUrl && payload.imageUrl.trim().length > 0
      ? payload.imageUrl.trim()
      : undefined;

  // Dispatch directly via adminMessaging.send() in parallel to avoid HTTP/2 multicast proxy issues
  const results = await Promise.all(
    tokens.map(async (token) => {
      try {
        await adminMessaging.send({
          token,
          notification: {
            title: payload.title,
            body: payload.subtitle ? `${payload.subtitle} — ${payload.body}` : payload.body,
            ...(customImageUrl ? { imageUrl: customImageUrl } : {}),
          },
          data: {
            notificationId: payload.id,
            category: payload.category,
            actionRoute: payload.actionRoute || '/notifications-screen',
            targetRole: payload.targetRole || '',
            subtitle: payload.subtitle || '',
            ctaText: payload.ctaText || '',
            imageUrl: payload.imageUrl || '',
          },
          android: {
            priority: payload.priority === 'high' ? 'high' : 'normal',
            notification: {
              channelId: 'astroparihar_default',
              icon: 'notification_icon',
              color: '#C9A84C',
              sound: 'default',
              priority: 'max',
              visibility: 'public',
              defaultSound: true,
              defaultVibrateTimings: true,
              ...(customImageUrl ? { imageUrl: customImageUrl } : {}),
            },
          },
          apns: {
            headers: {
              'apns-priority': payload.priority === 'high' ? '10' : '5',
            },
            payload: {
              aps: {
                sound: 'default',
                mutableContent: Boolean(payload.imageUrl),
                alert: {
                  title: payload.title,
                  ...(payload.subtitle ? { subtitle: payload.subtitle } : {}),
                  body: payload.body,
                },
              },
            },
          },
        });
        return { success: true, token };
      } catch (err: any) {
        console.warn('[notifications] FCM send error for token:', err);
        const code = String(err?.code || '');
        const msg = String(err?.message || err || '');
        const isUnregistered =
          code.includes('registration-token-not-registered') ||
          code.includes('invalid-registration-token') ||
          /NotRegistered|Requested entity was not found|UNREGISTERED/i.test(msg);
        return { success: false, token, isUnregistered, error: msg };
      }
    })
  );

  results.forEach((r) => {
    if (r.success) {
      delivered += 1;
    } else {
      failed += 1;
      if (r.isUnregistered && r.token) {
        invalidTokens.push(r.token);
      }
      if (!errorDetail && r.error) {
        errorDetail = r.error;
      }
    }
  });

  return { delivered, failed, invalidTokens, errorDetail };
}

export async function sendDynamicNotification(
  input: SendNotificationPayload
): Promise<AppNotificationItem> {
  const nowMs = Date.now();
  const id = `notif_${nowMs}_${Math.random().toString(36).slice(2, 7)}`;
  const recipientUids = input.audience === 'specific' ? (input.recipientUids || []).filter(Boolean) : [];
  const recipientNames = input.audience === 'specific' ? (input.recipientNames || []).filter(Boolean) : [];
  const priority: NotificationPriority = input.priority || 'high';
  const deliveryMode: NotificationDeliveryMode = input.deliveryMode || 'push_and_inapp';

  const notification: AppNotificationItem = {
    id,
    title: input.title.trim(),
    subtitle: input.subtitle?.trim() || '',
    body: input.body.trim(),
    ctaText: input.ctaText?.trim() || '',
    deliveryMode,
    category: input.category || 'system',
    audience: input.audience || 'all',
    recipientUids,
    recipientNames,
    imageUrl: input.imageUrl?.trim() || '',
    actionRoute: input.actionRoute?.trim() || '/notifications-screen',
    priority,
    createdAt: new Date(nowMs).toISOString(),
    createdAtMs: nowMs,
    sentBy: input.sentBy || 'Admin',
    stats: {
      totalTargets: 0,
      pushAttempted: 0,
      pushDelivered: 0,
      pushFailed: 0,
      expoDelivered: 0,
      fcmDelivered: 0,
    },
  };

  // 1. Persist notification first so history & in-app inbox see it immediately
  await writeDoc(NOTIFICATIONS_COLLECTION, id, notification, false);

  // 2. Collect eligible push tokens (respecting audience & user category preferences)
  const [tokenDocs, userDocs] = await Promise.all([
    listDocs(PUSH_TOKENS_COLLECTION, 500),
    listDocs(USERS_COLLECTION, 500),
  ]);

  if (deliveryMode === 'inapp_only') {
    notification.stats = {
      totalTargets: input.audience === 'specific' ? recipientUids.length : userDocs.length,
      pushAttempted: 0,
      pushDelivered: 0,
      pushFailed: 0,
      expoDelivered: 0,
      fcmDelivered: 0,
    };
    await writeDoc(NOTIFICATIONS_COLLECTION, id, { stats: notification.stats }, true);
    return notification;
  }

  const userPrefsByUid = new Map<string, UserNotificationPreferences>();
  userDocs.forEach((u) => {
    const uid = String(u.id || u.uid || '');
    if (uid) {
      userPrefsByUid.set(uid, {
        ...DEFAULT_NOTIFICATION_PREFERENCES,
        ...(u.notificationPreferences || {}),
      });
    }
  });

  const targetUidSet = new Set(recipientUids);
  const targetCleanPhones = new Set(recipientUids.map((r) => r.replace(/\D/g, '')).filter(Boolean));

  const expoTokens = new Set<string>();
  const fcmTokens = new Set<string>();

  const shouldDeliverToUid = (uid?: string, phone?: string): boolean => {
    if (input.audience === 'specific') {
      const clean = (phone || '').replace(/\D/g, '');
      const matched =
        (uid && targetUidSet.has(uid)) ||
        (clean && targetCleanPhones.has(clean));
      if (!matched) return false;
    }

    if (uid && userPrefsByUid.has(uid)) {
      const prefs = userPrefsByUid.get(uid)!;
      if (!prefs.enabled) return false;
      if (input.category !== 'system' && prefs[input.category] === false) return false;
    }
    return true;
  };

  // Tokens from app_push_tokens collection
  for (const t of tokenDocs) {
    if (t.active === false) continue;
    if (input.targetPortal === 'astrologer' && t.portal === 'customer') continue;
    if (input.targetPortal === 'customer' && t.portal === 'astrologer') continue;
    if (!shouldDeliverToUid(t.uid, t.phone)) continue;

    if (isExpoToken(t.expoPushToken)) {
      expoTokens.add(t.expoPushToken);
    } else if (isLikelyFcmToken(t.nativeToken) && (t.platform === 'android' || t.platform === 'ios')) {
      fcmTokens.add(t.nativeToken);
    } else if (t.platform === 'ios' && /^[0-9a-fA-F]{64}$/.test((t.nativeToken || '').trim())) {
      const converted = await exchangeApnsTokenForFcm(t.nativeToken);
      if (converted) {
        fcmTokens.add(converted);
        writeDoc(PUSH_TOKENS_COLLECTION, t.id, { nativeToken: converted }, true).catch(() => { });
      }
    }
  }

  // Fallback: tokens stored directly on user docs
  for (const u of userDocs) {
    const uid = String(u.id || u.uid || '');
    if (u.pushTokenActive === false) continue;
    if (input.targetPortal === 'astrologer' && (u.astrologerPushActive === false || u.lastPortal === 'customer')) {
      continue;
    }
    if (!shouldDeliverToUid(uid, u.phone)) continue;

    if (isExpoToken(u.expoPushToken)) {
      expoTokens.add(u.expoPushToken);
    } else if (isLikelyFcmToken(u.fcmToken) && (u.pushPlatform === 'android' || u.pushPlatform === 'ios')) {
      fcmTokens.add(u.fcmToken);
    } else if (u.pushPlatform === 'ios' && /^[0-9a-fA-F]{64}$/.test((u.fcmToken || '').trim())) {
      const converted = await exchangeApnsTokenForFcm(u.fcmToken);
      if (converted) {
        fcmTokens.add(converted);
        writeDoc(USERS_COLLECTION, uid, { fcmToken: converted }, true).catch(() => { });
      }
    }
  }

  const expoList = Array.from(expoTokens);
  const fcmList = Array.from(fcmTokens);
  const pushAttempted = expoList.length + fcmList.length;

  // 3. Dispatch lock-screen pushes in parallel
  const [expoRes, fcmRes] = await Promise.all([
    expoList.length > 0
      ? dispatchExpoPush(expoList, {
        id,
        title: notification.title,
        subtitle: notification.subtitle,
        body: notification.body,
        ctaText: notification.ctaText,
        category: notification.category,
        actionRoute: notification.actionRoute,
        targetRole: input.targetPortal || '',
        imageUrl: notification.imageUrl,
        priority,
      })
      : Promise.resolve({ delivered: 0, failed: 0, invalidTokens: [] as string[] }),
    fcmList.length > 0
      ? dispatchFcmPush(fcmList, {
        id,
        title: notification.title,
        subtitle: notification.subtitle,
        body: notification.body,
        ctaText: notification.ctaText,
        category: notification.category,
        actionRoute: notification.actionRoute,
        targetRole: input.targetPortal || '',
        imageUrl: notification.imageUrl,
        priority,
      })
      : Promise.resolve({
        delivered: 0,
        failed: 0,
        invalidTokens: [] as string[],
        errorDetail: undefined as string | undefined,
      }),
  ]);

  // Deactivate stale Expo tokens
  if (expoRes.invalidTokens.length > 0) {
    const invalidSet = new Set(expoRes.invalidTokens);
    for (const t of tokenDocs) {
      if (t.expoPushToken && invalidSet.has(t.expoPushToken)) {
        await writeDoc(PUSH_TOKENS_COLLECTION, t.id, { active: false }, true).catch(() => { });
      }
    }
  }

  // Deactivate stale / uninstalled FCM tokens so NotRegistered devices stop failing repeatedly
  if (fcmRes.invalidTokens.length > 0) {
    const invalidFcmSet = new Set(fcmRes.invalidTokens);
    for (const t of tokenDocs) {
      if (t.nativeToken && invalidFcmSet.has(t.nativeToken)) {
        await writeDoc(PUSH_TOKENS_COLLECTION, t.id, { active: false, staleReason: 'NotRegistered' }, true).catch(() => { });
      }
    }
    for (const u of userDocs) {
      const uid = String(u.id || u.uid || '');
      if (uid && u.fcmToken && invalidFcmSet.has(u.fcmToken)) {
        await writeDoc(USERS_COLLECTION, uid, { fcmToken: '' }, true).catch(() => { });
      }
    }
  }

  notification.stats = {
    totalTargets: input.audience === 'specific' ? recipientUids.length : Math.max(userDocs.length, pushAttempted),
    pushAttempted,
    pushDelivered: expoRes.delivered + fcmRes.delivered,
    pushFailed: expoRes.failed + fcmRes.failed,
    expoDelivered: expoRes.delivered,
    fcmDelivered: fcmRes.delivered,
    ...(fcmRes.errorDetail ? { errorDetail: fcmRes.errorDetail } : {}),
  };

  await writeDoc(NOTIFICATIONS_COLLECTION, id, { stats: notification.stats }, true);

  return notification;
}
