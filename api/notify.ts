import crypto from 'node:crypto';
import * as webPush from 'web-push';

interface VercelRequest {
  method?: string;
  body?: unknown;
}

interface VercelResponse {
  status: (code: number) => VercelResponse;
  json: (payload: unknown) => void;
  setHeader: (name: string, value: string) => void;
}

const PROJECT_ID = 'gen-lang-client-0120227859';
const DATABASE_ID = 'ai-studio-7c172fff-246c-47ef-9a67-adbaed67e3e6';
const FIREBASE_API_KEY = 'AIzaSyAc3zVHchxuNcaNmBqDV5yB7fTyE75Sd2w';
const DOCS_BASE = `https://firestore.googleapis.com/v1/projects/${PROJECT_ID}/databases/${DATABASE_ID}/documents`;

async function verifyTeacherPin(pinHash: string): Promise<boolean> {
  if (!/^[a-f0-9]{64}$/.test(pinHash)) return false;
  const nonce = `push_${crypto.randomBytes(8).toString('hex')}`;
  const res = await fetch(`${DOCS_BASE}:commit?key=${encodeURIComponent(FIREBASE_API_KEY)}`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      writes: [
        {
          update: {
            name: `projects/${PROJECT_ID}/databases/${DATABASE_ID}/documents/auth_proofs/last_action`,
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

export default async function handler(req: VercelRequest, res: VercelResponse) {
  res.setHeader('Cache-Control', 'no-store');
  if (req.method !== 'POST') {
    res.setHeader('Allow', 'POST');
    res.status(405).json({ error: 'Method not allowed' });
    return;
  }

  const vapidPublic = process.env.VAPID_PUBLIC_KEY?.trim();
  const vapidPrivate = process.env.VAPID_PRIVATE_KEY?.trim();
  const vapidSubject = process.env.VAPID_SUBJECT?.trim() || 'mailto:admin@primeprivatecenter.example';
  if (!vapidPublic || !vapidPrivate) {
    res.status(200).json({ ok: false, configured: false, sent: 0 });
    return;
  }

  const rawBody =
    typeof req.body === 'string'
      ? (() => {
          try {
            return JSON.parse(req.body);
          } catch {
            return null;
          }
        })()
      : req.body;
  const body = (rawBody && typeof rawBody === 'object' ? rawBody : {}) as Record<string, unknown>;
  const pinHash = typeof body.pinHash === 'string' ? body.pinHash.trim() : '';

  if (!(await verifyTeacherPin(pinHash))) {
    res.status(403).json({ error: 'অননুমোদিত অনুরোধ।' });
    return;
  }

  const title = typeof body.title === 'string' ? body.title.trim().slice(0, 120) : 'প্রাইম প্রাইভেট সেন্টার';
  const text = typeof body.body === 'string' ? body.body.trim().slice(0, 260) : 'নতুন আপডেট যুক্ত হয়েছে।';
  const targetUrl = typeof body.url === 'string' && body.url.startsWith('/') ? body.url : '/';
  const tag = typeof body.tag === 'string' ? body.tag.trim().slice(0, 64) : 'ppc-update';

  webPush.setVapidDetails(vapidSubject, vapidPublic, vapidPrivate);

  const listRes = await fetch(`${DOCS_BASE}:runQuery?key=${encodeURIComponent(FIREBASE_API_KEY)}`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      structuredQuery: {
        from: [{ collectionId: 'push_subscriptions' }],
        limit: 200,
      },
    }),
  });
  if (!listRes.ok) {
    console.error('Failed to query push_subscriptions:', listRes.status);
    res.status(502).json({ ok: false, configured: true, error: 'Failed to read subscribers.' });
    return;
  }

  const rows = (await listRes.json().catch(() => [])) as Array<{
    document?: {
      name?: string;
      fields?: {
        endpoint?: { stringValue?: string };
        p256dh?: { stringValue?: string };
        auth?: { stringValue?: string };
      };
    };
  }>;
  const docs = (Array.isArray(rows) ? rows : []).map((r) => r.document).filter((d): d is NonNullable<typeof d> => Boolean(d));
  const payload = JSON.stringify({ title, body: text, url: targetUrl, tag });

  let sent = 0;
  let removed = 0;
  let failed = 0;
  await Promise.allSettled(
    docs.map(async (d) => {
      const endpoint = d.fields?.endpoint?.stringValue;
      const p256dh = d.fields?.p256dh?.stringValue;
      const auth = d.fields?.auth?.stringValue;
      const docId = d.name?.split('/').pop();
      if (!docId || !endpoint || !endpoint.startsWith('https://') || !p256dh || !auth) return;
      try {
        await webPush.sendNotification(
          { endpoint, keys: { p256dh, auth } },
          payload,
          { TTL: 86_400, urgency: 'high' },
        );
        sent += 1;
      } catch (err) {
        const code = (err as { statusCode?: number })?.statusCode;
        if ((code === 404 || code === 410) && /^[a-f0-9]{64}$/.test(docId)) {
          removed += 1;
          await fetch(`${DOCS_BASE}/push_subscriptions/${docId}?key=${encodeURIComponent(FIREBASE_API_KEY)}`, {
            method: 'DELETE',
          }).catch(() => {});
        } else {
          failed += 1;
          console.error('webPush error:', code);
        }
      }
    }),
  );

  res.status(200).json({ ok: true, configured: true, sent, removed, failed, total: docs.length });
}
