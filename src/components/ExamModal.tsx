import { useEffect, useState, type FormEvent } from 'react';
import { CalendarDays, X } from 'lucide-react';
import {
  FIELD_LIMITS,
  GROUP_META,
  HSC_SUBJECTS,
  SUBJECT_GROUP_ORDER,
  YEAR_LABELS,
  getSubjectById,
  getSubjectsByGroup,
} from '../data/subjects';
import type { ExamDoc, ExamFormInput, SubjectGroup, YearLevel } from '../types';
import { getTodayIsoDate } from '../utils/formatters';

interface ExamModalProps {
  open: boolean;
  editingExam: ExamDoc | null;
  onClose: () => void;
  onSave: (input: ExamFormInput, examId?: string) => Promise<void>;
}

export function ExamModal({ open, editingExam, onClose, onSave }: ExamModalProps) {
  const [groupFilter, setGroupFilter] = useState<SubjectGroup>('compulsory');
  const [subjectId, setSubjectId] = useState<string>(HSC_SUBJECTS[0].id);
  const [year, setYear] = useState<YearLevel>('1st');
  const [title, setTitle] = useState('');
  const [examDate, setExamDate] = useState<string>(getTodayIsoDate());
  const [examTime, setExamTime] = useState('সকাল ১০:০০ AM');
  const [totalMarks, setTotalMarks] = useState('50');
  const [syllabus, setSyllabus] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  useEffect(() => {
    if (!open) return;
    if (editingExam) {
      setGroupFilter(editingExam.group);
      setSubjectId(editingExam.subjectId);
      setYear(editingExam.year);
      setTitle(editingExam.title);
      setExamDate(editingExam.examDate);
      setExamTime(editingExam.examTime);
      setTotalMarks(String(editingExam.totalMarks));
      setSyllabus(editingExam.syllabus);
    } else {
      setGroupFilter('compulsory');
      setSubjectId(HSC_SUBJECTS[0].id);
      setYear('1st');
      setTitle('');
      setExamDate(getTodayIsoDate());
      setExamTime('সকাল ১০:০০ AM');
      setTotalMarks('50');
      setSyllabus('');
    }
    setError(null);
    setSubmitting(false);
  }, [open, editingExam]);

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

  async function handleSubmit(e: FormEvent) {
    e.preventDefault();
    const marksNum = Number(totalMarks);
    if (!title.trim()) {
      setError('পরীক্ষার শিরোনাম লিখুন।');
      return;
    }
    if (!examDate) {
      setError('সঠিক পরীক্ষার তারিখ দিন।');
      return;
    }
    if (!examTime.trim()) {
      setError('পরীক্ষার সময় লিখুন।');
      return;
    }
    if (!Number.isFinite(marksNum) || marksNum < 1 || marksNum > 1000) {
      setError('পূর্ণমান ১ থেকে ১০০০ এর মধ্যে হতে হবে।');
      return;
    }
    if (!syllabus.trim()) {
      setError('পরীক্ষার সিলেবাস লিখুন।');
      return;
    }

    setSubmitting(true);
    setError(null);
    try {
      await onSave(
        {
          title: title.trim(),
          subjectId,
          year,
          examDate,
          examTime: examTime.trim(),
          totalMarks: Math.round(marksNum),
          syllabus: syllabus.trim(),
        },
        editingExam?.id,
      );
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'পরীক্ষা সংরক্ষণ করতে সমস্যা হয়েছে।');
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 backdrop-blur-sm p-4 overflow-y-auto"
      role="dialog"
      aria-modal="true"
      aria-labelledby="exam-modal-title"
    >
      <div className="w-full max-w-xl rounded-2xl border border-slate-700/80 bg-[#0d1321] p-6 shadow-2xl my-auto">
        <div className="flex items-start justify-between gap-4 mb-5">
          <div className="flex items-center gap-3">
            <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-amber-500/15 border border-amber-500/30 text-amber-300">
              <CalendarDays className="w-5 h-5" aria-hidden="true" />
            </div>
            <div>
              <h2 id="exam-modal-title" className="text-lg font-semibold text-white">
                {editingExam ? 'পরীক্ষার সময়সূচী সম্পাদনা' : 'নতুন পরীক্ষা যোগ করুন'}
              </h2>
              <p className="text-xs text-slate-400">
                তারিখ, সময়, পূর্ণমান ও সিলেবাস সংরক্ষণ করুন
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
            <label htmlFor="exam-title-input" className="block text-sm font-medium text-slate-200 mb-1.5">
              পরীক্ষার নাম / শিরোনাম
            </label>
            <input
              id="exam-title-input"
              type="text"
              maxLength={FIELD_LIMITS.examTitleMax}
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              placeholder="যেমন: পদার্থবিজ্ঞান ১ম পত্র মডেল টেস্ট"
              className="w-full rounded-xl border border-slate-700 bg-[#070a10] px-4 py-2.5 text-sm text-white placeholder:text-slate-500 focus:border-amber-400 focus:outline-none focus-visible:ring-2 focus-visible:ring-amber-400/40"
            />
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label htmlFor="exam-group-select" className="block text-sm font-medium text-slate-200 mb-1.5">
                বিভাগ
              </label>
              <select
                id="exam-group-select"
                value={groupFilter}
                onChange={(e) => handleGroupChange(e.target.value as SubjectGroup)}
                className="w-full rounded-xl border border-slate-700 bg-[#070a10] px-3.5 py-2.5 text-sm text-white focus:border-amber-400 focus:outline-none focus-visible:ring-2 focus-visible:ring-amber-400/40"
              >
                {SUBJECT_GROUP_ORDER.map((g) => (
                  <option key={g} value={g}>
                    {GROUP_META[g].label}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label htmlFor="exam-year-select" className="block text-sm font-medium text-slate-200 mb-1.5">
                বর্ষ
              </label>
              <select
                id="exam-year-select"
                value={year}
                onChange={(e) => setYear(e.target.value as YearLevel)}
                className="w-full rounded-xl border border-slate-700 bg-[#070a10] px-3.5 py-2.5 text-sm text-white focus:border-amber-400 focus:outline-none focus-visible:ring-2 focus-visible:ring-amber-400/40"
              >
                <option value="1st">{YEAR_LABELS['1st']}</option>
                <option value="2nd">{YEAR_LABELS['2nd']}</option>
              </select>
            </div>
          </div>

          <div>
            <label htmlFor="exam-subject-select" className="block text-sm font-medium text-slate-200 mb-1.5">
              বিষয় ও পত্র
            </label>
            <select
              id="exam-subject-select"
              value={subjectId}
              onChange={(e) => handleSubjectChange(e.target.value)}
              className="w-full rounded-xl border border-slate-700 bg-[#070a10] px-3.5 py-2.5 text-sm text-white focus:border-amber-400 focus:outline-none focus-visible:ring-2 focus-visible:ring-amber-400/40"
            >
              {groupSubjects.map((s) => (
                <option key={s.id} value={s.id}>
                  {s.name}
                </option>
              ))}
            </select>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
            <div>
              <label htmlFor="exam-date-input" className="block text-sm font-medium text-slate-200 mb-1.5">
                তারিখ
              </label>
              <input
                id="exam-date-input"
                type="date"
                value={examDate}
                onChange={(e) => setExamDate(e.target.value)}
                className="w-full rounded-xl border border-slate-700 bg-[#070a10] px-3 py-2.5 text-sm text-white focus:border-amber-400 focus:outline-none focus-visible:ring-2 focus-visible:ring-amber-400/40 font-latin"
              />
            </div>

            <div>
              <label htmlFor="exam-time-input" className="block text-sm font-medium text-slate-200 mb-1.5">
                সময়
              </label>
              <input
                id="exam-time-input"
                type="text"
                maxLength={FIELD_LIMITS.examTimeMax}
                value={examTime}
                onChange={(e) => setExamTime(e.target.value)}
                placeholder="সকাল ১০:০০ AM"
                className="w-full rounded-xl border border-slate-700 bg-[#070a10] px-3.5 py-2.5 text-sm text-white focus:border-amber-400 focus:outline-none focus-visible:ring-2 focus-visible:ring-amber-400/40"
              />
            </div>

            <div>
              <label htmlFor="exam-marks-input" className="block text-sm font-medium text-slate-200 mb-1.5">
                পূর্ণমান
              </label>
              <input
                id="exam-marks-input"
                type="number"
                min={FIELD_LIMITS.examMarksMin}
                max={FIELD_LIMITS.examMarksMax}
                value={totalMarks}
                onChange={(e) => setTotalMarks(e.target.value)}
                className="w-full rounded-xl border border-slate-700 bg-[#070a10] px-3.5 py-2.5 text-sm text-white focus:border-amber-400 focus:outline-none focus-visible:ring-2 focus-visible:ring-amber-400/40 font-latin"
              />
            </div>
          </div>

          <div>
            <label htmlFor="exam-syllabus-input" className="block text-sm font-medium text-slate-200 mb-1.5">
              পরীক্ষার সিলেবাস ও অধ্যায়সমূহ
            </label>
            <textarea
              id="exam-syllabus-input"
              rows={3}
              maxLength={FIELD_LIMITS.syllabusMax}
              value={syllabus}
              onChange={(e) => setSyllabus(e.target.value)}
              placeholder="কোন কোন অধ্যায় থেকে পরীক্ষা হবে তা লিখুন..."
              className="w-full rounded-xl border border-slate-700 bg-[#070a10] px-4 py-3 text-sm text-white placeholder:text-slate-500 focus:border-amber-400 focus:outline-none focus-visible:ring-2 focus-visible:ring-amber-400/40 leading-relaxed"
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
              {submitting ? 'সেভ হচ্ছে...' : 'সেভ করুন'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
