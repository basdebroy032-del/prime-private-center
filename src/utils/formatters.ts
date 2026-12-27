import type { ExamDoc, LessonDoc, SubjectGroup, YearLevel } from '../types';

const BENGALI_DIGITS = ['০', '১', '২', '৩', '৪', '৫', '৬', '৭', '৮', '৯'] as const;

const BENGALI_MONTHS = [
  'জানুয়ারি',
  'ফেব্রুয়ারি',
  'মার্চ',
  'এপ্রিল',
  'মে',
  'জুন',
  'জুলাই',
  'আগস্ট',
  'সেপ্টেম্বর',
  'অক্টোবর',
  'নভেম্বর',
  'ডিসেম্বর',
] as const;

const BENGALI_WEEKDAYS = [
  'রবিবার',
  'সোমবার',
  'মঙ্গলবার',
  'বুধবার',
  'বৃহস্পতিবার',
  'শুক্রবার',
  'শনিবার',
] as const;

export const PIN_SALT = 'prime-private-center:';

export function toBengaliDigits(value: string | number): string {
  return String(value).replace(/\d/g, (digit) => BENGALI_DIGITS[Number(digit)] ?? digit);
}

export function getTodayIsoDate(now: Date = new Date()): string {
  const year = now.getFullYear();
  const month = String(now.getMonth() + 1).padStart(2, '0');
  const day = String(now.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
}

export function isValidIsoDate(isoDate: string): boolean {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(isoDate)) return false;
  const [y, m, d] = isoDate.split('-').map(Number);
  const dt = new Date(Date.UTC(y, m - 1, d));
  return (
    dt.getUTCFullYear() === y &&
    dt.getUTCMonth() === m - 1 &&
    dt.getUTCDate() === d
  );
}

export function formatBengaliDate(isoDate: string, includeYear = true): string {
  if (!isValidIsoDate(isoDate)) return isoDate;
  const [y, m, d] = isoDate.split('-').map(Number);
  const dt = new Date(Date.UTC(y, m - 1, d));
  const weekday = BENGALI_WEEKDAYS[dt.getUTCDay()];
  const monthName = BENGALI_MONTHS[m - 1];
  const dayBn = toBengaliDigits(d);
  if (!includeYear) {
    return `${weekday}, ${dayBn} ${monthName}`;
  }
  return `${weekday}, ${dayBn} ${monthName} ${toBengaliDigits(y)}`;
}

export function formatBengaliDateShort(isoDate: string): string {
  if (!isValidIsoDate(isoDate)) return isoDate;
  const [y, m, d] = isoDate.split('-').map(Number);
  return `${toBengaliDigits(d)} ${BENGALI_MONTHS[m - 1]}, ${toBengaliDigits(y)}`;
}

export function getDateBadgeLabel(isoDate: string, todayIso: string = getTodayIsoDate()): string | null {
  if (!isValidIsoDate(isoDate) || !isValidIsoDate(todayIso)) return null;
  if (isoDate === todayIso) return 'আজ';
  const diff = getDayDifference(todayIso, isoDate);
  if (diff === -1) return 'গতকাল';
  if (diff === 1) return 'আগামীকাল';
  return null;
}

/** Returns (targetDate - baseDate) in whole days. Positive means future. */
export function getDayDifference(baseIso: string, targetIso: string): number {
  const [by, bm, bd] = baseIso.split('-').map(Number);
  const [ty, tm, td] = targetIso.split('-').map(Number);
  const baseUtc = Date.UTC(by, bm - 1, bd);
  const targetUtc = Date.UTC(ty, tm - 1, td);
  return Math.round((targetUtc - baseUtc) / 86_400_000);
}

export interface ExamCountdownInfo {
  label: string;
  tone: 'today' | 'upcoming' | 'past';
}

export function getExamCountdown(
  examIsoDate: string,
  todayIso: string = getTodayIsoDate(),
): ExamCountdownInfo {
  if (!isValidIsoDate(examIsoDate) || !isValidIsoDate(todayIso)) {
    return { label: examIsoDate, tone: 'upcoming' };
  }
  const diff = getDayDifference(todayIso, examIsoDate);
  if (diff === 0) {
    return { label: 'আজ পরীক্ষা', tone: 'today' };
  }
  if (diff === 1) {
    return { label: 'আগামীকাল পরীক্ষা', tone: 'upcoming' };
  }
  if (diff > 1) {
    return { label: `${toBengaliDigits(diff)} দিন বাকি`, tone: 'upcoming' };
  }
  const pastDays = Math.abs(diff);
  return { label: `${toBengaliDigits(pastDays)} দিন আগে শেষ হয়েছে`, tone: 'past' };
}

