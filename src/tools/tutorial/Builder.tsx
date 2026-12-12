import { useDeferredValue, useEffect, useMemo, useState } from 'react'
import { AnimatePresence, motion } from 'framer-motion'
import { ArrowLeft, Check, FolderOpen, Globe, KeyRound, Loader2, LogIn, Plus, Sparkles, Users, X } from 'lucide-react'
import { Button } from '@/components/ui/Button'
import { Input, Textarea } from '@/components/ui/Input'
import { Badge, OptionCard } from '@/components/ui/Controls'
import { toast } from '@/components/ui/Toast'
import { businessKnowledge, useStore } from '@/lib/store'
import { cn } from '@/lib/cn'
import type { ScannedPage } from '@/lib/system'
import { useSupport } from '@/tools/support/api'
import { accessBridge, accessReady, useAccess } from '@/lib/access'
import { readAllAgain } from '@/onboarding/readPages'
import { managerOn, useManagers } from '@/lib/managers'
import { reportOf } from './manager'
import { fixUntilGood } from './tourOps'
import { findTypes, fitSteps, SECONDS_PER_STEP, type Depth, type WritePage } from './autowrite'
import { NOT_A_TOUR_PAGE, commonTitles, isJunkView, nameFromPath, pageName, typeOfRoute } from './pages'
import { api, bridge, hostOf, refreshTutorials, setTutorialList, sessionKey, START_LABEL, urlFor, useTa, type Draft, type StartWhen, type Tutorial, type UserType } from './api'

/*
 * Building a tutorial, in a few simple steps:
 *  1. pick the website (and, if they like, its files and a note)
 *  2. we read it and spot the types of users (built in, no AI credits)
 *  3. one tutorial each, or one for everyone?
 *  4. sign in as each type, so we can see their pages (free)
 *  5. tick the pages and when it starts
 *  6. our own writer builds the steps (no AI credits), then the owner edits them
 */

const EVERYONE = 'Everyone'
const blankType = (name: string, description = '', start_path = ''): UserType => ({ name, description, start_path, email: '', password: '', signedIn: false, pages: [] })

export function Builder({ onDone }: { onDone: (id?: string) => void }) {
  const draft = useTa((s) => s.draft)!
  const set = (p: Partial<Draft>) => useTa.getState().set({ draft: { ...useTa.getState().draft!, ...p } })
  const cancel = () => { useTa.getState().set({ draft: undefined }); onDone() }
  const steps: Draft['stage'][] = ['site', 'types', 'logins', 'pages']
  const at = Math.max(0, steps.indexOf(draft.stage === 'reading' ? 'site' : draft.stage === 'writing' ? 'pages' : draft.stage))
  return (
    <div className="mx-auto max-w-[760px]">
      <div className="mb-6 flex items-center gap-3">
        <button onClick={cancel} className="-ml-2 inline-flex items-center gap-1.5 rounded-lg px-2 py-1.5 text-[14px] font-medium text-muted hover:bg-subtle hover:text-ink"><ArrowLeft className="h-4 w-4" /> All tutorials</button>
        <div className="ml-auto flex items-center gap-1.5">
          {steps.map((s, i) => <span key={s} className={cn('h-1.5 rounded-full transition-all', i <= at ? 'w-8 bg-accent' : 'w-4 bg-line')} />)}
        </div>
      </div>
      <AnimatePresence mode="wait">
        <motion.div key={draft.stage} initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y: -6 }} transition={{ duration: 0.22 }}>
          {draft.stage === 'site' && <SiteStep draft={draft} set={set} />}
          {draft.stage === 'reading' && <ReadingStep draft={draft} set={set} />}
          {draft.stage === 'types' && <TypesStep draft={draft} set={set} />}
          {draft.stage === 'logins' && <LoginsStep draft={draft} set={set} />}
          {draft.stage === 'pages' && <PagesStep draft={draft} set={set} />}
          {draft.stage === 'writing' && <WritingStep draft={draft} set={set} onDone={onDone} />}
        </motion.div>
      </AnimatePresence>
    </div>
  )
}

type StepProps = { draft: Draft; set: (p: Partial<Draft>) => void }

function Q({ title, sub, children }: { title: string; sub?: string; children: React.ReactNode }) {
  return (
    <section className="card p-7">
      <h2 className="text-[22px] font-semibold tracking-[-0.02em]">{title}</h2>
      {sub && <p className="mt-1.5 text-[15px] text-muted">{sub}</p>}
      <div className="mt-6">{children}</div>
    </section>
  )
}

