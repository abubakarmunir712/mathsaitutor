import { useMutation, useQuery } from '@tanstack/react-query'
import { useState, type FormEvent } from 'react'
import { Link, useLocation, useNavigate, useParams, useSearchParams } from 'react-router'
import { Icon } from '../components/Icon'
import MathText, { InlineMath } from '../components/MathText'
import { Alert, Button, Card, ErrorState, Field, LinkButton, PageHeader, PageSkeleton, Spinner, inputClass } from '../components/ui'
import { api, ApiError, errorMessage } from '../lib/api'
import { useMe, useRefreshCredits } from '../lib/auth'
import { usePhoto } from '../lib/usePhoto'
import { t } from '../lib/strings'
import type { TopicSummary } from '../lib/types'

const COST = 3

interface Step {
  index: number
  transcribed: string
  correct: boolean
  comment: string | null
}

interface Submission {
  id: string
  createdAt: string
  questionText: string
  readable: boolean
  creditsCharged: number
  result: {
    steps: Step[]
    firstIncorrectStepIndex: number | null
    mistakeExplanation: string
    correctedSolution: string[]
    finalAnswerCorrect: boolean
    encouragement: string
  }
  topic: { slug: string; title: string; lessonId: string | null } | null
  rootCauses: { slug: string; title: string; lessonId: string | null }[]
}

interface ListItem {
  id: string
  questionText: string
  readable: boolean
  finalAnswerCorrect: boolean | null
  firstIncorrectStepIndex: number | null
  createdAt: string
}

const tex = (s: string) => (s.includes('$') ? s : `$${s}$`)

