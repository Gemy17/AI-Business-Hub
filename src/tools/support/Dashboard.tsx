import { useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { motion } from 'framer-motion'
import { AlertTriangle, BookOpen, Code2, MessageSquareText, Sparkles } from 'lucide-react'
import { ToolWidgetCard } from '@/components/ToolWidget'
import { Button } from '@/components/ui/Button'
import { cn } from '@/lib/cn'
import { useStats, useSupport } from './api'
import { TryChat } from './TryChat'

export function SupportDashboard() {
  const nav = useNavigate()
  const bot = useSupport((s) => s.bot)
  const { stats } = useStats()
  const [trying, setTrying] = useState(false)

  return (
    <div className="space-y-5">
      {bot && !bot.has_ai_key && (
        <motion.div initial={{ opacity: 0, y: 6 }} animate={{ opacity: 1, y: 0 }} className="flex items-start gap-3 rounded-2xl border border-accent/30 bg-accent/[0.06] px-5 py-4">
          <AlertTriangle className="mt-0.5 h-5 w-5 shrink-0 text-accent" />
          <div className="flex-1 text-[14.5px]">
            <p className="font-semibold">Basic mode: the AI brain isn’t connected yet</p>
            <p className="mt-0.5 text-muted">Right now it only answers questions that match your saved FAQs and sends everything else to your team.{bot.auto_answer ? ' “AI answers new questions” is switched on but can’t work until the AI is connected.' : ''} Connect the AI to let it answer anything your knowledge covers.</p>
          </div>
          <Button size="sm" variant="accent" onClick={() => nav('/tools/support/install#ai')}>Connect AI</Button>
        </motion.div>
      )}

      <div className="grid grid-cols-2 gap-5 xl:grid-cols-4">
        <ToolWidgetCard toolId="support" widgetId="questions" />
        <ToolWidgetCard toolId="support" widgetId="answered" />
        <ToolWidgetCard toolId="support" widgetId="satisfaction" />
        <ToolWidgetCard toolId="support" widgetId="team" />
      </div>

      <div className="grid grid-cols-5 gap-5">
        <section className="card col-span-3 p-6">
          <div className="flex items-center justify-between">
            <h3 className="text-[15px] font-semibold tracking-tightish">Chats, last 14 days</h3>
            <span className="text-[13px] text-muted">{stats ? `${stats.chats} all time` : ''}</span>
          </div>
          <Days days={stats?.days} />
        </section>
        <section className="card col-span-2 flex flex-col p-6">
          <h3 className="text-[15px] font-semibold tracking-tightish">Quick actions</h3>
          <div className="mt-4 flex flex-1 flex-col gap-2.5">
            <Action icon={MessageSquareText} title={`Try ${bot?.bot_name ?? 'your assistant'}`} sub="Ask it a question like a customer would" onClick={() => setTrying(true)} />
            <Action icon={BookOpen} title="Teach it about your business" sub="Add a document, website or notes" onClick={() => nav('/tools/support/knowledge')} />
            <Action icon={Code2} title="Put it on your website" sub="Copy one line of code" onClick={() => nav('/tools/support/install')} />
          </div>
        </section>
      </div>
      <TryChat open={trying} onClose={() => setTrying(false)} />
    </div>
  )
}

function Action({ icon: Icon, title, sub, onClick }: { icon: typeof Sparkles; title: string; sub: string; onClick: () => void }) {
  return (
    <button onClick={onClick} className="group flex items-center gap-3.5 rounded-xl border border-line p-3.5 text-left transition-colors hover:bg-subtle">
      <span className="grid h-10 w-10 shrink-0 place-items-center rounded-xl bg-subtle text-ink ring-1 ring-inset ring-line group-hover:bg-surface"><Icon className="h-[18px] w-[18px]" /></span>
      <span><span className="block text-[14.5px] font-semibold">{title}</span><span className="block text-[13px] text-muted">{sub}</span></span>
    </button>
  )
}

function Days({ days }: { days?: { date: string; chats: number }[] }) {
  if (!days) return <div className="mt-5 h-40 animate-pulse rounded-xl bg-subtle" />
  const max = Math.max(1, ...days.map((d) => d.chats))
  return (
    <div className="mt-5 flex h-40 items-end gap-2">
      {days.map((d, i) => {
        const today = i === days.length - 1
        return (
          <div key={d.date} className="group relative flex h-full flex-1 flex-col items-center justify-end gap-2">
            <span className="pointer-events-none absolute -top-1 rounded-md bg-ink px-1.5 py-0.5 text-[11px] font-medium text-bg opacity-0 transition-opacity group-hover:opacity-100">{d.chats}</span>
            <motion.div initial={{ height: 0 }} animate={{ height: `${Math.max(d.chats ? 6 : 2, (d.chats / max) * 100)}%` }} transition={{ delay: 0.1 + i * 0.02, duration: 0.5 }}
              className={cn('w-full max-w-[26px] rounded-[5px]', today ? 'bg-accent' : 'bg-ink/[0.12] dark:bg-white/[0.14]')} />
            <span className={cn('text-[10.5px] tabular-nums', today ? 'font-semibold text-ink' : 'text-faint')}>{new Date(d.date + 'T00:00').getDate()}</span>
          </div>
        )
      })}
    </div>
  )
}
