import { useMemo, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { motion } from 'framer-motion'
import { Brain, CalendarDays, Check, Lightbulb, Sparkles, Wand2 } from 'lucide-react'
import { Button } from '@/components/ui/Button'
import { Switch } from '@/components/ui/Controls'
import { toast } from '@/components/ui/Toast'
import { cn } from '@/lib/cn'
import { useCtx, type Ctx } from '../brain'
import { BUSINESS_TYPES } from '../kb/types'
import { CHANNEL_NAME, GOAL_NAME, PILLAR_NAME } from '../kb/playbooks'
import { upcoming, addDays } from '../kb/seasons'
import { ensureWeek, mondayOf, ymd } from '../plan'
import { estimatePosts, range } from '../predict'
import { NETWORK_NAME, useMkt } from '../store'
import { Chip, DesignImage, EstimateNote, PinStat, ShowMore, fmtDay } from '../ui'

/** Tips the Brain gives, in plain words, worked out from the business's own data. */
export function noticed(c: Ctx, s: ReturnType<typeof useMkt.getState>): { text: string; link?: string; action?: string }[] {
  const out: { text: string; link?: string; action?: string }[] = []
  const now = new Date()
  const soon = upcoming(now, 14, c.b?.state !== 'INTL').filter((e) => !e.quiet && c.pb.events.includes(e.id) && e.start > now)
  if (soon[0]) {
    const planned = s.posts.some((p) => p.event === soon[0].name)
    out.push({ text: `${soon[0].name} starts ${fmtDay(soon[0].start.toISOString())}. ${planned ? 'A post about it is already in your plan.' : `It’s a good time for a ${c.profile.type.toLowerCase()} to post about it.`}`, link: planned ? 'tools/calendar' : 'tools/writer', action: planned ? 'See calendar' : 'Write one' })
  }
  const failed = s.posts.filter((p) => p.status === 'failed').length
  if (failed) out.push({ text: `${failed} post${failed > 1 ? 's' : ''} didn’t go out. Open Social Autopilot to see why.`, link: 'social', action: 'Fix it' })
  const dueSoon = s.posts.filter((p) => p.status === 'waiting' && new Date(p.when).getTime() < Date.now() + 86_400_000).length
  if (dueSoon) out.push({ text: `${dueSoon} post${dueSoon > 1 ? 's go' : ' goes'} out in the next day but still need${dueSoon > 1 ? '' : 's'} your OK.`, link: 'approve', action: 'Review' })
  if (!Object.values(s.accounts).some((a) => a?.linked)) out.push({ text: 'No accounts linked yet. Until then, each post has a “Post it yourself” button that copies the words and saves the picture for you.', link: 'social', action: 'Link accounts' })
  if (!c.b?.website?.pages?.length) out.push({ text: 'Add your website in Settings, Business, so the Brain can read your services and area.' })
  if (!s.brand?.confirmed) out.push({ text: 'Check your Brand Kit once, so every post and flyer looks like you.', link: 'tools/brand', action: 'Check it' })
  if (!s.goal) out.push({ text: 'Pick a goal so the plan knows what to aim for.', link: 'tools/goals', action: 'Pick a goal' })
  if (c.pb.channels.slice(0, 4).some((x) => x.id === 'reviews') && !s.reviews.some((r) => Date.now() - new Date(r.at).getTime() < 7 * 86_400_000)) out.push({ text: `Reviews bring ${c.pb.noun.customer} to a ${c.profile.type.toLowerCase()}. No review requests went out this week.`, link: 'tools/reviews', action: 'Ask for reviews' })
  if (c.profile.sure < 0.35) out.push({ text: `Not fully sure what kind of business this is (best guess: ${c.profile.type}). Check it under “How the Brain sees your business”.` })
  return out.slice(0, 5)
}

export function BrainPage() {
  const nav = useNavigate()
  const c = useCtx()
  const s = useMkt()
  const [busy, setBusy] = useState(false)
  const monday = mondayOf()
  const week = useMemo(() => Array.from({ length: 7 }, (_, i) => addDays(monday, i)), [monday.getTime()]) // eslint-disable-line react-hooks/exhaustive-deps
  const weekPosts = s.posts.filter((p) => { const t = new Date(p.when).getTime(); return t >= monday.getTime() && t < addDays(monday, 7).getTime() && p.status !== 'skipped' })
  const waiting = s.posts.filter((p) => p.status === 'waiting')
  const tips = noticed(c, s)
  const est = estimatePosts(c, weekPosts, s.tasks.filter((t) => t.kind === 'flyer' && !t.done && new Date(t.date) >= monday).length)
  const goal = s.goal
  const goalDone = goal ? goal.logs.filter((l) => new Date(l.at).getMonth() === new Date().getMonth()).reduce((n, l) => n + l.n, 0) : 0

  const plan = (force = false) => {
    setBusy(true)
    setTimeout(() => {
      const n = ensureWeek(c, monday, force || s.planned.includes(ymd(monday)))
      setBusy(false)
      toast.success(n ? `Planned ${n} posts for this week` : 'This week is already planned')
    }, 350)
  }

  return (
    <div className="space-y-5">
      {/* Do it for me */}
      <motion.section initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} className="card flex flex-wrap items-center gap-5 p-6">
        <span className="grid h-12 w-12 place-items-center rounded-2xl bg-accent text-accent-ink"><Wand2 className="h-6 w-6" /></span>
        <div className="min-w-[240px] flex-1">
          <h3 className="text-[18px] font-semibold tracking-tight">Do it all for me</h3>
          <p className="text-[14px] text-muted">Every Monday the Brain plans your week, writes the posts, makes the pictures and schedules them. {s.auto ? 'It’s on.' : 'Turn it on if you don’t want the details.'}</p>
          <ShowMore className="mt-1">
            <ul className="space-y-1 text-[13.5px] text-muted">
              <li>• Accounts set to <b>Approve first</b> wait in “Ready to approve” until you press Approve.</li>
              <li>• Accounts set to <b>Autopilot</b> post by themselves after the manager checks each post.</li>
              <li>• Change each account in Social Autopilot. Approve first is the default.</li>
            </ul>
          </ShowMore>
        </div>
        <div className="flex items-center gap-3">
          <Switch label="Do it all for me" checked={s.auto} onChange={(v) => { s.set({ auto: v }); if (v) plan(); else toast('Turned off. You plan the weeks yourself.') }} />
          <Button variant="accent" loading={busy} onClick={() => plan()}><Sparkles className="h-4 w-4" />{s.planned.includes(ymd(monday)) ? 'Plan this week again' : 'Plan my week'}</Button>
        </div>
      </motion.section>

      <div className="grid grid-cols-3 gap-5">
        <section className="card col-span-2 p-6">
          <div className="flex items-center justify-between"><p className="label uppercase tracking-wide">This month’s goal</p><PinStat id="goals.progress" /></div>
          {goal ? (
            <>
              <p className="mt-1.5 text-[22px] font-semibold tracking-tight">{goal.target} {GOAL_NAME[goal.kind].unit}</p>
              <div className="mt-3 h-2.5 rounded-full bg-subtle"><div className="h-2.5 rounded-full bg-accent transition-all" style={{ width: `${Math.min(100, (goalDone / goal.target) * 100)}%` }} /></div>
              <p className="mt-2 text-[13.5px] text-muted">{goalDone} of {goal.target} so far. <button className="font-medium text-ink underline-offset-2 hover:underline" onClick={() => nav('/tools/marketing/tools/goals')}>Log results</button></p>
            </>
          ) : (
            <div className="mt-2 flex items-center gap-4"><p className="flex-1 text-[14px] text-muted">No goal yet. A goal helps the Brain choose what to post.</p><Button variant="secondary" onClick={() => nav('/tools/marketing/tools/goals')}>Pick a goal</Button></div>
          )}
        </section>
        <section className="card p-6">
          <div className="flex items-center justify-between"><p className="label uppercase tracking-wide">Ready to approve</p><PinStat id="brain.waiting" /></div>
          <p className="mt-1 text-[38px] font-semibold leading-none tracking-[-0.03em]">{waiting.length}</p>
          <Button className="mt-4" variant={waiting.length ? 'accent' : 'secondary'} onClick={() => nav('/tools/marketing/approve')}>{waiting.length ? 'Review now' : 'Open'}</Button>
        </section>
      </div>

      <section className="card p-6">
        <div className="mb-4 flex flex-wrap items-center gap-3">
          <h3 className="flex-1 text-[16px] font-semibold">This week</h3>
          {weekPosts.length > 0 && <Chip>Planned for a {c.profile.type.toLowerCase()}</Chip>}
          <Button size="sm" variant="ghost" onClick={() => nav('/tools/marketing/tools/calendar')}><CalendarDays className="h-4 w-4" />Calendar</Button>
        </div>
        {weekPosts.length || s.tasks.some((t) => week.some((d) => t.date === ymd(d))) ? (
          <div className="grid grid-cols-7 gap-2.5">
            {week.map((d) => {
              const items = weekPosts.filter((p) => new Date(p.when).toDateString() === d.toDateString())
              const tasks = s.tasks.filter((t) => t.date === ymd(d))
              const today = d.toDateString() === new Date().toDateString()
              return (
                <div key={d.toISOString()} className={cn('min-h-[140px] rounded-xl border p-2.5', today ? 'border-accent/50 bg-accent/5' : 'border-line bg-subtle/60')}>
                  <p className="text-[12px] font-semibold text-muted">{d.toLocaleDateString('en-AU', { weekday: 'short', day: 'numeric' })}</p>
                  <div className="mt-2 space-y-2">
                    {items.map((p) => (
                      <button key={p.id} onClick={() => nav('/tools/marketing/approve')} className="block w-full rounded-lg bg-surface p-1.5 text-left ring-1 ring-line hover:ring-ink/20">
                        <DesignImage d={s.designs.find((x) => x.id === p.designId)} className="mb-1.5 aspect-square w-full" scale={0.2} />
                        <p className="line-clamp-2 text-[11.5px] font-medium leading-snug">{PILLAR_NAME[p.pillar]}</p>
                        <p className="text-[10.5px] text-muted">{p.networks.map((n) => NETWORK_NAME[n].split(' ')[0]).join(', ')}</p>
                        <p className={cn('mt-0.5 text-[10.5px] font-semibold', p.status === 'posted' ? 'text-good' : p.status === 'waiting' ? 'text-amber-600' : p.status === 'failed' ? 'text-bad' : 'text-muted')}>{{ waiting: 'Needs OK', approved: 'Approved', posted: 'Posted', failed: 'Didn’t go out', draft: 'Draft', skipped: 'Skipped' }[p.status]}</p>
                      </button>
                    ))}
                    {tasks.map((t) => <p key={t.id} className={cn('rounded-lg bg-surface p-1.5 text-[11.5px] ring-1 ring-line', t.done && 'line-through opacity-60')}>{t.title}</p>)}
                  </div>
                </div>
              )
            })}
          </div>
        ) : (
          <div className="grid place-items-center gap-3 rounded-xl bg-subtle py-10 text-center">
            <Brain className="h-8 w-8 text-faint" />
            <p className="max-w-md text-[14px] text-muted">Nothing planned yet. Press “Plan my week” and the Brain fills it with posts, pictures and tasks that suit a {c.profile.type.toLowerCase()}.</p>
          </div>
        )}
        {weekPosts.length > 0 && (
          <div className="mt-5 rounded-xl bg-subtle p-4">
            <p className="text-[14px]"><b>What this week might bring:</b> about {range(est.reach)} people see it, {range(est.clicks)} visit or tap through, and {range(est.customers)} new {c.pb.noun.customer}.</p>
            <EstimateNote />
          </div>
        )}
      </section>

      <section className="card p-6">
        <h3 className="mb-3 flex items-center gap-2 text-[16px] font-semibold"><Lightbulb className="h-4 w-4 text-accent" />Your marketing manager noticed</h3>
        {tips.length ? (
          <ul className="divide-y divide-line">
            {tips.map((t) => (
              <li key={t.text} className="flex items-center gap-4 py-3">
                <p className="flex-1 text-[14px] leading-relaxed">{t.text}</p>
                {t.link && <Button size="sm" variant="secondary" onClick={() => nav(`/tools/marketing/${t.link}`)}>{t.action}</Button>}
              </li>
            ))}
          </ul>
        ) : <p className="flex items-center gap-2 text-[14px] text-muted"><Check className="h-4 w-4 text-good" />Everything is on track.</p>}
      </section>

      <BusinessView c={c} />
    </div>
  )
}

