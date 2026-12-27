import { useEffect, useState, type FormEvent } from 'react';
import { KeyRound, X } from 'lucide-react';
import { isValidPinFormat } from '../utils/formatters';

interface ChangePinModalProps {
  open: boolean;
  onClose: () => void;
  onChangePin: (
    currentPin: string,
    newPin: string,
  ) => Promise<{ ok: boolean; error?: string }>;
}

export function ChangePinModal({ open, onClose, onChangePin }: ChangePinModalProps) {
  const [currentPin, setCurrentPin] = useState('');
  const [newPin, setNewPin] = useState('');
  const [confirmPin, setConfirmPin] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  useEffect(() => {
    if (open) {
      setCurrentPin('');
      setNewPin('');
      setConfirmPin('');
      setError(null);
      setSubmitting(false);
    }
  }, [open]);

  if (!open) return null;

  async function handleSubmit(e: FormEvent) {
    e.preventDefault();
    if (!isValidPinFormat(currentPin)) {
      setError('বর্তমান পিন ৪ থেকে ৮ সংখ্যার হতে হবে।');
      return;
    }
    if (!isValidPinFormat(newPin)) {
      setError('নতুন পিন ৪ থেকে ৮ সংখ্যার হতে হবে।');
      return;
    }
    if (newPin !== confirmPin) {
      setError('নতুন পিন এবং নিশ্চিত পিন মিলছে না।');
      return;
    }
    if (currentPin === newPin) {
      setError('নতুন পিন বর্তমান পিনের চেয়ে ভিন্ন হতে হবে।');
      return;
    }

    setSubmitting(true);
    setError(null);
    try {
      const result = await onChangePin(currentPin.trim(), newPin.trim());
      if (!result.ok) {
        setError(result.error ?? 'পিন পরিবর্তন করা যায়নি।');
      } else {
        onClose();
      }
    } catch {
      setError('পিন পরিবর্তনের সময় সমস্যা হয়েছে।');
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 backdrop-blur-sm p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="change-pin-title"
    >
      <div className="w-full max-w-md rounded-2xl border border-slate-700/80 bg-[#0d1321] p-6 shadow-2xl">
        <div className="flex items-start justify-between gap-4 mb-5">
          <div className="flex items-center gap-3">
            <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-amber-500/15 border border-amber-500/30 text-amber-300">
              <KeyRound className="w-5 h-5" aria-hidden="true" />
            </div>
            <div>
              <h2 id="change-pin-title" className="text-lg font-semibold text-white">
                পিন পরিবর্তন করুন
              </h2>
              <p className="text-xs text-slate-400">
                নতুন পিন সরাসরি ডাটাবেজে স্থায়ীভাবে সংরক্ষিত হবে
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
            <label htmlFor="old-pin-input" className="block text-sm font-medium text-slate-200 mb-1.5">
              বর্তমান পিন
            </label>
            <input
              id="old-pin-input"
              type="password"
              inputMode="numeric"
              maxLength={8}
              value={currentPin}
              onChange={(e) => setCurrentPin(e.target.value.replace(/[^0-9]/g, ''))}
              placeholder="বর্তমান পিন দিন"
              className="w-full rounded-xl border border-slate-700 bg-[#070a10] px-4 py-2.5 text-base text-white placeholder:text-slate-500 focus:border-amber-400 focus:outline-none focus-visible:ring-2 focus-visible:ring-amber-400/40 font-latin"
            />
          </div>

          <div>
            <label htmlFor="new-pin-input" className="block text-sm font-medium text-slate-200 mb-1.5">
              নতুন পিন (৪–৮ সংখ্যা)
            </label>
            <input
              id="new-pin-input"
              type="password"
              inputMode="numeric"
              maxLength={8}
              value={newPin}
              onChange={(e) => setNewPin(e.target.value.replace(/[^0-9]/g, ''))}
              placeholder="নতুন পিন দিন"
              className="w-full rounded-xl border border-slate-700 bg-[#070a10] px-4 py-2.5 text-base text-white placeholder:text-slate-500 focus:border-amber-400 focus:outline-none focus-visible:ring-2 focus-visible:ring-amber-400/40 font-latin"
            />
          </div>

          <div>
            <label htmlFor="confirm-pin-input" className="block text-sm font-medium text-slate-200 mb-1.5">
              নতুন পিন নিশ্চিত করুন
            </label>
            <input
              id="confirm-pin-input"
              type="password"
              inputMode="numeric"
              maxLength={8}
              value={confirmPin}
              onChange={(e) => setConfirmPin(e.target.value.replace(/[^0-9]/g, ''))}
              placeholder="নতুন পিন আবার লিখুন"
              className="w-full rounded-xl border border-slate-700 bg-[#070a10] px-4 py-2.5 text-base text-white placeholder:text-slate-500 focus:border-amber-400 focus:outline-none focus-visible:ring-2 focus-visible:ring-amber-400/40 font-latin"
            />
          </div>

          {error && (
            <p role="alert" className="rounded-lg border border-rose-500/40 bg-rose-500/10 px-3.5 py-2.5 text-sm text-rose-200">
              {error}
            </p>
          )}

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
              className="rounded-lg bg-amber-400 hover:bg-amber-300 disabled:opacity-60 px-5 py-2.5 text-sm font-semibold text-slate-950 transition-colors cursor-pointer"
            >
              {submitting ? 'সংরক্ষণ হচ্ছে...' : 'পিন পরিবর্তন করুন'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
