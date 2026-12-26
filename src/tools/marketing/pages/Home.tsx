import { useMemo, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { AnimatePresence, motion } from 'framer-motion'
import { ArrowRight, CalendarDays, Check, ExternalLink, Inbox, Mail, MapPin, Megaphone, PartyPopper, Plus, Search, Sparkles, Star, Tag, Trash2, TrendingUp, UserPlus } from 'lucide-react'
import { Button } from '@/components/ui/Button'
import { Switch } from '@/components/ui/Controls'
import { toast } from '@/components/ui/Toast'
import { cn } from '@/lib/cn'
import { useStore } from '@/lib/store'
import { useCtx } from '../brain'
import { CHANNEL_NAME } from '../kb/playbooks'
import { upcoming } from '../kb/seasons'
import { adjustments, recentWins, working } from '../learn'
import { ensureWeek, mondayOf, ymd } from '../plan'
import { seoTips } from '../seo'
import { CHECKS } from '../mini/GoogleBusiness'
import { newId, useMkt, WIN_NAME, type WinSource } from '../store'
import { ShowMore, fmtDay } from '../ui'

/*
 * Home: the Marketing Brain's jobs for this week, Results (what's working), Trends & Competitors, and tips from
 * the built-in Google Business and SEO checkers. Everything free and worked out by code.
 */

const SOURCES: WinSource[] = ['google', 'facebook', 'instagram', 'reviews', 'word', 'website', 'tiktok', 'other']

interface Job { id: string; title: string; sub: string; icon: typeof Megaphone; to?: string; action: string; run?: () => void; done?: boolean }

export function MarketingHome() {
  const nav = useNavigate()
  const c = useCtx()
  const s = useMkt()
  const b = useStore((st) => st.business)
  const [asking, setAsking] = useState(false)
  const on = (id: 'posts' | 'reviews' | 'email' | 'offers' | 'leads' | 'ads') => !s.off[id]
  const monday = mondayOf()
  const start = monday.getTime(), end = start + 7 * 86_400_000
  const inWeek = (iso: string) => { const t = new Date(iso).getTime(); return t >= start && t < end }
  const events = useMemo(() => upcoming(new Date(), 45, b?.state !== 'INTL').filter((e) => !e.quiet), [b?.state])

  // ---- Marketing Brain: this week's jobs, most important first ----
  const jobs: Job[] = []
  const waiting = s.posts.filter((p) => p.status === 'waiting')
  const newLeads = s.leads.filter((l) => l.status === 'new')
  const dueLeads = s.leads.filter((l) => (l.status === 'new' || l.status === 'talking') && l.next && new Date(l.next).getTime() < Date.now())
  if (on('leads') && dueLeads.length) jobs.push({ id: 'leads', title: `Reply to ${dueLeads.length} ${dueLeads.length > 1 ? 'people' : 'person'} who got in touch`, sub: 'The first business to reply usually wins the job.', icon: Inbox, to: 'leads', action: 'Reply' })
  if (on('posts')) {
    const planned = s.planned.includes(ymd(monday))
    if (waiting.length) jobs.push({ id: 'posts', title: `Approve ${waiting.length} post${waiting.length > 1 ? 's' : ''}`, sub: 'Made for you, with pictures. Say yes and they go out.', icon: Megaphone, to: 'approve', action: 'Look' })
    else if (!planned) jobs.push({ id: 'posts', title: 'Make this week’s posts', sub: 'One tap and they’re made for you.', icon: Megaphone, action: 'Make them', run: () => { const n = ensureWeek(c); toast.success(n ? `Made ${n} posts for this week` : 'This week is already planned') } })
    else jobs.push({ id: 'posts', title: 'This week’s posts are sorted', sub: `${s.posts.filter((p) => inWeek(p.when) && p.status !== 'skipped').length} planned this week.`, icon: Megaphone, to: 'approve', action: 'See them', done: true })
  }
  if (on('reviews')) { const asked = s.reviews.some((r) => inWeek(r.at)); jobs.push({ id: 'reviews', title: 'Ask happy customers for a review', sub: 'Reviews are what people check before they call.', icon: Star, to: 'reviews', action: asked ? 'Ask more' : 'Ask now', done: asked }) }
  const offer = s.offers.find((o) => o.active && new Date(o.ends).getTime() > Date.now())
  if (on('offers') && !offer) jobs.push({ id: 'offer', title: 'Give people a reason to choose you now', sub: 'A first-time deal works for almost every business.', icon: Tag, to: 'offers', action: 'Make an offer' })
  else if (on('offers') && offer && new Date(offer.ends).getTime() - Date.now() < 3 * 86_400_000) jobs.push({ id: 'offer', title: `“${offer.title}” ends ${fmtDay(offer.ends)}`, sub: 'Remind people before it ends, or make the next one.', icon: Tag, to: 'offers', action: 'Open' })
  const lastSend = s.campaigns[0] ? new Date(s.campaigns[0].at).getTime() : 0
  if (on('email') && Date.now() - lastSend > 30 * 86_400_000) jobs.push({ id: 'email', title: s.contacts.length ? 'Send your customers an update' : 'Add your past customers', sub: s.contacts.length ? 'Once a month keeps you in their mind.' : 'People who already know you are the easiest to win back.', icon: Mail, to: 'email', action: s.contacts.length ? 'Write it' : 'Add them' })
  const nextEvent = events.find((e) => new Date(e.start).getTime() > Date.now())
  if (on('posts') && nextEvent && new Date(nextEvent.start).getTime() - Date.now() < 14 * 86_400_000) jobs.push({ id: 'event', title: `Get ready for ${nextEvent.name}`, sub: 'A post about it is in your plan. Check it looks right.', icon: CalendarDays, to: 'approve?tab=calendar', action: 'See plan' })
  if (on('leads') && newLeads.length && !dueLeads.length) jobs.push({ id: 'leads2', title: `${newLeads.length} new enquir${newLeads.length > 1 ? 'ies' : 'y'}`, sub: 'Reply while they’re still keen.', icon: Inbox, to: 'leads', action: 'Open' })
  const shown = jobs.slice(0, 5)
  const done = shown.filter((j) => j.done).length

  // ---- Results ----
  const month = new Date()
  const thisMonth = (iso: string) => { const d = new Date(iso); return d.getMonth() === month.getMonth() && d.getFullYear() === month.getFullYear() }
  const numbers = [
    { n: s.wins.filter((w) => thisMonth(w.at)).length, l: 'new customers' },
    { n: s.leads.filter((l) => thisMonth(l.at)).length, l: 'enquiries' },
    { n: s.posts.filter((p) => p.status === 'posted' && thisMonth(p.when)).length, l: 'posts out' },
    { n: s.reviews.filter((r) => thisMonth(r.at)).length, l: 'reviews asked for' },
  ]
  const work = useMemo(() => working(s.wins), [s.wins])
  const adj = useMemo(() => adjustments(), [s.wins])
  const addWin = (src: WinSource) => { s.addWin(src); setAsking(false); toast.success(`Nice! Marketing AI will do more of what works (${WIN_NAME[src].toLowerCase()}).`) }

  // ---- Tips (Google Business and SEO, built in) ----
  const seo = useMemo(() => seoTips(c), [c])
  const gbpLeft = CHECKS.filter((x) => !s.gbp.checklist[x.id]).length
  const tips = [
    ...(c.pb.local && gbpLeft > 0 ? [{ id: 'gbp', icon: MapPin, text: `Finish your Google profile (${gbpLeft} things left)`, why: 'Most people find local businesses on Google Maps.', to: 'tools/google' }] : []),
    ...seo.filter((t) => !t.ok).slice(0, 3).map((t) => ({ id: t.id, icon: Search, text: t.text, why: t.why, to: '' })),
  ]

  return (
    <div className="grid grid-cols-[minmax(0,1.5fr)_minmax(0,1fr)] gap-5">
      <div className="space-y-5">
        <section className="card overflow-hidden">
          <div className="flex flex-wrap items-center gap-4 p-6">
            <div className="min-w-0 flex-1">
              <p className="label">This week</p>
              <h2 className="text-[24px] font-semibold tracking-tight">Your jobs to get more customers</h2>
              <p className="text-[14px] text-muted">Planned for a {c.profile.type.toLowerCase()}{c.area ? ` in ${c.area}` : ''}. {done} of {shown.length} done.</p>
            </div>
          </div>
          <div className="divide-y divide-line border-t border-line">
            {shown.map((j) => (
              <div key={j.id} className="flex items-center gap-4 px-6 py-4">
                <span className={cn('grid h-9 w-9 shrink-0 place-items-center rounded-full ring-1 ring-inset', j.done ? 'bg-accent text-white ring-accent' : 'text-muted ring-line')}>{j.done ? <Check className="h-4 w-4" strokeWidth={3} /> : <j.icon className="h-4 w-4" />}</span>
                <div className="min-w-0 flex-1"><p className={cn('text-[15.5px] font-semibold', j.done && 'text-muted')}>{j.title}</p><p className="text-[13.5px] text-muted">{j.sub}</p></div>
                <Button size="sm" variant={j.done ? 'ghost' : 'secondary'} onClick={() => (j.to ? nav(`/tools/marketing/${j.to}`) : j.run?.())}>{j.action}<ArrowRight className="h-4 w-4" /></Button>
              </div>
            ))}
            {!shown.length && <p className="px-6 py-5 text-[14px] text-muted">All done for now. Switch on more tools in Settings for more ideas.</p>}
          </div>
        </section>

        <section className="card p-6">
          <div className="flex flex-wrap items-center gap-4">
            <span className="grid h-12 w-12 place-items-center rounded-2xl bg-accent/10 text-accent"><UserPlus className="h-6 w-6" /></span>
            <div className="min-w-0 flex-1"><h3 className="text-[17px] font-semibold">Got a new customer?</h3><p className="text-[13.5px] text-muted">Tell Marketing AI how they found you. It does more of what works.</p></div>
            <Button variant="accent" size="lg" onClick={() => setAsking((a) => !a)}><PartyPopper className="h-5 w-5" />I got a new customer</Button>
          </div>
          <AnimatePresence initial={false}>
            {asking && (
              <motion.div initial={{ height: 0, opacity: 0 }} animate={{ height: 'auto', opacity: 1 }} exit={{ height: 0, opacity: 0 }} className="overflow-hidden">
                <p className="mb-2 mt-4 text-[14px] font-semibold">How did they find you?</p>
                <div className="flex flex-wrap gap-2">{SOURCES.map((src) => <button key={src} onClick={() => addWin(src)} className="rounded-full bg-subtle px-3.5 py-2 text-[13.5px] font-medium hover:bg-line">{WIN_NAME[src]}</button>)}</div>
              </motion.div>
            )}
          </AnimatePresence>
          <p className="label mt-5">This month</p>
          <div className="mt-1.5 grid grid-cols-4 gap-3">{numbers.map((x) => <div key={x.l} className="rounded-2xl bg-subtle px-4 py-3"><p className="text-[26px] font-semibold leading-none tabular-nums">{x.n}</p><p className="mt-1.5 text-[12.5px] text-muted">{x.l}</p></div>)}</div>
          <div className="mt-5 flex items-center gap-2"><Sparkles className="h-4 w-4 text-accent" /><h3 className="text-[15px] font-semibold">What’s working</h3></div>
          {work.length ? (
            <div className="mt-2 space-y-2">
              {work.slice(0, 4).map((w) => (
                <div key={w.source} className="flex items-center gap-3 text-[14px]">
                  <span className="w-44 shrink-0 truncate">{w.name}</span>
                  <div className="h-2 flex-1 rounded-full bg-subtle"><div className="h-2 rounded-full bg-accent" style={{ width: `${(w.n / work[0].n) * 100}%` }} /></div>
                  <span className="w-24 text-right text-muted tabular-nums">{w.n} customer{w.n > 1 ? 's' : ''}</span>
                </div>
              ))}
              {adj.notes.length > 0 && <ul className="mt-2 space-y-1 text-[13.5px] text-muted">{adj.notes.map((n) => <li key={n}>• {n}</li>)}</ul>}
              <p className="text-[12px] text-muted">Last 90 days, from {recentWins(s.wins).length} customers you told it about.</p>
            </div>
          ) : <p className="mt-1 text-[13.5px] text-muted">Each time you get a new customer, tap the button above. After a few, this shows what brings people in, and your plan changes to match.</p>}
        </section>
      </div>

      <div className="space-y-5">
        <Trends events={events} />
        {tips.length > 0 && (
          <section className="card p-6">
            <h3 className="text-[16px] font-semibold">Get found on Google</h3>
            <div className="mt-3 space-y-3">{tips.map((t) => (
              <div key={t.id} className="flex gap-3">
                <t.icon className="mt-0.5 h-4 w-4 shrink-0 text-accent" />
                <div className="min-w-0 flex-1"><p className="text-[14px] font-medium">{t.text}</p><p className="text-[12.5px] text-muted">{t.why}</p>{t.to && <button onClick={() => nav(`/tools/marketing/${t.to}`)} className="mt-1 text-[13px] font-medium text-accent">Open checklist</button>}</div>
              </div>
            ))}</div>
          </section>
        )}
        <section className="card flex items-center gap-4 p-6">
          <div className="flex-1"><h3 className="text-[15px] font-semibold">Do it for me every week</h3><p className="text-[13px] text-muted">Every Monday it makes the week’s posts and jobs. Nothing goes out until you say yes.</p></div>
          <Switch label="Do it for me every week" checked={s.auto} onChange={(v) => s.set({ auto: v })} />
        </section>
        <ShowMore label="Where your customers are">
          <ol className="mt-1 space-y-1.5 text-[13.5px] text-muted">{c.pb.channels.filter((x) => x.id !== 'flyers').slice(0, 5).map((x, i) => <li key={x.id}><b className="text-ink">{i + 1}. {CHANNEL_NAME[x.id]}</b>: {x.why}</li>)}</ol>
        </ShowMore>
      </div>
    </div>
  )
}

/** Trends & Competitors (built in): what's coming up, and the businesses you compete with. */
function Trends({ events }: { events: { id: string; name: string; start: Date }[] }) {
  const s = useMkt()
  const [adding, setAdding] = useState(false)
  const [name, setName] = useState('')
  const [url, setUrl] = useState('')
  const add = () => {
    if (!name.trim()) return
    s.set({ competitors: [...s.competitors, { id: newId(), name: name.trim(), url: url.trim(), note: '' }].slice(0, 10) })
    setName(''); setUrl(''); setAdding(false)
  }
  const open = (u: string) => window.open(u.startsWith('http') ? u : `https://${u}`, '_blank')
  return (
    <section className="card p-6">
      <div className="flex items-center gap-2"><TrendingUp className="h-4 w-4 text-accent" /><h3 className="text-[16px] font-semibold">Coming up</h3></div>
      {events.length ? <ul className="mt-2 space-y-1.5">{events.slice(0, 4).map((e) => <li key={e.id + e.start.toISOString()} className="flex items-center justify-between text-[14px]"><span>{e.name}</span><span className="text-[12.5px] text-muted">{e.start.toLocaleDateString('en-AU', { day: 'numeric', month: 'short' })}</span></li>)}</ul> : <p className="mt-2 text-[13.5px] text-muted">Nothing big in the next few weeks.</p>}
      <div className="mt-5 flex items-center gap-2"><h3 className="flex-1 text-[15px] font-semibold">Your competitors</h3><Button size="sm" variant="ghost" onClick={() => setAdding((a) => !a)}><Plus className="h-4 w-4" />Add</Button></div>
      {adding && (
        <div className="mt-2 space-y-2">
          <input value={name} onChange={(e) => setName(e.target.value)} placeholder="Their business name" className="h-9 w-full rounded-lg border border-line bg-surface px-3 text-[13.5px] outline-none" />
          <input value={url} onChange={(e) => setUrl(e.target.value)} placeholder="Their website or Facebook page" className="h-9 w-full rounded-lg border border-line bg-surface px-3 text-[13.5px] outline-none" />
          <Button size="sm" variant="secondary" onClick={add}>Save</Button>
        </div>
      )}
      {s.competitors.length ? (
        <div className="mt-2 space-y-2">{s.competitors.map((x) => (
          <div key={x.id} className="rounded-xl bg-subtle p-3">
            <div className="flex items-center gap-2"><p className="flex-1 truncate text-[14px] font-medium">{x.name}</p>{x.url && <button onClick={() => open(x.url)} className="rounded-lg p-1 text-muted hover:text-ink" aria-label="Open"><ExternalLink className="h-4 w-4" /></button>}<button onClick={() => s.set({ competitors: s.competitors.filter((k) => k.id !== x.id) })} className="rounded-lg p-1 text-muted hover:text-bad" aria-label="Remove"><Trash2 className="h-4 w-4" /></button></div>
            <input defaultValue={x.note} onBlur={(e) => s.set({ competitors: s.competitors.map((k) => (k.id === x.id ? { ...k, note: e.target.value } : k)) })} placeholder="What do they do well? (your notes)" className="mt-1 h-8 w-full rounded-lg bg-surface px-2 text-[12.5px] outline-none" />
          </div>
        ))}</div>
      ) : <p className="mt-1 text-[13px] text-muted">Add 2 or 3 businesses like yours. Once a month, look at what they post and what people like, and do your own version.</p>}
    </section>
  )
}
