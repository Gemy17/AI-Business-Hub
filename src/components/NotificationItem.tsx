import { useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { AnimatePresence, motion } from 'framer-motion'
import { ArrowUpRight, ChevronDown } from 'lucide-react'
import type { Notification } from '@/lib/types'
import { useStore } from '@/lib/store'
import { getTool, HUB_TOOL } from '@/tools/registry'
import { cn, timeAgo } from '@/lib/cn'
import { ToolIcon } from './ToolIcon'

/** One notification. "Show more" expands it, then opens the right page inside the tool. */
export function NotificationItem({ n, index = 0 }: { n: Notification; index?: number }) {
  const nav = useNavigate()
  const markRead = useStore((s) => s.markRead)
  const [open, setOpen] = useState(false)
  const toolName = getTool(n.toolId)?.name ?? HUB_TOOL.name

  return (
    <motion.li
      layout
      initial={{ opacity: 0, y: 8 }}
      animate={{ opacity: 1, y: 0 }}
      exit={{ opacity: 0, height: 0 }}
      transition={{ delay: index * 0.04, duration: 0.3, ease: [0.22, 1, 0.36, 1] }}
      className="group relative border-b border-line last:border-0"
    >
      <div className="flex gap-3.5 px-5 py-4">
        <ToolIcon id={n.toolId} size={36} />
        <div className="min-w-0 flex-1">
          <div className="flex items-center gap-2">
            <p className="text-[12.5px] font-medium text-muted">{toolName}</p>
            <span className="text-[12px] text-faint">· {timeAgo(n.createdAt)}</span>
            {!n.read && <span className="ml-auto h-2 w-2 shrink-0 rounded-full bg-accent" aria-label="Unread" />}
          </div>
          <p className={cn('mt-0.5 text-[14.5px] leading-snug tracking-tightish', n.read ? 'font-medium text-ink/80' : 'font-semibold')}>{n.title}</p>
          <AnimatePresence initial={false}>
            {open && (
              <motion.p initial={{ height: 0, opacity: 0 }} animate={{ height: 'auto', opacity: 1 }} exit={{ height: 0, opacity: 0 }} transition={{ duration: 0.25 }} className="overflow-hidden">
                <span className="block pt-1.5 text-[13.5px] leading-relaxed text-muted">{n.body}</span>
              </motion.p>
            )}
          </AnimatePresence>
          <div className="mt-2 flex items-center gap-1">
            {!open ? (
              <button onClick={() => { setOpen(true); markRead(n.id) }} className="-ml-2 inline-flex items-center gap-1 rounded-md px-2 py-1 text-[13px] font-medium text-ink hover:bg-subtle">
                Show more <ChevronDown className="h-3.5 w-3.5" />
              </button>
            ) : n.link ? (
              <button onClick={() => { markRead(n.id); nav(n.link!) }} className="-ml-2 inline-flex items-center gap-1 rounded-md px-2 py-1 text-[13px] font-semibold text-accent hover:bg-accent/10">
                Open in {toolName} <ArrowUpRight className="h-3.5 w-3.5" />
              </button>
            ) : null}
            {open && <button onClick={() => setOpen(false)} className="rounded-md px-2 py-1 text-[13px] font-medium text-muted hover:bg-subtle">Less</button>}
          </div>
        </div>
      </div>
    </motion.li>
  )
}
