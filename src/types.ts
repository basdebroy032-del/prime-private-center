export type YearLevel = '1st' | '2nd';

export type SubjectGroup = 'compulsory' | 'science' | 'humanities' | 'business';

export type PaperType = '1st' | '2nd' | 'single';

export type ActiveTab = 'lessons' | 'exams';

export interface HscSubject {
  id: string;
  name: string;
  shortName: string;
  group: SubjectGroup;
  paper: PaperType;
  /** Default year recommendation (1st paper typically 1st year, 2nd paper typically 2nd year, both years can use any paper). */
  typicalYear: YearLevel | 'both';
}

export interface SettingsDoc {
  noticeText: string;
  noticeDate: string;
  centerTagline: string;
  updatedAt?: unknown;
}

export interface LessonDoc {
  id: string;
  subjectId: string;
  subjectName: string;
  year: YearLevel;
  group: SubjectGroup;
  paper: PaperType;
  date: string;
  classwork: string;
  homework: string;
  photoDataUrl?: string;
  isPublished: boolean;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface ExamDoc {
  id: string;
  title: string;
  subjectId: string;
  subjectName: string;
  year: YearLevel;
  group: SubjectGroup;
  examDate: string;
  examTime: string;
  totalMarks: number;
  syllabus: string;
  isPublished: boolean;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface LessonFormInput {
  subjectId: string;
  year: YearLevel;
  date: string;
  classwork: string;
  homework: string;
  photoDataUrl?: string;
}

export interface ExamFormInput {
  title: string;
  subjectId: string;
  year: YearLevel;
  examDate: string;
  examTime: string;
  totalMarks: number;
  syllabus: string;
}

export interface NoticeFormInput {
  noticeText: string;
  noticeDate: string;
  centerTagline: string;
}
