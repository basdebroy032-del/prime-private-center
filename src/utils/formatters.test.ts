import test from 'node:test';
import assert from 'node:assert/strict';
import {
  filterLessons,
  formatBengaliDate,
  getDateBadgeLabel,
  getExamCountdown,
  getShareStudentUrl,
  groupLessonsByDate,
  hashPin,
  isValidPinFormat,
  sortExamsByDate,
  toBengaliDigits,
} from './formatters';
import type { ExamDoc, LessonDoc } from '../types';

test('toBengaliDigits converts ASCII digits accurately', () => {
  assert.equal(toBengaliDigits('2026-12-26'), '২০২৬-১২-২৬');
  assert.equal(toBengaliDigits(50), '৫০');
});

test('formatBengaliDate renders Bengali weekday, day, month, and year', () => {
  assert.equal(formatBengaliDate('2026-10-20'), 'মঙ্গলবার, ২০ অক্টোবর ২০২৬');
  assert.equal(formatBengaliDate('2026-10-20', false), 'মঙ্গলবার, ২০ অক্টোবর');
});

test('getDateBadgeLabel labels today, yesterday, tomorrow', () => {
  assert.equal(getDateBadgeLabel('2026-12-26', '2026-12-26'), 'আজ');
  assert.equal(getDateBadgeLabel('2026-12-25', '2026-12-26'), 'গতকাল');
  assert.equal(getDateBadgeLabel('2026-12-27', '2026-12-26'), 'আগামীকাল');
  assert.equal(getDateBadgeLabel('2026-12-20', '2026-12-26'), null);
});

test('getExamCountdown handles today, future, and past exams', () => {
  assert.deepEqual(getExamCountdown('2026-12-26', '2026-12-26'), {
    label: 'আজ পরীক্ষা',
    tone: 'today',
  });
  assert.deepEqual(getExamCountdown('2026-12-30', '2026-12-26'), {
    label: '৪ দিন বাকি',
    tone: 'upcoming',
  });
  assert.deepEqual(getExamCountdown('2026-12-20', '2026-12-26'), {
    label: '৬ দিন আগে শেষ হয়েছে',
    tone: 'past',
  });
});

test('filterLessons and groupLessonsByDate narrow to allowed Humanities & Compulsory subjects and sort descending', () => {
  const sample: LessonDoc[] = [
    {
      id: 'l1',
      subjectId: 'history-1',
      subjectName: 'ইতিহাস ১ম পত্র',
      year: '1st',
      group: 'humanities',
      paper: '1st',
      date: '2026-12-24',
      classwork: 'প্রাচীন বাংলার ইতিহাস',
      homework: 'অধ্যায় ২',
      isPublished: true,
    },
    {
      id: 'l2',
      subjectId: 'civics-2',
      subjectName: 'পৌরনীতি ও সুশাসন ২য় পত্র',
      year: '2nd',
      group: 'humanities',
      paper: '2nd',
      date: '2026-12-26',
      classwork: 'ব্রিটিশ ভারতের প্রতিনিধিত্বশীল সরকার',
      homework: 'সংক্ষিপ্ত প্রশ্ন',
      isPublished: true,
    },
    {
      id: 'l3',
      subjectId: 'accounting-1',
      subjectName: 'হিসাববিজ্ঞান ১ম পত্র',
      year: '1st',
      group: 'business',
      paper: '1st',
      date: '2026-12-26',
      classwork: 'জাবেদা',
      homework: 'পৃষ্ঠা ৪৫',
      isPublished: true,
    },
  ];

  const allAllowed = filterLessons(sample, { year: 'all', group: 'all', subjectId: 'all' });
  assert.equal(allAllowed.length, 2);

  const humanitiesOnly = filterLessons(sample, { year: 'all', group: 'humanities', subjectId: 'all' });
  assert.equal(humanitiesOnly.length, 2);

  const grouped = groupLessonsByDate(humanitiesOnly);
  assert.equal(grouped[0].date, '2026-12-26');
  assert.equal(grouped[1].date, '2026-12-24');

  const secondYearOnly = filterLessons(sample, { year: '2nd', group: 'all', subjectId: 'all' });
  assert.equal(secondYearOnly.length, 1);
  assert.equal(secondYearOnly[0].id, 'l2');
});

test('sortExamsByDate places upcoming soonest first then past most recent first', () => {
  const exams: ExamDoc[] = [
    {
      id: 'past-old',
      title: 'পুরাতন পরীক্ষা',
      subjectId: 'bangla-1',
      subjectName: 'বাংলা ১ম পত্র',
      year: '1st',
      group: 'compulsory',
      examDate: '2026-12-10',
      examTime: 'সকাল ১০:০০',
      totalMarks: 50,
      syllabus: 'অধ্যায় ১',
      isPublished: true,
    },
    {
      id: 'future-far',
      title: 'দূরের পরীক্ষা',
      subjectId: 'physics-1',
      subjectName: 'পদার্থবিজ্ঞান ১ম পত্র',
      year: '1st',
      group: 'science',
      examDate: '2027-01-10',
      examTime: 'সকাল ১০:০০',
      totalMarks: 75,
      syllabus: 'অধ্যায় ২',
      isPublished: true,
    },
    {
      id: 'future-near',
      title: 'কাছের পরীক্ষা',
      subjectId: 'ict',
      subjectName: 'তথ্য ও যোগাযোগ প্রযুক্তি (ICT)',
      year: '1st',
      group: 'compulsory',
      examDate: '2026-12-29',
      examTime: 'বিকাল ৪:০০',
      totalMarks: 50,
      syllabus: 'অধ্যায় ৩',
      isPublished: true,
    },
  ];
  const sorted = sortExamsByDate(exams, '2026-12-26');
  assert.deepEqual(
    sorted.map((e) => e.id),
    ['future-near', 'future-far', 'past-old'],
  );
});

test('hashPin matches default Firestore rule digest and validates PIN format', async () => {
  assert.equal(isValidPinFormat('1234'), true);
  assert.equal(isValidPinFormat('12345678'), true);
  assert.equal(isValidPinFormat('12'), false);
  assert.equal(isValidPinFormat('abcd'), false);

  const digest = await hashPin('1234');
  assert.equal(digest, '7b300c2fe57151a6649813cb4d31a2ec44ed3f04915baf949faebb196ec27c63');
});

test('getShareStudentUrl enforces view=student query param', () => {
  assert.equal(
    getShareStudentUrl('https://example.com/?foo=bar#section'),
    'https://example.com/?foo=bar&view=student',
  );
});
