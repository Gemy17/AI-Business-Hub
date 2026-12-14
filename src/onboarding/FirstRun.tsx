import { useEffect, useRef, useState } from 'react'
import { AnimatePresence, motion } from 'framer-motion'
import { ArrowRight, Check, CircleHelp, Globe, KeyRound, ListChecks, Loader2, Lock, Mail, MessageCircle, Plus, ShieldCheck, Sparkles, TriangleAlert, Users, X } from 'lucide-react'
import { useNavigate } from 'react-router-dom'
import { Button } from '@/components/ui/Button'
import { Input } from '@/components/ui/Input'
import { Badge, OptionCard, Segmented } from '@/components/ui/Controls'
import { toast } from '@/components/ui/Toast'
import { ToolIcon } from '@/components/ToolIcon'
import { useStore } from '@/lib/store'
import { cn } from '@/lib/cn'
import { desktop } from '@/lib/system'
import { accessBridge, keyFor, useAccess, type AccessResult, type AccessType, type SetupAnswer, type SetupField, type SignInStep } from '@/lib/access'
import type { ToolDef } from '@/tools/types'
import { findTypes } from '@/tools/tutorial/autowrite'
import { EnsureBot } from '@/tools/support/Setup'
import { api as supportApi, isJuniorJobs } from '@/tools/support/api'
import { qaToast } from '@/tools/support/qaToast'
import { knownText } from './shareWithTools'
import { readType, tellTools } from './readPages'

/*
 * The first time a business starts a tool, this short setup runs once:
 *   website → who uses it → may I sign in? → sign in as each type, one at a time
 *   → (Support AI) build the Q&A list now or later → done.
 * Everything found is shared by every tool, so later tools skip it.
 * No AI credits are used anywhere here.
 */

type Stage = 'welcome' | 'site' | 'reading' | 'types' | 'permission' | 'signin' | 'signed' | 'tone' | 'qa' | 'finish'
const tutorialBridge = desktop?.tutorial
const hostOf = (u: string) => { try { return new URL(/^https?:/i.test(u) ? u : 'https://' + u).hostname.replace(/^www\./, '') } catch { return u } }
const urlFor = (site: string, p: string) => { try { return new URL(p || '/', /^https?:/i.test(site) ? site : 'https://' + site).href } catch { return site } }
const ease = [0.22, 1, 0.36, 1] as const
const one = (name: string) => name.replace(/ies$/, 'y').replace(/s$/, '')
const oneType = (types: AccessType[]) => types.length === 1 && types[0].name === 'Everyone'
/** How a type reads in a sentence: "Juniors", or "your users" for a site with one kind of user. */
const people = (name: string) => (name === 'Everyone' ? 'your users' : name)
/** "a Junior", "an Admin". */
const aOne = (name: string) => { const n = one(name); return (/^[aeiou]/i.test(n) && !/^(u[bcfhjkqrstn]|uni|use|eu)/i.test(n) ? 'an ' : 'a ') + n }
/** Same site, counting its subdomains (www.monee.app and app.monee.app). */
const sameSite = (u: string, site: string) => { const a = hostOf(u), b = hostOf(site); const base = (h: string) => h.split('.').slice(-2).join('.'); return a === b || a.endsWith('.' + b) || (base(a) === base(b) && !/^(lovable|vercel|netlify|github|web|pages|firebaseapp|herokuapp|onrender|zite|fillout|wixsite|squarespace|webflow|bubbleapps|glide|softr|framer)\./.test(base(a))) }
/**
 * The site itself shows this is a kind of person: its own home page per type
 * (/parent/home, /teacher/dashboard), a sign-up page per type (/signup/teacher),
 * or buttons like "I'm a Parent" / "Sign up as a Teacher". Sections of an app
 * (/accounts/..., /budgets/...) are pages, not kinds of people.
 */
function shownBySite(name: string, pages: { path: string; elements: { text: string }[] }[]) {
  const s = one(name).toLowerCase().replace(/[^a-z0-9]/g, '')
  if (!s) return false
  const word = new RegExp(`\\b(i'?m an?|i am an?|join as an?|sign ?up as an?|continue as an?|log ?in as an?|sign ?in as an?|register as an?)\\s+${s}s?\\b`, 'i')
  const ownHome = new RegExp(`^/${s}s?/(home|dashboard|overview|portal)/?$`, 'i')
  const ownSignup = new RegExp(`^/(onboarding|signup|sign-up|register|join|get-started)/${s}s?/?$`, 'i')
  return pages.some((p) => ownHome.test(p.path) || ownSignup.test(p.path) || p.elements.some((e) => word.test(e.text)))
}

export function FirstRun({ tool }: { tool: ToolDef }) {
  const a = useAccess()
  const businessId = useStore((s) => s.business?.id)
  const sharedDone = a.businessId === businessId && a.status !== 'new'
  const wantsQa = tool.id === 'support' && !a.toolSteps.support
  const resume = a.businessId === businessId && a.status === 'new' && a.toolSteps.resume === 'signin' && a.types.length > 0
  const [stage, setStage] = useState<Stage>(resume ? 'signin' : sharedDone ? (wantsQa ? 'tone' : 'finish') : 'welcome')
  useEffect(() => { if (resume) { const t = { ...useAccess.getState().toolSteps }; delete t.resume; useAccess.getState().set({ toolSteps: t }) } }, []) // eslint-disable-line react-hooks/exhaustive-deps
  const go = (s: Stage) => setStage(s)
  const afterShared = () => go(tool.id === 'support' && !useAccess.getState().toolSteps.support ? 'tone' : 'finish')

  const steps: Stage[] = sharedDone ? ['tone', 'qa'] : ['site', 'types', 'permission', 'signin', ...(wantsQa ? ['tone' as Stage, 'qa' as Stage] : [])]
  const at = Math.max(0, steps.indexOf(stage === 'reading' ? 'site' : stage === 'signed' ? 'signin' : stage))

  const body = (
    <div className="mx-auto max-w-[680px]">
      {stage !== 'welcome' && stage !== 'finish' && steps.length > 1 && (
        <div className="mb-5 flex justify-center gap-1.5">{steps.map((s, i) => <span key={s} className={cn('h-1.5 rounded-full transition-all duration-300', i <= at ? 'w-8 bg-accent' : 'w-4 bg-line')} />)}</div>
      )}
      <AnimatePresence mode="wait">
        <motion.div key={stage} initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y: -8 }} transition={{ duration: 0.28, ease }}>
          {stage === 'welcome' && <Welcome tool={tool} onGo={() => go('site')} onSkip={() => { useAccess.getState().set({ businessId, status: 'skipped' }); afterShared() }} />}
          {stage === 'site' && <SiteStep onNext={() => go('reading')} onNoSite={() => { useAccess.getState().set({ businessId, status: 'skipped', siteUrl: '' }); afterShared() }} />}
          {stage === 'reading' && <ReadingStep onDone={() => { const a = useAccess.getState(); go(oneType(a.types) ? (a.hasLogin ? 'permission' : 'signed') : 'types') }} onBack={() => go('site')} />}
          {stage === 'types' && <TypesStep onNext={() => go(useAccess.getState().hasLogin ? 'permission' : 'signed')} onBack={() => go('site')} />}
          {stage === 'permission' && <PermissionStep onYes={() => go('signin')} onNo={afterShared} onTypes={() => go('types')} />}
          {stage === 'signin' && <SignInStepView onDone={() => go('signed')} />}
          {stage === 'signed' && <SignedStep onNext={afterShared} />}
          {stage === 'tone' && <ToneStep onNext={() => go('qa')} />}
          {stage === 'qa' && <QaStep onDone={() => go('finish')} />}
          {stage === 'finish' && <Finish tool={tool} />}
        </motion.div>
      </AnimatePresence>
    </div>
  )
  // Support AI's knowledge helps spot the user types, so make sure its assistant exists first.
  return tool.id === 'support' ? <EnsureBot>{body}</EnsureBot> : body
}

