import { useEffect, useState, type FormEvent } from 'react';
import { Megaphone, X } from 'lucide-react';
import { FIELD_LIMITS } from '../data/subjects';
import type { NoticeFormInput, SettingsDoc } from '../types';
import { getTodayIsoDate } from '../utils/formatters';

interface NoticeModalProps {
  open: boolean;
  initialSettings: SettingsDoc;
  onClose: () => void;
  onSave: (input: NoticeFormInput) => Promise<void>;
}

export function NoticeModal({ open, initialSettings, onClose, onSave }: NoticeModalProps) {
  const [noticeText, setNoticeText] = useState(initialSettings.noticeText);
  const [noticeDate, setNoticeDate] = useState(initialSettings.noticeDate);
  const [centerTagline, setCenterTagline] = useState(initialSettings.centerTagline);
  const [error, setError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  useEffect(() => {
    if (open) {
      setNoticeText(initialSettings.noticeText);
      setNoticeDate(initialSettings.noticeDate || getTodayIsoDate());
      setCenterTagline(initialSettings.centerTagline);
      setError(null);
      setSubmitting(false);
    }
  }, [open, initialSettings]);

  if (!open) return null;

  async function handleSubmit(e: FormEvent) {
    e.preventDefault();
    if (!noticeText.trim()) {
      setError('নোটিশের লেখা ফাঁকা রাখা যাবে না।');
      return;
    }
    if (!centerTagline.trim()) {
      setError('উপশিরোনাম ফাঁকা রাখা যাবে না।');
      return;
    }
    setSubmitting(true);
    setError(null);
    try {
      await onSave({
        noticeText: noticeText.trim(),
        noticeDate,
        centerTagline: centerTagline.trim(),
      });
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'নোটিশ সেভ করতে সমস্যা হয়েছে।');
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 backdrop-blur-sm p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="notice-modal-title"
    >
      <div className="w-full max-w-lg rounded-2xl border border-slate-700/80 bg-[#0d1321] p-6 shadow-2xl">
        <div className="flex items-start justify-between gap-4 mb-5">
          <div className="flex items-center gap-3">
            <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-rose-500/15 border border-rose-500/30 text-rose-300">
              <Megaphone className="w-5 h-5" aria-hidden="true" />
            </div>
            <div>
              <h2 id="notice-modal-title" className="text-lg font-semibold text-white">
                নোটিশ বোর্ড সম্পাদনা করুন
              </h2>
              <p className="text-xs text-slate-400">
                সেভ করলে সাথে সাথে সকল শিক্ষার্থীর স্ক্রিনে আপডেট হবে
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
            <label htmlFor="notice-text-input" className="block text-sm font-medium text-slate-200 mb-1.5">
              নোটিশের বিবরণ
            </label>
            <textarea
              id="notice-text-input"
              rows={4}
              maxLength={FIELD_LIMITS.noticeTextMax}
              value={noticeText}
              onChange={(e) => setNoticeText(e.target.value)}
              placeholder="শিক্ষার্থীদের জন্য গুরুত্বপূর্ণ নোটিশ লিখুন..."
              className="w-full rounded-xl border border-slate-700 bg-[#070a10] px-4 py-3 text-sm text-white placeholder:text-slate-500 focus:border-rose-400 focus:outline-none focus-visible:ring-2 focus-visible:ring-rose-400/40 leading-relaxed"
            />
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label htmlFor="notice-date-input" className="block text-sm font-medium text-slate-200 mb-1.5">
                নোটিশের তারিখ
              </label>
              <input
                id="notice-date-input"
                type="date"
                value={noticeDate}
                onChange={(e) => setNoticeDate(e.target.value)}
                className="w-full rounded-xl border border-slate-700 bg-[#070a10] px-3.5 py-2.5 text-sm text-white focus:border-rose-400 focus:outline-none focus-visible:ring-2 focus-visible:ring-rose-400/40 font-latin"
              />
            </div>

            <div>
              <label htmlFor="notice-tagline-input" className="block text-sm font-medium text-slate-200 mb-1.5">
                উপশিরোনাম
              </label>
              <input
                id="notice-tagline-input"
                type="text"
                maxLength={FIELD_LIMITS.centerTaglineMax}
                value={centerTagline}
                onChange={(e) => setCenterTagline(e.target.value)}
                placeholder="ক্লাসের পড়া ও বাড়ির কাজ"
                className="w-full rounded-xl border border-slate-700 bg-[#070a10] px-3.5 py-2.5 text-sm text-white placeholder:text-slate-500 focus:border-rose-400 focus:outline-none focus-visible:ring-2 focus-visible:ring-rose-400/40"
              />
            </div>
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
              className="rounded-lg bg-rose-500 hover:bg-rose-400 disabled:opacity-60 px-5 py-2.5 text-sm font-semibold text-white transition-colors cursor-pointer"
            >
              {submitting ? 'সেভ হচ্ছে...' : 'সেভ করুন'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