export default function Checker() {
  const navigate = useNavigate()
  const refreshCredits = useRefreshCredits()
  const { data: me } = useMe()
  const [params] = useSearchParams()
  const [question, setQuestion] = useState(params.get('q') ?? '')
  const [topicSlug, setTopicSlug] = useState(params.get('topic') ?? '')
  const { photo, preparing, error: photoError, inputRef: fileInput, pick: onFile } = usePhoto()
  const topics = useQuery({ queryKey: ['topics'], queryFn: () => api<TopicSummary[]>('/topics') })
  const recent = useQuery({ queryKey: ['checker', 'list'], queryFn: () => api<ListItem[]>('/checker') })

  const submit = useMutation({
    mutationFn: async () => {
      const form = new FormData()
      form.append('questionText', question)
      if (topicSlug) form.append('topicSlug', topicSlug)
      form.append('image', photo!.blob, 'working.jpg')
      return api<Submission>('/checker/submit', { method: 'POST', body: form })
    },
    onSuccess: (s) => {
      refreshCredits()
      navigate(`/check/${s.id}`)
    },
  })

  function onSubmit(e: FormEvent) {
    e.preventDefault()
    if (photo && question.trim().length >= 3) submit.mutate()
  }

  const outOfCredits = submit.error instanceof ApiError && submit.error.code === 'insufficient_credits'
  const canAfford = (me?.creditBalance ?? 0) >= COST

  return (
    <div className="space-y-4">
      <PageHeader title="Check my working" subtitle="Solve on paper, take a photo, and find out exactly where it went wrong." />
      <form onSubmit={onSubmit} className="space-y-4">
        <Field label="1. What question did you solve?">
          <textarea className={`${inputClass} min-h-20`} rows={2} maxLength={1000} required placeholder="e.g. Factorise x² − 5x + 6" value={question} onChange={(e) => setQuestion(e.target.value)} />
        </Field>
        <Field label="Topic (optional)">
          <select className={inputClass} value={topicSlug} onChange={(e) => setTopicSlug(e.target.value)}>
            <option value="">I'm not sure</option>
            {topics.data?.map((t) => (
              <option key={t.slug} value={t.slug}>{t.title}</option>
            ))}
          </select>
        </Field>
        <div>
          <p className="mb-1 text-sm font-semibold text-slate-700">2. Photo of your working</p>
          <input ref={fileInput} type="file" accept="image/*" capture="environment" className="sr-only" id="photo" onChange={(e) => onFile(e.target.files?.[0])} />
          {photo ? (
            <div className="space-y-2">
              <img src={photo.url} alt="Preview of your working" className="max-h-80 w-full rounded-xl border border-slate-200 bg-white object-contain" />
              <p className="text-xs text-slate-500">Photo ready ({Math.round(photo.blob.size / 1024)} KB)</p>
              <Button type="button" variant="secondary" onClick={() => fileInput.current?.click()}>
                <Icon name="refresh" className="h-5 w-5" /> Retake photo
              </Button>
            </div>
          ) : (
            <label htmlFor="photo" className="flex min-h-36 cursor-pointer flex-col items-center justify-center gap-2 rounded-2xl border-2 border-dashed border-brand-200 bg-white p-4 text-center text-brand-800 hover:border-brand-500">
              {preparing ? <Spinner className="h-8 w-8" /> : <Icon name="camera" className="h-10 w-10" />}
              <span className="font-semibold">{preparing ? 'Preparing photo…' : 'Take a photo or choose one'}</span>
              <span className="text-sm text-slate-600">Good light, hold steady, fit all your steps in</span>
            </label>
          )}
          {photoError && <div className="mt-2"><Alert kind="error">{photoError}</Alert></div>}
        </div>
        {submit.isError && (
          <Alert kind="error">
            {errorMessage(submit.error)} {outOfCredits && <Link to="/credits" className="font-semibold underline">Top up credits</Link>}
          </Alert>
        )}
        {!canAfford && !submit.isError && (
          <Alert kind="warn">
            Checking uses {COST} credits and you have {me?.creditBalance ?? 0}. <Link to="/credits" className="font-semibold underline">Top up</Link>
          </Alert>
        )}
        <Button type="submit" loading={submit.isPending} disabled={!photo || question.trim().length < 3 || preparing}>
          <Icon name="check" className="h-5 w-5" /> Check my working ({COST} credits)
        </Button>
        {submit.isPending && <p className="text-center text-sm text-slate-600">Reading your working and checking every step… this can take up to 30 seconds.</p>}
        <p className="text-center text-xs text-slate-500">Your photo is deleted straight after checking. You're only charged if we can read it.</p>
      </form>

      {!!recent.data?.length && (
        <section>
          <h2 className="mb-2 text-lg font-bold">Recent checks</h2>
          <Card className="p-0">
            <ul className="divide-y divide-slate-100">
              {recent.data.slice(0, 8).map((s) => (
                <li key={s.id}>
                  <Link to={`/check/${s.id}`} className="flex min-h-14 items-center justify-between gap-3 px-4 py-2">
                    <span className="min-w-0 truncate font-medium">{s.questionText}</span>
                    <span className={`shrink-0 text-sm font-semibold ${!s.readable ? 'text-slate-500' : s.firstIncorrectStepIndex === null ? 'text-green-800' : 'text-red-800'}`}>
                      {!s.readable ? 'Unreadable' : s.firstIncorrectStepIndex === null ? '✓ Correct' : `✗ Step ${s.firstIncorrectStepIndex}`}
                    </span>
                  </Link>
                </li>
              ))}
            </ul>
          </Card>
        </section>
      )}
    </div>
  )
}

