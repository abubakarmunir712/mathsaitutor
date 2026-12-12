import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { useEffect, useRef, useState, type FormEvent } from 'react'
import { Link, useSearchParams } from 'react-router'
import { Icon } from '../components/Icon'
import MathText from '../components/MathText'
import { Alert, Button, Card, Spinner, inputClass } from '../components/ui'
import { api, ApiError, errorMessage } from '../lib/api'
import { useMe, useRefreshCredits } from '../lib/auth'
import { usePhoto, type Photo } from '../lib/usePhoto'
import type { TopicSummary } from '../lib/types'

interface Message {
  id: string
  role: 'user' | 'model'
  content: string
  imageText?: string | null
  /** Local preview of a photo sent in this session (photos are not stored on the server). */
  previewUrl?: string
}

interface Conversation {
  id: string
  title: string
  topicSlug: string | null
  updatedAt: string
}

interface AskVars {
  message: string
  photo: Photo | null
}

const STARTERS = ['What is factorisation?', 'How do I find the nth term of an AP?', 'Explain the quadratic formula', 'How do I use the sine rule?']
// Must match QUICK_REPLIES in server/src/tutor/tutor.prompt.ts.
const QUICK_REPLIES = ['Give me a hint', 'Show me the next step', 'Show me the full solution']
const COST = 1

