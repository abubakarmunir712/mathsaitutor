import { useMutation, useQuery } from '@tanstack/react-query'
import { useEffect, useState } from 'react'
import { useSearchParams } from 'react-router'
import { Icon } from '../components/Icon'
import { Alert, Button, Card, ErrorState, LinkButton, PageHeader, PageSkeleton, Spinner } from '../components/ui'
import { api, errorMessage } from '../lib/api'
import { useMe, useRefreshCredits } from '../lib/auth'

interface Pkg {
  id: string
  code: string
  name: string
  credits: number
  priceKobo: number
}

interface Tx {
  id: string
  type: string
  amount: number
  balanceAfter: number
  note: string | null
  createdAt: string
}

const naira = (kobo: number) => `₦${(kobo / 100).toLocaleString('en-NG')}`

const TX_LABEL: Record<string, string> = {
  signup_bonus: 'Welcome bonus',
  purchase: 'Bought credits',
  spend_tutor: 'Tutor question',
  spend_checker: 'Work check',
  refund: 'Refund',
  admin_adjust: 'Adjustment',
}

export default function Credits() {
  const { data: me } = useMe()
  const packages = useQuery({ queryKey: ['credits', 'packages'], queryFn: () => api<Pkg[]>('/credits/packages') })
  const history = useQuery({ queryKey: ['credits', 'history'], queryFn: () => api<Tx[]>('/credits/history') })
  const buy = useMutation({
    mutationFn: (packageCode: string) => api<{ authorizationUrl: string }>('/payments/initialize', { method: 'POST', json: { packageCode } }),
    onSuccess: ({ authorizationUrl }) => window.location.assign(authorizationUrl),
  })
  if (packages.isPending) return <PageSkeleton />
  if (packages.isError) return <ErrorState message={errorMessage(packages.error)} onRetry={() => packages.refetch()} />
  return (
    <div className="space-y-4">
      <PageHeader title="Credits" back="/home" />
      <Card className="flex items-center gap-4 bg-sun-100">
        <Icon name="coin" className="h-10 w-10 text-amber-700" />
        <div>
          <p className="text-3xl font-extrabold text-amber-900">{me?.creditBalance ?? 0}</p>
          <p className="text-sm text-amber-900">credits left</p>
        </div>
      </Card>
      <Card>
        <h2 className="mb-1 font-bold">What uses credits?</h2>
        <ul className="space-y-1 text-slate-700">
          <li>• Tutor question: usually <strong>1 credit</strong> (longer answers can use a little more)</li>
          <li>• Checking your working: usually <strong>2 credits</strong> (free if we can't read the photo)</li>
          <li>• Diagnostic test, lessons and retests: <strong>free</strong></li>
        </ul>
      </Card>
      <h2 className="text-lg font-bold">Top up</h2>
      {buy.isError && <Alert kind="error">{errorMessage(buy.error)}</Alert>}
      <div className="space-y-2">
        {packages.data.map((p) => (
          <Card key={p.code} className="flex items-center justify-between gap-3">
            <div>
              <p className="font-bold">{p.name}</p>
              <p className="text-slate-600">{p.credits} credits</p>
            </div>
            <Button full={false} loading={buy.isPending && buy.variables === p.code} disabled={buy.isPending} onClick={() => buy.mutate(p.code)}>
              {naira(p.priceKobo)}
            </Button>
          </Card>
        ))}
      </div>
      <p className="text-center text-xs text-slate-500">Secure payment by Paystack (card, bank transfer, USSD). We never see your card details.</p>
      {!!history.data?.length && (
        <Card>
          <h2 className="mb-1 font-bold">History</h2>
          <ul className="divide-y divide-slate-100 text-sm">
            {history.data.map((t) => (
              <li key={t.id} className="flex items-center justify-between gap-2 py-2">
                <span className="min-w-0">
                  <span className="block font-medium">{TX_LABEL[t.type] ?? t.type}</span>
                  <span className="block truncate text-xs text-slate-500">{new Date(t.createdAt).toLocaleString()}</span>
                </span>
                <span className={`shrink-0 font-semibold ${t.amount > 0 ? 'text-green-800' : 'text-slate-700'}`}>
                  {t.amount > 0 ? '+' : ''}
                  {t.amount}
                </span>
              </li>
            ))}
          </ul>
        </Card>
      )}
    </div>
  )
}

/** Paystack redirects here with ?reference=…; the server verifies with Paystack before crediting. */
export function PaymentCallback() {
  const [params] = useSearchParams()
  const reference = params.get('reference') ?? params.get('trxref')
  const refreshCredits = useRefreshCredits()
  const [slow, setSlow] = useState(false)
  useEffect(() => {
    const t = setTimeout(() => setSlow(true), 30_000)
    return () => clearTimeout(t)
  }, [])
  const verify = useQuery({
    queryKey: ['payments', 'verify', reference],
    queryFn: () => api<{ status: 'pending' | 'success' | 'failed'; credits: number; balance: number }>(`/payments/verify/${encodeURIComponent(reference!)}`),
    enabled: !!reference,
    // Webhooks can lag a few seconds behind the redirect.
    refetchInterval: (q) => (q.state.data?.status === 'pending' && q.state.dataUpdateCount < 10 ? 3000 : false),
  })
  useEffect(() => {
    if (verify.data?.status === 'success') refreshCredits()
  }, [verify.data?.status]) // eslint-disable-line react-hooks/exhaustive-deps

  if (!reference) return <ErrorState message="No payment reference found." />
  if (verify.isError) return <ErrorState message={errorMessage(verify.error)} onRetry={() => verify.refetch()} />
  const status = verify.data?.status
  return (
    <div className="space-y-4">
      <PageHeader title="Payment" />
      <Card className="space-y-2 text-center">
        {!status || status === 'pending' ? (
          <>
            <Spinner className="mx-auto h-10 w-10 text-brand-700" />
            <p className="text-slate-700">Confirming your payment with Paystack…</p>
          </>
        ) : status === 'success' ? (
          <>
            <p className="text-4xl">🎉</p>
            <p className="text-lg font-bold">{verify.data!.credits} credits added!</p>
            <p className="text-slate-700">You now have {verify.data!.balance} credits.</p>
          </>
        ) : (
          <>
            <p className="text-lg font-bold">Payment not completed</p>
            <p className="text-slate-700">No money was taken for credits. You can try again.</p>
          </>
        )}
      </Card>
      {status === 'pending' && slow && (
        <Alert kind="info">This is taking longer than usual. Your credits will appear automatically once Paystack confirms the payment.</Alert>
      )}
      <LinkButton to={status === 'failed' ? '/credits' : '/home'}>{status === 'failed' ? 'Back to top up' : 'Continue learning'}</LinkButton>
    </div>
  )
}
