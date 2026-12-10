import { useEffect, useRef, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { AnimatePresence, motion } from 'framer-motion'
import { ArrowLeft, ArrowRight, Check, CornerDownLeft, Home, Hammer, Expand, RefreshCw, House, Building, Warehouse, Plus, ImagePlus, X, Calculator, MessageCircle, Megaphone, FileText, UserPlus, ClipboardList, Globe, Table2, Ban, HardHat, Wrench, ShoppingBag, Coffee, Briefcase, HeartPulse, Smartphone } from 'lucide-react'
import { Button } from '@/components/ui/Button'
import { Input, Textarea } from '@/components/ui/Input'
import { OptionCard } from '@/components/ui/Controls'
import { Logo, LogoMark } from '@/components/Logo'
import { TitleBar } from '@/components/TitleBar'
import { ToolIcon } from '@/components/ToolIcon'
import { toast } from '@/components/ui/Toast'
import { useStore } from '@/lib/store'
import { TOOLS } from '@/tools/registry'
import { cn } from '@/lib/cn'

const STATES = [
  ['NSW', 'New South Wales'], ['VIC', 'Victoria'], ['QLD', 'Queensland'], ['WA', 'Western Australia'],
  ['SA', 'South Australia'], ['TAS', 'Tasmania'], ['ACT', 'Australian Capital Territory'], ['NT', 'Northern Territory'],
  ['AUS', 'All of Australia or online'],
] as const
const INDUSTRY = [
  { v: 'Building & construction', icon: HardHat }, { v: 'Trades & home services', icon: Wrench },
  { v: 'Online platform or marketplace', icon: Globe }, { v: 'Retail & online store', icon: ShoppingBag },
  { v: 'Hospitality & food', icon: Coffee }, { v: 'Professional services', icon: Briefcase },
  { v: 'Health & wellness', icon: HeartPulse }, { v: 'Something else', icon: Plus },
]
const BUILD = [
  { v: 'New homes', icon: Home }, { v: 'Renovations', icon: Hammer }, { v: 'Extensions', icon: Expand }, { v: 'Knockdown rebuilds', icon: RefreshCw },
  { v: 'Granny flats', icon: House }, { v: 'Townhouses & duplexes', icon: Building }, { v: 'Commercial', icon: Warehouse }, { v: 'Something else', icon: Plus },
]
const TEAM = [
  { v: 'Just me', sub: 'Owner-operator' }, { v: '2–5 people', sub: 'Small crew' }, { v: '6–15 people', sub: 'Growing team' },
  { v: '16–50 people', sub: 'Established builder' }, { v: '50+ people', sub: 'Large builder' },
]
const HELP = [
  { v: 'Answering customer questions', icon: MessageCircle, tool: 'support' }, { v: 'Bookkeeping & invoices', icon: Calculator, tool: 'bookkeeping' },
  { v: 'Getting more customers', icon: Megaphone, tool: 'marketing' }, { v: 'Quotes & paperwork', icon: FileText, tool: 'paperwork' },
  { v: 'Hiring & managing staff', icon: UserPlus, tool: 'staff' }, { v: 'Running jobs & projects', icon: ClipboardList, tool: 'project' },
]
const CURRENT = [
  { v: 'Xero', icon: Table2 }, { v: 'MYOB', icon: Table2 }, { v: 'QuickBooks', icon: Table2 },
  { v: 'A website', icon: Globe }, { v: 'An app', icon: Smartphone }, { v: 'Spreadsheets', icon: Table2 }, { v: 'None yet', icon: Ban },
]

interface Data { name: string; industry: string; about: string; abn: string; state: string; logo?: string; buildTypes: string[]; teamSize: string; helpWith: string[]; currentTools: string[]; interested: string[] }

const toggle = (arr: string[], v: string) => (arr.includes(v) ? arr.filter((x) => x !== v) : [...arr, v])
const fmtAbn = (s: string) => s.replace(/\D/g, '').slice(0, 11).replace(/^(\d{2})(\d{0,3})(\d{0,3})(\d{0,3}).*/, (_, a, b, c, d) => [a, b, c, d].filter(Boolean).join(' '))
const ease = [0.22, 1, 0.36, 1] as const

const GROUPS = [
  { title: 'Your business', steps: ['name', 'industry', 'what', 'abn', 'state', 'logo'] },
  { title: 'Your team', steps: ['team'] },
  { title: 'What you need', steps: ['help', 'current', 'tools'] },
]

export function Onboarding() {
  const user = useStore((s) => s.account?.user)
  const complete = useStore((s) => s.completeOnboarding)
  const nav = useNavigate()
  const [step, setStep] = useState(0)
  const [dir, setDir] = useState(1)
  const [finishing, setFinishing] = useState(false)
  const [d, setD] = useState<Data>({ name: '', industry: '', about: '', abn: '', state: '', buildTypes: [], teamSize: '', helpWith: [], currentTools: [], interested: [] })
  const set = (p: Partial<Data>) => setD((x) => ({ ...x, ...p }))
  const first = user?.name.split(' ')[0] ?? ''
  const building = d.industry === 'Building & construction'

  const steps = [
    { key: 'name', q: `Welcome, ${first}. What’s your business called?`, sub: 'This is how it’ll show across the app.', ok: d.name.trim().length > 1 },
    { key: 'industry', q: 'What kind of business is it?', sub: 'Your tools will be set up to suit it.', ok: !!d.industry },
    building
      ? { key: 'what', q: 'What do you build?', sub: 'Pick all that apply.', ok: d.buildTypes.length > 0 }
      : { key: 'what', q: 'What does your business do?', sub: 'A sentence or two in your own words. Your AI tools will read this.', ok: d.about.trim().length > 10 },
    { key: 'abn', q: 'What’s your ABN?', sub: 'Your tools will use it for invoices and BAS.', ok: d.abn.replace(/\D/g, '').length === 11, skip: 'Add later' },
    { key: 'state', q: 'Where are you based?', sub: 'So your tools follow the right rules.', ok: !!d.state },
    { key: 'logo', q: 'Add your logo', sub: 'Optional. It shows on your dashboard.', ok: true, skip: d.logo ? undefined : 'Skip' },
    { key: 'team', q: 'How big is your team?', sub: 'Including yourself.', ok: !!d.teamSize },
    { key: 'help', q: 'What do you want the most help with?', sub: 'Pick all that apply.', ok: d.helpWith.length > 0 },
    { key: 'current', q: 'What do you use right now?', sub: 'So your tools can connect to it later.', ok: d.currentTools.length > 0 },
    { key: 'tools', q: 'Which tools should we tell you about first?', sub: 'None are out yet. We’ll let you know the moment each one is ready.', ok: true },
  ]
  const s = steps[step]!
  const last = step === steps.length - 1

  const finish = () => {
    setFinishing(true)
    setTimeout(() => {
      complete({ name: d.name.trim(), industry: d.industry, about: d.about.trim(), abn: d.abn, state: d.state, logo: d.logo, buildTypes: building ? d.buildTypes : [], teamSize: d.teamSize, helpWith: d.helpWith, currentTools: d.currentTools }, d.interested)
      nav('/', { replace: true })
      toast.success('Your business is all set up')
    }, 2400)
  }
  const next = () => {
    if (!s.ok) return
    if (last) return finish()
    if (s.key === 'current' && d.interested.length === 0) {
      set({ interested: HELP.filter((h) => d.helpWith.includes(h.v)).map((h) => h.tool) })
    }
    setDir(1); setStep((n) => n + 1)
  }
  const back = () => { setDir(-1); setStep((n) => Math.max(0, n - 1)) }
  const skip = () => { if (s.key === 'abn') set({ abn: '' }); setDir(1); setStep((n) => n + 1) }

  useEffect(() => {
    const k = (e: KeyboardEvent) => { if (e.key === 'Enter' && !e.shiftKey && !(e.target instanceof HTMLButtonElement) && !(e.target instanceof HTMLTextAreaElement)) { e.preventDefault(); next() } }
    window.addEventListener('keydown', k)
    return () => window.removeEventListener('keydown', k)
  })

  if (finishing) return <Finishing name={d.name} logo={d.logo} />

  return (
    <motion.div initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} className="relative flex h-full">
      {/* Left rail: steps + live preview */}
      <aside className="relative hidden w-[360px] shrink-0 flex-col overflow-hidden bg-[#0A0A0A] text-white lg:flex">
        <div className="absolute -bottom-40 -left-32 h-[420px] w-[420px] rounded-full bg-[#FF6B1A]/[0.10] blur-[110px]" />
        <div className="drag tb-pad relative flex h-[60px] items-center !pr-5"><span className="dark"><Logo className="text-white" /></span></div>
        <div className="relative flex-1 overflow-y-auto px-8 pt-8">
          <p className="text-[12px] font-semibold uppercase tracking-[0.08em] text-white/40">Setting up</p>
          <div className="mt-5 space-y-6">
            {GROUPS.map((g) => {
              const idx = g.steps.map((k) => steps.findIndex((x) => x.key === k))
              const done = idx.every((i) => i < step)
              const active = idx.includes(step)
              return (
                <div key={g.title} className="flex gap-3.5">
                  <span className={cn('mt-0.5 grid h-6 w-6 shrink-0 place-items-center rounded-full text-[12px] font-semibold transition-colors duration-300', done ? 'bg-[#FF6B1A] text-black' : active ? 'bg-white text-black' : 'bg-white/10 text-white/50')}>
                    {done ? <Check className="h-3.5 w-3.5" strokeWidth={3} /> : GROUPS.indexOf(g) + 1}
                  </span>
                  <div className="min-w-0 flex-1">
                    <p className={cn('text-[15px] font-semibold transition-colors', active || done ? 'text-white' : 'text-white/45')}>{g.title}</p>
                    <div className="mt-2 flex gap-1">
                      {idx.map((i) => <motion.span key={i} className="h-1 flex-1 rounded-full" animate={{ backgroundColor: i < step ? '#FF6B1A' : i === step ? 'rgba(255,255,255,0.9)' : 'rgba(255,255,255,0.12)' }} />)}
                    </div>
                  </div>
                </div>
              )
            })}
          </div>
        </div>
        <div className="relative p-6">
          <p className="mb-3 text-[12px] font-medium text-white/40">Preview</p>
          <motion.div layout className="rounded-2xl bg-white/[0.06] p-4 ring-1 ring-inset ring-white/10">
            <div className="flex items-center gap-3">
              {d.logo ? <img src={d.logo} alt="" className="h-11 w-11 rounded-xl object-cover" /> : (
                <span className="grid h-11 w-11 place-items-center rounded-xl bg-white text-[14px] font-semibold text-black">{(d.name.trim().split(/\s+/).map((w) => w[0]).join('').slice(0, 2) || '··').toUpperCase()}</span>
              )}
              <div className="min-w-0">
                <p className="truncate text-[15px] font-semibold">{d.name.trim() || 'Your business'}</p>
                <p className="truncate text-[12.5px] text-white/50">{[d.state === 'AUS' ? 'Australia-wide' : d.state, d.abn && `ABN ${d.abn}`].filter(Boolean).join(' · ') || 'Your details appear here'}</p>
              </div>
            </div>
            {(d.industry || d.teamSize) && (
              <div className="mt-3 flex flex-wrap gap-1.5">
                {[d.industry, ...(building ? d.buildTypes : []), d.teamSize].filter(Boolean).map((t) => <span key={t} className="rounded-full bg-white/10 px-2 py-0.5 text-[11.5px] text-white/80">{t}</span>)}
              </div>
            )}
          </motion.div>
        </div>
      </aside>

      {/* Question */}
      <section className="relative flex min-w-0 flex-1 flex-col">
        <TitleBar logo={false} className="lg:hidden" />
        <div className="drag hidden h-[60px] lg:block" />
        <div className="h-[3px] w-full bg-line/60">
          <motion.div className="h-full bg-accent" animate={{ width: `${((step + 1) / steps.length) * 100}%` }} transition={{ type: 'spring', stiffness: 160, damping: 28 }} />
        </div>
        <div className="flex-1 overflow-y-auto">
          <div className="mx-auto flex min-h-full w-full max-w-[560px] flex-col px-8 pb-8 pt-12 xl:pt-20">
            <AnimatePresence mode="wait" custom={dir} initial={false}>
              <motion.div key={s.key} initial={{ opacity: 0, y: dir * 18 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y: dir * -12 }} transition={{ duration: 0.3, ease }} className="flex-1">
                <p className="text-[13px] font-medium tabular-nums text-muted">Question {step + 1} of {steps.length}</p>
                <h1 className="mt-2 text-balance text-[32px] font-semibold leading-[1.1] tracking-[-0.025em]">{s.q}</h1>
                <p className="mt-2.5 text-[16px] text-muted">{s.sub}</p>
                <div className="mt-9"><StepBody k={s.key === 'what' ? (building ? 'build' : 'about') : s.key} d={d} set={set} /></div>
              </motion.div>
            </AnimatePresence>
            <div className="sticky bottom-0 -mx-8 mt-10 flex items-center gap-2 bg-gradient-to-t from-bg via-bg to-bg/0 px-8 pb-2 pt-6">
              <Button variant="ghost" size="lg" onClick={back} className={cn(step === 0 && 'pointer-events-none opacity-0')}><ArrowLeft className="h-4 w-4" /> Back</Button>
              <div className="ml-auto flex items-center gap-2">
                {s.skip && <Button variant="ghost" size="lg" onClick={skip}>{s.skip}</Button>}
                <Button size="lg" disabled={!s.ok} onClick={next} className="min-w-[150px]">
                  {last ? 'Finish setup' : 'Continue'} {last ? <Check className="h-4 w-4" /> : <ArrowRight className="h-4 w-4" />}
                </Button>
              </div>
            </div>
            <p className="mt-2 flex items-center justify-end gap-1 text-[12px] text-faint">or press Enter <CornerDownLeft className="h-3 w-3" /></p>
          </div>
        </div>
      </section>
    </motion.div>
  )
}

