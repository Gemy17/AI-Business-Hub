import { useState } from 'react'
import { ChevronDown, ShieldCheck } from 'lucide-react'
import { Button } from '@/components/ui/Button'
import { toast } from '@/components/ui/Toast'
import { useAccess } from '@/lib/access'
import { useManagerOn, useManagers } from '@/lib/managers'
import { sessionKey, useTa, type Step, type Tutorial } from './api'
import { checkTour, reportOf, tourSig, type TourSettings } from './manager'

/** The Tutorial AI manager's report on one tutorial, with "Check again" (its fixes show up as unsaved changes). */
export function ManagerPanel({ t, onFix }: { t: Tutorial; onFix: (steps: Step[]) => void }) {
  const on = useManagerOn('tutorial')
  const report = useManagers((s) => (t.id ? s.tutorial[t.id] : undefined))
  const [open, setOpen] = useState(false)
  if (!on) return null
  const current = report && report.sig === tourSig(t.steps)
  const recheck = () => {
    const settings: TourSettings = report?.settings ?? { seconds: Math.max(30, t.steps.length * 6), perPage: 2, paths: [...new Set(t.steps.map((s) => s.path).filter(Boolean))] }
    const k = sessionKey(t.user_type || 'everyone')
    const pages = [
      ...(useAccess.getState().types.find((x) => x.key === k)?.pages ?? []),
      ...(useTa.getState().types.find((x) => sessionKey(x.name) === k)?.pages ?? []),
    ]
    const r = checkTour({ steps: t.steps, settings, pages })
    if (t.id) useManagers.getState().saveTutorial(t.id, reportOf(r, settings))
    if (r.fixes.length) { onFix(r.steps); toast('The manager fixed a few things. Check them, then Save.') }
    else toast.success(r.issues.length ? 'Checked. A couple of things need you.' : 'Checked. It looks great.')
    setOpen(true)
  }
  const issues = report?.issues ?? []
  return (
    <section className="card mb-5 p-5">
      <div className="flex items-center gap-4">
        <span className={`grid h-10 w-10 shrink-0 place-items-center rounded-2xl ${report?.verdict === 'unsure' && current ? 'bg-accent/10 text-accent' : 'bg-good/10 text-good'}`}><ShieldCheck className="h-5 w-5" /></span>
        <div className="flex-1">
          <p className="text-[15px] font-semibold">{!report ? 'Your manager hasn’t checked this tour yet' : !current ? 'Changed since your manager checked it' : `Manager’s score: ${report.score}/100`}</p>
          <p className="mt-0.5 text-[13.5px] text-muted">{report && current ? (issues.length ? `${issues.length} thing${issues.length === 1 ? '' : 's'} for you to look at` : report.notes.length ? `It fixed ${report.notes.length} thing${report.notes.length === 1 ? '' : 's'} by itself` : 'Smooth, on the main things, and the right length.') : 'It checks length, things per page, flow, what each step points at, and how it reads.'}</p>
        </div>
        {report && current && report.notes.length + issues.length > 0 && <button onClick={() => setOpen(!open)} className="inline-flex items-center gap-1 text-[13.5px] font-medium text-accent hover:underline">{open ? 'Show less' : 'Show more'}<ChevronDown className={`h-4 w-4 transition-transform ${open ? 'rotate-180' : ''}`} /></button>}
        <Button size="sm" variant="secondary" onClick={recheck}>Check again</Button>
      </div>
      {open && report && current && (
        <ul className="mt-4 space-y-1.5 border-t border-line pt-4 text-[13.5px]">
          {[...issues, ...report.notes].map((n) => <li key={n} className="flex gap-2"><span className={`mt-[7px] h-1.5 w-1.5 shrink-0 rounded-full ${issues.includes(n) ? 'bg-accent' : 'bg-good'}`} /><span className={issues.includes(n) ? '' : 'text-muted'}>{n}</span></li>)}
        </ul>
      )}
    </section>
  )
}