/** 1. Which website? */
function SiteStep({ draft, set }: StepProps) {
  const business = useStore((s) => s.business)
  const supportKnows = !!useSupport((s) => s.secret)
  const known = business?.website?.url
  const [other, setOther] = useState(!known || (!!draft.siteUrl && hostOf(draft.siteUrl) !== hostOf(known)))
  const [url, setUrl] = useState(other ? draft.siteUrl : '')
  const [reading, setReading] = useState(false)
  const pickFolder = async () => {
    if (!bridge) return
    setReading(true)
    try {
      const r = await bridge.readFolder()
      if (!r.ok) throw new Error(r.error)
      if (r.result.canceled) return
      if (!r.result.files) { toast.error('No website files found in that folder'); return }
      set({ files: { folder: r.result.folder!, files: r.result.files!, routes: r.result.routes ?? [], summary: r.result.summary ?? '' } })
      toast.success(`Read ${r.result.files} files`)
    } catch (e) { toast.error((e as Error).message) } finally { setReading(false) }
  }
  const siteUrl = other ? url.trim() : known ?? ''
  const next = () => set({ siteUrl, known: !other, stage: 'reading' })
  return (
    <Q title="Which website is the tutorial for?" sub="Pick your website or web app. I’ll read it and ask you a few quick questions.">
      <div className="space-y-2.5">
        {known && (
          <OptionCard selected={!other} onClick={() => setOther(false)} icon={<Globe className="h-[18px] w-[18px]" />} sub={supportKnows ? 'Already known from your business profile and Support AI' : 'Already known from your business profile'}>
            {business?.name} · {hostOf(known)}
          </OptionCard>
        )}
        <OptionCard selected={other} onClick={() => setOther(true)} icon={<Plus className="h-[18px] w-[18px]" />} sub="Type its address">A different website</OptionCard>
        {other && <div className="pt-1"><Input placeholder="e.g. mywebsite.com.au" value={url} onChange={(e) => setUrl(e.target.value)} autoFocus /></div>}
      </div>

      <div className="mt-7 grid gap-5">
        <div>
          <span className="label mb-1.5 block">Your website’s files (optional)</span>
          <div className="flex items-center gap-3 rounded-xl border border-line p-3.5">
            <FolderOpen className="h-5 w-5 shrink-0 text-accent" />
            <p className="flex-1 text-[13.5px] text-muted">
              {draft.files ? <><span className="font-medium text-ink">Read {draft.files.files} files from “{draft.files.folder}”</span>, with {draft.files.routes.length} pages.</> : 'If you have your site’s code, choose its folder. It helps me see the pages behind your login. Nothing is uploaded except the page names and button words.'}
            </p>
            {bridge ? (
              <div className="flex gap-1.5">
                {draft.files && <Button size="sm" variant="ghost" onClick={() => set({ files: undefined })}>Remove</Button>}
                <Button size="sm" variant="secondary" loading={reading} onClick={pickFolder}>{draft.files ? 'Change' : 'Choose folder'}</Button>
              </div>
            ) : <Badge>Desktop app only</Badge>}
          </div>
        </div>
        <div>
          <Textarea label="What are your main pages for? (optional)" rows={3} placeholder={'One per line, e.g.\nJobs: find jobs near you and apply in two taps\nMoney: see what you’ve earned'} value={draft.prompt} onChange={(e) => set({ prompt: e.target.value })} />
          <p className="mt-1.5 text-[12.5px] text-muted">I’ll use your words in the tutorial. I already know what’s in your business profile{supportKnows ? ' and Support AI' : ''}.</p>
        </div>
      </div>
      <div className="mt-7 flex justify-end">
        <Button variant="accent" size="lg" disabled={!siteUrl} onClick={next}>Next</Button>
      </div>
    </Q>
  )
}

/** Everything we already know about the site, as text: the owner's note, Support AI's knowledge, the Hub's business profile. */
async function loadInfo(draft: Draft) {
  const parts: string[] = []
  if (draft.prompt.trim()) parts.push(draft.prompt.split('\n').map((l) => (l.includes(':') && !/^[-*]/.test(l.trim()) ? '- ' + l.trim() : l)).join('\n'))
  const business = useStore.getState().business
  const supportSecret = useSupport.getState().secret
  if (draft.known && supportSecret) {
    try { const r = await api<{ text: string }>('owner.known', { support_secret: supportSecret }); if (r.text) parts.push(r.text) } catch { /* fine without it */ }
  }
  if (draft.known && business) parts.push(businessKnowledge(business))
  return parts.join('\n\n')
}
const siteNameOf = (draft: Draft) => (draft.known ? useStore.getState().business?.name : '') || hostOf(draft.siteUrl).split('.')[0].replace(/^./, (c) => c.toUpperCase())

