import { useMemo, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { AnimatePresence, motion } from 'framer-motion'
import { ArrowRight, Check, Megaphone, PartyPopper, Printer, Search, Sparkles, Star, UserPlus } from 'lucide-react'
import { Button } from '@/components/ui/Button'
import { Switch } from '@/components/ui/Controls'
import { toast } from '@/components/ui/Toast'
import { cn } from '@/lib/cn'
import { useCtx } from '../brain'
import { CHANNEL_NAME } from '../kb/playbooks'
import { adjustments, recentWins, working } from '../learn'
import { ensureWeek, mondayOf, ymd } from '../plan'
import { useMkt, WIN_NAME, type WinSource } from '../store'
import { ShowMore } from '../ui'

/*
 * Basic plan home: the customer loop in one page.
 * Find what brings customers in -> make it -> put it out -> the owner says where new customers came from -> more of that.
 */

const SOURCES: WinSource[] = ['google', 'facebook', 'instagram', 'flyer', 'reviews', 'word', 'website', 'tiktok', 'other']

interface Job { id: string; title: string; sub: string; done: boolean; icon: typeof Megaphone; to?: string; action: string; onDone?: () => void }

export function MarketingHome() {
  const nav = useNavigate()
  const c = useCtx()
  const s = useMkt()
  const [asking, setAsking] = useState(false)
  const monday = mondayOf()
  const start = monday.getTime(), end = start + 7 * 86_400_000
  const inWeek = (iso: string) => { const t = new Date(iso).getTime(); return t >= start && t < end }
  const waiting = s.posts.filter((p) => p.status === 'waiting')
  const weekPosts = s.posts.filter((p) => inWeek(p.when) && p.status !== 'skipped')
  const askedThisWeek = s.reviews.some((r) => inWeek(r.at))
  const weekTasks = s.tasks.filter((t) => t.date >= ymd(monday) && t.date < ymd(new Date(end)))
  const flyerTask = weekTasks.find((t) => t.kind === 'flyer')
  const planned = s.planned.includes(ymd(monday))

  const jobs: Job[] = [
    waiting.length
      ? { id: 'posts', title: `Approve ${waiting.length} post${waiting.length > 1 ? 's' : ''}`, sub: 'Made for you, with pictures. Approve them and they go out.', done: false, icon: Megaphone, to: 'approve', action: 'Review' }
      : { id: 'posts', title: planned ? 'This week’s posts are sorted' : 'Make this week’s posts', sub: planned ? `${weekPosts.length} post${weekPosts.length === 1 ? '' : 's'} planned this week.` : 'One tap and they’re made for you.', done: planned, icon: Megaphone, action: planned ? 'See them' : 'Make them', to: planned ? 'approve' : undefined, onDone: planned ? undefined : () => { const n = ensureWeek(c); toast.success(n ? `Made ${n} posts for this week` : 'This week is already planned') } },
    { id: 'reviews', title: 'Ask happy customers for a review', sub: 'Reviews are what people check before they call.', done: askedThisWeek, icon: Star, to: 'reviews', action: askedThisWeek ? 'Ask more' : 'Ask now' },
    flyerTask || c.pb.local
      ? { id: 'flyer', title: flyerTask?.title || 'Put a flyer up nearby', sub: 'Print-ready, with a QR code to your website.', done: !!flyerTask?.done, icon: Printer, to: 'flyers', action: 'Make a flyer', onDone: flyerTask ? () => s.updateTask(flyerTask.id, { done: !flyerTask.done }) : undefined }
      : { id: 'google', title: 'Check your Google profile', sub: 'Most people find local businesses on Google.', done: !!s.gbp.checklist.verified, icon: Search, to: 'tools/google', action: 'Check' },
  ]
  const doneCount = jobs.filter((j) => j.done).length

  const month = new Date()
  const winsMonth = s.wins.filter((w) => { const d = new Date(w.at); return d.getMonth() === month.getMonth() && d.getFullYear() === month.getFullYear() }).length
  const postedMonth = s.posts.filter((p) => p.status === 'posted' && new Date(p.when).getMonth() === month.getMonth()).length
  const reviewsMonth = s.reviews.filter((r) => new Date(r.at).getMonth() === month.getMonth()).length
  const work = useMemo(() => working(s.wins), [s.wins])
  const adj = useMemo(() => adjustments(), [s.wins])

  const addWin = (src: WinSource) => {
    s.addWin(src)
    setAsking(false)
    toast.success(`Nice! Marketing AI will do more of what works (${WIN_NAME[src].toLowerCase()}).`)
  }

  return (
    <div className="space-y-5">
      <section className="card overflow-hidden">
        <div className="flex flex-wrap items-center gap-4 p-6">
          <div className="min-w-0 flex-1">
            <p className="label">This week</p>
            <h2 className="text-[24px] font-semibold tracking-tight">3 jobs to get more customers</h2>
            <p className="text-[14px] text-muted">Planned for a {c.profile.type.toLowerCase()}{c.area ? ` in ${c.area}` : ''}. {doneCount} of 3 done.</p>
          </div>
          <div className="flex gap-1.5">{jobs.map((j) => <span key={j.id} className={cn('h-2 w-10 rounded-full', j.done ? 'bg-accent' : 'bg-subtle')} />)}</div>
        </div>
        <div className="divide-y divide-line border-t border-line">
          {jobs.map((j, i) => (
            <div key={j.id} className="flex items-center gap-4 px-6 py-4">
              <button onClick={j.onDone} disabled={!j.onDone} className={cn('grid h-9 w-9 shrink-0 place-items-center rounded-full ring-1 ring-inset', j.done ? 'bg-accent text-white ring-accent' : 'text-muted ring-line', j.onDone && 'hover:ring-ink/30')} aria-label={j.done ? 'Done' : `Job ${i + 1}`}>
                {j.done ? <Check className="h-4 w-4" strokeWidth={3} /> : <j.icon className="h-4 w-4" />}
              </button>
              <div className="min-w-0 flex-1">
                <p className={cn('text-[15.5px] font-semibold', j.done && 'text-muted line-through decoration-1')}>{j.title}</p>
                <p className="text-[13.5px] text-muted">{j.sub}</p>
              </div>
              <Button size="sm" variant={j.done ? 'ghost' : 'secondary'} onClick={() => (j.to ? nav(`/tools/marketing/${j.to}`) : j.onDone?.())}>{j.action}<ArrowRight className="h-4 w-4" /></Button>
            </div>
          ))}
        </div>
      </section>

      <section className="card p-6">
        <div className="flex flex-wrap items-center gap-4">
          <span className="grid h-12 w-12 place-items-center rounded-2xl bg-accent/10 text-accent"><UserPlus className="h-6 w-6" /></span>
          <div className="min-w-0 flex-1">
            <h3 className="text-[17px] font-semibold">Got a new customer or enquiry?</h3>
            <p className="text-[13.5px] text-muted">Tell Marketing AI how they found you. It does more of what works.</p>
          </div>
          <Button variant="accent" size="lg" onClick={() => setAsking((a) => !a)}><PartyPopper className="h-5 w-5" />I got a new customer</Button>
        </div>
        <AnimatePresence initial={false}>
          {asking && (
            <motion.div initial={{ height: 0, opacity: 0 }} animate={{ height: 'auto', opacity: 1 }} exit={{ height: 0, opacity: 0 }} className="overflow-hidden">
              <p className="mt-4 mb-2 text-[14px] font-semibold">How did they find you?</p>
              <div className="flex flex-wrap gap-2">{SOURCES.map((src) => <button key={src} onClick={() => addWin(src)} className="rounded-full bg-subtle px-3.5 py-2 text-[13.5px] font-medium hover:bg-line">{WIN_NAME[src]}</button>)}</div>
            </motion.div>
          )}
        </AnimatePresence>
        <div className="mt-5 grid grid-cols-3 gap-3">
          {[{ n: winsMonth, l: 'new customers this month' }, { n: postedMonth, l: 'posts out this month' }, { n: reviewsMonth, l: 'review requests this month' }].map((x) => (
            <div key={x.l} className="rounded-2xl bg-subtle px-4 py-3"><p className="text-[26px] font-semibold leading-none tabular-nums">{x.n}</p><p className="mt-1.5 text-[12.5px] text-muted">{x.l}</p></div>
          ))}
        </div>
      </section>

      <section className="card p-6">
        <div className="flex items-center gap-2"><Sparkles className="h-4 w-4 text-accent" /><h3 className="text-[16px] font-semibold">What’s working</h3></div>
        {work.length ? (
          <div className="mt-3 space-y-2">
            {work.slice(0, 4).map((w) => (
              <div key={w.source} className="flex items-center gap-3 text-[14px]">
                <span className="w-44 shrink-0 truncate">{w.name}</span>
                <div className="h-2 flex-1 rounded-full bg-subtle"><div className="h-2 rounded-full bg-accent" style={{ width: `${(w.n / work[0].n) * 100}%` }} /></div>
                <span className="w-24 text-right text-muted tabular-nums">{w.n} customer{w.n > 1 ? 's' : ''}</span>
              </div>
            ))}
            {adj.notes.length > 0 && <ul className="mt-3 space-y-1 text-[13.5px] text-muted">{adj.notes.map((n) => <li key={n}>• {n}</li>)}</ul>}
            <p className="text-[12px] text-muted">Last 90 days, from {recentWins(s.wins).length} customers you told it about.</p>
          </div>
        ) : (
          <p className="mt-2 text-[14px] text-muted">Nothing yet. Each time you get a new customer, tap the button above. After a few, this shows what brings people in, and the plan changes to match.</p>
        )}
        <ShowMore className="mt-3" label="Where it looks for customers">
          <p className="text-[13.5px] text-muted">For a {c.profile.type.toLowerCase()}, the best places are usually:</p>
          <ol className="mt-2 space-y-1.5 text-[13.5px] text-muted">{c.pb.channels.slice(0, 5).map((x, i) => <li key={x.id}><b className="text-ink">{i + 1}. {CHANNEL_NAME[x.id]}</b>: {x.why}</li>)}</ol>
          <p className="mt-2 text-[12.5px] text-muted">Wrong type of business? Change it in Settings.</p>
        </ShowMore>
      </section>

      <section className="card flex items-center gap-4 p-6">
        <div className="flex-1">
          <h3 className="text-[15px] font-semibold">Do it for me every week</h3>
          <p className="text-[13px] text-muted">Every Monday it makes the week’s posts and jobs. Nothing goes out until you approve it, unless you set an account to Autopilot.</p>
        </div>
        <Switch label="Do it for me every week" checked={s.auto} onChange={(v) => s.set({ auto: v })} />
      </section>
    </div>
  )
}
