import { useState } from 'react'
import { ChevronDown, Scissors, ShieldCheck, Sparkles, X } from 'lucide-react'
import { Button } from '@/components/ui/Button'
import { toast } from '@/components/ui/Toast'
import { useAccess } from '@/lib/access'
import { useManagers } from '@/lib/managers'
import { sessionKey, useTa, type Step, type Tutorial } from './api'
import { reportOf, tourSig, type TourSettings } from './manager'
import { fixUntilGood, makeShorter, removeSegment, segments } from './tourOps'

/**
 * Above a built tour: the manager fixes it by itself (no score, no list of problems), and the owner can
 * Fix it again, Make it shorter, or take a page out. Changes show up as unsaved, so Save keeps them.
 */
export function ManagerPanel({ t, onFix }: { t: Tutorial; onFix: (steps: Step[]) => void }) {
  const report = useManagers((s) => (t.id ? s.tutorial[t.id] : undefined))
  const [open, setOpen] = useState(false)
  const current = report && report.sig === tourSig(t.steps)
  const settings = (): TourSettings => report?.settings ?? { seconds: Math.max(30, t.steps.length * 6), perPage: 2, paths: [...new Set(t.steps.map((s) => s.path).filter(Boolean))] }
  const pagesOf = () => {
    const k = sessionKey(t.user_type || 'everyone')
    return [...(useAccess.getState().types.find((x) => x.key === k)?.pages ?? []), ...(useTa.getState().types.find((x) => sessionKey(x.name) === k)?.pages ?? [])]
  }
  const fix = () => {
    const r = fixUntilGood(t.steps, settings(), pagesOf())
    if (t.id) useManagers.getState().saveTutorial(t.id, reportOf(r, settings()))
    if (JSON.stringify(r.steps) !== JSON.stringify(t.steps)) { onFix(r.steps); toast('Fixed. Check it, then Save.') }
    else toast.success('It’s already in good shape.')
  }
  const shorter = () => {
    const s = makeShorter(t.steps)
    if (s.length === t.steps.length) return toast('It’s as short as it can be while still showing every page.')
    onFix(fixUntilGood(s, settings(), pagesOf()).steps)
    toast(`${t.steps.length - s.length} step${t.steps.length - s.length === 1 ? '' : 's'} shorter. Save to keep it.`)
  }
  const segs = segments(t.steps)
  const fixed = report && current ? report.notes : []
  return (
    <section className="card mb-5 p-5">
      <div className="flex items-center gap-4">
        <span className="grid h-10 w-10 shrink-0 place-items-center rounded-2xl bg-good/10 text-good"><ShieldCheck className="h-5 w-5" /></span>
        <div className="flex-1">
          <p className="text-[15px] font-semibold">{t.steps.length} steps · about {fmt(t.steps.length * 6)}</p>
          <p className="mt-0.5 text-[13.5px] text-muted">{fixed.length ? `Your manager fixed ${fixed.length} thing${fixed.length === 1 ? '' : 's'} by itself.` : 'Your manager checks and fixes it by itself.'}</p>
        </div>
        {fixed.length > 0 && <button onClick={() => setOpen(!open)} className="inline-flex items-center gap-1 text-[13.5px] font-medium text-accent hover:underline">{open ? 'Show less' : 'Show more'}<ChevronDown className={`h-4 w-4 transition-transform ${open ? 'rotate-180' : ''}`} /></button>}
        <Button size="sm" variant="secondary" onClick={shorter}><Scissors className="h-4 w-4" />Make shorter</Button>
        <Button size="sm" onClick={fix}><Sparkles className="h-4 w-4" />Fix</Button>
      </div>
      {open && fixed.length > 0 && (
        <ul className="mt-4 space-y-1.5 border-t border-line pt-4 text-[13.5px] text-muted">
          {fixed.map((n) => <li key={n} className="flex gap-2"><span className="mt-[7px] h-1.5 w-1.5 shrink-0 rounded-full bg-good" /><span>{n}</span></li>)}
        </ul>
      )}
      {segs.length > 1 && (
        <div className="mt-4 border-t border-line pt-4">
          <p className="label mb-2">Pages in this tour</p>
          <div className="flex flex-wrap gap-1.5">
            {segs.map((g, i) => (
              <span key={g.from} className="inline-flex items-center gap-1 rounded-full bg-subtle py-1 pl-3 pr-1 text-[13px]">
                {g.title}
                {i > 0 ? <button aria-label={`Take ${g.title} out`} title="Take this page out" onClick={() => { onFix(removeSegment(t.steps, g)); toast(`Took ${g.title} out. Save to keep it.`) }} className="grid h-5 w-5 place-items-center rounded-full text-muted hover:bg-line hover:text-ink"><X className="h-3 w-3" /></button> : <span className="w-1" />}
              </span>
            ))}
          </div>
        </div>
      )}
    </section>
  )
}
const fmt = (s: number) => (s < 60 ? `${s} sec` : s % 60 ? `${Math.floor(s / 60)} min ${s % 60} sec` : `${s / 60} min`)
