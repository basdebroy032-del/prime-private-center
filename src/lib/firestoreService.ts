import {
  collection,
  doc,
  limit,
  onSnapshot,
  query,
  serverTimestamp,
  setDoc,
  where,
  writeBatch,
  type Unsubscribe,
} from 'firebase/firestore';
import {
  DEFAULT_NOTICE_TEXT,
  DEFAULT_TAGLINE,
  FIELD_LIMITS,
  getSubjectById,
} from '../data/subjects';
import type {
  ExamDoc,
  ExamFormInput,
  LessonDoc,
  LessonFormInput,
  NoticeFormInput,
  SettingsDoc,
} from '../types';
import { generateSafeId, getTodayIsoDate, hashPin, isValidIsoDate } from '../utils/formatters';
import { db, handleFirestoreError, OperationType } from './firebase';

const AUTH_PROOF_DOC = doc(db, 'auth_proofs', 'last_action');
const SETTINGS_DOC = doc(db, 'config', 'settings');
const AUTH_CONFIG_DOC = doc(db, 'config', 'auth');

function isPermissionDenied(error: unknown): boolean {
  if (!error || typeof error !== 'object') return false;
  const code = (error as { code?: unknown }).code;
  const message = (error as { message?: unknown }).message;
  return (
    code === 'permission-denied' ||
    (typeof message === 'string' && message.toLowerCase().includes('insufficient permissions'))
  );
}

/** Verifies the teacher PIN against Firestore Security Rules without exposing any PIN hash. */
export async function verifyTeacherPin(pin: string): Promise<{ ok: boolean; pinHash?: string; error?: string }> {
  try {
    const pinHash = await hashPin(pin);
    const nonce = generateSafeId('login');
    await setDoc(AUTH_PROOF_DOC, {
      pinHash,
      nonce,
      targetId: 'login',
      updatedAt: serverTimestamp(),
    });
    return { ok: true, pinHash };
  } catch (error) {
    if (isPermissionDenied(error)) {
      return { ok: false, error: 'ভুল পিন! অনুগ্রহ করে সঠিক পিন দিন।' };
    }
    handleFirestoreError(error, OperationType.WRITE, 'auth_proofs/last_action');
  }
}

export function subscribeSettings(
  onData: (settings: SettingsDoc | null) => void,
  onError?: (err: unknown) => void,
): Unsubscribe {
  return onSnapshot(
    SETTINGS_DOC,
    (snapshot) => {
      if (!snapshot.exists()) {
        onData(null);
        return;
      }
      const data = snapshot.data();
      onData({
        noticeText: typeof data.noticeText === 'string' ? data.noticeText : DEFAULT_NOTICE_TEXT,
        noticeDate: typeof data.noticeDate === 'string' ? data.noticeDate : getTodayIsoDate(),
        centerTagline:
          typeof data.centerTagline === 'string' ? data.centerTagline : DEFAULT_TAGLINE,
        updatedAt: data.updatedAt,
      });
    },
    (error) => {
      if (onError) onError(error);
      handleFirestoreError(error, OperationType.GET, 'config/settings');
    },
  );
}

export function subscribeLessons(
  onData: (lessons: LessonDoc[]) => void,
  onError?: (err: unknown) => void,
): Unsubscribe {
  const lessonsQuery = query(
    collection(db, 'lessons'),
    where('isPublished', '==', true),
    limit(200),
  );
  return onSnapshot(
    lessonsQuery,
    (snapshot) => {
      const items: LessonDoc[] = snapshot.docs.map((d) => {
        const data = d.data();
        return {
          id: d.id,
          subjectId: String(data.subjectId ?? ''),
          subjectName: String(data.subjectName ?? ''),
          year: data.year === '2nd' ? '2nd' : '1st',
          group:
            data.group === 'science' ||
            data.group === 'humanities' ||
            data.group === 'business'
              ? data.group
              : 'compulsory',
          paper: data.paper === '2nd' ? '2nd' : data.paper === 'single' ? 'single' : '1st',
          date: String(data.date ?? ''),
          classwork: String(data.classwork ?? ''),
          homework: String(data.homework ?? ''),
          photoDataUrl: typeof data.photoDataUrl === 'string' && data.photoDataUrl.length > 0 ? data.photoDataUrl : undefined,
          isPublished: Boolean(data.isPublished),
          createdAt: data.createdAt,
          updatedAt: data.updatedAt,
        };
      });
      onData(items);
    },
    (error) => {
      if (onError) onError(error);
      handleFirestoreError(error, OperationType.LIST, 'lessons');
    },
  );
}

