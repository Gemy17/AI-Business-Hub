import { useEffect, useRef, useState } from 'react'
import { motion } from 'framer-motion'
import { ArrowUp, RotateCcw, UserRound } from 'lucide-react'
import { Sheet } from '@/components/ui/Sheet'
import { cn } from '@/lib/cn'
import { api, useSupport } from './api'

type Line = { role: 'visitor' | 'ai'; content: string; handoff?: boolean }

/** Lets the owner chat with their assistant inside the hub. Nothing goes to the inbox. */
export function TryChat({ open, onClose }: { open: boolean; onClose: () => void }) {
  const bot = useSupport((s) => s.bot)
  const [lines, setLines] = useState<Line[]>([])
  const [text, setText] = useState('')
  const [busy, setBusy] = useState(false)
  const end = useRef<HTMLDivElement>(null)
  useEffect(() => { end.current?.scrollIntoView({ behavior: 'smooth' }) }, [lines, busy])

  const send = async () => {
    const q = text.trim()
    if (!q || busy) return
    const next: Line[] = [...lines, { role: 'visitor', content: q }]
    setLines(next); setText(''); setBusy(true)
    try {
      const r = await api<{ text: string; handoff: boolean; reason?: string }>('owner.test', { history: next })
      setLines([...next, { role: 'ai', content: r.text, handoff: r.handoff }])
    } catch (e) {
      setLines([...next, { role: 'ai', content: (e as Error).message }])
    } finally { setBusy(false) }
  }

  return (
    <Sheet open={open} onClose={onClose} title={`Try ${bot?.bot_name ?? 'your assistant'}`} className="sm:max-w-[560px]">
      <div className="-mx-1 flex h-[56vh] flex-col">
        <div className="flex items-center justify-between pb-3">
          <p className="text-[13px] text-muted">Ask it what your customers would. Test chats don’t go to your inbox.</p>
          {lines.length > 0 && <button onClick={() => setLines([])} className="inline-flex items-center gap-1 rounded-lg px-2 py-1 text-[13px] text-muted hover:bg-subtle hover:text-ink"><RotateCcw className="h-3.5 w-3.5" /> Clear</button>}
        </div>
        <div className="flex-1 space-y-2.5 overflow-y-auto rounded-2xl bg-subtle p-4">
          <Bubble role="ai">{bot?.greeting ?? 'Hi! How can I help?'}</Bubble>
          {lines.map((l, i) => (
            <div key={i}>
              <Bubble role={l.role}>{l.content}</Bubble>
              {l.handoff && <p className="mt-1.5 flex items-center gap-1.5 text-[12px] text-accent"><UserRound className="h-3.5 w-3.5" /> On your website, this chat would now go to “Team needed”.</p>}
            </div>
          ))}
          {busy && <div className="flex w-fit gap-1 rounded-2xl border border-line bg-surface px-3.5 py-3">{[0, 1, 2].map((i) => <motion.span key={i} className="h-1.5 w-1.5 rounded-full bg-faint" animate={{ y: [0, -3, 0] }} transition={{ repeat: Infinity, duration: 0.9, delay: i * 0.15 }} />)}</div>}
          <div ref={end} />
        </div>
        <div className="mt-3 flex gap-2">
          <input value={text} onChange={(e) => setText(e.target.value)} onKeyDown={(e) => e.key === 'Enter' && send()} placeholder="e.g. How do I sign up?" autoFocus
            className="h-12 flex-1 rounded-xl border border-line bg-surface px-4 text-[15px] outline-none focus:border-ink/40 focus:ring-4 focus:ring-ink/[0.06]" />
          <button onClick={send} disabled={!text.trim() || busy} className="grid h-12 w-12 place-items-center rounded-xl bg-accent text-accent-ink disabled:opacity-40"><ArrowUp className="h-5 w-5" /></button>
        </div>
      </div>
    </Sheet>
  )
}

export function Bubble({ role, children, who }: { role: string; children: React.ReactNode; who?: string }) {
  const mine = role === 'visitor'
  return (
    <div className={cn('flex flex-col', mine ? 'items-end' : 'items-start')}>
      {who && <span className="mb-1 px-1 text-[11.5px] font-medium text-muted">{who}</span>}
      <div className={cn('max-w-[85%] whitespace-pre-wrap break-words rounded-2xl px-3.5 py-2.5 text-[14.5px] leading-relaxed',
        mine ? 'rounded-br-md bg-ink text-bg' : role === 'team' ? 'rounded-bl-md bg-accent/10 text-ink ring-1 ring-inset ring-accent/25' : 'rounded-bl-md border border-line bg-surface')}>
        {children}
      </div>
    </div>
  )
}
