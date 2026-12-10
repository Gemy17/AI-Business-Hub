import { useNavigate } from 'react-router-dom'
import { AnimatePresence, motion } from 'framer-motion'
import { ArrowUpRight, Pin, PinOff } from 'lucide-react'
import { useIsPinned, useStore } from '@/lib/store'
import { getTool } from '@/tools/registry'
import { toast } from './ui/Toast'
import { ToolIcon } from './ToolIcon'
import { cn } from '@/lib/cn'

/**
 * A tool widget card with a pin button. Tools use this on their own
 * dashboards: <ToolWidgetCard toolId="support" widgetId="questions" />.
 */
export function ToolWidgetCard({ toolId, widgetId, className }: { toolId: string; widgetId: string; className?: string }) {
  const tool = getTool(toolId)
  const w = tool?.widgets?.find((x) => x.id === widgetId)
  const pinned = useIsPinned(toolId, widgetId)
  const togglePin = useStore((s) => s.togglePin)
  if (!tool || !w) return null
  const C = w.component
  return (
    <section className={cn('card group relative flex flex-col p-6', className)}>
      <div className="mb-4 flex items-center justify-between gap-3">
        <h3 className="text-[15px] font-semibold tracking-tightish">{w.title}</h3>
        <button
          onClick={() => { togglePin(toolId, widgetId); toast.success(pinned ? 'Removed from your dashboard' : 'Pinned to your dashboard') }}
          className={cn('inline-flex h-8 items-center gap-1.5 rounded-lg px-2.5 text-[13px] font-medium transition-colors', pinned ? 'bg-accent/10 text-accent' : 'text-muted opacity-70 hover:bg-subtle hover:text-ink group-hover:opacity-100')}
          aria-pressed={pinned}
        >
          <Pin className={cn('h-3.5 w-3.5', pinned && 'fill-current')} /> {pinned ? 'Pinned' : 'Pin'}
        </button>
      </div>
      <C placement="tool" />
    </section>
  )
}

/** Widgets the person pinned from their tools, shown on the main dashboard. */
export function PinnedWidgets() {
  const nav = useNavigate()
  const pinned = useStore((s) => s.pinned)
  const subs = useStore((s) => s.subscriptions)
  const togglePin = useStore((s) => s.togglePin)
  const items = pinned
    .map((p) => {
      const tool = getTool(p.toolId)
      const w = tool?.widgets?.find((x) => x.id === p.widgetId)
      return tool && w && tool.status === 'available' && subs.some((s) => s.toolId === tool.id) ? { tool, w } : null
    })
    .filter((x): x is NonNullable<typeof x> => !!x)
  if (!items.length) return null
  return (
    <div className="mt-5">
      <h2 className="mb-3 flex items-center gap-2 text-[16px] font-semibold tracking-tightish"><Pin className="h-4 w-4 text-accent" /> Pinned</h2>
      <div className="grid grid-cols-3 gap-5">
        <AnimatePresence initial={false}>
          {items.map(({ tool, w }) => {
            const C = w.component
            return (
              <motion.section key={tool.id + w.id} layout initial={{ opacity: 0, scale: 0.97 }} animate={{ opacity: 1, scale: 1 }} exit={{ opacity: 0, scale: 0.97 }}
                className={cn('card group flex flex-col p-6', w.size === 'wide' && 'col-span-2')}>
                <div className="mb-4 flex items-center gap-2.5">
                  <ToolIcon id={tool.id} size={26} />
                  <div className="min-w-0 flex-1"><p className="truncate text-[15px] font-semibold tracking-tightish">{w.title}</p><p className="text-[12px] text-muted">{tool.name}</p></div>
                  <button onClick={() => togglePin(tool.id, w.id)} title="Unpin" className="rounded-lg p-2 text-muted opacity-0 transition-opacity hover:bg-subtle hover:text-ink group-hover:opacity-100"><PinOff className="h-4 w-4" /></button>
                  <button onClick={() => nav(`/tools/${tool.id}`)} title={`Open ${tool.name}`} className="rounded-lg p-2 text-muted hover:bg-subtle hover:text-ink"><ArrowUpRight className="h-4 w-4" /></button>
                </div>
                <C placement="dashboard" />
              </motion.section>
            )
          })}
        </AnimatePresence>
      </div>
    </div>
  )
}