export function subscribeExams(
  onData: (exams: ExamDoc[]) => void,
  onError?: (err: unknown) => void,
): Unsubscribe {
  const examsQuery = query(
    collection(db, 'exams'),
    where('isPublished', '==', true),
    limit(100),
  );
  return onSnapshot(
    examsQuery,
    (snapshot) => {
      const items: ExamDoc[] = snapshot.docs.map((d) => {
        const data = d.data();
        return {
          id: d.id,
          title: String(data.title ?? ''),
          subjectId: String(data.subjectId ?? ''),
          subjectName: String(data.subjectName ?? ''),
          year: data.year === '2nd' ? '2nd' : '1st',
          group:
            data.group === 'science' ||
            data.group === 'humanities' ||
            data.group === 'business'
              ? data.group
              : 'compulsory',
          examDate: String(data.examDate ?? ''),
          examTime: String(data.examTime ?? ''),
          totalMarks: Number(data.totalMarks ?? 0),
          syllabus: String(data.syllabus ?? ''),
          isPublished: Boolean(data.isPublished),
          createdAt: data.createdAt,
          updatedAt: data.updatedAt,
        };
      });
      onData(items);
    },
    (error) => {
      if (onError) onError(error);
      handleFirestoreError(error, OperationType.LIST, 'exams');
    },
  );
}

export async function saveNoticeSettings(pinHash: string, input: NoticeFormInput): Promise<void> {
  const noticeText = input.noticeText.trim().slice(0, FIELD_LIMITS.noticeTextMax);
  const centerTagline = input.centerTagline.trim().slice(0, FIELD_LIMITS.centerTaglineMax);
  const noticeDate = isValidIsoDate(input.noticeDate) ? input.noticeDate : getTodayIsoDate();

  if (!noticeText || !centerTagline) {
    throw new Error('নোটিশ এবং শিরোনাম ফাঁকা রাখা যাবে না।');
  }

  const nonce = generateSafeId('notice');
  try {
    const batch = writeBatch(db);
    batch.set(AUTH_PROOF_DOC, {
      pinHash,
      nonce,
      targetId: 'settings',
      updatedAt: serverTimestamp(),
    });
    batch.set(SETTINGS_DOC, {
      noticeText,
      noticeDate,
      centerTagline,
      actionNonce: nonce,
      updatedAt: serverTimestamp(),
    });
    await batch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, 'config/settings');
  }
}

export async function createLesson(pinHash: string, input: LessonFormInput): Promise<string> {
  const subject = getSubjectById(input.subjectId);
  if (!subject) throw new Error('সঠিক বিষয় নির্বাচন করুন।');
  const classwork = input.classwork.trim().slice(0, FIELD_LIMITS.classworkMax);
  const homework = input.homework.trim().slice(0, FIELD_LIMITS.homeworkMax);
  const photoDataUrl =
    typeof input.photoDataUrl === 'string' && input.photoDataUrl.length > 0
      ? input.photoDataUrl
      : '';
  if (photoDataUrl.length > FIELD_LIMITS.photoDataUrlMax) {
    throw new Error('ছবিটি অনেক বড়। অনুগ্রহ করে আরও ছোট একটি ছবি দিন।');
  }
  if (!classwork) throw new Error('ক্লাসে যা পড়ানো হয়েছে তা লিখুন।');
  if (!isValidIsoDate(input.date)) throw new Error('সঠিক তারিখ নির্বাচন করুন।');

  const lessonId = generateSafeId('lesson');
  const nonce = generateSafeId('n');
  try {
    const batch = writeBatch(db);
    batch.set(AUTH_PROOF_DOC, {
      pinHash,
      nonce,
      targetId: lessonId,
      updatedAt: serverTimestamp(),
    });
    batch.set(doc(db, 'lessons', lessonId), {
      subjectId: subject.id,
      subjectName: subject.name.slice(0, FIELD_LIMITS.subjectNameMax),
      year: input.year,
      group: subject.group,
      paper: subject.paper,
      date: input.date,
      classwork,
      homework,
      photoDataUrl,
      isPublished: true,
      actionNonce: nonce,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
    await batch.commit();
    return lessonId;
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, `lessons/${lessonId}`);
  }
}

export async function updateLesson(
  pinHash: string,
  lessonId: string,
  input: LessonFormInput,
): Promise<void> {
  const subject = getSubjectById(input.subjectId);
  if (!subject) throw new Error('সঠিক বিষয় নির্বাচন করুন।');
  const classwork = input.classwork.trim().slice(0, FIELD_LIMITS.classworkMax);
  const homework = input.homework.trim().slice(0, FIELD_LIMITS.homeworkMax);
  const photoDataUrl =
    typeof input.photoDataUrl === 'string' && input.photoDataUrl.length > 0
      ? input.photoDataUrl
      : '';
  if (photoDataUrl.length > FIELD_LIMITS.photoDataUrlMax) {
    throw new Error('ছবিটি অনেক বড়। অনুগ্রহ করে আরও ছোট একটি ছবি দিন।');
  }
  if (!classwork) throw new Error('ক্লাসে যা পড়ানো হয়েছে তা লিখুন।');
  if (!isValidIsoDate(input.date)) throw new Error('সঠিক তারিখ নির্বাচন করুন।');

  const nonce = generateSafeId('u');
  try {
    const batch = writeBatch(db);
    batch.set(AUTH_PROOF_DOC, {
      pinHash,
      nonce,
      targetId: lessonId,
      updatedAt: serverTimestamp(),
    });
    batch.update(doc(db, 'lessons', lessonId), {
      subjectId: subject.id,
      subjectName: subject.name.slice(0, FIELD_LIMITS.subjectNameMax),
      year: input.year,
      group: subject.group,
      paper: subject.paper,
      date: input.date,
      classwork,
      homework,
      photoDataUrl,
      isPublished: true,
      actionNonce: nonce,
      updatedAt: serverTimestamp(),
    });
    await batch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, `lessons/${lessonId}`);
  }
}

