import { useNavigate } from 'react-router-dom'
import { ChevronRight, Flag, Inbox, Sparkles, ThumbsDown } from 'lucide-react'
import type { WidgetProps } from '@/tools/types'
import { cn, timeAgo } from '@/lib/cn'
import { useLive, useStats, useSupport, type Conversation } from './api'

function Big({ value, note, tone }: { value: string; note: string; tone?: 'accent' }) {
  return (
    <div>
      <p className={cn('text-[34px] font-semibold leading-none tracking-[-0.03em] tabular-nums', tone === 'accent' && 'text-accent')}>{value}</p>
      <p className="mt-2.5 text-[13px] text-muted">{note}</p>
    </div>
  )
}
const NotReady = () => <p className="text-[13.5px] text-muted">Open Support AI to finish setting it up.</p>
const Loading = () => <div className="h-[58px] animate-pulse rounded-xl bg-subtle" />

export function QuestionsWidget(_: WidgetProps) {
  const secret = useSupport((s) => s.secret)
  const { stats, error } = useStats()
  if (!secret) return <NotReady />
  if (!stats) return error ? <p className="text-[13.5px] text-muted">{error}</p> : <Loading />
  return <Big value={stats.questions.toLocaleString()} note={`${stats.chats_7d} chat${stats.chats_7d === 1 ? '' : 's'} in the last 7 days`} />
}

export function AnsweredWidget(_: WidgetProps) {
  const secret = useSupport((s) => s.secret)
  const { stats, error } = useStats()
  if (!secret) return <NotReady />
  if (!stats) return error ? <p className="text-[13.5px] text-muted">{error}</p> : <Loading />
  if (!stats.chats) return <Big value="—" note="Shows after your first chat" />
  const pct = Math.round((stats.solved_by_ai / stats.chats) * 100)
  return (
    <div>
      <Big value={`${pct}%`} note={`${stats.solved_by_ai} of ${stats.chats} chats answered by AI, ${stats.needed_human} needed a person`} />
      <div className="mt-4 flex h-2 overflow-hidden rounded-full bg-line">
        <div className="bg-ink dark:bg-white" style={{ width: `${pct}%` }} />
        <div className="bg-accent" style={{ width: `${100 - pct}%` }} />
      </div>
    </div>
  )
}

export function SatisfactionWidget(_: WidgetProps) {
  const nav = useNavigate()
  const secret = useSupport((s) => s.secret)
  const { stats, error } = useStats()
  if (!secret) return <NotReady />
  if (!stats) return error ? <p className="text-[13.5px] text-muted">{error}</p> : <Loading />
  const pct = stats.rated ? Math.round((stats.helpful / stats.rated) * 100) : 0
  return (
    <div>
      {stats.rated
        ? <Big value={`${pct}%`} note={`${stats.helpful} of ${stats.rated} customers said we answered their question`} />
        : <Big value="—" note="Shows once customers rate their chat" />}
      {stats.rated > 0 && (
        <div className="mt-4 flex h-2 overflow-hidden rounded-full bg-line">
          <div className="bg-emerald-500" style={{ width: `${pct}%` }} />
          <div className="bg-red-500/70" style={{ width: `${100 - pct}%` }} />
        </div>
      )}
      {(stats.not_helpful_open > 0 || stats.learned_to_check > 0 || stats.flagged > 0) && (
        <div className="-mx-2 mt-3 space-y-0.5 text-[13px]">
          {stats.flagged > 0 && (
            <button onClick={() => nav('/tools/support/team?list=flagged')} className="flex w-full items-center gap-2 rounded-lg px-2 py-1.5 text-left hover:bg-subtle">
              <Flag className="h-3.5 w-3.5 text-red-500" /><span className="flex-1">{stats.flagged} flagged chat{stats.flagged === 1 ? '' : 's'}{stats.flagged_unseen ? ` (${stats.flagged_unseen} new)` : ''}</span><ChevronRight className="h-4 w-4 text-faint" />
            </button>
          )}
          {stats.not_helpful_open > 0 && (
            <button onClick={() => nav('/tools/support/team?list=not_helpful')} className="flex w-full items-center gap-2 rounded-lg px-2 py-1.5 text-left hover:bg-subtle">
              <ThumbsDown className="h-3.5 w-3.5 text-red-500" /><span className="flex-1">{stats.not_helpful_open} rated not helpful to fix</span><ChevronRight className="h-4 w-4 text-faint" />
            </button>
          )}
          {stats.learned_to_check > 0 && (
            <button onClick={() => nav('/tools/support/learned')} className="flex w-full items-center gap-2 rounded-lg px-2 py-1.5 text-left hover:bg-subtle">
              <Sparkles className="h-3.5 w-3.5 text-accent" /><span className="flex-1">{stats.learned_to_check} answer{stats.learned_to_check === 1 ? '' : 's'} in your Q&A list to check</span><ChevronRight className="h-4 w-4 text-faint" />
            </button>
          )}
        </div>
      )}
    </div>
  )
}

export function TeamNeededWidget({ placement }: WidgetProps) {
  const nav = useNavigate()
  const secret = useSupport((s) => s.secret)
  if (!secret) return <NotReady />
  return <TeamList max={placement === 'dashboard' ? 3 : 5} onOpen={(id) => nav(`/tools/support/team?chat=${id}`)} />
}

function TeamList({ max, onOpen }: { max: number; onOpen: (id: string) => void }) {
  const { value, error } = useLive<{ conversations: Conversation[] }>('owner.conversations', { filter: 'team' }, 15000)
  if (!value) return error ? <p className="text-[13.5px] text-muted">{error}</p> : <Loading />
  const list = value.conversations.filter((c) => c.status === 'waiting' || !c.seen_by_owner)
  if (!list.length) return (
    <div className="flex items-center gap-3 text-[13.5px] text-muted"><Inbox className="h-5 w-5 text-faint" /> Nobody is waiting. The AI is handling it.</div>
  )
  return (
    <div>
      <Big value={String(list.length)} note={list.length === 1 ? 'chat is waiting for a person' : 'chats are waiting for a person'} tone="accent" />
      <ul className="-mx-2 mt-3">
        {list.slice(0, max).map((c) => (
          <li key={c.id}>
            <button onClick={() => onOpen(c.id)} className="group flex w-full items-center gap-3 rounded-xl px-2 py-2 text-left hover:bg-subtle">
              <span className={cn('h-2 w-2 shrink-0 rounded-full', c.seen_by_owner ? 'bg-line' : 'bg-accent')} />
              <span className="min-w-0 flex-1">
                <span className="block truncate text-[14px] font-medium">{c.first_question || 'New chat'}</span>
                <span className="block text-[12px] text-muted">{c.visitor_name || 'Website visitor'} · {timeAgo(c.last_message_at)}</span>
              </span>
              <ChevronRight className="h-4 w-4 text-faint transition-transform group-hover:translate-x-0.5" />
            </button>
          </li>
        ))}
      </ul>
    </div>
  )
}
