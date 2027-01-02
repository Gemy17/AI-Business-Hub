import { Navigate, NavLink, useNavigate, useParams } from 'react-router-dom'
import { AnimatePresence, motion } from 'framer-motion'
import { ArrowLeft, Check } from 'lucide-react'
import { useState, useSyncExternalStore } from 'react'
import { Page } from './AppShell'
import { ToolIcon } from '@/components/ToolIcon'
import { Badge } from '@/components/ui/Controls'
import { Button } from '@/components/ui/Button'
import { toast } from '@/components/ui/Toast'
import { useStore, useSubscription } from '@/lib/store'
import { getTool } from '@/tools/registry'
import type { ToolDef } from '@/tools/types'
import { cn } from '@/lib/cn'
import { trialLabel, useNow } from '@/lib/trial'
import { needsSetup, useAccess } from '@/lib/access'
import { FirstRun } from '@/onboarding/FirstRun'

const noSub = () => () => {}

/** /tools/:toolId/* — About page before a trial, the tool's own pages after. */
export function ToolSection() {
  const { toolId = '', '*': rest = '' } = useParams()
  const tool = getTool(toolId)
  const sub = useSubscription(toolId)
  const now = useNow()
  const access = useAccess()
  const businessId = useStore((s) => s.business?.id)
  // Redraw when the tool changes which of its pages are hidden.
  const tick = useSyncExternalStore(tool?.subscribe ?? noSub, () => (tool?.pages.map((p) => (p.hidden?.() ? 1 : 0)).join('') ?? ''))
  void tick
  if (!tool || tool.status !== 'available') return <Navigate to="/tools" replace />
  if (!sub) return <ToolAbout tool={tool} />
  // The first tool a business starts runs a short shared setup (website, user types, sign-ins).
  if (needsSetup(tool.id, access, businessId)) return <Page><BackToTools /><FirstRun tool={tool} /></Page>

  const slug = rest.split('/')[0] ?? ''
  const pages = tool.pages.filter((p) => !p.hidden?.())
  // Hidden pages keep working from links; only their tabs are hidden.
  const page = tool.pages.find((p) => p.slug === slug) ?? pages[0]
  const Comp = page?.component

  return (
    <Page wide={page?.wide}>
      <BackToTools />
      <div className="flex items-center gap-5">
        <ToolIcon id={tool.id} size={60} />
        <div className="min-w-0 flex-1">
          <div className="flex flex-wrap items-center gap-2.5">
            <h1 className="text-[30px] font-semibold leading-tight tracking-[-0.025em]">{tool.name}</h1>
            {sub.status === 'trial' && <Badge tone="accent">{trialLabel(sub, now)}</Badge>}
          </div>
          <p className="mt-0.5 text-[15px] text-muted">{tool.tagline}</p>
        </div>
      </div>
      {pages.length > 1 && (
        <nav className="mt-7 flex gap-1 border-b border-line">
          {pages.map((p) => {
            const active = p.slug === page?.slug
            return (
              <NavLink key={p.slug} to={`/tools/${tool.id}${p.slug ? '/' + p.slug : ''}`} className={cn('relative flex items-center gap-2 whitespace-nowrap px-4 pb-3.5 pt-1 text-[15px] font-medium transition-colors', pages.length > 8 && 'max-[1280px]:px-2.5 max-[1280px]:text-[14px]', active ? 'text-ink' : 'text-muted hover:text-ink')}>
                <p.icon className={cn('h-[18px] w-[18px] shrink-0', pages.length > 8 && 'max-[1280px]:hidden')} />{p.title}
                {active && <motion.span layoutId={`tab-${tool.id}`} className="absolute inset-x-2 -bottom-px h-[2px] rounded-full bg-ink" transition={{ type: 'spring', stiffness: 500, damping: 40 }} />}
              </NavLink>
            )
          })}
        </nav>
      )}
      <AnimatePresence mode="wait" initial={false}>
        <motion.div key={page?.slug ?? 'none'} initial={{ opacity: 0, y: 6 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0 }} transition={{ duration: 0.22 }} className="pt-7">
          {Comp ? <Comp /> : null}
        </motion.div>
      </AnimatePresence>
    </Page>
  )
}

function BackToTools() {
  const nav = useNavigate()
  return (
    <button onClick={() => nav('/tools')} className="-ml-2 mb-5 inline-flex items-center gap-1.5 rounded-lg px-2 py-1.5 text-[14px] font-medium text-muted hover:bg-subtle hover:text-ink">
      <ArrowLeft className="h-4 w-4" /> Tools
    </button>
  )
}

function ToolAbout({ tool }: { tool: ToolDef }) {
  const startTrial = useStore((s) => s.startTrial)
  const notify = useStore((s) => s.notify)
  const [loading, setLoading] = useState(false)
  const Preview = tool.about?.preview
  const start = () => {
    setLoading(true)
    setTimeout(() => {
      startTrial(tool.id)
      notify({ toolId: tool.id, title: `${tool.name} free trial started`, body: 'You have 14 days to try it. Nothing is charged.', kind: 'success', link: `/tools/${tool.id}` })
      toast.success(`${tool.name} added to My tools`)
    }, 600)
  }
  return (
    <Page>
      <BackToTools />
      <div className="grid grid-cols-[minmax(0,5fr)_minmax(0,6fr)] items-center gap-12">
        <motion.div initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.45 }}>
          <ToolIcon id={tool.id} size={64} />
          <h1 className="mt-6 text-[38px] font-semibold leading-[1.08] tracking-[-0.03em]">{tool.name}</h1>
          <p className="mt-2 text-[18px] font-medium tracking-tightish">{tool.tagline}</p>
          <p className="mt-4 text-[16px] leading-relaxed text-muted">{tool.description}</p>
          {tool.about?.highlights && (
            <ul className="mt-6 space-y-3">
              {tool.about.highlights.map((h) => (
                <li key={h} className="flex items-start gap-3 text-[15px]"><span className="mt-0.5 grid h-5 w-5 shrink-0 place-items-center rounded-full bg-ink text-bg"><Check className="h-3 w-3" strokeWidth={3} /></span>{h}</li>
              ))}
            </ul>
          )}
          <div className="mt-8 flex items-center gap-4">
            <Button size="lg" variant="accent" loading={loading} onClick={start} className="h-[60px] px-7 text-[16px]">Start 14-day free trial</Button>
            <p className="text-[13.5px] text-muted">No card needed</p>
          </div>
        </motion.div>
        <motion.div initial={{ opacity: 0, y: 16, scale: 0.98 }} animate={{ opacity: 1, y: 0, scale: 1 }} transition={{ delay: 0.1, duration: 0.55, ease: [0.22, 1, 0.36, 1] }}
          className="overflow-hidden rounded-3xl border border-line bg-subtle shadow-pop">
          {Preview ? <Preview /> : <div className="grid aspect-[4/3] place-items-center"><ToolIcon id={tool.id} size={96} /></div>}
        </motion.div>
      </div>
    </Page>
  )
}
