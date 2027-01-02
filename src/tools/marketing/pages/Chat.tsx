import { useEffect, useMemo, useRef, useState } from 'react'
import { useNavigate, useSearchParams } from 'react-router-dom'
import { AnimatePresence, motion } from 'framer-motion'
import { ArrowRight, ArrowUp, Check, ImagePlus, MessageSquarePlus, MessagesSquare, Palette, Trash2, X } from 'lucide-react'
import { Button } from '@/components/ui/Button'
import { toast } from '@/components/ui/Toast'
import { cn } from '@/lib/cn'
import { useCtx, type Ctx } from '../brain'
import { shrinkPhoto } from '../draw'
import { checkPost } from '../managers'
import { NETWORKS, NETWORK_NAME, newId, useMkt, type Chat, type ChatMsg, type Network, type Post } from '../store'
import { newChat, send, STARTERS } from '../chat/engine'
import { Chip, DesignImage, ManagerNotes, OffNote, fmtWhen } from '../ui'

const toLocal = (iso: string) => { const d = new Date(iso); d.setMinutes(d.getMinutes() - d.getTimezoneOffset()); return d.toISOString().slice(0, 16) }
const STATUS: Record<Post['status'], string> = { waiting: 'Needs your OK', approved: 'Approved', posted: 'Posted', failed: 'Didn’t go out', draft: 'Draft', skipped: 'Deleted' }

/** Chat: build and change posts by typing. Free: the answers come from chat/engine.ts, not an AI service. */
export function ChatPage() {
  const on = useMkt((s) => !s.off.posts)
  return on ? <ChatRoom /> : <OffNote name="Posts" />
}

