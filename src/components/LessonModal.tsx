import { useEffect, useRef, useState, type ChangeEvent, type FormEvent } from 'react';
import { BookOpen, Camera, ImagePlus, Loader2, Trash2, X } from 'lucide-react';
import {
  FIELD_LIMITS,
  GROUP_META,
  HSC_SUBJECTS,
  SUBJECT_GROUP_ORDER,
  YEAR_LABELS,
  getSubjectById,
  getSubjectsByGroup,
} from '../data/subjects';
import type { LessonDoc, LessonFormInput, SubjectGroup, YearLevel } from '../types';
import { getTodayIsoDate } from '../utils/formatters';
import { compressLessonImage } from '../utils/imageCompress';

interface LessonModalProps {
  open: boolean;
  editingLesson: LessonDoc | null;
  onClose: () => void;
  onSave: (input: LessonFormInput, lessonId?: string) => Promise<void>;
}

export function LessonModal({ open, editingLesson, onClose, onSave }: LessonModalProps) {
  const [groupFilter, setGroupFilter] = useState<SubjectGroup>('compulsory');
  const [subjectId, setSubjectId] = useState<string>(HSC_SUBJECTS[0].id);
  const [year, setYear] = useState<YearLevel>('1st');
  const [date, setDate] = useState<string>(getTodayIsoDate());
  const [classwork, setClasswork] = useState('');
  const [homework, setHomework] = useState('');
  const [photoDataUrl, setPhotoDataUrl] = useState('');
  const [compressing, setCompressing] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  const cameraInputRef = useRef<HTMLInputElement | null>(null);
  const galleryInputRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    if (!open) return;
    if (editingLesson) {
      setGroupFilter(editingLesson.group);
      setSubjectId(editingLesson.subjectId);
      setYear(editingLesson.year);
      setDate(editingLesson.date);
      setClasswork(editingLesson.classwork);
      setHomework(editingLesson.homework);
      setPhotoDataUrl(editingLesson.photoDataUrl ?? '');
    } else {
      setGroupFilter('compulsory');
      setSubjectId(HSC_SUBJECTS[0].id);
      setYear('1st');
      setDate(getTodayIsoDate());
      setClasswork('');
      setHomework('');
      setPhotoDataUrl('');
    }
    setCompressing(false);
    setError(null);
    setSubmitting(false);
  }, [open, editingLesson]);

  if (!open) return null;

  const groupSubjects = getSubjectsByGroup(groupFilter);

  function handleGroupChange(newGroup: SubjectGroup) {
    setGroupFilter(newGroup);
    const list = getSubjectsByGroup(newGroup);
    if (list.length > 0 && !list.some((s) => s.id === subjectId)) {
      setSubjectId(list[0].id);
      if (list[0].typicalYear !== 'both') {
        setYear(list[0].typicalYear);
      }
    }
  }

  function handleSubjectChange(nextId: string) {
    setSubjectId(nextId);
    const found = getSubjectById(nextId);
    if (found && found.typicalYear !== 'both') {
      setYear(found.typicalYear);
    }
  }

  async function handleFileSelected(e: ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    setError(null);
    setCompressing(true);
    try {
      const compressed = await compressLessonImage(file);
      setPhotoDataUrl(compressed);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'ছবি যুক্ত করতে সমস্যা হয়েছে।');
    } finally {
      setCompressing(false);
    }
  }

  async function handleSubmit(e: FormEvent) {
    e.preventDefault();
    if (!classwork.trim()) {
      setError('ক্লাসে যা পড়ানো হয়েছে তা অবশ্যই লিখতে হবে।');
      return;
    }
    if (!date) {
      setError('সঠিক তারিখ নির্বাচন করুন।');
      return;
    }
    setSubmitting(true);
    setError(null);
    try {
      await onSave(
        {
          subjectId,
          year,
          date,
          classwork: classwork.trim(),
          homework: homework.trim(),
          photoDataUrl,
        },
        editingLesson?.id,
      );
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'সংরক্ষণ করতে সমস্যা হয়েছে।');
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 backdrop-blur-sm p-4 overflow-y-auto"
      role="dialog"
      aria-modal="true"
      aria-labelledby="lesson-modal-title"
    >
      <div className="w-full max-w-xl max-h-[90vh] overflow-y-auto rounded-2xl border border-slate-700/80 bg-[#0d1321] p-6 shadow-2xl my-auto">
        <div className="flex items-start justify-between gap-4 mb-5">
          <div className="flex items-center gap-3">
            <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-cyan-500/15 border border-cyan-500/30 text-cyan-300">
              <BookOpen className="w-5 h-5" aria-hidden="true" />
            </div>
            <div>
              <h2 id="lesson-modal-title" className="text-lg font-semibold text-white">
                {editingLesson ? 'পড়া ও বাড়ির কাজ সম্পাদনা' : 'নতুন পড়া ও বাড়ির কাজ যোগ করুন'}
              </h2>
              <p className="text-xs text-slate-400">
                মানবিক শাখা ও আবশ্যিক বিষয়ের তালিকা থেকে নির্বাচন করুন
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
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label htmlFor="lesson-group-select" className="block text-sm font-medium text-slate-200 mb-1.5">
                বিভাগ
              </label>
              <select
                id="lesson-group-select"
                value={groupFilter}
                onChange={(e) => handleGroupChange(e.target.value as SubjectGroup)}
                className="w-full rounded-xl border border-slate-700 bg-[#070a10] px-3.5 py-2.5 text-sm text-white focus:border-cyan-400 focus:outline-none focus-visible:ring-2 focus-visible:ring-cyan-400/40"
              >
                {SUBJECT_GROUP_ORDER.map((g) => (
                  <option key={g} value={g}>
                    {GROUP_META[g].label}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label htmlFor="lesson-year-select" className="block text-sm font-medium text-slate-200 mb-1.5">
                বর্ষ
              </label>
              <select
                id="lesson-year-select"
                value={year}
                onChange={(e) => setYear(e.target.value as YearLevel)}
                className="w-full rounded-xl border border-slate-700 bg-[#070a10] px-3.5 py-2.5 text-sm text-white focus:border-cyan-400 focus:outline-none focus-visible:ring-2 focus-visible:ring-cyan-400/40"
              >
                <option value="1st">{YEAR_LABELS['1st']}</option>
                <option value="2nd">{YEAR_LABELS['2nd']}</option>
              </select>
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
            <div className="sm:col-span-2">
              <label htmlFor="lesson-subject-select" className="block text-sm font-medium text-slate-200 mb-1.5">
                বিষয় ও পত্র
              </label>
              <select
                id="lesson-subject-select"
                value={subjectId}
                onChange={(e) => handleSubjectChange(e.target.value)}
                className="w-full rounded-xl border border-slate-700 bg-[#070a10] px-3.5 py-2.5 text-sm text-white focus:border-cyan-400 focus:outline-none focus-visible:ring-2 focus-visible:ring-cyan-400/40"
              >
                {groupSubjects.map((s) => (
                  <option key={s.id} value={s.id}>
                    {s.name}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label htmlFor="lesson-date-input" className="block text-sm font-medium text-slate-200 mb-1.5">
                তারিখ
              </label>
              <input
                id="lesson-date-input"
                type="date"
                value={date}
                onChange={(e) => setDate(e.target.value)}
                className="w-full rounded-xl border border-slate-700 bg-[#070a10] px-3 py-2.5 text-sm text-white focus:border-cyan-400 focus:outline-none focus-visible:ring-2 focus-visible:ring-cyan-400/40 font-latin"
              />
            </div>
          </div>

          <div>
            <label htmlFor="lesson-classwork-input" className="block text-sm font-medium text-slate-200 mb-1.5">
              ক্লাসে যা পড়ানো হয়েছে
            </label>
            <textarea
              id="lesson-classwork-input"
              rows={3}
              maxLength={FIELD_LIMITS.classworkMax}
              value={classwork}
              onChange={(e) => setClasswork(e.target.value)}
              placeholder="আজকের ক্লাসে যে অধ্যায় বা বিষয় পড়ানো হয়েছে তা লিখুন..."
              className="w-full rounded-xl border border-slate-700 bg-[#070a10] px-4 py-3 text-sm text-white placeholder:text-slate-500 focus:border-cyan-400 focus:outline-none focus-visible:ring-2 focus-visible:ring-cyan-400/40 leading-relaxed"
            />
          </div>

          <div>
            <label htmlFor="lesson-homework-input" className="block text-sm font-medium text-slate-200 mb-1.5">
              বাড়ির কাজ (ঐচ্ছিক)
            </label>
            <textarea
              id="lesson-homework-input"
              rows={2}
              maxLength={FIELD_LIMITS.homeworkMax}
              value={homework}
              onChange={(e) => setHomework(e.target.value)}
              placeholder="শিক্ষার্থীদের জন্য বাড়ির কাজ লিখুন..."
              className="w-full rounded-xl border border-slate-700 bg-[#070a10] px-4 py-3 text-sm text-white placeholder:text-slate-500 focus:border-cyan-400 focus:outline-none focus-visible:ring-2 focus-visible:ring-cyan-400/40 leading-relaxed"
            />
          </div>

          {/* Camera & Gallery Photo Attachment for Subject Notes / Homework */}
          <div className="rounded-xl border border-slate-800 bg-[#070a10]/70 p-4">
            <p className="text-sm font-medium text-slate-200 mb-1">
              খাতা বা বইয়ের ছবি যোগ করুন (ঐচ্ছিক)
            </p>
            <p className="text-xs text-slate-400 mb-3">
              ক্যামেরা দিয়ে ছবি তুলুন অথবা গ্যালারি থেকে সিলেক্ট করুন।
            </p>

            <input
              ref={cameraInputRef}
              type="file"
              accept="image/*"
              capture="environment"
              onChange={handleFileSelected}
              className="hidden"
              aria-label="ক্যামেরা দিয়ে ছবি তুলুন"
            />
            <input
              ref={galleryInputRef}
              type="file"
              accept="image/*"
              onChange={handleFileSelected}
              className="hidden"
              aria-label="গ্যালারি থেকে ছবি নির্বাচন করুন"
            />

            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                disabled={compressing}
                onClick={() => cameraInputRef.current?.click()}
                className="inline-flex items-center gap-2 rounded-lg border border-cyan-500/40 bg-cyan-500/15 hover:bg-cyan-500/25 disabled:opacity-60 px-3.5 py-2 text-xs sm:text-sm font-medium text-cyan-200 transition-colors cursor-pointer whitespace-nowrap"
              >
                <Camera className="w-4 h-4" aria-hidden="true" />
                ক্যামেরা দিয়ে ছবি তুলুন
              </button>
              <button
                type="button"
                disabled={compressing}
                onClick={() => galleryInputRef.current?.click()}
                className="inline-flex items-center gap-2 rounded-lg border border-slate-600 bg-slate-800/80 hover:bg-slate-700 disabled:opacity-60 px-3.5 py-2 text-xs sm:text-sm font-medium text-slate-100 transition-colors cursor-pointer whitespace-nowrap"
              >
                <ImagePlus className="w-4 h-4" aria-hidden="true" />
                গ্যালারি থেকে ছবি দিন
              </button>
              {compressing && (
                <span className="inline-flex items-center gap-1.5 text-xs text-cyan-300">
                  <Loader2 className="w-3.5 h-3.5 animate-spin" aria-hidden="true" />
                  ছবি প্রস্তুত হচ্ছে...
                </span>
              )}
            </div>

            {photoDataUrl && (
              <div className="mt-3 relative inline-block w-full">
                <img
                  src={photoDataUrl}
                  alt="সংযুক্ত পড়ার ছবি"
                  referrerPolicy="no-referrer"
                  className="max-h-48 w-full rounded-xl object-contain bg-slate-950/80 border border-slate-700"
                />
                <button
                  type="button"
                  onClick={() => setPhotoDataUrl('')}
                  className="mt-2 inline-flex items-center gap-1.5 rounded-lg border border-rose-500/40 bg-rose-500/10 hover:bg-rose-500/20 px-3 py-1.5 text-xs font-medium text-rose-200 transition-colors cursor-pointer"
                >
                  <Trash2 className="w-3.5 h-3.5" aria-hidden="true" />
                  ছবি সরান
                </button>
              </div>
            )}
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
              disabled={submitting || compressing}
              className="rounded-lg bg-cyan-500 hover:bg-cyan-400 disabled:opacity-60 px-5 py-2.5 text-sm font-semibold text-slate-950 transition-colors cursor-pointer"
            >
              {submitting ? 'সেভ হচ্ছে...' : 'সেভ করুন'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
