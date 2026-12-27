import type { HscSubject, SubjectGroup, YearLevel } from '../types';

export const CENTER_NAME = 'প্রাইম প্রাইভেট সেন্টার';
export const DEFAULT_TAGLINE = 'ক্লাসের পড়া ও বাড়ির কাজ';
export const DEFAULT_NOTICE_TEXT =
  'সকল শিক্ষার্থীদের সময়মতো ক্লাসে উপস্থিত থাকতে এবং বাড়ির কাজ খাতায় পরিষ্কার করে লিখে আনতে বলা হচ্ছে।';

export const GROUP_META: Record<
  SubjectGroup,
  {
    label: string;
    shortLabel: string;
    accentText: string;
    accentBorder: string;
    accentRing: string;
    activeBg: string;
    glowShadow: string;
    softSurface: string;
  }
> = {
  compulsory: {
    label: 'আবশ্যিক',
    shortLabel: 'আবশ্যিক',
    accentText: 'text-cyan-300',
    accentBorder: 'border-cyan-500/40',
    accentRing: 'focus-visible:ring-cyan-400',
    activeBg: 'bg-cyan-500/20 text-cyan-100 border-cyan-400/60',
    glowShadow: 'shadow-[0_0_24px_-12px_rgba(34,211,238,0.45)]',
    softSurface: 'bg-cyan-500/8',
  },
  science: {
    label: 'বিজ্ঞান বিভাগ',
    shortLabel: 'বিজ্ঞান',
    accentText: 'text-emerald-300',
    accentBorder: 'border-emerald-500/40',
    accentRing: 'focus-visible:ring-emerald-400',
    activeBg: 'bg-emerald-500/20 text-emerald-100 border-emerald-400/60',
    glowShadow: 'shadow-[0_0_24px_-12px_rgba(52,211,153,0.45)]',
    softSurface: 'bg-emerald-500/8',
  },
  humanities: {
    label: 'মানবিক বিভাগ',
    shortLabel: 'মানবিক',
    accentText: 'text-amber-300',
    accentBorder: 'border-amber-500/40',
    accentRing: 'focus-visible:ring-amber-400',
    activeBg: 'bg-amber-500/20 text-amber-100 border-amber-400/60',
    glowShadow: 'shadow-[0_0_24px_-12px_rgba(251,191,36,0.42)]',
    softSurface: 'bg-amber-500/8',
  },
  business: {
    label: 'ব্যবসায় শিক্ষা বিভাগ',
    shortLabel: 'ব্যবসায় শিক্ষা',
    accentText: 'text-rose-300',
    accentBorder: 'border-rose-500/40',
    accentRing: 'focus-visible:ring-rose-400',
    activeBg: 'bg-rose-500/20 text-rose-100 border-rose-400/60',
    glowShadow: 'shadow-[0_0_24px_-12px_rgba(251,113,133,0.45)]',
    softSurface: 'bg-rose-500/8',
  },
};

export const YEAR_LABELS: Record<YearLevel, string> = {
  '1st': '১ম বর্ষ',
  '2nd': '২য় বর্ষ',
};

/** Only Compulsory & Humanities (মানবিক শাখা) groups are active for this center. */
export const SUBJECT_GROUP_ORDER: SubjectGroup[] = ['compulsory', 'humanities'];

