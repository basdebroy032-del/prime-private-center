import { useEffect, useRef, useState, type ChangeEvent, type FormEvent } from 'react';
import {
  Camera,
  ImagePlus,
  Loader2,
  RotateCcw,
  SendHorizontal,
  Sparkles,
  X,
} from 'lucide-react';
import { compressLessonImage } from '../utils/imageCompress';

export interface AiChatMessage {
  id: string;
  role: 'user' | 'assistant';
  text: string;
  imageDataUrl?: string;
}

interface AiTutorModalProps {
  open: boolean;
  onClose: () => void;
  onZoomPhoto: (src: string, alt: string, caption?: string) => void;
}

const STARTER_PROMPTS = [
  'বাংলা ব্যাকরণের সমাস সহজে বোঝাও',
  'ইংরেজি Paragraph লেখার নিয়ম কী?',
  'তথ্য ও যোগাযোগ প্রযুক্তির সংখ্যা পদ্ধতি বোঝাও',
  'পৌরনীতি ও সুশাসনের মূল ধারণা দাও',
];

const APP_LOGO_URL = '/icons/icon-192x192.png';

export function AiTutorModal({ open, onClose, onZoomPhoto }: AiTutorModalProps) {
  const [messages, setMessages] = useState<AiChatMessage[]>([]);
  const [inputText, setInputText] = useState('');
  const [pendingImage, setPendingImage] = useState('');
  const [compressing, setCompressing] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const cameraRef = useRef<HTMLInputElement | null>(null);
  const galleryRef = useRef<HTMLInputElement | null>(null);
  const scrollRef = useRef<HTMLDivElement | null>(null);
  const textAreaRef = useRef<HTMLTextAreaElement | null>(null);

  useEffect(() => {
    if (!open) return;
    const handleKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', handleKey);
    return () => window.removeEventListener('keydown', handleKey);
  }, [open, onClose]);

  useEffect(() => {
    if (open && scrollRef.current) {
      scrollRef.current.scrollTop = scrollRef.current.scrollHeight;
    }
  }, [open, messages, loading]);

  if (!open) return null;

  async function handleImageSelected(e: ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    setError(null);
    setCompressing(true);
    try {
      const compressed = await compressLessonImage(file, {
        maxDimension: 1280,
        maxOutputChars: 850_000,
        initialQuality: 0.82,
        hardLimitChars: 1_400_000,
      });
      setPendingImage(compressed);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'ছবি যুক্ত করা যায়নি।');
    } finally {
      setCompressing(false);
    }
  }

  async function sendMessage(overrideText?: string) {
    const text = (overrideText ?? inputText).trim();
    const imageDataUrl = overrideText ? undefined : pendingImage || undefined;

    if ((!text && !imageDataUrl) || loading || compressing) {
      return;
    }

    const userMessage: AiChatMessage = {
      id: `u-${Date.now()}`,
      role: 'user',
      text: text || 'এই ছবিটি দেখে সহজ বাংলায় ব্যাখ্যা ও উত্তর দাও।',
      imageDataUrl,
    };

    const nextHistory = [...messages, userMessage];
    setMessages(nextHistory);
    if (!overrideText) {
      setInputText('');
      setPendingImage('');
    }
    setError(null);
    setLoading(true);

    try {
      const payload = {
        messages: nextHistory.slice(-10).map((m) => ({
          role: m.role,
          text: m.text,
          ...(m.imageDataUrl ? { imageDataUrl: m.imageDataUrl } : {}),
        })),
      };

      const res = await fetch('/api/chat', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
      });

      const data = (await res.json().catch(() => ({}))) as { reply?: string; error?: string };
      if (!res.ok || !data.reply) {
        setError(data.error || 'উত্তর আনতে সমস্যা হয়েছে। আবার চেষ্টা করুন।');
        return;
      }

      setMessages((prev) => [
        ...prev,
        {
          id: `a-${Date.now()}`,
          role: 'assistant',
          text: data.reply!,
        },
      ]);
    } catch {
      setError('ইন্টারনেট বা সার্ভারের সাথে সংযোগ করা যায়নি। একটু পর আবার চেষ্টা করুন।');
    } finally {
      setLoading(false);
    }
  }

  function handleSubmit(e: FormEvent) {
    e.preventDefault();
    void sendMessage();
  }

  function handleReset() {
    setMessages([]);
    setInputText('');
    setPendingImage('');
    setError(null);
    textAreaRef.current?.focus();
  }

  return (
    <div
      className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-black/75 backdrop-blur-sm sm:p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="ai-tutor-title"
    >
      <div className="flex h-[92dvh] sm:h-[82vh] w-full max-w-2xl flex-col rounded-t-2xl sm:rounded-2xl border border-slate-700/80 bg-[#0b1120] shadow-2xl overflow-hidden">
        {/* Header */}
        <div className="flex items-center justify-between gap-3 border-b border-slate-800 bg-[#0d1526] px-4 py-3.5 shrink-0">
          <div className="flex items-center gap-3 min-w-0">
            <img
              src={APP_LOGO_URL}
              alt="প্রাইম প্রাইভেট সেন্টার লোগো"
              className="h-9 w-9 rounded-xl object-cover border border-cyan-500/30 shrink-0"
            />
            <div className="min-w-0">
              <h2 id="ai-tutor-title" className="text-base font-semibold text-white flex items-center gap-1.5">
                প্রাইম AI শিক্ষক
                <Sparkles className="w-4 h-4 text-cyan-300 shrink-0" aria-hidden="true" />
              </h2>
              <p className="text-xs text-slate-400 truncate">
                যেকোনো প্রশ্ন লিখুন বা বই-খাতার ছবি দিয়ে উত্তর জানুন
              </p>
            </div>
          </div>

          <div className="flex items-center gap-1.5 shrink-0">
            {messages.length > 0 && (
              <button
                type="button"
                onClick={handleReset}
                title="নতুন চ্যাট শুরু করুন"
                className="inline-flex items-center gap-1 rounded-lg border border-slate-700 bg-slate-800/70 hover:bg-slate-700 px-2.5 py-1.5 text-xs text-slate-200 transition-colors cursor-pointer"
              >
                <RotateCcw className="w-3.5 h-3.5" aria-hidden="true" />
                <span className="hidden sm:inline">নতুন</span>
              </button>
            )}
            <button
              type="button"
              onClick={onClose}
              aria-label="বন্ধ করুন"
              className="rounded-lg p-1.5 text-slate-400 hover:text-white hover:bg-slate-800 transition-colors cursor-pointer"
            >
              <X className="w-5 h-5" aria-hidden="true" />
            </button>
          </div>
        </div>

        {/* Messages */}
        <div ref={scrollRef} className="flex-1 overflow-y-auto px-4 py-4 space-y-4">
          {messages.length === 0 ? (
            <div className="flex flex-col items-center justify-center text-center py-8 px-2">
              <img
                src={APP_LOGO_URL}
                alt="প্রাইম প্রাইভেট সেন্টার"
                className="h-16 w-16 rounded-2xl object-cover border border-cyan-500/30 shadow-lg mb-4"
              />
              <h3 className="text-lg font-semibold text-white mb-1.5">
                কীভাবে সাহায্য করতে পারি?
              </h3>
              <p className="text-sm text-slate-400 max-w-md mb-6 leading-relaxed">
                মানবিক বা আবশ্যিক যেকোনো বিষয়ের প্রশ্ন লিখুন অথবা বই, খাতা বা প্রশ্নের ছবি তুলে পাঠান—আমি সহজ বাংলায় বুঝিয়ে দেব।
              </p>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 w-full max-w-lg">
                {STARTER_PROMPTS.map((prompt) => (
                  <button
                    key={prompt}
                    type="button"
                    onClick={() => void sendMessage(prompt)}
                    className="rounded-xl border border-slate-700/80 bg-[#10182b] hover:border-cyan-500/50 hover:bg-[#132038] px-3.5 py-2.5 text-left text-xs sm:text-sm text-slate-200 transition-colors cursor-pointer"
                  >
                    {prompt}
                  </button>
                ))}
              </div>
            </div>
          ) : (
            messages.map((msg) => (
              <div
                key={msg.id}
                className={`flex ${msg.role === 'user' ? 'justify-end' : 'justify-start'}`}
              >
                <div
                  className={`max-w-[88%] sm:max-w-[82%] rounded-2xl px-4 py-3 text-sm leading-relaxed ${
                    msg.role === 'user'
                      ? 'bg-cyan-500/20 border border-cyan-400/40 text-cyan-50 rounded-br-sm'
                      : 'bg-[#121a2d] border border-slate-700/80 text-slate-100 rounded-bl-sm'
                  }`}
                >
                  {msg.imageDataUrl && (
                    <button
                      type="button"
                      onClick={() => onZoomPhoto(msg.imageDataUrl!, 'শিক্ষার্থীর পাঠানো ছবি', 'প্রশ্নের ছবি')}
                      className="block mb-2 overflow-hidden rounded-xl border border-cyan-500/30 bg-black/40 cursor-zoom-in"
                    >
                      <img
                        src={msg.imageDataUrl}
                        alt="পাঠানো ছবি"
                        className="max-h-52 w-full object-contain"
                      />
                    </button>
                  )}
                  <p className="whitespace-pre-line break-words">{msg.text}</p>
                </div>
              </div>
            ))
          )}

          {loading && (
            <div className="flex justify-start">
              <div className="inline-flex items-center gap-2 rounded-2xl rounded-bl-sm border border-slate-700/80 bg-[#121a2d] px-4 py-3 text-sm text-cyan-200">
                <Loader2 className="w-4 h-4 animate-spin" aria-hidden="true" />
                উত্তর তৈরি হচ্ছে...
              </div>
            </div>
          )}

          {error && (
            <p
              role="alert"
              className="rounded-xl border border-rose-500/40 bg-rose-950/60 px-3.5 py-2.5 text-sm text-rose-200"
            >
              {error}
            </p>
          )}
        </div>

        {/* Input Composer */}
        <form
          onSubmit={handleSubmit}
          className="border-t border-slate-800 bg-[#0d1526] p-3 sm:p-4 shrink-0"
        >
          <input
            ref={cameraRef}
            type="file"
            accept="image/*"
            capture="environment"
            onChange={handleImageSelected}
            className="hidden"
            aria-label="ক্যামেরা দিয়ে ছবি তুলুন"
          />
          <input
            ref={galleryRef}
            type="file"
            accept="image/*"
            onChange={handleImageSelected}
            className="hidden"
            aria-label="গ্যালারি থেকে ছবি নির্বাচন করুন"
          />

          {pendingImage && (
            <div className="mb-2.5 flex items-center gap-3 rounded-xl border border-slate-700 bg-[#070a10] p-2">
              <img
                src={pendingImage}
                alt="নির্বাচিত ছবি"
                className="h-14 w-14 rounded-lg object-cover border border-slate-700 shrink-0"
              />
              <p className="text-xs text-slate-300 flex-1">
                ছবি যুক্ত হয়েছে — প্রশ্ন লিখুন অথবা সরাসরি পাঠান।
              </p>
              <button
                type="button"
                onClick={() => setPendingImage('')}
                aria-label="ছবি সরান"
                className="rounded-lg p-1.5 text-slate-400 hover:text-rose-300 hover:bg-rose-500/10 cursor-pointer"
              >
                <X className="w-4 h-4" aria-hidden="true" />
              </button>
            </div>
          )}

          <div className="flex items-end gap-2">
            <button
              type="button"
              disabled={compressing || loading}
              onClick={() => cameraRef.current?.click()}
              aria-label="ক্যামেরা দিয়ে ছবি তুলুন"
              title="ক্যামেরা দিয়ে ছবি তুলুন"
              className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl border border-cyan-500/40 bg-cyan-500/15 hover:bg-cyan-500/25 disabled:opacity-50 text-cyan-200 transition-colors cursor-pointer"
            >
              <Camera className="w-5 h-5" aria-hidden="true" />
            </button>

            <button
              type="button"
              disabled={compressing || loading}
              onClick={() => galleryRef.current?.click()}
              aria-label="গ্যালারি থেকে ছবি দিন"
              title="গ্যালারি থেকে ছবি দিন"
              className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl border border-slate-700 bg-slate-800/80 hover:bg-slate-700 disabled:opacity-50 text-slate-200 transition-colors cursor-pointer"
            >
              {compressing ? (
                <Loader2 className="w-5 h-5 animate-spin" aria-hidden="true" />
              ) : (
                <ImagePlus className="w-5 h-5" aria-hidden="true" />
              )}
            </button>

            <textarea
              ref={textAreaRef}
              rows={1}
              maxLength={2500}
              value={inputText}
              onChange={(e) => setInputText(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === 'Enter' && !e.shiftKey) {
                  e.preventDefault();
                  void sendMessage();
                }
              }}
              placeholder="আপনার প্রশ্ন লিখুন..."
              className="flex-1 min-h-[44px] max-h-28 resize-none rounded-xl border border-slate-700 bg-[#070a10] px-3.5 py-2.5 text-sm text-white placeholder:text-slate-500 focus:border-cyan-400 focus:outline-none focus-visible:ring-2 focus-visible:ring-cyan-400/40 leading-snug"
            />

            <button
              type="submit"
              disabled={loading || compressing || (!inputText.trim() && !pendingImage)}
              aria-label="প্রশ্ন পাঠান"
              className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-cyan-500 hover:bg-cyan-400 disabled:opacity-45 text-slate-950 transition-colors cursor-pointer"
            >
              <SendHorizontal className="w-5 h-5" aria-hidden="true" />
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
