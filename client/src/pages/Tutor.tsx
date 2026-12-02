import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { useEffect, useRef, useState, type FormEvent } from 'react'
import { Link, useSearchParams } from 'react-router'
import { Icon } from '../components/Icon'
import MathText from '../components/MathText'
import { Alert, Button, Card, Spinner, inputClass } from '../components/ui'
import { api, ApiError, errorMessage } from '../lib/api'
import { useMe, useRefreshCredits } from '../lib/auth'
import type { TopicSummary } from '../lib/types'

interface Message {
  id: string
  role: 'user' | 'model'
  content: string
}

interface Conversation {
  id: string
  title: string
  topicSlug: string | null
  updatedAt: string
}

const STARTERS = ['What is factorisation?', 'How do I find the nth term of an AP?', 'Explain the quadratic formula', 'How do I use the sine rule?']

export default function Tutor() {
  const [params, setParams] = useSearchParams()
  const conversationId = params.get('c')
  const [topicSlug, setTopicSlug] = useState(params.get('topic') ?? '')
  // Messages of the conversation being typed into here (id null = new chat). Any other
  // conversation in the URL is shown from the server until the student replies to it.
  const [local, setLocal] = useState<{ id: string | null; messages: Message[] }>({ id: null, messages: [] })
  const [draft, setDraft] = useState('')
  const [showHistory, setShowHistory] = useState(false)
  const bottom = useRef<HTMLDivElement>(null)
  const qc = useQueryClient()
  const refreshCredits = useRefreshCredits()
  const { data: me } = useMe()

  const isLocal = local.id === conversationId
  const topics = useQuery({ queryKey: ['topics'], queryFn: () => api<TopicSummary[]>('/topics') })
  const history = useQuery({ queryKey: ['tutor', 'conversations'], queryFn: () => api<Conversation[]>('/tutor/conversations'), enabled: showHistory })
  const loaded = useQuery({
    queryKey: ['tutor', 'conversation', conversationId],
    queryFn: () => api<{ topicSlug: string | null; messages: Message[] }>(`/tutor/conversations/${conversationId}`),
    enabled: !!conversationId && !isLocal,
  })
  const messages = isLocal ? local.messages : (loaded.data?.messages ?? [])

  const ask = useMutation({
    mutationFn: (message: string) =>
      api<{ conversationId: string; message: Message }>('/tutor/ask', {
        method: 'POST',
        json: { message, conversationId: conversationId ?? undefined, topicSlug: topicSlug || undefined },
      }),
    onSuccess: (res) => {
      setLocal((l) => ({ id: res.conversationId, messages: [...l.messages, res.message] }))
      if (res.conversationId !== conversationId) setParams({ c: res.conversationId }, { replace: true })
      refreshCredits()
      qc.invalidateQueries({ queryKey: ['tutor', 'conversations'] })
    },
    onError: (_e, message) => {
      // Don't lose what the student typed (e.g. when they need to top up first).
      setLocal((l) => ({ ...l, messages: l.messages.slice(0, -1) }))
      setDraft(message)
    },
  })

  useEffect(() => {
    bottom.current?.scrollIntoView({ behavior: 'smooth', block: 'end' })
  }, [messages.length, ask.isPending])

  function send(text: string) {
    const message = text.trim()
    if (message.length < 2 || ask.isPending) return
    setLocal({ id: conversationId, messages: [...messages, { id: `local-${Date.now()}`, role: 'user', content: message }] })
    setDraft(message === draft.trim() ? '' : draft)
    ask.mutate(message)
  }

  function onSubmit(e: FormEvent) {
    e.preventDefault()
    send(draft)
  }

  function newChat() {
    setLocal({ id: null, messages: [] })
    setParams(topicSlug ? { topic: topicSlug } : {})
    ask.reset()
  }

  const outOfCredits = ask.error instanceof ApiError && ask.error.code === 'insufficient_credits'
  const failedText = ask.isError ? ask.variables : null

  return (
    <div className="flex flex-col gap-3">
      <div className="flex items-center justify-between gap-2">
        <h1 className="whitespace-nowrap text-2xl font-bold">Tutor</h1>
        <div className="flex gap-1">
          <button onClick={() => setShowHistory(!showHistory)} className="min-h-11 whitespace-nowrap rounded-xl px-2.5 text-sm font-semibold text-brand-800 hover:bg-brand-50" aria-expanded={showHistory}>
            Past chats
          </button>
          {messages.length > 0 && (
            <button onClick={newChat} className="min-h-11 whitespace-nowrap rounded-xl px-2.5 text-sm font-semibold text-brand-800 hover:bg-brand-50">
              New chat
            </button>
          )}
        </div>
      </div>

      {showHistory && (
        <Card className="p-2">
          {history.isPending ? (
            <div className="flex justify-center p-3"><Spinner className="h-6 w-6 text-brand-700" /></div>
          ) : history.data?.length ? (
            <ul className="divide-y divide-slate-100">
              {history.data.map((c) => (
                <li key={c.id}>
                  <Link to={`/tutor?c=${c.id}`} onClick={() => setShowHistory(false)} className="block min-h-11 truncate px-2 py-3 font-medium">
                    {c.title}
                  </Link>
                </li>
              ))}
            </ul>
          ) : (
            <p className="p-3 text-slate-600">No past chats yet.</p>
          )}
        </Card>
      )}

      {messages.length === 0 && !conversationId && (
        <>
          <label className="block">
            <span className="mb-1 block text-sm font-semibold text-slate-700">Topic (optional)</span>
            <select className={inputClass} value={topicSlug} onChange={(e) => setTopicSlug(e.target.value)}>
              <option value="">Any topic</option>
              {topics.data?.map((t) => (
                <option key={t.slug} value={t.slug}>
                  {t.title}
                </option>
              ))}
            </select>
          </label>
          <Card className="space-y-3">
            <p className="text-slate-700">
              Ask any maths question. You'll get simple steps, a worked example and a practice question. Each question uses <strong>1 credit</strong>.
            </p>
            <div className="flex flex-wrap gap-2">
              {STARTERS.map((s) => (
                <button key={s} onClick={() => send(s)} className="min-h-11 rounded-full border-2 border-brand-200 bg-white px-3 text-sm font-medium text-brand-900 hover:border-brand-500">
                  {s}
                </button>
              ))}
            </div>
          </Card>
        </>
      )}

      {loaded.isPending && conversationId && messages.length === 0 && (
        <div className="flex justify-center p-6"><Spinner className="h-8 w-8 text-brand-700" /></div>
      )}

      <ul className="space-y-3" aria-live="polite">
        {messages.map((m) => (
          <li key={m.id} className={m.role === 'user' ? 'flex justify-end' : ''}>
            {m.role === 'user' ? (
              <div className="max-w-[85%] whitespace-pre-wrap rounded-2xl rounded-br-sm bg-brand-700 px-4 py-2 text-white">{m.content}</div>
            ) : (
              <Card className="rounded-bl-sm">
                <MathText>{m.content}</MathText>
              </Card>
            )}
          </li>
        ))}
        {ask.isPending && (
          <li>
            <Card className="flex items-center gap-3 text-slate-600">
              <Spinner className="h-5 w-5 text-brand-700" /> Working it out step by step…
            </Card>
          </li>
        )}
      </ul>

      {ask.isError && (
        <Alert kind="error">
          {errorMessage(ask.error)}{' '}
          {outOfCredits ? (
            <Link to="/credits" className="font-semibold underline">Top up credits</Link>
          ) : (
            failedText && (
              <button className="font-semibold underline" onClick={() => send(failedText)}>
                Try again
              </button>
            )
          )}
        </Alert>
      )}
      <div ref={bottom} />

      <form onSubmit={onSubmit} className="sticky bottom-20 z-10 flex items-end gap-2 rounded-2xl border border-slate-200 bg-white p-2 shadow-lg">
        <label className="sr-only" htmlFor="tutor-input">Your maths question</label>
        <textarea
          id="tutor-input"
          rows={1}
          className="max-h-32 min-h-12 flex-1 resize-none rounded-xl px-3 py-3 text-base outline-none"
          placeholder={messages.length ? 'Ask a follow-up…' : 'Type your maths question…'}
          value={draft}
          maxLength={1500}
          onChange={(e) => setDraft(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === 'Enter' && !e.shiftKey && window.matchMedia('(pointer: fine)').matches) {
              e.preventDefault()
              send(draft)
            }
          }}
        />
        <Button type="submit" full={false} className="!px-4" disabled={draft.trim().length < 2} loading={ask.isPending} aria-label="Send">
          {!ask.isPending && <Icon name="send" className="h-5 w-5" />}
        </Button>
      </form>
      <p className="-mt-1 text-center text-xs text-slate-500">1 credit per question · You have {me?.creditBalance ?? 0}</p>
    </div>
  )
}
