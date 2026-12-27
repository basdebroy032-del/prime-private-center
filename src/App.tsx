import { useEffect, useMemo, useRef, useState } from 'react';
import {
  Bell,
  BookOpen,
  CalendarDays,
  Check,
  ChevronDown,
  Database,
  KeyRound,
  Lock,
  LogOut,
  Megaphone,
  Pencil,
  Plus,
  Share2,
  Sparkles,
} from 'lucide-react';
import { AiTutorModal } from './components/AiTutorModal';
import { ChangePinModal } from './components/ChangePinModal';
import { ConfirmDeleteModal } from './components/ConfirmDeleteModal';
import { CreditsFooter } from './components/CreditsFooter';
import { ExamCard } from './components/ExamCard';
import { ExamModal } from './components/ExamModal';
import { ImageLightboxModal } from './components/ImageLightboxModal';
import { LessonCard } from './components/LessonCard';
import { LessonModal } from './components/LessonModal';
import { NoticeModal } from './components/NoticeModal';
import { NotificationModal } from './components/NotificationModal';
import { OfflineIndicator } from './components/OfflineIndicator';
import { PWAInstallButton } from './components/PWAInstallButton';
import { TeacherLoginModal } from './components/TeacherLoginModal';
import {
  CENTER_NAME,
  DEFAULT_NOTICE_TEXT,
  DEFAULT_TAGLINE,
  FIXED_CREATIVE_TEAM,
  FIXED_DIRECTOR,
  GROUP_META,
  SUBJECT_GROUP_ORDER,
  YEAR_LABELS,
  getSubjectById,
  getSubjectsByGroup,
} from './data/subjects';
import {
  getSavedNotificationPref,
  isNotificationSupported,
  showLocalNotification,
  syncPushSubscriptionIfEnabled,
  triggerPushBroadcast,
} from './lib/notifications';
import { testConnection } from './lib/firebase';
import {
  changeTeacherPin,
  createExam,
  createLesson,
  deleteExam,
  deleteLesson,
  saveNoticeSettings,
  seedStarterData,
  subscribeExams,
  subscribeLessons,
  subscribeSettings,
  updateExam,
  updateLesson,
  verifyTeacherPin,
} from './lib/firestoreService';
import type {
  ActiveTab,
  ExamDoc,
  ExamFormInput,
  LessonDoc,
  LessonFormInput,
  NoticeFormInput,
  SettingsDoc,
  SubjectGroup,
  YearLevel,
} from './types';
import {
  filterExams,
  filterLessons,
  formatBengaliDate,
  getDateBadgeLabel,
  getShareStudentUrl,
  getTodayIsoDate,
  groupLessonsByDate,
  sortExamsByDate,
  toBengaliDigits,
} from './utils/formatters';

const SESSION_PIN_KEY = 'ppc_teacher_pin_hash_v1';

interface ToastState {
  id: number;
  message: string;
  tone: 'success' | 'error';
}

type DeleteTarget =
  | { kind: 'lesson'; item: LessonDoc }
  | { kind: 'exam'; item: ExamDoc }
  | null;