function Card({ icon, title, sub, children }: { icon?: React.ReactNode; title: string; sub?: React.ReactNode; children?: React.ReactNode }) {
  return (
    <section className="card p-8">
      {icon && <span className="mb-5 grid h-12 w-12 place-items-center rounded-2xl bg-accent/15 text-accent">{icon}</span>}
      <h2 className="text-[24px] font-semibold leading-tight tracking-[-0.02em]">{title}</h2>
      {sub && <p className="mt-2 text-[15.5px] leading-relaxed text-muted">{sub}</p>}
      {children && <div className="mt-7">{children}</div>}
    </section>
  )
}

/** 0. What's about to happen. */
function Welcome({ tool, onGo, onSkip }: { tool: ToolDef; onGo: () => void; onSkip: () => void }) {
  const items = [
    { icon: Globe, t: 'Check your website' },
    { icon: Users, t: 'Find the types of people who use it' },
    { icon: KeyRound, t: 'Sign in as each type, so your tools see what they see' },
    ...(tool.id === 'support' ? [{ icon: MessageCircle, t: 'Pick how your assistant talks' }, { icon: ListChecks, t: 'Offer to build your Q&A list' }] : []),
  ]
  return (
    <section className="card overflow-hidden p-0">
      <div className="px-8 pb-7 pt-9 text-center">
        <motion.div initial={{ scale: 0.8, opacity: 0 }} animate={{ scale: 1, opacity: 1 }} transition={{ type: 'spring', stiffness: 260, damping: 20 }} className="mx-auto w-fit"><ToolIcon id={tool.id} size={64} /></motion.div>
        <h2 className="mt-5 text-[26px] font-semibold tracking-[-0.025em]">Let’s get {tool.name} ready</h2>
        <p className="mx-auto mt-2 max-w-md text-[15.5px] text-muted">A few quick questions, about two minutes. You only do this once. Every tool you add later will already know it.</p>
      </div>
      <ul className="space-y-1 border-t border-line px-8 py-5">
        {items.map(({ icon: I, t }, i) => (
          <motion.li key={t} initial={{ opacity: 0, x: -8 }} animate={{ opacity: 1, x: 0 }} transition={{ delay: 0.15 + i * 0.07 }} className="flex items-center gap-3 py-1.5 text-[15px]">
            <span className="grid h-8 w-8 place-items-center rounded-lg bg-subtle"><I className="h-4 w-4" /></span>{t}
          </motion.li>
        ))}
      </ul>
      <div className="flex items-center justify-between border-t border-line px-8 py-5">
        <Button variant="ghost" onClick={onSkip}>Skip for now</Button>
        <Button variant="accent" size="lg" onClick={onGo}>Let’s go <ArrowRight className="h-4 w-4" /></Button>
      </div>
    </section>
  )
}

/** 1. Which website? */
function SiteStep({ onNext, onNoSite }: { onNext: () => void; onNoSite: () => void }) {
  const business = useStore((s) => s.business)
  const saved = useAccess((s) => s.siteUrl)
  const known = business?.website?.url
  const [other, setOther] = useState(!known)
  const [url, setUrl] = useState(saved && saved !== known ? saved : '')
  const siteUrl = (other ? url : known ?? '').trim()
  const next = () => {
    const a = useAccess.getState()
    // A different site means the old sign-ins don't apply.
    if (a.siteUrl && hostOf(a.siteUrl) !== hostOf(siteUrl)) { accessBridge?.forget().catch(() => {}); a.set({ types: [], publicPages: [], method: undefined }) }
    a.set({ businessId: business?.id, siteUrl })
    onNext()
  }
  return (
    <Card icon={<Globe className="h-6 w-6" />} title="Which website do your customers use?" sub="Your website or web app. I’ll look at it and work out who uses it.">
      <div className="space-y-2.5">
        {known && <OptionCard selected={!other} onClick={() => setOther(false)} icon={<Globe className="h-[18px] w-[18px]" />} sub="From your business profile">{hostOf(known)}</OptionCard>}
        <OptionCard selected={other} onClick={() => setOther(true)} icon={<Plus className="h-[18px] w-[18px]" />} sub="Type its address">{known ? 'A different website' : 'My website'}</OptionCard>
        {other && <div className="pt-1"><Input placeholder="e.g. mywebsite.com.au" value={url} onChange={(e) => setUrl(e.target.value)} onKeyDown={(e) => e.key === 'Enter' && siteUrl && next()} autoFocus /></div>}
      </div>
      {!desktop && <p className="mt-4 rounded-xl bg-subtle px-4 py-3 text-[13.5px] text-muted">Reading your website needs the AI Business Hub desktop app.</p>}
      <div className="mt-7 flex justify-between">
        <Button variant="ghost" onClick={onNoSite}>I don’t have one</Button>
        <Button variant="accent" size="lg" disabled={!siteUrl || !tutorialBridge} onClick={next}>Next <ArrowRight className="h-4 w-4" /></Button>
      </div>
    </Card>
  )
}