function ChatRoom() {
  const c = useCtx()
  const s = useMkt()
  const [params, setParams] = useSearchParams()
  // A new chat isn't saved until something is said in it.
  const [fresh, setFresh] = useState<Chat>(() => newChat())
  const [typing, setTyping] = useState('')
  const [text, setText] = useState('')
  const [photo, setPhoto] = useState('')
  const file = useRef<HTMLInputElement>(null)
  const box = useRef<HTMLTextAreaElement>(null)
  const list = useRef<HTMLDivElement>(null)
  const id = params.get('c')
  const forPost = params.get('post')
  const saved = s.chats.find((x) => x.id === id) ?? (!id && !forPost && !params.get('new') ? s.chats[0] : undefined)
  const chat = saved ?? fresh
  const open = (x: string) => setParams({ c: x }, { replace: true })

  // "Edit in chat" on a post opens the chat it was made in, or starts one about it.
  useEffect(() => {
    if (!forPost) return
    const all = useMkt.getState().chats
    const was = all.find((x) => x.postIds.includes(forPost))
    const next = was ? { ...was, postId: forPost } : newChat(forPost)
    useMkt.getState().saveChat(next)
    open(next.id)
  }, [forPost]) // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => { list.current?.scrollTo({ top: list.current.scrollHeight, behavior: 'smooth' }) }, [chat.id, chat.msgs.length, typing])

  const say = async (words: string) => {
    const t = words.trim()
    if ((!t && !photo) || typing) return
    const at = new Date().toISOString()
    const next: Chat = { ...chat, updatedAt: at, msgs: [...chat.msgs, { id: newId(), at, who: 'you', text: t || 'Use this photo', ...(photo ? { photo: true } : {}) }] }
    const pic = photo
    setText(''); setPhoto(''); setTyping(next.id)
    s.saveChat(next); open(next.id)
    // A short pause so the answer doesn't jump in before the message is read.
    await new Promise((r) => setTimeout(r, 350))
    try { await send(c, useMkt.getState().chats.find((x) => x.id === next.id) ?? next, t, pic || undefined) } finally { setTyping('') }
    box.current?.focus()
  }
  const addPhoto = async (f?: File) => { if (!f) return; try { setPhoto(await shrinkPhoto(f)) } catch (e) { toast.error((e as Error).message) } }
  const start = () => { setFresh(newChat()); setParams({ new: '1' }, { replace: true }); setTimeout(() => box.current?.focus(), 50) }
  const remove = (x: Chat) => { s.removeChat(x.id); if (x.id === chat.id) setParams({}, { replace: true }); toast('Chat deleted. Its posts are still in Posts.') }
  const pick = (postId: string) => s.saveChat({ ...chat, postId, postIds: chat.postIds.includes(postId) ? chat.postIds : [...chat.postIds, postId] })

  const post = s.posts.find((p) => p.id === chat.postId && p.status !== 'skipped')
  const posts = chat.postIds.map((x) => s.posts.find((p) => p.id === x)).filter((p): p is Post => !!p && p.status !== 'skipped')
  const chats = useMemo(() => [...s.chats].sort((a, b) => b.updatedAt.localeCompare(a.updatedAt)), [s.chats])
  const lastAi = [...chat.msgs].reverse().find((m) => m.who === 'ai')

  return (
    <div className="grid h-[calc(100vh-325px)] min-h-[400px] grid-cols-[190px_minmax(0,1fr)_minmax(270px,340px)] gap-4 max-[1100px]:grid-cols-[150px_minmax(0,1fr)_270px]">
      <aside className="flex min-h-0 flex-col gap-2">
        <Button variant="secondary" full onClick={start}><MessageSquarePlus className="h-4 w-4" />New chat</Button>
        <div className="min-h-0 flex-1 space-y-0.5 overflow-y-auto">
          {chats.map((x) => (
            <div key={x.id} className={cn('group flex items-center rounded-xl', x.id === chat.id ? 'bg-subtle' : 'hover:bg-subtle')}>
              <button onClick={() => open(x.id)} className={cn('min-w-0 flex-1 truncate px-3 py-2 text-left text-[13.5px]', x.id === chat.id ? 'font-semibold' : 'text-muted')}>{x.title}</button>
              <button onClick={() => remove(x)} aria-label={`Delete chat ${x.title}`} className="mr-1 rounded-lg p-1.5 text-muted opacity-0 hover:text-bad focus:opacity-100 group-hover:opacity-100"><Trash2 className="h-3.5 w-3.5" /></button>
            </div>
          ))}
        </div>
      </aside>

      <section className="card flex min-h-0 flex-col overflow-hidden">
        <div ref={list} className="min-h-0 flex-1 space-y-4 overflow-y-auto p-5" aria-live="polite">
          {!chat.msgs.length && (
            <div className="grid h-full place-items-center">
              <div className="max-w-md text-center">
                <span className="mx-auto grid h-12 w-12 place-items-center rounded-2xl bg-accent/10 text-accent"><MessagesSquare className="h-6 w-6" /></span>
                <h2 className="mt-3 text-[22px] font-semibold tracking-tight">What should we post about?</h2>
                <p className="mt-1 text-[14px] text-muted">Say it in your own words. You get a post with a picture, ready to change or approve.</p>
                <div className="mt-5 flex flex-wrap justify-center gap-2">{STARTERS(c).map((x) => <Suggest key={x} onClick={() => say(x)}>{x}</Suggest>)}</div>
              </div>
            </div>
          )}
          {chat.msgs.map((m) => <Message key={m.id} m={m} current={chat.postId} onPick={pick} onSay={say} last={m === lastAi && !typing} />)}
          {typing === chat.id && <div className="flex w-fit gap-1 rounded-2xl bg-subtle px-4 py-3.5" aria-label="Writing">{[0, 1, 2].map((i) => <motion.span key={i} className="h-1.5 w-1.5 rounded-full bg-muted" animate={{ opacity: [0.25, 1, 0.25] }} transition={{ duration: 0.9, repeat: Infinity, delay: i * 0.15 }} />)}</div>}
        </div>
        <div className="border-t border-line p-3">
          {photo && <div className="mb-2 flex items-center gap-2 text-[13px] text-muted"><img src={photo} alt="Your photo" className="h-12 w-12 rounded-lg object-cover" />This photo goes on the post.<button onClick={() => setPhoto('')} aria-label="Remove photo" className="rounded-lg p-1 hover:text-ink"><X className="h-4 w-4" /></button></div>}
          <div className="flex items-end gap-2">
            <input ref={file} type="file" accept="image/*" className="hidden" onChange={(e) => { addPhoto(e.target.files?.[0]); e.target.value = '' }} />
            <Button variant="ghost" aria-label="Add a photo" title="Add a photo" className="h-11 w-11 px-0" onClick={() => file.current?.click()}><ImagePlus className="h-5 w-5" /></Button>
            <textarea ref={box} autoFocus value={text} onChange={(e) => setText(e.target.value)} onKeyDown={(e) => { if (e.key === 'Enter' && !e.shiftKey && !e.nativeEvent.isComposing) { e.preventDefault(); say(text) } }} rows={Math.min(5, Math.max(1, text.split('\n').length, Math.ceil(text.length / 60)))} aria-label="Message" placeholder={post ? 'Change it, or ask for more' : 'Build me a post about…'} className="min-h-[44px] flex-1 resize-none rounded-xl border border-line bg-surface px-3.5 py-2.5 text-[15px] leading-relaxed outline-none focus:border-ink/40" />
            <Button variant="accent" aria-label="Send" className="h-11 w-11 px-0" disabled={(!text.trim() && !photo) || !!typing} onClick={() => say(text)}><ArrowUp className="h-5 w-5" /></Button>
          </div>
          <p className="mt-1.5 px-1 text-[12px] text-muted">Free, no AI credits. Plain requests work best.</p>
        </div>
      </section>

      <aside className="min-h-0 overflow-y-auto">
        {posts.length > 1 && (
          <div className="mb-3 flex gap-2 overflow-x-auto p-0.5">
            {posts.map((p, i) => <button key={p.id} onClick={() => pick(p.id)} aria-label={`Post ${i + 1}`} aria-pressed={p.id === post?.id} className={cn('w-14 shrink-0 rounded-xl ring-2', p.id === post?.id ? 'ring-ink' : 'ring-transparent opacity-70 hover:opacity-100')}><DesignImage d={s.designs.find((d) => d.id === p.designId)} className="aspect-square w-full" scale={0.12} /></button>)}
          </div>
        )}
        {post ? <PostPanel key={post.id} p={post} c={c} /> : <div className="grid h-full place-items-center rounded-2xl border border-dashed border-line p-6 text-center text-[13.5px] text-muted">Your post shows up here as you build it.</div>}
      </aside>
    </div>
  )
}

