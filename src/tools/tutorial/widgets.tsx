import type { WidgetProps } from '@/tools/types'
import { useTa, useTutorials } from './api'

function Big({ value, note }: { value: string; note: string }) {
  return (
    <div>
      <p className="text-[34px] font-semibold leading-none tracking-[-0.03em] tabular-nums">{value}</p>
      <p className="mt-2.5 text-[13px] text-muted">{note}</p>
    </div>
  )
}
const NotReady = () => <p className="text-[13.5px] text-muted">Open Tutorial AI to build your first tutorial.</p>
const Loading = () => <div className="h-[58px] animate-pulse rounded-xl bg-subtle" />

function useTotals() {
  const { list, error } = useTutorials()
  if (!list) return { error }
  const t = list.reduce((a, x) => ({ started: a.started + (x.stats?.started ?? 0), finished: a.finished + (x.stats?.finished ?? 0), skipped: a.skipped + (x.stats?.skipped ?? 0), live: a.live + (x.status === 'live' ? 1 : 0) }), { started: 0, finished: 0, skipped: 0, live: 0 })
  return { totals: t, count: list.length }
}

export function FinishedWidget(_: WidgetProps) {
  const secret = useTa((s) => s.secret)
  const { totals, error, count } = useTotals()
  if (!secret) return <NotReady />
  if (!totals) return error ? <p className="text-[13.5px] text-muted">{error}</p> : <Loading />
  if (!count) return <Big value="—" note="Build a tutorial to see this" />
  if (!totals.started) return <Big value="—" note={totals.live ? 'Shows once someone sees your tutorial' : 'Turn a tutorial on to start'} />
  const pct = Math.round((totals.finished / totals.started) * 100)
  return (
    <div>
      <Big value={`${pct}%`} note={`${totals.finished} of ${totals.started} people finished a tutorial`} />
      <div className="mt-4 flex h-2 overflow-hidden rounded-full bg-line"><div className="bg-accent" style={{ width: `${pct}%` }} /></div>
    </div>
  )
}

export function SeenWidget(_: WidgetProps) {
  const secret = useTa((s) => s.secret)
  const { totals, error, count } = useTotals()
  if (!secret) return <NotReady />
  if (!totals) return error ? <p className="text-[13.5px] text-muted">{error}</p> : <Loading />
  if (!count) return <Big value="—" note="Build a tutorial to see this" />
  return <Big value={totals.started.toLocaleString()} note={`people shown a tutorial · ${totals.skipped} skipped · ${totals.live} tutorial${totals.live === 1 ? '' : 's'} on`} />
}