/** 2. Reading the site, finding how people sign in, and who uses it. */
function ReadingStep({ onDone, onBack }: { onDone: () => void; onBack: () => void }) {
  const [status, setStatus] = useState('Opening your website…')
  const [error, setError] = useState<string>()
  const run = async () => {
    setError(undefined)
    const a = useAccess.getState()
    try {
      if (!tutorialBridge) throw new Error('This needs the AI Business Hub desktop app.')
      const off = tutorialBridge.onProgress((p) => setStatus(`Reading your website… ${p.pages} page${p.pages === 1 ? '' : 's'}`))
      const r = await tutorialBridge.scan({ key: 'public', urls: [a.siteUrl], max: 12 })
      off()
      if (!r.ok) throw new Error(r.error)
      // Only this site's own pages. Sites hosted on a builder (like Lovable) may send people to the builder's own sign-in first; its pages aren't ours.
      const pages = r.result.pages.filter((p) => sameSite(p.url || a.siteUrl, a.siteUrl))
      setStatus('Finding how people sign in…')
      let method = a.method
      if (accessBridge) {
        const p = await accessBridge.probe(a.siteUrl)
        if (p.ok && p.result.found) method = { loginUrl: p.result.loginUrl, first: p.result.first, steps: p.result.steps ?? (p.result.first ? [p.result.first] : []), providers: p.result.providers }
      }
      setStatus('Working out who uses your site…')
      const info = await knownText()
      const business = useStore.getState().business
      const found = findTypes({ routes: [], pages, info, siteName: business?.name || hostOf(a.siteUrl), about: business?.website?.description || business?.about || '' })
      // Keep only types the site itself shows (its own page addresses like /parent/..., or "I'm a Parent" buttons).
      // Guesses from text alone were often wrong, and many sites have just one kind of user.
      const names = found.types.filter((t) => t.name !== 'Everyone' && shownBySite(t.name, pages))
      const types: AccessType[] = (names.length >= 2 ? names : [{ name: 'Everyone', description: '', start_path: '' }]).map((t) => {
        const old = a.types.find((o) => o.name.toLowerCase() === t.name.toLowerCase())
        return old ? { ...old, description: t.description || old.description, start_path: t.start_path || old.start_path } : { name: t.name, description: t.description, start_path: t.start_path, key: keyFor(t.name), signedIn: false, pages: [] }
      })
      useAccess.getState().set({ publicPages: pages, method, summary: found.summary, hasLogin: !!method || found.hasLogin || (r.result.pages.length > 0 && !pages.length), types })
      onDone()
    } catch (e) { setError((e as Error).message) }
  }
  useEffect(() => { run() }, []) // eslint-disable-line react-hooks/exhaustive-deps
  return (
    <section className="card grid place-items-center px-8 py-20 text-center">
      {error ? (
        <>
          <p className="text-[17px] font-semibold">That didn’t work</p>
          <p className="mt-1 max-w-md text-[14.5px] text-muted">{error}</p>
          <div className="mt-6 flex gap-2"><Button variant="secondary" onClick={onBack}>Back</Button><Button onClick={run}>Try again</Button></div>
        </>
      ) : (
        <>
          <Loader2 className="h-7 w-7 animate-spin text-accent" />
          <p className="mt-4 text-[17px] font-semibold">{status}</p>
          <p className="mt-1 text-[14.5px] text-muted">{hostOf(useAccess.getState().siteUrl)}</p>
        </>
      )}
    </section>
  )
}

/** 3. Who uses it. */
function TypesStep({ onNext, onBack }: { onNext: () => void; onBack: () => void }) {
  const types = useAccess((s) => s.types)
  const hasLogin = useAccess((s) => s.hasLogin)
  const [adding, setAdding] = useState('')
  const set = (t: AccessType[]) => useAccess.getState().set({ types: t })
  const add = () => {
    const n = adding.trim().replace(/^./, (c) => c.toUpperCase())
    if (!n || types.some((t) => t.name.toLowerCase() === n.toLowerCase())) return
    set([...types.filter((t) => t.name !== 'Everyone'), { name: n, description: '', start_path: '', key: keyFor(n), signedIn: false, pages: [] }])
    setAdding('')
  }
  const remove = (n: string) => { const rest = types.filter((t) => t.name !== n); set(rest.length ? rest : [{ name: 'Everyone', description: '', start_path: '', key: keyFor('Everyone'), signedIn: false, pages: [] }]) }
  const several = types.length > 1 || types[0]?.name !== 'Everyone'
  return (
    <Card icon={<Users className="h-6 w-6" />} title={several ? `I found ${types.length} type${types.length === 1 ? '' : 's'} of users` : 'Who uses your site?'}
      sub={several ? 'Each type sees different pages after signing in. Remove any that are wrong, or add one I missed. If everyone sees the same pages, choose “Just one type”.' : 'Most sites have just one kind of user. If different people see different pages (like customers and staff), add them here.'}>
      <div className="flex flex-wrap gap-2">
        {types.map((t, i) => (
          <motion.span key={t.name} initial={{ opacity: 0, scale: 0.9 }} animate={{ opacity: 1, scale: 1 }} transition={{ delay: i * 0.05 }} className="inline-flex items-center gap-2 rounded-full border border-line bg-surface py-1.5 pl-3.5 pr-1.5 text-[15px] font-medium" title={t.description}>
            <Users className="h-4 w-4 text-accent" />{t.name === 'Everyone' ? 'Users (just one type)' : t.name}
            <button onClick={() => remove(t.name)} className="grid h-6 w-6 place-items-center rounded-full text-muted hover:bg-subtle hover:text-ink" aria-label={`Remove ${t.name}`}><X className="h-3.5 w-3.5" /></button>
          </motion.span>
        ))}
        <span className="inline-flex items-center gap-1 rounded-full border border-dashed border-line py-1 pl-3 pr-1">
          <input value={adding} onChange={(e) => setAdding(e.target.value)} onKeyDown={(e) => e.key === 'Enter' && add()} placeholder="Add a type" className="w-28 bg-transparent text-[14px] outline-none placeholder:text-faint" />
          <button onClick={add} className="grid h-6 w-6 place-items-center rounded-full text-muted hover:bg-subtle hover:text-ink" aria-label="Add"><Plus className="h-3.5 w-3.5" /></button>
        </span>
      </div>
      {several && (
        <button onClick={() => set([{ name: 'Everyone', description: '', start_path: '', key: keyFor('Everyone'), signedIn: false, pages: [] }])} className="mt-4 text-[14px] font-medium text-accent hover:underline">
          Just one type: everyone sees the same pages
        </button>
      )}
      {!hasLogin && <p className="mt-5 rounded-xl bg-subtle px-4 py-3 text-[13.5px] text-muted">I couldn’t find a sign-in on your site, so there’s nothing to sign in to. If it does have one, you can add it later in Settings.</p>}
      <div className="mt-7 flex justify-between">
        <Button variant="ghost" onClick={onBack}>Back</Button>
        <Button variant="accent" size="lg" onClick={onNext}>Looks right <ArrowRight className="h-4 w-4" /></Button>
      </div>
    </Card>
  )
}

