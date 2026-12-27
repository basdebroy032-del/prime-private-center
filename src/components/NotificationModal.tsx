import { useEffect, useState } from 'react';
import { Bell, BellOff, CheckCircle2, Loader2, RefreshCw, Send, X } from 'lucide-react';
import {
  disableNotifications,
  enableNotifications,
  fetchPushConfig,
  isNotificationSupported,
  showLocalNotification,
  triggerPushBroadcast,
} from '../lib/notifications';
import { toBengaliDigits } from '../utils/formatters';

interface NotificationModalProps {
  open: boolean;
  enabled: boolean;
  teacherPinHash?: string | null;
  onClose: () => void;
  onStatusChange: (enabled: boolean) => void;
}

export function NotificationModal({
  open,
  enabled,
  teacherPinHash,
  onClose,
  onStatusChange,
}: NotificationModalProps) {
  const [busy, setBusy] = useState(false);
  const [testing, setTesting] = useState(false);
  const [broadcastTesting, setBroadcastTesting] = useState(false);
  const [pushReady, setPushReady] = useState<boolean | null>(null);
  const [message, setMessage] = useState<{ text: string; tone: 'ok' | 'err' } | null>(null);

  useEffect(() => {
    if (!open) return;
    setMessage(null);
    void fetchPushConfig().then((cfg) => setPushReady(cfg.configured));
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open, onClose]);

  if (!open) return null;

  const supported = isNotificationSupported();

  async function handleEnable() {
    setBusy(true);
    setMessage(null);
    const result = await enableNotifications();
    setBusy(false);
    if (!result.ok) {
      setMessage({ text: result.error || 'নোটিফিকেশন চালু করা যায়নি।', tone: 'err' });
      onStatusChange(false);
      return;
    }
    onStatusChange(true);
    setMessage({
      text: result.backgroundPush
        ? 'তাৎক্ষণিক ও ব্যাকগ্রাউন্ড (অ্যাপ বন্ধ থাকলেও) দুটি নোটিফিকেশনই চালু হয়েছে!'
        : 'তাৎক্ষণিক নোটিফিকেশন চালু হয়েছে! (অ্যাপ বন্ধ থাকলেও Push পেতে Vercel-এ VAPID Key যোগ করুন।)',
      tone: 'ok',
    });
  }

  async function handleDisable() {
    setBusy(true);
    setMessage(null);
    await disableNotifications();
    setBusy(false);
    onStatusChange(false);
    setMessage({ text: 'নোটিফিকেশন বন্ধ করা হয়েছে।', tone: 'ok' });
  }

  async function handleTest() {
    setTesting(true);
    const shown = await showLocalNotification(
      'প্রাইম প্রাইভেট সেন্টার',
      'টেস্ট সফল! নতুন নোটিশ বা পড়া দিলে ঠিক এভাবেই নোটিফিকেশন আসবে।',
      `ppc-test-${Date.now()}`,
    );
    setTesting(false);
    setMessage(
      shown
        ? { text: 'এই ফোনে টেস্ট নোটিফিকেশন পাঠানো হয়েছে। উপরের বার দেখুন!', tone: 'ok' }
        : { text: 'আগে নোটিফিকেশন চালু করে অনুমতি দিন।', tone: 'err' },
    );
  }

  async function handleBroadcastTest() {
    if (!teacherPinHash) return;
    setBroadcastTesting(true);
    setMessage(null);
    const result = await triggerPushBroadcast(
      teacherPinHash,
      'প্রাইম প্রাইভেট সেন্টার — টেস্ট',
      'সব ফোনে বাংলা নোটিফিকেশন ঠিকভাবে পৌঁছাচ্ছে!',
      `ppc-btest-${Date.now()}`,
    );
    setBroadcastTesting(false);
    if (!result.configured) {
      setMessage({ text: 'সার্ভারে VAPID Key সেট করা নেই।', tone: 'err' });
    } else if (result.ok && result.sent > 0) {
      setMessage({
        text: `${toBengaliDigits(result.sent)}টি যুক্ত ফোনে টেস্ট নোটিফিকেশন পাঠানো হয়েছে।`,
        tone: 'ok',
      });
    } else if (result.ok && result.total === 0) {
      setMessage({ text: 'কোনো ফোনে এখনো নোটিফিকেশন চালু করা হয়নি।', tone: 'err' });
    } else {
      setMessage({ text: 'নোটিফিকেশন পাঠাতে সমস্যা হয়েছে। আবার চেষ্টা করুন।', tone: 'err' });
    }
  }

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 backdrop-blur-sm p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="notif-modal-title"
    >
      <div className="w-full max-w-md rounded-2xl border border-slate-700/80 bg-[#0d1321] p-6 shadow-2xl">
        <div className="flex items-start justify-between gap-3 mb-4">
          <div className="flex items-center gap-3">
            <div className="flex h-10 w-10 items-center justify-center rounded-xl border border-cyan-500/30 bg-cyan-500/15 text-cyan-300">
              <Bell className="w-5 h-5" aria-hidden="true" />
            </div>
            <div>
              <h2 id="notif-modal-title" className="text-lg font-semibold text-white">
                নোটিফিকেশন সেটিংস
              </h2>
              <p className="text-xs text-slate-400">
                নতুন নোটিশ, পড়া বা পরীক্ষা দিলে সাথে সাথে জানুন
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="বন্ধ করুন"
            className="rounded-lg p-1.5 text-slate-400 hover:text-white hover:bg-slate-800 transition-colors cursor-pointer"
          >
            <X className="w-5 h-5" aria-hidden="true" />
          </button>
        </div>

        <div className="space-y-2.5 mb-4 rounded-xl border border-slate-800 bg-[#070a10]/80 p-3.5 text-xs sm:text-sm">
          <div className="flex items-center justify-between gap-2">
            <span className="text-slate-300">তাৎক্ষণিক নোটিফিকেশন (অ্যাপ চালু থাকলে)</span>
            <span className={enabled ? 'text-emerald-300 font-medium' : 'text-slate-500'}>
              {enabled ? 'চালু' : 'বন্ধ'}
            </span>
          </div>
          <div className="flex items-center justify-between gap-2 border-t border-slate-800/80 pt-2.5">
            <span className="text-slate-300">ব্যাকগ্রাউন্ড Push (অ্যাপ বন্ধ থাকলেও)</span>
            <span className={pushReady ? (enabled ? 'text-emerald-300 font-medium' : 'text-cyan-300') : 'text-amber-300'}>
              {pushReady === null ? '...' : pushReady ? (enabled ? 'চালু' : 'প্রস্তুত') : 'Key বাকি'}
            </span>
          </div>
        </div>

        {!supported && (
          <p className="mb-4 rounded-xl border border-amber-500/40 bg-amber-950/50 px-3.5 py-2.5 text-xs text-amber-100">
            এই ব্রাউজারটি নোটিফিকেশন সাপোর্ট করে না। অনুগ্রহ করে Android Chrome ব্যবহার করুন।
          </p>
        )}

        {message && (
          <p
            role="status"
            className={`mb-4 flex items-start gap-2 rounded-xl border px-3.5 py-2.5 text-xs leading-relaxed ${
              message.tone === 'ok'
                ? 'border-emerald-500/40 bg-emerald-950/50 text-emerald-100'
                : 'border-rose-500/40 bg-rose-950/50 text-rose-100'
            }`}
          >
            {message.tone === 'ok' && <CheckCircle2 className="w-4 h-4 shrink-0 mt-0.5 text-emerald-300" aria-hidden="true" />}
            <span>{message.text}</span>
          </p>
        )}

        <div className="space-y-2.5">
          {enabled ? (
            <>
              <button
                type="button"
                disabled={testing}
                onClick={handleTest}
                className="w-full inline-flex items-center justify-center gap-2 rounded-xl bg-cyan-500 hover:bg-cyan-400 disabled:opacity-60 px-4 py-2.5 text-sm font-semibold text-slate-950 transition-colors cursor-pointer"
              >
                {testing ? <Loader2 className="w-4 h-4 animate-spin" aria-hidden="true" /> : <Send className="w-4 h-4" aria-hidden="true" />}
                এই ফোনে টেস্ট দেখান
              </button>
              {teacherPinHash && (
                <button
                  type="button"
                  disabled={broadcastTesting}
                  onClick={handleBroadcastTest}
                  className="w-full inline-flex items-center justify-center gap-2 rounded-xl border border-cyan-500/40 bg-cyan-500/10 hover:bg-cyan-500/20 disabled:opacity-60 px-4 py-2.5 text-sm font-semibold text-cyan-200 transition-colors cursor-pointer"
                >
                  {broadcastTesting ? <Loader2 className="w-4 h-4 animate-spin" aria-hidden="true" /> : <Send className="w-4 h-4" aria-hidden="true" />}
                  সবার ফোনে টেস্ট পাঠান
                </button>
              )}
              <button
                type="button"
                disabled={busy}
                onClick={handleEnable}
                className="w-full inline-flex items-center justify-center gap-2 rounded-xl border border-slate-700 hover:bg-slate-800 disabled:opacity-60 px-4 py-2.5 text-xs font-medium text-slate-200 transition-colors cursor-pointer"
              >
                <RefreshCw className="w-3.5 h-3.5" aria-hidden="true" />
                এই ফোনটি পুনরায় যুক্ত করুন
              </button>
              <button
                type="button"
                disabled={busy}
                onClick={handleDisable}
                className="w-full inline-flex items-center justify-center gap-2 rounded-xl border border-slate-800 hover:bg-slate-900 disabled:opacity-60 px-4 py-2 text-xs font-medium text-slate-400 hover:text-slate-200 transition-colors cursor-pointer"
              >
                <BellOff className="w-3.5 h-3.5" aria-hidden="true" />
                নোটিফিকেশন বন্ধ করুন
              </button>
            </>
          ) : (
            <button
              type="button"
              disabled={busy || !supported}
              onClick={handleEnable}
              className="w-full inline-flex items-center justify-center gap-2 rounded-xl bg-cyan-500 hover:bg-cyan-400 disabled:opacity-50 px-4 py-2.5 text-sm font-semibold text-slate-950 transition-colors cursor-pointer"
            >
              {busy ? <Loader2 className="w-4 h-4 animate-spin" aria-hidden="true" /> : <Bell className="w-4 h-4" aria-hidden="true" />}
              নোটিফিকেশন চালু করুন
            </button>
          )}
        </div>

        <p className="mt-4 text-[11px] leading-relaxed text-slate-400">
          নোটিফিকেশন না দেখালে ফোনের <span className="text-slate-200">Settings → Apps → Chrome → Notifications</span> চালু ও Battery <span className="text-slate-200">No restrictions</span> দিন।
        </p>
      </div>
    </div>
  );
}
