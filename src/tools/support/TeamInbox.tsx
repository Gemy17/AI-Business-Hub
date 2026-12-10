import { useEffect, useRef, useState } from 'react'
import { useSearchParams } from 'react-router-dom'
import { Bot as BotIcon, Check, CheckCircle2, ExternalLink, Flag, Inbox, Mail, Send, ThumbsDown, ThumbsUp, User } from 'lucide-react'
import { Button } from '@/components/ui/Button'
import { Empty, Segmented } from '@/components/ui/Controls'
import { toast } from '@/components/ui/Toast'
import { cn, timeAgo } from '@/lib/cn'
import { api, useLive, type Conversation, type Msg } from './api'
import { Bubble } from './TryChat'

const STATUS: Record<Conversation['status'], { label: string; cls: string }> = {
  waiting: { label: 'Waiting for you', cls: 'bg-accent/10 text-accent' },
  human: { label: 'With your team', cls: 'bg-ink/[0.07] text-ink dark:bg-white/10' },
  ai: { label: 'AI answered', cls: 'bg-subtle text-muted' },
  closed: { label: 'Done', cls: 'bg-subtle text-muted' },
}

export function TeamInbox() {
  const [params, setParams] = useSearchParams()
  const [filter, setFilter] = useState<'team' | 'not_helpful' | 'flagged' | 'all'>(() => { const l = params.get('list'); return l === 'not_helpful' || l === 'flagged' || l === 'all' ? l : 'team' })
  const { value, error, reload } = useLive<{ conversations: Conversation[] }>('owner.conversations', filter === 'all' ? {} : { filter }, 8000)
  const selected = params.get('chat')
  const list = value?.conversations ?? []

  useEffect(() => {
    if (!selected && list.length) setParams({ chat: list[0].id }, { replace: true })
  }, [selected, list, setParams])

  return (
    <div className="grid h-[calc(100vh-290px)] min-h-[520px] grid-cols-[340px_1fr] overflow-hidden rounded-2xl border border-line bg-surface shadow-card">
      <aside className="flex min-h-0 flex-col border-r border-line">
        <div className="border-b border-line p-3">
          <Segmented id="inbox-filter" value={filter} onChange={(v) => setFilter(v)} options={[{ value: 'team', label: 'Team needed' }, { value: 'not_helpful', label: 'Not helpful' }, { value: 'flagged', label: 'Flagged' }, { value: 'all', label: 'All' }]} />
        </div>
        <div className="min-h-0 flex-1 overflow-y-auto">
          {!value && !error && <div className="space-y-2 p-3">{[0, 1, 2].map((i) => <div key={i} className="h-16 animate-pulse rounded-xl bg-subtle" />)}</div>}
          {error && <p className="p-5 text-[14px] text-muted">{error}</p>}
          {value && !list.length && (
            <div className="p-8 text-center text-[14px] text-muted"><Inbox className="mx-auto mb-3 h-6 w-6 text-faint" />{filter === 'team' ? 'No chats need you right now.' : filter === 'not_helpful' ? 'No one has said an answer didn’t help. Nice.' : filter === 'flagged' ? 'Nobody has been rude or asked for anything harmful.' : 'No chats yet. They’ll show here once the chat is on your website.'}</div>
          )}
          {list.map((c) => (
            <button key={c.id} onClick={() => setParams({ chat: c.id })} className={cn('block w-full border-b border-line px-4 py-3.5 text-left transition-colors', selected === c.id ? 'bg-subtle' : 'hover:bg-subtle/60')}>
              <div className="flex items-center gap-2">
                {!c.seen_by_owner && <span className="h-2 w-2 shrink-0 rounded-full bg-accent" />}
                <span className={cn('min-w-0 flex-1 truncate text-[14.5px]', !c.seen_by_owner ? 'font-semibold' : 'font-medium')}>{c.first_question || 'New chat'}</span>
                <span className="shrink-0 text-[12px] text-faint">{timeAgo(c.last_message_at)}</span>
              </div>
              <div className="mt-1 flex items-center gap-2">
                <span className={cn('rounded-md px-1.5 py-0.5 text-[11px] font-medium', STATUS[c.status].cls)}>{STATUS[c.status].label}</span>
                {c.flagged && <span className="inline-flex items-center gap-1 rounded-md bg-red-500/10 px-1.5 py-0.5 text-[11px] font-medium text-red-600 dark:text-red-400"><Flag className="h-3 w-3" /> Flagged</span>}
                {c.rating === 'no' && <span className="inline-flex items-center gap-1 rounded-md bg-red-500/10 px-1.5 py-0.5 text-[11px] font-medium text-red-600 dark:text-red-400"><ThumbsDown className="h-3 w-3" /> Not helpful</span>}
                {c.rating === 'yes' && <ThumbsUp className="h-3.5 w-3.5 text-emerald-600" />}
                <span className="truncate text-[12.5px] text-muted">{c.visitor_name || 'Website visitor'}</span>
              </div>
            </button>
          ))}
        </div>
      </aside>
      <section className="flex min-h-0 flex-col">
        {selected ? <ChatView key={selected} id={selected} onChange={reload} /> : <div className="grid flex-1 place-items-center"><Empty icon={<Inbox className="h-5 w-5" />} title="Pick a chat" body="Chats the AI couldn’t answer show up here for you to reply to." /></div>}
      </section>
    </div>
  )
}