const STEP_WORD: Record<SignInStep, string> = { email: 'email', password: 'password', code: 'a code', pin: 'a PIN', link: 'a sign-in link sent by email' }
function methodText(m?: { first: string; steps: SignInStep[]; providers: string[] }) {
  if (!m) return ''
  const prov = m.providers.map((p) => p[0].toUpperCase() + p.slice(1))
  const steps = m.steps.length ? m.steps : m.first ? [m.first as SignInStep] : []
  if (!steps.length && prov.length) return `“Continue with ${prov.join(' or ')}”`
  const s = steps.map((x) => STEP_WORD[x]).join(', then ')
  return s ? s[0].toUpperCase() + s.slice(1) + (prov.length ? ` (or ${prov.join('/')})` : '') : ''
}

/** 4. May I sign in? */
function PermissionStep({ onYes, onNo, onTypes }: { onYes: () => void; onNo: () => void; onTypes: () => void }) {
  const types = useAccess((s) => s.types)
  const method = useAccess((s) => s.method)
  const how = methodText(method)
  const google = !!method && !method.steps.length && method.providers.includes('google')
  return (
    <Card icon={<KeyRound className="h-6 w-6" />} title={types.length > 1 ? 'Can I sign in to a test account for each?' : 'Can I sign in to a test account?'}
      sub={<>To see what {types.length > 1 ? types.map((t) => t.name).join(', ').replace(/, ([^,]*)$/, ' and $1') : 'your users'} see, I need to sign in{types.length > 1 ? ' as each one' : ''}. I’ll do it myself{types.length > 1 ? ', one at a time,' : ''} and only stop to ask you for what the site wants.{' '}
        <button onClick={onTypes} className="font-medium text-accent hover:underline">{types.length > 1 ? 'Change the types' : 'Different people see different pages?'}</button></>}>
      <div className="space-y-3">
        {how && (
          <div className="flex items-start gap-3 rounded-2xl border border-line p-4">
            <span className="grid h-9 w-9 shrink-0 place-items-center rounded-xl bg-subtle"><Mail className="h-[18px] w-[18px]" /></span>
            <div>
              <p className="text-[15px] font-semibold">Your site signs in with: {how}</p>
              <p className="mt-0.5 text-[13.5px] text-muted">{google ? 'So each test account is a Google account. I’ll ask for its email, then its password, and a code if Google sends one.' : 'If it also asks for a password, a code from your email or a PIN, I’ll ask you right then.'}</p>
            </div>
          </div>
        )}
        <div className="flex items-start gap-3 rounded-2xl border border-line p-4">
          <span className="grid h-9 w-9 shrink-0 place-items-center rounded-xl bg-subtle"><ShieldCheck className="h-[18px] w-[18px]" /></span>
          <div>
            <p className="text-[15px] font-semibold">Kept safe on this computer</p>
            <p className="mt-0.5 text-[13.5px] text-muted">Passwords and PINs are locked with this computer’s own encryption and never shown again. Codes are used once and thrown away. I only look around. If your site wants a new account to finish setting up first (pick a role, add a name), I’ll ask you the questions and fill them in. I never post or pay.</p>
          </div>
        </div>
        <p className="flex items-center gap-2 px-1 text-[13px] text-muted"><CircleHelp className="h-4 w-4" />Best to use test accounts, not real customers’ accounts.</p>
      </div>
      <div className="mt-7 flex justify-between">
        <Button variant="ghost" onClick={onNo}>Not now</Button>
        <Button variant="accent" size="lg" disabled={!accessBridge} onClick={onYes}>Yes, sign in <ArrowRight className="h-4 w-4" /></Button>
      </div>
      {!accessBridge && <p className="mt-3 text-right text-[13px] text-muted">Update the desktop app to use this.</p>}
    </Card>
  )
}

/** 5. Signing in, one type at a time. */
function SignInStepView({ onDone }: { onDone: () => void }) {
  const types = useAccess((s) => s.types)
  const todo = types.filter((t) => !t.signedIn && !t.skipped)
  const cur = todo[0]
  useEffect(() => { if (!cur) onDone() }, [cur]) // eslint-disable-line react-hooks/exhaustive-deps
  if (!cur) return null
  const n = types.indexOf(cur) + 1
  return (
    <div>
      <div className="mb-4 flex flex-wrap justify-center gap-2">
        {types.map((t) => (
          <span key={t.name} className={cn('inline-flex items-center gap-1.5 rounded-full border px-3 py-1 text-[13px] font-medium transition-colors', t.signedIn ? 'border-good/40 bg-good/10 text-good' : t === cur ? 'border-ink text-ink' : 'border-line text-muted', t.skipped && 'line-through opacity-60')}>
            {t.signedIn ? <Check className="h-3.5 w-3.5" /> : t === cur ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Users className="h-3.5 w-3.5" />}{t.name}
          </span>
        ))}
      </div>
      <OneSignIn key={cur.name} t={cur} n={n} of={types.length} />
    </div>
  )
}

