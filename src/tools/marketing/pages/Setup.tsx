import { useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { motion } from 'framer-motion'
import { ArrowRight, Check, Wand2 } from 'lucide-react'
import { Button } from '@/components/ui/Button'
import { OptionCard } from '@/components/ui/Controls'
import { toast } from '@/components/ui/Toast'
import { cn } from '@/lib/cn'
import { contextFor, defaultBrand, useCtx, type Ctx } from '../brain'
import { BUSINESS_TYPES } from '../kb/types'
import { BUILT_IN, MAIN, SETUP_VERSION } from '../tools'
import { ensureWeek, postNetworks } from '../plan'
import { estimateMonth } from '../predict'
import { MAIN_IDS, useMkt, type MainId } from '../store'
import { useStore } from '@/lib/store'
import { ShowMore } from '../ui'

/*
 * Marketing AI's setup: 1) is this your business, 2) which of the 6 main tools to use, 3) Start.
 * The 13 built-in parts need no setup. Bumping SETUP_VERSION makes every business go through it once more.
 */

/** The main tools that suit this business best. Posts and Reviews suit everyone. */
export function recommended(c: Ctx): MainId[] {
  const ch = c.pb.channels.slice(0, 6).map((x) => x.id)
  const out: MainId[] = ['posts', 'reviews', 'offers', 'leads']
  if (ch.includes('email') || !c.pb.local) out.push('email')
  return out
}

/** Fills in what it can from this business's own details. */
function autoSetup(c: Ctx, chosen: MainId[]) {
  const s = useMkt.getState()
  const est = estimateMonth(c, s.perWeek || c.pb.perWeek, postNetworks(c))
  const off = { ...s.off, ...Object.fromEntries(MAIN_IDS.map((id) => [id, !chosen.includes(id)])) }
  s.set({
    off,
    brand: { ...(s.brand ?? defaultBrand(c.b)), confirmed: true },
    goal: s.goal ?? { kind: c.pb.goals[0], target: Math.max(3, Math.round(Math.sqrt(est.customers[0] * est.customers[1]))), startedAt: new Date().toISOString(), logs: [] },
  })
}

export function withSetup(Page: React.ComponentType) {
  return function Gate() {
    const done = useMkt((s) => s.setupDone && s.setupVersion >= SETUP_VERSION)
    return done ? <Page /> : <MarketingSetup />
  }
}

export function MarketingSetup() {
  const nav = useNavigate()
  const c = useCtx()
  const s = useMkt()
  const [stage, setStage] = useState<'business' | 'tools' | 'done'>('business')
  const rec = recommended(c)
  const [chosen, setChosen] = useState<MainId[]>(() => (s.setupVersion ? MAIN_IDS.filter((id) => !s.off[id]) : rec))
  const toggle = (id: MainId) => setChosen((x) => (x.includes(id) ? x.filter((k) => k !== id) : [...x, id]))
  const again = s.setupDone && s.setupVersion < SETUP_VERSION
  const finish = (to: string) => { s.set({ setupDone: true, setupVersion: SETUP_VERSION }); nav(to) }

  const start = () => {
    if (!chosen.length) return toast.error('Pick at least one tool')
    autoSetup(c, chosen)
    s.set({ auto: true })
    const n = chosen.includes('posts') ? ensureWeek(contextFor(useStore.getState().business)) : 0
    setStage('done')
    if (n) toast.success(`Made ${n} posts for this week`)
  }

  const steps = ['Your business', 'Your tools', 'Ready']
  const at = stage === 'business' ? 0 : stage === 'tools' ? 1 : 2
  return (
    <motion.div key={stage} initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} className="mx-auto max-w-2xl">
      <div className="mb-4 flex items-center justify-center gap-2">{steps.map((t, i) => (
        <div key={t} className="flex items-center gap-2"><span className={cn('grid h-6 w-6 place-items-center rounded-full text-[12px] font-semibold', i <= at ? 'bg-accent text-white' : 'bg-subtle text-muted')}>{i < at ? <Check className="h-3.5 w-3.5" strokeWidth={3} /> : i + 1}</span><span className={cn('text-[13px]', i === at ? 'font-semibold' : 'text-muted')}>{t}</span>{i < 2 && <span className="mx-1 h-px w-8 bg-line" />}</div>
      ))}</div>
      {again && stage === 'business' && <p className="mb-3 rounded-xl bg-accent/10 px-4 py-2.5 text-center text-[13.5px]">Marketing AI has been redesigned to be simpler. This quick setup takes under a minute.</p>}
      <div className="card p-7">
        {stage === 'business' && (<>
          <BusinessStep c={c} />
          <Button className="mt-6 w-full" size="lg" variant="accent" onClick={() => setStage('tools')}>Looks right<ArrowRight className="h-5 w-5" /></Button>
        </>)}
        {stage === 'tools' && (<>
          <p className="label">Your tools</p>
          <h2 className="text-[24px] font-semibold tracking-tight">What do you want help with?</h2>
          <p className="mt-1 text-[14.5px] text-muted">We ticked the ones that suit a {c.profile.type.toLowerCase()}. You can turn any of them on or off later in Settings.</p>
          <div className="mt-4 space-y-2">{MAIN.map((m) => (
            <OptionCard key={m.id} multi selected={chosen.includes(m.id)} onClick={() => toggle(m.id)} icon={<m.icon className="h-4 w-4" />} sub={m.desc}>{m.name}{rec.includes(m.id) ? <span className="ml-2 rounded-full bg-accent/10 px-2 py-0.5 text-[11px] font-medium text-accent">Suggested</span> : null}</OptionCard>
          ))}</div>
          <ShowMore className="mt-3" label="What else is included?">
            <p className="mb-2 text-[13px] text-muted">These are built in and just work. Nothing to set up:</p>
            <ul className="grid grid-cols-2 gap-x-4 gap-y-1 text-[13px]">{BUILT_IN.map((x) => <li key={x.id}><b>{x.name}</b> <span className="text-muted">({x.where})</span></li>)}</ul>
          </ShowMore>
          <div className="mt-6 flex gap-2">
            <Button variant="secondary" size="lg" onClick={() => setStage('business')}>Back</Button>
            <Button className="flex-1" size="lg" variant="accent" onClick={start}><Wand2 className="h-5 w-5" />Start getting customers</Button>
          </div>
        </>)}
        {stage === 'done' && (
          <div className="text-center">
            <span className="mx-auto grid h-12 w-12 place-items-center rounded-full bg-accent/10 text-accent"><Check className="h-6 w-6" /></span>
            <h2 className="mt-3 text-[22px] font-semibold">You’re all set</h2>
            <p className="mt-1 text-[14.5px] text-muted">{chosen.includes('posts') ? 'This week’s posts are made and waiting for your OK. Every Monday it makes the next week’s.' : 'Your jobs for this week are on Home.'}</p>
            <div className="mt-5 flex justify-center gap-2">
              {chosen.includes('posts') && <Button variant="accent" onClick={() => finish('/tools/marketing/approve')}>See this week’s posts</Button>}
              <Button variant={chosen.includes('posts') ? 'secondary' : 'accent'} onClick={() => finish('/tools/marketing')}>Go to Home</Button>
            </div>
          </div>
        )}
      </div>
    </motion.div>
  )
}

