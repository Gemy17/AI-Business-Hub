import { useState } from 'react'
import { Copy } from 'lucide-react'
import { Button } from '@/components/ui/Button'
import { cn } from '@/lib/cn'
import { useCtx } from '../brain'
import { checkReply } from '../managers'
import { copyText, ManagerNotesList } from '../ui'
import { COMMENT_KIND, commentReplies, guessComment, type CommentKind } from '../words'

/** Comment Helper (built into Posts): paste a comment or message, get replies ready to copy. */
export function CommentHelper() {
  const c = useCtx()
  const [text, setText] = useState('')
  const [name, setName] = useState('')
  const [kind, setKind] = useState<CommentKind | null>(null)
  const k = kind ?? (text.trim() ? guessComment(text) : 'question')
  const replies = commentReplies(c, k, name.trim())
  const [edit, setEdit] = useState<Record<number, string>>({})
  return (
    <div className="grid grid-cols-[minmax(0,1fr)_minmax(0,1.2fr)] gap-5">
      <section className="card p-6">
        <h3 className="text-[16px] font-semibold">Paste a comment or message</h3>
        <p className="text-[13.5px] text-muted">From Facebook, Instagram, Google or anywhere. It works out what kind it is.</p>
        <input value={name} onChange={(e) => setName(e.target.value)} placeholder="Their name (optional)" className="mt-3 h-10 w-full rounded-xl border border-line bg-surface px-3 text-[14px] outline-none focus:border-ink/40" />
        <textarea value={text} onChange={(e) => { setText(e.target.value); setKind(null); setEdit({}) }} rows={5} placeholder="e.g. How much do you charge for…?" className="mt-2 w-full rounded-xl border border-line bg-surface px-3 py-2 text-[14px] outline-none focus:border-ink/40" />
        <div className="mt-3 flex flex-wrap gap-1.5">{(Object.keys(COMMENT_KIND) as CommentKind[]).map((x) => <button key={x} onClick={() => { setKind(x); setEdit({}) }} className={cn('rounded-full px-3 py-1.5 text-[12.5px] font-medium', k === x ? 'bg-ink text-bg' : 'bg-subtle text-muted hover:text-ink')}>{COMMENT_KIND[x]}</button>)}</div>
      </section>
      <section className="card p-6">
        <h3 className="mb-3 text-[16px] font-semibold">Replies ready to use</h3>
        <div className="space-y-3">
          {replies.map((r, i) => {
            const val = edit[i] ?? r
            return (
              <div key={i} className="rounded-xl bg-subtle p-3">
                <textarea value={val} onChange={(e) => setEdit({ ...edit, [i]: e.target.value })} rows={3} className="w-full resize-none bg-transparent text-[14px] outline-none" />
                <ManagerNotesList notes={checkReply(val, 'comments')} />
                <Button size="sm" variant="secondary" onClick={() => copyText(val, 'Reply copied. Paste it under the comment.')}><Copy className="h-4 w-4" />Copy</Button>
              </div>
            )
          })}
        </div>
        {k === 'complaint' && <p className="mt-3 text-[12.5px] text-muted">For complaints: reply once in public, kindly, then take it to a private message or call.</p>}
      </section>
    </div>
  )
}
