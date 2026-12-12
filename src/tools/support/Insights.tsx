import { useEffect, useMemo, useState } from 'react'
import { BarChart3, Bot, ChevronDown, MessagesSquare, Sparkles, UserRound, Zap } from 'lucide-react'
import { Empty, Segmented } from '@/components/ui/Controls'
import { cn } from '@/lib/cn'
import { useManagerOn } from '@/lib/managers'
import { useLive } from './api'
import { groupQuestions } from './managerRun'

/*
 * Insights: what customers really ask. Real chat questions from the chosen period, counted once per wording.
 * They're grouped for free by the Q&A list's topics. When the manager is on, it regroups them with one small AI
 * request (cached until the questions change).
 */

type Days = '7' | '30' | '90'
interface IQ { id: string; text: string; count: number; group: string }
interface Data {
  days: number
  total: number
  chats: number
  outcome: { saved: number; ai: number; team: number }
  byType: Record<string, number>
  perDay: { date: string; n: number }[]
  questions: IQ[]
  groups: { name: string; count: number; questions: { id: string; text: string; count: number }[] }[]
}
interface Group { name: string; count: number; questions: { id: string; text: string; count: number }[] }

export function InsightsPage() {
  const [days, setDays] = useState<Days>('30')
  const { value, error } = useLive<Data>('owner.insights', { days: Number(days) }, 60000)
  const managerOn = useManagerOn('support')
  const [ai, setAi] = useState<{ groups?: Group[]; busy?: boolean; failed?: boolean }>({})

  // The manager's groups, built from the same questions. Falls back to the free groups if the AI can't run.
  const sig = value ? value.questions.map((q) => q.id + ':' + q.count).join(',') : ''
  useEffect(() => {
    if (!value || !managerOn || value.questions.length < 3) { setAi({}); return }
    let live = true
    setAi((x) => ({ ...x, busy: true }))
    groupQuestions(value.questions.map((q) => ({ id: q.id, text: q.text, count: q.count })))
      .then((gs) => {
        if (!live) return
        const byId = new Map(value.questions.map((q) => [q.id, q]))
        const groups = gs.map((g) => {
          const qs = g.question_ids.map((id) => byId.get(id)).filter(Boolean) as IQ[]
          return { name: g.name, count: qs.reduce((n, q) => n + q.count, 0), questions: qs.sort((a, b) => b.count - a.count).slice(0, 5) }
        }).filter((g) => g.count > 0).sort((a, b) => b.count - a.count)
        setAi({ groups })
      })
      .catch(() => live && setAi({ failed: true }))
    return () => { live = false }
  }, [sig, managerOn]) // eslint-disable-line react-hooks/exhaustive-deps

  const groups: Group[] = ai.groups ?? value?.groups ?? []
  const byManager = !!ai.groups

  if (error) return <p className="text-[14px] text-muted">{error}</p>
  if (!value) return <div className="space-y-4">{[0, 1, 2].map((i) => <div key={i} className="h-32 animate-pulse rounded-2xl bg-subtle" />)}</div>

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-[19px] font-semibold tracking-tightish">What your customers ask</h2>
          <p className="mt-0.5 text-[14px] text-muted">
            {byManager ? 'Grouped by your manager.' : ai.busy ? 'Your manager is grouping the questions…' : managerOn && ai.failed ? 'Grouped by topic. Your manager couldn’t run just now.' : 'Grouped by topic from your Q&A list.'}
          </p>
        </div>
        <Segmented id="insight-days" value={days} onChange={setDays} options={[{ value: '7', label: '7 days' }, { value: '30', label: '30 days' }, { value: '90', label: '90 days' }]} />
      </div>

      {value.total === 0 ? (
        <div className="card p-10"><Empty icon={<BarChart3 className="h-5 w-5" />} title="No questions yet" body={`Nothing has been asked in the last ${value.days} days. Once customers chat with the bubble, their questions show up here.`} /></div>
      ) : (
        <>
          <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
            <Stat icon={<MessagesSquare className="h-4 w-4" />} label="Questions asked" value={value.total} sub={`in ${value.chats} chat${value.chats === 1 ? '' : 's'}`} />
            <Stat icon={<Zap className="h-4 w-4" />} label="Answered free" value={value.outcome.saved} sub={pct(value.outcome.saved, value.total)} />
            <Stat icon={<Bot className="h-4 w-4" />} label="Answered by AI" value={value.outcome.ai} sub={pct(value.outcome.ai, value.total)} />
            <Stat icon={<UserRound className="h-4 w-4" />} label="Sent to your team" value={value.outcome.team} sub={pct(value.outcome.team, value.total)} />
          </div>

          <section className="card p-6">
            <h3 className="text-[17px] font-semibold tracking-tightish">Top 3 questions</h3>
            <ol className="mt-4 grid gap-3 lg:grid-cols-3">
              {value.questions.slice(0, 3).map((q, i) => (
                <li key={q.id} className="rounded-xl border border-line p-4">
                  <p className="text-[12.5px] font-semibold text-muted">#{i + 1} · asked {q.count} time{q.count === 1 ? '' : 's'}</p>
                  <p className="mt-1.5 text-[15px] font-medium leading-snug">{q.text}</p>
                </li>
              ))}
            </ol>
          </section>

          <div className="grid items-start gap-5 xl:grid-cols-[3fr_2fr]">
            <GroupsCard groups={groups} total={value.total} />
            <div className="space-y-5">
              <PerDay data={value.perDay} days={value.days} />
              <ByType byType={value.byType} />
            </div>
          </div>
        </>
      )}
    </div>
  )
}

const pct = (n: number, total: number) => (total ? `${Math.round((n / total) * 100)}%` : '')

