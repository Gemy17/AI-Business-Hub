import { useState } from 'react'
import { Minus, Plus } from 'lucide-react'
import { Button } from '@/components/ui/Button'
import { toast } from '@/components/ui/Toast'
import { cn } from '@/lib/cn'
import { useCtx } from '../brain'
import { CHANNEL_NAME, GOAL_NAME, type GoalKind } from '../kb/playbooks'
import { checkGoal } from '../managers'
import { goalOptions, postNetworks } from '../plan'
import { estimateMonth, range } from '../predict'
import { useMkt } from '../store'
import { Chip, EstimateNote, ManagerList, MiniHeader, PinStat, ShowMore, fmtDay } from '../ui'

const HOW: Partial<Record<string, string>> = {
  google: 'Weekly update and photos', reviews: 'Ask after every job', facebook: 'Posts at the best times', instagram: 'Posts with your designs', tiktok: 'Short videos (you film, it plans)',
  youtube: 'Short how-to videos', flyers: 'A flyer drop every 2 weeks', referrals: 'Ask happy customers to tell friends', email: 'A short email to past customers each month',
  linkedin: 'Helpful posts for business people', x: 'Short updates', reddit: 'Helpful answers in local groups', website: 'Keep your services page up to date',
}

export function GoalsPage() {
  const c = useCtx()
  const s = useMkt()
  const perWeek = s.perWeek || c.pb.perWeek
  const est = estimateMonth(c, perWeek, postNetworks(c))
  const [kind, setKind] = useState<GoalKind>(s.goal?.kind ?? c.pb.goals[0])
  const [target, setTarget] = useState<number>(s.goal?.target ?? Math.max(3, Math.round(Math.sqrt(est.customers[0] * est.customers[1]))))
  const [n, setN] = useState(1)
  const [note, setNote] = useState('')
  const g = s.goal
  const done = g ? g.logs.filter((l) => new Date(l.at).getMonth() === new Date().getMonth() && new Date(l.at).getFullYear() === new Date().getFullYear()).reduce((k, l) => k + l.n, 0) : 0
  const save = () => { s.set({ goal: { kind, target, startedAt: g?.startedAt ?? new Date().toISOString(), logs: g?.logs ?? [] } }); toast.success('Goal saved. The Brain plans around it.') }
  const log = () => { if (!g) return; s.set({ goal: { ...g, logs: [{ at: new Date().toISOString(), n, note: note.trim() || undefined }, ...g.logs].slice(0, 300) } }); setNote(''); toast.success(`Logged ${n} ${GOAL_NAME[g.kind].unit}`) }

  return (
    <div>
      <MiniHeader id="goals" />
      <div className="grid grid-cols-[minmax(0,1fr)_minmax(0,1.3fr)] gap-5">
        <div className="space-y-5">
          <section className="card p-6">
            <h3 className="mb-3 text-[16px] font-semibold">Your goal this month</h3>
            <div className="space-y-2">
              {goalOptions(c).map((o) => (
                <button key={o.id} onClick={() => setKind(o.id)} className={cn('flex w-full items-center justify-between rounded-xl px-4 py-3 text-left text-[14.5px] ring-1 ring-inset', kind === o.id ? 'bg-ink text-bg ring-ink' : 'ring-line hover:bg-subtle')}>{o.label}</button>
              ))}
            </div>
            <label className="mt-4 block"><span className="label mb-1 block">How many a month?</span>
              <div className="flex items-center gap-2">
                <Button variant="secondary" size="sm" onClick={() => setTarget((t) => Math.max(1, t - 1))} aria-label="Less"><Minus className="h-4 w-4" /></Button>
                <input type="number" min={1} value={target} onChange={(e) => setTarget(Math.max(1, Number(e.target.value) || 1))} className="h-10 w-24 rounded-xl border border-line bg-surface px-3 text-center text-[16px] font-semibold" />
                <Button variant="secondary" size="sm" onClick={() => setTarget((t) => t + 1)} aria-label="More"><Plus className="h-4 w-4" /></Button>
                <span className="text-[14px] text-muted">{GOAL_NAME[kind].unit}</span>
              </div>
            </label>
            <Button className="mt-4" variant="accent" onClick={save}>{g ? 'Update goal' : 'Save goal'}</Button>
          </section>
          {g && (
            <section className="card p-6">
              <div className="flex items-center justify-between"><h3 className="text-[16px] font-semibold">Log results</h3><PinStat id="goals.progress" /></div>
              <p className="mt-1 text-[22px] font-semibold">{done} of {g.target} <span className="text-[14px] font-normal text-muted">{GOAL_NAME[g.kind].unit} this month</span></p>
              <div className="mt-2 h-2.5 rounded-full bg-subtle"><div className="h-2.5 rounded-full bg-accent" style={{ width: `${Math.min(100, (done / g.target) * 100)}%` }} /></div>
              <div className="mt-4 flex items-center gap-2">
                <input type="number" min={1} value={n} onChange={(e) => setN(Math.max(1, Number(e.target.value) || 1))} className="h-10 w-20 rounded-xl border border-line bg-surface px-3 text-center" aria-label="How many" />
                <input value={note} onChange={(e) => setNote(e.target.value)} placeholder="Where from? (optional, e.g. flyers)" className="h-10 flex-1 rounded-xl border border-line bg-surface px-3 text-[14px]" />
                <Button variant="accent" onClick={log}>Add</Button>
              </div>
              <ShowMore label="History" className="mt-2">
                <ul className="space-y-1 text-[13px] text-muted">{g.logs.slice(0, 20).map((l, i) => <li key={i}>{fmtDay(l.at)}: +{l.n}{l.note ? ` (${l.note})` : ''}</li>)}{!g.logs.length && <li>Nothing logged yet.</li>}</ul>
              </ShowMore>
            </section>
          )}
          <ManagerList mini="goals" notes={checkGoal(g, est.customers[1])} />
        </div>
        <section className="card p-6">
          <div className="flex items-center gap-2"><h3 className="flex-1 text-[16px] font-semibold">Your plan</h3><Chip>{c.pb.label} playbook</Chip></div>
          <p className="mt-1 text-[14px] text-muted">Made for a {c.profile.type.toLowerCase()}. The Brain follows it every week.</p>
          <div className="mt-4 divide-y divide-line">
            {c.pb.channels.slice(0, 6).map((x) => (
              <div key={x.id} className="flex items-start gap-4 py-3">
                <div className="min-w-0 flex-1"><p className="text-[14.5px] font-semibold">{CHANNEL_NAME[x.id]}</p><p className="text-[13px] text-muted">{HOW[x.id] || 'Regularly'}</p></div>
                <Chip tone="good">Free</Chip>
              </div>
            ))}
          </div>
          <ShowMore label="Why these" className="mt-1"><ul className="space-y-1.5 text-[13px] text-muted">{c.pb.channels.slice(0, 6).map((x) => <li key={x.id}><b className="text-ink">{CHANNEL_NAME[x.id]}:</b> {x.why}</li>)}</ul></ShowMore>
          <div className="mt-4 rounded-xl bg-subtle p-4">
            <div className="flex items-center justify-between"><p className="text-[14px] font-semibold">What this plan might bring in a month</p><PinStat id="brain.estimate" /></div>
            <p className="mt-1 text-[14px]">About {range(est.reach)} people see your marketing, {range(est.clicks)} visit or call, and {range(est.customers)} become {c.pb.noun.customer}.</p>
            <EstimateNote />
          </div>
          <div className="mt-4">
            <p className="text-[14px] font-semibold">Offer ideas that suit you</p>
            <div className="mt-2 flex flex-wrap gap-2">{c.pb.offers.map((o) => <button key={o} onClick={() => { s.set({ offer: o }); toast.success('Offer saved. Posts and flyers will use it.') }} className={cn('rounded-full px-3 py-1.5 text-[13px] ring-1 ring-inset', c.offer === o ? 'bg-ink text-bg ring-ink' : 'ring-line hover:bg-subtle')}>{o}</button>)}</div>
          </div>
        </section>
      </div>
    </div>
  )
}
