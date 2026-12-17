import { useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { motion } from 'framer-motion'
import { ArrowLeft, ArrowRight, Check, ListChecks, Lock, Wand2 } from 'lucide-react'
import { Button } from '@/components/ui/Button'
import { OptionCard } from '@/components/ui/Controls'
import { toast } from '@/components/ui/Toast'
import { cn } from '@/lib/cn'
import { applyVoice, contextFor, defaultBrand, useCtx, writePost, type Ctx } from '../brain'
import { GOAL_NAME, type GoalKind } from '../kb/playbooks'
import { BUSINESS_TYPES } from '../kb/types'
import { MINIS } from '../minis'
import { ensureWeek, goalOptions, postNetworks } from '../plan'
import { estimateMonth } from '../predict'
import { useMkt, type MiniId, type Voice } from '../store'
import { useStore } from '@/lib/store'
import { ShowMore } from '../ui'

/*
 * Marketing AI's first-time setup. The owner picks the mini-tools to start with, then either lets the tool set
 * them all up from what it already knows (website scan and onboarding), or goes through a short step per tool.
 * Everything here can be changed later in each mini-tool.
 */

const VOICES: { id: Voice; name: string; sub: string }[] = [
  { id: 'friendly', name: 'Friendly', sub: 'Warm and simple, a few emojis' },
  { id: 'professional', name: 'Professional', sub: 'Clear and polished, no emojis' },
  { id: 'fun', name: 'Fun', sub: 'Playful, more emojis' },
  { id: 'calm', name: 'Calm', sub: 'Gentle and quiet' },
]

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

/** Steps for the mini-tools that need the owner's input. The rest are ready as they are. */
const STEPS: MiniId[] = ['brain', 'brand', 'goals', 'reviews', 'social']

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
  const [stage, setStage] = useState<'pick' | 'how' | 'steps' | 'done'>('pick')
  const [chosen, setChosen] = useState<MiniId[]>(() => recommended(c))
  const [i, setI] = useState(0)
  const steps = STEPS.filter((x) => chosen.includes(x))
  const rec = recommended(c)

  const finish = () => {
    const ctx = contextFor(useStore.getState().business)
    const n = chosen.includes('brain') ? ensureWeek(ctx) : 0
    s.set({ off: Object.fromEntries(MINIS.map((m) => [m.id, !chosen.includes(m.id)])) })
    setStage('done')
    if (n) toast.success(`Planned ${n} posts for this week`)
  }
  const auto = () => { autoSetup(c, chosen); finish() }
  const toggle = (id: MiniId) => id !== 'brain' && setChosen((x) => (x.includes(id) ? x.filter((k) => k !== id) : [...x, id]))

  return (
    <div className="mx-auto max-w-3xl">
      <Progress stage={stage} step={i} total={steps.length} />
      {stage === 'pick' && (
        <motion.div initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }}>
          <h2 className="text-[24px] font-semibold tracking-tight">Which tools do you want to start with?</h2>
          <p className="mt-1 text-[14.5px] text-muted">We ticked the ones that suit a <b className="text-ink">{c.profile.type.toLowerCase()}</b>. You can switch any of them on or off later.</p>
          <div className="mt-5 grid grid-cols-2 gap-3">
            {MINIS.map((m) => (
              <OptionCard key={m.id} multi selected={chosen.includes(m.id)} onClick={() => toggle(m.id)} icon={m.id === 'brain' ? <Lock className="h-4 w-4" /> : <m.icon className="h-4 w-4" />} sub={m.id === 'brain' ? 'Always on: it runs the others' : rec.includes(m.id) ? `Suggested · ${m.desc}` : m.desc}>{m.name}</OptionCard>
            ))}
          </div>
          <div className="mt-6 flex justify-end"><Button variant="accent" onClick={() => setStage('how')}>Next<ArrowRight className="h-4 w-4" /></Button></div>
        </motion.div>
      )}

      {stage === 'how' && (
        <motion.div initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }}>
          <h2 className="text-[24px] font-semibold tracking-tight">How do you want to set them up?</h2>
          <p className="mt-1 text-[14.5px] text-muted">You picked {chosen.length} tools.</p>
          <div className="mt-5 space-y-3">
            <OptionCard selected={false} onClick={auto} icon={<Wand2 className="h-4 w-4" />} sub="Uses your website and business details to set up every tool now. Takes a few seconds.">Set it all up for me</OptionCard>
            <OptionCard selected={false} onClick={() => { setI(0); steps.length ? setStage('steps') : finish() }} icon={<ListChecks className="h-4 w-4" />} sub={`A quick step for each tool that needs you (${steps.length}). The others are ready as they are.`}>I’ll set up each tool</OptionCard>
          </div>
          <div className="mt-6 flex justify-between">
            <Button variant="ghost" onClick={() => setStage('pick')}><ArrowLeft className="h-4 w-4" />Back</Button>
            <Button variant="ghost" onClick={() => { s.set({ setupDone: true }); toast.success('Setup skipped. Every tool works with its suggested settings.') }}>Skip for now</Button>
          </div>
        </motion.div>
      )}

      {stage === 'steps' && steps[i] && (
        <motion.div key={steps[i]} initial={{ opacity: 0, x: 12 }} animate={{ opacity: 1, x: 0 }}>
          {steps[i] === 'brain' && <BusinessStep c={c} />}
          {steps[i] === 'brand' && <BrandStep c={c} />}
          {steps[i] === 'goals' && <GoalStep c={c} />}
          {steps[i] === 'reviews' && <ReviewStep />}
          {steps[i] === 'social' && <SocialStep />}
          <div className="mt-6 flex items-center justify-between">
            <Button variant="ghost" onClick={() => (i ? setI(i - 1) : setStage('how'))}><ArrowLeft className="h-4 w-4" />Back</Button>
            <div className="flex gap-2">
              <Button variant="ghost" onClick={() => (i + 1 < steps.length ? setI(i + 1) : finish())}>Skip</Button>
              <Button variant="accent" onClick={() => { if (steps[i] === 'brand') s.set({ brand: { ...c.brand, confirmed: true } }); i + 1 < steps.length ? setI(i + 1) : finish() }}>{i + 1 < steps.length ? 'Next' : 'Finish'}<ArrowRight className="h-4 w-4" /></Button>
            </div>
          </div>
        </motion.div>
      )}

      {stage === 'done' && (
        <motion.div initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} className="card p-8 text-center">
          <span className="mx-auto grid h-12 w-12 place-items-center rounded-full bg-accent/10 text-accent"><Check className="h-6 w-6" /></span>
          <h2 className="mt-3 text-[22px] font-semibold">You’re set up</h2>
          <p className="mt-1 text-[14.5px] text-muted">{chosen.includes('brain') ? 'This week’s posts are planned and waiting for your OK.' : 'Your tools are ready.'} You can change anything in each mini-tool.</p>
          <div className="mt-5 flex justify-center gap-2">
            <Button variant="accent" onClick={() => { s.set({ setupDone: true }); nav('/tools/marketing/approve') }}>See this week’s posts</Button>
            <Button variant="secondary" onClick={() => { s.set({ setupDone: true }); nav('/tools/marketing') }}>Go to the dashboard</Button>
          </div>
        </motion.div>
      )}
    </div>
  )
}