const Suggest = ({ children, onClick }: { children: React.ReactNode; onClick: () => void }) => <button onClick={onClick} className="rounded-full bg-surface px-3 py-1.5 text-left text-[13px] font-medium ring-1 ring-inset ring-line transition-colors hover:bg-subtle">{children}</button>

function Message({ m, current, onPick, onSay, last }: { m: ChatMsg; current?: string; onPick: (id: string) => void; onSay: (t: string) => void; last: boolean }) {
  const nav = useNavigate()
  const s = useMkt()
  if (m.who === 'you') return <div className="ml-auto w-fit max-w-[80%] whitespace-pre-wrap rounded-2xl rounded-br-md bg-btn px-4 py-2.5 text-[14.5px] leading-relaxed text-btn-ink">{m.photo && <ImagePlus className="mr-1.5 inline h-4 w-4" />}{m.text}</div>
  const posts = (m.posts || []).map((x) => s.posts.find((p) => p.id === x)).filter((p): p is Post => !!p && p.status !== 'skipped')
  return (
    <motion.div initial={{ opacity: 0, y: 6 }} animate={{ opacity: 1, y: 0 }} className="max-w-[88%]">
      <div className="w-fit whitespace-pre-wrap rounded-2xl rounded-bl-md bg-subtle px-4 py-2.5 text-[14.5px] leading-relaxed">{m.text}</div>
      {/* One post is already shown on the right; a list needs its own buttons. */}
      {(posts.length > 1 || (posts.length === 1 && posts[0].id !== current)) && (
        <div className="mt-2 grid grid-cols-2 gap-2">
          {posts.map((p) => (
            <button key={p.id} onClick={() => onPick(p.id)} className={cn('flex min-w-0 items-center gap-2.5 rounded-xl p-2 text-left ring-1 ring-inset', p.id === current ? 'ring-ink' : 'ring-line hover:bg-subtle')}>
              <DesignImage d={s.designs.find((d) => d.id === p.designId)} className="aspect-square w-12 shrink-0" scale={0.12} />
              <span className="min-w-0"><span className="block text-[12px] font-semibold">{fmtWhen(p.when)}</span><span className="line-clamp-2 text-[12.5px] text-muted">{p.text}</span></span>
            </button>
          ))}
        </div>
      )}
      {m.link && <Button size="sm" variant="secondary" className="mt-2" onClick={() => nav(m.link!.to)}>{m.link.label}<ArrowRight className="h-3.5 w-3.5" /></Button>}
      {last && !!m.chips?.length && <div className="mt-2 flex flex-wrap gap-1.5">{m.chips.map((x) => <Suggest key={x} onClick={() => onSay(x)}>{x}</Suggest>)}</div>}
    </motion.div>
  )
}

