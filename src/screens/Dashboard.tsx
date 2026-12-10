import { useNavigate } from 'react-router-dom'
import { motion, AnimatePresence } from 'framer-motion'
import { ArrowRight, Bell, Check, ChevronRight, Lock } from 'lucide-react'
import { Page } from './AppShell'
import { NotificationItem } from '@/components/NotificationItem'
import { PinnedWidgets } from '@/components/ToolWidget'
import { ToolIcon } from '@/components/ToolIcon'
import { Avatar, Badge, Empty } from '@/components/ui/Controls'
import { useStore } from '@/lib/store'
import { greeting, useBrandTheme, useIsDark } from '@/lib/system'
import { darken, isBold, textOn, type Theme } from '@/lib/theme'
import { TOOLS } from '@/tools/registry'
import { cn } from '@/lib/cn'

const rise = (i: number) => ({ initial: { opacity: 0, y: 10 }, animate: { opacity: 1, y: 0 }, transition: { delay: 0.05 * i, duration: 0.45, ease: [0.22, 1, 0.36, 1] as const } })

function Card({ title, action, children, className, i = 0 }: { title?: string; action?: React.ReactNode; children: React.ReactNode; className?: string; i?: number }) {
  return (
    <motion.section {...rise(i)} className={cn('card overflow-hidden', className)}>
      {title && (
        <div className="flex items-center justify-between gap-3 px-7 pb-1 pt-6">
          <h2 className="text-[17px] font-semibold tracking-tightish">{title}</h2>
          {action}
        </div>
      )}
      {children}
    </motion.section>
  )
}

function Stat({ label, value, note, locked, i }: { label: string; value: string; note: string; locked?: boolean; i: number }) {
  return (
    <motion.div {...rise(i)} className="card p-7">
      <p className="flex items-center gap-1.5 text-[14px] font-medium text-muted">{label}{locked && <Lock className="h-3 w-3 text-faint" />}</p>
      <p className={cn('mt-4 text-[38px] font-semibold leading-none tracking-[-0.03em] tabular-nums', locked && 'text-faint')}>{value}</p>
      <p className="mt-4 text-[13.5px] text-muted">{note}</p>
    </motion.div>
  )
}

/** Big banner in the business's own colours, with the photo from the top of their website. */
function BrandBanner({ theme, dark, name, logo, hello }: { theme: Theme; dark: boolean; name: string; logo?: string; hello: string }) {
  const p = dark ? theme.dark : theme.light
  let colour = isBold(p.nav) ? p.nav : isBold(p.bg) ? p.bg : p.accent
  if (colour === p.bg) colour = darken(colour, 0.12)
  const ink = textOn(colour)
  const img = theme.banner?.image
  const line = theme.banner?.title
  return (
    <motion.div {...rise(0)} className="relative mb-8 flex min-h-[230px] items-end overflow-hidden rounded-3xl shadow-card" style={{ background: colour, color: ink }}>
      {img && (
        <>
          <motion.img initial={{ scale: 1.06, opacity: 0 }} animate={{ scale: 1, opacity: 1 }} transition={{ duration: 1.1, ease: [0.22, 1, 0.36, 1] }} src={img} alt="" className="absolute inset-y-0 right-0 h-full w-[62%] object-cover" />
          <div className="absolute inset-0" style={{ background: `linear-gradient(90deg, ${colour} 0%, ${colour} 38%, ${colour}cc 52%, ${colour}00 80%)` }} />
        </>
      )}
      <div className="relative flex items-center gap-6 p-9">
        <span className="rounded-[22px] p-1" style={{ background: ink === '#FFFFFF' ? 'rgb(255 255 255 / 0.18)' : 'rgb(0 0 0 / 0.06)' }}><Avatar name={name} src={logo} size={76} className="!rounded-[18px]" /></span>
        <div className="min-w-0 max-w-[560px]">
          <p className="text-[16px] opacity-80">{hello}</p>
          <h1 className="mt-0.5 truncate text-[40px] font-semibold leading-tight tracking-[-0.03em]">{name}</h1>
          {line && <p className="mt-1.5 line-clamp-2 text-[15px] opacity-85">{line}</p>}
        </div>
      </div>
    </motion.div>
  )
}

