import { useEffect, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { motion } from 'framer-motion'
import { Code2, MessageCircleQuestion, ShieldCheck } from 'lucide-react'
import { Button } from '@/components/ui/Button'
import { Segmented } from '@/components/ui/Controls'
import { toast } from '@/components/ui/Toast'
import { ToolWidgetCard } from '@/components/ToolWidget'
import { useManagerOn } from '@/lib/managers'
import { timeAgo } from '@/lib/cn'
import { api, configOf, setStatsDays, useStats, useVp, type PulseSite, type PulseStats } from './api'
import { insights } from './manager'
import { saveWithManager } from './SetupPage'

/** What visitors came for, how many answered, and how it's changing. */
export function PulseDashboard() {
  const nav = useNavigate()
  const site = useVp((s) => s.site)!
  const { stats, error, days } = useStats()
  // Pick up where the pop-up was last seen.
  useEffect(() => { api<{ site: PulseSite }>('owner.site').then((r) => useVp.getState().set({ site: r.site })).catch(() => {}) }, [])

  return (
    <div className="space-y-5">
      <div className="flex items-center justify-between gap-4">
        <p className="text-[14px] text-muted">{site.site_seen_at ? `Running on ${site.site_host} · seen ${timeAgo(site.site_seen_at)}` : 'Not on your website yet'}{!site.live && ' · turned off'}</p>
        <Segmented id="vp-days" value={String(days)} onChange={(v) => setStatsDays(Number(v))} options={[{ value: '7', label: '7 days' }, { value: '30', label: '30 days' }, { value: '90', label: '90 days' }]} />
      </div>

      {!site.site_seen_at && !stats?.all_time_answered && (
        <motion.div initial={{ opacity: 0, y: 6 }} animate={{ opacity: 1, y: 0 }} className="card flex items-center gap-4 p-6">
          <span className="grid h-11 w-11 shrink-0 place-items-center rounded-2xl bg-accent/10 text-accent"><Code2 className="h-5 w-5" /></span>
          <div className="flex-1"><p className="text-[15.5px] font-semibold">Put it on your website to start seeing why people visit</p><p className="text-[13.5px] text-muted">Your question and choices are ready. It’s one line of code.</p></div>
          <Button onClick={() => nav('/tools/pulse/install')}>Get the line</Button>
        </motion.div>
      )}

      <ManagerTips stats={stats} />

      <div className="grid grid-cols-2 gap-5 xl:grid-cols-4">
        <ToolWidgetCard toolId="pulse" widgetId="answered" />
        <ToolWidgetCard toolId="pulse" widgetId="top" />
        <Tile title="Answer rate" value={stats && stats.shown ? `${Math.round((stats.answered / stats.shown) * 100)}%` : '—'} note={stats?.shown ? `of ${stats.shown.toLocaleString()} times it was shown` : 'Shows once people see it'} />
        <Tile title="Closed it" value={stats ? stats.closed.toLocaleString() : '—'} note="closed without answering" />
      </div>

      <div className="grid grid-cols-5 gap-5">
        <section className="card col-span-3 p-6">
          <h3 className="text-[15px] font-semibold tracking-tightish">What visitors came for</h3>
          <Reasons stats={stats} error={error} />
        </section>
        <section className="card col-span-2 p-6">
          <h3 className="text-[15px] font-semibold tracking-tightish">Answers per day</h3>
          <Trend stats={stats} />
        </section>
      </div>

      <div className="grid grid-cols-5 gap-5">
        <section className="card col-span-3 p-6">
          <h3 className="text-[15px] font-semibold tracking-tightish">In their own words</h3>
          <p className="mt-0.5 text-[13px] text-muted">What people typed after picking “Other”.</p>
          {stats?.others.length ? (
            <ul className="mt-4 max-h-80 space-y-2 overflow-y-auto pr-1">
              {stats.others.map((o, i) => (
                <li key={i} className="flex items-start gap-3 rounded-xl bg-subtle px-3.5 py-2.5 text-[14px]">
                  <MessageCircleQuestion className="mt-0.5 h-4 w-4 shrink-0 text-muted" />
                  <span className="flex-1">{o.text}</span>
                  <span className="shrink-0 text-[12px] text-muted">{timeAgo(o.at)}</span>
                </li>
              ))}
            </ul>
          ) : <p className="mt-4 text-[13.5px] text-muted">Nothing yet.</p>}
        </section>
        <section className="card col-span-2 p-6">
          <h3 className="text-[15px] font-semibold tracking-tightish">Pages they answered on</h3>
          {stats?.pages.length ? (
            <ul className="mt-4 space-y-2 text-[14px]">
              {stats.pages.map((p) => <li key={p.path} className="flex justify-between gap-3"><span className="truncate font-mono text-[13px]">{p.path}</span><span className="tabular-nums text-muted">{p.count}</span></li>)}
            </ul>
          ) : <p className="mt-4 text-[13.5px] text-muted">Nothing yet.</p>}
        </section>
      </div>
    </div>
  )
}

function Tile({ title, value, note }: { title: string; value: string; note: string }) {
  return (
    <section className="card p-6">
      <h3 className="mb-4 text-[15px] font-semibold tracking-tightish">{title}</h3>
      <p className="text-[34px] font-semibold leading-none tracking-[-0.03em] tabular-nums">{value}</p>
      <p className="mt-2.5 text-[13px] text-muted">{note}</p>
    </section>
  )
}

/** One bar per choice, longest first, with the count and share written next to it. */
export function Reasons({ stats, error, limit }: { stats?: PulseStats; error?: string; limit?: number }) {
  if (!stats) return error ? <p className="mt-4 text-[13.5px] text-muted">{error}</p> : <div className="mt-4 h-40 animate-pulse rounded-xl bg-subtle" />
  if (!stats.answered) return <p className="mt-4 text-[13.5px] text-muted">No answers in this time yet.</p>
  const max = stats.choices[0]?.count || 1
  return (
    <ul className="mt-4 space-y-3.5">
      {stats.choices.slice(0, limit ?? 20).map((c) => {
        const pct = Math.round((c.count / stats.answered) * 100)
        return (
          <li key={c.id} title={`${c.label}: ${c.count} (${pct}%)`}>
            <div className="flex items-baseline justify-between gap-3 text-[14px]"><span className="truncate font-medium">{c.label}</span><span className="shrink-0 tabular-nums text-muted">{c.count.toLocaleString()} · {pct}%</span></div>
            <div className="mt-1.5 h-2 rounded-full bg-subtle"><motion.div initial={{ width: 0 }} animate={{ width: `${(c.count / max) * 100}%` }} transition={{ duration: 0.6, ease: [0.2, 0.8, 0.2, 1] }} className="h-2 rounded-full bg-accent" /></div>
          </li>
        )
      })}
    </ul>
  )
}

function Trend({ stats }: { stats?: PulseStats }) {
  const [hover, setHover] = useState<number>()
  if (!stats) return <div className="mt-4 h-40 animate-pulse rounded-xl bg-subtle" />
  const s = stats.series
  const max = Math.max(1, ...s.map((d) => d.answered))
  const h = hover != null ? s[hover] : undefined
  return (
    <div className="mt-4">
      <p className="h-5 text-[13px] text-muted">{h ? `${new Date(h.date).toLocaleDateString(undefined, { day: 'numeric', month: 'short' })}: ${h.answered} answered, shown ${h.shown} times` : `${stats.answered.toLocaleString()} in the last ${stats.days} days`}</p>
      <div className="mt-2 flex h-36 items-end gap-[2px] border-b border-line" onMouseLeave={() => setHover(undefined)}>
        {s.map((d, i) => (
          <div key={d.date} onMouseEnter={() => setHover(i)} className="flex h-full flex-1 items-end">
            <div className={`w-full rounded-t-[4px] transition-colors ${hover === i ? 'bg-accent' : 'bg-accent/70'}`} style={{ height: d.answered ? `${Math.max(4, (d.answered / max) * 100)}%` : 0 }} />
          </div>
        ))}
      </div>
    </div>
  )
}

/** The manager's suggestions from the results, each with a one-click change. */
function ManagerTips({ stats }: { stats?: PulseStats }) {
  const on = useManagerOn('pulse')
  const site = useVp((s) => s.site)!
  const [hidden, setHidden] = useState<string[]>([])
  const [busy, setBusy] = useState('')
  if (!on || !stats) return null
  const list = insights(stats, configOf(site)).filter((x) => !hidden.includes(x.id))
  if (!list.length) return null
  const apply = async (id: string, change: (c: ReturnType<typeof configOf>) => ReturnType<typeof configOf>) => {
    setBusy(id)
    try { await saveWithManager(change(configOf(useVp.getState().site))); setHidden((h) => [...h, id]); toast.success('Done. It’s live on your website.') } catch (e) { toast.error((e as Error).message) } finally { setBusy('') }
  }
  return (
    <section className="card p-6">
      <h3 className="flex items-center gap-2 text-[15px] font-semibold tracking-tightish"><ShieldCheck className="h-4 w-4 text-accent" />Your manager noticed</h3>
      <ul className="mt-3 space-y-2.5">
        {list.map((x) => (
          <li key={x.id} className="flex items-center gap-3 rounded-xl bg-subtle px-4 py-3 text-[14px]">
            <span className="flex-1">{x.text}</span>
            {x.apply && <Button size="sm" loading={busy === x.id} onClick={() => apply(x.id, x.apply!.change)}>{x.apply.label}</Button>}
            <Button size="sm" variant="ghost" onClick={() => setHidden((h) => [...h, x.id])}>Hide</Button>
          </li>
        ))}
      </ul>
    </section>
  )
}
