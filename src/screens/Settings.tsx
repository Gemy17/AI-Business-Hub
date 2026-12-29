import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { NavLink, useParams } from 'react-router-dom'
import { motion } from 'framer-motion'
import { Building2, LogOut, Monitor, Moon, Palette, RefreshCw, Sun, User, Laptop, Trash2, Sparkles, Link2 } from 'lucide-react'
import { AnimatePresence } from 'framer-motion'
import { Page, PageHeader } from './AppShell'
import { Section, Row } from '@/components/Bits'
import { Avatar, Badge, Segmented, Switch } from '@/components/ui/Controls'
import { DesignChoice } from '@/components/DesignPreview'
import { DesignBuilder } from '@/components/DesignBuilder'
import { buildTheme } from '@/lib/theme'
import { brandFromScan } from '@/lib/brand'
import { matchLogoFont } from '@/lib/logoFont'
import { brandFromLogo, prepareLogo, wallMessage } from '@/lib/logoImage'
import { applyLogoLook } from '@/lib/repair'
import { Button } from '@/components/ui/Button'
import { Input, Textarea } from '@/components/ui/Input'
import { Sheet } from '@/components/ui/Sheet'
import { toast } from '@/components/ui/Toast'
import { useStore } from '@/lib/store'
import { APP_VERSION, desktop, useUpdateStatus } from '@/lib/system'
import { cn } from '@/lib/cn'
import { SignInsCard } from '@/onboarding/SignInsCard'
import { CanvaLinkCard } from '@/components/Canva'
import { wipeEverything } from '@/lib/wipe'
import { teamApi } from '@/lib/sync'
import type { Brand, ScanResult, ThemePref } from '@/lib/types'

const TABS = [
  { slug: 'appearance', label: 'Appearance', icon: Palette },
  { slug: 'business', label: 'Business', icon: Building2 },
  { slug: 'linked', label: 'Linked accounts', icon: Link2 },
  { slug: 'account', label: 'Account', icon: User },
  { slug: 'app', label: 'App & updates', icon: Laptop },
]

export function SettingsPage() {
  const { '*': rest = '' } = useParams()
  const tab = TABS.find((t) => t.slug === rest.split('/')[0]) ?? TABS[0]!
  return (
    <Page>
      <PageHeader title="Settings" />
      <div className="flex gap-10">
        <nav className="flex w-52 shrink-0 flex-col gap-0.5">
          {TABS.map((t) => (
            <NavLink key={t.slug} to={`/settings/${t.slug}`} className={cn('relative flex h-9 shrink-0 items-center gap-2.5 rounded-lg px-3 text-[14px] font-medium transition-colors', t.slug === tab.slug ? 'text-ink' : 'text-muted hover:text-ink')}>
              {t.slug === tab.slug && <motion.span layoutId="settings-tab" className="absolute inset-0 rounded-lg bg-ink/[0.06] ring-1 ring-line" transition={{ type: 'spring', stiffness: 500, damping: 40 }} />}
              <t.icon className="relative h-4 w-4" /><span className="relative">{t.label}</span>
            </NavLink>
          ))}
        </nav>
        <motion.div key={tab.slug} initial={{ opacity: 0, y: 6 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.25 }} className="min-w-0 flex-1 space-y-5">
          {tab.slug === 'appearance' && <Appearance />}
          {tab.slug === 'business' && <BusinessSettings />}
          {tab.slug === 'linked' && <LinkedAccounts />}
          {tab.slug === 'account' && <AccountSettings />}
          {tab.slug === 'app' && <AppSettings />}
        </motion.div>
      </div>
    </Page>
  )
}

/** Accounts the whole Hub links once, for every tool. Each business links its own. */
function LinkedAccounts() {
  return (
    <Section title="Linked accounts" action={<span className="text-[12.5px] text-muted">Shared by all your tools</span>}>
      <div className="space-y-3 p-5">
        <p className="text-[13.5px] text-muted">Link an account once here and every tool that can use it will.</p>
        <CanvaLinkCard />
      </div>
    </Section>
  )
}