function OneSignIn({ t, n, of }: { t: AccessType; n: number; of: number }) {
  const siteUrl = useAccess((s) => s.siteUrl)
  const method = useAccess((s) => s.method)
  const [res, setRes] = useState<AccessResult>()
  const [busy, setBusy] = useState('Starting…')
  const [value, setValue] = useState('')
  const [err, setErr] = useState<string>()
  const started = useRef(false)
  const lastEmail = useRef('')
  const typedEmail = useRef('')
  const extraTries = useRef(0)
  const [setup, setSetup] = useState('')
  const label = t.name === 'Everyone' ? 'your test account' : aOne(t.name)

  const handle = async (r: { ok: true; result: AccessResult } | { ok: false; error: string }) => {
    if (!r.ok) { setErr(r.error); setBusy(''); return }
    const out = r.result
    if (out.state === 'need' && out.need) {
      const m = useAccess.getState().method
      if (m && !m.steps.includes(out.need)) useAccess.getState().set({ method: { ...m, steps: [...m.steps, out.need] } })
    }
    if (out.state === 'done') return read(out.url)
    setRes(out); if (!out.same) setValue(''); setBusy('')
  }
  const start = async () => {
    if (!accessBridge) return
    setErr(undefined); setRes(undefined); setBusy(t.name === 'Everyone' ? 'Opening the sign-in…' : `Opening the sign-in for ${t.name}…`)
    handle(await accessBridge.start({ key: t.key, url: siteUrl, loginUrl: method?.loginUrl, provider: method?.providers[0], checkUrl: t.start_path ? urlFor(siteUrl, t.start_path) : undefined, typeName: t.name }))
  }
  // Wrong email? Go back to the start, with the email they typed ready to fix.
  const goBack = async () => {
    if (!accessBridge?.back) return
    setErr(undefined); setRes(undefined); setBusy('Going back to the email…')
    const typed = typedEmail.current
    lastEmail.current = ''
    useAccess.getState().setType(t.name, { email: undefined })
    await handle(await accessBridge.back({ key: t.key, url: siteUrl, loginUrl: method?.loginUrl, provider: method?.providers[0], typeName: t.name }))
    setValue(typed)
  }
  // The site's own setup questions for a new account (pick a role, name, terms).
  const sendSetup = async (answers: SetupAnswer[]) => {
    if (!accessBridge?.setup) return
    setErr(undefined); setBusy('Filling in your site’s setup…')
    handle(await accessBridge.setup({ key: t.key, answers }))
  }
  const send = async () => {
    if (!accessBridge || !res?.need || !value.trim()) return
    const kind = res.need
    setErr(undefined); setBusy(kind === 'code' ? 'Checking the code…' : kind === 'link' ? 'Opening the link…' : 'Signing in…')
    if (kind === 'email') useAccess.getState().setType(t.name, { email: maskEmail(value) || undefined })
    const force = kind === 'email' && !!res?.same && lastEmail.current === value.trim().toLowerCase()
    if (kind === 'email') { lastEmail.current = value.trim().toLowerCase(); typedEmail.current = value.trim() }
    const r = await accessBridge.answer({ key: t.key, kind, value, force })
    handle(r)
  }
  const manual = async () => {
    if (!accessBridge) return
    setBusy('Waiting for you to finish in the window…')
    handle(await accessBridge.manual({ key: t.key }))
  }
  // Signed in: read every page this type can see (menus, tabs and the site's own page list).
  const read = async (landed?: string) => {
    setBusy(`Signed in. Looking at every page ${people(t.name)} see…`)
    try {
      const r = await readType(t, landed, (n, title) => setBusy(`Looking at every page ${people(t.name)} see… ${n} · ${title}`))
      if (r.found) toast.success(`Signed in${t.name === 'Everyone' ? '' : ` as ${aOne(t.name)}`}, read ${r.found} page${r.found === 1 ? '' : 's'}`)
      else if (r.setup && /\/pin\b|verify|otp|2fa|mfa|code/i.test(r.setup) && extraTries.current < 2 && accessBridge) {
        // The site wants one more thing before it lets this user in (like a PIN): go back and ask for it.
        extraTries.current++
        setBusy('The site wants one more thing…')
        handle(await accessBridge.start({ key: t.key, url: siteUrl, loginUrl: method?.loginUrl, checkUrl: urlFor(siteUrl, r.setup), typeName: t.name }))
        return
      }
      else if (r.setup) { setSetup(r.setup); setBusy(''); return }
      else { setErr(`I signed in, but couldn’t see any pages${t.name === 'Everyone' ? '' : ` for ${t.name}`} past the sign-in. It may not have really signed in. Try again, or finish it in the window.`); setRes({ state: 'manual', message: '' }); setBusy(''); useAccess.getState().setType(t.name, { signedIn: false }); return }
    } catch (e) { setErr((e as Error).message); setBusy('') }
  }
  useEffect(() => { if (!started.current) { started.current = true; start() } }, []) // eslint-disable-line react-hooks/exhaustive-deps
  const skip = () => { accessBridge?.cancel(t.key).catch(() => {}); useAccess.getState().setType(t.name, { skipped: true }) }

  const otherAccount = async () => {
    await accessBridge?.forget(t.key).catch(() => {})
    useAccess.getState().setType(t.name, { setupPath: undefined, email: undefined, pages: [], signedIn: false })
    setSetup(''); lastEmail.current = ''
    start()
  }
  if (setup && !busy) return (
    <Card icon={<TriangleAlert className="h-6 w-6" />} title={`This ${one(t.name)} account isn’t finished yet`}
      sub={<>I signed in{t.email ? <> as <b>{t.email}</b></> : null}, but your site sent it to <b>{setup}</b>. That usually means the account hasn’t picked its type or finished signing up, so it can’t see any {t.name} pages yet.</>}>
      {of > 1 && <p className="-mt-3 mb-5 text-[13px] font-medium text-muted">{t.name} · {n} of {of}</p>}
      <div className="rounded-2xl border border-line p-4 text-[14px] leading-relaxed text-muted">
        Use an account that’s fully set up as a <b className="text-ink">{one(t.name)}</b>. Each type of user needs its own account. Or finish this one’s sign-up on your site, then press <b className="text-ink">Check again</b>.
      </div>
      <div className="mt-7 flex items-center justify-between">
        <Button variant="ghost" onClick={() => { useAccess.getState().setType(t.name, { skipped: true }) }}>{t.name === 'Everyone' ? 'Skip for now' : `Skip ${t.name}`}</Button>
        <div className="flex gap-2">
          <Button variant="secondary" onClick={() => { setSetup(''); read() }}>Check again</Button>
          <Button variant="accent" onClick={otherAccount}>Use a different account</Button>
        </div>
      </div>
    </Card>
  )
  if (res?.state === 'setup' && !busy) return <SiteSetupCard t={t} n={n} of={of} res={res} onSend={sendSetup} onManual={manual} onSkip={skip} />
  const need = res?.state === 'need' ? res.need : undefined
  // Also when the email was saved last time (it may be the wrong one).
  const canBack = !!accessBridge?.back && (need === 'password' || need === 'code' || need === 'pin' || need === 'link') && (!!typedEmail.current || !!t.email || (method?.steps ?? []).includes('email'))
  const title = busy ? `Signing in as ${label}` : need === 'email' ? `How does ${label} sign in?` : need === 'link' ? `Paste the sign-in link for ${label}` : need === 'password' ? `What’s the password for ${label}?` : need === 'code' ? `Type the code for ${label}` : need === 'pin' ? (res?.creating ? `Choose a PIN for ${label}` : `What’s the PIN for ${label}?`) : res?.state === 'manual' ? 'I need a hand with this one' : `Signing in as ${label}`
  const sub = busy ? undefined : need === 'email' ? `Type its email (or username or phone number, if that’s what your site uses). Use a test account${t.name === 'Everyone' ? '' : ` for ${one(t.name)}`}.` : need === 'link' ? `Your site signs in with a link sent by email${t.email ? ` to ${t.email}` : ''}. Open that email, right-click the sign-in button, choose Copy link, and paste it here.` : need === 'code' ? `The site sent a code${t.email ? ` for ${t.email}` : ''} (by email, text message or an authenticator app). Type it here.` : need === 'password' ? 'The site is asking for a password. I’ll keep it locked on this computer.' : need === 'pin' ? (res?.creating ? 'The site wants this account to make a PIN. Pick one, and I’ll type it in (twice if it asks) and keep it locked on this computer.' : 'The site is asking for this account’s PIN. I’ll keep it locked on this computer, so you won’t be asked again.') : res?.message
  return (
    <Card icon={need === 'code' ? <Mail className="h-6 w-6" /> : need ? <Lock className="h-6 w-6" /> : <KeyRound className="h-6 w-6" />} title={title} sub={sub}>
      {of > 1 && <p className="-mt-3 mb-5 text-[13px] font-medium text-muted">{t.name} · {n} of {of}</p>}
      {busy ? (
        <p className="flex items-center gap-2.5 rounded-xl bg-subtle px-4 py-3.5 text-[14.5px]"><Loader2 className="h-4 w-4 animate-spin text-accent" />{busy}</p>
      ) : need ? (
        <form noValidate onSubmit={(e) => { e.preventDefault(); send() }}>
          <Input large autoFocus key={need}
            type={need === 'password' || need === 'pin' ? 'password' : 'text'}
            inputMode={need === 'code' || need === 'pin' ? 'numeric' : undefined}
            autoComplete={need === 'code' ? 'one-time-code' : 'off'}
            placeholder={need === 'email' ? (t.name === 'Everyone' ? 'test@example.com' : `${one(t.name).toLowerCase().replace(/\s+/g, '')}@example.com`) : need === 'link' ? 'https://…' : need === 'code' ? (res?.boxes && res.boxes > 1 ? '•'.repeat(res.boxes) : 'Code') : need === 'pin' ? 'PIN' : 'Password'}
            value={value} onChange={(e) => setValue(e.target.value)} error={res?.error} />
          {res?.error && <p className="mt-2 text-[13.5px] text-bad">{res.error}</p>}
          <div className="mt-6 flex items-center justify-between">
            <div className="flex gap-1">
              {canBack && <Button type="button" variant="ghost" onClick={goBack}>Back: change email</Button>}
              <Button type="button" variant="ghost" onClick={skip}>{t.name === 'Everyone' ? 'Skip for now' : `Skip ${t.name}`}</Button>
            </div>
            <Button type="submit" variant="accent" size="lg" disabled={!value.trim()}>Next <ArrowRight className="h-4 w-4" /></Button>
          </div>
        </form>
      ) : (
        <div>
          {err && <p className="mb-4 rounded-xl bg-bad/10 px-4 py-3 text-[14px] text-bad">{err}</p>}
          <div className="flex items-center justify-between">
            <Button variant="ghost" onClick={skip}>{t.name === 'Everyone' ? 'Skip for now' : `Skip ${t.name}`}</Button>
            <div className="flex gap-2">
              <Button variant="secondary" onClick={start}>Start again</Button>
              {res?.state === 'manual' && <Button variant="accent" onClick={manual}>Open the window</Button>}
            </div>
          </div>
        </div>
      )}
    </Card>
  )
}
/** The site's own "finish setting up" screen, as simple questions. */
function SiteSetupCard({ t, n, of, res, onSend, onManual, onSkip }: { t: AccessType; n: number; of: number; res: AccessResult; onSend: (a: SetupAnswer[]) => void; onManual: () => void; onSkip: () => void }) {
  const fields = (res.fields ?? []).filter((f) => !f.done)
  const start = () => Object.fromEntries(fields.map((f) => [f.id, f.kind === 'checkbox' ? !!f.checked : f.kind === 'choice' || f.kind === 'select' ? (f.value || f.guess || '') : (f.value || '')])) as Record<string, string | boolean>
  const [vals, setVals] = useState<Record<string, string | boolean>>(start)
  useEffect(() => { setVals(start()) }, [res]) // eslint-disable-line react-hooks/exhaustive-deps
  const setV = (id: string, v: string | boolean) => setVals((x) => ({ ...x, [id]: v }))
  const missing = fields.filter((f) => f.required && f.kind !== 'checkbox' && !vals[f.id])
  const send = () => onSend(fields.map((f): SetupAnswer => (f.kind === 'choice' ? { id: f.id, label: f.label, kind: f.kind, option: String(vals[f.id] || '') || undefined } : { id: f.id, label: f.label, kind: f.kind, value: vals[f.id] })).filter((a) => a.option !== undefined || (a.value !== undefined && a.value !== '') || a.kind === 'checkbox'))
  const inputType = (f: SetupField) => (f.kind === 'textarea' || f.kind === 'text' ? 'text' : f.kind)
  return (
    <Card icon={<ListChecks className="h-6 w-6" />} title={`Your site wants this ${one(t.name).toLowerCase()} account to finish setting up`}
      sub={<>It’s asking{res.heading ? <> “<b>{res.heading}</b>”</> : ' a few questions'}. Answer for the test account and I’ll fill it in. Nothing here is saved.</>}>
      {of > 1 && <p className="-mt-3 mb-5 text-[13px] font-medium text-muted">{t.name} · {n} of {of}</p>}
      {res.intro && <p className="-mt-2 mb-4 text-[13.5px] text-muted">{res.intro}</p>}
      <form onSubmit={(e) => { e.preventDefault(); send() }} className="space-y-4">
        {fields.map((f) => (
          <div key={f.id}>
            {f.kind === 'checkbox' ? (
              <label className="flex cursor-pointer items-start gap-3 rounded-xl border border-line p-3.5 text-[14.5px]">
                <input type="checkbox" className="mt-0.5 h-4 w-4" checked={!!vals[f.id]} onChange={(e) => setV(f.id, e.target.checked)} />
                <span>{f.label}</span>
              </label>
            ) : (
              <>
                <p className="mb-1.5 text-[14px] font-medium">{f.label || 'Answer'}{f.required && <span className="text-bad"> *</span>}</p>
                {f.kind === 'choice' || f.kind === 'select' ? (
                  <div className="flex flex-wrap gap-2">
                    {(f.options ?? []).map((o) => (
                      <button type="button" key={o} onClick={() => setV(f.id, o)} className={cn('rounded-full border px-3.5 py-1.5 text-[14px] transition-colors', vals[f.id] === o ? 'border-accent bg-accent text-accent-ink' : 'border-line hover:bg-subtle')}>{o}</button>
                    ))}
                  </div>
                ) : (
                  <Input type={inputType(f)} placeholder={f.placeholder || ''} value={String(vals[f.id] ?? '')} onChange={(e) => setV(f.id, e.target.value)} />
                )}
                {f.guess && vals[f.id] === f.guess && <p className="mt-1 text-[12.5px] text-muted">I picked this because you’re signing in as {t.name}.</p>}
              </>
            )}
          </div>
        ))}
        {res.error && <p className="rounded-xl bg-bad/10 px-4 py-3 text-[14px] text-bad">{res.error}</p>}
        <div className="flex items-center justify-between pt-3">
          <div className="flex gap-1">
            <Button type="button" variant="ghost" onClick={onSkip}>{t.name === 'Everyone' ? 'Skip for now' : `Skip ${t.name}`}</Button>
            <Button type="button" variant="ghost" onClick={onManual}>I’ll do it in the window</Button>
          </div>
          <Button type="submit" variant="accent" size="lg" disabled={missing.length > 0}>Next <ArrowRight className="h-4 w-4" /></Button>
        </div>
      </form>
    </Card>
  )
}
const maskEmail = (e: string) => { const [u, d] = e.trim().toLowerCase().split('@'); return d ? (u.length <= 2 ? u[0] + '•' : u.slice(0, 2) + '•••') + '@' + d : '' }

