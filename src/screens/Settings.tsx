import { useState } from 'react'
import { NavLink, useNavigate, useParams } from 'react-router-dom'
import { motion } from 'framer-motion'
import { Building2, LogOut, Monitor, Moon, Palette, RefreshCw, Sun, User, Laptop, Trash2 } from 'lucide-react'
import { Page, PageHeader } from './AppShell'
import { Section, Row } from '@/components/Bits'
import { Avatar, Badge, Switch } from '@/components/ui/Controls'
import { Button } from '@/components/ui/Button'
import { Input, Textarea } from '@/components/ui/Input'
import { Sheet } from '@/components/ui/Sheet'
import { toast } from '@/components/ui/Toast'
import { useStore } from '@/lib/store'
import { APP_VERSION, desktop, useUpdateStatus } from '@/lib/system'
import { cn } from '@/lib/cn'
import type { ThemePref } from '@/lib/types'

const TABS = [
  { slug: 'appearance', label: 'Appearance', icon: Palette },
  { slug: 'business', label: 'Business', icon: Building2 },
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
              {t.slug === tab.slug && <motion.span layoutId="settings-tab" className="absolute inset-0 rounded-lg bg-subtle ring-1 ring-line" transition={{ type: 'spring', stiffness: 500, damping: 40 }} />}
              <t.icon className="relative h-4 w-4" /><span className="relative">{t.label}</span>
            </NavLink>
          ))}
        </nav>
        <motion.div key={tab.slug} initial={{ opacity: 0, y: 6 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.25 }} className="min-w-0 flex-1 space-y-5">
          {tab.slug === 'appearance' && <Appearance />}
          {tab.slug === 'business' && <BusinessSettings />}
          {tab.slug === 'account' && <AccountSettings />}
          {tab.slug === 'app' && <AppSettings />}
        </motion.div>
      </div>
    </Page>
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
    <Section title="Appearance">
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
      <p className="px-5 pb-5 text-[13px] text-muted">Auto follows your computer or phone’s setting.</p>
    </Section>
  )
}

function WebsiteSettings() {
  const b = useStore((s) => s.business)!
  const update = useStore((s) => s.updateBusiness)
  const useBrand = useStore((s) => s.settings.useBrand !== false)
  const setSetting = useStore((s) => s.setSetting)
  const [url, setUrl] = useState(b.website?.url ?? '')
  const [busy, setBusy] = useState(false)
  const scan = async () => {
    if (!desktop?.scanWebsite || !url.trim()) return
    setBusy(true)
    const r = await desktop.scanWebsite(url.trim())
    setBusy(false)
    if (!r.ok) { toast.error('Couldn’t open that website'); return }
    const site = r.result
    const accent = b.brand?.accent && site.colors.includes(b.brand.accent) ? b.brand.accent : site.colors[0]
    update({
      website: { url: site.url, description: site.description, pages: site.pages, scannedAt: site.scannedAt },
      brand: { colors: site.colors, accent, font: site.font ?? undefined },
      logo: b.logo || site.logo || undefined,
    })
    toast.success(`Read ${site.pages.length} pages. Your tools are up to date`)
  }
  return (
    <Section title="Website & brand">
      <div className="space-y-4 p-5">
        <div className="flex gap-2">
          <div className="flex-1"><Input placeholder="yourbusiness.com.au" value={url} onChange={(e) => setUrl(e.target.value)} /></div>
          <Button variant="secondary" className="h-11" loading={busy} disabled={!desktop?.scanWebsite || !url.trim()} onClick={scan}><RefreshCw className="h-4 w-4" /> {b.website ? 'Read again' : 'Read website'}</Button>
        </div>
        <p className="text-[13px] text-muted">
          {b.website ? `Read ${b.website.pages.length} pages on ${new Date(b.website.scannedAt).toLocaleDateString('en-AU', { day: 'numeric', month: 'long' })}. Every AI tool uses this to learn your business.` : 'Add your website and every AI tool will learn your business from it.'}
        </p>
        {b.brand && (
          <>
            <div className="flex items-center justify-between rounded-xl border border-line px-4 py-3">
              <div><p className="text-[14px] font-medium">Use my brand colour and font</p><p className="text-[12.5px] text-muted">Matches the app to your website{b.brand.font ? ` (${b.brand.font.family})` : ''}</p></div>
              <Switch checked={useBrand} onChange={(v) => setSetting('useBrand', v)} label="Use brand" />
            </div>
            {useBrand && b.brand.colors.length > 1 && (
              <div>
                <p className="label mb-2">Accent colour</p>
                <div className="flex gap-2.5">
                  {b.brand.colors.map((c) => (
                    <button key={c} onClick={() => update({ brand: { ...b.brand!, accent: c } })} title={c} className={cn('h-9 w-9 rounded-full ring-offset-2 ring-offset-surface transition-shadow', (b.brand!.accent ?? b.brand!.colors[0]) === c ? 'ring-2 ring-ink' : 'ring-1 ring-inset ring-black/10')} style={{ background: c }} />
                  ))}
                </div>
              </div>
            )}
          </>
        )}
      </div>
    </Section>
  )
}

function BusinessSettings() {
  const b = useStore((s) => s.business)!
  const update = useStore((s) => s.updateBusiness)
  const [f, setF] = useState({ name: b.name, abn: b.abn, state: b.state, about: b.about ?? '', notes: b.notes })
  const dirty = f.name !== b.name || f.abn !== b.abn || f.state !== b.state || f.about !== (b.about ?? '') || f.notes !== b.notes
  return (
    <>
      <WebsiteSettings />
      <Section title="Business profile">
        <div className="space-y-4 p-5">
          <div className="flex items-center gap-4">
            <Avatar name={b.name} src={b.logo} size={56} />
            <label className="cursor-pointer">
              <input type="file" accept="image/*" className="hidden" onChange={(e) => {
                const file = e.target.files?.[0]; if (!file) return
                const r = new FileReader(); r.onload = () => { update({ logo: r.result as string }); toast.success('Logo updated') }; r.readAsDataURL(file)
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
  const nav = useNavigate()
  const reset = useStore((s) => s.resetEverything)
  const status = useUpdateStatus()
  const [confirm, setConfirm] = useState(false)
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
      <Section title="Data on this computer">
        <Row className="justify-between">
          <div><p className="text-[14px] font-medium">Delete everything and start again</p><p className="text-[12.5px] text-muted">Removes your account and business details from this computer.</p></div>
          <Button size="sm" variant="danger" onClick={() => setConfirm(true)}><Trash2 className="h-3.5 w-3.5" /> Delete</Button>
        </Row>
      </Section>
      <Sheet open={confirm} onClose={() => setConfirm(false)} title="Delete everything">
        <h2 className="text-[18px] font-semibold tracking-tightish">Delete everything?</h2>
        <p className="mt-1.5 text-[14px] text-muted">Your account and business details on this computer will be removed. This can’t be undone.</p>
        <div className="mt-6 flex gap-2">
          <Button variant="secondary" full onClick={() => setConfirm(false)}>Cancel</Button>
          <Button full className="!bg-bad !text-white" onClick={() => { reset(); setConfirm(false); nav('/welcome'); toast('Everything was deleted') }}>Delete</Button>
        </div>
      </Sheet>
    </>
  )
}
