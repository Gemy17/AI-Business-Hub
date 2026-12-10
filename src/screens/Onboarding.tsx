import { useEffect, useRef, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { AnimatePresence, motion } from 'framer-motion'
import { ArrowLeft, ArrowRight, Check, CreditCard, Home, Hammer, Expand, RefreshCw, House, Building, Warehouse, Plus, ImagePlus, Lock, Calculator, MessageCircle, Megaphone, FileText, UserPlus, ClipboardList, Globe, Table2, Ban, X } from 'lucide-react'
import { Button } from '@/components/ui/Button'
import { Input } from '@/components/ui/Input'
import { OptionCard, Badge } from '@/components/ui/Controls'
import { LogoMark } from '@/components/Logo'
import { ToolIcon } from '@/components/ToolIcon'
import { toast } from '@/components/ui/Toast'
import { useStore } from '@/lib/store'
import { TOOLS } from '@/tools/registry'
import { cn } from '@/lib/cn'
import type { PaymentMethod } from '@/lib/types'

const STATES = [
  ['NSW', 'New South Wales'], ['VIC', 'Victoria'], ['QLD', 'Queensland'], ['WA', 'Western Australia'],
  ['SA', 'South Australia'], ['TAS', 'Tasmania'], ['ACT', 'Australian Capital Territory'], ['NT', 'Northern Territory'],
] as const

const BUILD = [
  { v: 'New homes', icon: Home }, { v: 'Renovations', icon: Hammer }, { v: 'Extensions', icon: Expand },
  { v: 'Knockdown rebuilds', icon: RefreshCw }, { v: 'Granny flats', icon: House }, { v: 'Townhouses & duplexes', icon: Building },
  { v: 'Commercial', icon: Warehouse }, { v: 'Something else', icon: Plus },
]
const TEAM = [
  { v: 'Just me', sub: 'Owner-operator' }, { v: '2–5 people', sub: 'Small crew' }, { v: '6–15 people', sub: 'Growing team' },
  { v: '16–50 people', sub: 'Established builder' }, { v: '50+ people', sub: 'Large builder' },
]
const HELP = [
  { v: 'Bookkeeping & invoices', icon: Calculator, tool: 'bookkeeping' }, { v: 'Answering customer enquiries', icon: MessageCircle, tool: 'support' },
  { v: 'Getting more leads', icon: Megaphone }, { v: 'Quotes & paperwork', icon: FileText },
  { v: 'Hiring & managing staff', icon: UserPlus }, { v: 'Running jobs & schedules', icon: ClipboardList },
]
const CURRENT = [
  { v: 'Xero', icon: Table2 }, { v: 'MYOB', icon: Table2 }, { v: 'QuickBooks', icon: Table2 },
  { v: 'A website', icon: Globe }, { v: 'Spreadsheets', icon: Table2 }, { v: 'None yet', icon: Ban },
]

interface Data {
  name: string; abn: string; state: string; logo?: string
  buildTypes: string[]; teamSize: string; helpWith: string[]; currentTools: string[]; tools: string[]
}

const toggle = (arr: string[], v: string) => (arr.includes(v) ? arr.filter((x) => x !== v) : [...arr, v])
const fmtAbn = (s: string) => s.replace(/\D/g, '').slice(0, 11).replace(/^(\d{2})(\d{0,3})(\d{0,3})(\d{0,3}).*/, (_, a, b, c, d) => [a, b, c, d].filter(Boolean).join(' '))

export function Onboarding() {
  const user = useStore((s) => s.account?.user)
  const complete = useStore((s) => s.completeOnboarding)
  const nav = useNavigate()
  const [step, setStep] = useState(0)
  const [dir, setDir] = useState(1)
  const [finishing, setFinishing] = useState(false)
  const [d, setD] = useState<Data>({ name: '', abn: '', state: '', buildTypes: [], teamSize: '', helpWith: [], currentTools: [], tools: [] })
  const set = (p: Partial<Data>) => setD((x) => ({ ...x, ...p }))
  const first = user?.name.split(' ')[0] ?? ''

  const steps = [
    { key: 'name', q: `Hi ${first}. What’s your business called?`, sub: 'This is how it’ll appear across your hub.', ok: d.name.trim().length > 1 },
    { key: 'abn', q: 'What’s your ABN?', sub: 'Bookkeeping uses this for invoices and BAS.', ok: d.abn.replace(/\D/g, '').length === 11, skippable: true },
    { key: 'state', q: 'Which state do you build in?', sub: 'So tools follow the right rules and licences.', ok: !!d.state },
    { key: 'logo', q: 'Add your logo', sub: 'Optional. It shows on your dashboard, invoices and website chat.', ok: true, skippable: !d.logo },
    { key: 'build', q: 'What do you build?', sub: 'Pick all that apply.', ok: d.buildTypes.length > 0 },
    { key: 'team', q: 'How big is your team?', sub: 'Including yourself.', ok: !!d.teamSize },
    { key: 'help', q: 'What do you need the most help with?', sub: 'Pick all that apply. We’ll suggest tools to match.', ok: d.helpWith.length > 0 },
    { key: 'current', q: 'What do you use right now?', sub: 'So we can connect to it later.', ok: d.currentTools.length > 0 },
    { key: 'tools', q: 'Pick your first tools', sub: 'These two are ready for early access. The rest are on the way.', ok: d.tools.length > 0 },
    { key: 'trial', q: 'Start your 14-day free trial', sub: 'You won’t be charged today. Cancel any time.', ok: true },
  ]
  const s = steps[step]!
  const progress = (step + 1) / steps.length

  const next = () => {
    if (!s.ok) return
    if (s.key === 'help' && d.tools.length === 0) {
      const suggested = HELP.filter((h) => h.tool && d.helpWith.includes(h.v)).map((h) => h.tool!)
      set({ tools: suggested.length ? suggested : ['support', 'bookkeeping'] })
    }
    setDir(1)
    setStep((n) => Math.min(n + 1, steps.length - 1))
  }
  const back = () => { setDir(-1); setStep((n) => Math.max(0, n - 1)) }
  const skip = () => { if (s.key === 'abn') set({ abn: '' }); setDir(1); setStep((n) => n + 1) }

  const finish = (payment?: PaymentMethod) => {
    setFinishing(true)
    setTimeout(() => {
      complete({ name: d.name.trim(), abn: d.abn, state: d.state, logo: d.logo, buildTypes: d.buildTypes, teamSize: d.teamSize, helpWith: d.helpWith, currentTools: d.currentTools }, d.tools, payment)
      nav('/', { replace: true })
      toast.success('Free trial started. Welcome to your hub')
    }, 2600)
  }

  useEffect(() => {
    const k = (e: KeyboardEvent) => {
      if (e.key === 'Enter' && s.key !== 'trial' && !(e.target instanceof HTMLButtonElement)) { e.preventDefault(); next() }
    }
    window.addEventListener('keydown', k)
    return () => window.removeEventListener('keydown', k)
  })

  if (finishing) return <Finishing name={d.name} />

  return (
    <motion.div initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} className="flex min-h-full flex-col">
      <header className="sticky top-0 z-10 bg-bg/85 backdrop-blur-md">
        <div className="mx-auto flex max-w-xl items-center gap-3 px-5 py-4">
          <button onClick={back} disabled={step === 0} className="rounded-full p-2 text-muted transition-opacity hover:bg-subtle hover:text-ink disabled:pointer-events-none disabled:opacity-0" aria-label="Back"><ArrowLeft className="h-5 w-5" /></button>
          <div className="h-1.5 flex-1 overflow-hidden rounded-full bg-line">
            <motion.div className="h-full rounded-full bg-accent" animate={{ width: `${progress * 100}%` }} transition={{ type: 'spring', stiffness: 200, damping: 30 }} />
          </div>
          <span className="whitespace-nowrap text-right text-[12.5px] font-medium tabular-nums text-muted">{step + 1} of {steps.length}</span>
        </div>
      </header>

      <main className="mx-auto flex w-full max-w-xl flex-1 flex-col px-6 pb-8 pt-6 sm:pt-12">
        <AnimatePresence mode="wait" custom={dir} initial={false}>
          <motion.div
            key={s.key}
            custom={dir}
            initial={{ opacity: 0, x: dir * 32 }}
            animate={{ opacity: 1, x: 0 }}
            exit={{ opacity: 0, x: dir * -32 }}
            transition={{ duration: 0.28, ease: [0.22, 1, 0.36, 1] }}
            className="flex flex-1 flex-col"
          >
            <h1 className="text-[26px] font-semibold leading-tight tracking-tighter2 sm:text-[30px]">{s.q}</h1>
            <p className="mt-2 text-[15px] text-muted">{s.sub}</p>
            <div className="mt-8 flex-1">
              <StepBody k={s.key} d={d} set={set} onFinish={finish} onEnter={next} />
            </div>
          </motion.div>
        </AnimatePresence>

        {s.key !== 'trial' && (
          <div className="sticky bottom-0 -mx-6 mt-8 flex gap-2.5 bg-gradient-to-t from-bg via-bg to-bg/0 px-6 pb-[max(env(safe-area-inset-bottom),8px)] pt-4">
            {s.skippable && <Button variant="ghost" size="lg" onClick={skip}>{s.key === 'abn' ? 'Add later' : 'Skip'}</Button>}
            <Button size="lg" full disabled={!s.ok} onClick={next}>Continue <ArrowRight className="h-4 w-4" /></Button>
          </div>
        )}
      </main>
    </motion.div>
  )
}