export async function deleteLesson(pinHash: string, lessonId: string): Promise<void> {
  const nonce = generateSafeId('d');
  try {
    const batch = writeBatch(db);
    batch.set(AUTH_PROOF_DOC, {
      pinHash,
      nonce,
      targetId: lessonId,
      updatedAt: serverTimestamp(),
    });
    batch.delete(doc(db, 'lessons', lessonId));
    await batch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, `lessons/${lessonId}`);
  }
}

export async function createExam(pinHash: string, input: ExamFormInput): Promise<string> {
  const subject = getSubjectById(input.subjectId);
  if (!subject) throw new Error('সঠিক বিষয় নির্বাচন করুন।');
  const title = input.title.trim().slice(0, FIELD_LIMITS.examTitleMax);
  const examTime = input.examTime.trim().slice(0, FIELD_LIMITS.examTimeMax);
  const syllabus = input.syllabus.trim().slice(0, FIELD_LIMITS.syllabusMax);
  const totalMarks = Math.min(
    FIELD_LIMITS.examMarksMax,
    Math.max(FIELD_LIMITS.examMarksMin, Math.round(Number(input.totalMarks))),
  );

  if (!title) throw new Error('পরীক্ষার শিরোনাম লিখুন।');
  if (!isValidIsoDate(input.examDate)) throw new Error('সঠিক পরীক্ষার তারিখ নির্বাচন করুন।');
  if (!examTime) throw new Error('পরীক্ষার সময় লিখুন।');
  if (!syllabus) throw new Error('পরীক্ষার সিলেবাস লিখুন।');

  const examId = generateSafeId('exam');
  const nonce = generateSafeId('n');
  try {
    const batch = writeBatch(db);
    batch.set(AUTH_PROOF_DOC, {
      pinHash,
      nonce,
      targetId: examId,
      updatedAt: serverTimestamp(),
    });
    batch.set(doc(db, 'exams', examId), {
      title,
      subjectId: subject.id,
      subjectName: subject.name.slice(0, FIELD_LIMITS.subjectNameMax),
      year: input.year,
      group: subject.group,
      examDate: input.examDate,
      examTime,
      totalMarks,
      syllabus,
      isPublished: true,
      actionNonce: nonce,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
    await batch.commit();
    return examId;
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, `exams/${examId}`);
  }
}

export async function updateExam(
  pinHash: string,
  examId: string,
  input: ExamFormInput,
): Promise<void> {
  const subject = getSubjectById(input.subjectId);
  if (!subject) throw new Error('সঠিক বিষয় নির্বাচন করুন।');
  const title = input.title.trim().slice(0, FIELD_LIMITS.examTitleMax);
  const examTime = input.examTime.trim().slice(0, FIELD_LIMITS.examTimeMax);
  const syllabus = input.syllabus.trim().slice(0, FIELD_LIMITS.syllabusMax);
  const totalMarks = Math.min(
    FIELD_LIMITS.examMarksMax,
    Math.max(FIELD_LIMITS.examMarksMin, Math.round(Number(input.totalMarks))),
  );

  if (!title) throw new Error('পরীক্ষার শিরোনাম লিখুন।');
  if (!isValidIsoDate(input.examDate)) throw new Error('সঠিক পরীক্ষার তারিখ নির্বাচন করুন।');
  if (!examTime) throw new Error('পরীক্ষার সময় লিখুন।');
  if (!syllabus) throw new Error('পরীক্ষার সিলেবাস লিখুন।');

  const nonce = generateSafeId('u');
  try {
    const batch = writeBatch(db);
    batch.set(AUTH_PROOF_DOC, {
      pinHash,
      nonce,
      targetId: examId,
      updatedAt: serverTimestamp(),
    });
    batch.update(doc(db, 'exams', examId), {
      title,
      subjectId: subject.id,
      subjectName: subject.name.slice(0, FIELD_LIMITS.subjectNameMax),
      year: input.year,
      group: subject.group,
      examDate: input.examDate,
      examTime,
      totalMarks,
      syllabus,
      isPublished: true,
      actionNonce: nonce,
      updatedAt: serverTimestamp(),
    });
    await batch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, `exams/${examId}`);
  }
}