/** 2. Reading the site, then spotting the user types (built in, no AI credits). */
function ReadingStep({ draft, set }: StepProps) {
  const [status, setStatus] = useState('Opening your website…')
  const [error, setError] = useState<string>()
  const run = async () => {
    setError(undefined)
    try {
      let shared = accessReady() ? useAccess.getState() : undefined
      // Pages read by an older version (no page addresses, or empty loading screens): read them again first, by itself.
      if (shared && accessBridge?.read && staleRead(shared.types)) {
        setStatus('Reading the pages inside your app…')
        reReadOnce = true
        await readAllAgain((m) => setStatus(m))
        shared = useAccess.getState()
      }
      let pages: ScannedPage[] = draft.publicPages.length ? draft.publicPages : shared?.publicPages ?? []
      if (bridge && !pages.length) {
        setStatus('Reading your website…')
        const off = bridge.onProgress((p) => setStatus(`Reading your website… ${p.pages} page${p.pages === 1 ? '' : 's'}`))
        const r = await bridge.scan({ key: 'public', urls: [draft.siteUrl], max: 12 })
        off()
        if (!r.ok) throw new Error(r.error)
        pages = r.result.pages
        set({ publicPages: pages })
      }
      setStatus('Working out who uses your site…')
      const saved = useTa.getState().types
      const info = await loadInfo(draft)
      const business = useStore.getState().business
      const found = findTypes({ routes: draft.files?.routes ?? [], pages, info, siteName: siteNameOf(draft), about: draft.known ? business?.website?.description || business?.about || '' : '' })
      const out = { summary: found.summary, has_login: found.hasLogin, user_types: found.types, pages: found.pages }
      if (shared) {
        // Already set up once for all tools: use those user types and sign-ins, and skip straight to the pages.
        const types: UserType[] = shared.types.map((t) => {
          const f = out.user_types.find((x) => x.name.toLowerCase() === t.name.toLowerCase())
          return { name: t.name, description: t.description || f?.description || '', start_path: t.start_path || f?.start_path || '', email: '', password: '', signedIn: t.signedIn, pages: t.pages, scannedAt: t.scannedAt, setupPath: t.setupPath, routes: routesOf(t, shared) }
        })
        const suggested: Draft['suggested'] = {}
        for (const p of out.pages) { const t = types.find((x) => x.name.toLowerCase() === p.user_type.toLowerCase()); if (t) (suggested[t.name] ||= []).push({ path: p.path, title: p.title }) }
        set({ summary: out.summary, hasLogin: types.some((t) => t.signedIn), types, suggested, info, perType: types.length > 1, shared: true, publicPages: pages, readAt: lastRead(), chosen: {}, stage: 'pages' })
        return
      }
      const types = (out.user_types.length ? out.user_types : [{ name: EVERYONE, description: '', start_path: '' }]).map((t) => {
        const old = saved.find((s) => s.name.toLowerCase() === t.name.toLowerCase())
        return old ? { ...old, description: t.description || old.description, start_path: t.start_path || old.start_path } : blankType(t.name, t.description, t.start_path)
      })
      const suggested: Draft['suggested'] = {}
      for (const p of out.pages) (suggested[p.user_type] ||= []).push({ path: p.path, title: p.title })
      set({ summary: out.summary, hasLogin: out.has_login, types, suggested, info, perType: types.length > 1, stage: 'types' })
    } catch (e) { setError((e as Error).message) }
  }
  useEffect(() => { run() }, []) // eslint-disable-line react-hooks/exhaustive-deps
  return (
    <section className="card grid place-items-center px-8 py-20 text-center">
      {error ? (
        <>
          <p className="text-[17px] font-semibold">That didn’t work</p>
          <p className="mt-1 max-w-md text-[14.5px] text-muted">{error}</p>
          <div className="mt-6 flex gap-2"><Button variant="secondary" onClick={() => set({ stage: 'site' })}>Back</Button><Button onClick={run}>Try again</Button></div>
        </>
      ) : (
        <>
          <Loader2 className="h-7 w-7 animate-spin text-accent" />
          <p className="mt-4 text-[17px] font-semibold">{status}</p>
          <p className="mt-1 text-[14.5px] text-muted">{hostOf(draft.siteUrl)}</p>
        </>
      )}
    </section>
  )
}

/** 3. The user types, and one tutorial each or one for all. */
function TypesStep({ draft, set }: StepProps) {
  const [adding, setAdding] = useState('')
  const types = draft.types
  const add = () => { const n = adding.trim(); if (!n || types.some((t) => t.name.toLowerCase() === n.toLowerCase())) return; set({ types: [...types.filter((t) => t.name !== EVERYONE), blankType(n)] }); setAdding('') }
  const remove = (n: string) => { const rest = types.filter((t) => t.name !== n); set({ types: rest.length ? rest : [blankType(EVERYONE)], perType: rest.length > 1 && draft.perType }) }
  const several = types.length > 1
  return (
    <Q title={several ? `I found ${types.length} types of users` : 'Who uses your site?'} sub={draft.summary || undefined}>
      <div className="flex flex-wrap gap-2">
        {types.map((t) => (
          <span key={t.name} className="inline-flex items-center gap-2 rounded-full border border-line bg-surface py-1.5 pl-3.5 pr-1.5 text-[14.5px] font-medium" title={t.description}>
            <Users className="h-4 w-4 text-accent" />{t.name}
            <button onClick={() => remove(t.name)} className="grid h-6 w-6 place-items-center rounded-full text-muted hover:bg-subtle hover:text-ink" aria-label={`Remove ${t.name}`}><X className="h-3.5 w-3.5" /></button>
          </span>
        ))}
        <span className="inline-flex items-center gap-1 rounded-full border border-dashed border-line py-1 pl-3 pr-1">
          <input value={adding} onChange={(e) => setAdding(e.target.value)} onKeyDown={(e) => e.key === 'Enter' && add()} placeholder="Add a type" className="w-28 bg-transparent text-[14px] outline-none placeholder:text-faint" />
          <button onClick={add} className="grid h-6 w-6 place-items-center rounded-full text-muted hover:bg-subtle hover:text-ink" aria-label="Add"><Plus className="h-3.5 w-3.5" /></button>
        </span>
      </div>
      <p className="mt-2 text-[13px] text-muted">Wrong? Remove or add types. Each type sees its own pages.</p>
      {several && (
        <div className="mt-7">
          <p className="label mb-2">Would you like a tutorial for each, or just one?</p>
          <div className="space-y-2.5">
            <OptionCard selected={draft.perType} onClick={() => set({ perType: true })} sub={`${types.map((t) => t.name).join(', ')} each get their own`}>A tutorial for each (recommended)</OptionCard>
            <OptionCard selected={!draft.perType} onClick={() => set({ perType: false })} sub="Everyone sees the same steps">Just one for everyone</OptionCard>
          </div>
        </div>
      )}
      <div className="mt-7 flex justify-between">
        <Button variant="ghost" onClick={() => set({ stage: 'site', publicPages: [] })}>Back</Button>
        <Button variant="accent" size="lg" onClick={() => set({ stage: draft.hasLogin && !draft.shared ? 'logins' : 'pages' })}>Next</Button>
      </div>
    </Q>
  )
}