/** The post being worked on: change it by hand here, or by chatting. */
function PostPanel({ p, c }: { p: Post; c: Ctx }) {
  const nav = useNavigate()
  const s = useMkt()
  const [text, setText] = useState(p.text)
  const design = s.designs.find((d) => d.id === p.designId)
  const locked = p.status === 'posted'
  useEffect(() => setText(p.text), [p.text])
  // Like in the chat, a changed post needs a fresh yes.
  const save = (patch: Partial<Post>) => s.updatePost(p.id, checkPost({ ...p, ...patch, status: 'waiting' }, c, s.posts))
  const toggle = (n: Network) => { const nets = p.networks.includes(n) ? p.networks.filter((x) => x !== n) : [...p.networks, n]; if (nets.length) save({ networks: nets, edits: {} }) }
  const unlinked = p.networks.filter((n) => !s.accounts[n]?.linked)
  return (
    <div className="card space-y-3 p-4">
      <AnimatePresence mode="wait"><motion.div key={p.id} initial={{ opacity: 0 }} animate={{ opacity: 1 }}><DesignImage d={design} className={cn('mx-auto max-h-[300px] w-auto', !design && 'aspect-square w-full')} scale={0.4} /></motion.div></AnimatePresence>
      <div className="flex items-center gap-2"><Chip tone={p.status === 'posted' || p.status === 'approved' ? 'good' : p.status === 'failed' ? 'warn' : 'neutral'}>{STATUS[p.status]}</Chip><span className="flex-1" />{!locked && <Button size="sm" variant="ghost" onClick={() => nav(`/tools/marketing/approve?tab=pictures&${design ? `edit=${design.id}` : `post=${p.id}`}`)}><Palette className="h-3.5 w-3.5" />Edit picture</Button>}</div>
      <textarea value={text} readOnly={locked} onChange={(e) => setText(e.target.value)} onBlur={() => { if (text.trim() && text !== p.text) save({ text, edits: {} }) }} rows={6} aria-label="Post words" className="w-full resize-y rounded-xl border border-line bg-surface p-3 text-[14px] leading-relaxed outline-none focus:border-ink/40" />
      <input type="datetime-local" key={p.when} defaultValue={toLocal(p.when)} disabled={locked} aria-label="When it goes out" onBlur={(e) => { if (e.target.value && e.target.value !== toLocal(p.when)) save({ when: new Date(e.target.value).toISOString() }) }} className="h-9 w-full rounded-lg border border-line bg-surface px-2 text-[13px]" />
      <div className="flex flex-wrap gap-1.5">{NETWORKS.map((n) => <button key={n} disabled={locked} aria-pressed={p.networks.includes(n)} onClick={() => toggle(n)} className={cn('rounded-full px-2.5 py-1 text-[12px] font-medium ring-1 ring-inset transition-colors', p.networks.includes(n) ? 'bg-ink text-bg ring-ink' : 'text-muted ring-line hover:bg-subtle')}>{NETWORK_NAME[n].replace(' (Twitter)', '').replace(' Business', '')}</button>)}</div>
      {p.check?.verdict === 'unsure' && <ManagerNotes check={p.check} />}
      {p.status === 'waiting' || p.status === 'failed'
        ? <Button variant="accent" full onClick={() => { s.updatePost(p.id, { status: 'approved' }); toast.success(unlinked.length ? 'Approved. Link your accounts (Posts, then Accounts) so it posts by itself.' : `Approved. It goes out ${fmtWhen(p.when)}.`) }}><Check className="h-4 w-4" />Approve</Button>
        : p.status === 'approved' && <Button variant="secondary" full onClick={() => s.updatePost(p.id, { status: 'waiting' })}>Un-approve</Button>}
    </div>
  )
}