/** Humanities (মানবিক শাখা) & Compulsory HSC textbook list with 1st & 2nd papers. */
export const HSC_SUBJECTS: HscSubject[] = [
  // Compulsory (আবশ্যিক)
  { id: 'bangla-1', name: 'বাংলা ১ম পত্র', shortName: 'বাংলা ১ম', group: 'compulsory', paper: '1st', typicalYear: 'both' },
  { id: 'bangla-2', name: 'বাংলা ২য় পত্র', shortName: 'বাংলা ২য়', group: 'compulsory', paper: '2nd', typicalYear: 'both' },
  { id: 'english-1', name: 'ইংরেজি ১ম পত্র', shortName: 'ইংরেজি ১ম', group: 'compulsory', paper: '1st', typicalYear: 'both' },
  { id: 'english-2', name: 'ইংরেজি ২য় পত্র', shortName: 'ইংরেজি ২য়', group: 'compulsory', paper: '2nd', typicalYear: 'both' },
  { id: 'ict', name: 'তথ্য ও যোগাযোগ প্রযুক্তি', shortName: 'তথ্য ও প্রযুক্তি', group: 'compulsory', paper: 'single', typicalYear: 'both' },

  // Humanities (মানবিক শাখা)
  { id: 'history-1', name: 'ইতিহাস ১ম পত্র', shortName: 'ইতিহাস ১ম', group: 'humanities', paper: '1st', typicalYear: '1st' },
  { id: 'history-2', name: 'ইতিহাস ২য় পত্র', shortName: 'ইতিহাস ২য়', group: 'humanities', paper: '2nd', typicalYear: '2nd' },
  { id: 'islamic-history-1', name: 'ইসলামের ইতিহাস ও সংস্কৃতি ১ম পত্র', shortName: 'ইসলামের ইতিহাস ১ম', group: 'humanities', paper: '1st', typicalYear: '1st' },
  { id: 'islamic-history-2', name: 'ইসলামের ইতিহাস ও সংস্কৃতি ২য় পত্র', shortName: 'ইসলামের ইতিহাস ২য়', group: 'humanities', paper: '2nd', typicalYear: '2nd' },
  { id: 'civics-1', name: 'পৌরনীতি ও সুশাসন ১ম পত্র', shortName: 'পৌরনীতি ১ম', group: 'humanities', paper: '1st', typicalYear: '1st' },
  { id: 'civics-2', name: 'পৌরনীতি ও সুশাসন ২য় পত্র', shortName: 'পৌরনীতি ২য়', group: 'humanities', paper: '2nd', typicalYear: '2nd' },
  { id: 'economics-1', name: 'অর্থনীতি ১ম পত্র', shortName: 'অর্থনীতি ১ম', group: 'humanities', paper: '1st', typicalYear: '1st' },
  { id: 'economics-2', name: 'অর্থনীতি ২য় পত্র', shortName: 'অর্থনীতি ২য়', group: 'humanities', paper: '2nd', typicalYear: '2nd' },
  { id: 'logic-1', name: 'যুক্তিবিদ্যা ১ম পত্র', shortName: 'যুক্তিবিদ্যা ১ম', group: 'humanities', paper: '1st', typicalYear: '1st' },
  { id: 'logic-2', name: 'যুক্তিবিদ্যা ২য় পত্র', shortName: 'যুক্তিবিদ্যা ২য়', group: 'humanities', paper: '2nd', typicalYear: '2nd' },
  { id: 'sociology-1', name: 'সমাজবিজ্ঞান ১ম পত্র', shortName: 'সমাজবিজ্ঞান ১ম', group: 'humanities', paper: '1st', typicalYear: '1st' },
  { id: 'sociology-2', name: 'সমাজবিজ্ঞান ২য় পত্র', shortName: 'সমাজবিজ্ঞান ২য়', group: 'humanities', paper: '2nd', typicalYear: '2nd' },
  { id: 'social-work-1', name: 'সমাজকর্ম ১ম পত্র', shortName: 'সমাজকর্ম ১ম', group: 'humanities', paper: '1st', typicalYear: '1st' },
  { id: 'social-work-2', name: 'সমাজকর্ম ২য় পত্র', shortName: 'সমাজকর্ম ২য়', group: 'humanities', paper: '2nd', typicalYear: '2nd' },
  { id: 'geography-1', name: 'ভূগোল ১ম পত্র', shortName: 'ভূগোল ১ম', group: 'humanities', paper: '1st', typicalYear: '1st' },
  { id: 'geography-2', name: 'ভূগোল ২য় পত্র', shortName: 'ভূগোল ২য়', group: 'humanities', paper: '2nd', typicalYear: '2nd' },
  { id: 'islamic-studies-1', name: 'ইসলাম শিক্ষা ১ম পত্র', shortName: 'ইসলাম শিক্ষা ১ম', group: 'humanities', paper: '1st', typicalYear: '1st' },
  { id: 'islamic-studies-2', name: 'ইসলাম শিক্ষা ২য় পত্র', shortName: 'ইসলাম শিক্ষা ২য়', group: 'humanities', paper: '2nd', typicalYear: '2nd' },
  { id: 'psychology-1', name: 'মনোবিজ্ঞান ১ম পত্র', shortName: 'মনোবিজ্ঞান ১ম', group: 'humanities', paper: '1st', typicalYear: '1st' },
  { id: 'psychology-2', name: 'মনোবিজ্ঞান ২য় পত্র', shortName: 'মনোবিজ্ঞান ২য়', group: 'humanities', paper: '2nd', typicalYear: '2nd' },
  { id: 'home-science-1', name: 'গার্হস্থ্য বিজ্ঞান ১ম পত্র', shortName: 'গার্হস্থ্য বিজ্ঞান ১ম', group: 'humanities', paper: '1st', typicalYear: '1st' },
  { id: 'home-science-2', name: 'গার্হস্থ্য বিজ্ঞান ২য় পত্র', shortName: 'গার্হস্থ্য বিজ্ঞান ২য়', group: 'humanities', paper: '2nd', typicalYear: '2nd' },
];