function ChatView({ id, onChange }: { id: string; onChange: () => void }) {
  const { value, error, reload } = useLive<{ conversation: Conversation; messages: Msg[] }>('owner.conversation', { id }, 4000)
  const [text, setText] = useState('')
  const [teach, setTeach] = useState(true)
  const [busy, setBusy] = useState(false)
  const end = useRef<HTMLDivElement>(null)
  const count = value?.messages.length ?? 0
  useEffect(() => { end.current?.scrollIntoView({ block: 'end' }) }, [count])
  useEffect(() => { if (value) onChange() }, [value?.conversation.seen_by_owner]) // eslint-disable-line react-hooks/exhaustive-deps

  if (error) return <p className="p-6 text-[14px] text-muted">{error}</p>
  if (!value) return <div className="flex-1 animate-pulse bg-subtle/50" />
  const { conversation: c, messages } = value
  const lastQuestion = [...messages].reverse().find((m) => m.role === 'visitor')?.content ?? ''

  const reply = async () => {
    const t = text.trim()
    if (!t) return
    setBusy(true)
    try {
      await api('owner.reply', { id, text: t, ...(teach && lastQuestion ? { teach_question: lastQuestion, teach_answer: t } : {}) })
      setText('')
      if (teach && lastQuestion) toast.success('Sent. The AI will know this answer next time.')
      else toast.success('Reply sent')
      reload(); onChange()
    } catch (e) { toast.error((e as Error).message) } finally { setBusy(false) }
  }
  const setStatus = async (status: Conversation['status']) => {
    try { await api('owner.set_status', { id, status }); toast(status === 'ai' ? 'Handed back to the AI' : 'Marked as done'); reload(); onChange() } catch (e) { toast.error((e as Error).message) }
  }

  return (
    <>
      <header className="flex items-center gap-3 border-b border-line px-5 py-3.5">
        <div className="min-w-0 flex-1">
          <p className="truncate text-[15px] font-semibold">{c.visitor_name || 'Website visitor'}</p>
          <p className="flex items-center gap-3 truncate text-[12.5px] text-muted">
            {c.visitor_contact && <span className="inline-flex items-center gap-1"><Mail className="h-3.5 w-3.5" />{c.visitor_contact}</span>}
            {c.page_url && <a href={c.page_url} target="_blank" rel="noreferrer" className="inline-flex items-center gap-1 truncate hover:text-ink"><ExternalLink className="h-3.5 w-3.5" />{c.page_url.replace(/^https?:\/\//, '')}</a>}
            <span>Started {timeAgo(c.created_at)}</span>
            {c.rating === 'no' && <span className="inline-flex items-center gap-1 font-medium text-red-600 dark:text-red-400"><ThumbsDown className="h-3.5 w-3.5" /> Said it didn’t help</span>}
            {c.rating === 'yes' && <span className="inline-flex items-center gap-1 font-medium text-emerald-600"><ThumbsUp className="h-3.5 w-3.5" /> Said it helped</span>}
          </p>
        </div>
        <span className={cn('rounded-md px-2 py-1 text-[12px] font-medium', STATUS[c.status].cls)}>{STATUS[c.status].label}</span>
        {c.status !== 'ai' && <Button size="sm" variant="secondary" onClick={() => setStatus('ai')}><BotIcon className="h-4 w-4" /> Hand back to AI</Button>}
        {c.status !== 'closed' && <Button size="sm" variant="secondary" onClick={() => setStatus('closed')}><CheckCircle2 className="h-4 w-4" /> Done</Button>}
      </header>
      {c.flagged && (
        <div className="flex items-start gap-3 border-b border-red-500/20 bg-red-500/[0.06] px-5 py-3 text-[13.5px]">
          <Flag className="mt-0.5 h-4 w-4 shrink-0 text-red-600 dark:text-red-400" />
          <div>
            <p className="font-semibold text-red-700 dark:text-red-300">Flagged: {c.flag_reason || 'rude or harmful message'}</p>
            <p className="mt-0.5 text-muted">
              <span className="inline-flex items-center gap-1"><User className="h-3.5 w-3.5" />{c.visitor_name || (c.visitor_id.startsWith('u_') ? `Signed-in user ${c.visitor_id.slice(2)}` : `Visitor ${c.visitor_id.slice(2, 10)}`)}</span>
              {c.flagged_at && <> · {new Date(c.flagged_at).toLocaleString()}</>}
              {c.page_url && <> · on {c.page_url.replace(/^https?:\/\//, '')}</>}
            </p>
            <p className="mt-0.5 text-muted">The AI refused politely. Their exact words are in the chat below.</p>
          </div>
        </div>
      )}
      <div className="min-h-0 flex-1 space-y-2.5 overflow-y-auto bg-subtle/60 px-5 py-5">
        {messages.map((m) => m.role === 'system'
          ? <p key={m.id} className="mx-auto w-fit rounded-full bg-line/60 px-3 py-1 text-center text-[12px] text-muted">{m.content}</p>
          : <Bubble key={m.id} role={m.role} who={m.role === 'team' ? 'You (team)' : m.role === 'ai' ? 'AI' : undefined}>{m.content}</Bubble>)}
        <div ref={end} />
      </div>
      <footer className="border-t border-line p-4">
        <div className="flex gap-2">
          <textarea value={text} onChange={(e) => setText(e.target.value)} onKeyDown={(e) => { if (e.key === 'Enter' && (e.ctrlKey || e.metaKey)) reply() }} rows={2}
            placeholder="Type your reply. The visitor sees it in the chat straight away."
            className="flex-1 resize-none rounded-xl border border-line bg-surface px-3.5 py-2.5 text-[15px] outline-none focus:border-ink/40 focus:ring-4 focus:ring-ink/[0.06]" />
          <Button variant="accent" size="lg" className="h-auto" loading={busy} disabled={!text.trim()} onClick={reply}><Send className="h-4 w-4" /> Send</Button>
        </div>
        {lastQuestion && (
          <button onClick={() => setTeach((t) => !t)} className="mt-2.5 flex items-center gap-2 text-[13px] text-muted hover:text-ink">
            <span className={cn('grid h-4 w-4 place-items-center rounded border', teach ? 'border-ink bg-ink text-bg' : 'border-line')}>{teach && <Check className="h-3 w-3" strokeWidth={3} />}</span>
            Also teach the AI this answer, so it can answer this question itself next time
          </button>
        )}
      </footer>
    </>
  )
}