/** How the Brain understood the business, with a way to correct it. */
function BusinessView({ c }: { c: Ctx }) {
  const s = useMkt()
  const [q, setQ] = useState('')
  const matches = q.length > 1 ? BUSINESS_TYPES.filter((t) => t.name.toLowerCase().includes(q.toLowerCase()) || t.words.some((w) => w.includes(q.toLowerCase()))).slice(0, 8) : []
  return (
    <section className="card p-6">
      <h3 className="text-[16px] font-semibold">How the Brain sees your business</h3>
      <p className="mt-1 text-[14px] text-muted">
        A <b className="text-ink">{c.profile.type.toLowerCase()}</b>{c.area ? <> in <b className="text-ink">{c.area}</b></> : null}. It plans with the <b className="text-ink">{c.pb.label.toLowerCase()}</b> playbook: {c.pb.channels.slice(0, 3).map((x) => CHANNEL_NAME[x.id]).join(', ')} first, about {s.perWeek || c.pb.perWeek} posts a week.
      </p>
      <ShowMore className="mt-2">
        <div className="grid grid-cols-2 gap-5 text-[13.5px]">
          <div>
            <p className="mb-1.5 font-semibold">Best places to market, in order</p>
            <ol className="space-y-1.5 text-muted">{c.pb.channels.map((x, i) => <li key={x.id}><b className="text-ink">{i + 1}. {CHANNEL_NAME[x.id]}</b>: {x.why}</li>)}</ol>
          </div>
          <div className="space-y-4">
            <div><p className="mb-1 font-semibold">Who to reach</p><p className="text-muted">{c.pb.audiences.join(' · ')}</p></div>
            <div><p className="mb-1 font-semibold">Services it found</p><p className="text-muted">{c.profile.services.join(' · ') || 'None yet. Add your website in Settings.'}</p></div>
            <div><p className="mb-1 font-semibold">Link it sends people to</p><p className="text-muted">{c.link || 'None yet'}</p></div>
            <div><p className="mb-1 font-semibold">When to ask for reviews</p><p className="text-muted">{c.pb.reviewWhen}</p></div>
            <div><p className="mb-1 font-semibold">Posts a week</p>
              <div className="flex flex-wrap gap-1.5">{[0, 1, 2, 3, 4, 5, 7].map((n) => <button key={n} onClick={() => s.set({ perWeek: n })} className={cn('h-8 rounded-lg px-2.5 text-[12.5px] font-medium', s.perWeek === n ? 'bg-ink text-bg' : 'bg-subtle text-muted hover:text-ink')}>{n === 0 ? `Suggested (${c.pb.perWeek})` : n}</button>)}</div>
            </div>
          </div>
        </div>
        <div className="mt-5 border-t border-line pt-4">
          <p className="mb-2 text-[13.5px] font-semibold">Not right? Pick your business type</p>
          <div className="flex flex-wrap gap-2">
            {[{ type: c.profile.type }, ...c.profile.others].slice(0, 5).map((o) => <button key={o.type} onClick={() => s.set({ chosenType: o.type })} className={cn('rounded-full px-3 py-1.5 text-[13px] font-medium ring-1 ring-inset', c.profile.type === o.type ? 'bg-ink text-bg ring-ink' : 'ring-line hover:bg-subtle')}>{o.type}</button>)}
            {s.chosenType && <button onClick={() => s.set({ chosenType: undefined })} className="rounded-full px-3 py-1.5 text-[13px] text-muted hover:text-ink">Let the Brain choose</button>}
          </div>
          <input value={q} onChange={(e) => setQ(e.target.value)} placeholder={`Search ${BUSINESS_TYPES.length} business types, e.g. dog groomer`} className="mt-3 h-10 w-full rounded-xl border border-line bg-surface px-3 text-[14px] outline-none focus:border-ink/40" />
          {!!matches.length && <div className="mt-2 flex flex-wrap gap-2">{matches.map((t) => <button key={t.name} onClick={() => { s.set({ chosenType: t.name }); setQ(''); toast.success(`Now planning as a ${t.name.toLowerCase()}`) }} className="rounded-full bg-subtle px-3 py-1.5 text-[13px] hover:bg-line">{t.name}</button>)}</div>}
          <div className="mt-4 grid grid-cols-3 gap-3">
            <label className="text-[13px]"><span className="label mb-1 block">Area you serve</span><input defaultValue={c.area} onBlur={(e) => s.set({ area: e.target.value.trim() })} className="h-10 w-full rounded-xl border border-line bg-surface px-3 text-[14px] outline-none focus:border-ink/40" placeholder="e.g. Hornsby" /></label>
            <label className="text-[13px]"><span className="label mb-1 block">Main link for posts</span><input defaultValue={c.link} onBlur={(e) => s.set({ link: e.target.value.trim() })} className="h-10 w-full rounded-xl border border-line bg-surface px-3 text-[14px] outline-none focus:border-ink/40" placeholder="yourwebsite.com/book" /></label>
            <label className="text-[13px]"><span className="label mb-1 block">Current offer (optional)</span><input defaultValue={c.offer} onBlur={(e) => s.set({ offer: e.target.value.trim() })} className="h-10 w-full rounded-xl border border-line bg-surface px-3 text-[14px] outline-none focus:border-ink/40" placeholder={c.pb.offers[0]} /></label>
          </div>
          <p className="mt-3 text-[12.5px] text-muted">The Brain only uses {c.b?.name || 'your business'}’s own information. Nothing is shared with other businesses.</p>
        </div>
      </ShowMore>
    </section>
  )
}
