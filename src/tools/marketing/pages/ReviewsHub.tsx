import { useState } from 'react'
import { Copy, ExternalLink, MessageCircle, MessageSquareReply, Send, Star } from 'lucide-react'
import { Button } from '@/components/ui/Button'
import { cn } from '@/lib/cn'
import { useCtx } from '../brain'
import { Embedded } from '../embed'
import { checkReply } from '../managers'
import { ReviewsPage } from '../mini/Reviews'
import { CommentHelper } from '../mini/Comments'
import { useMkt } from '../store'
import { copyText, ManagerNotesList, OffNote, SubTabs, useTab } from '../ui'
import { reviewReplies } from '../words'

type Tab = 'ask' | 'reply' | 'comments'

/** Reviews (main tool): ask happy customers for a review, and reply to the reviews you get. */
export function ReviewsHub() {
  const on = useMkt((s) => !s.off.reviews)
  const [tab, setTab] = useTab<Tab>('ask')
  if (!on) return <OffNote name="Reviews" />
  return (
    <div>
      <SubTabs tabs={[{ id: 'ask', label: 'Ask for reviews', icon: Send }, { id: 'reply', label: 'Reply to a review', icon: MessageSquareReply }, { id: 'comments', label: 'Reply to a comment', icon: MessageCircle }]} value={tab} onChange={setTab} />
      <Embedded.Provider value>{tab === 'ask' ? <ReviewsPage /> : tab === 'reply' ? <ReviewReply /> : <CommentHelper />}</Embedded.Provider>
    </div>
  )
}

function ReviewReply() {
  const c = useCtx()
  const [stars, setStars] = useState(5)
  const [name, setName] = useState('')
  const [text, setText] = useState('')
  const [edit, setEdit] = useState<Record<number, string>>({})
  const replies = reviewReplies(c, stars, name.trim(), text)
  return (
    <div className="grid grid-cols-[minmax(0,1fr)_minmax(0,1.2fr)] gap-5">
      <section className="card p-6">
        <h3 className="text-[16px] font-semibold">The review</h3>
        <p className="text-[13.5px] text-muted">Replying to every review, good or bad, shows people you care. Google likes it too.</p>
        <div className="mt-3 flex gap-1">{[1, 2, 3, 4, 5].map((n) => <button key={n} onClick={() => { setStars(n); setEdit({}) }} aria-label={`${n} stars`}><Star className={cn('h-7 w-7', n <= stars ? 'fill-accent text-accent' : 'text-line')} /></button>)}</div>
        <input value={name} onChange={(e) => setName(e.target.value)} placeholder="Their name" className="mt-3 h-10 w-full rounded-xl border border-line bg-surface px-3 text-[14px] outline-none focus:border-ink/40" />
        <textarea value={text} onChange={(e) => setText(e.target.value)} rows={4} placeholder="Paste what they wrote (optional)" className="mt-2 w-full rounded-xl border border-line bg-surface px-3 py-2 text-[14px] outline-none focus:border-ink/40" />
        <Button className="mt-3" size="sm" variant="ghost" onClick={() => window.open('https://business.google.com/reviews', '_blank')}><ExternalLink className="h-4 w-4" />Open my Google reviews</Button>
      </section>
      <section className="card p-6">
        <h3 className="mb-3 text-[16px] font-semibold">Replies ready to use</h3>
        <div className="space-y-3">
          {replies.map((r, i) => {
            const val = edit[i] ?? r
            return (
              <div key={i} className="rounded-xl bg-subtle p-3">
                <textarea value={val} onChange={(e) => setEdit({ ...edit, [i]: e.target.value })} rows={3} className="w-full resize-none bg-transparent text-[14px] outline-none" />
                <ManagerNotesList notes={checkReply(val, 'reviews')} />
                <Button size="sm" variant="secondary" onClick={() => copyText(val, 'Reply copied. Paste it under the review on Google.')}><Copy className="h-4 w-4" />Copy</Button>
              </div>
            )
          })}
        </div>
        {stars <= 2 && <p className="mt-3 text-[12.5px] text-muted">Tip: reply within a day, say sorry once, and move the chat to a call. Never argue in public.</p>}
      </section>
    </div>
  )
}