export default function App() {
  const [activeTab, setActiveTab] = useState<ActiveTab>('lessons');
  const [selectedYear, setSelectedYear] = useState<YearLevel | 'all'>('all');
  const [selectedGroup, setSelectedGroup] = useState<SubjectGroup | 'all'>('all');
  const [selectedSubjectId, setSelectedSubjectId] = useState<string>('all');

  const [settings, setSettings] = useState<SettingsDoc>({
    noticeText: DEFAULT_NOTICE_TEXT,
    noticeDate: getTodayIsoDate(),
    centerTagline: DEFAULT_TAGLINE,
  });
  const [lessons, setLessons] = useState<LessonDoc[]>([]);
  const [exams, setExams] = useState<ExamDoc[]>([]);
  const [loadingLessons, setLoadingLessons] = useState(true);
  const [loadingExams, setLoadingExams] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);

  const [teacherPinHash, setTeacherPinHash] = useState<string | null>(() => {
    try {
      return sessionStorage.getItem(SESSION_PIN_KEY);
    } catch {
      return null;
    }
  });
  const isTeacherMode = Boolean(teacherPinHash);

  const [loginOpen, setLoginOpen] = useState(false);
  const [changePinOpen, setChangePinOpen] = useState(false);
  const [noticeModalOpen, setNoticeModalOpen] = useState(false);
  const [lessonModalOpen, setLessonModalOpen] = useState(false);
  const [editingLesson, setEditingLesson] = useState<LessonDoc | null>(null);
  const [examModalOpen, setExamModalOpen] = useState(false);
  const [editingExam, setEditingExam] = useState<ExamDoc | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<DeleteTarget>(null);
  const [deleting, setDeleting] = useState(false);
  const [seeding, setSeeding] = useState(false);
  const [copiedShare, setCopiedShare] = useState(false);
  const [lightbox, setLightbox] = useState<{ src: string; alt: string; caption?: string } | null>(null);
  const [aiTutorOpen, setAiTutorOpen] = useState(false);
  const [notificationsOpen, setNotificationsOpen] = useState(false);
  const [notificationsEnabled, setNotificationsEnabled] = useState(() =>
    isNotificationSupported() && Notification.permission === 'granted' && getSavedNotificationPref(),
  );
  const [toast, setToast] = useState<ToastState | null>(null);

  const notifEnabledRef = useRef(notificationsEnabled);
  const lastNoticeRef = useRef<string | null>(null);
  const seenLessonVersionsRef = useRef<Map<string, number> | null>(null);
  const seenExamVersionsRef = useRef<Map<string, number> | null>(null);
  const lastSelfActionAtRef = useRef<number>(0);

  function getDocVersionMillis(value: unknown): number {
    if (!value || typeof value !== 'object') return 0;
    if ('toMillis' in value && typeof (value as { toMillis?: unknown }).toMillis === 'function') {
      try {
        return Number((value as { toMillis: () => number }).toMillis()) || 0;
      } catch {
        return 0;
      }
    }
    if ('seconds' in value && typeof (value as { seconds?: unknown }).seconds === 'number') {
      return (value as { seconds: number }).seconds * 1000;
    }
    return 0;
  }

  useEffect(() => {
    notifEnabledRef.current = notificationsEnabled;
  }, [notificationsEnabled]);

  function showToast(message: string, tone: 'success' | 'error' = 'success') {
    const id = Date.now();
    setToast({ id, message, tone });
    window.setTimeout(() => {
      setToast((prev) => (prev?.id === id ? null : prev));
    }, 4500);
  }

  async function broadcastAndReport(
    pinHash: string,
    title: string,
    body: string,
    tagPrefix: string,
    savedMessage: string,
  ) {
    showToast(savedMessage);
    const uniqueTag = `${tagPrefix}-${Date.now()}`;
    const result = await triggerPushBroadcast(pinHash, title, body, uniqueTag);
    if (!result.configured) return;
    if (result.ok && result.sent > 0) {
      showToast(`${savedMessage} • ${toBengaliDigits(result.sent)}টি ফোনে নোটিফিকেশন পাঠানো হয়েছে।`);
    } else if (result.ok && result.total === 0) {
      showToast(`${savedMessage} • কোনো ফোনে এখনো নোটিফিকেশন চালু নেই।`, 'error');
    } else if (!result.ok || result.failed > 0) {
      showToast(`${savedMessage} • কিছু ফোনে নোটিফিকেশন পাঠাতে সমস্যা হয়েছে।`, 'error');
    }
  }

  useEffect(() => {
    void testConnection();
    void syncPushSubscriptionIfEnabled();
    const unsubSettings = subscribeSettings(
      (data) => {
        if (!data) return;
        setSettings(data);
        const isFreshUpdate =
          lastNoticeRef.current !== null &&
          lastNoticeRef.current !== data.noticeText &&
          Date.now() - lastSelfActionAtRef.current > 4000;
        if (isFreshUpdate && notifEnabledRef.current) {
          const preview = data.noticeText.slice(0, 120);
          showToast(`নতুন নোটিশ: ${preview}`);
          void showLocalNotification('নতুন নোটিশ — প্রাইম প্রাইভেট সেন্টার', preview, `ppc-notice-${Date.now()}`);
        }
        lastNoticeRef.current = data.noticeText;
      },
      () => setLoadError('নোটিশ লোড করতে সমস্যা হয়েছে।'),
    );
    const unsubLessons = subscribeLessons(
      (items) => {
        setLessons(items);
        setLoadingLessons(false);
        const nextVersions = new Map<string, number>();
        for (const item of items) {
          nextVersions.set(item.id, getDocVersionMillis(item.updatedAt));
        }
        if (seenLessonVersionsRef.current === null) {
          seenLessonVersionsRef.current = nextVersions;
          return;
        }
        const prevVersions = seenLessonVersionsRef.current;
        const newlyAdded = items.filter((x) => !prevVersions.has(x.id));
        const newlyUpdated = items.filter((x) => {
          const prev = prevVersions.get(x.id);
          const next = nextVersions.get(x.id) ?? 0;
          return prev !== undefined && next > prev;
        });
        seenLessonVersionsRef.current = nextVersions;
        if (Date.now() - lastSelfActionAtRef.current > 4000 && notifEnabledRef.current) {
          if (newlyAdded.length > 0) {
            const latest = newlyAdded[0];
            const body = `${latest.subjectName}: ${latest.classwork.slice(0, 90)}`;
            showToast(`নতুন পড়া: ${latest.subjectName}`);
            void showLocalNotification('নতুন পড়া যুক্ত হয়েছে', body, `ppc-lesson-${latest.id}-${Date.now()}`);
          } else if (newlyUpdated.length > 0) {
            const latest = newlyUpdated[0];
            const body = `${latest.subjectName}: ${latest.classwork.slice(0, 90)}`;
            showToast(`পড়া আপডেট: ${latest.subjectName}`);
            void showLocalNotification('পড়া আপডেট হয়েছে', body, `ppc-lesson-upd-${latest.id}-${Date.now()}`);
          }
        }
      },
      () => {
        setLoadingLessons(false);
        setLoadError('ক্লাসের পড়া লোড করতে সমস্যা হয়েছে।');
      },
    );
    const unsubExams = subscribeExams(
      (items) => {
        setExams(items);
        setLoadingExams(false);
        const nextVersions = new Map<string, number>();
        for (const item of items) {
          nextVersions.set(item.id, getDocVersionMillis(item.updatedAt));
        }
        if (seenExamVersionsRef.current === null) {
          seenExamVersionsRef.current = nextVersions;
          return;
        }
        const prevVersions = seenExamVersionsRef.current;
        const newlyAdded = items.filter((x) => !prevVersions.has(x.id));
        const newlyUpdated = items.filter((x) => {
          const prev = prevVersions.get(x.id);
          const next = nextVersions.get(x.id) ?? 0;
          return prev !== undefined && next > prev;
        });
        seenExamVersionsRef.current = nextVersions;
        if (Date.now() - lastSelfActionAtRef.current > 4000 && notifEnabledRef.current) {
          if (newlyAdded.length > 0) {
            const latest = newlyAdded[0];
            const body = `${latest.title} (${latest.subjectName})`;
            showToast(`নতুন পরীক্ষা: ${latest.title}`);
            void showLocalNotification('নতুন পরীক্ষার সময়সূচী', body, `ppc-exam-${latest.id}-${Date.now()}`);
          } else if (newlyUpdated.length > 0) {
            const latest = newlyUpdated[0];
            const body = `${latest.title} (${latest.subjectName})`;
            showToast(`পরীক্ষা আপডেট: ${latest.title}`);
            void showLocalNotification('পরীক্ষার সময়সূচী আপডেট হয়েছে', body, `ppc-exam-upd-${latest.id}-${Date.now()}`);
          }
        }
      },
      () => {
        setLoadingExams(false);
        setLoadError('পরীক্ষার সময়সূচী লোড করতে সমস্যা হয়েছে।');
      },
    );

    return () => {
      unsubSettings();
      unsubLessons();
      unsubExams();
    };
  }, []);

  const visibleSubjects = useMemo(
    () => getSubjectsByGroup(selectedGroup),
    [selectedGroup],
  );

  const groupedLessons = useMemo(() => {
    const filtered = filterLessons(lessons, {
      year: selectedYear,
      group: selectedGroup,
      subjectId: selectedSubjectId,
    });
    return groupLessonsByDate(filtered);
  }, [lessons, selectedYear, selectedGroup, selectedSubjectId]);

  const sortedExams = useMemo(() => {
    const filtered = filterExams(exams, {
      year: selectedYear,
      group: selectedGroup,
      subjectId: selectedSubjectId,
    });
    return sortExamsByDate(filtered);
  }, [exams, selectedYear, selectedGroup, selectedSubjectId]);

  function handleGroupSelect(group: SubjectGroup | 'all') {
    setSelectedGroup(group);
    if (group === 'all') {
      setSelectedSubjectId('all');
      return;
    }
    const subjectsInGroup = getSubjectsByGroup(group);
    if (
      selectedSubjectId !== 'all' &&
      !subjectsInGroup.some((s) => s.id === selectedSubjectId)
    ) {
      setSelectedSubjectId('all');
    }
  }

  async function handleVerifyPin(pin: string): Promise<{ ok: boolean; error?: string }> {
    const result = await verifyTeacherPin(pin);
    if (result.ok && result.pinHash) {
      setTeacherPinHash(result.pinHash);
      try {
        sessionStorage.setItem(SESSION_PIN_KEY, result.pinHash);
      } catch {
        // Ignore storage errors inside restricted frames
      }
      showToast('শিক্ষক প্যানেল সফলভাবে চালু হয়েছে।');
      return { ok: true };
    }
    return { ok: false, error: result.error };
  }

  function handleLogout() {
    setTeacherPinHash(null);
    try {
      sessionStorage.removeItem(SESSION_PIN_KEY);
    } catch {
      // Ignore storage errors
    }
    showToast('শিক্ষক প্যানেল থেকে লগআউট করা হয়েছে।');
  }

  async function handleChangePin(
    currentPin: string,
    newPin: string,
  ): Promise<{ ok: boolean; error?: string }> {
    const result = await changeTeacherPin(currentPin, newPin);
    if (result.ok && result.newPinHash) {
      if (isTeacherMode) {
        setTeacherPinHash(result.newPinHash);
        try {
          sessionStorage.setItem(SESSION_PIN_KEY, result.newPinHash);
        } catch {
          // Ignore storage errors
        }
      }
      showToast('পিন সফলভাবে পরিবর্তন হয়েছে এবং ডাটাবেজে সংরক্ষিত হয়েছে।');
      return { ok: true };
    }
    return { ok: false, error: result.error };
  }

  async function handleSaveNotice(input: NoticeFormInput) {
    if (!teacherPinHash) return;
    lastSelfActionAtRef.current = Date.now();
    await saveNoticeSettings(teacherPinHash, input);
    void broadcastAndReport(
      teacherPinHash,
      'নতুন নোটিশ — প্রাইম প্রাইভেট সেন্টার',
      input.noticeText.trim().slice(0, 140),
      'ppc-notice',
      'নোটিশ সফলভাবে সেভ হয়েছে',
    );
  }

  async function handleSaveLesson(input: LessonFormInput, lessonId?: string) {
    if (!teacherPinHash) return;
    lastSelfActionAtRef.current = Date.now();
    const subjectName = getSubjectById(input.subjectId)?.name ?? 'নতুন বিষয়';
    const body = `${subjectName}: ${input.classwork.trim().slice(0, 100)}`;
    if (lessonId) {
      await updateLesson(teacherPinHash, lessonId, input);
      void broadcastAndReport(
        teacherPinHash,
        'পড়া আপডেট হয়েছে',
        body,
        'ppc-lesson-upd',
        'পড়া ও বাড়ির কাজ আপডেট হয়েছে',
      );
    } else {
      await createLesson(teacherPinHash, input);
      void broadcastAndReport(
        teacherPinHash,
        'নতুন পড়া যুক্ত হয়েছে',
        body,
        'ppc-lesson',
        'নতুন পড়া সফলভাবে যোগ হয়েছে',
      );
    }
  }

  async function handleSaveExam(input: ExamFormInput, examId?: string) {
    if (!teacherPinHash) return;
    lastSelfActionAtRef.current = Date.now();
    const subjectName = getSubjectById(input.subjectId)?.name ?? '';
    const body = `${input.title.trim()}${subjectName ? ` (${subjectName})` : ''}`;
    if (examId) {
      await updateExam(teacherPinHash, examId, input);
      void broadcastAndReport(
        teacherPinHash,
        'পরীক্ষার সময়সূচী আপডেট হয়েছে',
        body,
        'ppc-exam-upd',
        'পরীক্ষার সময়সূচী আপডেট হয়েছে',
      );
    } else {
      await createExam(teacherPinHash, input);
      void broadcastAndReport(
        teacherPinHash,
        'নতুন পরীক্ষার সময়সূচী',
        body,
        'ppc-exam',
        'নতুন পরীক্ষা সফলভাবে যোগ হয়েছে',
      );
    }
  }

  async function handleConfirmDelete() {
    if (!teacherPinHash || !deleteTarget) return;
    setDeleting(true);
    try {
      if (deleteTarget.kind === 'lesson') {
        await deleteLesson(teacherPinHash, deleteTarget.item.id);
        showToast('পড়া সফলভাবে মুছে ফেলা হয়েছে।');
      } else {
        await deleteExam(teacherPinHash, deleteTarget.item.id);
        showToast('পরীক্ষা সফলভাবে মুছে ফেলা হয়েছে।');
      }
      setDeleteTarget(null);
    } catch {
      showToast('মুছে ফেলতে সমস্যা হয়েছে। আবার চেষ্টা করুন।', 'error');
    } finally {
      setDeleting(false);
    }
  }

  async function handleSeedStarter() {
    if (!teacherPinHash) return;
    setSeeding(true);
    try {
      await seedStarterData(teacherPinHash);
      showToast('নমুনা পড়া ও পরীক্ষা ডাটাবেজে যোগ করা হয়েছে।');
    } catch {
      showToast('নমুনা ডেটা যোগ করতে সমস্যা হয়েছে।', 'error');
    } finally {
      setSeeding(false);
    }
  }

  async function handleShareLink() {
    const shareUrl = getShareStudentUrl();
    try {
      await navigator.clipboard.writeText(shareUrl);
      setCopiedShare(true);
      showToast('শিক্ষার্থীদের লিংক কপি করা হয়েছে।');
      window.setTimeout(() => setCopiedShare(false), 2200);
    } catch {
      showToast(`লিংক: ${shareUrl}`);
    }
  }

  const totalFilteredLessons = groupedLessons.reduce((sum, g) => sum + g.items.length, 0);

  return (
    <div className="min-h-screen flex flex-col bg-[#070a10] text-slate-100">
      {/* Top Bar Contract: 3 zones separated by gap-8 */}
      <header className="sticky top-0 z-40 border-b border-slate-800/80 bg-[#070a10]/90 backdrop-blur-md">
        <div className="mx-auto flex h-16 max-w-6xl items-center justify-between gap-4 sm:gap-8 px-4 sm:px-6">
          {/* Zone 1: Brand logo + single-line brand title */}
          <a
            href="#top"
            className="inline-flex items-center gap-2.5 text-base sm:text-lg font-semibold tracking-tight text-white whitespace-nowrap shrink-0"
          >
            <img
              src="/icons/icon-192x192.png"
              alt="প্রাইম প্রাইভেট সেন্টার লোগো"
              className="h-8 w-8 rounded-lg object-cover border border-cyan-500/30 shrink-0"
            />
            <span>{CENTER_NAME}</span>
          </a>

          {/* Zone 2: Clean single-line text nav links */}
          <nav
            aria-label="প্রধান নেভিগেশন"
            className="hidden md:flex items-center gap-6 text-sm font-medium text-slate-300"
          >
            <button
              type="button"
              onClick={() => setActiveTab('lessons')}
              className={`whitespace-nowrap shrink-0 border-b-2 py-1 transition-colors cursor-pointer ${
                activeTab === 'lessons'
                  ? 'border-cyan-400 text-white'
                  : 'border-transparent hover:text-white'
              }`}
            >
              ক্লাসের পড়া
            </button>
            <button
              type="button"
              onClick={() => setActiveTab('exams')}
              className={`whitespace-nowrap shrink-0 border-b-2 py-1 transition-colors cursor-pointer ${
                activeTab === 'exams'
                  ? 'border-cyan-400 text-white'
                  : 'border-transparent hover:text-white'
              }`}
            >
              পরীক্ষার সময়সূচী
            </button>
            <a
              href="#notice-board"
              className="whitespace-nowrap shrink-0 border-b-2 border-transparent py-1 hover:text-white transition-colors"
            >
              নোটিশ
            </a>
            <button
              type="button"
              onClick={handleShareLink}
              className="inline-flex items-center gap-1.5 whitespace-nowrap shrink-0 border-b-2 border-transparent py-1 hover:text-white transition-colors cursor-pointer"
            >
              {copiedShare ? (
                <Check className="w-3.5 h-3.5 text-emerald-400" aria-hidden="true" />
              ) : (
                <Share2 className="w-3.5 h-3.5" aria-hidden="true" />
              )}
              {copiedShare ? 'কপি হয়েছে' : 'শেয়ার লিংক'}
            </button>
          </nav>

          {/* Zone 3: Single primary action (+ optional install & notification bell) */}
          <div className="shrink-0 flex items-center gap-2">
            <button
              type="button"
              onClick={() => setNotificationsOpen(true)}
              aria-label="নোটিফিকেশন সেটিংস"
              title="নোটিফিকেশন"
              className="relative inline-flex h-9 w-9 sm:h-10 sm:w-10 items-center justify-center rounded-lg border border-slate-700 bg-slate-800/70 hover:bg-slate-700 text-slate-200 transition-colors cursor-pointer"
            >
              <Bell className="w-4 h-4" aria-hidden="true" />
              {notificationsEnabled && (
                <span
                  aria-hidden="true"
                  className="absolute top-1.5 right-1.5 h-2 w-2 rounded-full bg-emerald-400"
                />
              )}
            </button>
            <PWAInstallButton />
            {isTeacherMode ? (
              <button
                type="button"
                onClick={handleLogout}
                className="inline-flex items-center gap-2 rounded-lg border border-emerald-500/40 bg-emerald-500/15 hover:bg-emerald-500/25 px-3.5 sm:px-4 py-2 text-xs sm:text-sm font-medium text-emerald-200 transition-colors cursor-pointer whitespace-nowrap"
              >
                <LogOut className="w-4 h-4" aria-hidden="true" />
                লগআউট
              </button>
            ) : (
              <button
                type="button"
                onClick={() => setLoginOpen(true)}
                className="inline-flex items-center gap-2 rounded-lg border border-cyan-400/40 bg-cyan-500/15 hover:bg-cyan-500/25 px-3.5 sm:px-4 py-2 text-xs sm:text-sm font-medium text-cyan-200 transition-colors cursor-pointer whitespace-nowrap"
              >
                <Lock className="w-4 h-4" aria-hidden="true" />
                শিক্ষক লগইন
              </button>
            )}
          </div>
        </div>
      </header>

      <main id="top" className="flex-1 mx-auto w-full max-w-6xl px-4 sm:px-6 pt-8 sm:pt-10 pb-8">
        {/* Hero Center Identity Banner */}
        <section className="rounded-2xl border border-cyan-500/20 bg-gradient-to-b from-[#0d1629] to-[#0a0f1c] shadow-[0_0_48px_-24px_rgba(34,211,238,0.45)] px-6 py-8 sm:py-10 text-center mb-6">
          <h1 className="text-[clamp(1.85rem,4vw,2.85rem)] font-bold tracking-tight text-white [text-wrap:balance] drop-shadow-[0_0_18px_rgba(34,211,238,0.28)]">
            {CENTER_NAME}
          </h1>
          <p className="text-base sm:text-lg text-slate-300 mt-2">
            {settings.centerTagline}
          </p>
        </section>

        {/* Notice Board + Tasteful Side Credits Panel */}
        <section
          id="notice-board"
          className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-stretch mb-8"
        >
          <div className="lg:col-span-8 rounded-2xl border border-rose-500/35 bg-[#0e1422] shadow-[0_0_26px_-14px_rgba(251,113,133,0.45)] p-5 sm:p-6 flex flex-col justify-between">
            <div>
              <div className="flex items-center justify-between gap-3 mb-3">
                <div className="flex items-center gap-2.5">
                  <Megaphone className="w-5 h-5 text-rose-400" aria-hidden="true" />
                  <h2 className="text-lg font-semibold text-rose-300">নোটিশ</h2>
                </div>
                {isTeacherMode && (
                  <button
                    type="button"
                    onClick={() => setNoticeModalOpen(true)}
                    className="inline-flex items-center gap-1.5 rounded-lg border border-rose-500/40 bg-rose-500/10 hover:bg-rose-500/20 px-3 py-1.5 text-xs font-medium text-rose-200 transition-colors cursor-pointer whitespace-nowrap"
                  >
                    <Pencil className="w-3.5 h-3.5" aria-hidden="true" />
                    নোটিশ এডিট
                  </button>
                )}
              </div>
              <p className="text-[15px] sm:text-base text-slate-100 leading-relaxed whitespace-pre-line">
                {settings.noticeText}
              </p>
            </div>
            <p className="text-xs text-slate-400 mt-4">
              {formatBengaliDate(settings.noticeDate, false)}
            </p>
          </div>

          <aside
            aria-label="পরিচালনা ও নির্মাণ পরিচিতি"
            className="lg:col-span-4 rounded-2xl border border-slate-800/90 bg-[#05070c] p-4 sm:p-5 flex flex-col justify-center gap-3"
          >
            {[FIXED_DIRECTOR, ...FIXED_CREATIVE_TEAM].map((member, index) => (
              <div
                key={member.id}
                className={`flex items-center gap-3.5 ${
                  index < 2 ? 'pb-3 border-b border-slate-800/90' : ''
                }`}
              >
                <button
                  type="button"
                  onClick={() =>
                    setLightbox({
                      src: member.imagePath,
                      alt: member.name,
                      caption: `${member.roleLabel} · ${member.name}`,
                    })
                  }
                  aria-label={`${member.name} এর ছবি বড় করে দেখুন`}
                  className={`shrink-0 h-14 w-14 overflow-hidden rounded-xl border ${member.borderClass} bg-[#0b101b] cursor-zoom-in focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-cyan-400`}
                >
                  <img
                    src={member.imagePath}
                    alt={`${member.name} — ${member.roleLabel}`}
                    referrerPolicy="no-referrer"
                    className="h-full w-full object-cover"
                  />
                </button>
                <div className="min-w-0 text-left">
                  <span
                    className={`inline-block rounded-full px-2.5 py-0.5 text-[10px] font-semibold tracking-[0.06em] ${
                      member.id === 'director' ? '' : 'font-latin'
                    } ${member.badgeClass}`}
                  >
                    {member.roleLabel}
                  </span>
                  <p
                    className={`mt-1 text-sm font-bold truncate ${
                      member.id === 'director' ? '' : 'font-latin'
                    } ${member.nameClass}`}
                  >
                    {member.name}
                  </p>
                </div>
              </div>
            ))}
          </aside>
        </section>

        {/* Teacher Action Toolbar (visible only after verified PIN login) */}
        {isTeacherMode && (
          <section
            aria-label="শিক্ষক কন্ট্রোল প্যানেল"
            className="rounded-2xl border border-emerald-500/35 bg-[#0b171b] p-4 sm:p-5 mb-8"
          >
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
              <div>
                <h2 className="text-sm font-semibold text-emerald-300">
                  শিক্ষক প্যানেল চালু আছে
                </h2>
                <p className="text-xs text-slate-300 mt-0.5">
                  এখানে যা যোগ বা পরিবর্তন করে সেভ করবেন, তা সরাসরি ডাটাবেজে স্থায়ীভাবে সংরক্ষিত হবে।
                </p>
              </div>
              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  onClick={() => {
                    setEditingLesson(null);
                    setLessonModalOpen(true);
                  }}
                  className="inline-flex items-center gap-1.5 rounded-lg bg-cyan-500 hover:bg-cyan-400 text-slate-950 font-semibold text-xs sm:text-sm px-3.5 py-2 transition-colors cursor-pointer whitespace-nowrap"
                >
                  <Plus className="w-4 h-4" aria-hidden="true" />
                  নতুন পড়া যোগ
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setEditingExam(null);
                    setExamModalOpen(true);
                  }}
                  className="inline-flex items-center gap-1.5 rounded-lg bg-amber-400 hover:bg-amber-300 text-slate-950 font-semibold text-xs sm:text-sm px-3.5 py-2 transition-colors cursor-pointer whitespace-nowrap"
                >
                  <Plus className="w-4 h-4" aria-hidden="true" />
                  নতুন পরীক্ষা
                </button>
                <button
                  type="button"
                  onClick={() => setChangePinOpen(true)}
                  className="inline-flex items-center gap-1.5 rounded-lg border border-slate-600 bg-slate-800/80 hover:bg-slate-700 text-slate-100 text-xs sm:text-sm font-medium px-3.5 py-2 transition-colors cursor-pointer whitespace-nowrap"
                >
                  <KeyRound className="w-4 h-4" aria-hidden="true" />
                  পিন পরিবর্তন
                </button>
                {lessons.length === 0 && exams.length === 0 && (
                  <button
                    type="button"
                    disabled={seeding}
                    onClick={handleSeedStarter}
                    className="inline-flex items-center gap-1.5 rounded-lg border border-emerald-500/40 bg-emerald-500/15 hover:bg-emerald-500/25 disabled:opacity-60 text-emerald-200 text-xs sm:text-sm font-medium px-3.5 py-2 transition-colors cursor-pointer whitespace-nowrap"
                  >
                    <Database className="w-4 h-4" aria-hidden="true" />
                    {seeding ? 'যোগ হচ্ছে...' : 'নমুনা ডেটা লোড'}
                  </button>
                )}
              </div>
            </div>
          </section>
        )}

        {/* Mobile Tab Switcher & Share action */}
        <div className="flex md:hidden items-center gap-2 mb-5">
          <button
            type="button"
            onClick={() => setActiveTab('lessons')}
            className={`flex-1 inline-flex items-center justify-center gap-1.5 rounded-xl border px-3 py-2.5 text-sm font-medium transition-colors cursor-pointer whitespace-nowrap ${
              activeTab === 'lessons'
                ? 'border-cyan-400/60 bg-cyan-500/20 text-white'
                : 'border-slate-800 bg-[#0d1320] text-slate-300'
            }`}
          >
            <BookOpen className="w-4 h-4" aria-hidden="true" />
            ক্লাসের পড়া
          </button>
          <button
            type="button"
            onClick={() => setActiveTab('exams')}
            className={`flex-1 inline-flex items-center justify-center gap-1.5 rounded-xl border px-3 py-2.5 text-sm font-medium transition-colors cursor-pointer whitespace-nowrap ${
              activeTab === 'exams'
                ? 'border-amber-400/60 bg-amber-500/20 text-white'
                : 'border-slate-800 bg-[#0d1320] text-slate-300'
            }`}
          >
            <CalendarDays className="w-4 h-4" aria-hidden="true" />
            পরীক্ষার সময়সূচী
          </button>
          <button
            type="button"
            onClick={handleShareLink}
            aria-label="শেয়ার লিংক কপি করুন"
            className="inline-flex items-center justify-center rounded-xl border border-slate-800 bg-[#0d1320] px-3 py-2.5 text-slate-200 cursor-pointer shrink-0"
          >
            {copiedShare ? (
              <Check className="w-4 h-4 text-emerald-400" aria-hidden="true" />
            ) : (
              <Share2 className="w-4 h-4" aria-hidden="true" />
            )}
          </button>
        </div>

        {/* Year + Group + Subject Filters */}
        <section aria-label="বিষয় ও বর্ষ ফিল্টার" className="space-y-3.5 mb-8">
          <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3">
            {/* Year segmented filter */}
            <div className="inline-flex items-center gap-1 rounded-xl border border-slate-800 bg-[#0b101b] p-1 self-start">
              {(['all', '1st', '2nd'] as const).map((yr) => (
                <button
                  key={yr}
                  type="button"
                  onClick={() => setSelectedYear(yr)}
                  className={`rounded-lg px-3.5 py-2 text-xs sm:text-sm font-medium transition-colors cursor-pointer whitespace-nowrap ${
                    selectedYear === yr
                      ? 'bg-slate-100 text-slate-950'
                      : 'text-slate-300 hover:text-white'
                  }`}
                >
                  {yr === 'all' ? 'সব বর্ষ' : YEAR_LABELS[yr]}
                </button>
              ))}
            </div>

            {/* Group filter tabs */}
            <div className="subject-rail flex flex-nowrap sm:flex-wrap items-center gap-1.5 overflow-x-auto pb-1 sm:pb-0">
              <button
                type="button"
                onClick={() => handleGroupSelect('all')}
                className={`rounded-lg border px-3 py-2 text-xs sm:text-sm font-medium transition-colors cursor-pointer whitespace-nowrap shrink-0 ${
                  selectedGroup === 'all'
                    ? 'bg-slate-100 text-slate-950 border-slate-100'
                    : 'border-slate-800 bg-[#0b101b] text-slate-300 hover:text-white hover:border-slate-600'
                }`}
              >
                সব বিভাগ
              </button>
              {SUBJECT_GROUP_ORDER.map((group) => {
                const meta = GROUP_META[group];
                const active = selectedGroup === group;
                return (
                  <button
                    key={group}
                    type="button"
                    onClick={() => handleGroupSelect(group)}
                    className={`rounded-lg border px-3 py-2 text-xs sm:text-sm font-medium transition-colors cursor-pointer whitespace-nowrap shrink-0 ${
                      active
                        ? meta.activeBg
                        : 'border-slate-800 bg-[#0b101b] text-slate-300 hover:text-white hover:border-slate-600'
                    }`}
                  >
                    {meta.shortLabel}
                  </button>
                );
              })}
            </div>
          </div>

          {/* Complete HSC 1st & 2nd paper subject picker + quick jump dropdown */}
          <div className="flex flex-col sm:flex-row sm:items-center gap-3">
            <div className="relative flex-1 min-w-0">
              <div className="subject-rail flex items-center gap-2 overflow-x-auto pb-1.5 pr-8">
                <button
                  type="button"
                  onClick={() => setSelectedSubjectId('all')}
                  className={`rounded-lg border px-3 py-1.5 text-xs sm:text-sm font-medium transition-colors cursor-pointer whitespace-nowrap shrink-0 ${
                    selectedSubjectId === 'all'
                      ? 'bg-white text-slate-950 border-white'
                      : 'border-slate-700/90 bg-[#0d1321] text-slate-200 hover:border-slate-500'
                  }`}
                >
                  সব বিষয় ({toBengaliDigits(visibleSubjects.length)})
                </button>
                {visibleSubjects.map((subject) => {
                  const meta = GROUP_META[subject.group];
                  const isSelected = selectedSubjectId === subject.id;
                  return (
                    <button
                      key={subject.id}
                      type="button"
                      onClick={() => setSelectedSubjectId(subject.id)}
                      className={`rounded-lg border px-3 py-1.5 text-xs sm:text-sm font-medium transition-colors cursor-pointer whitespace-nowrap shrink-0 ${
                        isSelected
                          ? meta.activeBg
                          : `${meta.accentBorder} bg-[#0d1321] text-slate-200 hover:text-white`
                      }`}
                    >
                      {subject.name}
                    </button>
                  );
                })}
              </div>
              <div
                aria-hidden="true"
                className="pointer-events-none absolute top-0 right-0 bottom-1.5 w-10 bg-gradient-to-l from-[#070a10] to-transparent"
              />
            </div>

            <div className="relative sm:w-64 shrink-0">
              <label htmlFor="quick-subject-select" className="sr-only">
                দ্রুত বিষয় নির্বাচন করুন
              </label>
              <select
                id="quick-subject-select"
                value={selectedSubjectId}
                onChange={(e) => setSelectedSubjectId(e.target.value)}
                className="w-full appearance-none rounded-xl border border-slate-700/90 bg-[#0d1321] pl-3.5 pr-9 py-2 text-xs sm:text-sm text-slate-100 focus:border-cyan-400 focus:outline-none focus-visible:ring-2 focus-visible:ring-cyan-400/40 cursor-pointer"
              >
                <option value="all">সকল বইয়ের তালিকা ({toBengaliDigits(visibleSubjects.length)})</option>
                {visibleSubjects.map((subject) => (
                  <option key={subject.id} value={subject.id}>
                    {subject.name}
                  </option>
                ))}
              </select>
              <ChevronDown
                className="pointer-events-none w-4 h-4 text-slate-400 absolute right-3 top-1/2 -translate-y-1/2"
                aria-hidden="true"
              />
            </div>
          </div>
        </section>

        {loadError && (
          <div
            role="alert"
            className="rounded-xl border border-rose-500/40 bg-rose-500/10 px-4 py-3 text-sm text-rose-200 mb-6"
          >
            {loadError}
          </div>
        )}

        {/* Active View Content */}
        {activeTab === 'lessons' ? (
          <section aria-label="ক্লাসের পড়া ও বাড়ির কাজ">
            <div className="flex items-baseline justify-between gap-4 mb-5">
              <h2 className="text-xl font-semibold text-white">ক্লাসের পড়া ও বাড়ির কাজ</h2>
              <span className="text-xs sm:text-sm text-slate-400 tabular-nums">
                {toBengaliDigits(totalFilteredLessons)}টি পড়া
              </span>
            </div>

            {loadingLessons ? (
              <div className="space-y-4">
                {[1, 2].map((i) => (
                  <div
                    key={i}
                    className="h-36 rounded-2xl border border-slate-800/80 bg-[#0e1422] animate-pulse"
                  />
                ))}
              </div>
            ) : groupedLessons.length === 0 ? (
              <div className="rounded-2xl border border-slate-800 bg-[#0d1320] px-6 py-12 text-center">
                <BookOpen className="w-8 h-8 text-slate-500 mx-auto mb-3" aria-hidden="true" />
                <p className="text-base font-medium text-slate-200">
                  এই ফিল্টারে এখনো কোনো ক্লাসের পড়া নেই
                </p>
                <p className="text-sm text-slate-400 mt-1.5">
                  {isTeacherMode
                    ? 'উপরের “নতুন পড়া যোগ” বাটনে ক্লিক করে প্রথম পড়াটি যোগ করুন।'
                    : 'অন্য বিষয় বা বর্ষ নির্বাচন করুন অথবা শিক্ষক আপডেট করা পর্যন্ত অপেক্ষা করুন।'}
                </p>
              </div>
            ) : (
              <div className="space-y-10">
                {groupedLessons.map((group) => {
                  const badge = getDateBadgeLabel(group.date);
                  return (
                    <div key={group.date}>
                      <div className="flex items-center gap-3 mb-4">
                        <h3 className="text-lg sm:text-xl font-semibold text-white">
                          {formatBengaliDate(group.date, false)}
                        </h3>
                        {badge && (
                          <span className="text-xs font-semibold text-amber-300 border-b border-amber-400/60 pb-0.5">
                            {badge}
                          </span>
                        )}
                      </div>
                      <div className="grid grid-cols-1 gap-4">
                        {group.items.map((lesson) => (
                          <LessonCard
                            key={lesson.id}
                            lesson={lesson}
                            isTeacherMode={isTeacherMode}
                            onEdit={(item) => {
                              setEditingLesson(item);
                              setLessonModalOpen(true);
                            }}
                            onDelete={(item) => setDeleteTarget({ kind: 'lesson', item })}
                            onZoomPhoto={(src, alt, caption) => setLightbox({ src, alt, caption })}
                          />
                        ))}
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </section>
        ) : (
          <section aria-label="পরীক্ষার সময়সূচী ও সিলেবাস">
            <div className="flex items-baseline justify-between gap-4 mb-5">
              <h2 className="text-xl font-semibold text-white">পরীক্ষার সময়সূচী ও সিলেবাস</h2>
              <span className="text-xs sm:text-sm text-slate-400 tabular-nums">
                {toBengaliDigits(sortedExams.length)}টি পরীক্ষা
              </span>
            </div>

            {loadingExams ? (
              <div className="space-y-4">
                {[1, 2].map((i) => (
                  <div
                    key={i}
                    className="h-36 rounded-2xl border border-slate-800/80 bg-[#0e1422] animate-pulse"
                  />
                ))}
              </div>
            ) : sortedExams.length === 0 ? (
              <div className="rounded-2xl border border-slate-800 bg-[#0d1320] px-6 py-12 text-center">
                <CalendarDays className="w-8 h-8 text-slate-500 mx-auto mb-3" aria-hidden="true" />
                <p className="text-base font-medium text-slate-200">
                  এখনো কোনো পরীক্ষার সময়সূচী দেওয়া হয়নি
                </p>
                <p className="text-sm text-slate-400 mt-1.5">
                  {isTeacherMode
                    ? 'উপরের “নতুন পরীক্ষা” বাটনে ক্লিক করে পরীক্ষার তারিখ ও সিলেবাস যোগ করুন।'
                    : 'নতুন পরীক্ষা ঘোষণা হলে এখানে দেখা যাবে।'}
                </p>
              </div>
            ) : (
              <div className="grid grid-cols-1 gap-4">
                {sortedExams.map((exam) => (
                  <ExamCard
                    key={exam.id}
                    exam={exam}
                    isTeacherMode={isTeacherMode}
                    onEdit={(item) => {
                      setEditingExam(item);
                      setExamModalOpen(true);
                    }}
                    onDelete={(item) => setDeleteTarget({ kind: 'exam', item })}
                  />
                ))}
              </div>
            )}
          </section>
        )}
      </main>

      <CreditsFooter
        onZoomPhoto={(src, alt, caption) => setLightbox({ src, alt, caption })}
      />

      {/* Modals */}
      <TeacherLoginModal
        open={loginOpen}
        onClose={() => setLoginOpen(false)}
        onVerify={handleVerifyPin}
        onOpenChangePin={() => {
          setLoginOpen(false);
          setChangePinOpen(true);
        }}
      />

      <ChangePinModal
        open={changePinOpen}
        onClose={() => setChangePinOpen(false)}
        onChangePin={handleChangePin}
      />

      <NoticeModal
        open={noticeModalOpen}
        initialSettings={settings}
        onClose={() => setNoticeModalOpen(false)}
        onSave={handleSaveNotice}
      />

      <LessonModal
        open={lessonModalOpen}
        editingLesson={editingLesson}
        onClose={() => {
          setLessonModalOpen(false);
          setEditingLesson(null);
        }}
        onSave={handleSaveLesson}
      />

      <ExamModal
        open={examModalOpen}
        editingExam={editingExam}
        onClose={() => {
          setExamModalOpen(false);
          setEditingExam(null);
        }}
        onSave={handleSaveExam}
      />

      <ConfirmDeleteModal
        open={Boolean(deleteTarget)}
        title={deleteTarget?.kind === 'exam' ? 'পরীক্ষা মুছে ফেলুন' : 'পড়া মুছে ফেলুন'}
        description={
          deleteTarget?.kind === 'exam'
            ? `আপনি কি নিশ্চিত যে “${deleteTarget.item.title}” স্থায়ীভাবে মুছে ফেলতে চান?`
            : deleteTarget
              ? `আপনি কি নিশ্চিত যে “${deleteTarget.item.subjectName}” এর এই পড়াটি স্থায়ীভাবে মুছে ফেলতে চান?`
              : ''
        }
        deleting={deleting}
        onCancel={() => setDeleteTarget(null)}
        onConfirm={handleConfirmDelete}
      />

      <ImageLightboxModal
        src={lightbox?.src ?? null}
        alt={lightbox?.alt ?? ''}
        caption={lightbox?.caption}
        onClose={() => setLightbox(null)}
      />

      <AiTutorModal
        open={aiTutorOpen}
        onClose={() => setAiTutorOpen(false)}
        onZoomPhoto={(src, alt, caption) => setLightbox({ src, alt, caption })}
      />

      <NotificationModal
        open={notificationsOpen}
        enabled={notificationsEnabled}
        teacherPinHash={teacherPinHash}
        onClose={() => setNotificationsOpen(false)}
        onStatusChange={(next) => setNotificationsEnabled(next)}
      />

      {/* Floating AI Study Assistant button */}
      {!aiTutorOpen && (
        <button
          type="button"
          onClick={() => setAiTutorOpen(true)}
          aria-label="প্রাইম AI শিক্ষক খুলুন"
          className="fixed bottom-4 right-4 sm:bottom-5 sm:right-5 z-40 inline-flex items-center gap-1.5 sm:gap-2 rounded-full border border-cyan-400/50 bg-[#0d1629]/95 hover:bg-[#13223f] px-3 py-2 sm:px-4 sm:py-2.5 text-xs sm:text-sm font-semibold text-white shadow-[0_8px_30px_rgba(34,211,238,0.28)] backdrop-blur-md transition-transform hover:scale-[1.03] cursor-pointer"
        >
          <img
            src="/icons/icon-192x192.png"
            alt=""
            className="h-5 w-5 sm:h-6 sm:w-6 rounded-md object-cover shrink-0"
          />
          <span className="hidden sm:inline">AI শিক্ষক</span>
          <span className="sm:hidden">AI</span>
          <Sparkles className="w-3.5 h-3.5 sm:w-4 sm:h-4 text-cyan-300 shrink-0" aria-hidden="true" />
        </button>
      )}

      {/* Transient toast feedback */}
      {toast && (
        <div
          role="status"
          aria-live="polite"
          className={`fixed bottom-20 right-5 z-50 rounded-xl border px-4 py-3 text-sm font-medium shadow-xl max-w-sm ${
            toast.tone === 'error'
              ? 'border-rose-500/50 bg-rose-950/95 text-rose-100'
              : 'border-emerald-500/50 bg-[#0b2220]/95 text-emerald-100'
          }`}
        >
          {toast.message}
        </div>
      )}

      <OfflineIndicator />
    </div>
  );
}
