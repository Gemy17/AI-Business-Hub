import { Navigate, NavLink, useNavigate, useParams } from 'react-router-dom'
import { AnimatePresence, motion } from 'framer-motion'
import { ArrowLeft, MoreHorizontal } from 'lucide-react'
import { useState } from 'react'
import { Page } from './AppShell'
import { ToolIcon } from '@/components/ToolIcon'
import { Badge } from '@/components/ui/Controls'
import { Button } from '@/components/ui/Button'
import { Sheet } from '@/components/ui/Sheet'
import { toast } from '@/components/ui/Toast'
import { useStore } from '@/lib/store'
import { getTool } from '@/tools/registry'
import { cn, daysLeft } from '@/lib/cn'

/** The in-app section for a tool: its own header and tabs, with the tool's pages inside. */
export function ToolSection() {
  const { toolId = '', '*': rest = '' } = useParams()
  const nav = useNavigate()
  const tool = getTool(toolId)
  const sub = useStore((s) => s.subscriptions.find((x) => x.toolId === toolId))
  const removeTool = useStore((s) => s.removeTool)
  const [menu, setMenu] = useState(false)

  if (!tool) return <Navigate to="/tools" replace />
  if (!sub || tool.status !== 'early-access') return <Navigate to={`/tools?tool=${tool.id}`} replace />

  const slug = rest.split('/')[0] ?? ''
  const page = tool.pages.find((p) => p.slug === slug) ?? tool.pages[0]!
  const Comp = page.component

  return (
    <Page wide>
      <button onClick={() => nav('/tools')} className="-ml-2 mb-4 inline-flex items-center gap-1 rounded-lg px-2 py-1 text-[13.5px] font-medium text-muted hover:bg-subtle hover:text-ink">
        <ArrowLeft className="h-4 w-4" /> Tools
      </button>
      <div className="flex items-center gap-4">
        <ToolIcon id={tool.id} size={52} />
        <div className="min-w-0 flex-1">
          <div className="flex flex-wrap items-center gap-2">
            <h1 className="text-[24px] font-semibold tracking-tighter2 sm:text-[26px]">{tool.name}</h1>
            {sub.status === 'trial' && <Badge tone="accent">Trial · {daysLeft(sub.trialEndsAt)} days left</Badge>}
          </div>
          <p className="truncate text-[14px] text-muted">{tool.tagline}</p>
        </div>
        <button onClick={() => setMenu(true)} className="rounded-full p-2 text-muted hover:bg-subtle hover:text-ink" aria-label="Tool options"><MoreHorizontal className="h-5 w-5" /></button>
      </div>

      <nav className="no-scrollbar -mx-4 mt-6 flex gap-1 overflow-x-auto border-b border-line px-4 sm:mx-0 sm:px-0">
        {tool.pages.map((p) => {
          const active = p.slug === page.slug
          return (
            <NavLink key={p.slug} to={`/tools/${tool.id}${p.slug ? '/' + p.slug : ''}`} className={cn('relative flex shrink-0 items-center gap-2 px-3 pb-3 pt-1 text-[14px] font-medium transition-colors', active ? 'text-ink' : 'text-muted hover:text-ink')}>
              <p.icon className="h-4 w-4" />
              {p.title}
              {active && <motion.span layoutId={`tab-${tool.id}`} className="absolute inset-x-1 -bottom-px h-[2px] rounded-full bg-ink" transition={{ type: 'spring', stiffness: 500, damping: 40 }} />}
            </NavLink>
          )
        })}
      </nav>

      <AnimatePresence mode="wait" initial={false}>
        <motion.div key={page.slug} initial={{ opacity: 0, y: 6 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0 }} transition={{ duration: 0.22 }} className="pt-6">
          <Comp />
        </motion.div>
      </AnimatePresence>

      <Sheet open={menu} onClose={() => setMenu(false)} title="Tool options">
        <h2 className="text-[18px] font-semibold tracking-tightish">{tool.name}</h2>
        <p className="mt-1 text-[14px] text-muted">{sub.status === 'trial' ? `Free trial ends ${new Date(sub.trialEndsAt).toLocaleDateString('en-AU', { day: 'numeric', month: 'long' })}. Then $${tool.price}/month.` : `$${tool.price}/month`}</p>
        <div className="mt-6 space-y-2">
          <Button variant="secondary" full onClick={() => { setMenu(false); nav('/settings/billing') }}>Billing</Button>
          <Button variant="danger" full onClick={() => { removeTool(tool.id); setMenu(false); nav('/tools'); toast(`${tool.name} removed from My tools`) }}>Remove tool</Button>
        </div>
      </Sheet>
    </Page>
  )
}
