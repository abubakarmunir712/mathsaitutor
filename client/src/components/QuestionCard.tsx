import { InlineMath } from './MathText'
import MathText from './MathText'
import { inputClass } from './ui'
import type { PublicQuestion } from '../lib/types'

/** One question with large tap-target options or a numeric answer box. */
export function QuestionCard({ q, value, onChange }: { q: PublicQuestion; value: string; onChange: (v: string) => void }) {
  return (
    <div>
      <MathText className="text-lg font-medium text-slate-900">{q.prompt}</MathText>
      {q.type === 'mcq' && q.options ? (
        <div className="mt-4 space-y-2" role="radiogroup">
          {q.options.map((opt, i) => {
            const selected = value === opt
            return (
              <button
                key={opt}
                type="button"
                role="radio"
                aria-checked={selected}
                onClick={() => onChange(opt)}
                className={`flex min-h-14 w-full items-center gap-3 rounded-xl border-2 px-4 py-2 text-left text-base ${
                  selected ? 'border-brand-600 bg-brand-50' : 'border-slate-200 bg-white hover:border-slate-300'
                }`}
              >
                <span className={`flex h-8 w-8 shrink-0 items-center justify-center rounded-full text-sm font-bold ${selected ? 'bg-brand-700 text-white' : 'bg-slate-100 text-slate-700'}`}>
                  {String.fromCharCode(65 + i)}
                </span>
                <span className="min-w-0 flex-1 overflow-x-auto">
                  <InlineMath>{opt}</InlineMath>
                </span>
              </button>
            )
          })}
        </div>
      ) : (
        <label className="mt-4 block">
          <span className="mb-1 block text-sm font-semibold text-slate-700">Your answer</span>
          <input
            className={inputClass}
            inputMode="decimal"
            autoComplete="off"
            placeholder="e.g. 12, -3.5 or 3/4"
            value={value}
            onChange={(e) => onChange(e.target.value)}
          />
        </label>
      )}
    </div>
  )
}
