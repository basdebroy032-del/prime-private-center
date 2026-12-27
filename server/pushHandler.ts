import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import * as webPush from 'web-push';

interface FirebaseAppletConfig {
  projectId: string;
  firestoreDatabaseId: string;
  apiKey: string;
}

export interface NotifyPayload {
  pinHash?: unknown;
  title?: unknown;
  body?: unknown;
  url?: unknown;
  tag?: unknown;
}

let cachedConfig: FirebaseAppletConfig | null = null;

function getFirebaseConfig(): FirebaseAppletConfig | null {
  if (cachedConfig) return cachedConfig;
  try {
    const configPath = path.resolve(process.cwd(), 'firebase-applet-config.json');
    const parsed = JSON.parse(fs.readFileSync(configPath, 'utf8')) as FirebaseAppletConfig;
    if (parsed.projectId && parsed.firestoreDatabaseId && parsed.apiKey) {
      cachedConfig = parsed;
      return parsed;
    }
  } catch {
    return null;
  }
  return null;
}

export function getPushPublicConfig(): { configured: boolean; publicKey: string | null } {
  const pub = process.env.VAPID_PUBLIC_KEY?.trim();
  const priv = process.env.VAPID_PRIVATE_KEY?.trim();
  if (!pub || !priv) {
    return { configured: false, publicKey: null };
  }
  return { configured: true, publicKey: pub };
}

function getFirestoreBaseUrl(cfg: FirebaseAppletConfig): string {
  return `https://firestore.googleapis.com/v1/projects/${cfg.projectId}/databases/${cfg.firestoreDatabaseId}/documents`;
}

/** Verifies the teacher PIN hash directly against Firestore Security Rules (no hash is ever read). */
async function verifyTeacherPinOnFirestore(cfg: FirebaseAppletConfig, pinHash: string): Promise<boolean> {
  if (!/^[a-f0-9]{64}$/.test(pinHash)) return false;
  const nonce = `push_${crypto.randomBytes(8).toString('hex')}`;
  const commitUrl = `https://firestore.googleapis.com/v1/projects/${cfg.projectId}/databases/${cfg.firestoreDatabaseId}/documents:commit?key=${encodeURIComponent(cfg.apiKey)}`;

  const res = await fetch(commitUrl, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      writes: [
        {
          update: {
            name: `projects/${cfg.projectId}/databases/${cfg.firestoreDatabaseId}/documents/auth_proofs/last_action`,
            fields: {
              pinHash: { stringValue: pinHash },
              nonce: { stringValue: nonce },
              targetId: { stringValue: 'notify' },
            },
          },
          updateTransforms: [{ fieldPath: 'updatedAt', setToServerValue: 'REQUEST_TIME' }],
        },
      ],
    }),
  });
  return res.ok;
}

interface StoredSubDoc {
  docId: string;
  endpoint: string;
  p256dh: string;
  auth: string;
}

async function listPushSubscriptions(cfg: FirebaseAppletConfig): Promise<StoredSubDoc[]> {
  const url = `${getFirestoreBaseUrl(cfg)}:runQuery?key=${encodeURIComponent(cfg.apiKey)}`;
  const res = await fetch(url, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      structuredQuery: {
        from: [{ collectionId: 'push_subscriptions' }],
        limit: 200,
      },
    }),
  });
  if (!res.ok) {
    console.error('Failed to query push_subscriptions:', res.status);
    return [];
  }
  const rows = (await res.json().catch(() => [])) as Array<{
    document?: {
      name?: string;
      fields?: {
        endpoint?: { stringValue?: string };
        p256dh?: { stringValue?: string };
        auth?: { stringValue?: string };
      };
    };
  }>;
  const subs: StoredSubDoc[] = [];
  for (const row of Array.isArray(rows) ? rows : []) {
    const d = row.document;
    if (!d) continue;
    const endpoint = d.fields?.endpoint?.stringValue;
    const p256dh = d.fields?.p256dh?.stringValue;
    const auth = d.fields?.auth?.stringValue;
    const docId = d.name?.split('/').pop();
    if (docId && endpoint && endpoint.startsWith('https://') && p256dh && auth) {
      subs.push({ docId, endpoint, p256dh, auth });
    }
  }
  return subs;
}

async function deleteExpiredSubscription(cfg: FirebaseAppletConfig, docId: string): Promise<void> {
  if (!/^[a-f0-9]{64}$/.test(docId)) return;
  const url = `${getFirestoreBaseUrl(cfg)}/push_subscriptions/${docId}?key=${encodeURIComponent(cfg.apiKey)}`;
  await fetch(url, { method: 'DELETE' }).catch(() => {});
}

export async function handlePushNotifyRequest(rawBody: unknown): Promise<{ status: number; body: Record<string, unknown> }> {
  const vapidPublic = process.env.VAPID_PUBLIC_KEY?.trim();
  const vapidPrivate = process.env.VAPID_PRIVATE_KEY?.trim();
  const vapidSubject = process.env.VAPID_SUBJECT?.trim() || 'mailto:admin@primeprivatecenter.example';

  if (!vapidPublic || !vapidPrivate) {
    return { status: 200, body: { ok: false, configured: false, sent: 0 } };
  }

  const cfg = getFirebaseConfig();
  if (!cfg) {
    return { status: 500, body: { error: 'Firebase configuration missing.' } };
  }

  const body = (rawBody && typeof rawBody === 'object' ? rawBody : {}) as NotifyPayload;
  const pinHash = typeof body.pinHash === 'string' ? body.pinHash.trim() : '';
  const authorized = await verifyTeacherPinOnFirestore(cfg, pinHash);
  if (!authorized) {
    return { status: 403, body: { error: 'অননুমোদিত অনুরোধ।' } };
  }

  const title = typeof body.title === 'string' ? body.title.trim().slice(0, 120) : 'প্রাইম প্রাইভেট সেন্টার';
  const text = typeof body.body === 'string' ? body.body.trim().slice(0, 260) : 'নতুন আপডেট যুক্ত হয়েছে।';
  const targetUrl = typeof body.url === 'string' && body.url.startsWith('/') ? body.url : '/';
  const tag = typeof body.tag === 'string' ? body.tag.trim().slice(0, 64) : 'ppc-update';

  webPush.setVapidDetails(vapidSubject, vapidPublic, vapidPrivate);

  const subscriptions = await listPushSubscriptions(cfg);
  if (subscriptions.length === 0) {
    return { status: 200, body: { ok: true, configured: true, sent: 0, total: 0 } };
  }

  const notificationPayload = JSON.stringify({ title, body: text, url: targetUrl, tag });

  let sent = 0;
  let removed = 0;
  let failed = 0;

  await Promise.allSettled(
    subscriptions.map(async (sub) => {
      try {
        await webPush.sendNotification(
          { endpoint: sub.endpoint, keys: { p256dh: sub.p256dh, auth: sub.auth } },
          notificationPayload,
          { TTL: 86_400, urgency: 'high' },
        );
        sent += 1;
      } catch (err) {
        const code = (err as { statusCode?: number })?.statusCode;
        if (code === 404 || code === 410) {
          removed += 1;
          await deleteExpiredSubscription(cfg, sub.docId);
        } else {
          failed += 1;
          console.error('webPush error:', code);
        }
      }
    }),
  );

  return { status: 200, body: { ok: true, configured: true, sent, removed, failed, total: subscriptions.length } };
}
