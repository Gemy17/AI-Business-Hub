import { useState } from 'react'
import { motion } from 'framer-motion'
import { Bell, BellRing, Check } from 'lucide-react'
import { Page, PageHeader } from './AppShell'
import { ToolIcon } from '@/components/ToolIcon'
import { Badge } from '@/components/ui/Controls'
import { Button } from '@/components/ui/Button'
import { Sheet } from '@/components/ui/Sheet'
import { toast } from '@/components/ui/Toast'
import { useStore } from '@/lib/store'
import { TOOLS } from '@/tools/registry'
import type { ToolDef } from '@/tools/types'

export function ToolsPage() {
  const waitlist = useStore((s) => s.waitlist)
  const [detail, setDetail] = useState<ToolDef | null>(null)
  const mine = TOOLS.filter((t) => t.status === 'available')

  return (
    <Page>
      <PageHeader title="Tools" sub="AI tools made for building companies. They all share your business profile." />

      <h2 className="mb-3 text-[15px] font-semibold tracking-tightish">My tools</h2>
      {mine.length === 0 && (
        <motion.div initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} className="card flex items-center gap-5 p-6">
          <div className="flex -space-x-3">
            {TOOLS.filter((t) => t.next).map((t) => <ToolIcon key={t.id} id={t.id} size={48} className="ring-4 ring-surface" />)}
          </div>
          <div className="flex-1">
            <p className="text-[15px] font-semibold tracking-tightish">Your first tools are being built</p>
            <p className="mt-0.5 text-[14px] text-muted">Support AI and Bookkeeping AI are next. They’ll show up here as soon as they’re ready.</p>
          </div>
        </motion.div>
      )}

      <h2 className="mb-3 mt-10 text-[15px] font-semibold tracking-tightish">Coming soon</h2>
      <div className="grid grid-cols-3 gap-3">
        {TOOLS.map((t, i) => (
          <motion.button key={t.id} initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: 0.04 + i * 0.025, duration: 0.35 }} whileHover={{ y: -2 }} whileTap={{ scale: 0.985 }}
            onClick={() => setDetail(t)} className="card flex flex-col p-5 text-left transition-shadow hover:shadow-pop">
            <div className="flex items-start justify-between">
              <ToolIcon id={t.id} size={42} muted={!t.next} />
              {t.next ? <Badge tone="accent">Next up</Badge> : waitlist.includes(t.id) ? <Bell className="h-4 w-4 text-accent" /> : null}
            </div>
            <p className="mt-4 text-[15px] font-semibold tracking-tightish">{t.name}</p>
            <p className="mt-0.5 text-[13px] leading-snug text-muted">{t.tagline}</p>
          </motion.button>
        ))}
      </div>

      <ToolDetail tool={detail} onClose={() => setDetail(null)} />
    </Page>
  )
}

function ToolDetail({ tool, onClose }: { tool: ToolDef | null; onClose: () => void }) {
  const waitlist = useStore((s) => s.waitlist)
  const toggle = useStore((s) => s.toggleWaitlist)
  const on = tool ? waitlist.includes(tool.id) : false
  return (
    <Sheet open={!!tool} onClose={onClose} title={tool?.name}>
      {tool && (
        <div>
          <ToolIcon id={tool.id} size={56} />
          <div className="mt-4 flex items-center gap-2">
            <h2 className="text-[22px] font-semibold tracking-tighter2">{tool.name}</h2>
            {tool.next ? <Badge tone="accent">Next up</Badge> : <Badge>Coming soon</Badge>}
          </div>
          <p className="mt-2 text-[15px] leading-relaxed text-muted">{tool.description}</p>
          <div className="mt-7">
            {on ? (
              <Button size="lg" variant="secondary" full onClick={() => { toggle(tool.id); toast('You won’t get a notification for this one') }}><Check className="h-4 w-4" /> You’ll be notified</Button>
            ) : (
              <Button size="lg" full onClick={() => { toggle(tool.id); toast.success(`We’ll let you know when ${tool.name} is ready`) }}><BellRing className="h-4 w-4" /> Notify me when it’s ready</Button>
            )}
          </div>
        </div>
      )}
    </Sheet>
  )
}