function ThemePreview({ dark }: { dark: boolean }) {
  return (
    <div className={cn('h-20 w-full overflow-hidden rounded-lg p-2 ring-1 ring-inset', dark ? 'bg-[#0A0A0A] ring-white/10' : 'bg-white ring-black/10')}>
      <div className="flex gap-1.5">
        <div className={cn('h-16 w-6 rounded', dark ? 'bg-white/[0.06]' : 'bg-black/[0.04]')} />
        <div className="flex-1 space-y-1.5">
          <div className={cn('h-2 w-2/3 rounded-full', dark ? 'bg-white/80' : 'bg-black/80')} />
          <div className={cn('h-6 rounded', dark ? 'bg-white/[0.08]' : 'bg-black/[0.05]')} />
          <div className="flex gap-1"><div className="h-2 w-6 rounded-full bg-[#FF6B1A]" /><div className={cn('h-2 w-8 rounded-full', dark ? 'bg-white/20' : 'bg-black/15')} /></div>
        </div>
      </div>
    </div>
  )
}

function Appearance() {
  const theme = useStore((s) => s.settings.theme)
  const setTheme = useStore((s) => s.setTheme)
  const opts: { v: ThemePref; label: string; icon: typeof Sun }[] = [
    { v: 'light', label: 'Light', icon: Sun }, { v: 'dark', label: 'Dark', icon: Moon }, { v: 'system', label: 'Auto', icon: Monitor },
  ]
  return (
    <>
    <BusinessDesign />
    <Section title="Light and dark">
      <div className="grid grid-cols-3 gap-3 p-5">
        {opts.map((o) => (
          <motion.button key={o.v} whileTap={{ scale: 0.97 }} onClick={() => setTheme(o.v)} className={cn('rounded-xl border p-2 text-left transition-[border-color,box-shadow]', theme === o.v ? 'border-ink shadow-[0_0_0_1px_rgb(var(--ink))]' : 'border-line hover:border-ink/25')}>
            {o.v === 'system' ? (
              <div className="relative h-20 overflow-hidden rounded-lg"><div className="absolute inset-0 [clip-path:polygon(0_0,100%_0,0_100%)]"><ThemePreview dark={false} /></div><div className="absolute inset-0 [clip-path:polygon(100%_0,100%_100%,0_100%)]"><ThemePreview dark /></div></div>
            ) : <ThemePreview dark={o.v === 'dark'} />}
            <span className="mt-2 flex items-center gap-1.5 px-1 text-[13.5px] font-medium"><o.icon className="h-3.5 w-3.5" />{o.label}</span>
          </motion.button>
        ))}
      </div>
      <p className="px-5 pb-5 text-[13px] text-muted">Auto follows your computer’s setting.</p>
    </Section>
    </>
  )
}

const FONT_IDEAS = ['Fredoka', 'Baloo 2', 'Lilita One', 'Nunito', 'Poppins', 'Quicksand', 'Rubik', 'Montserrat', 'Outfit', 'Lexend', 'Comfortaa', 'Titan One', 'Luckiest Guy', 'Chewy', 'Paytone One', 'Righteous', 'DM Sans', 'Playfair Display']