/** 4. Sign in as each type, so we can read the pages they see. */
function LoginsStep({ draft, set }: StepProps) {
  const types = draft.perType ? draft.types : draft.types.slice(0, 1)
  const update = (name: string, p: Partial<UserType>) => {
    const next = useTa.getState().draft!.types.map((t) => (t.name === name ? { ...t, ...p } : t))
    set({ types: next })
    // Keep logins and page reads for next time (and for previews).
    const saved = useTa.getState().types.filter((t) => t.name !== name)
    const me = next.find((t) => t.name === name)
    if (me) useTa.getState().set({ types: [...saved, me] })
  }
  return (
    <Q title="Sign in as each type of user" sub="Pages behind your login can’t be seen until someone signs in. Use a test account for each type. If you type its email and password I’ll fill them in, or just sign in yourself in the window that opens (Google sign-in works too).">
      {!bridge && <p className="mb-4 rounded-xl bg-subtle px-4 py-3 text-[13.5px] text-muted">Signing in needs the AI Business Hub desktop app. You can skip this step.</p>}
      <div className="space-y-3">
        {types.map((t) => <LoginRow key={t.name} t={t} draft={draft} update={(p) => update(t.name, p)} />)}
      </div>
      <p className="mt-4 flex items-center gap-2 text-[12.5px] text-muted"><KeyRound className="h-3.5 w-3.5" /> Test passwords stay on this computer. They’re never sent anywhere.</p>
      <div className="mt-7 flex justify-between">
        <Button variant="ghost" onClick={() => set({ stage: 'types' })}>Back</Button>
        <Button variant="accent" size="lg" onClick={() => set({ stage: 'pages' })}>{types.some((t) => t.signedIn) ? 'Next' : 'Skip for now'}</Button>
      </div>
    </Q>
  )
}

function LoginRow({ t, draft, update }: { t: UserType; draft: Draft; update: (p: Partial<UserType>) => void }) {
  const [busy, setBusy] = useState('')
  const signIn = async () => {
    if (!bridge) return
    setBusy('Waiting for you to sign in…')
    try {
      const key = sessionKey(t.name)
      const r = await bridge.login({ key, url: draft.siteUrl, email: t.email, password: t.password, label: t.name })
      if (!r.ok) throw new Error(r.error)
      setBusy('Reading their pages…')
      const extra = [t.start_path, ...(draft.suggested[t.name] ?? []).map((p) => p.path), ...(draft.files?.routes ?? []).filter((p) => !p.includes(':') && t.name !== EVERYONE && p.toLowerCase().includes(t.name.toLowerCase().replace(/s$/, '')))]
      const urls = [r.result.url || draft.siteUrl, ...extra.filter((p) => p && !p.includes(':')).map((p) => urlFor(draft.siteUrl, p))]
      const off = bridge.onProgress((p) => setBusy(`Reading their pages… ${p.pages}`))
      const s = await bridge.scan({ key, urls: [...new Set(urls)], max: 18 })
      off()
      if (!s.ok) throw new Error(s.error)
      const publicPaths = new Set(draft.publicPages.map((p) => p.path))
      const mine = s.result.pages.filter((p) => !publicPaths.has(p.path))
      update({ signedIn: mine.length > 0, pages: s.result.pages, scannedAt: new Date().toISOString() })
      if (mine.length) toast.success(`Read ${mine.length} ${t.name} page${mine.length === 1 ? '' : 's'}`)
      else toast(`I couldn’t see any signed-in pages for ${t.name}. Try signing in again.`)
    } catch (e) { toast.error((e as Error).message) } finally { setBusy('') }
  }
  const mine = t.pages.length - draft.publicPages.length
  return (
    <div className="rounded-2xl border border-line p-4">
      <div className="flex items-center gap-3">
        <span className="grid h-9 w-9 place-items-center rounded-xl bg-subtle"><Users className="h-[18px] w-[18px]" /></span>
        <div className="min-w-0 flex-1">
          <p className="text-[15px] font-semibold">{t.name === EVERYONE ? 'A test account' : t.name}</p>
          <p className="text-[13px] text-muted">{t.signedIn ? `Signed in · ${Math.max(mine, 0) || t.pages.length} pages read` : t.description || 'Not signed in yet'}</p>
        </div>
        {t.signedIn && <Badge tone="good"><Check className="h-3 w-3" /> Done</Badge>}
        <Button size="sm" variant={t.signedIn ? 'secondary' : 'accent'} loading={!!busy} disabled={!bridge} onClick={signIn}><LogIn className="h-4 w-4" />{t.signedIn ? 'Sign in again' : 'Sign in'}</Button>
      </div>
      {busy ? <p className="mt-3 flex items-center gap-2 text-[13px] text-muted"><Loader2 className="h-3.5 w-3.5 animate-spin" />{busy}</p> : (
        <div className="mt-3 grid grid-cols-2 gap-2.5">
          <Input placeholder="Test email (optional)" value={t.email} onChange={(e) => update({ email: e.target.value })} autoComplete="off" />
          <Input type="password" placeholder="Test password (optional)" value={t.password} onChange={(e) => update({ password: e.target.value })} autoComplete="new-password" />
        </div>
      )}
    </div>
  )
}