export function Dashboard() {
  const nav = useNavigate()
  const business = useStore((s) => s.business)!
  const user = useStore((s) => s.account?.user)
  const notifications = useStore((s) => s.notifications)
  const waitlist = useStore((s) => s.waitlist)

  const theme = useBrandTheme()
  const dark = useIsDark()
  const design = useStore((s) => s.settings.design)
  const unread = notifications.filter((n) => !n.read).length
  const setup = [
    { label: 'Create your account', done: true, to: '/settings/account' },
    { label: 'Add your business details', done: true, to: '/settings/business' },
    { label: 'Add your website', done: !!business.website, to: '/settings/business' },
    { label: 'Add your ABN', done: business.abn.replace(/\D/g, '').length === 11, to: '/settings/business' },
    { label: 'Match the Hub to your brand', done: design === 'business', to: '/settings/appearance' },
    { label: 'Upload your logo', done: !!business.logo, to: '/settings/business' },
    { label: 'Tell your AI about how you work', done: business.notes.trim().length > 20, to: '/settings/business' },
  ]
  const doneCount = setup.filter((s) => s.done).length
  const pct = doneCount / setup.length
  const subs = useStore((s) => s.subscriptions)
  const mine = TOOLS.filter((t) => subs.some((x) => x.toolId === t.id))
  const shown = [...mine, ...TOOLS.filter((t) => !mine.includes(t) && (t.status === 'available' || t.next))].slice(0, 3)

  return (
    <Page>
      {/* Header */}
      {theme?.banner ? <BrandBanner theme={theme} dark={dark} name={business.name} logo={business.logo} hello={`${greeting()}, ${user?.name.split(' ')[0] ?? ''}`} /> : (
      <motion.div {...rise(0)} className="mb-10 flex items-center gap-6">
        <Avatar name={business.name} src={business.logo} size={76} className="!rounded-[22px]" />
        <div className="min-w-0">
          <p className="text-[16px] text-muted">{greeting()}, {user?.name.split(' ')[0]}</p>
          <h1 className="mt-0.5 truncate text-[40px] font-semibold leading-tight tracking-[-0.03em]">{business.name}</h1>
        </div>
      </motion.div>
      )}

      {/* Stats: only real numbers */}
      <div className="grid grid-cols-3 gap-5">
        <Stat i={1} label="Team size" value={business.teamSize.replace(' people', '') || '—'} note="From your business profile" />
        <Stat i={2} label="Revenue this month" value="—" note="Shows once Bookkeeping AI is connected" locked />
        <Stat i={3} label="Income this month" value="—" note="Shows once Bookkeeping AI is connected" locked />
      </div>

      <PinnedWidgets />

      <div className="mt-5 grid grid-cols-5 gap-5">
        {/* Notifications */}
        <Card i={4} className="col-span-3" title="Notifications" action={unread > 0 ? <Badge tone="accent">{unread} new</Badge> : undefined}>
          {notifications.length ? (
            <ul className="mt-2 border-t border-line"><AnimatePresence initial={false}>{notifications.slice(0, 5).map((n, i) => <NotificationItem key={n.id} n={n} index={i} />)}</AnimatePresence></ul>
          ) : (
            <Empty icon={<Bell className="h-5 w-5" />} title="You’re all caught up" body="When a tool needs something from you, it’ll show up here." />
          )}
          {notifications.length > 5 && (
            <button onClick={() => nav('/notifications')} className="flex w-full items-center justify-center gap-1.5 border-t border-line py-3 text-[13.5px] font-medium text-muted hover:bg-subtle hover:text-ink">See all <ArrowRight className="h-3.5 w-3.5" /></button>
          )}
        </Card>

        {/* Setup checklist */}
        <Card i={5} className="col-span-2" title="Finish setting up" action={<span className="text-[13px] font-medium tabular-nums text-muted">{doneCount} of {setup.length}</span>}>
          <div className="px-7 pb-2 pt-4">
            <div className="h-1.5 overflow-hidden rounded-full bg-line"><motion.div className="h-full rounded-full bg-accent" initial={{ width: 0 }} animate={{ width: `${pct * 100}%` }} transition={{ delay: 0.3, duration: 0.8, ease: [0.22, 1, 0.36, 1] }} /></div>
          </div>
          <ul className="pb-2">
            {setup.map((s) => (
              <li key={s.label}>
                <button onClick={() => nav(s.to)} disabled={s.done} className="group flex w-full items-center gap-3.5 px-7 py-3 text-left transition-colors enabled:hover:bg-subtle">
                  <span className={cn('grid h-5 w-5 shrink-0 place-items-center rounded-full transition-colors', s.done ? 'bg-ink text-bg' : 'border-[1.5px] border-line')}>{s.done && <Check className="h-3 w-3" strokeWidth={3} />}</span>
                  <span className={cn('flex-1 text-[15px]', s.done ? 'text-muted line-through decoration-line' : 'font-medium')}>{s.label}</span>
                  {!s.done && <ChevronRight className="h-4 w-4 text-faint transition-transform group-hover:translate-x-0.5" />}
                </button>
              </li>
            ))}
          </ul>
        </Card>
      </div>

      <div className="mt-5 grid grid-cols-5 gap-5">
        {/* Business summary */}
        <Card i={6} className="col-span-3" title="Your business" action={<button onClick={() => nav('/settings/business')} className="text-[13px] font-medium text-muted hover:text-ink">Edit</button>}>
          <dl className="grid grid-cols-2 gap-x-6 gap-y-5 px-7 pb-7 pt-5 text-[15px]">
            <div><dt className="text-[13px] text-muted">Industry</dt><dd className="mt-1 font-medium">{business.industry}</dd></div>
            <div><dt className="text-[13px] text-muted">Based in</dt><dd className="mt-1 font-medium">{business.state === 'AUS' ? 'Australia-wide' : business.state}</dd></div>
            <div className="col-span-2"><dt className="text-[13px] text-muted">{business.buildTypes.length ? 'Builds' : 'What you do'}</dt><dd className="mt-1 font-medium">{business.buildTypes.length ? business.buildTypes.join(', ') : business.about || <span className="text-faint">Not added</span>}</dd></div>
            <div><dt className="text-[13px] text-muted">ABN</dt><dd className="mt-1 font-medium">{business.abn || <span className="text-faint">Not added</span>}</dd></div>
            <div><dt className="text-[13px] text-muted">Uses</dt><dd className="mt-1 font-medium">{business.currentTools.join(', ')}</dd></div>
          </dl>
        </Card>

        {/* Tools on the way */}
        <Card i={7} className="col-span-2" title="Your tools" action={<button onClick={() => nav('/tools')} className="text-[13px] font-medium text-muted hover:text-ink">All tools</button>}>
          <div className="px-7 pb-7 pt-3">
            <p className="text-[14.5px] text-muted">{mine.length ? 'Open a tool, or pin its cards to this dashboard.' : 'Every tool comes with a 14-day free trial.'}</p>
            <div className="mt-4 space-y-1">
              {shown.map((t) => (
                <button key={t.id} onClick={() => nav(t.status === 'available' ? `/tools/${t.id}` : '/tools')} className="-mx-3 flex w-[calc(100%+24px)] items-center gap-3.5 rounded-xl px-3 py-2.5 text-left transition-colors hover:bg-subtle">
                  <ToolIcon id={t.id} size={40} muted={t.status !== 'available'} />
                  <div className="min-w-0 flex-1"><p className="text-[15px] font-semibold tracking-tightish">{t.name}</p><p className="truncate text-[13px] text-muted">{subs.some((x) => x.toolId === t.id) ? 'Open' : t.status === 'available' ? '14-day free trial' : 'Coming soon'}</p></div>
                  {waitlist.includes(t.id) && t.status !== 'available' ? <Bell className="h-4 w-4 text-accent" aria-label="You’ll be notified" /> : <ChevronRight className="h-4 w-4 text-faint" />}
                </button>
              ))}
            </div>
          </div>
        </Card>
      </div>
    </Page>
  )
}