function StepBody({ k, d, set }: { k: string; d: Data; set: (p: Partial<Data>) => void }) {
  const fileRef = useRef<HTMLInputElement>(null)
  const st = (i: number) => ({ initial: { opacity: 0, y: 8 }, animate: { opacity: 1, y: 0 }, transition: { delay: 0.03 * i, duration: 0.3, ease } })

  switch (k) {
    case 'name':
      return <Input large autoFocus placeholder="e.g. Harbour Line Homes" value={d.name} onChange={(e) => set({ name: e.target.value })} />
    case 'industry':
      return <div className="grid grid-cols-2 gap-2.5">{INDUSTRY.map((b, i) => <motion.div key={b.v} {...st(i)}><OptionCard icon={<b.icon className="h-[18px] w-[18px]" />} selected={d.industry === b.v} onClick={() => set({ industry: b.v })}>{b.v}</OptionCard></motion.div>)}</div>
    case 'about':
      return <Textarea autoFocus rows={4} className="text-[17px]" placeholder="e.g. We connect teenagers with locals who need help with small jobs like mowing, pet sitting and tutoring." value={d.about} onChange={(e) => set({ about: e.target.value })} />
    case 'abn':
      return <Input large autoFocus inputMode="numeric" placeholder="12 345 678 901" value={d.abn} onChange={(e) => set({ abn: fmtAbn(e.target.value) })} hint="11 digits, on your ABN registration." />
    case 'state':
      return <div className="grid grid-cols-2 gap-2.5">{STATES.map(([c, n], i) => <motion.div key={c} {...st(i)} className={c === 'AUS' ? 'col-span-2' : ''}><OptionCard selected={d.state === c} onClick={() => set({ state: c })} sub={n}>{c === 'AUS' ? 'Australia-wide' : c}</OptionCard></motion.div>)}</div>
    case 'logo':
      return (
        <div className="flex items-center gap-6">
          <input ref={fileRef} type="file" accept="image/*" className="hidden" onChange={(e) => {
            const f = e.target.files?.[0]; if (!f) return
            const r = new FileReader(); r.onload = () => set({ logo: r.result as string }); r.readAsDataURL(f)
          }} />
          <motion.button whileHover={{ scale: 1.02 }} whileTap={{ scale: 0.97 }} onClick={() => fileRef.current?.click()} className="focus-ring grid h-36 w-36 shrink-0 place-items-center overflow-hidden rounded-[30px] border-2 border-dashed border-line bg-subtle transition-colors hover:border-ink/30">
            {d.logo ? <img src={d.logo} alt="Logo" className="h-full w-full object-cover" /> : <span className="flex flex-col items-center gap-2 text-muted"><ImagePlus className="h-7 w-7" /><span className="text-[13px] font-medium">Choose image</span></span>}
          </motion.button>
          <div className="text-[14px] text-muted">
            <p>PNG or JPG, square works best.</p>
            {d.logo && <button onClick={() => set({ logo: undefined })} className="mt-3 inline-flex items-center gap-1 font-medium text-ink hover:underline"><X className="h-3.5 w-3.5" /> Remove</button>}
          </div>
        </div>
      )
    case 'build':
      return <div className="grid grid-cols-2 gap-2.5">{BUILD.map((b, i) => <motion.div key={b.v} {...st(i)}><OptionCard multi icon={<b.icon className="h-[18px] w-[18px]" />} selected={d.buildTypes.includes(b.v)} onClick={() => set({ buildTypes: toggle(d.buildTypes, b.v) })}>{b.v}</OptionCard></motion.div>)}</div>
    case 'team':
      return <div className="space-y-2.5">{TEAM.map((t, i) => <motion.div key={t.v} {...st(i)}><OptionCard selected={d.teamSize === t.v} sub={t.sub} onClick={() => set({ teamSize: t.v })}>{t.v}</OptionCard></motion.div>)}</div>
    case 'help':
      return <div className="space-y-2.5">{HELP.map((h, i) => <motion.div key={h.v} {...st(i)}><OptionCard multi icon={<h.icon className="h-[18px] w-[18px]" />} selected={d.helpWith.includes(h.v)} onClick={() => set({ helpWith: toggle(d.helpWith, h.v) })}>{h.v}</OptionCard></motion.div>)}</div>
    case 'current':
      return <div className="grid grid-cols-2 gap-2.5">{CURRENT.map((c, i) => <motion.div key={c.v} {...st(i)}><OptionCard multi icon={<c.icon className="h-[18px] w-[18px]" />} selected={d.currentTools.includes(c.v)} onClick={() => set({ currentTools: c.v === 'None yet' ? ['None yet'] : toggle(d.currentTools.filter((x) => x !== 'None yet'), c.v) })}>{c.v}</OptionCard></motion.div>)}</div>
    case 'tools':
      return (
        <div className="grid grid-cols-2 gap-2.5">
          {TOOLS.map((t, i) => {
            const on = d.interested.includes(t.id)
            return (
              <motion.button key={t.id} {...st(i)} whileTap={{ scale: 0.98 }} onClick={() => set({ interested: toggle(d.interested, t.id) })}
                className={cn('focus-ring flex items-center gap-3 rounded-2xl border bg-surface p-3 text-left transition-[border-color,box-shadow]', on ? 'border-ink shadow-[0_0_0_1px_rgb(var(--ink))]' : 'border-line hover:border-ink/25')}>
                <ToolIcon id={t.id} size={34} muted={!on} />
                <span className="min-w-0 flex-1"><span className="block truncate text-[14px] font-semibold tracking-tightish">{t.name}</span>{t.next && <span className="text-[12px] font-medium text-accent">Next up</span>}</span>
                <span className={cn('grid h-5 w-5 shrink-0 place-items-center rounded-md border transition-colors', on ? 'border-accent bg-accent text-accent-ink' : 'border-line')}>{on && <Check className="h-3 w-3" strokeWidth={3} />}</span>
              </motion.button>
            )
          })}
        </div>
      )
  }
  return null
}

