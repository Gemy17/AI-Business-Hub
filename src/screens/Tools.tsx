import { useState } from 'react'
import { useNavigate, useSearchParams } from 'react-router-dom'
import { motion } from 'framer-motion'
import { ArrowRight, BellRing, Check } from 'lucide-react'
import { Page, PageHeader } from './AppShell'
import { ToolIcon } from '@/components/ToolIcon'
import { Badge } from '@/components/ui/Controls'
import { Button } from '@/components/ui/Button'
import { Sheet } from '@/components/ui/Sheet'
import { toast } from '@/components/ui/Toast'
import { useStore } from '@/lib/store'
import { TOOLS, getTool } from '@/tools/registry'
import type { ToolDef } from '@/tools/types'
import { daysLeft } from '@/lib/cn'

export function ToolsPage() {
  const nav = useNavigate()
  const subs = useStore((s) => s.subscriptions)
  const [params, setParams] = useSearchParams()
  const [detail, setDetail] = useState<ToolDef | null>(() => getTool(params.get('tool') ?? '') ?? null)
  const mine = TOOLS.filter((t) => subs.some((s) => s.toolId === t.id))
  const others = TOOLS.filter((t) => !subs.some((s) => s.toolId === t.id))

  const close = () => { setDetail(null); if (params.get('tool')) setParams({}, { replace: true }) }

  return (
    <Page wide>
      <PageHeader title="Tools" sub="Each tool is an AI made for building companies. They all share your business info." />

      <h2 className="mb-3 text-[15px] font-semibold tracking-tightish">My tools</h2>
      {mine.length ? (
        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
          {mine.map((t, i) => {
            const sub = subs.find((s) => s.toolId === t.id)!
            return (
              <motion.button key={t.id} initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: i * 0.05 }} whileHover={{ y: -2 }} whileTap={{ scale: 0.985 }}
                onClick={() => nav(`/tools/${t.id}`)} className="card group flex flex-col p-5 text-left transition-shadow hover:shadow-pop">
                <div className="flex items-start justify-between">
                  <ToolIcon id={t.id} size={48} />
                  {sub.status === 'trial' ? <Badge tone="accent">Trial · {daysLeft(sub.trialEndsAt)}d left</Badge> : <Badge tone="good">Active</Badge>}
                </div>
                <p className="mt-4 text-[16px] font-semibold tracking-tightish">{t.name}</p>
                <p className="mt-0.5 text-[13.5px] text-muted">{t.tagline}</p>
                <span className="mt-4 inline-flex items-center gap-1 text-[13.5px] font-semibold">Open <ArrowRight className="h-3.5 w-3.5 transition-transform group-hover:translate-x-0.5" /></span>
              </motion.button>
            )
          })}
        </div>
      ) : (
        <div className="card p-6 text-[14px] text-muted">You haven’t added any tools yet. Start with Support AI or Bookkeeping AI below.</div>
      )}

      <h2 className="mb-3 mt-10 text-[15px] font-semibold tracking-tightish">Other tools</h2>
      <div className="card overflow-hidden">
        {others.map((t, i) => (
          <motion.button key={t.id} initial={{ opacity: 0 }} animate={{ opacity: 1 }} transition={{ delay: 0.1 + i * 0.025 }} onClick={() => setDetail(t)}
            className="flex w-full items-center gap-4 border-b border-line px-5 py-4 text-left transition-colors last:border-0 hover:bg-subtle">
            <ToolIcon id={t.id} size={42} muted={t.status === 'coming-soon'} />
            <div className="min-w-0 flex-1">
              <p className="text-[15px] font-semibold tracking-tightish">{t.name}</p>
              <p className="truncate text-[13px] text-muted">{t.tagline}</p>
            </div>
            {t.status === 'early-access' ? <Badge tone="accent">Try free</Badge> : <Badge>Coming soon</Badge>}
          </motion.button>
        ))}
      </div>

      <ToolDetail tool={detail} onClose={close} />
    </Page>
  )
}

export function ToolDetail({ tool, onClose }: { tool: ToolDef | null; onClose: () => void }) {
  const nav = useNavigate()
  const startTrial = useStore((s) => s.startTrial)
  const joinWaitlist = useStore((s) => s.joinWaitlist)
  const notify = useStore((s) => s.notify)
  const waitlist = useStore((s) => s.waitlist)
  const owned = useStore((s) => (tool ? s.subscriptions.some((x) => x.toolId === tool.id) : false))
  const [loading, setLoading] = useState(false)

  return (
    <Sheet open={!!tool} onClose={onClose} title={tool?.name}>
      {tool && (
        <div>
          <ToolIcon id={tool.id} size={56} muted={tool.status === 'coming-soon'} />
          <div className="mt-4 flex items-center gap-2">
            <h2 className="text-[22px] font-semibold tracking-tighter2">{tool.name}</h2>
            {tool.status === 'coming-soon' ? <Badge>Coming soon</Badge> : <Badge tone="accent">Early access</Badge>}
          </div>
          <p className="mt-2 text-[15px] leading-relaxed text-muted">{tool.description}</p>
          <ul className="mt-5 space-y-2.5">
            {tool.features.map((f) => (
              <li key={f} className="flex items-start gap-2.5 text-[14px]"><span className="mt-0.5 grid h-[18px] w-[18px] shrink-0 place-items-center rounded-full bg-ink text-bg"><Check className="h-2.5 w-2.5" strokeWidth={3} /></span>{f}</li>
            ))}
          </ul>
          <div className="mt-6 rounded-xl bg-subtle px-4 py-3 text-[13.5px] text-muted ring-1 ring-inset ring-line">
            {tool.price ? <><span className="font-semibold text-ink">${tool.price}/month</span> after a 14-day free trial</> : <span className="font-semibold text-ink">Free with any tool</span>}
          </div>
          <div className="mt-6">
            {owned ? (
              <Button size="lg" full onClick={() => { onClose(); nav(`/tools/${tool.id}`) }}>Open {tool.name}</Button>
            ) : tool.status === 'early-access' ? (
              <Button size="lg" variant="accent" full loading={loading} onClick={() => {
                setLoading(true)
                setTimeout(() => {
                  startTrial(tool.id)
                  notify({ toolId: tool.id, title: `${tool.name} is ready`, body: `Your 14-day free trial has started. Open ${tool.name} to finish setting it up.`, kind: 'success', link: `/tools/${tool.id}` })
                  setLoading(false)
                  onClose()
                  toast.success(`${tool.name} added to My tools`, { action: { label: 'Open', onClick: () => nav(`/tools/${tool.id}`) } })
                }, 700)
              }}>Start 14-day free trial</Button>
            ) : waitlist.includes(tool.id) ? (
              <Button size="lg" variant="secondary" full disabled><Check className="h-4 w-4" /> We’ll let you know</Button>
            ) : (
              <Button size="lg" full onClick={() => { joinWaitlist(tool.id); toast.success(`We’ll tell you when ${tool.name} is ready`) }}><BellRing className="h-4 w-4" /> Notify me when it’s ready</Button>
            )}
          </div>
        </div>
      )}
    </Sheet>
  )
}