function Progress({ stage, step, total }: { stage: string; step: number; total: number }) {
  const n = stage === 'pick' ? 0 : stage === 'how' ? 1 : stage === 'steps' ? 2 + step : 2 + total
  const all = 3 + total
  return <div className="mb-6 h-1.5 rounded-full bg-subtle"><div className="h-1.5 rounded-full bg-accent transition-[width] duration-300" style={{ width: `${((n + 1) / all) * 100}%` }} /></div>
}

const field = 'h-10 w-full rounded-xl border border-line bg-surface px-3 text-[14px] outline-none focus:border-ink/40'

function BusinessStep({ c }: { c: Ctx }) {
  const s = useMkt()
  const [q, setQ] = useState('')
  const matches = q.length > 1 ? BUSINESS_TYPES.filter((t) => t.name.toLowerCase().includes(q.toLowerCase()) || t.words.some((w) => w.includes(q.toLowerCase()))).slice(0, 8) : []
  return (
    <div>
      <p className="label">Marketing Brain</p>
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

function BrandStep({ c }: { c: Ctx }) {
  const s = useMkt()
  const kit = c.brand
  const set = (patch: Partial<typeof kit>) => s.set({ brand: { ...kit, ...patch } })
  return (
    <div>
      <p className="label">Brand Kit</p>
      <h2 className="text-[24px] font-semibold tracking-tight">Your colours and voice</h2>
      <p className="mt-1 text-[14.5px] text-muted">Taken from your website. Click a colour to change it.</p>
      <div className="mt-4 grid grid-cols-4 gap-3">
        {kit.colors.map((col, k) => (
          <label key={k} className="block aspect-[4/3] cursor-pointer rounded-xl ring-1 ring-inset ring-line" style={{ background: col }}>
            <input type="color" value={col} onChange={(e) => set({ colors: kit.colors.map((x, j) => (j === k ? e.target.value.toUpperCase() : x)) })} className="h-full w-full cursor-pointer opacity-0" aria-label={`Colour ${k + 1}`} />
          </label>
        ))}
      </div>
      <p className="mt-5 mb-2 text-[13px] font-semibold">How should your posts sound?</p>
      <div className="grid grid-cols-2 gap-2">{VOICES.map((v) => <OptionCard key={v.id} selected={kit.voice === v.id} onClick={() => set({ voice: v.id })} sub={v.sub}>{v.name}</OptionCard>)}</div>
      <p className="mt-4 rounded-xl bg-subtle p-4 text-[13.5px]">{applyVoice(writePost(c, 'service', { seed: 3 }).text, kit.voice)}</p>
    </div>
  )
}

function GoalStep({ c }: { c: Ctx }) {
  const s = useMkt()
  const est = estimateMonth(c, s.perWeek || c.pb.perWeek, postNetworks(c))
  const g = s.goal
  const kind: GoalKind = g?.kind ?? c.pb.goals[0]
  const target = g?.target ?? Math.max(3, Math.round(Math.sqrt(est.customers[0] * est.customers[1])))
  const save = (k: GoalKind, t: number) => s.set({ goal: { kind: k, target: Math.max(1, t), startedAt: g?.startedAt ?? new Date().toISOString(), logs: g?.logs ?? [] } })
  return (
    <div>
      <p className="label">Goals & Plan</p>
      <h2 className="text-[24px] font-semibold tracking-tight">What do you want most this month?</h2>
      <div className="mt-4 space-y-2">{goalOptions(c).map((o) => <OptionCard key={o.id} selected={kind === o.id && !!g} onClick={() => save(o.id, target)}>{o.label}</OptionCard>)}</div>
      {g && (
        <label className="mt-4 flex items-center gap-2 text-[14px]">Aim for
          <input type="number" min={1} value={target} onChange={(e) => save(kind, Number(e.target.value) || 1)} className="h-10 w-24 rounded-xl border border-line bg-surface px-3 text-center font-semibold" />
          <span className="text-muted">{GOAL_NAME[kind].unit} a month</span>
        </label>
      )}
    </div>
  )
}

function ReviewStep() {
  const s = useMkt()
  return (
    <div>
      <p className="label">Review Booster</p>
      <h2 className="text-[24px] font-semibold tracking-tight">Your Google review link</h2>
      <p className="mt-1 text-[14.5px] text-muted">Customers tap this to leave a review. Find it in your Google Business Profile under “Ask for reviews”, then paste it here.</p>
      <input defaultValue={s.gbp.review} onBlur={(e) => s.set({ gbp: { ...s.gbp, review: e.target.value.trim() } })} className={cn(field, 'mt-4')} placeholder="https://g.page/r/..." />
      <Button className="mt-3" size="sm" variant="secondary" onClick={() => window.open('https://business.google.com/', '_blank')}>Open my Google Business Profile</Button>
    </div>
  )
}

function SocialStep() {
  return (
    <div>
      <p className="label">Social Autopilot</p>
      <h2 className="text-[24px] font-semibold tracking-tight">Posting to your accounts</h2>
      <p className="mt-1 text-[14.5px] text-muted">Nothing is posted until you approve it. Every post has a <b className="text-ink">Post it yourself</b> button, which copies the words, saves the picture and opens the site, so it works straight away.</p>
      <p className="mt-3 text-[14.5px] text-muted">Linking accounts so posts go out by themselves opens as each network approves the AI Business Hub. You can check in Social Autopilot any time.</p>
    </div>
  )
}
