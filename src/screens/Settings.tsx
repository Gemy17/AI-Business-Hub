import { useState } from 'react'
import { NavLink, useNavigate, useParams } from 'react-router-dom'
import { motion } from 'framer-motion'
import { Building2, CreditCard, Download, LogOut, Monitor, Moon, Palette, RefreshCw, Sun, User, Smartphone, Trash2 } from 'lucide-react'
import { Page, PageHeader } from './AppShell'
import { Section, Row } from '@/components/Bits'
import { ToolIcon } from '@/components/ToolIcon'
import { Avatar, Badge, Switch } from '@/components/ui/Controls'
import { Button } from '@/components/ui/Button'
import { Input, Textarea } from '@/components/ui/Input'
import { Sheet } from '@/components/ui/Sheet'
import { toast } from '@/components/ui/Toast'
import { useStore } from '@/lib/store'
import { APP_VERSION, useInstall } from '@/lib/system'
import { getTool } from '@/tools/registry'
import { cn, daysLeft } from '@/lib/cn'
import type { ThemePref } from '@/lib/types'

const TABS = [
  { slug: 'appearance', label: 'Appearance', icon: Palette },
  { slug: 'business', label: 'Business', icon: Building2 },
  { slug: 'account', label: 'Account', icon: User },
  { slug: 'billing', label: 'Billing', icon: CreditCard },
  { slug: 'app', label: 'App', icon: Smartphone },
]

