import { buildLearningPath, type PathTopic } from './path.js';

const topic = (slug: string, orderIndex: number, status: PathTopic['mastery']['status'], prerequisites: string[] = [], correct = 1, attempts = 4): PathTopic => ({
  id: slug,
  slug,
  title: slug,
  orderIndex,
  prerequisites,
  mastery: { status, correct, attempts, score: attempts ? correct / attempts : 0 },
});

describe('buildLearningPath', () => {
  it('recommends a weak prerequisite before the weak topic, with a reason', () => {
    const path = buildLearningPath(
      [topic('integers', 0, 'strong'), topic('common-factors', 1, 'weak', ['integers']), topic('factorisation', 2, 'weak', ['common-factors'])],
      3,
    );
    expect(path.map((p) => p.slug)).toEqual(['common-factors', 'factorisation']);
    expect(path[0].kind).toBe('foundation');
    expect(path[0].reason).toContain('needed for factorisation');
    expect(path[1].reason).toContain('common-factors (needed for factorisation) is also weak');
  });

  it('keeps a prerequisite chain together and in curriculum order', () => {
    const path = buildLearningPath(
      [
        topic('factors', 0, 'weak'),
        topic('stats-basics', 1, 'strong'),
        topic('factorisation', 2, 'weak', ['factors']),
        topic('quadratics', 3, 'weak', ['factorisation']),
        topic('statistics', 4, 'weak', ['stats-basics']),
      ],
      3,
    );
    expect(path.map((p) => [p.slug, p.kind])).toEqual([
      ['factors', 'foundation'],
      ['factorisation', 'foundation'],
      ['quadratics', 'weak'],
      ['statistics', 'weak'],
    ]);
  });

  it('puts the deepest weak prerequisite first', () => {
    const path = buildLearningPath(
      [topic('a', 0, 'weak'), topic('b', 1, 'weak', ['a']), topic('c', 2, 'weak', ['b'])],
      3,
    );
    expect(path.map((p) => p.slug)).toEqual(['a', 'b', 'c']);
  });

  it('suggests checking untested prerequisites, and lists developing topics last', () => {
    const path = buildLearningPath(
      [topic('base', 0, 'untested', [], 0, 0), topic('dev', 1, 'developing', [], 2, 3), topic('top', 2, 'weak', ['base'])],
      3,
    );
    expect(path.map((p) => [p.slug, p.kind])).toEqual([
      ['top', 'weak'],
      ['base', 'check'],
      ['dev', 'developing'],
    ]);
  });

  it('flags low-evidence results', () => {
    const path = buildLearningPath([topic('x', 0, 'weak', [], 0, 1)], 3);
    expect(path[0].reason).toContain('based on only 1 question');
  });

  it('is empty when nothing is weak or developing', () => {
    expect(buildLearningPath([topic('x', 0, 'strong')], 3)).toEqual([]);
  });
});
