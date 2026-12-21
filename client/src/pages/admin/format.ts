export const naira = (n: number) => `₦${n.toLocaleString('en-NG', { maximumFractionDigits: Math.abs(n) < 100 ? 2 : 0 })}`
export const usd = (n: number) => (n === 0 ? '$0' : Math.abs(n) < 0.01 ? `$${n.toFixed(4)}` : `$${n.toFixed(2)}`)
export const num = (n: number) => n.toLocaleString('en-NG')
export const day = (iso: string | null) => (iso ? new Date(iso).toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric' }) : '—')
export const dayTime = (iso: string | null) =>
  iso ? new Date(iso).toLocaleString('en-GB', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' }) : '—'

export const FEATURE_LABEL: Record<string, string> = {
  tutor: 'Tutor',
  checker: 'Check my working',
  retest_topup: 'Retest questions',
  seed_lesson: 'Lesson generation',
  seed_questions: 'Question generation',
}
