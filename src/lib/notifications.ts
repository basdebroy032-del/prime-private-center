import { deleteDoc, doc, serverTimestamp, setDoc } from 'firebase/firestore';
import { db } from './firebase';

const NOTIF_PREF_KEY = 'ppc_notifications_enabled_v1';

export interface PushConfigStatus {
  configured: boolean;
  publicKey: string | null;
}

export function isNotificationSupported(): boolean {
  return typeof window !== 'undefined' && 'Notification' in window;
}

export function getSavedNotificationPref(): boolean {
  try {
    return localStorage.getItem(NOTIF_PREF_KEY) === '1';
  } catch {
    return false;
  }
}

export function saveNotificationPref(enabled: boolean): void {
  try {
    localStorage.setItem(NOTIF_PREF_KEY, enabled ? '1' : '0');
  } catch {
    // Ignore storage quota / privacy mode errors
  }
}

async function sha256Hex(value: string): Promise<string> {
  const encoded = new TextEncoder().encode(value);
  const digest = await crypto.subtle.digest('SHA-256', encoded);
  return Array.from(new Uint8Array(digest))
    .map((b) => b.toString(16).padStart(2, '0'))
    .join('');
}

function urlBase64ToUint8Array(base64String: string): Uint8Array<ArrayBuffer> {
  const padding = '='.repeat((4 - (base64String.length % 4)) % 4);
  const base64 = (base64String + padding).replace(/-/g, '+').replace(/_/g, '/');
  const rawData = window.atob(base64);
  const buffer = new ArrayBuffer(rawData.length);
  const outputArray = new Uint8Array(buffer);
  for (let i = 0; i < rawData.length; i++) {
    outputArray[i] = rawData.charCodeAt(i);
  }
  return outputArray;
}

export async function fetchPushConfig(): Promise<PushConfigStatus> {
  try {
    const res = await fetch('/api/push-config');
    if (!res.ok) return { configured: false, publicKey: null };
    const data = (await res.json()) as { configured?: boolean; publicKey?: string | null };
    return {
      configured: Boolean(data.configured && data.publicKey),
      publicKey: data.publicKey ?? null,
    };
  } catch {
    return { configured: false, publicKey: null };
  }
}

/** Shows an immediate browser/PWA notification with the Prime Private Center logo. */
export async function showLocalNotification(title: string, body: string, tag = 'ppc-live'): Promise<boolean> {
  if (!isNotificationSupported() || Notification.permission !== 'granted') {
    return false;
  }

  const options: NotificationOptions = {
    body,
    icon: '/icons/icon-192x192.png',
    badge: '/icons/icon-192x192.png',
    tag,
    data: { url: '/' },
  };

  try {
    if ('serviceWorker' in navigator) {
      const reg = await navigator.serviceWorker.ready;
      if (reg && typeof reg.showNotification === 'function') {
        await reg.showNotification(title, options);
        return true;
      }
    }
  } catch {
    // Fall back to Notification constructor below
  }

  try {
    new Notification(title, options);
    return true;
  } catch {
    return false;
  }
}

/** Enables browser notifications and registers Web Push subscription when VAPID is configured. */
export async function enableNotifications(): Promise<{
  ok: boolean;
  backgroundPush: boolean;
  error?: string;
}> {
  if (!isNotificationSupported()) {
    return {
      ok: false,
      backgroundPush: false,
      error: 'এই ব্রাউজারে নোটিফিকেশন সাপোর্ট করে না। Android Chrome ব্যবহার করুন।',
    };
  }

  const permission = await Notification.requestPermission();
  if (permission !== 'granted') {
    saveNotificationPref(false);
    return {
      ok: false,
      backgroundPush: false,
      error: 'নোটিফিকেশন অনুমতি বন্ধ আছে। ব্রাউজার সেটিংস থেকে Allow করুন।',
    };
  }

  saveNotificationPref(true);

  let backgroundPush = false;
  const pushCfg = await fetchPushConfig();
  if (pushCfg.configured && pushCfg.publicKey && 'serviceWorker' in navigator && 'PushManager' in window) {
    try {
      const reg = await navigator.serviceWorker.ready;
      let subscription = await reg.pushManager.getSubscription();
      if (!subscription) {
        subscription = await reg.pushManager.subscribe({
          userVisibleOnly: true,
          applicationServerKey: urlBase64ToUint8Array(pushCfg.publicKey),
        });
      }
      const subJson = subscription.toJSON();
      const endpoint = subJson.endpoint;
      const p256dh = subJson.keys?.p256dh;
      const auth = subJson.keys?.auth;
      if (endpoint && p256dh && auth) {
        const docId = await sha256Hex(endpoint);
        await setDoc(doc(db, 'push_subscriptions', docId), {
          endpoint,
          p256dh,
          auth,
          updatedAt: serverTimestamp(),
        });
        backgroundPush = true;
      }
    } catch {
      backgroundPush = false;
    }
  }

  return { ok: true, backgroundPush };
}

