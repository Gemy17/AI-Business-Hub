import { useState } from 'react'
import { motion } from 'framer-motion'
import { useNavigate } from 'react-router-dom'
import { ArrowRight, Bell, BellRing, Check } from 'lucide-react'
import { Page, PageHeader } from './AppShell'
import { ToolIcon } from '@/components/ToolIcon'
import { Badge } from '@/components/ui/Controls'
import { Button } from '@/components/ui/Button'
import { Sheet } from '@/components/ui/Sheet'
import { toast } from '@/components/ui/Toast'
import { useStore } from '@/lib/store'
import { TOOLS } from '@/tools/registry'
import type { ToolDef } from '@/tools/types'
import { trialLabel, useNow } from '@/lib/trial'

export function ToolsPage() {
  const nav = useNavigate()
  const waitlist = useStore((s) => s.waitlist)
  const subs = useStore((s) => s.subscriptions)
  const now = useNow()
  const [detail, setDetail] = useState<ToolDef | null>(null)
  const available = TOOLS.filter((t) => t.status === 'available')
  const mine = available.filter((t) => subs.some((s) => s.toolId === t.id))
  const tryable = available.filter((t) => !subs.some((s) => s.toolId === t.id))
  const soon = TOOLS.filter((t) => t.status === 'coming-soon')

  const ToolCard = ({ t, i, owned }: { t: ToolDef; i: number; owned?: boolean }) => {
    const sub = subs.find((s) => s.toolId === t.id)
    return (
      <motion.button initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: i * 0.04, duration: 0.35 }} whileHover={{ y: -2 }} whileTap={{ scale: 0.985 }}
        onClick={() => nav(`/tools/${t.id}`)} className="card group flex flex-col p-6 text-left transition-shadow hover:shadow-pop">
        <div className="flex items-start justify-between">
          <ToolIcon id={t.id} size={52} />
          {sub?.status === 'trial' ? <Badge tone="accent">{trialLabel(sub, now, true)}</Badge> : sub ? <Badge tone="good">Active</Badge> : <Badge tone="accent">14-day free trial</Badge>}
        </div>
        <p className="mt-5 text-[17px] font-semibold tracking-tightish">{t.name}</p>
        <p className="mt-1 text-[14px] text-muted">{t.tagline}</p>
        <span className="mt-5 inline-flex items-center gap-1 text-[14px] font-semibold">{owned ? 'Open' : 'Learn more'} <ArrowRight className="h-4 w-4 transition-transform group-hover:translate-x-0.5" /></span>
      </motion.button>
    )
  }

  return (
    <Page>
      <PageHeader title="Tools" sub="AI tools for your business. They all share your business profile." />

      <h2 className="mb-4 text-[16px] font-semibold tracking-tightish">My tools</h2>
      {mine.length ? (
        <div className="grid grid-cols-3 gap-4">{mine.map((t, i) => <ToolCard key={t.id} t={t} i={i} owned />)}</div>
      ) : (
        <motion.div initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} className="card flex items-center gap-5 p-6">
          <div className="flex -space-x-3">{(tryable.length ? tryable : TOOLS.filter((t) => t.next)).slice(0, 2).map((t) => <ToolIcon key={t.id} id={t.id} size={52} className="ring-4 ring-surface" />)}</div>
          <div className="flex-1">
            <p className="text-[16px] font-semibold tracking-tightish">{tryable.length ? 'Start your first tool' : 'Your first tools are being built'}</p>
            <p className="mt-0.5 text-[14.5px] text-muted">{tryable.length ? 'Every tool comes with its own 14-day free trial.' : 'They’ll show up here as soon as they’re ready.'}</p>
          </div>
        </motion.div>
      )}

      {tryable.length > 0 && (
        <>
          <h2 className="mb-4 mt-10 text-[16px] font-semibold tracking-tightish">Try a tool</h2>
          <div className="grid grid-cols-3 gap-4">{tryable.map((t, i) => <ToolCard key={t.id} t={t} i={i} />)}</div>
        </>
      )}

      <h2 className="mb-4 mt-10 text-[16px] font-semibold tracking-tightish">Coming soon</h2>
      <div className="grid grid-cols-3 gap-4">
        {soon.map((t, i) => (
          <motion.button key={t.id} initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: 0.04 + i * 0.025, duration: 0.35 }} whileHover={{ y: -2 }} whileTap={{ scale: 0.985 }}
            onClick={() => setDetail(t)} className="card flex flex-col p-6 text-left transition-shadow hover:shadow-pop">
            <div className="flex items-start justify-between">
              <ToolIcon id={t.id} size={46} muted={!t.next} />
              {t.next ? <Badge tone="accent">Next up</Badge> : waitlist.includes(t.id) ? <Bell className="h-4 w-4 text-accent" /> : null}
            </div>
            <p className="mt-5 text-[16px] font-semibold tracking-tightish">{t.name}</p>
            <p className="mt-1 text-[14px] leading-snug text-muted">{t.tagline}</p>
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
