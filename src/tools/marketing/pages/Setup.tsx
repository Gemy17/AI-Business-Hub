import { useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { motion } from 'framer-motion'
import { Check, Lock, Wand2 } from 'lucide-react'
import { Button } from '@/components/ui/Button'
import { OptionCard } from '@/components/ui/Controls'
import { toast } from '@/components/ui/Toast'
import { cn } from '@/lib/cn'
import { contextFor, defaultBrand, useCtx, type Ctx } from '../brain'
import { BUSINESS_TYPES } from '../kb/types'
import { MINIS } from '../minis'
import { ensureWeek, postNetworks } from '../plan'
import { estimateMonth } from '../predict'
import { useMkt, type MiniId } from '../store'
import { useStore } from '@/lib/store'
import { ShowMore } from '../ui'

/*
 * Marketing AI's first-time setup. The owner picks the mini-tools to start with, then either lets the tool set
 * them all up from what it already knows (website scan and onboarding), or goes through a short step per tool.
 * Everything here can be changed later in each mini-tool.
 */

/** The mini-tools that suit this business best. The Brain is always on. */
export function recommended(c: Ctx): MiniId[] {
  const ch = c.pb.channels.slice(0, 6).map((x) => x.id)
  const out: MiniId[] = ['brain', 'brand', 'goals', 'calendar', 'writer', 'design', 'social']
  if (ch.includes('flyers')) out.push('flyer')
  if (ch.includes('reviews') || c.pb.local) out.push('reviews')
  if (ch.includes('google') || c.pb.local) out.push('google')
  return out
}

/** What "Set it all up for me" fills in, using only this business's own details. */
function autoSetup(c: Ctx, chosen: MiniId[]) {
  const s = useMkt.getState()
  const est = estimateMonth(c, s.perWeek || c.pb.perWeek, postNetworks(c))
  const off = Object.fromEntries(MINIS.map((m) => [m.id, !chosen.includes(m.id)]))
  s.set({
    off,
    brand: { ...(s.brand ?? defaultBrand(c.b)), confirmed: true },
    goal: s.goal ?? (chosen.includes('goals') ? { kind: c.pb.goals[0], target: Math.max(3, Math.round(Math.sqrt(est.customers[0] * est.customers[1]))), startedAt: new Date().toISOString(), logs: [] } : undefined),
  })
}


export function withSetup(Page: React.ComponentType) {
  return function Gate() {
    const done = useMkt((s) => s.setupDone)
    return done ? <Page /> : <MarketingSetup />
  }
}

export function MarketingSetup() {
  const nav = useNavigate()
  const c = useCtx()
  const s = useMkt()
  const [stage, setStage] = useState<'one' | 'done'>('one')
  const [pick, setPick] = useState(false)
  const [chosen, setChosen] = useState<MiniId[]>(() => recommended(c))
  const rec = recommended(c)
  const toggle = (id: MiniId) => id !== 'brain' && setChosen((x) => (x.includes(id) ? x.filter((k) => k !== id) : [...x, id]))

  const start = () => {
    autoSetup(c, chosen)
    s.set({ auto: true })
    const n = ensureWeek(contextFor(useStore.getState().business))
    setStage('done')
    if (n) toast.success(`Made ${n} posts for this week`)
  }

  if (stage === 'done') return (
    <motion.div initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} className="card mx-auto max-w-2xl p-8 text-center">
      <span className="mx-auto grid h-12 w-12 place-items-center rounded-full bg-accent/10 text-accent"><Check className="h-6 w-6" /></span>
      <h2 className="mt-3 text-[22px] font-semibold">You’re all set</h2>
      <p className="mt-1 text-[14.5px] text-muted">This week’s posts are made and waiting for your OK. Every Monday it makes the next week’s.</p>
      <div className="mt-5 flex justify-center gap-2">
        <Button variant="accent" onClick={() => { s.set({ setupDone: true }); nav('/tools/marketing/approve') }}>See this week’s posts</Button>
        <Button variant="secondary" onClick={() => { s.set({ setupDone: true }); nav('/tools/marketing') }}>Go to Home</Button>
      </div>
    </motion.div>
  )

  return (
    <motion.div initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} className="mx-auto max-w-2xl">
      <div className="card p-7">
        <BusinessStep c={c} />
        {s.pro && (
          <div className="mt-5 border-t border-line pt-4">
            <button onClick={() => setPick((p) => !p)} className="text-[13.5px] font-medium text-muted hover:text-ink">{pick ? 'Hide tools' : 'Choose which mini-tools to use'}</button>
            {pick && (
              <div className="mt-3 grid grid-cols-2 gap-2">
                {MINIS.map((m) => <OptionCard key={m.id} multi selected={chosen.includes(m.id)} onClick={() => toggle(m.id)} icon={m.id === 'brain' ? <Lock className="h-4 w-4" /> : <m.icon className="h-4 w-4" />} sub={m.id === 'brain' ? 'Always on' : rec.includes(m.id) ? 'Suggested' : undefined}>{m.name}</OptionCard>)}
              </div>
            )}
          </div>
        )}
        <Button className="mt-6 w-full" size="lg" variant="accent" onClick={start}><Wand2 className="h-5 w-5" />Start getting customers</Button>
        <p className="mt-2 text-center text-[12.5px] text-muted">It uses your website and business details. You can change anything later.</p>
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

