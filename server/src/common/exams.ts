/** Exams with their own practice bank and mock tests. */
export const EXAMS = ['jamb'] as const;
export type Exam = (typeof EXAMS)[number];

export const EXAM_INFO: Record<Exam, { name: string; fullName: string; mockQuestions: number; mockMinutes: number }> = {
  // UTME Mathematics: 40 four-option questions; the whole 4-subject paper is 2 hours, so about 30 minutes each.
  jamb: { name: 'JAMB', fullName: 'JAMB UTME Mathematics', mockQuestions: 40, mockMinutes: 30 },
};