export function CheckerResultPage() {
  const { id } = useParams()
  // Checks started from practice return there; others return to the checker.
  const state = useLocation().state as { back?: string; backLabel?: string } | null
  const back = state?.back ?? '/check'
  const q = useQuery({ queryKey: ['checker', id], queryFn: () => api<Submission>(`/checker/${id}`) })
  if (q.isPending) return <PageSkeleton />
  if (q.isError) return <ErrorState message={errorMessage(q.error)} onRetry={() => q.refetch()} />
  const s = q.data
  const r = s.result

  if (!s.readable) {
    return (
      <div className="space-y-4">
        <PageHeader title="Couldn't read your photo" back={back} />
        <Card className="space-y-2 text-center">
          <Icon name="image" className="mx-auto h-12 w-12 text-slate-400" />
          <p className="text-slate-700">{t.errors.photo}</p>
          {r.encouragement && <p className="text-sm text-slate-600">{r.encouragement}</p>}
          <p className="text-sm font-semibold text-green-800">You were not charged any credits.</p>
        </Card>
        <LinkButton to={back}><Icon name="camera" className="h-5 w-5" /> Take a new photo</LinkButton>
      </div>
    )
  }

  const allCorrect = r.firstIncorrectStepIndex === null
  return (
    <div className="space-y-4">
      <PageHeader title={allCorrect ? 'All steps correct! 🎉' : `Mistake found in step ${r.firstIncorrectStepIndex}`} back={back} />
      <Card className="bg-slate-50">
        <p className="mb-1 text-xs font-bold uppercase tracking-wide text-slate-500">Question</p>
        <MathText>{s.questionText.replace(/\nOptions: (.*)$/, '\n\nOptions: $1')}</MathText>
      </Card>
      <Card>
        <h2 className="mb-3 font-bold">Your working</h2>
        <ol className="space-y-2">
          {r.steps.map((step) => {
            const first = step.index === r.firstIncorrectStepIndex
            return (
              <li key={step.index} className={`rounded-xl border-2 p-3 ${step.correct ? 'border-green-100 bg-green-50' : first ? 'border-red-500 bg-red-50' : 'border-red-100 bg-red-50/50'}`}>
                <div className="flex items-start gap-2">
                  <span className={`flex h-7 w-7 shrink-0 items-center justify-center rounded-full text-sm font-bold text-white ${step.correct ? 'bg-green-700' : 'bg-red-600'}`} aria-label={step.correct ? 'correct' : 'incorrect'}>
                    {step.correct ? '✓' : '✗'}
                  </span>
                  <div className="min-w-0 flex-1">
                    {first && <p className="text-xs font-bold uppercase tracking-wide text-red-700">First mistake</p>}
                    <div className="overflow-x-auto py-0.5"><InlineMath>{tex(step.transcribed)}</InlineMath></div>
                    {step.comment && <p className="mt-1 text-sm text-slate-700">{step.comment}</p>}
                  </div>
                </div>
              </li>
            )
          })}
        </ol>
      </Card>
      {!allCorrect && (
        <>
          <Card className="border-amber-200 bg-amber-50">
            <h2 className="mb-1 flex items-center gap-2 font-bold"><Icon name="bulb" className="h-5 w-5 text-amber-700" /> What went wrong</h2>
            <MathText className="text-slate-800">{r.mistakeExplanation}</MathText>
          </Card>
          {r.correctedSolution.length > 0 && (
            <Card>
              <h2 className="mb-2 font-bold">Corrected working</h2>
              <ol className="space-y-2">
                {r.correctedSolution.map((line, i) => (
                  <li key={i} className="flex gap-2">
                    <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-brand-100 text-sm font-bold text-brand-800">{i + 1}</span>
                    <div className="min-w-0 flex-1 overflow-x-auto pt-0.5"><InlineMath>{tex(line)}</InlineMath></div>
                  </li>
                ))}
              </ol>
            </Card>
          )}
        </>
      )}
      <Alert kind={r.finalAnswerCorrect ? 'success' : 'info'}>
        {r.finalAnswerCorrect ? '✓ Your final answer is correct. ' : '✗ Your final answer is not correct yet. '}
        {r.encouragement}
      </Alert>
      {s.rootCauses.length > 0 && (
        <Card className="space-y-2">
          <h2 className="font-bold">Fix the root cause</h2>
          <p className="text-slate-700">This mistake usually comes from a gap in:</p>
          {s.rootCauses.map((t) => (
            <LinkButton key={t.slug} to={t.lessonId ? `/lessons/${t.lessonId}` : `/topics/${t.slug}`} variant="secondary">
              <Icon name="learn" className="h-5 w-5" /> {t.title}
            </LinkButton>
          ))}
        </Card>
      )}
      <div className="space-y-2">
        {state?.back ? (
          <LinkButton to={state.back}><Icon name="arrow" className="h-5 w-5" /> {state.backLabel ?? 'Back'}</LinkButton>
        ) : (
          <LinkButton to="/check"><Icon name="camera" className="h-5 w-5" /> Check another solution</LinkButton>
        )}
        {s.topic && (
          <LinkButton to={`/tutor?topic=${s.topic.slug}`} variant="ghost">
            <Icon name="tutor" className="h-5 w-5" /> Ask the tutor about {s.topic.title.toLowerCase()}
          </LinkButton>
        )}
      </div>
    </div>
  )
}