const field = 'h-10 w-full rounded-xl border border-line bg-surface px-3 text-[14px] outline-none focus:border-ink/40'

export function BusinessStep({ c }: { c: Ctx }) {
  const s = useMkt()
  const [q, setQ] = useState('')
  const matches = q.length > 1 ? BUSINESS_TYPES.filter((t) => t.name.toLowerCase().includes(q.toLowerCase()) || t.words.some((w) => w.includes(q.toLowerCase()))).slice(0, 8) : []
  return (
    <div>
      <p className="label">Your business</p>
      <h2 className="text-[24px] font-semibold tracking-tight">Is this your business?</h2>
      <p className="mt-1 text-[14.5px] text-muted">From your website, it looks like a <b className="text-ink">{c.profile.type.toLowerCase()}</b>. Pick another if that’s wrong.</p>
      <div className="mt-4 flex flex-wrap gap-2">
        {[{ type: c.profile.type }, ...c.profile.others].slice(0, 5).map((o) => <button key={o.type} onClick={() => s.set({ chosenType: o.type })} className={cn('rounded-full px-3 py-1.5 text-[13px] font-medium ring-1 ring-inset', c.profile.type === o.type ? 'bg-ink text-bg ring-ink' : 'ring-line hover:bg-subtle')}>{o.type}</button>)}
      </div>
      <input value={q} onChange={(e) => setQ(e.target.value)} placeholder={`Search ${BUSINESS_TYPES.length} business types, e.g. dog groomer`} className={cn(field, 'mt-3')} />
      {!!matches.length && <div className="mt-2 flex flex-wrap gap-2">{matches.map((t) => <button key={t.name} onClick={() => { s.set({ chosenType: t.name }); setQ('') }} className="rounded-full bg-subtle px-3 py-1.5 text-[13px] hover:bg-line">{t.name}</button>)}</div>}
      <div className="mt-5 grid grid-cols-2 gap-3">
        <label className="text-[13px]"><span className="label mb-1 block">Area you serve</span><input defaultValue={c.area} onBlur={(e) => s.set({ area: e.target.value.trim() })} className={field} placeholder="e.g. Hornsby" /></label>
        <label className="text-[13px]"><span className="label mb-1 block">Main link for posts</span><input defaultValue={c.link} onBlur={(e) => s.set({ link: e.target.value.trim() })} className={field} placeholder="yourwebsite.com/book" /></label>
      </div>
      <p className="mt-4 mb-1.5 text-[13px] font-semibold">Posts a week</p>
      <div className="flex flex-wrap gap-1.5">{[0, 1, 2, 3, 4, 5, 7].map((n) => <button key={n} onClick={() => s.set({ perWeek: n })} className={cn('h-8 rounded-lg px-2.5 text-[12.5px] font-medium', s.perWeek === n ? 'bg-ink text-bg' : 'bg-subtle text-muted hover:text-ink')}>{n === 0 ? `Suggested (${c.pb.perWeek})` : n}</button>)}</div>
      <ShowMore className="mt-3"><p className="text-[13px] text-muted">The Brain plans with the {c.pb.label.toLowerCase()} playbook and only uses {c.b?.name || 'your business'}’s own information.</p></ShowMore>
    </div>
  )
}

