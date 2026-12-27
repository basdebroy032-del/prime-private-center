import { Calendar, CheckCircle2, Clock, Pencil, Trash2 } from 'lucide-react';
import { GROUP_META, YEAR_LABELS } from '../data/subjects';
import type { ExamDoc } from '../types';
import { formatBengaliDateShort, getExamCountdown, toBengaliDigits } from '../utils/formatters';

interface ExamCardProps {
  exam: ExamDoc;
  isTeacherMode: boolean;
  onEdit: (exam: ExamDoc) => void;
  onDelete: (exam: ExamDoc) => void;
}

export function ExamCard({ exam, isTeacherMode, onEdit, onDelete }: ExamCardProps) {
  const meta = GROUP_META[exam.group];
  const countdown = getExamCountdown(exam.examDate);

  const toneClass =
    countdown.tone === 'today'
      ? 'text-amber-300'
      : countdown.tone === 'upcoming'
        ? 'text-emerald-300'
        : 'text-slate-400';

  return (
    <article
      className={`rounded-2xl border ${meta.accentBorder} bg-[#0e1422] ${meta.glowShadow} p-5 sm:p-6`}
    >
      <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-3 mb-4">
        <div className="min-w-0">
          <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5 text-xs text-slate-400 mb-1">
            <span>{exam.subjectName}</span>
            <span aria-hidden="true">·</span>
            <span>{YEAR_LABELS[exam.year]}</span>
            <span aria-hidden="true">·</span>
            <span>{meta.shortLabel}</span>
          </div>
          <h4 className={`text-lg sm:text-xl font-semibold ${meta.accentText} leading-snug`}>
            {exam.title}
          </h4>
        </div>

        <div className="flex items-center gap-2 shrink-0">
          <span className={`inline-flex items-center gap-1.5 text-xs font-medium ${toneClass} whitespace-nowrap`}>
            {countdown.tone === 'past' ? (
              <CheckCircle2 className="w-3.5 h-3.5" aria-hidden="true" />
            ) : (
              <Clock className="w-3.5 h-3.5" aria-hidden="true" />
            )}
            {countdown.label}
          </span>
        </div>
      </div>

      <div className="flex flex-wrap items-center gap-x-5 gap-y-2 text-sm text-slate-300 mb-4 tabular-nums">
        <span className="inline-flex items-center gap-1.5">
          <Calendar className="w-4 h-4 text-slate-400" aria-hidden="true" />
          তারিখ: {formatBengaliDateShort(exam.examDate)}
        </span>
        <span className="inline-flex items-center gap-1.5">
          <Clock className="w-4 h-4 text-slate-400" aria-hidden="true" />
          সময়: {exam.examTime}
        </span>
        <span>পূর্ণমান: {toBengaliDigits(exam.totalMarks)}</span>
      </div>

      <div className="border-t border-slate-800/90 pt-4">
        <p className="text-xs font-medium text-slate-400 mb-1.5">পরীক্ষার সিলেবাস ও অধ্যায়সমূহ</p>
        <p className="text-[15px] text-slate-100 leading-relaxed whitespace-pre-line">
          {exam.syllabus}
        </p>
      </div>

      {isTeacherMode && (
        <div className="flex items-center justify-end gap-2 mt-4 pt-3 border-t border-slate-800/70">
          <button
            type="button"
            onClick={() => onEdit(exam)}
            aria-label={`${exam.title} সম্পাদনা করুন`}
            className="inline-flex items-center gap-1.5 rounded-lg border border-slate-700 bg-slate-800/80 hover:bg-slate-700 text-slate-200 px-3 py-1.5 text-xs font-medium transition-colors cursor-pointer whitespace-nowrap"
          >
            <Pencil className="w-3.5 h-3.5" aria-hidden="true" />
            এডিট
          </button>
          <button
            type="button"
            onClick={() => onDelete(exam)}
            aria-label={`${exam.title} মুছে ফেলুন`}
            className="inline-flex items-center gap-1.5 rounded-lg border border-rose-500/35 bg-rose-500/10 hover:bg-rose-500/20 text-rose-200 px-3 py-1.5 text-xs font-medium transition-colors cursor-pointer whitespace-nowrap"
          >
            <Trash2 className="w-3.5 h-3.5" aria-hidden="true" />
            মুছুন
          </button>
        </div>
      )}
    </article>
  );
}
