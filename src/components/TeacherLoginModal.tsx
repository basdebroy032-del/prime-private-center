import { useEffect, useState, type FormEvent } from 'react';
import { Lock, X } from 'lucide-react';
import { isValidPinFormat } from '../utils/formatters';

interface TeacherLoginModalProps {
  open: boolean;
  onClose: () => void;
  onVerify: (pin: string) => Promise<{ ok: boolean; error?: string }>;
  onOpenChangePin: () => void;
}

export function TeacherLoginModal({
  open,
  onClose,
  onVerify,
  onOpenChangePin,
}: TeacherLoginModalProps) {
  const [pin, setPin] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  useEffect(() => {
    if (open) {
      setPin('');
      setError(null);
      setSubmitting(false);
    }
  }, [open]);

  if (!open) return null;

  async function handleSubmit(e: FormEvent) {
    e.preventDefault();
    const cleaned = pin.trim();
    if (!isValidPinFormat(cleaned)) {
      setError('পিন ৪ থেকে ৮ সংখ্যার হতে হবে (শুধু ইংরেজি সংখ্যা)।');
      return;
    }
    setSubmitting(true);
    setError(null);
    try {
      const result = await onVerify(cleaned);
      if (!result.ok) {
        setError(result.error ?? 'ভুল পিন! অনুগ্রহ করে আবার চেষ্টা করুন।');
      } else {
        setPin('');
        onClose();
      }
    } catch {
      setError('সার্ভারের সাথে সংযোগে সমস্যা হয়েছে। আবার চেষ্টা করুন।');
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 backdrop-blur-sm p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="teacher-login-title"
    >
      <div className="w-full max-w-md rounded-2xl border border-slate-700/80 bg-[#0d1321] p-6 shadow-2xl">
        <div className="flex items-start justify-between gap-4 mb-5">
          <div className="flex items-center gap-3">
            <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-cyan-500/15 border border-cyan-500/30 text-cyan-300">
              <Lock className="w-5 h-5" aria-hidden="true" />
            </div>
            <div>
              <h2 id="teacher-login-title" className="text-lg font-semibold text-white">
                শিক্ষক / অ্যাডমিন লগইন
              </h2>
              <p className="text-xs text-slate-400">
                পড়া, বাড়ির কাজ ও নোটিশ সম্পাদনা করতে পিন দিন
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

        <form onSubmit={handleSubmit} className="space-y-4">
          <div>
            <label htmlFor="teacher-pin-input" className="block text-sm font-medium text-slate-200 mb-1.5">
              গোপন পিন
            </label>
            <input
              id="teacher-pin-input"
              type="password"
              inputMode="numeric"
              autoComplete="current-password"
              autoFocus
              maxLength={8}
              value={pin}
              onChange={(e) => setPin(e.target.value.replace(/[^0-9]/g, ''))}
              placeholder="যেমন: 1234"
              className="w-full rounded-xl border border-slate-700 bg-[#070a10] px-4 py-3 text-base tracking-[0.25em] text-white placeholder:tracking-normal placeholder:text-slate-500 focus:border-cyan-400 focus:outline-none focus-visible:ring-2 focus-visible:ring-cyan-400/40 font-latin"
            />
            <p className="text-xs text-slate-400 mt-2">
              ডিফল্ট পিন: <span className="font-latin font-semibold text-slate-200">1234</span> (ভিতরে লগইন করে পরিবর্তন করা যাবে)
            </p>
          </div>

          {error && (
            <p role="alert" className="rounded-lg border border-rose-500/40 bg-rose-500/10 px-3.5 py-2.5 text-sm text-rose-200">
              {error}
            </p>
          )}

          <div className="flex items-center justify-between pt-1">
            <button
              type="button"
              onClick={onOpenChangePin}
              className="text-xs text-cyan-300 hover:text-cyan-200 underline underline-offset-4 cursor-pointer"
            >
              পিন পরিবর্তন করতে চান?
            </button>
          </div>

          <div className="flex items-center justify-end gap-2.5 pt-2">
            <button
              type="button"
              onClick={onClose}
              className="rounded-lg border border-slate-700 px-4 py-2.5 text-sm font-medium text-slate-200 hover:bg-slate-800 transition-colors cursor-pointer"
            >
              বাতিল
            </button>
            <button
              type="submit"
              disabled={submitting}
              className="rounded-lg bg-cyan-500 hover:bg-cyan-400 disabled:opacity-60 px-5 py-2.5 text-sm font-semibold text-slate-950 transition-colors cursor-pointer"
            >
              {submitting ? 'যাচাই হচ্ছে...' : 'লগইন করুন'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