export interface LessonFilters {
  year: YearLevel | 'all';
  group: SubjectGroup | 'all';
  subjectId: string;
}

const ALLOWED_GROUPS: ReadonlySet<SubjectGroup> = new Set(['compulsory', 'humanities']);

export function filterLessons(lessons: LessonDoc[], filters: LessonFilters): LessonDoc[] {
  return lessons.filter((lesson) => {
    if (!ALLOWED_GROUPS.has(lesson.group)) return false;
    if (filters.year !== 'all' && lesson.year !== filters.year) return false;
    if (filters.group !== 'all' && lesson.group !== filters.group) return false;
    if (filters.subjectId !== 'all' && lesson.subjectId !== filters.subjectId) return false;
    return true;
  });
}

export function filterExams(exams: ExamDoc[], filters: LessonFilters): ExamDoc[] {
  return exams.filter((exam) => {
    if (!ALLOWED_GROUPS.has(exam.group)) return false;
    if (filters.year !== 'all' && exam.year !== filters.year) return false;
    if (filters.group !== 'all' && exam.group !== filters.group) return false;
    if (filters.subjectId !== 'all' && exam.subjectId !== filters.subjectId) return false;
    return true;
  });
}

export interface LessonDateGroup {
  date: string;
  items: LessonDoc[];
}

export function groupLessonsByDate(lessons: LessonDoc[]): LessonDateGroup[] {
  const byDate = new Map<string, LessonDoc[]>();
  for (const lesson of lessons) {
    const existing = byDate.get(lesson.date);
    if (existing) {
      existing.push(lesson);
    } else {
      byDate.set(lesson.date, [lesson]);
    }
  }
  const sortedDates = Array.from(byDate.keys()).sort((a, b) => b.localeCompare(a));
  return sortedDates.map((date) => ({
    date,
    items: (byDate.get(date) ?? []).sort((a, b) => a.subjectName.localeCompare(b.subjectName, 'bn')),
  }));
}

export function sortExamsByDate(exams: ExamDoc[], todayIso: string = getTodayIsoDate()): ExamDoc[] {
  return [...exams].sort((a, b) => {
    const aUpcoming = a.examDate >= todayIso;
    const bUpcoming = b.examDate >= todayIso;
    if (aUpcoming && !bUpcoming) return -1;
    if (!aUpcoming && bUpcoming) return 1;
    // Upcoming: soonest first. Past: most recent first.
    return aUpcoming ? a.examDate.localeCompare(b.examDate) : b.examDate.localeCompare(a.examDate);
  });
}

export function isValidPinFormat(pin: string): boolean {
  return /^[0-9]{4,8}$/.test(pin.trim());
}

export function generateSafeId(prefix: string): string {
  const cleanPrefix = prefix.replace(/[^a-zA-Z0-9_-]/g, '').slice(0, 20) || 'item';
  const randBytes = new Uint8Array(6);
  globalThis.crypto.getRandomValues(randBytes);
  const hex = Array.from(randBytes, (b) => b.toString(16).padStart(2, '0')).join('');
  return `${cleanPrefix}_${Date.now()}_${hex}`;
}

export async function hashPin(pin: string): Promise<string> {
  const clean = pin.trim();
  const encoder = new TextEncoder();
  const data = encoder.encode(`${PIN_SALT}${clean}`);
  const digest = await globalThis.crypto.subtle.digest('SHA-256', data);
  return Array.from(new Uint8Array(digest), (byte) => byte.toString(16).padStart(2, '0')).join('');
}

export function getShareStudentUrl(href?: string): string {
  try {
    const raw = href ?? (typeof window !== 'undefined' ? window.location.href : '');
    const url = new URL(raw);
    url.searchParams.set('view', 'student');
    url.hash = '';
    return url.toString();
  } catch {
    return '?view=student';
  }
}