export async function deleteExam(pinHash: string, examId: string): Promise<void> {
  const nonce = generateSafeId('d');
  try {
    const batch = writeBatch(db);
    batch.set(AUTH_PROOF_DOC, {
      pinHash,
      nonce,
      targetId: examId,
      updatedAt: serverTimestamp(),
    });
    batch.delete(doc(db, 'exams', examId));
    await batch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, `exams/${examId}`);
  }
}

export async function changeTeacherPin(
  currentPin: string,
  newPin: string,
): Promise<{ ok: boolean; newPinHash?: string; error?: string }> {
  try {
    const currentPinHash = await hashPin(currentPin);
    const newPinHash = await hashPin(newPin);
    const nonce = generateSafeId('pinchange');
    const batch = writeBatch(db);
    batch.set(AUTH_PROOF_DOC, {
      pinHash: currentPinHash,
      nonce,
      targetId: 'auth',
      updatedAt: serverTimestamp(),
    });
    batch.set(AUTH_CONFIG_DOC, {
      pinHash: newPinHash,
      actionNonce: nonce,
      updatedAt: serverTimestamp(),
    });
    await batch.commit();
    return { ok: true, newPinHash };
  } catch (error) {
    if (isPermissionDenied(error)) {
      return { ok: false, error: 'বর্তমান পিনটি সঠিক নয়।' };
    }
    handleFirestoreError(error, OperationType.WRITE, 'config/auth');
  }
}

/** Explicit teacher-triggered starter content seeding (<= 7 documents). */
export async function seedStarterData(pinHash: string): Promise<void> {
  const today = getTodayIsoDate();
  const nextWeekDate = new Date();
  nextWeekDate.setDate(nextWeekDate.getDate() + 6);
  const nextWeek = getTodayIsoDate(nextWeekDate);

  await saveNoticeSettings(pinHash, {
    noticeText: DEFAULT_NOTICE_TEXT,
    noticeDate: today,
    centerTagline: DEFAULT_TAGLINE,
  });

  await createLesson(pinHash, {
    subjectId: 'bangla-1',
    year: '1st',
    date: today,
    classwork: '‘অপরিচিতা’ গল্পের মূলভাব এবং কল্যাণীর চরিত্র নিয়ে বিস্তারিত আলোচনা করা হয়েছে।',
    homework: 'অনুধাবনমূলক প্রশ্ন ১, ২ ও ৩ নম্বর মুখস্থ করে খাতায় পরিষ্কার করে লিখে আনতে হবে।',
  });

  await createLesson(pinHash, {
    subjectId: 'civics-1',
    year: '1st',
    date: today,
    classwork: 'পৌরনীতি ও সুশাসনের পরিচিতি এবং সুশাসনের বৈশিষ্ট্যসমূহ নিয়ে আলোচনা।',
    homework: 'অধ্যায় ১ এর অনুধাবনমূলক প্রশ্ন ১ থেকে ৪ নং খাতায় লিখে আনতে হবে।',
  });

  await createLesson(pinHash, {
    subjectId: 'economics-2',
    year: '2nd',
    date: today,
    classwork: 'বাংলাদেশের অর্থনীতির বৈশিষ্ট্য এবং কৃষি খাতের গুরুত্ব আলোচনা।',
    homework: 'অধ্যায় ২ এর সৃজনশীল প্রশ্ন ১ ও ২ খাতায় অনুশীলন করে আনবে।',
  });

  await createLesson(pinHash, {
    subjectId: 'history-1',
    year: '1st',
    date: today,
    classwork: 'প্রাচীন বাংলার ইতিহাস ও শাসন ব্যবস্থা নিয়ে আলোচনা করা হয়েছে।',
    homework: 'অধ্যায় ৩ এর সংক্ষিপ্ত প্রশ্ন ১ থেকে ৫ নং খাতায় লিখে আনতে হবে।',
  });

  await createExam(pinHash, {
    title: 'বাংলা ১ম পত্র সাপ্তাহিক পরীক্ষা',
    subjectId: 'bangla-1',
    year: '1st',
    examDate: nextWeek,
    examTime: 'সকাল ১০:০০',
    totalMarks: 50,
    syllabus: 'গদ্যাংশ: অপরিচিতা, বিলাসী। পদ্যাংশ: সোনার তরী, বিদ্রোহী।',
  });
}