/** Disables notifications locally and removes any active Web Push subscription from Firestore. */
export async function disableNotifications(): Promise<void> {
  saveNotificationPref(false);
  if ('serviceWorker' in navigator && 'PushManager' in window) {
    try {
      const reg = await navigator.serviceWorker.ready;
      const sub = await reg.pushManager.getSubscription();
      if (sub) {
        const endpoint = sub.endpoint;
        await sub.unsubscribe().catch(() => {});
        const docId = await sha256Hex(endpoint);
        await deleteDoc(doc(db, 'push_subscriptions', docId)).catch(() => {});
      }
    } catch {
      // Ignore cleanup errors
    }
  }
}

export interface PushBroadcastResult {
  ok: boolean;
  configured: boolean;
  sent: number;
  failed: number;
  total: number;
}

/** Ensures an already-enabled device keeps its Web Push subscription registered in Firestore. */
export async function syncPushSubscriptionIfEnabled(): Promise<boolean> {
  if (
    !isNotificationSupported() ||
    Notification.permission !== 'granted' ||
    !getSavedNotificationPref()
  ) {
    return false;
  }

  const pushCfg = await fetchPushConfig();
  if (!pushCfg.configured || !pushCfg.publicKey || !('serviceWorker' in navigator) || !('PushManager' in window)) {
    return false;
  }

  try {
    const reg = await navigator.serviceWorker.ready;
    let subscription = await reg.pushManager.getSubscription();
    if (!subscription) {
      subscription = await reg.pushManager.subscribe({
        userVisibleOnly: true,
        applicationServerKey: urlBase64ToUint8Array(pushCfg.publicKey),
      });
    }
    const subJson = subscription.toJSON();
    const endpoint = subJson.endpoint;
    const p256dh = subJson.keys?.p256dh;
    const auth = subJson.keys?.auth;
    if (endpoint && p256dh && auth) {
      const docId = await sha256Hex(endpoint);
      await setDoc(doc(db, 'push_subscriptions', docId), {
        endpoint,
        p256dh,
        auth,
        updatedAt: serverTimestamp(),
      });
      return true;
    }
  } catch {
    return false;
  }
  return false;
}

/** Triggers a background Web Push broadcast from the server when a teacher saves any update. */
export async function triggerPushBroadcast(
  pinHash: string,
  title: string,
  body: string,
  tag: string,
): Promise<PushBroadcastResult> {
  try {
    const res = await fetch('/api/notify', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ pinHash, title, body, url: '/', tag }),
    });
    if (!res.ok) {
      return { ok: false, configured: true, sent: 0, failed: 0, total: 0 };
    }
    const data = (await res.json()) as {
      ok?: boolean;
      configured?: boolean;
      sent?: number;
      failed?: number;
      total?: number;
    };
    return {
      ok: Boolean(data.ok),
      configured: Boolean(data.configured),
      sent: typeof data.sent === 'number' ? data.sent : 0,
      failed: typeof data.failed === 'number' ? data.failed : 0,
      total: typeof data.total === 'number' ? data.total : 0,
    };
  } catch {
    return { ok: false, configured: true, sent: 0, failed: 0, total: 0 };
  }
}