function StepBody({ k, d, set, onFinish, onEnter }: { k: string; d: Data; set: (p: Partial<Data>) => void; onFinish: (p?: PaymentMethod) => void; onEnter: () => void }) {
  const fileRef = useRef<HTMLInputElement>(null)
  const stagger = (i: number) => ({ initial: { opacity: 0, y: 8 }, animate: { opacity: 1, y: 0 }, transition: { delay: 0.04 * i, duration: 0.3 } })
  void onEnter

  switch (k) {
    case 'name':
      return <Input large autoFocus placeholder="e.g. Harbour Line Homes" value={d.name} onChange={(e) => set({ name: e.target.value })} />
    case 'abn':
      return <Input large autoFocus inputMode="numeric" placeholder="12 345 678 901" value={d.abn} onChange={(e) => set({ abn: fmtAbn(e.target.value) })} hint="11 digits. You can find it on the ABN Lookup website." />
    case 'state':
      return (
        <div className="grid grid-cols-2 gap-2.5">
          {STATES.map(([code, name], i) => (
            <motion.div key={code} {...stagger(i)}><OptionCard selected={d.state === code} onClick={() => set({ state: code })} sub={name}>{code}</OptionCard></motion.div>
          ))}
        </div>
      )
    case 'logo':
      return (
        <div className="flex flex-col items-center">
          <input ref={fileRef} type="file" accept="image/*" className="hidden" onChange={(e) => {
            const f = e.target.files?.[0]
            if (!f) return
            const r = new FileReader()
            r.onload = () => set({ logo: r.result as string })
            r.readAsDataURL(f)
          }} />
          <motion.button whileTap={{ scale: 0.97 }} onClick={() => fileRef.current?.click()} className="focus-ring group relative grid h-40 w-40 place-items-center overflow-hidden rounded-[32px] border-2 border-dashed border-line bg-subtle transition-colors hover:border-ink/30">
            {d.logo ? <img src={d.logo} alt="Logo" className="h-full w-full object-cover" /> : (
              <span className="flex flex-col items-center gap-2 text-muted"><ImagePlus className="h-7 w-7" /><span className="text-[13px] font-medium">Upload logo</span></span>
            )}
          </motion.button>
          {d.logo && <button onClick={() => set({ logo: undefined })} className="mt-3 inline-flex items-center gap-1 text-[13px] font-medium text-muted hover:text-ink"><X className="h-3.5 w-3.5" /> Remove</button>}
          <div className="mt-8 flex items-center gap-3 rounded-2xl border border-line px-4 py-3">
            {d.logo ? <img src={d.logo} className="h-9 w-9 rounded-xl object-cover" alt="" /> : <span className="grid h-9 w-9 place-items-center rounded-xl bg-ink text-[13px] font-semibold text-bg">{d.name.slice(0, 2).toUpperCase()}</span>}
            <div><p className="text-[14px] font-semibold">{d.name}</p><p className="text-[12px] text-muted">Preview</p></div>
          </div>
        </div>
      )
    case 'build':
      return <div className="grid gap-2.5 sm:grid-cols-2">{BUILD.map((b, i) => <motion.div key={b.v} {...stagger(i)}><OptionCard multi icon={<b.icon className="h-[18px] w-[18px]" />} selected={d.buildTypes.includes(b.v)} onClick={() => set({ buildTypes: toggle(d.buildTypes, b.v) })}>{b.v}</OptionCard></motion.div>)}</div>
    case 'team':
      return <div className="space-y-2.5">{TEAM.map((t, i) => <motion.div key={t.v} {...stagger(i)}><OptionCard selected={d.teamSize === t.v} sub={t.sub} onClick={() => set({ teamSize: t.v })}>{t.v}</OptionCard></motion.div>)}</div>
    case 'help':
      return <div className="space-y-2.5">{HELP.map((h, i) => <motion.div key={h.v} {...stagger(i)}><OptionCard multi icon={<h.icon className="h-[18px] w-[18px]" />} selected={d.helpWith.includes(h.v)} onClick={() => set({ helpWith: toggle(d.helpWith, h.v) })}>{h.v}</OptionCard></motion.div>)}</div>
    case 'current':
      return (
        <div className="grid gap-2.5 sm:grid-cols-2">
          {CURRENT.map((c, i) => (
            <motion.div key={c.v} {...stagger(i)}>
              <OptionCard multi icon={<c.icon className="h-[18px] w-[18px]" />} selected={d.currentTools.includes(c.v)} onClick={() => set({ currentTools: c.v === 'None yet' ? ['None yet'] : toggle(d.currentTools.filter((x) => x !== 'None yet'), c.v) })}>{c.v}</OptionCard>
            </motion.div>
          ))}
        </div>
      )
    case 'tools': {
      const ready = TOOLS.filter((t) => t.status === 'early-access')
      const soon = TOOLS.filter((t) => t.status === 'coming-soon')
      return (
        <div>
          <div className="space-y-2.5">
            {ready.map((t, i) => {
              const on = d.tools.includes(t.id)
              return (
                <motion.button key={t.id} {...stagger(i)} whileTap={{ scale: 0.985 }} onClick={() => set({ tools: toggle(d.tools, t.id) })}
                  className={cn('focus-ring flex w-full items-start gap-4 rounded-2xl border bg-surface p-4 text-left transition-[border-color,box-shadow]', on ? 'border-ink shadow-[0_0_0_1px_rgb(var(--ink))]' : 'border-line hover:border-ink/25')}>
                  <ToolIcon id={t.id} size={44} />
                  <div className="min-w-0 flex-1">
                    <div className="flex items-center gap-2"><p className="text-[16px] font-semibold tracking-tightish">{t.name}</p><Badge tone="accent">Early access</Badge></div>
                    <p className="mt-0.5 text-[13.5px] text-muted">{t.tagline}</p>
                    <p className="mt-2 text-[13px] text-faint">Free for 14 days, then ${t.price}/month</p>
                  </div>
                  <span className={cn('mt-1 grid h-5 w-5 shrink-0 place-items-center rounded-md border transition-colors', on ? 'border-accent bg-accent text-accent-ink' : 'border-line')}>{on && <Check className="h-3 w-3" strokeWidth={3} />}</span>
                </motion.button>
              )
            })}
          </div>
          <p className="mb-3 mt-8 text-[13px] font-medium text-muted">Coming soon</p>
          <div className="flex flex-wrap gap-2">
            {soon.map((t) => <span key={t.id} className="inline-flex items-center gap-2 rounded-full border border-line py-1 pl-1 pr-3 text-[13px] text-muted"><ToolIcon id={t.id} size={22} muted />{t.name}</span>)}
          </div>
        </div>
      )
    }
    case 'trial':
      return <TrialStep d={d} onFinish={onFinish} />
  }
  return null
}