export const SUBJECT_BY_ID: Record<string, HscSubject> = Object.fromEntries(
  HSC_SUBJECTS.map((subject) => [subject.id, subject]),
);

export function getSubjectById(subjectId: string): HscSubject | undefined {
  return SUBJECT_BY_ID[subjectId];
}

export function getSubjectsByGroup(group: SubjectGroup | 'all'): HscSubject[] {
  if (group === 'all') return HSC_SUBJECTS;
  return HSC_SUBJECTS.filter((s) => s.group === group);
}

export interface FixedTeamMember {
  id: string;
  roleLabel: string;
  name: string;
  imagePath: string;
  badgeClass: string;
  borderClass: string;
  nameClass: string;
}

/** Hardcoded team portraits (intentionally locked so teacher panel cannot edit them). */
export const FIXED_DIRECTOR: FixedTeamMember = {
  id: 'director',
  roleLabel: 'পরিচালক',
  name: 'মো আরমান হোসেন',
  imagePath: '/assets/aistudio/file_00000000528c9211aae777ff0219d339_d3c78aa2.png',
  badgeClass: 'bg-cyan-500/18 border border-cyan-400/30 text-cyan-300',
  borderClass: 'border-cyan-500/35',
  nameClass: 'text-cyan-300',
};

export const FIXED_CREATIVE_TEAM: FixedTeamMember[] = [
  {
    id: 'designer',
    roleLabel: 'UI/UX DESIGNER',
    name: 'Md. Hanif Islam',
    imagePath: '/assets/aistudio/1798353859931_22a8eab4.jpg',
    badgeClass: 'bg-violet-500/18 border border-violet-400/30 text-violet-300',
    borderClass: 'border-violet-500/35',
    nameClass: 'text-white',
  },
  {
    id: 'developer',
    roleLabel: 'WEB DEVELOPER',
    name: 'Basudeb Fluxco',
    imagePath: '/assets/aistudio/1798353877961_44de34e9.jpg',
    badgeClass: 'bg-emerald-500/18 border border-emerald-400/30 text-emerald-400',
    borderClass: 'border-emerald-500/35',
    nameClass: 'text-white',
  },
];

/** Validation constants kept synchronized with firebase-blueprint.json */
export const FIELD_LIMITS = {
  noticeTextMax: 2000,
  centerTaglineMax: 200,
  subjectNameMax: 160,
  classworkMax: 3000,
  homeworkMax: 3000,
  photoDataUrlMax: 500000,
  examTitleMax: 200,
  examTimeMax: 60,
  syllabusMax: 3000,
  examMarksMin: 1,
  examMarksMax: 1000,
  pinMinLen: 4,
  pinMaxLen: 8,
} as const;