/** The tutorials we'll write: one per type, or one for everyone. */
function plan(draft: Draft) {
  if (draft.perType) return draft.types.map((t) => ({ key: t.name, type: t }))
  return [{ key: EVERYONE, type: { ...draft.types[0], name: EVERYONE, pages: draft.types.flatMap((t) => t.pages) } }]
}
/** Page addresses from the site's code, wherever the sign-in reader kept them. */
function routesOf(t: object, shared: object): string[] {
  const r = (x: object) => ((x as { routes?: unknown }).routes as string[] | undefined) ?? []
  return [...new Set([...r(t), ...r(shared)].filter((x) => typeof x === 'string' && x.startsWith('/')))]
}
/** True when the shared sign-ins were read by an older reader (it kept no page addresses). */
// Pages read before this time came from an older reader that missed tabs inside pages (e.g. Jobs › Find).
const READER_FROM = '2026-12-12T07:00:00Z'
function staleRead(types: { signedIn: boolean; pages: ScannedPage[]; routes?: string[]; scannedAt?: string }[]) {
  const signed = types.filter((t) => t.signedIn)
  return !reReadOnce && signed.length > 0 && signed.every((t) => !t.routes?.length || (t.scannedAt ?? '') < READER_FROM)
}
let reReadOnce = false // read again by itself at most once each time the Hub is open
const lastRead = () => useAccess.getState().types.map((t) => t.scannedAt ?? '').sort().pop() ?? ''
const normPath = (p: string) => p.replace(/[?#].*$/, '').replace(/\/$/, '') || '/'
/** Is this page just the public website (same address and same content as when signed out)? */
function isPublic(draft: Draft, page: { path: string; title?: string; text?: string }) {
  const pub = draft.publicPages.find((p) => normPath(p.path) === normPath(page.path))
  if (!pub) return false
  if (page.text === undefined) return true
  return pub.title === page.title && pub.text.slice(0, 300) === page.text.slice(0, 300)
}
type Cand = { id: string; path: string; title: string; read: boolean; public: boolean; tap?: string; base?: string }
/** The words on a tab's button: the last part of "Jobs › Find". */
const tapOf = (view?: string) => (view ? view.split(/\s*[›>]\s*/).pop()!.trim() : undefined)
/** One page, or one tab of a page (same address, different view). */
const idOf = (path: string, view?: string) => normPath(path) + (view ? '#' + view : '')
const pathOfId = (id: string) => id.split('#')[0]
function candidates(draft: Draft, type: UserType, key: string): Cand[] {
  const out = new Map<string, Cand>()
  const site = siteNameOf(draft)
  const typeWords = draft.types.map((t) => t.name)
  const common = commonTitles(draft.types.flatMap((t) => t.pages.map((p) => p.title)))
  const add = (path: string, title: string, read: boolean, pub: boolean, view?: string, base?: string) => { const k = idOf(path, view); const old = out.get(k); if (!old || (read && !old.read)) out.set(k, { id: k, path: normPath(path), title: title || old?.title || k, read: read || !!old?.read, public: old ? old.public && pub : pub, tap: tapOf(view), base }) }
  const signedIn = type.signedIn || type.pages.some((p) => !isPublic(draft, p))
  // Pages read while signed in as this type come first: that's the real app.
  for (const p of type.pages) {
    if (isJunkView(p.view) || NOT_A_TOUR_PAGE.test(p.path)) continue
    const name = pageName(p, site, typeWords, common)
    // A "Home" tab on the Home page is the page itself.
    if (p.view && out.get(idOf(p.path))?.title.toLowerCase() === name.toLowerCase()) continue
    // A tab is named after its page too ("Jobs › Find"), so it can't be mixed up with another page.
    const base = p.view ? out.get(idOf(p.path))?.title || nameFromPath(p.path, typeWords) : undefined
    const tap = tapOf(p.view)
    if (p.view && base && tap && base.toLowerCase() === tap.toLowerCase()) continue
    add(p.path, p.view && base && tap ? `${base} › ${tap}` : name, true, !p.view && isPublic(draft, p), p.view, base)
  }
  // Pages written in the site's own code for this type (including ones like /jobs/:id) that we didn't get to open.
  if (key !== EVERYONE) {
    for (const r of type.routes ?? []) {
      if (NOT_A_TOUR_PAGE.test(r) || typeOfRoute(r, draft.types) !== type.name) continue
      if (!out.has(idOf(r))) add(r, nameFromPath(r, typeWords), false, false)
    }
  }
  for (const p of draft.suggested[key] ?? (key === EVERYONE ? Object.values(draft.suggested).flat() : [])) {
    const pub = isPublic(draft, { path: p.path })
    // Once signed in, only suggest pages we didn't see as public website pages, and only this type's.
    if (signedIn && (pub || (key !== EVERYONE && typeOfRoute(p.path, draft.types) && typeOfRoute(p.path, draft.types) !== type.name))) continue
    add(p.path, p.title, false, pub)
  }
  for (const p of draft.publicPages) add(p.path, p.title, true, true)
  return [...out.values()]
}
const inApp = (list: Cand[]) => list.filter((c) => !c.public)
/** Tabs right after their own page, pages in the order first seen. */
function grouped<T>(ids: T[], pathOf: (x: T) => string) {
  const order: string[] = []
  for (const x of ids) { const p = pathOf(x); if (!order.includes(p)) order.push(p) }
  return order.flatMap((p) => ids.filter((x) => pathOf(x) === p))
}
/** The pages ticked to start with, for how much the tour should cover. */
function defaultChosen(draft: Draft, depth: Depth) {
  const chosen: Draft['chosen'] = {}
  for (const { key, type } of plan(draft)) {
    const list = candidates(draft, type, key)
    const app = inApp(list).filter((c) => depth !== 'simple' || !c.tap)
    // Tick the pages inside the app (read ones first). Public website pages are never ticked for a site with sign-ins:
    // a tour made from them shows the front page, not the app.
    const pool = app.length ? [...app.filter((c) => c.read), ...app.filter((c) => !c.read && !c.path.includes(':'))] : draft.hasLogin || draft.shared ? [] : list
    chosen[key] = grouped(pool.slice(0, depth === 'simple' ? 24 : 120), (c) => c.path).map((p) => p.id)
  }
  return chosen
}
const DEPTHS: { id: Depth; label: string; sub: string }[] = [
  { id: 'simple', label: 'Main pages only', sub: 'Home, Jobs, Money…' },
  { id: 'normal', label: 'Every page and tab', sub: 'Including the tabs inside each page' },
]
const fmtTime = (s: number) => (s < 60 ? `${s} sec` : s % 60 ? `${Math.floor(s / 60)} min ${s % 60} sec` : `${s / 60} min`)
/** The pages one tutorial will walk through, in order. */
function pagesFor(draft: Draft, key: string, type: UserType): WritePage[] {
  const chosen = grouped(draft.chosen[key] ?? [], pathOfId)
  const all = [...type.pages, ...draft.publicPages]
  const cands = candidates(draft, type, key)
  return chosen.map((cid) => {
    const path = pathOfId(cid)
    const p = all.find((x) => idOf(x.path, x.view) === cid) ?? all.find((x) => normPath(x.path) === path)
    const sug = Object.values(draft.suggested).flat().find((x) => normPath(x.path) === path)
    const cand = cands.find((c) => c.id === cid)
    const named = cand?.title
    return { path: p?.path ?? path, title: named || p?.view || sug?.title || p?.title || path, page: p, public: p ? !p.view && isPublic(draft, p) : !named, tap: cand?.tap, base: cand?.base }
  })
}
/** Writes one tutorial's steps with the owner's choices (no AI, instant). */
function stepsFor(draft: Draft, key: string, type: UserType) {
  return fitSteps({ type: key, pages: pagesFor(draft, key, type), info: draft.info ?? '', siteName: siteNameOf(draft), startWhen: draft.startWhen, learned: useTa.getState().learned, others: draft.types.map((t) => t.name), depth: 'normal', perPage: draft.perPage ?? 2 }, draft.seconds ?? 120)
}
/** 5. Which pages, and when it starts. */
function PagesStep({ draft, set }: StepProps) {
  const tuts = plan(draft)
  // The app's pages were read again since this draft was made: start from the new ones.
  useEffect(() => { if (draft.shared && accessReady() && lastRead() > (draft.readAt ?? '')) set({ stage: 'reading', chosen: {} }) }, []) // eslint-disable-line react-hooks/exhaustive-deps
  // Tick the suggested pages the first time.
  useEffect(() => {
    if (Object.keys(draft.chosen).length) return
    set({ chosen: defaultChosen(draft, draft.depth ?? 'normal') })
  }, []) // eslint-disable-line react-hooks/exhaustive-deps
  const toggle = (key: string, path: string) => {
    const cur = draft.chosen[key] ?? []
    set({ chosen: { ...draft.chosen, [key]: cur.includes(path) ? cur.filter((p) => p !== path) : [...cur, path] } })
  }
  const ready = tuts.some(({ key }) => (draft.chosen[key] ?? []).length > 0)
  const [showPublic, setShowPublic] = useState(false)
  // What the tour will come out as, updated as the owner changes things.
  // Worked out a moment behind, so the sliders and ticks never lag while it counts.
  const lazy = useDeferredValue(draft)
  const estimates = useMemo(() => tuts.filter(({ key }) => (lazy.chosen[key] ?? []).length).map(({ key, type }) => ({ key, steps: stepsFor(lazy, key, type).length })), [lazy]) // eslint-disable-line react-hooks/exhaustive-deps
  const anyPublicHidden = tuts.some(({ key, type }) => { const all = candidates(draft, type, key); return all.length > inApp(all).length && (inApp(all).length > 0 || !!draft.hasLogin || !!draft.shared) })
  return (
    <Q title="Which pages should the tutorial show?" sub={draft.shared ? `I already know your users (${draft.types.map((t) => t.name).join(', ')}). I’ve ticked the pages inside your app that they need most. Untick any you don’t want.` : 'I’ve ticked the ones new users need most. Untick any you don’t want, or tick more.'}>
      <p className="label mb-2">How long should it take people?</p>
      <div className="mb-5 flex items-center gap-4">
        <input type="range" min={10} max={600} step={10} value={draft.seconds ?? 120} onChange={(e) => set({ seconds: +e.target.value })} className="flex-1 accent-accent" />
        <span className="w-28 text-right text-[14px] font-medium tabular-nums">{fmtTime(draft.seconds ?? 120)}</span>
      </div>
      <p className="label mb-2">Things to point out on each page</p>
      <div className="mb-5 flex items-center gap-4">
        <input type="range" min={0} max={10} step={1} value={draft.perPage ?? 2} onChange={(e) => set({ perPage: +e.target.value })} className="flex-1 accent-accent" />
        <span className="w-28 text-right text-[14px] font-medium tabular-nums">{(draft.perPage ?? 2) === 0 ? 'Just the page' : `Up to ${draft.perPage ?? 2}`}</span>
      </div>
      <p className="label mb-2">Which pages?</p>
      <div className="mb-3 grid grid-cols-2 gap-2">
        {DEPTHS.map((d) => {
          const on = ((draft.depth ?? 'normal') === 'simple' ? 'simple' : 'normal') === d.id
          return (
            <button key={d.id} onClick={() => set({ depth: d.id, chosen: defaultChosen(draft, d.id) })} className={cn('rounded-xl border px-3.5 py-2.5 text-left transition-colors', on ? 'border-ink bg-surface' : 'border-line hover:border-ink/25')}>
              <span className="block text-[14px] font-medium">{d.label}</span>
              <span className="block text-[12px] text-muted">{d.sub}</span>
            </button>
          )
        })}
      </div>
      {estimates.length > 0 && <p className="mb-6 text-[13px] text-muted">{estimates.map((e) => `${tuts.length > 1 ? e.key + ': ' : ''}${e.steps} steps, about ${fmtTime(e.steps * SECONDS_PER_STEP)}`).join(' · ')}{estimates.some((e) => e.steps * SECONDS_PER_STEP > (draft.seconds ?? 120) * 1.15) ? '. A bit longer than you picked, so it can show every page you ticked.' : ''}</p>}
      <div className="space-y-6">
        {tuts.map(({ key, type }) => {
          const all = candidates(draft, type, key)
          const app = inApp(all)
          const list = showPublic || (!app.length && !draft.hasLogin && !draft.shared) ? all : app
          return (
            <div key={key}>
              {tuts.length > 1 && <p className="mb-2 text-[15px] font-semibold">{key}</p>}
              {list.length ? (
                <div className="grid grid-cols-2 gap-2">
                  {list.map((p) => {
                    const on = (draft.chosen[key] ?? []).includes(p.id)
                    return (
                      <button key={p.id} onClick={() => toggle(key, p.id)} className={cn('flex items-center gap-3 rounded-xl border px-3.5 py-2.5 text-left transition-colors', on ? 'border-ink bg-surface' : 'border-line hover:border-ink/25')}>
                        <span className={cn('grid h-5 w-5 shrink-0 place-items-center rounded-md border', on ? 'border-accent bg-accent text-accent-ink' : 'border-line')}>{on && <Check className="h-3 w-3" strokeWidth={3} />}</span>
                        <span className="min-w-0 flex-1"><span className="block truncate text-[14px] font-medium">{p.title}</span><span className="block truncate text-[12px] text-muted">{p.path}{p.id.includes('#') ? ' · tab' : ''}{p.public ? ' · public website' : p.read ? '' : p.path.includes(':') ? ' · opens from a list' : ' · from your site’s code'}</span></span>
                      </button>
                    )
                  })}
                </div>
              ) : null}
              {!app.length && <p className="mt-2 rounded-xl bg-subtle px-3.5 py-2.5 text-[13.5px] text-muted">{type.setupPath
                ? <>The {key} test account isn’t finished signing up yet (your site sent it to {type.setupPath}). Finish setting up that account on your website (sign in as it and complete the steps), then go to Settings → Business → Website sign-ins and click “Read pages again”.</>
                : <>I couldn’t see inside the app as {key === EVERYONE ? 'a signed-in user' : key} yet, so I haven’t ticked any pages for them. Go to Settings → Business → Website sign-ins and click “Read pages again”, then build this again.</>}</p>}
            </div>
          )
        })}
      </div>
      {anyPublicHidden && <button onClick={() => setShowPublic(!showPublic)} className="mt-4 text-[13.5px] font-medium text-accent hover:underline">{showPublic ? 'Hide public website pages' : 'Also show public website pages'}</button>}
      <div className="mt-8">
        <p className="label mb-2">When should it start?</p>
        <div className="space-y-2.5">
          {(Object.keys(START_LABEL) as StartWhen[]).map((k) => (
            <OptionCard key={k} selected={draft.startWhen === k} onClick={() => set({ startWhen: k })}
              sub={k === 'first_login' ? 'Recommended. Shows once, right after they sign in.' : k === 'first_visit' ? 'Shows once to every new visitor, signed in or not.' : 'Add a “Show me around” button or link on your site.'}>
              {START_LABEL[k]}{k === 'first_login' ? ' (recommended)' : ''}
            </OptionCard>
          ))}
        </div>
      </div>
      <div className="mt-7 flex items-center justify-between">
        <Button variant="ghost" onClick={() => set({ stage: draft.shared ? 'types' : draft.hasLogin ? 'logins' : 'types' })}>{draft.shared ? 'Change user types' : 'Back'}</Button>
        <div className="flex items-center gap-3">
          <p className="text-[12.5px] text-muted">Uses no AI credits</p>
          <Button variant="accent" size="lg" disabled={!ready} onClick={() => set({ stage: 'writing' })}><Sparkles className="h-4 w-4" />Write my tutorial{tuts.length > 1 ? 's' : ''}</Button>
        </div>
      </div>
    </Q>
  )
}

/** 6. Our own writer builds the steps from the pages (no AI credits). */
function WritingStep({ draft, set, onDone }: StepProps & { onDone: (id?: string) => void }) {
  const tuts = useMemo(() => plan(draft).filter(({ key }) => (draft.chosen[key] ?? []).length > 0), [draft])
  const [done, setDone] = useState<string[]>([])
  const [error, setError] = useState<string>()
  const run = async () => {
    setError(undefined)
    try {
      // Every tour is written and saved at the same time.
      const made = (await Promise.all(tuts.map(async ({ key, type }) => {
        if (done.includes(key)) return undefined
        const chosen = grouped(draft.chosen[key] ?? [], pathOfId)
        if (!chosen.length) return undefined // nothing picked for this type yet (e.g. its test account isn't set up)
        let steps = stepsFor(draft, key, type)
        // The Refining AI manager checks the tour against the owner's settings and the real pages, and fixes it.
        const settings = { seconds: draft.seconds ?? 120, perPage: draft.perPage ?? 2, paths: chosen.map(pathOfId) }
        // It fixes and checks again until there's nothing left to fix.
        const review = managerOn('tutorial') ? fixUntilGood(steps, settings, [...type.pages, ...draft.publicPages]) : undefined
        if (review) steps = review.steps
        const tutorial: Tutorial = {
          name: key === EVERYONE ? 'Welcome tour' : `${key} tour`,
          user_type: key === EVERYONE ? '' : key,
          start_when: draft.startWhen,
          start_path: type.start_path || (chosen[0] ? pathOfId(chosen[0]) : ''),
          steps,
          status: 'draft',
        }
        const r = await api<{ tutorial: Tutorial }>('owner.save_tutorial', { tutorial })
        if (review) useManagers.getState().saveTutorial(r.tutorial.id!, reportOf(review, settings))
        setTutorialList((l) => [...l.filter((x) => x.id !== r.tutorial.id), { ...tutorial, ...r.tutorial }])
        setDone((d) => [...d, key])
        return r.tutorial.id!
      }))).filter((x): x is string => !!x)
      // Remember the website for next time.
      const site = useTa.getState().site
      if (site && site.site_url !== draft.siteUrl) api('owner.update', { patch: { site_url: draft.siteUrl } }).then((r) => useTa.getState().set({ site: r.site })).catch(() => {})
      refreshTutorials()
      toast.success(made.length > 1 ? `${made.length} tutorials written. Check them, then turn them on.` : 'Tutorial written. Check it, then turn it on.')
      useTa.getState().set({ draft: undefined })
      onDone(made[0])
    } catch (e) { setError((e as Error).message) }
  }
  useEffect(() => { run() }, []) // eslint-disable-line react-hooks/exhaustive-deps
  return (
    <section className="card px-8 py-14">
      <div className="mx-auto max-w-sm text-center">
        {error ? <p className="text-[17px] font-semibold">That didn’t work</p> : <Loader2 className="mx-auto h-7 w-7 animate-spin text-accent" />}
        {!error && <p className="mt-4 text-[17px] font-semibold">Writing your tutorial{tuts.length > 1 ? 's' : ''}…</p>}
        <p className="mt-1 text-[14.5px] text-muted">{error ?? 'Just a moment.'}</p>
      </div>
      <div className="mx-auto mt-6 max-w-sm space-y-2">
        {tuts.map(({ key }) => (
          <div key={key} className="flex items-center gap-3 rounded-xl border border-line px-4 py-2.5 text-[14px]">
            {done.includes(key) ? <Check className="h-4 w-4 text-good" /> : <Loader2 className={cn('h-4 w-4 text-muted', !error && 'animate-spin')} />}
            <span className="font-medium">{key === EVERYONE ? 'Welcome tour' : `${key} tour`}</span>
          </div>
        ))}
      </div>
      {error && <div className="mt-6 flex justify-center gap-2"><Button variant="secondary" onClick={() => set({ stage: 'pages' })}>Back</Button><Button onClick={run}>Try again</Button></div>}
    </section>
  )
}

export function newDraft(siteUrl = ''): Draft {
  // If the website and its users were already set up (shared by all tools), skip straight to reading it.
  const a = useAccess.getState()
  if (accessReady() && (!siteUrl || hostOf(siteUrl) === hostOf(a.siteUrl))) return { stage: 'reading', siteUrl: a.siteUrl, known: true, prompt: '', publicPages: [], summary: '', hasLogin: true, types: [], perType: true, chosen: {}, suggested: {}, startWhen: 'first_login', shared: true }
  return { stage: 'site', siteUrl, known: true, prompt: '', publicPages: [], summary: '', hasLogin: false, types: [], perType: true, chosen: {}, suggested: {}, startWhen: 'first_login' }
}