function TrialStep({ d, onFinish }: { d: Data; onFinish: (p?: PaymentMethod) => void }) {
  const [card, setCard] = useState({ number: '', expiry: '', cvc: '', name: '' })
  const [loading, setLoading] = useState(false)
  const picked = TOOLS.filter((t) => d.tools.includes(t.id))
  const total = picked.reduce((a, t) => a + t.price, 0)
  const digits = card.number.replace(/\D/g, '')
  const valid = digits.length >= 15 && /^\d{2} \/ \d{2}$/.test(card.expiry) && card.cvc.length >= 3 && card.name.trim().length > 1
  const brand = digits.startsWith('4') ? 'Visa' : /^5[1-5]/.test(digits) ? 'Mastercard' : digits.startsWith('3') ? 'Amex' : 'Card'
  const trialEnd = new Date(Date.now() + 14 * 86_400_000).toLocaleDateString('en-AU', { day: 'numeric', month: 'long' })

  return (
    <div>
      <div className="card p-4">
        {picked.map((t) => (
          <div key={t.id} className="flex items-center gap-3 py-1.5">
            <ToolIcon id={t.id} size={32} />
            <p className="flex-1 text-[14px] font-medium">{t.name}</p>
            <p className="text-[14px] tabular-nums text-muted">${t.price}/mo</p>
          </div>
        ))}
        <div className="mt-3 flex items-center justify-between border-t border-line pt-3 text-[14px]">
          <span className="font-medium">Due today</span><span className="font-semibold tabular-nums">$0.00</span>
        </div>
        <p className="mt-1 text-[12.5px] text-muted">Then ${total}/month from {trialEnd}. We’ll remind you 3 days before.</p>
      </div>

      <div className="mt-6 space-y-3.5">
        <div className="relative">
          <Input label="Card number" inputMode="numeric" autoComplete="cc-number" placeholder="1234 1234 1234 1234" value={card.number}
            onChange={(e) => setCard({ ...card, number: e.target.value.replace(/\D/g, '').slice(0, 16).replace(/(\d{4})(?=\d)/g, '$1 ') })} />
          <span className="pointer-events-none absolute bottom-3 right-3.5 flex items-center gap-1.5 text-[12px] font-semibold text-muted"><CreditCard className="h-4 w-4" />{digits.length > 1 && brand}</span>
        </div>
        <div className="grid grid-cols-2 gap-3">
          <Input label="Expiry" inputMode="numeric" autoComplete="cc-exp" placeholder="MM / YY" value={card.expiry}
            onChange={(e) => { const v = e.target.value.replace(/\D/g, '').slice(0, 4); setCard({ ...card, expiry: v.length > 2 ? `${v.slice(0, 2)} / ${v.slice(2)}` : v }) }} />
          <Input label="CVC" inputMode="numeric" autoComplete="cc-csc" placeholder="123" value={card.cvc} onChange={(e) => setCard({ ...card, cvc: e.target.value.replace(/\D/g, '').slice(0, 4) })} />
        </div>
        <Input label="Name on card" autoComplete="cc-name" value={card.name} onChange={(e) => setCard({ ...card, name: e.target.value })} />
      </div>
      <p className="mt-4 flex items-center gap-2 text-[12.5px] text-muted"><Lock className="h-3.5 w-3.5" /> Demo only for now. No card is charged or stored.</p>

      <div className="mt-7 space-y-2.5">
        <Button variant="accent" size="lg" full disabled={!valid} loading={loading} onClick={() => { setLoading(true); setTimeout(() => onFinish({ brand, last4: digits.slice(-4), expiry: card.expiry }), 500) }}>
          Start free trial
        </Button>
        <Button variant="ghost" size="lg" full onClick={() => onFinish()}>Skip for now</Button>
      </div>
    </div>
  )
}

