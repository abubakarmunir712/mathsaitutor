import { useState } from 'react'
import { errorMessage } from '../lib/api'
import { CLASS_LEVELS, useSetClass } from '../lib/auth'
import { Alert, Button, Card } from './ui'

/** Shows the student's class, offers a one-tap move up at the start of a school year, and lets them change it. */
export function ClassCard({ classLevel, nextClass, moveUpDue }: { classLevel: string; nextClass: string | null; moveUpDue: boolean }) {
  const setClass = useSetClass()
  const [changing, setChanging] = useState(false)
  const [pick, setPick] = useState(classLevel)

  return (
    <Card className={`space-y-3 ${moveUpDue ? 'border-sun-400 bg-sun-400/10' : ''}`}>
      {moveUpDue && nextClass && (
        <div className="space-y-2">
          <p className="font-bold">New school year! Are you in {nextClass} now?</p>
          <p className="text-slate-700">Move up and we'll test you on {nextClass} topics and recommend what to study.</p>
          <Button loading={setClass.isPending} onClick={() => setClass.mutate(nextClass)}>
            Yes, move me up to {nextClass}
          </Button>
        </div>
      )}
      <div className="flex items-center justify-between gap-3">
        <p>
          Your class: <strong>{classLevel}</strong>
        </p>
        <div className="flex gap-1">
          {moveUpDue && (
            <button type="button" className="min-h-11 px-2 text-sm font-semibold text-slate-700 underline" onClick={() => setClass.mutate(classLevel)}>
              No, stay in {classLevel}
            </button>
          )}
          <button type="button" className="min-h-11 px-2 text-sm font-semibold text-brand-800 underline" onClick={() => setChanging(!changing)} aria-expanded={changing}>
            Change class
          </button>
        </div>
      </div>
      {changing && (
        <div className="flex gap-2">
          <select className="min-h-11 flex-1 rounded-xl border-2 border-slate-300 bg-white px-3" value={pick} onChange={(e) => setPick(e.target.value)} aria-label="Class">
            {CLASS_LEVELS.map((c) => (
              <option key={c}>{c}</option>
            ))}
          </select>
          <Button className="!w-auto px-5" loading={setClass.isPending} disabled={pick === classLevel} onClick={() => setClass.mutate(pick, { onSuccess: () => setChanging(false) })}>
            Save
          </Button>
        </div>
      )}
      {setClass.isError && <Alert kind="error">{errorMessage(setClass.error)}</Alert>}
    </Card>
  )
}
