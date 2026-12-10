import { useNavigate } from 'react-router-dom'
import { motion, AnimatePresence } from 'framer-motion'
import { ArrowRight, Bell, Check, ChevronRight, Lock } from 'lucide-react'
import { Page } from './AppShell'
import { NotificationItem } from '@/components/NotificationItem'
import { ToolIcon } from '@/components/ToolIcon'
import { Avatar, Badge, Empty } from '@/components/ui/Controls'
import { useStore } from '@/lib/store'
import { greeting } from '@/lib/system'
import { TOOLS } from '@/tools/registry'
import { cn } from '@/lib/cn'

const rise = (i: number) => ({ initial: { opacity: 0, y: 10 }, animate: { opacity: 1, y: 0 }, transition: { delay: 0.05 * i, duration: 0.45, ease: [0.22, 1, 0.36, 1] as const } })

function Card({ title, action, children, className, i = 0 }: { title?: string; action?: React.ReactNode; children: React.ReactNode; className?: string; i?: number }) {
  return (
    <motion.section {...rise(i)} className={cn('card overflow-hidden', className)}>
      {title && (
        <div className="flex items-center justify-between gap-3 px-6 pb-1 pt-5">
          <h2 className="text-[15px] font-semibold tracking-tightish">{title}</h2>
          {action}
        </div>
      )}
      {children}
    </motion.section>
  )
}

function Stat({ label, value, note, locked, i }: { label: string; value: string; note: string; locked?: boolean; i: number }) {
  return (
    <motion.div {...rise(i)} className="card p-6">
      <p className="flex items-center gap-1.5 text-[13px] font-medium text-muted">{label}{locked && <Lock className="h-3 w-3 text-faint" />}</p>
      <p className={cn('mt-3 text-[30px] font-semibold leading-none tracking-[-0.03em] tabular-nums', locked && 'text-faint')}>{value}</p>
      <p className="mt-3 text-[12.5px] text-muted">{note}</p>
    </motion.div>
  )
}

export function Dashboard() {
  const nav = useNavigate()
  const business = useStore((s) => s.business)!
  const user = useStore((s) => s.account?.user)
  const notifications = useStore((s) => s.notifications)
  const waitlist = useStore((s) => s.waitlist)

  const unread = notifications.filter((n) => !n.read).length
  const setup = [
    { label: 'Create your account', done: true, to: '/settings/account' },
    { label: 'Add your business details', done: true, to: '/settings/business' },
    { label: 'Add your ABN', done: business.abn.replace(/\D/g, '').length === 11, to: '/settings/business' },
    { label: 'Upload your logo', done: !!business.logo, to: '/settings/business' },
    { label: 'Tell your AI about how you work', done: business.notes.trim().length > 20, to: '/settings/business' },
  ]
  const doneCount = setup.filter((s) => s.done).length
  const pct = doneCount / setup.length
  const nextTools = TOOLS.filter((t) => t.next)

  return (
    <Page>
      {/* Header */}
      <motion.div {...rise(0)} className="mb-9 flex items-center gap-5">
        <Avatar name={business.name} src={business.logo} size={60} className="!rounded-2xl" />
        <div className="min-w-0">
          <p className="text-[14px] text-muted">{greeting()}, {user?.name.split(' ')[0]}</p>
          <h1 className="mt-0.5 truncate text-[32px] font-semibold leading-tight tracking-[-0.03em]">{business.name}</h1>
        </div>
      </motion.div>

      {/* Stats: only real numbers */}
      <div className="grid grid-cols-3 gap-4">
        <Stat i={1} label="Team size" value={business.teamSize.replace(' people', '') || '—'} note="From your business profile" />
        <Stat i={2} label="Revenue this month" value="—" note="Shows once Bookkeeping AI is connected" locked />
        <Stat i={3} label="Income this month" value="—" note="Shows once Bookkeeping AI is connected" locked />
      </div>

      <div className="mt-4 grid grid-cols-5 gap-4">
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
          <div className="px-6 pb-2 pt-3">
            <div className="h-1.5 overflow-hidden rounded-full bg-line"><motion.div className="h-full rounded-full bg-accent" initial={{ width: 0 }} animate={{ width: `${pct * 100}%` }} transition={{ delay: 0.3, duration: 0.8, ease: [0.22, 1, 0.36, 1] }} /></div>
          </div>
          <ul className="pb-2">
            {setup.map((s) => (
              <li key={s.label}>
                <button onClick={() => nav(s.to)} disabled={s.done} className="group flex w-full items-center gap-3 px-6 py-2.5 text-left transition-colors enabled:hover:bg-subtle">
                  <span className={cn('grid h-5 w-5 shrink-0 place-items-center rounded-full transition-colors', s.done ? 'bg-ink text-bg' : 'border-[1.5px] border-line')}>{s.done && <Check className="h-3 w-3" strokeWidth={3} />}</span>
                  <span className={cn('flex-1 text-[14px]', s.done ? 'text-muted line-through decoration-line' : 'font-medium')}>{s.label}</span>
                  {!s.done && <ChevronRight className="h-4 w-4 text-faint transition-transform group-hover:translate-x-0.5" />}
                </button>
              </li>
            ))}
          </ul>
        </Card>
      </div>

      <div className="mt-4 grid grid-cols-5 gap-4">
        {/* Business summary */}
        <Card i={6} className="col-span-3" title="Your business" action={<button onClick={() => nav('/settings/business')} className="text-[13px] font-medium text-muted hover:text-ink">Edit</button>}>
          <dl className="grid grid-cols-2 gap-x-6 gap-y-4 px-6 pb-6 pt-4 text-[14px]">
            <div><dt className="text-[12.5px] text-muted">ABN</dt><dd className="mt-0.5 font-medium">{business.abn || <span className="text-faint">Not added</span>}</dd></div>
            <div><dt className="text-[12.5px] text-muted">State</dt><dd className="mt-0.5 font-medium">{business.state}</dd></div>
            <div><dt className="text-[12.5px] text-muted">Builds</dt><dd className="mt-0.5 font-medium">{business.buildTypes.join(', ')}</dd></div>
            <div><dt className="text-[12.5px] text-muted">Uses</dt><dd className="mt-0.5 font-medium">{business.currentTools.join(', ')}</dd></div>
          </dl>
        </Card>

        {/* Tools on the way */}
        <Card i={7} className="col-span-2" title="Your AI tools" action={<button onClick={() => nav('/tools')} className="text-[13px] font-medium text-muted hover:text-ink">All tools</button>}>
          <div className="px-6 pb-6 pt-3">
            <p className="text-[13.5px] text-muted">Being built now. They’ll appear here when they’re ready.</p>
            <div className="mt-4 space-y-2.5">
              {nextTools.map((t) => (
                <div key={t.id} className="flex items-center gap-3">
                  <ToolIcon id={t.id} size={34} muted />
                  <div className="min-w-0 flex-1"><p className="text-[14px] font-semibold tracking-tightish">{t.name}</p><p className="truncate text-[12.5px] text-muted">{t.tagline}</p></div>
                  {waitlist.includes(t.id) && <Bell className="h-3.5 w-3.5 text-accent" aria-label="You’ll be notified" />}
                </div>
              ))}
            </div>
          </div>
        </Card>
      </div>
    </Page>
  )
}