function Finishing({ name, logo }: { name: string; logo?: string }) {
  const items = ['Saving your business profile', 'Setting up your business database', 'Building your dashboard']
  const [done, setDone] = useState(0)
  useEffect(() => { const t = setInterval(() => setDone((n) => Math.min(n + 1, items.length)), 650); return () => clearInterval(t) }, [items.length])
  return (
    <motion.div initial={{ opacity: 0 }} animate={{ opacity: 1 }} className="relative flex h-full flex-col items-center justify-center bg-[#0A0A0A] px-6 text-white">
      <div className="drag absolute inset-x-0 top-0 h-[60px]" />
      <div className="absolute left-1/2 top-1/2 h-[420px] w-[420px] -translate-x-1/2 -translate-y-1/2 rounded-full bg-[#FF6B1A]/[0.12] blur-[120px]" />
      <motion.div initial={{ scale: 0.6, opacity: 0 }} animate={{ scale: 1, opacity: 1 }} transition={{ type: 'spring', stiffness: 240, damping: 18 }} className="relative">
        {logo ? <img src={logo} className="h-20 w-20 rounded-[24px] object-cover" alt="" /> : <span className="dark"><LogoMark size={80} /></span>}
      </motion.div>
      <h1 className="relative mt-7 text-center text-[26px] font-semibold tracking-[-0.02em]">Setting up {name}</h1>
      <div className="relative mt-8 w-full max-w-[300px] space-y-3.5">
        {items.map((t, i) => (
          <motion.div key={t} initial={{ opacity: 0, y: 6 }} animate={{ opacity: i <= done ? 1 : 0.35, y: 0 }} transition={{ delay: i * 0.08 }} className="flex items-center gap-3 text-[14.5px]">
            <span className={cn('grid h-5 w-5 place-items-center rounded-full transition-colors duration-300', i < done ? 'bg-[#FF6B1A] text-black' : 'border border-white/25')}>
              <AnimatePresence>{i < done && <motion.span initial={{ scale: 0 }} animate={{ scale: 1 }}><Check className="h-3 w-3" strokeWidth={3} /></motion.span>}</AnimatePresence>
            </span>
            {t}
          </motion.div>
        ))}
      </div>
    </motion.div>
  )
}