export default function Tutor() {
  const [params, setParams] = useSearchParams()
  const conversationId = params.get('c')
  const [topicSlug, setTopicSlug] = useState(params.get('topic') ?? '')
  // Messages of the conversation being typed into here (id null = new chat). Any other
  // conversation in the URL is shown from the server until the student replies to it.
  const [local, setLocal] = useState<{ id: string | null; messages: Message[] }>({ id: null, messages: [] })
  const [draft, setDraft] = useState(params.get('q') ?? '')
  const [showHistory, setShowHistory] = useState(false)
  const photo = usePhoto()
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
    mutationFn: ({ message, photo }: AskVars) => {
      const fields = { message, conversationId: conversationId ?? undefined, topicSlug: topicSlug || undefined }
      if (!photo) return api<AskResponse>('/tutor/ask', { method: 'POST', json: fields })
      const form = new FormData()
      for (const [k, v] of Object.entries(fields)) if (v) form.append(k, v)
      form.append('image', photo.blob, 'question.jpg')
      return api<AskResponse>('/tutor/ask', { method: 'POST', body: form })
    },
    onSuccess: (res, { photo }) => {
      setLocal((l) => ({
        id: res.conversationId,
        // Swap the optimistic bubble for the saved one, which carries what the tutor read from the photo.
        messages: [...l.messages.slice(0, -1), { ...res.asked, previewUrl: photo?.url }, res.message],
      }))
      if (res.conversationId !== conversationId) setParams({ c: res.conversationId }, { replace: true })
      refreshCredits()
      qc.invalidateQueries({ queryKey: ['tutor', 'conversations'] })
    },
    onError: (e, { message, photo: sent }) => {
      // Don't lose what the student typed (e.g. when they need to top up first).
      setLocal((l) => ({ ...l, messages: l.messages.slice(0, -1) }))
      setDraft(message)
      // An unclear photo has to be retaken; any other failure keeps it ready to resend.
      if (sent && !(e instanceof ApiError && e.code === 'unclear_image')) photo.restore(sent)
    },
  })

  useEffect(() => {
    bottom.current?.scrollIntoView({ behavior: 'smooth', block: 'end' })
  }, [messages.length, ask.isPending])

  function send(text: string, withPhoto = true) {
    const message = text.trim()
    const attached = withPhoto ? photo.photo : null
    if ((message.length < 2 && !attached) || ask.isPending || photo.preparing) return
    if (attached) photo.take()
    setLocal({ id: conversationId, messages: [...messages, { id: `local-${Date.now()}`, role: 'user', content: message, previewUrl: attached?.url }] })
    setDraft(message === draft.trim() ? '' : draft)
    ask.mutate({ message, photo: attached })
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
  const unclear = ask.error instanceof ApiError && ask.error.code === 'unclear_image'
  const failed = ask.isError ? ask.variables : null
  const last = messages[messages.length - 1]
  const canSend = (draft.trim().length >= 2 || !!photo.photo) && !photo.preparing

  return (
    <div className="flex flex-col gap-3">
      <div className="flex items-center justify-between gap-2">
        <h1 className="font-display whitespace-nowrap text-2xl font-bold">Tutor</h1>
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
            <p className="font-semibold text-ink">Your tutor teaches you how — it won't just give the answer.</p>
            <ol className="space-y-1.5 text-sm text-slate-700">
              <li className="flex gap-2"><Step n={1} /> <span>Type your question, or <strong>snap a photo</strong> of it.</span></li>
              <li className="flex gap-2"><Step n={2} /> <span>Learn the idea from a similar example.</span></li>
              <li className="flex gap-2"><Step n={3} /> <span>Try your question, then send your working to be checked.</span></li>
            </ol>
            <p className="text-xs text-slate-500">Each message uses 1 credit. Blurry photos are free — we'll just ask for a clearer one.</p>
            <div className="flex flex-wrap gap-2">
              {STARTERS.map((s) => (
                <button key={s} onClick={() => send(s, false)} className="min-h-11 rounded-full border-2 border-brand-200 bg-white px-3 text-sm font-medium text-brand-900 hover:border-brand-500">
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
            {m.role === 'user' ? <StudentBubble m={m} /> : (
              <Card className="rounded-bl-sm">
                <MathText>{m.content}</MathText>
              </Card>
            )}
          </li>
        ))}
        {ask.isPending && (
          <li>
            <Card className="flex items-center gap-3 text-slate-600">
              <Spinner className="h-5 w-5 text-brand-700" /> {ask.variables?.photo ? 'Reading your photo…' : 'Thinking it through step by step…'}
            </Card>
          </li>
        )}
      </ul>

      {last?.role === 'model' && !ask.isPending && (
        <div className="flex flex-wrap gap-2" aria-label="Quick replies">
          <button onClick={photo.open} className="inline-flex min-h-11 items-center gap-1.5 rounded-full bg-brand-700 px-3 text-sm font-semibold text-white hover:bg-brand-800">
            <Icon name="camera" className="h-4 w-4" /> Send my working
          </button>
          {QUICK_REPLIES.map((q) => (
            <button key={q} onClick={() => send(q, false)} className="min-h-11 rounded-full border-2 border-brand-200 bg-white px-3 text-sm font-medium text-brand-900 hover:border-brand-500">
              {q}
            </button>
          ))}
        </div>
      )}

      {ask.isError && (
        <Alert kind={unclear ? 'warn' : 'error'}>
          {errorMessage(ask.error)}{' '}
          {outOfCredits ? (
            <Link to="/credits" className="font-semibold underline">Top up credits</Link>
          ) : unclear ? (
            <button className="font-semibold underline" onClick={photo.open}>Take a new photo</button>
          ) : (
            failed && (failed.message.length >= 2 || photo.photo) && (
              <button className="font-semibold underline" onClick={() => send(failed.message)}>
                Try again
              </button>
            )
          )}
        </Alert>
      )}
      {photo.error && <Alert kind="error">{photo.error}</Alert>}
      <div ref={bottom} />

      <form onSubmit={onSubmit} className="sticky bottom-20 z-10 rounded-2xl md:bottom-6 border border-line bg-white p-2 shadow-lg">
        {(photo.photo || photo.preparing) && (
          <div className="mb-2 flex items-center gap-3 rounded-xl bg-brand-50 p-2">
            {photo.photo ? (
              <img src={photo.photo.url} alt="Photo to send" className="h-14 w-14 rounded-lg border border-line bg-white object-contain" />
            ) : (
              <span className="flex h-14 w-14 items-center justify-center"><Spinner className="h-6 w-6 text-brand-700" /></span>
            )}
            <p className="min-w-0 flex-1 text-sm text-slate-700">{photo.photo ? 'Photo ready. Add a note if you like, then send.' : 'Preparing photo…'}</p>
            {photo.photo && (
              <button type="button" onClick={photo.clear} className="flex h-11 w-11 items-center justify-center rounded-full text-slate-600 hover:bg-white" aria-label="Remove photo">
                <Icon name="cross" className="h-5 w-5" />
              </button>
            )}
          </div>
        )}
        <div className="flex items-end gap-1.5">
          <input ref={photo.inputRef} type="file" accept="image/*" className="sr-only" id="tutor-photo" onChange={(e) => photo.pick(e.target.files?.[0])} />
          <label htmlFor="tutor-photo" className="flex h-12 w-12 shrink-0 cursor-pointer items-center justify-center rounded-xl text-brand-800 hover:bg-brand-50" title="Add a photo">
            <Icon name="camera" className="h-6 w-6" />
            <span className="sr-only">Add a photo of a question or your working</span>
          </label>
          <label className="sr-only" htmlFor="tutor-input">Your maths question</label>
          <textarea
            id="tutor-input"
            rows={1}
            className="field-sizing-content max-h-32 min-h-12 min-w-0 flex-1 resize-none rounded-xl px-2 py-3 text-base leading-6 outline-none placeholder:truncate"
            placeholder={photo.photo ? 'Add a note' : messages.length ? 'Reply or show working' : 'Ask a maths question'}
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
          <Button type="submit" full={false} className="!px-4" disabled={!canSend} loading={ask.isPending} aria-label="Send">
            {!ask.isPending && <Icon name="send" className="h-5 w-5" />}
          </Button>
        </div>
      </form>
      <p className="-mt-1 text-center text-xs text-slate-500">{COST} credit per message · You have {me?.creditBalance ?? 0}</p>
    </div>
  )
}

interface AskResponse {
  conversationId: string
  asked: Message
  message: Message
}

function Step({ n }: { n: number }) {
  return <span className="flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-brand-100 text-xs font-bold text-brand-800">{n}</span>
}

function StudentBubble({ m }: { m: Message }) {
  const hasPhoto = !!(m.previewUrl || m.imageText)
  return (
    <div className="max-w-[85%] space-y-2 rounded-2xl rounded-br-sm bg-brand-700 px-4 py-2 text-white">
      {m.previewUrl && <img src={m.previewUrl} alt="Your photo" className="max-h-48 rounded-lg bg-white object-contain" />}
      {hasPhoto && !m.previewUrl && <p className="flex items-center gap-1.5 text-sm font-semibold text-brand-100"><Icon name="image" className="h-4 w-4" /> Photo</p>}
      {m.imageText && (
        <div className="rounded-lg bg-white/95 px-3 py-2 text-ink">
          <p className="text-xs font-semibold uppercase tracking-wide text-brand-700">What the tutor read</p>
          <MathText className="text-sm">{m.imageText.split('\n').join('\n\n')}</MathText>
        </div>
      )}
      {m.content && <p className="whitespace-pre-wrap">{m.content}</p>}
    </div>
  )
}
