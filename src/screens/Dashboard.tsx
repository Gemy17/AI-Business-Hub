import { useNavigate } from 'react-router-dom'
import { motion, AnimatePresence } from 'framer-motion'
import { ArrowRight, Bell, Plus } from 'lucide-react'
import { Page } from './AppShell'
import { BarChart, Section, Stat } from '@/components/Bits'
import { NotificationItem } from '@/components/NotificationItem'
import { ToolIcon } from '@/components/ToolIcon'
import { Avatar, Badge, Empty } from '@/components/ui/Controls'
import { Button } from '@/components/ui/Button'
import { useStore } from '@/lib/store'
import { greeting } from '@/lib/system'
import { getTool } from '@/tools/registry'
import { daysLeft, money } from '@/lib/cn'

export function Dashboard() {
  const nav = useNavigate()
  const business = useStore((s) => s.business)!
  const user = useStore((s) => s.account?.user)
  const employees = useStore((s) => s.employees)
  const finances = useStore((s) => s.finances)
  const notifications = useStore((s) => s.notifications)
  const subs = useStore((s) => s.subscriptions)

  const cur = finances.at(-1)
  const prev = finances.at(-2)
  const revenue = cur?.revenue ?? 0
  const income = cur ? cur.revenue - cur.expenses : 0
  const prevIncome = prev ? prev.revenue - prev.expenses : 0
  const ytd = finances.slice(-6).reduce((a, f) => a + f.revenue, 0)
  const pct = (a: number, b: number) => (b ? ((a - b) / b) * 100 : 0)
  const feed = notifications.slice(0, 5)
  const unread = notifications.filter((n) => !n.read).length
  const trial = subs.find((s) => s.status === 'trial')

  return (
    <Page wide>
      <motion.div initial={{ opacity: 0, y: 6 }} animate={{ opacity: 1, y: 0 }} className="mb-7 flex flex-wrap items-center justify-between gap-4 sm:mb-9">
        <div className="flex items-center gap-4">
          <Avatar name={business.name} src={business.logo} size={52} className="hidden sm:grid" />
          <div>
            <p className="text-[14px] text-muted">{greeting()}, {user?.name.split(' ')[0]}</p>
            <h1 className="h1 mt-0.5">{business.name}</h1>
          </div>
        </div>
        {trial && (
          <Badge tone="accent" className="!h-7 !px-3 !text-[12.5px]">Free trial · {daysLeft(trial.trialEndsAt)} days left</Badge>
        )}
      </motion.div>

      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <Stat label="Employees" value={String(employees.length)} sub="on the team" />
        <Stat label="Revenue this month" value={money(revenue)} trend={pct(revenue, prev?.revenue ?? 0)} sub="vs last month" delay={0.05} />
        <Stat label="Income this month" value={money(income)} trend={pct(income, prevIncome)} sub="after costs" delay={0.1} />
        <Stat label="Revenue, last 6 months" value={money(ytd, true)} sub="total invoiced" delay={0.15} />
      </div>
      <p className="mt-2 text-right text-[12px] text-faint">Sample figures until Bookkeeping AI is connected</p>

      <div className="mt-5 grid gap-5 lg:grid-cols-5">
        <Section
          className="lg:col-span-3"
          title="Notifications"
          action={unread > 0 ? <Badge tone="accent">{unread} new</Badge> : undefined}
        >
          {feed.length ? (
            <ul><AnimatePresence initial={false}>{feed.map((n, i) => <NotificationItem key={n.id} n={n} index={i} />)}</AnimatePresence></ul>
          ) : (
            <Empty icon={<Bell className="h-5 w-5" />} title="You’re all caught up" body="When a tool needs something from you, it’ll show up here." />
          )}
          {notifications.length > 0 && (
            <button onClick={() => nav('/notifications')} className="flex w-full items-center justify-center gap-1.5 border-t border-line py-3 text-[13.5px] font-medium text-muted transition-colors hover:bg-subtle hover:text-ink">
              See all notifications <ArrowRight className="h-3.5 w-3.5" />
            </button>
          )}
        </Section>

        <div className="space-y-5 lg:col-span-2">
          <Section title="Revenue" action={<span className="text-[12.5px] text-muted">Last 12 months</span>}>
            <div className="px-5 pb-4 pt-6">
              <BarChart data={finances.map((f) => ({ label: new Date(f.month + '-01').toLocaleDateString('en-AU', { month: 'narrow' }), value: f.revenue }))} format={(n) => money(n, true)} />
            </div>
          </Section>

          <Section title="My tools" action={<button onClick={() => nav('/tools')} className="text-[13px] font-medium text-muted hover:text-ink">All tools</button>}>
            <div className="p-2">
              {subs.map((s) => {
                const t = getTool(s.toolId)
                if (!t) return null
                return (
                  <motion.button key={t.id} whileTap={{ scale: 0.98 }} onClick={() => nav(`/tools/${t.id}`)} className="flex w-full items-center gap-3 rounded-xl p-3 text-left transition-colors hover:bg-subtle">
                    <ToolIcon id={t.id} size={38} />
                    <div className="min-w-0 flex-1"><p className="text-[14px] font-semibold tracking-tightish">{t.name}</p><p className="truncate text-[12.5px] text-muted">{t.tagline}</p></div>
                    <ArrowRight className="h-4 w-4 text-faint" />
                  </motion.button>
                )
              })}
              <Button variant="ghost" full className="mt-1 !justify-start !px-3 text-muted" onClick={() => nav('/tools')}>
                <span className="grid h-[38px] w-[38px] place-items-center rounded-[10px] border border-dashed border-line"><Plus className="h-4 w-4" /></span> Add a tool
              </Button>
            </div>
          </Section>
        </div>
      </div>
    </Page>
  )
}