/** 6. All signed in. */
function SignedStep({ onNext }: { onNext: () => void }) {
  const types = useAccess((s) => s.types)
  const pub = useAccess((s) => s.publicPages.length)
  const [busy, setBusy] = useState(true)
  useEffect(() => {
    tellTools().catch(() => 0).finally(() => setBusy(false))
  }, [])
  const signed = types.filter((t) => t.signedIn)
  return (
    <Card icon={<Check className="h-6 w-6" />} title={signed.length ? (signed.length === types.length ? 'Thanks! I’ve signed in to all your users' : `Thanks! I’ve signed in to ${signed.length} of ${types.length}`) : 'All set'}
      sub={signed.length ? 'I’ve looked at what each one sees. All your tools share this, so you won’t be asked again.' : `I read ${pub} public page${pub === 1 ? '' : 's'} of your site. All your tools share this.`}>
      {signed.length > 0 && (
        <div className="space-y-2">
          {types.map((t) => (
            <div key={t.name} className="flex items-center gap-3 rounded-xl border border-line px-4 py-3">
              <span className={cn('grid h-8 w-8 place-items-center rounded-lg', t.signedIn ? 'bg-good/15 text-good' : 'bg-subtle text-muted')}>{t.signedIn ? <Check className="h-4 w-4" /> : <X className="h-4 w-4" />}</span>
              <span className="flex-1 text-[15px] font-medium">{t.name}</span>
              <span className="text-[13px] text-muted">{t.signedIn ? `${t.pages.length} page${t.pages.length === 1 ? '' : 's'} read` : t.setupPath ? 'Account not finished' : 'Skipped'}</span>
            </div>
          ))}
        </div>
      )}
      {types.some((t) => t.setupPath) && (
        <p className="mt-4 flex items-start gap-2.5 rounded-xl bg-subtle px-4 py-3 text-[13.5px] text-muted"><TriangleAlert className="mt-0.5 h-4 w-4 shrink-0 text-accent" />
          <span>{types.filter((t) => t.setupPath).map((t) => t.name).join(' and ')}: your site sent the test account to a setup page ({types.find((t) => t.setupPath)!.setupPath}), so it isn’t finished yet. Finish signing it up on your site, then press <b>Read pages again</b> in Settings → Business → Website sign-ins.</span></p>
      )}
      <div className="mt-7 flex items-center justify-end gap-3">
        {busy && <span className="flex items-center gap-2 text-[13px] text-muted"><Loader2 className="h-3.5 w-3.5 animate-spin" />Sharing with your tools…</span>}
        <Button variant="accent" size="lg" disabled={busy} onClick={onNext}>Next <ArrowRight className="h-4 w-4" /></Button>
      </div>
    </Card>
  )
}

