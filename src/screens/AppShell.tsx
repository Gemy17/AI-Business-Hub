import { NavLink, Outlet, useLocation, useNavigate } from 'react-router-dom'
import { AnimatePresence, motion } from 'framer-motion'
import { Bell, Download, Home, LayoutGrid, Settings } from 'lucide-react'
import { Logo, LogoMark } from '@/components/Logo'
import { ToolIcon } from '@/components/ToolIcon'
import { Avatar } from '@/components/ui/Controls'
import { toast } from '@/components/ui/Toast'
import { useStore } from '@/lib/store'
import { useInstall } from '@/lib/system'
import { getTool } from '@/tools/registry'
import { cn } from '@/lib/cn'

const NAV = [
  { to: '/', label: 'Home', icon: Home, end: true },
  { to: '/tools', label: 'Tools', icon: LayoutGrid },
  { to: '/notifications', label: 'Notifications', short: 'Alerts', icon: Bell },
  { to: '/settings', label: 'Settings', icon: Settings },
]

export function useUnread() {
  return useStore((s) => s.notifications.filter((n) => !n.read).length)
}

export function AppShell() {
  const location = useLocation()
  const nav = useNavigate()
  const business = useStore((s) => s.business)!
  const user = useStore((s) => s.account?.user)
  const subs = useStore((s) => s.subscriptions)
  const unread = useUnread()
  const install = useInstall()
  const pageKey = location.pathname.startsWith('/tools/') ? '/tools/' + location.pathname.split('/')[2] : location.pathname.split('/').slice(0, 2).join('/')

  const doInstall = async () => {
    if (install.canPrompt) await install.install()
    else toast.info(install.manualSteps)
  }

  return (
    <div className="flex min-h-full">
      {/* Sidebar (computer / tablet) */}
      <aside className="sticky top-0 hidden h-screen w-[248px] shrink-0 flex-col border-r border-line bg-subtle/60 md:flex">
        <div className="px-5 pb-2 pt-5"><Logo /></div>
        <button onClick={() => nav('/settings/business')} className="mx-3 mt-3 flex items-center gap-3 rounded-xl px-2 py-2 text-left transition-colors hover:bg-ink/[0.04]">
          <Avatar name={business.name} src={business.logo} size={34} />
          <div className="min-w-0"><p className="truncate text-[14px] font-semibold tracking-tightish">{business.name}</p><p className="text-[12px] text-muted">{business.state} · Builder</p></div>
        </button>
        <nav className="mt-4 space-y-0.5 px-3">
          {NAV.map((n) => (
            <NavLink key={n.to} to={n.to} end={n.end} className={({ isActive }) => cn('group relative flex h-9 items-center gap-3 rounded-lg px-3 text-[14px] font-medium transition-colors', isActive ? 'text-ink' : 'text-muted hover:text-ink')}>
              {({ isActive }) => (
                <>
                  {isActive && <motion.span layoutId="side-active" className="absolute inset-0 rounded-lg bg-surface shadow-card ring-1 ring-line" transition={{ type: 'spring', stiffness: 500, damping: 40 }} />}
                  <n.icon className="relative h-[18px] w-[18px]" strokeWidth={isActive ? 2.2 : 1.9} />
                  <span className="relative flex-1">{n.label}</span>
                  {n.to === '/notifications' && unread > 0 && <span className="relative grid h-5 min-w-5 place-items-center rounded-full bg-accent px-1.5 text-[11px] font-semibold text-accent-ink">{unread}</span>}
                </>
              )}
            </NavLink>
          ))}
        </nav>
        {subs.length > 0 && (
          <div className="mt-6 px-3">
            <p className="px-3 pb-1.5 text-[11.5px] font-semibold uppercase tracking-[0.06em] text-faint">My tools</p>
            {subs.map((s) => {
              const t = getTool(s.toolId)
              if (!t) return null
              return (
                <NavLink key={t.id} to={`/tools/${t.id}`} className={({ isActive }) => cn('flex h-9 items-center gap-2.5 rounded-lg px-3 text-[14px] font-medium transition-colors', isActive ? 'bg-ink/[0.05] text-ink' : 'text-muted hover:text-ink')}>
                  <ToolIcon id={t.id} size={22} /> {t.name}
                </NavLink>
              )
            })}
          </div>
        )}
        <div className="mt-auto space-y-2 p-3">
          {!install.installed && (
            <button onClick={doInstall} className="flex w-full items-center gap-3 rounded-xl border border-line bg-surface px-3 py-2.5 text-left shadow-card transition-colors hover:bg-subtle">
              <span className="grid h-8 w-8 place-items-center rounded-lg bg-accent/10 text-accent"><Download className="h-4 w-4" /></span>
              <span><span className="block text-[13px] font-semibold">Install the app</span><span className="block text-[12px] text-muted">Open it from your desktop</span></span>
            </button>
          )}
          <button onClick={() => nav('/settings/account')} className="flex w-full items-center gap-2.5 rounded-xl px-2 py-2 text-left hover:bg-ink/[0.04]">
            <Avatar name={user?.name ?? ''} size={28} className="!rounded-full" />
            <div className="min-w-0"><p className="truncate text-[13px] font-medium">{user?.name}</p><p className="truncate text-[12px] text-muted">{user?.email}</p></div>
          </button>
        </div>
      </aside>

      <div className="flex min-w-0 flex-1 flex-col">
        {/* Top bar (phones) */}
        <header className="sticky top-0 z-30 flex items-center justify-between border-b border-line bg-bg/80 px-4 py-3 backdrop-blur-xl md:hidden">
          <button onClick={() => nav('/settings/business')} className="flex items-center gap-2.5">
            {business.logo ? <Avatar name={business.name} src={business.logo} size={30} /> : <LogoMark size={30} />}
            <span className="text-[15px] font-semibold tracking-tightish">{business.name}</span>
          </button>
          <button onClick={() => nav('/notifications')} className="relative rounded-full p-2 hover:bg-subtle" aria-label="Notifications">
            <Bell className="h-5 w-5" />
            {unread > 0 && <span className="absolute right-1.5 top-1.5 h-2 w-2 rounded-full bg-accent ring-2 ring-bg" />}
          </button>
        </header>

        <main className="flex-1 pb-24 md:pb-0">
          <AnimatePresence mode="wait" initial={false}>
            <motion.div key={pageKey} initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y: -4, transition: { duration: 0.12 } }} transition={{ duration: 0.28, ease: [0.22, 1, 0.36, 1] }}>
              <Outlet />
            </motion.div>
          </AnimatePresence>
        </main>

        {/* Bottom tabs (phones) */}
        <nav className="fixed inset-x-0 bottom-0 z-30 border-t border-line bg-bg/85 pb-safe backdrop-blur-xl md:hidden">
          <div className="grid grid-cols-4">
            {NAV.map((n) => (
              <NavLink key={n.to} to={n.to} end={n.end} className={({ isActive }) => cn('relative flex flex-col items-center gap-1 pb-2 pt-2.5 text-[11px] font-medium transition-colors', isActive ? 'text-ink' : 'text-faint')}>
                {({ isActive }) => (
                  <>
                    <motion.span animate={{ scale: isActive ? 1.06 : 1 }} className="relative">
                      <n.icon className="h-[22px] w-[22px]" strokeWidth={isActive ? 2.2 : 1.8} />
                      {n.to === '/notifications' && unread > 0 && <span className="absolute -right-2 -top-1 grid h-4 min-w-4 place-items-center rounded-full bg-accent px-1 text-[10px] font-semibold text-accent-ink">{unread}</span>}
                    </motion.span>
                    {n.short ?? n.label}
                  </>
                )}
              </NavLink>
            ))}
          </div>
        </nav>
      </div>
    </div>
  )
}

export function PageHeader({ title, sub, action }: { title: string; sub?: React.ReactNode; action?: React.ReactNode }) {
  return (
    <div className="mb-6 flex flex-wrap items-end justify-between gap-4 sm:mb-8">
      <div>
        <h1 className="h1">{title}</h1>
        {sub && <p className="mt-1.5 text-[15px] text-muted">{sub}</p>}
      </div>
      {action}
    </div>
  )
}

export const Page = ({ children, wide }: { children: React.ReactNode; wide?: boolean }) => (
  <div className={cn('mx-auto w-full px-4 py-6 sm:px-6 sm:py-10 lg:px-10', wide ? 'max-w-6xl' : 'max-w-5xl')}>{children}</div>
)
