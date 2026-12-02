import { normaliseResult, type CheckerResult } from './checker.service.js';

const base: CheckerResult = {
  readable: true,
  question: 'Factorise x^2-5x+6',
  steps: [
    { index: 1, transcribed: 'a', correct: true, comment: null },
    { index: 2, transcribed: 'b', correct: false, comment: 'sign' },
    { index: 3, transcribed: 'c', correct: false, comment: 'carried' },
  ],
  firstIncorrectStepIndex: 3,
  mistakeExplanation: '',
  correctedSolution: [],
  finalAnswerCorrect: false,
  likelyTopicSlug: 'factorisation',
  likelyRootCauseTopicSlugs: ['directed-numbers', 'factorisation', 'made-up'],
  encouragement: '',
};

describe('normaliseResult', () => {
  const slugs = new Set(['factorisation', 'directed-numbers']);

  it('recomputes the first incorrect step from the step flags', () => {
    expect(normaliseResult(base, slugs).firstIncorrectStepIndex).toBe(2);
  });

  it('drops unknown topic slugs and the main topic from root causes', () => {
    expect(normaliseResult(base, slugs).likelyRootCauseTopicSlugs).toEqual(['directed-numbers']);
    expect(normaliseResult({ ...base, likelyTopicSlug: 'nope' }, slugs).likelyTopicSlug).toBe('');
  });
});