/** Heading font: the website's, or one the owner picks (for a font that's only in their logo). Free, from Google Fonts. */
function FontPicker({ brand, tweak }: { brand: Brand; tweak: (p: Partial<Brand>) => void }) {
  const [open, setOpen] = useState(false)
  const [name, setName] = useState('')
  const [busy, setBusy] = useState('')
  const current = brand.headFont ?? (brand.fonts !== false ? brand.font : undefined)
  const logo = useStore((s) => s.business?.logoWide || s.business?.logo)
  const bizName = useStore((s) => s.business?.name ?? '')
  const [matching, setMatching] = useState(false)
  const fromLogo = async () => {
    if (!logo) return
    setMatching(true)
    const r = await matchLogoFont(logo, bizName).catch(() => null)
    setMatching(false)
    if (!r) { toast.error('We couldn’t match your logo’s font. Pick one below.'); setOpen(true); return }
    tweak({ headFont: { family: r.family, data: r.data }, headFontFrom: 'logo', logoChecked: true })
    toast.success(`Headings now use ${r.family}, from your logo`)
  }
  const pick = async (n: string) => {
    if (!desktop?.getFont || !n.trim()) return
    setBusy(n)
    const r = await desktop.getFont(n.trim())
    setBusy('')
    if (!r.ok) { toast.error(r.error); return }
    tweak({ headFont: r.result, headFontFrom: 'picked' })
    setOpen(false); setName('')
    toast.success(`Headings now use ${r.result.family}`)
  }
  return (
    <div>
      <div className="flex items-center justify-between gap-4">
        <div className="min-w-0">
          <p className="text-[14px] font-medium">Heading font</p>
          <p className="brand-font truncate text-[20px] font-semibold leading-tight">{current?.family ?? 'Standard'}</p>
          {brand.headFont && brand.headFontFrom === 'logo' && <p className="text-[12px] text-muted">From your logo</p>}
        </div>
        <div className="flex shrink-0 gap-2">
          {brand.headFont && <Button variant="ghost" size="sm" onClick={() => tweak({ headFont: undefined, headFontFrom: undefined, logoChecked: true })}>Use website’s</Button>}
          {logo && brand.headFontFrom !== 'logo' && <Button variant="secondary" size="sm" loading={matching} disabled={!desktop?.getFont} onClick={fromLogo}>Match my logo</Button>}
          <Button variant="secondary" size="sm" disabled={!desktop?.getFont} onClick={() => setOpen((v) => !v)}>Change</Button>
        </div>
      </div>
      <AnimatePresence initial={false}>
        {open && (
          <motion.div initial={{ height: 0, opacity: 0 }} animate={{ height: 'auto', opacity: 1 }} exit={{ height: 0, opacity: 0 }} className="overflow-hidden">
            <div className="mt-3 rounded-xl bg-subtle p-4">
              <p className="text-[13px] text-muted">Your website’s text uses {brand.font?.family ?? 'a standard font'}. Pick any font for your headings.</p>
              <div className="mt-3 flex gap-2">
                <div className="flex-1"><Input placeholder="Font name, like Fredoka" value={name} onChange={(e) => setName(e.target.value)} onKeyDown={(e) => { if (e.key === 'Enter') pick(name) }} /></div>
                <Button className="h-11" loading={!!busy && busy === name} disabled={!name.trim()} onClick={() => pick(name)}>Use font</Button>
              </div>
              <div className="mt-3 flex flex-wrap gap-1.5">
                {FONT_IDEAS.map((f) => (
                  <button key={f} disabled={!!busy} onClick={() => pick(f)} className={cn('h-8 rounded-full border border-line bg-surface px-3 text-[13px] font-medium transition-colors hover:border-ink/30', busy === f && 'animate-pulse')}>{f}</button>
                ))}
              </div>
            </div>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  )
}

const CORNERS: { value: NonNullable<Brand['roundness']>; label: string }[] = [
  { value: 'site', label: 'Like my website' }, { value: 'square', label: 'Square' }, { value: 'soft', label: 'Soft' }, { value: 'round', label: 'Round' },
]

/** Build the whole Hub's look from the business's website, switch it on or off, and tweak it. */
function BusinessDesign() {
  const b = useStore((s) => s.business)!
  const update = useStore((s) => s.updateBusiness)
  const design = useStore((s) => s.settings.design) ?? 'hub'
  const setSetting = useStore((s) => s.setSetting)
  const setTheme = useStore((s) => s.setTheme)
  const theme = useMemo(() => (b.brand?.design ? buildTheme(b.brand) : null), [b.brand])
  const [url, setUrl] = useState(b.website?.url ?? '')
  const [building, setBuilding] = useState<string | null>(null)
  const brand = b.brand
  const tweak = (p: Partial<Brand>) => brand && update({ brand: { ...brand, ...p } })

  const choose = (v: 'business' | 'hub') => {
    if (v === design) return
    setSetting('design', v)
    if (v === 'business' && theme) setTheme(theme.native)
    toast.success(v === 'business' ? `The Hub now matches ${b.name}` : 'Back to the standard look')
  }
  const onDone = useCallback(async (site: ScanResult) => {
    const cur = useStore.getState().business!
    if (site.wall) {
      // Only the platform's sign-in page could be seen: drop anything taken from it, use the logo's colours.
      update({ brand: await brandFromLogo(cur), website: { url: site.url, description: '', pages: [], scannedAt: site.scannedAt, wall: site.wall } })
      applyLogoLook()
      setTimeout(() => { setBuilding(null); toast.info(wallMessage(cur.name, site.wall!)) }, 400)
      return
    }
    const next = await brandFromScan(site, useStore.getState().business?.brand)
    update({ brand: next, website: { url: site.url, description: site.description, pages: site.pages, scannedAt: site.scannedAt }, logo: cur.logo || site.logo || undefined })
    const t = next ? buildTheme(next) : null
    setTimeout(() => {
      setBuilding(null)
      if (t) { setSetting('design', 'business'); setTheme(t.native); toast.success(`The Hub now matches ${cur.name}`) }
      else toast.error('We couldn’t find a design on that website')
    }, 700)
  }, [update, setSetting, setTheme])
  const onFail = useCallback(() => { setBuilding(null); toast.error('We couldn’t open that website. Check the address and try again.') }, [])
  const [fromLogo, setFromLogo] = useState(false)
  const useLogo = async () => {
    setFromLogo(true)
    const next = await brandFromLogo(useStore.getState().business!)
    setFromLogo(false)
    if (!next) { toast.error('We couldn’t find colours in your logo'); return }
    update({ brand: next })
    applyLogoLook()
    toast.success(`The Hub now uses ${b.name}’s logo colours`)
  }
  const logoBtn = (b.logoWide || b.logo) && !brand?.fromLogo
    ? <Button variant="secondary" size="sm" loading={fromLogo} onClick={useLogo}>Use my logo’s colours</Button> : null

  return (
    <>
      <AnimatePresence>{building && <DesignBuilder url={building} name={b.name} onDone={onDone} onFail={onFail} />}</AnimatePresence>
      <Section title="Your business’s design" action={theme ? <Badge>Free, no AI credits</Badge> : undefined}>
        {theme ? (
          <div className="space-y-5 p-5">
            <DesignChoice theme={theme} value={design} onChange={choose} name={b.name} logo={b.logo} />
            {design === 'business' && brand && (
              <motion.div initial={{ opacity: 0, y: 6 }} animate={{ opacity: 1, y: 0 }} className="space-y-5 border-t border-line pt-5">
                {theme.accents.length > 1 && (
                  <div>
                    <p className="label mb-2">Accent colour</p>
                    <div className="flex flex-wrap items-center gap-2.5">
                      <button onClick={() => tweak({ accent: undefined })} className={cn('h-9 rounded-full px-3.5 text-[13px] font-medium ring-offset-2 ring-offset-surface', !brand.accent ? 'ring-2 ring-ink' : 'ring-1 ring-inset ring-line')}>Auto</button>
                      {theme.accents.map((c) => (
                        <button key={c} onClick={() => tweak({ accent: c })} title={c} aria-label={`Accent ${c}`} className={cn('h-9 w-9 rounded-full ring-offset-2 ring-offset-surface transition-shadow', brand.accent === c ? 'ring-2 ring-ink' : 'ring-1 ring-inset ring-black/10')} style={{ background: c }} />
                      ))}
                    </div>
                  </div>
                )}
                <div>
                  <p className="label mb-2">Corners</p>
                  <Segmented id="corners" value={brand.roundness ?? 'site'} onChange={(v) => tweak({ roundness: v })} options={CORNERS} />
                </div>
                <FontPicker brand={brand} tweak={tweak} />
                <div className="flex items-center justify-between gap-4">
                  <div><p className="text-[14px] font-medium">Show my banner on the dashboard</p><p className="text-[12.5px] text-muted">{brand.design?.heroImage ? 'Uses the photo from the top of your website' : 'In your brand colour'}</p></div>
                  <Switch checked={brand.banner !== false} onChange={(v) => tweak({ banner: v })} label="Show my banner" />
                </div>
              </motion.div>
            )}
            <div className="flex items-center justify-between gap-4 rounded-xl bg-subtle px-4 py-3">
              <p className="min-w-0 truncate text-[13px] text-muted">{brand?.fromLogo ? 'Made from your logo’s colours.' : `Made from ${(b.website?.url ?? '').replace(/^https?:\/\//, '').replace(/\/$/, '')}.`} Wrong colours?</p>
              <div className="flex shrink-0 gap-2">
                {logoBtn}
                <Button variant="secondary" size="sm" disabled={!desktop?.scanWebsite || !b.website} onClick={() => b.website && setBuilding(b.website.url)}><RefreshCw className="h-3.5 w-3.5" /> Read website again</Button>
              </div>
            </div>
          </div>
        ) : (
          <div className="p-5">
            <div className="flex items-start gap-4">
              <span className="grid h-11 w-11 shrink-0 place-items-center rounded-xl bg-accent/10 text-accent"><Sparkles className="h-5 w-5" /></span>
              <div>
                <p className="text-[15px] font-semibold">Make the Hub look like your business</p>
                <p className="mt-1 text-[13.5px] text-muted">Uses your website’s colours, fonts and buttons. Free, and you can switch back any time.</p>
              </div>
            </div>
            <div className="mt-4 flex gap-2">
              <div className="flex-1"><Input placeholder="yourbusiness.com.au" value={url} onChange={(e) => setUrl(e.target.value)} onKeyDown={(e) => { if (e.key === 'Enter' && url.trim()) setBuilding(url.trim()) }} /></div>
              <Button variant="accent" className="h-11" disabled={!desktop?.scanWebsite || !url.trim()} onClick={() => setBuilding(url.trim())}>Build my design</Button>
            </div>
            {logoBtn && <div className="mt-3 flex items-center justify-between gap-4 rounded-xl bg-subtle px-4 py-3"><p className="text-[13px] text-muted">Website behind a sign-in? Use your logo instead.</p>{logoBtn}</div>}
            {!desktop?.scanWebsite && <p className="mt-3 text-[13px] text-muted">This works in the installed app.</p>}
          </div>
        )}
      </Section>
    </>
  )
}

function WebsiteSettings() {
  const b = useStore((s) => s.business)!
  const update = useStore((s) => s.updateBusiness)
  const [url, setUrl] = useState(b.website?.url ?? '')
  const [busy, setBusy] = useState(false)
  const scan = async () => {
    if (!desktop?.scanWebsite || !url.trim()) return
    setBusy(true)
    const r = await desktop.scanWebsite(url.trim())
    setBusy(false)
    if (!r.ok) { toast.error(/parked|robot check|isn’t showing a page/i.test(r.error) ? r.error : 'Couldn’t open that website. Check the address and try again.'); return }
    const site = r.result
    if (site.wall) {
      update({ brand: await brandFromLogo(b), website: { url: site.url, description: '', pages: [], scannedAt: site.scannedAt, wall: site.wall } })
      applyLogoLook()
      toast.info(wallMessage(b.name, site.wall))
      return
    }
    update({
      website: { url: site.url, description: site.description, pages: site.pages, scannedAt: site.scannedAt },
      brand: await brandFromScan(site, b.brand),
      logo: b.logo || site.logo || undefined,
    })
    toast.success(`Read ${site.pages.length} pages. Your tools are up to date`)
  }
  return (
    <Section title="Website">
      <div className="space-y-4 p-5">
        <div className="flex gap-2">
          <div className="flex-1"><Input placeholder="yourbusiness.com.au" value={url} onChange={(e) => setUrl(e.target.value)} /></div>
          <Button variant="secondary" className="h-11" loading={busy} disabled={!desktop?.scanWebsite || !url.trim()} onClick={scan}><RefreshCw className="h-4 w-4" /> {b.website ? 'Read again' : 'Read website'}</Button>
        </div>
        <p className="text-[13px] text-muted">
          {b.website ? `Read ${b.website.pages.length} pages on ${new Date(b.website.scannedAt).toLocaleDateString('en-AU', { day: 'numeric', month: 'long' })}.` : 'Your AI tools learn your business from it.'}
        </p>
      </div>
    </Section>
  )
}

function BusinessSettings() {
  const b = useStore((s) => s.business)!
  const update = useStore((s) => s.updateBusiness)
  const [f, setF] = useState({ name: b.name, abn: b.abn, state: b.state, about: b.about ?? '', notes: b.notes })
  // A teammate changed something while this page is open: show it, but keep what's being typed here.
  const shown = useRef(f)
  useEffect(() => {
    const now = { name: b.name, abn: b.abn, state: b.state, about: b.about ?? '', notes: b.notes }
    const was = shown.current
    shown.current = now
    setF((cur) => Object.fromEntries((Object.keys(now) as (keyof typeof now)[]).map((k) => [k, cur[k] === was[k] ? now[k] : cur[k]])) as typeof now)
  }, [b.name, b.abn, b.state, b.about, b.notes])
  const dirty = f.name !== b.name || f.abn !== b.abn || f.state !== b.state || f.about !== (b.about ?? '') || f.notes !== b.notes
  return (
    <>
      <WebsiteSettings />
      <SignInsCard />
      <Section title="Business profile">
        <div className="space-y-4 p-5">
          <div className="flex items-center gap-4">
            <Avatar name={b.name} src={b.logo} size={56} />
            <label className="cursor-pointer">
              <input type="file" accept="image/*" className="hidden" onChange={(e) => {
                const file = e.target.files?.[0]; if (!file) return
                const r = new FileReader(); r.onload = async () => {
                  const p = await prepareLogo(r.result as string)
                  const cur = useStore.getState().business
                  // A new logo can change the colours too, when they came from the old logo.
                  const fromLogo = cur && (!cur.brand || (!cur.brand.design && !cur.brand.font))
                  update({ ...(p ? { logo: p.logo, logoWide: p.logoWide } : { logo: r.result as string, logoWide: undefined }), logoReady: true,
                    ...(fromLogo && cur ? { brand: await brandFromLogo({ ...cur, logoWide: p?.logoWide ?? (r.result as string) }) } : {}) })
                  toast.success('Logo updated')
                }; r.readAsDataURL(file)
              }} />
              <span className="inline-flex h-8 items-center rounded-lg border border-line px-3 text-[13px] font-medium hover:bg-subtle">Change logo</span>
            </label>
          </div>
          <Input label="Business name" value={f.name} onChange={(e) => setF({ ...f, name: e.target.value })} />
          <div className="grid gap-4 sm:grid-cols-2">
            <Input label="ABN" value={f.abn} placeholder="Not added yet" onChange={(e) => setF({ ...f, abn: e.target.value })} />
            <Input label="State" value={f.state} onChange={(e) => setF({ ...f, state: e.target.value.toUpperCase() })} />
          </div>
          <Textarea label="What your business does" rows={3} value={f.about} onChange={(e) => setF({ ...f, about: e.target.value })} />
          <div className="flex flex-wrap gap-1.5"><Badge>{b.industry}</Badge>{b.buildTypes.map((t) => <Badge key={t}>{t}</Badge>)}<Badge>{b.teamSize}</Badge></div>
        </div>
      </Section>
      <Section title="Tell your AI tools about your business">
        <div className="space-y-3 p-5">
          <p className="text-[13.5px] text-muted">Anything you write here, every tool will know. For example: who your customers are, how things work, your prices and policies, or what makes you different.</p>
          <Textarea rows={6} placeholder="e.g. Who your customers are, how bookings work, your prices and policies, opening hours, and anything customers often ask." value={f.notes} onChange={(e) => setF({ ...f, notes: e.target.value })} />
        </div>
        <div className="flex justify-end border-t border-line px-5 py-3">
          <Button disabled={!dirty || f.name.trim().length < 2} onClick={() => { update(f); toast.success('Business details saved') }}>Save changes</Button>
        </div>
      </Section>
    </>
  )
}

function AccountSettings() {
  const user = useStore((s) => s.account?.user)
  const s = useStore((st) => st.settings)
  const setSetting = useStore((st) => st.setSetting)
  const logOut = useStore((st) => st.logOut)
  return (
    <>
      <Section title="Your account">
        <Row><Avatar name={user?.name ?? ''} size={40} className="!rounded-full" /><div><p className="text-[14.5px] font-semibold">{user?.name}</p><p className="text-[13px] text-muted">{user?.email}</p></div></Row>
        <Row className="justify-between"><div><p className="text-[14px] font-medium">Email updates</p><p className="text-[12.5px] text-muted">News about new tools and features</p></div><Switch checked={s.emailUpdates} onChange={(v) => setSetting('emailUpdates', v)} label="Email updates" /></Row>
      </Section>
      <Button variant="secondary" onClick={() => { logOut(); toast('Logged out') }}><LogOut className="h-4 w-4" /> Log out</Button>
    </>
  )
}

function AppSettings() {
  const status = useUpdateStatus()
  const [confirm, setConfirm] = useState(false)
  const [deleting, setDeleting] = useState(false)
  const account = useStore((s) => s.account)
  const member = account?.team?.role === 'member'
  const what = member
    ? 'You leave the team, and your account and everything on this computer is removed. The business stays for everyone else.'
    : account?.token
      ? 'Your account, your business and every tool’s data are removed here and online, for everyone in your team.'
      : 'Your account and business details on this computer will be removed.'
  const wipe = async () => {
    setDeleting(true)
    try {
      if (account?.token) await teamApi('account.delete')
      toast('Deleting everything…')
      await wipeEverything()
    } catch (e) { setDeleting(false); toast.error((e as Error).message) }
  }
  const label = !desktop ? 'Updates work in the installed app' :
    status?.status === 'checking' ? 'Checking for updates…' :
    status?.status === 'downloading' ? `Downloading update${status.percent ? ` (${status.percent}%)` : ''}…` :
    status?.status === 'ready' ? `Version ${status.version} is ready to install` :
    status?.status === 'error' ? 'Couldn’t check for updates. Check your internet.' : 'You’re on the latest version'
  return (
    <>
      <Section title="Updates">
        <Row className="justify-between">
          <div className="flex items-center gap-3">
            <span className="grid h-10 w-10 place-items-center rounded-xl bg-accent/10 text-accent"><RefreshCw className={cn('h-[18px] w-[18px]', (status?.status === 'checking' || status?.status === 'downloading') && 'animate-spin')} /></span>
            <div><p className="text-[14px] font-medium">AI Business Hub {APP_VERSION}</p><p className="text-[12.5px] text-muted">{label}</p></div>
          </div>
          {status?.status === 'ready' ? (
            <Button size="sm" variant="accent" onClick={() => desktop?.installUpdate()}>Restart to update</Button>
          ) : (
            <Button size="sm" variant="secondary" disabled={!desktop || status?.status === 'checking' || status?.status === 'downloading'} onClick={() => desktop?.checkForUpdates()}>Check now</Button>
          )}
        </Row>
        <p className="px-5 py-3 text-[12.5px] text-muted">The app checks for updates by itself and installs them the next time it opens.</p>
      </Section>
      <Section title="Your data">
        <Row className="justify-between">
          <div><p className="text-[14px] font-medium">Delete everything and start again</p><p className="text-[12.5px] text-muted">{what}</p></div>
          <Button size="sm" variant="danger" onClick={() => setConfirm(true)}><Trash2 className="h-3.5 w-3.5" /> Delete</Button>
        </Row>
      </Section>
      <Sheet open={confirm} onClose={() => setConfirm(false)} title="Delete everything">
        <h2 className="text-[18px] font-semibold tracking-tightish">Delete everything?</h2>
        <p className="mt-1.5 text-[14px] text-muted">{what} This can’t be undone.</p>
        <div className="mt-6 flex gap-2">
          <Button variant="secondary" full onClick={() => setConfirm(false)}>Cancel</Button>
          <Button full className="!bg-bad !text-white" loading={deleting} onClick={wipe}>Delete</Button>
        </div>
      </Sheet>
    </>
  )
}