function Finishing({ name }: { name: string }) {
  const items = ['Creating your business profile', 'Setting up your shared database', 'Getting your tools ready', 'Building your dashboard']
  const [done, setDone] = useState(0)
  useEffect(() => { const t = setInterval(() => setDone((n) => Math.min(n + 1, items.length)), 560); return () => clearInterval(t) }, [items.length])
  return (
    <motion.div initial={{ opacity: 0 }} animate={{ opacity: 1 }} className="flex min-h-full flex-col items-center justify-center px-6">
      <motion.div initial={{ scale: 0.6, opacity: 0 }} animate={{ scale: 1, opacity: 1 }} transition={{ type: 'spring', stiffness: 260, damping: 18 }}>
        <motion.div animate={{ rotate: [0, -4, 4, 0] }} transition={{ repeat: Infinity, duration: 2.4, ease: 'easeInOut' }}><LogoMark size={64} /></motion.div>
      </motion.div>
      <h1 className="mt-6 text-center text-[22px] font-semibold tracking-tighter2">Setting up {name}</h1>
      <div className="mt-7 w-full max-w-[300px] space-y-3">
        {items.map((t, i) => (
          <motion.div key={t} initial={{ opacity: 0, y: 6 }} animate={{ opacity: i <= done ? 1 : 0.35, y: 0 }} transition={{ delay: i * 0.08 }} className="flex items-center gap-3 text-[14px]">
            <span className={cn('grid h-5 w-5 place-items-center rounded-full transition-colors duration-300', i < done ? 'bg-accent text-accent-ink' : 'border border-line')}>
              <AnimatePresence>{i < done && <motion.span initial={{ scale: 0 }} animate={{ scale: 1 }}><Check className="h-3 w-3" strokeWidth={3} /></motion.span>}</AnimatePresence>
            </span>
            {t}
          </motion.div>
        ))}
      </div>
    </motion.div>
  )
}
