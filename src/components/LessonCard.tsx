import { Maximize2, Pencil, Trash2 } from 'lucide-react';
import { GROUP_META, YEAR_LABELS } from '../data/subjects';
import type { LessonDoc } from '../types';

interface LessonCardProps {
  lesson: LessonDoc;
  isTeacherMode: boolean;
  onEdit: (lesson: LessonDoc) => void;
  onDelete: (lesson: LessonDoc) => void;
  onZoomPhoto: (src: string, alt: string, caption?: string) => void;
}

export function LessonCard({
  lesson,
  isTeacherMode,
  onEdit,
  onDelete,
  onZoomPhoto,
}: LessonCardProps) {
  const meta = GROUP_META[lesson.group];

  return (
    <article
      className={`rounded-2xl border ${meta.accentBorder} bg-[#0e1422] ${meta.glowShadow} p-5 sm:p-6 transition-transform duration-150`}
    >
      <div className="flex items-start justify-between gap-4 mb-4">
        <div className="min-w-0">
          <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5 text-xs text-slate-400 mb-1">
            <span>{YEAR_LABELS[lesson.year]}</span>
            <span aria-hidden="true">·</span>
            <span>{meta.label}</span>
          </div>
          <h4 className={`text-lg sm:text-xl font-semibold ${meta.accentText} leading-snug`}>
            {lesson.subjectName}
          </h4>
        </div>

        {isTeacherMode && (
          <div className="flex items-center gap-1.5 shrink-0">
            <button
              type="button"
              onClick={() => onEdit(lesson)}
              aria-label={`${lesson.subjectName} সম্পাদনা করুন`}
              className="inline-flex items-center gap-1.5 rounded-lg border border-slate-700 bg-slate-800/80 hover:bg-slate-700 text-slate-200 px-3 py-1.5 text-xs font-medium transition-colors cursor-pointer whitespace-nowrap"
            >
              <Pencil className="w-3.5 h-3.5" aria-hidden="true" />
              এডিট
            </button>
            <button
              type="button"
              onClick={() => onDelete(lesson)}
              aria-label={`${lesson.subjectName} মুছে ফেলুন`}
              className="inline-flex items-center gap-1.5 rounded-lg border border-rose-500/35 bg-rose-500/10 hover:bg-rose-500/20 text-rose-200 px-3 py-1.5 text-xs font-medium transition-colors cursor-pointer whitespace-nowrap"
            >
              <Trash2 className="w-3.5 h-3.5" aria-hidden="true" />
              মুছুন
            </button>
          </div>
        )}
      </div>

      <div className="space-y-4">
        <div>
          <p className="text-xs font-medium text-slate-400 mb-1.5">ক্লাসে যা পড়ানো হয়েছে</p>
          <p className="text-[15px] text-slate-100 leading-relaxed whitespace-pre-line">
            {lesson.classwork}
          </p>
        </div>

        <div className="border-t border-slate-800/90 pt-4">
          <p className="text-xs font-medium text-slate-400 mb-1.5">বাড়ির কাজ</p>
          <p className="text-[15px] text-slate-200 leading-relaxed whitespace-pre-line">
            {lesson.homework ? lesson.homework : 'আজ কোনো বাড়ির কাজ দেওয়া হয়নি।'}
          </p>
        </div>

        {lesson.photoDataUrl && (
          <div className="border-t border-slate-800/90 pt-4">
            <div className="flex items-center justify-between gap-3 mb-2">
              <p className="text-xs font-medium text-slate-400">সংযুক্ত ছবি</p>
              <button
                type="button"
                onClick={() =>
                  onZoomPhoto(
                    lesson.photoDataUrl!,
                    `${lesson.subjectName} এর ছবি`,
                    lesson.subjectName,
                  )
                }
                className="inline-flex items-center gap-1 text-xs text-cyan-300 hover:text-cyan-200 cursor-pointer"
              >
                <Maximize2 className="w-3.5 h-3.5" aria-hidden="true" />
                বড় করে দেখুন
              </button>
            </div>
            <button
              type="button"
              onClick={() =>
                onZoomPhoto(
                  lesson.photoDataUrl!,
                  `${lesson.subjectName} এর ছবি`,
                  lesson.subjectName,
                )
              }
              className="block w-full overflow-hidden rounded-xl border border-slate-700/90 bg-[#070a10] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-cyan-400 cursor-zoom-in"
            >
              <img
                src={lesson.photoDataUrl}
                alt={`${lesson.subjectName} এর সংযুক্ত ছবি`}
                referrerPolicy="no-referrer"
                className="max-h-80 w-full object-contain hover:scale-[1.01] transition-transform duration-150"
              />
            </button>
          </div>
        )}
      </div>
    </article>
  );
}