/** 7. Support AI only: how it talks. */
const GENERIC = {
  q: 'How do I change my password?',
  simple: 'Easy! Go to Profile, then Settings, and tap Change password. 👍',
  friendly: 'You can change it in your Profile. Tap Settings, then Change password, type your new one twice and press Save.',
  detailed: 'To change your password, open your Profile from the menu and tap Settings. Choose Change password, type your current password, then your new one twice. It needs at least 8 characters. Press Save, and you’ll stay signed in on this device…',
}
const TONES = [
  { v: 'simple', label: 'Happy and simple', sub: 'Short and friendly. One or two sentences.', ex: 'Kids Coins are Junior Jobs’ fun extra currency! You earn them for jobs and swap them for gift cards. 🎉' },
  { v: 'friendly', label: 'Clear and friendly', sub: 'A few sentences, with the steps if needed.', ex: 'Kids Coins are an extra currency on Junior Jobs, separate from your real money. You earn them by finishing jobs and challenges, and you can spend them on gift cards in Rewards.' },
  { v: 'detailed', label: 'Detailed', sub: 'Full answers with every step and detail.', ex: 'Kids Coins are Junior Jobs’ reward currency. They’re separate from the money you earn. You get them for finishing jobs, challenges and courses, and you can see your balance in Rewards → Kids Coins. To spend them, open Rewards → Claim Rewards and pick a gift card…' },
] as const
function ToneStep({ onNext }: { onNext: () => void }) {
  const [tone, setTone] = useState<string>(useAccess.getState().toolSteps['support-tone'] || 'simple')
  const [busy, setBusy] = useState(false)
  const pick = TONES.find((t) => t.v === tone)!
  const jj = isJuniorJobs(useStore.getState().business?.name, useStore.getState().business?.website?.url)
  const example = jj ? pick.ex : GENERIC[pick.v]
  const next = async () => {
    setBusy(true)
    useAccess.getState().set({ toolSteps: { ...useAccess.getState().toolSteps, 'support-tone': tone } })
    await supportApi('owner.update', { patch: { tone } }).catch(() => {})
    setBusy(false)
    onNext()
  }
  return (
    <EnsureBot>
      <Card icon={<MessageCircle className="h-6 w-6" />} title="How should your assistant talk?" sub="It answers your customers in this style, and writes your Q&A list this way too. You can change it later.">
        <div className="space-y-2.5">
          {TONES.map((t) => <OptionCard key={t.v} selected={tone === t.v} onClick={() => setTone(t.v)} sub={t.sub}>{t.label}{t.v === 'simple' ? ' (recommended)' : ''}</OptionCard>)}
        </div>
        <div className="mt-5 rounded-2xl bg-subtle p-4">
          <p className="text-[12.5px] font-medium text-muted">Example: “{jj ? 'What are Kids Coins?' : GENERIC.q}”</p>
          <AnimatePresence mode="wait">
            <motion.p key={tone} initial={{ opacity: 0, y: 4 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0 }} transition={{ duration: 0.18 }} className="mt-2 w-fit max-w-[90%] rounded-2xl rounded-bl-md bg-surface px-4 py-2.5 text-[14.5px] shadow-card">{example}</motion.p>
          </AnimatePresence>
        </div>
        <div className="mt-7 flex justify-end">
          <Button variant="accent" size="lg" loading={busy} onClick={next}>Next <ArrowRight className="h-4 w-4" /></Button>
        </div>
      </Card>
    </EnsureBot>
  )
}

