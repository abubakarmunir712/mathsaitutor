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

/** Colour follows the measure everywhere: revenue is always blue, AI cost always orange, students aqua. */
export const COLORS = { revenue: '#2a78d6', cost: '#eb6834', students: '#1baf7a' } as const

const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec']
export const shortDay = (iso: string) => `${Number(iso.slice(8, 10))} ${MONTHS[Number(iso.slice(5, 7)) - 1]}`

export const ACTION_LABEL: Record<string, string> = {
  credits_added: 'Credits added',
  credits_removed: 'Credits removed',
  bulk_credits: 'Credits given to a group',
  password_reset: 'Password reset',
  suspended: 'Account suspended',
  reinstated: 'Account reinstated',
  payment_rechecked: 'Payment re-checked',
  bundle_created: 'Bundle created',
  bundle_changed: 'Bundle changed',
  signup_policy_changed: 'Sign-up rules changed',
  billing_changed: 'Billing settings changed',
  model_price_changed: 'Model price changed',
  model_price_removed: 'Model price removed',
  admin_added: 'Admin added',
  admin_removed: 'Admin removed',
}
