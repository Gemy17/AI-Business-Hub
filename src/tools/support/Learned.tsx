import { useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { AnimatePresence, motion } from 'framer-motion'
import { Check, MessageSquareText, Pencil, Sparkles, ThumbsDown, ThumbsUp, Trash2 } from 'lucide-react'
import { Button } from '@/components/ui/Button'
import { Badge, Empty, Segmented } from '@/components/ui/Controls'
import { Input, Textarea } from '@/components/ui/Input'
import { toast } from '@/components/ui/Toast'
import { timeAgo } from '@/lib/cn'
import { api, useLive, useStats, useSupport, type LearnedAnswer } from './api'

const STATUS: Record<LearnedAnswer['status'], { label: string; tone: 'accent' | 'good' | 'neutral' | 'bad' }> = {
  learned: { label: 'Not checked yet', tone: 'accent' },
  trusted: { label: 'A customer said it helped', tone: 'good' },
  approved: { label: 'Approved by you', tone: 'neutral' },
  rejected: { label: 'Turned off', tone: 'bad' },
}

/** Answers the AI worked out itself from the business's own info, for the owner to approve, fix or remove. */
export function LearnedPage() {
  const nav = useNavigate()
  const bot = useSupport((s) => s.bot)
  const [filter, setFilter] = useState<'to_check' | 'all'>('to_check')
  const { value, error, reload } = useLive<{ answers: LearnedAnswer[] }>('owner.answers', { filter }, 20000)
  const { refresh } = useStats()
  const list = value?.answers ?? []
  const changed = () => { reload(); refresh() }

  return (
    <div className="space-y-5">
      <div className="flex items-start gap-4">
        <div className="flex-1">
          <p className="text-[14.5px] text-muted">When a question isn’t in your saved answers, the AI can work one out from your own website and documents. Those answers land here. Approve the good ones with one tap, fix any that are off, or remove them. Answers a customer said helped are already being reused.</p>
          {bot && !bot.auto_answer && (
            <p className="mt-2 text-[13.5px]"><span className="font-medium">“AI answers new questions” is off,</span> <button className="text-accent underline-offset-2 hover:underline" onClick={() => nav('/tools/support/install#learning')}>turn it on in settings</button>.</p>
          )}
        </div>
        <Segmented id="learned-filter" value={filter} onChange={setFilter} options={[{ value: 'to_check', label: 'To check' }, { value: 'all', label: 'All' }]} />
      </div>
      {error && <p className="text-[14px] text-muted">{error}</p>}
      {!value && !error && <div className="space-y-3">{[0, 1].map((i) => <div key={i} className="h-32 animate-pulse rounded-2xl bg-subtle" />)}</div>}
      {value && !list.length && (
        <div className="card p-10"><Empty icon={<Sparkles className="h-5 w-5" />} title={filter === 'to_check' ? 'Nothing to check' : 'No learned answers yet'} body="New answers the AI works out will show here." /></div>
      )}
      <AnimatePresence initial={false}>
        {list.map((a) => <AnswerCard key={a.id} a={a} onChange={changed} />)}
      </AnimatePresence>
    </div>
  )
}

function AnswerCard({ a, onChange }: { a: LearnedAnswer; onChange: () => void }) {
  const nav = useNavigate()
  const [editing, setEditing] = useState(false)
  const [q, setQ] = useState(a.question)
  const [ans, setAns] = useState(a.answer)
  const [busy, setBusy] = useState<string>()
  const run = async (op: 'approve' | 'edit' | 'delete', done: string) => {
    setBusy(op)
    try { await api('owner.answer_update', { id: a.id, op, question: q, answer: ans }); toast.success(done); setEditing(false); onChange() } catch (e) { toast.error((e as Error).message) } finally { setBusy(undefined) }
  }
  const s = STATUS[a.status]
  return (
    <motion.section layout initial={{ opacity: 0, y: 6 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, height: 0, marginTop: 0 }} className="card overflow-hidden p-5">
      <div className="flex items-center gap-2 text-[12.5px] text-muted">
        <Badge tone={s.tone}>{s.label}</Badge>
        {a.helpful_yes > 0 && <span className="inline-flex items-center gap-1 text-emerald-600"><ThumbsUp className="h-3.5 w-3.5" />{a.helpful_yes}</span>}
        {a.helpful_no > 0 && <span className="inline-flex items-center gap-1 text-red-600 dark:text-red-400"><ThumbsDown className="h-3.5 w-3.5" />{a.helpful_no}</span>}
        <span className="ml-auto">{timeAgo(a.created_at)}</span>
      </div>
      {editing ? (
        <div className="mt-3 space-y-3">
          <Input label="Question" value={q} onChange={(e) => setQ(e.target.value)} />
          <Textarea label="Answer" rows={5} value={ans} onChange={(e) => setAns(e.target.value)} />
          <div className="flex justify-end gap-2">
            <Button size="sm" variant="secondary" onClick={() => { setEditing(false); setQ(a.question); setAns(a.answer) }}>Cancel</Button>
            <Button size="sm" loading={busy === 'edit'} disabled={!q.trim() || !ans.trim()} onClick={() => run('edit', 'Saved and approved')}><Check className="h-4 w-4" /> Save and approve</Button>
          </div>
        </div>
      ) : (
        <>
          <p className="mt-3 text-[15px] font-semibold">{a.question}</p>
          <p className="mt-1.5 whitespace-pre-wrap text-[14.5px] leading-relaxed text-muted">{a.answer}</p>
          <div className="mt-4 flex flex-wrap items-center gap-2">
            {a.status !== 'approved' && <Button size="sm" variant="accent" loading={busy === 'approve'} onClick={() => run('approve', 'Approved. The AI will reuse this answer.')}><Check className="h-4 w-4" /> Approve</Button>}
            <Button size="sm" variant="secondary" onClick={() => setEditing(true)}><Pencil className="h-4 w-4" /> Edit</Button>
            <Button size="sm" variant="secondary" loading={busy === 'delete'} onClick={() => run('delete', 'Removed')}><Trash2 className="h-4 w-4" /> Remove</Button>
            {a.conversation_id && <Button size="sm" variant="ghost" className="ml-auto" onClick={() => nav(`/tools/support/team?list=all&chat=${a.conversation_id}`)}><MessageSquareText className="h-4 w-4" /> See the chat</Button>}
          </div>
        </>
      )}
    </motion.section>
  )
}