function Stat({ icon, label, value, sub }: { icon: React.ReactNode; label: string; value: number; sub?: string }) {
  return (
    <div className="card p-5">
      <p className="flex items-center gap-1.5 text-[13px] font-medium text-muted">{icon}{label}</p>
      <p className="mt-2 text-[28px] font-semibold tracking-tight tabular-nums">{value.toLocaleString()}</p>
      {sub && <p className="text-[13px] text-muted">{sub}</p>}
    </div>
  )
}

/** Horizontal bars, one per group (top 8, the rest folded into "Everything else"). Tap a group to see its questions. */
function GroupsCard({ groups, total }: { groups: Group[]; total: number }) {
  const [openName, setOpenName] = useState<string | null>(null)
  const rows = useMemo(() => {
    if (groups.length <= 8) return groups
    const rest = groups.slice(7)
    return [...groups.slice(0, 7), { name: 'Everything else', count: rest.reduce((n, g) => n + g.count, 0), questions: rest.flatMap((g) => g.questions).sort((a, b) => b.count - a.count).slice(0, 5) }]
  }, [groups])
  const max = Math.max(1, ...rows.map((g) => g.count))
  return (
    <section className="card p-6">
      <h3 className="text-[17px] font-semibold tracking-tightish">Most asked about</h3>
      <p className="mt-0.5 text-[13.5px] text-muted">Tap a group to see its top questions.</p>
      <div className="mt-4 space-y-1">
        {rows.map((g) => (
          <div key={g.name}>
            <button onClick={() => setOpenName(openName === g.name ? null : g.name)} className="group w-full rounded-lg px-2 py-2 text-left hover:bg-subtle" title={`${g.name}: ${g.count} question${g.count === 1 ? '' : 's'} (${pct(g.count, total)})`}>
              <div className="flex items-center justify-between gap-3 text-[14px]">
                <span className="flex min-w-0 items-center gap-1.5 font-medium"><ChevronDown className={cn('h-3.5 w-3.5 shrink-0 text-faint transition-transform', openName === g.name && 'rotate-180')} /><span className="truncate">{g.name}</span></span>
                <span className="shrink-0 tabular-nums text-muted">{g.count} · {pct(g.count, total)}</span>
              </div>
              <div className="mt-1.5 h-2.5 rounded-full bg-subtle">
                <div className="h-full rounded-[4px] bg-accent transition-[width] duration-500" style={{ width: `${Math.max(2, (g.count / max) * 100)}%` }} />
              </div>
            </button>
            {openName === g.name && (
              <ul className="mb-2 ml-7 mt-1 space-y-1.5 text-[13.5px]">
                {g.questions.map((q) => <li key={q.id} className="flex justify-between gap-3"><span>{q.text}</span><span className="shrink-0 tabular-nums text-muted">{q.count}×</span></li>)}
              </ul>
            )}
          </div>
        ))}
      </div>
    </section>
  )
}

/** Questions per day across the period, as thin columns. Hover a column for its number. */
function PerDay({ data, days }: { data: { date: string; n: number }[]; days: number }) {
  const series = useMemo(() => {
    const map = new Map(data.map((d) => [d.date, d.n]))
    const out: { date: string; n: number }[] = []
    for (let i = days - 1; i >= 0; i--) { const d = new Date(Date.now() - i * 86400_000).toISOString().slice(0, 10); out.push({ date: d, n: map.get(d) ?? 0 }) }
    return out
  }, [data, days])
  const max = Math.max(1, ...series.map((d) => d.n))
  const fmt = (d: string) => new Date(d + 'T00:00:00').toLocaleDateString(undefined, { day: 'numeric', month: 'short' })
  return (
    <section className="card p-6">
      <h3 className="text-[17px] font-semibold tracking-tightish">Questions per day</h3>
      <div className="mt-4 flex h-32 items-end gap-[2px] border-b border-line">
        {series.map((d) => (
          <div key={d.date} className="group relative flex h-full flex-1 items-end">
            <div className={cn('w-full rounded-t-[4px]', d.n ? 'bg-accent' : 'bg-transparent')} style={{ height: `${(d.n / max) * 100}%` }} />
            <span className="pointer-events-none absolute -top-7 left-1/2 z-10 hidden -translate-x-1/2 whitespace-nowrap rounded-md bg-ink px-2 py-1 text-[12px] text-bg group-hover:block">{fmt(d.date)}: {d.n}</span>
          </div>
        ))}
      </div>
      <div className="mt-1.5 flex justify-between text-[12px] text-muted"><span>{fmt(series[0].date)}</span><span>Today</span></div>
    </section>
  )
}

function ByType({ byType }: { byType: Record<string, number> }) {
  const rows = Object.entries(byType).sort(([, a], [, b]) => b - a)
  if (!rows.length || (rows.length === 1 && rows[0][0] === 'Unknown')) return null
  const total = rows.reduce((n, [, v]) => n + v, 0)
  return (
    <section className="card p-6">
      <h3 className="flex items-center gap-1.5 text-[17px] font-semibold tracking-tightish"><Sparkles className="h-4 w-4 text-accent" /> Who’s asking</h3>
      <div className="mt-3 space-y-2.5">
        {rows.map(([t, n]) => (
          <div key={t} title={`${t}: ${n}`}>
            <div className="flex justify-between text-[14px]"><span className="font-medium">{t === 'Unknown' ? 'Not sure' : t}</span><span className="tabular-nums text-muted">{n} · {pct(n, total)}</span></div>
            <div className="mt-1 h-2 rounded-full bg-subtle"><div className="h-full rounded-[4px] bg-accent" style={{ width: `${(n / total) * 100}%` }} /></div>
          </div>
        ))}
      </div>
    </section>
  )
}