/** 8. Support AI only: build the Q&A list now, or later. */
function QaStep({ onDone }: { onDone: () => void }) {
  const [busy, setBusy] = useState(false)
  const [count, setCount] = useState('100')
  const nav = useNavigate()
  const mark = (v: string) => { const a = useAccess.getState(); a.set({ status: a.status === 'new' ? 'done' : a.status, toolSteps: { ...a.toolSteps, support: v } }) }
  const now = async () => {
    setBusy(true)
    try {
      await tellTools().catch(() => 0)
      const r = await supportApi<{ added: number; variants?: number; total?: number }>('owner.qa_generate', { count: Number(count) })
      mark('qa-done')
      if (r.added) qaToast(r, Number(count)); else toast.success('Your Q&A list is ready.')
      nav('/tools/support/learned')
    } catch (e) { toast.error((e as Error).message); setBusy(false) }
  }
  const later = () => { mark('qa-skipped'); onDone() }
  return (
    <EnsureBot>
      <Card icon={<ListChecks className="h-6 w-6" />} title="Want me to build your Q&A list now?"
        sub="I’ll write the questions your customers are likely to ask, with an answer for each, from your website, your documents and what I just saw, written in the tone you picked.">
        <div className="mb-5 flex items-center justify-between gap-4">
          <span className="text-[15px] font-medium">How many?</span>
          <Segmented id="qa-count" value={count} onChange={setCount} options={['50', '100', '200', '300'].map((v) => ({ value: v, label: v }))} />
        </div>
        <div className="space-y-2.5 rounded-2xl border border-line p-5 text-[14.5px]">
          <p className="flex items-start gap-3"><Sparkles className="mt-0.5 h-4 w-4 shrink-0 text-accent" />Your assistant answers these straight away, for free.</p>
          <p className="flex items-start gap-3"><Check className="mt-0.5 h-4 w-4 shrink-0 text-accent" />You go through them and tap <b>Good</b>, <b>Needs work</b> or <b>Edit</b>.</p>
          <p className="flex items-start gap-3"><CircleHelp className="mt-0.5 h-4 w-4 shrink-0 text-accent" />Uses no AI credits. You can also do it later from the Q&A list.</p>
        </div>
        <div className="mt-7 flex justify-between">
          <Button variant="ghost" disabled={busy} onClick={later}>Skip, I’ll do it later</Button>
          <Button variant="accent" size="lg" loading={busy} onClick={now}>Do it now</Button>
        </div>
      </Card>
    </EnsureBot>
  )
}

/** 8. Done. */
function Finish({ tool }: { tool: ToolDef }) {
  const businessId = useStore((s) => s.business?.id)
  // Marks the shared setup as finished for this business, so the tool's pages show.
  useEffect(() => {
    const a = useAccess.getState()
    a.set({ businessId, status: a.status === 'new' ? 'done' : a.status, toolSteps: { ...a.toolSteps, [tool.id]: a.toolSteps[tool.id] || 'done' } })
  }, []) // eslint-disable-line react-hooks/exhaustive-deps
  return (
    <Card icon={<Sparkles className="h-6 w-6" />} title={`${tool.name} is ready`}>
      <Badge tone="good"><Check className="h-3 w-3" /> Set up</Badge>
    </Card>
  )
}
