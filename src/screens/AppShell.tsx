import { useEffect, useRef, useState } from 'react'
import { NavLink, Outlet, useLocation, useNavigate } from 'react-router-dom'
import { AnimatePresence, motion } from 'framer-motion'
import { Bell, ChevronDown, Home, LayoutGrid, LogOut, Settings, User, UsersRound } from 'lucide-react'
import { LogoMark } from '@/components/Logo'
import { Avatar } from '@/components/ui/Controls'
import { toast } from '@/components/ui/Toast'
import { useStore } from '@/lib/store'
import { cn } from '@/lib/cn'
import { autoLogoFont } from '@/lib/logoFont'
import { useTrialReminders } from '@/lib/trial'
import { useBusinessRepairs } from '@/lib/repair'

const NAV = [
  { to: '/', label: 'Home', icon: Home, end: true },
  { to: '/tools', label: 'Tools', icon: LayoutGrid },
  { to: '/team', label: 'Team', icon: UsersRound },
  { to: '/notifications', label: 'Notifications', icon: Bell },
  { to: '/settings', label: 'Settings', icon: Settings },
]

export const useUnread = () => useStore((s) => s.notifications.filter((n) => !n.read).length)

function UserMenu() {
  const nav = useNavigate()
  const user = useStore((s) => s.account?.user)
  const logOut = useStore((s) => s.logOut)
  const [open, setOpen] = useState(false)
  const ref = useRef<HTMLDivElement>(null)
  useEffect(() => {
    const c = (e: MouseEvent) => { if (!ref.current?.contains(e.target as Node)) setOpen(false) }
    document.addEventListener('mousedown', c)
    return () => document.removeEventListener('mousedown', c)
  }, [])
  const go = (to: string) => { setOpen(false); nav(to) }
  return (
    <div ref={ref} className="relative">
      <button onClick={() => setOpen((o) => !o)} className="flex items-center gap-1.5 rounded-full p-0.5 pr-1.5 transition-colors hover:bg-subtle" aria-label="Account menu">
        <Avatar name={user?.name ?? ''} size={34} className="!rounded-full" />
        <ChevronDown className={cn('h-3.5 w-3.5 text-muted transition-transform', open && 'rotate-180')} />
      </button>
      <AnimatePresence>
        {open && (
          <motion.div initial={{ opacity: 0, y: -6, scale: 0.97 }} animate={{ opacity: 1, y: 0, scale: 1 }} exit={{ opacity: 0, y: -4, scale: 0.98, transition: { duration: 0.12 } }} transition={{ type: 'spring', stiffness: 500, damping: 34 }}
            className="absolute right-0 top-[calc(100%+8px)] z-50 w-64 origin-top-right rounded-2xl border border-line bg-surface p-1.5 shadow-pop">
            <div className="px-3 py-2.5"><p className="truncate text-[14px] font-semibold">{user?.name}</p><p className="truncate text-[12.5px] text-muted">{user?.email}</p></div>
            <div className="my-1 h-px bg-line" />
            <button onClick={() => go('/settings/account')} className="flex w-full items-center gap-2.5 rounded-lg px-3 py-2 text-[14px] hover:bg-subtle"><User className="h-4 w-4 text-muted" /> Account</button>
            <button onClick={() => go('/settings')} className="flex w-full items-center gap-2.5 rounded-lg px-3 py-2 text-[14px] hover:bg-subtle"><Settings className="h-4 w-4 text-muted" /> Settings</button>
            <div className="my-1 h-px bg-line" />
            <button onClick={() => { setOpen(false); logOut(); toast('Logged out') }} className="flex w-full items-center gap-2.5 rounded-lg px-3 py-2 text-[14px] hover:bg-subtle"><LogOut className="h-4 w-4 text-muted" /> Log out</button>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  )
}

export function AppShell() {
  const location = useLocation()
  const nav = useNavigate()
  const business = useStore((s) => s.business)!
  const unread = useUnread()
  const pageKey = location.pathname.split('/').slice(0, 2).join('/')
  // Find the font in the business's logo once (free, runs quietly in the background).
  useTrialReminders()
  useBusinessRepairs()
  useEffect(() => { autoLogoFont() }, [business.logo, business.brand?.logoChecked, business.brand?.headFont])

  return (
    <div className="flex h-full flex-col">
      <header data-nav className="drag tb-pad sticky top-0 z-30 grid h-[60px] shrink-0 grid-cols-[1fr_auto_1fr] items-center gap-4 border-b border-line bg-nav/90 backdrop-blur-xl">
        <button onClick={() => nav('/')} className="flex min-w-0 items-center gap-2.5 justify-self-start rounded-lg py-1 pr-2">
          {business.logo ? <Avatar name={business.name} src={business.logo} size={30} className="!rounded-lg" /> : <LogoMark size={30} />}
          <span className="truncate text-[15px] font-semibold tracking-tightish">{business.name}</span>
        </button>
        <nav className="flex items-center gap-0.5 rounded-xl bg-subtle p-1 ring-1 ring-inset ring-line">
          {NAV.map((n) => (
            <NavLink key={n.to} to={n.to} end={n.end} className={({ isActive }) => cn('relative flex h-10 items-center gap-2 rounded-[10px] px-4 text-[14.5px] font-medium transition-colors', isActive ? 'text-ink' : 'text-muted hover:text-ink')}>
              {({ isActive }) => (
                <>
                  {isActive && <motion.span layoutId="top-nav" className="absolute inset-0 rounded-[10px] bg-surface shadow-card ring-1 ring-line" transition={{ type: 'spring', stiffness: 520, damping: 40 }} />}
                  <n.icon className="relative h-[18px] w-[18px]" strokeWidth={isActive ? 2.2 : 1.9} />
                  <span className="relative hidden md:inline">{n.label}</span>
                  {n.to === '/notifications' && unread > 0 && <span className="relative grid h-[18px] min-w-[18px] place-items-center rounded-full bg-accent px-1 text-[10.5px] font-semibold text-accent-ink">{unread}</span>}
                </>
              )}
            </NavLink>
          ))}
        </nav>
        <div className="justify-self-end"><UserMenu /></div>
      </header>

      <main className="min-h-0 flex-1 overflow-y-auto">
        <AnimatePresence mode="wait" initial={false}>
          <motion.div key={pageKey} initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y: -4, transition: { duration: 0.12 } }} transition={{ duration: 0.3, ease: [0.22, 1, 0.36, 1] }}>
            <Outlet />
          </motion.div>
        </AnimatePresence>
      </main>
    </div>
  )
}

export function PageHeader({ title, sub, action }: { title: string; sub?: React.ReactNode; action?: React.ReactNode }) {
  return (
    <div className="mb-8 flex flex-wrap items-end justify-between gap-4">
      <div>
        <h1 className="text-[34px] font-semibold leading-tight tracking-[-0.025em]">{title}</h1>
        {sub && <p className="mt-1.5 text-[16px] text-muted">{sub}</p>}
      </div>
      {action}
    </div>
  )
}

export const Page = ({ children, wide }: { children: React.ReactNode; wide?: boolean }) => <div className={wide ? 'mx-auto w-full max-w-[1480px] px-10 py-10' : 'mx-auto w-full max-w-[1240px] px-10 py-10'}>{children}</div>