export function SettingsPage() {
  const { '*': rest = '' } = useParams()
  const tab = TABS.find((t) => t.slug === rest.split('/')[0]) ?? TABS[0]!
  return (
    <Page>
      <PageHeader title="Settings" />
      <div className="flex flex-col gap-6 md:flex-row md:gap-10">
        <nav className="no-scrollbar -mx-4 flex gap-1 overflow-x-auto px-4 md:mx-0 md:w-48 md:shrink-0 md:flex-col md:px-0">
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
          {tab.slug === 'billing' && <Billing />}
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

function BusinessSettings() {
  const b = useStore((s) => s.business)!
  const update = useStore((s) => s.updateBusiness)
  const [f, setF] = useState({ name: b.name, abn: b.abn, state: b.state, notes: b.notes })
  const dirty = f.name !== b.name || f.abn !== b.abn || f.state !== b.state || f.notes !== b.notes
  return (
    <>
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
          <div className="flex flex-wrap gap-1.5">{b.buildTypes.map((t) => <Badge key={t}>{t}</Badge>)}<Badge>{b.teamSize}</Badge></div>
        </div>
      </Section>
      <Section title="Tell your AI tools about your business">
        <div className="space-y-3 p-5">
          <p className="text-[13.5px] text-muted">Anything you write here, every tool will know. For example: your service areas, how you price, your build process, or what makes you different.</p>
          <Textarea rows={6} placeholder="e.g. We build in the Sutherland Shire and St George. Most jobs are double-storey new homes, 6–9 months. We use Cbus for super and pay fortnightly…" value={f.notes} onChange={(e) => setF({ ...f, notes: e.target.value })} />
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
        <Row className="justify-between"><div><p className="text-[14px] font-medium">Email updates</p><p className="text-[12.5px] text-muted">A weekly summary from your tools</p></div><Switch checked={s.emailUpdates} onChange={(v) => setSetting('emailUpdates', v)} label="Email updates" /></Row>
        <Row className="justify-between"><div><p className="text-[14px] font-medium">Push notifications</p><p className="text-[12.5px] text-muted">When a tool needs you</p></div><Switch checked={s.pushNotifications} onChange={(v) => setSetting('pushNotifications', v)} label="Push notifications" /></Row>
      </Section>
      <Button variant="secondary" onClick={() => { logOut(); toast('Logged out') }}><LogOut className="h-4 w-4" /> Log out</Button>
    </>
  )
}

function Billing() {
  const subs = useStore((s) => s.subscriptions)
  const payment = useStore((s) => s.payment)
  const total = subs.reduce((a, s) => a + (getTool(s.toolId)?.price ?? 0), 0)
  return (
    <>
      <Section title="Your plan" action={<span className="text-[13px] font-semibold tabular-nums">${total}/month</span>}>
        {subs.length === 0 && <Row><p className="text-[14px] text-muted">No tools yet.</p></Row>}
        {subs.map((s) => {
          const t = getTool(s.toolId)!
          return (
            <Row key={s.toolId}>
              <ToolIcon id={t.id} size={34} />
              <div className="flex-1"><p className="text-[14px] font-medium">{t.name}</p><p className="text-[12.5px] text-muted">{s.status === 'trial' ? `Free trial, ${daysLeft(s.trialEndsAt)} days left` : 'Active'}</p></div>
              <span className="text-[14px] tabular-nums text-muted">${t.price}/mo</span>
            </Row>
          )
        })}
      </Section>
      <Section title="Payment method">
        <Row>
          <span className="grid h-9 w-12 place-items-center rounded-md bg-ink text-[10px] font-bold uppercase tracking-wide text-bg">{payment?.brand ?? 'Card'}</span>
          <div className="flex-1">{payment ? <><p className="text-[14px] font-medium">•••• {payment.last4}</p><p className="text-[12.5px] text-muted">Expires {payment.expiry.replace(/\s/g, '')}</p></> : <p className="text-[14px] text-muted">No card added</p>}</div>
          <Button size="sm" variant="secondary" onClick={() => toast.info('Real payments get switched on before launch')}>{payment ? 'Update' : 'Add card'}</Button>
        </Row>
      </Section>
      <p className="text-[12.5px] text-faint">Prices are placeholders. Bundles for several tools will be cheaper.</p>
    </>
  )
}

function AppSettings() {
  const install = useInstall()
  const nav = useNavigate()
  const reset = useStore((s) => s.resetEverything)
  const [checking, setChecking] = useState(false)
  const [confirm, setConfirm] = useState(false)
  return (
    <>
      <Section title="Install on this device">
        <div className="flex flex-wrap items-center gap-4 p-5">
          <span className="grid h-11 w-11 place-items-center rounded-xl bg-accent/10 text-accent"><Download className="h-5 w-5" /></span>
          <div className="min-w-0 flex-1">
            <p className="text-[14.5px] font-semibold">{install.installed ? 'Installed' : 'Get the app'}</p>
            <p className="text-[13px] text-muted">{install.installed ? 'You’re using the installed app. It updates itself.' : 'Opens in its own window, works offline, and updates itself.'}</p>
          </div>
          {!install.installed && (
            <Button onClick={async () => { if (install.canPrompt) await install.install(); else toast.info(install.manualSteps) }}>Install</Button>
          )}
        </div>
      </Section>
      <Section title="Updates">
        <Row className="justify-between">
          <div><p className="text-[14px] font-medium">Version {APP_VERSION}</p><p className="text-[12.5px] text-muted">New versions install automatically in the background.</p></div>
          <Button size="sm" variant="secondary" loading={checking} onClick={async () => {
            setChecking(true)
            const reg = await navigator.serviceWorker?.getRegistration().catch(() => undefined)
            await reg?.update().catch(() => {})
            setTimeout(() => { setChecking(false); toast.success('You’re on the latest version') }, 900)
          }}><RefreshCw className="h-3.5 w-3.5" /> Check now</Button>
        </Row>
      </Section>
      <Section title="Demo">
        <Row className="justify-between">
          <div><p className="text-[14px] font-medium">Start again from the beginning</p><p className="text-[12.5px] text-muted">Clears everything on this device and shows the intro again.</p></div>
          <Button size="sm" variant="danger" onClick={() => setConfirm(true)}><Trash2 className="h-3.5 w-3.5" /> Reset</Button>
        </Row>
      </Section>
      <Sheet open={confirm} onClose={() => setConfirm(false)} title="Reset app">
        <h2 className="text-[18px] font-semibold tracking-tightish">Reset everything?</h2>
        <p className="mt-1.5 text-[14px] text-muted">Your account, business details and sample data on this device will be cleared.</p>
        <div className="mt-6 flex gap-2">
          <Button variant="secondary" full onClick={() => setConfirm(false)}>Cancel</Button>
          <Button full className="!bg-bad !text-white" onClick={() => { reset(); setConfirm(false); nav('/welcome'); toast('App reset') }}>Reset</Button>
        </div>
      </Sheet>
    </>
  )
}
