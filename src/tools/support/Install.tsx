import { ManagerCard } from '@/components/ManagerCard'
import { useEffect, useRef, useState } from 'react'
import { useLocation } from 'react-router-dom'
import { AlertTriangle, Check, ChevronDown, Copy, MessageCircle, Sparkles } from 'lucide-react'
import { Button } from '@/components/ui/Button'
import { Input, Textarea } from '@/components/ui/Input'
import { Badge, Switch } from '@/components/ui/Controls'
import { toast } from '@/components/ui/Toast'
import { cn, timeAgo } from '@/lib/cn'
import { api, embedCode, useSupport, type Bot } from './api'
import { TryChat } from './TryChat'

const COLOURS = ['#FF6B1A', '#00AEEF', '#FFB400', '#16A34A', '#7C3AED', '#E11D48', '#0A0A0A']

export function InstallPage() {
  const bot = useSupport((s) => s.bot)
  const loc = useLocation()
  useEffect(() => {
    api<{ bot: Bot }>('owner.bot').then((r) => useSupport.getState().set({ bot: r.bot })).catch(() => {})
  }, [])
  useEffect(() => { if (loc.hash.length > 1) document.getElementById(loc.hash.slice(1))?.scrollIntoView({ behavior: 'smooth' }) }, [loc.hash, !!bot])
  if (!bot) return <div className="h-64 animate-pulse rounded-2xl bg-subtle" />
  // Two columns on big screens, one on small ones.
  return (
    <div className="grid items-start gap-5 xl:grid-cols-2">
      <div className="space-y-5">
        <LookCard bot={bot} />
        <ManagerCard tool="support" does={[
          'Reads every new Q&A before you do: is it a question real customers ask, is it about your business, is the answer true to your website and documents, and does it fit your tone.',
          'Fixes what it can, removes repeats and junk, and adds important questions that were missing.',
          'Leaves only the hard ones for you, with a note saying why.',
        ]} cost="Free checks first. Only the few it can’t settle go to a small AI, usually well under 1 cent for the whole list." />
        <HistoryCard bot={bot} />
        <ToneCard bot={bot} />
        <LearningCard bot={bot} />
      </div>
      <div className="space-y-5">
        <EmbedCard bot={bot} />
        <PlacementCard bot={bot} />
      </div>
    </div>
  )
}

function EmbedCard({ bot }: { bot: Bot }) {
  const [copied, setCopied] = useState(false)
  const [trying, setTrying] = useState(false)
  const code = embedCode(bot.public_key)
  // The bubble tells us when it runs on a real website, so we can show "It's on your website".
  const live = !!bot.site_seen_at && Date.now() - Date.parse(bot.site_seen_at) < 14 * 86400_000
  const [open, setOpen] = useState(!live)
  const copy = async () => { await navigator.clipboard.writeText(code); setCopied(true); toast.success('Code copied. Paste it into your website.'); setTimeout(() => setCopied(false), 2000) }
  return (
    <section className="card p-6">
      <div className="flex items-start gap-4">
        <div className="flex-1">
          <h3 className="text-[17px] font-semibold tracking-tightish">Put it on your website</h3>
          {live
            ? <p className="mt-1.5 inline-flex items-center gap-1.5 rounded-lg bg-emerald-500/10 px-2.5 py-1 text-[13.5px] font-semibold text-emerald-700 dark:text-emerald-400"><Check className="h-4 w-4" /> It’s on your website{bot.site_host ? `: ${bot.site_host}` : ''} · seen {timeAgo(bot.site_seen_at!)}</p>
            : <p className="mt-0.5 text-[14px] text-muted">One line of code, pasted before <code className="rounded bg-subtle px-1 py-0.5 text-[13px]">&lt;/body&gt;</code>.</p>}
        </div>
        <Button size="sm" variant="secondary" onClick={() => setTrying(true)}><MessageCircle className="h-4 w-4" /> Try it first</Button>
      </div>
      <TryChat open={trying} onClose={() => setTrying(false)} />
      {!open && (
        <div className="mt-3 flex gap-2">
          <Button size="sm" variant="ghost" onClick={() => setOpen(true)}>Show the code</Button>
        </div>
      )}
      {open && !live && (
        <div className="mt-3"><Button variant="accent" onClick={copy}>{copied ? <Check className="h-4 w-4" /> : <Copy className="h-4 w-4" />} Put it on my website</Button>
          <p className="mt-2 text-[13px] text-muted">This copies your code. Paste it into your website (steps below). It shows “On your website” here once the bubble is live.</p></div>
      )}
      {open && <>
      <div className="relative mt-3 overflow-hidden rounded-xl bg-ink text-bg">
        <pre className="overflow-x-auto whitespace-pre-wrap break-all px-4 py-3 pr-28 font-mono text-[12.5px] leading-relaxed">{code}</pre>
        <div className="absolute right-3 top-3"><Button size="sm" variant="accent" onClick={copy}>{copied ? <Check className="h-4 w-4" /> : <Copy className="h-4 w-4" />}{copied ? 'Copied' : 'Copy'}</Button></div>
      </div>
      <More>
        <UserTypes bot={bot} />
        <p className="mt-4 text-[13.5px] text-muted"><span className="font-medium text-ink">Does your site have logins?</span> Add <code className="rounded bg-subtle px-1 py-0.5 text-[12.5px]">data-user="USER_ID"</code> to the line (using each person’s user id) so every user gets their own private chat. Visitors who aren’t signed in each get their own chat automatically.</p>
        <div className="mt-4 grid grid-cols-2 gap-3 text-[13.5px]">
          {[
            ['Your own web app (React, Vite, plain HTML)', 'Paste it into index.html before </body>.'],
            ['WordPress', 'Use a plugin like “WPCode”: Code Snippets → Add Snippet → paste it → set it to the footer.'],
            ['Wix / Squarespace', 'Settings → Custom code (Wix) or Code Injection (Squarespace) → paste into the footer.'],
            ['Shopify', 'Online Store → Themes → Edit code → theme.liquid → paste before </body>.'],
          ].map(([t, d]) => (
            <div key={t} className="rounded-xl border border-line p-3.5"><p className="font-semibold">{t}</p><p className="mt-1 text-muted">{d}</p></div>
          ))}
        </div>
      </More>
      </>}
    </section>
  )
}

/** A "Show more" link that reveals the extra detail. */
function More({ children, label = 'Show more' }: { children: React.ReactNode; label?: string }) {
  const [open, setOpen] = useState(false)
  return (
    <div className="mt-3">
      <button onClick={() => setOpen(!open)} className="inline-flex items-center gap-1 text-[13.5px] font-medium text-muted hover:text-ink">
        {open ? 'Show less' : label}<ChevronDown className={cn('h-4 w-4 transition-transform', open && 'rotate-180')} />
      </button>
      {open && <div className="mt-3">{children}</div>}
    </div>
  )
}

function LearningCard({ bot }: { bot: Bot }) {
  const [topics, setTopics] = useState(bot.human_topics)
  const [busy, setBusy] = useState(false)
  useEffect(() => setTopics(bot.human_topics), [bot.human_topics])
  const update = async (patch: Partial<Pick<Bot, 'auto_answer' | 'human_topics'>>, done: string) => {
    setBusy(true)
    try { const r = await api<{ bot: Bot }>('owner.update', { patch }); useSupport.getState().set({ bot: r.bot }); toast.success(done) } catch (e) { toast.error((e as Error).message) } finally { setBusy(false) }
  }
  return (
    <section id="learning" className="card scroll-mt-6 p-6">
      <div className="flex items-start gap-4">
        <div className="flex-1">
          <div className="flex items-center gap-2.5">
            <h3 className="text-[17px] font-semibold tracking-tightish">AI answers new questions</h3>
            {bot.auto_answer && !bot.has_ai_key && <Badge tone="accent">Switching on soon</Badge>}
          </div>
          <p className="mt-0.5 text-[14px] text-muted">For questions not in your Q&A list.</p>
        </div>
        <Switch label="AI answers new questions" checked={bot.auto_answer} onChange={(v) => update({ auto_answer: v }, v ? 'On. New questions get answered from your own info.' : 'Off. New questions go to your team.')} />
      </div>
      {bot.auto_answer && !bot.has_ai_key && (
        <div className="mt-4 flex items-start gap-3 rounded-xl border border-accent/30 bg-accent/[0.06] px-4 py-3 text-[13.5px]">
          <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-accent" />
          <p><span className="font-semibold">The AI isn’t switched on yet.</span> <span className="text-muted">There’s nothing for you to set up. Until it is, new questions still go to your team.</span></p>
        </div>
      )}
      <More label="Topics that always go to a person">
        <ul className="mb-4 space-y-1.5 text-[13.5px] text-muted">
          <li className="flex gap-2"><Sparkles className="mt-0.5 h-4 w-4 shrink-0 text-accent" /><span>It never makes things up. Customers can always tap <span className="font-medium text-ink">Talk to a person</span>.</span></li>
          <li className="flex gap-2"><Sparkles className="mt-0.5 h-4 w-4 shrink-0 text-accent" /><span>If a customer says an answer didn’t help, it lands in <span className="font-medium text-ink">Team needed</span> for you to fix.</span></li>
        </ul>
        <Textarea label="Always send these to a person (one per line)" rows={4} placeholder={'e.g. Refunds\nComplaints'} value={topics} onChange={(e) => setTopics(e.target.value)} />
        <div className="mt-3 flex justify-end"><Button size="sm" loading={busy} disabled={topics === bot.human_topics} onClick={() => update({ human_topics: topics }, 'Saved')}>Save topics</Button></div>
      </More>
    </section>
  )
}

function HistoryCard({ bot }: { bot: Bot }) {
  const mode = bot.history_mode ?? 'off'
  const set = async (history_mode: Bot['history_mode']) => {
    try { const r = await api<{ bot: Bot }>('owner.update', { patch: { history_mode } }); useSupport.getState().set({ bot: r.bot }); toast.success('Saved. Your website chat updates straight away.') } catch (e) { toast.error((e as Error).message) }
  }
  return (
    <section id="history" className="card scroll-mt-6 p-6">
      <div className="flex items-start gap-4">
        <div className="flex-1">
          <h3 className="text-[17px] font-semibold tracking-tightish">Chat history</h3>
          <p className="mt-0.5 text-[14px] text-muted">Customers can reopen old chats.</p>
        </div>
        <Switch label="Chat history for customers" checked={mode !== 'off'} onChange={(v) => set(v ? 'on' : 'off')} />
      </div>
      {mode !== 'off' && (
        <div className="mt-3 flex items-start gap-4 border-t border-line pt-3">
          <div className="flex-1">
            <p className="text-[14px] font-semibold">Let each customer choose</p>
                      </div>
          <Switch label="Let each customer choose" checked={mode === 'choose'} onChange={(v) => set(v ? 'choose' : 'on')} />
        </div>
      )}
      <More>
        <p className="text-[13.5px] text-muted">Saved chats stay on the customer’s own device. If your site has logins and you added <code className="rounded bg-subtle px-1 py-0.5">data-user</code>, each signed-in person only ever sees their own chats, even on a shared computer. You always see every chat in the Hub.</p>
      </More>
    </section>
  )
}

function LookCard({ bot }: { bot: Bot }) {
  const [name, setName] = useState(bot.bot_name)
  const [greeting, setGreeting] = useState(bot.greeting)
  const [accent, setAccent] = useState(bot.accent)
  const [instructions, setInstructions] = useState(bot.instructions)
  const [busy, setBusy] = useState(false)
  const dirty = name !== bot.bot_name || greeting !== bot.greeting || accent !== bot.accent || instructions !== bot.instructions
  const save = async () => {
    setBusy(true)
    try { const r = await api<{ bot: Bot }>('owner.update', { patch: { bot_name: name, greeting, accent, instructions } }); useSupport.getState().set({ bot: r.bot }); toast.success('Saved') } catch (e) { toast.error((e as Error).message) } finally { setBusy(false) }
  }
  return (
    <section className="card p-6">
      <h3 className="text-[17px] font-semibold tracking-tightish">Name and look</h3>
      <div className="mt-4 grid gap-5 sm:grid-cols-[minmax(0,1fr)_240px]">
        <div className="space-y-4">
          <Input label="Name" placeholder="e.g. JJ Helper" value={name} onChange={(e) => setName(e.target.value)} maxLength={60} />
          <Textarea label="First message" rows={2} value={greeting} onChange={(e) => setGreeting(e.target.value)} />
          <div className="flex gap-2">
            {COLOURS.map((c) => <button key={c} onClick={() => setAccent(c)} className={cn('h-8 w-8 rounded-full ring-offset-2 ring-offset-surface transition-shadow', accent === c && 'ring-2 ring-ink')} style={{ background: c }} aria-label={c} />)}
          </div>
          <More label="Extra instructions">
            <Textarea label="Extra instructions (optional)" rows={3} placeholder="e.g. Always mention we reply within 24 hours." value={instructions} onChange={(e) => setInstructions(e.target.value)} />
          </More>
          <Button loading={busy} disabled={!dirty || !name.trim()} onClick={save}>Save</Button>
        </div>
        <div className="self-start overflow-hidden rounded-2xl border border-line">
          <div className="flex items-center gap-2.5 px-4 py-3 text-white" style={{ background: accent }}>
            <span className="grid h-7 w-7 place-items-center rounded-full bg-white/25 text-[13px] font-bold">{(name || 'S').charAt(0).toUpperCase()}</span>
            <span className="truncate text-[14.5px] font-semibold">{name || 'Support'}</span>
          </div>
          <div className="min-h-[120px] bg-subtle p-3"><div className="w-fit max-w-[90%] rounded-2xl rounded-bl-md border border-line bg-surface px-3 py-2 text-[13.5px]">{greeting}</div></div>
          <div className="flex justify-end bg-subtle px-3 pb-3"><span className="grid h-11 w-11 place-items-center rounded-full text-white shadow-pop" style={{ background: accent }}><MessageCircle className="h-5 w-5" /></span></div>
        </div>
      </div>
    </section>
  )
}

async function saveBot(patch: Partial<Bot>, done = 'Saved. Your website chat updates straight away.') {
  try { const r = await api<{ bot: Bot }>('owner.update', { patch }); useSupport.getState().set({ bot: r.bot }); toast.success(done) } catch (e) { toast.error((e as Error).message) }
}

const TONES: { value: Bot['tone']; label: string; hint: string }[] = [
  { value: 'simple', label: 'Happy and simple', hint: '1 to 2 short sentences' },
  { value: 'friendly', label: 'Friendly and clear', hint: 'A few sentences' },
  { value: 'detailed', label: 'Detailed', hint: 'Every step' },
]

/** How the assistant writes: used for live answers and for the Q&A list. */
function ToneCard({ bot }: { bot: Bot }) {
  const tone = bot.tone ?? 'simple'
  return (
    <section id="tone" className="card scroll-mt-6 p-6">
      <h3 className="text-[17px] font-semibold tracking-tightish">How it talks</h3>
      <div className="mt-4 grid gap-2.5 sm:grid-cols-3">
        {TONES.map((t) => (
          <button key={t.value} onClick={() => t.value !== tone && saveBot({ tone: t.value }, `Now: ${t.label.toLowerCase()}`)}
            className={cn('rounded-xl border p-3.5 text-left transition-colors', tone === t.value ? 'border-accent bg-accent/[0.06] ring-1 ring-accent' : 'border-line hover:bg-subtle')}>
            <p className="text-[14.5px] font-semibold">{t.label}</p>
            <p className="mt-0.5 text-[13px] text-muted">{t.hint}</p>
          </button>
        ))}
      </div>
    </section>
  )
}

/** Drag the bubble to where it should sit on the website. It stays there as people scroll. */
function PlacementCard({ bot }: { bot: Bot }) {
  const W = 1280, H = 800 // the preview stands for a 1280 x 800 page
  const B = 52 // the bubble is shown at a size that's easy to grab
  const frame = useRef<HTMLDivElement>(null)
  const [pos, setPos] = useState(bot.placement ?? { side: 'right', x: 20, y: 20 })
  const [drag, setDrag] = useState(false)
  useEffect(() => setPos(bot.placement ?? { side: 'right', x: 20, y: 20 }), [bot.placement])
  const move = (e: React.PointerEvent) => {
    if (!drag || !frame.current) return
    const r = frame.current.getBoundingClientRect(), kx = W / r.width, ky = H / r.height
    const cx = Math.min(Math.max(e.clientX - r.left, B / 2), r.width - B / 2), cy = Math.min(Math.max(e.clientY - r.top, B / 2), r.height - B / 2)
    const side = cx < r.width / 2 ? 'left' : 'right'
    setPos({ side, x: Math.round(((side === 'left' ? cx : r.width - cx) - B / 2) * kx), y: Math.round((r.height - cy - B / 2) * ky) })
  }
  const drop = () => { if (!drag) return; setDrag(false); saveBot({ placement: pos }, 'Saved') }
  const pct = (n: number, of: number) => `${(n / of) * 100}%`
  return (
    <section id="placement" className="card scroll-mt-6 p-6">
      <div className="flex items-center gap-3">
        <h3 className="flex-1 text-[17px] font-semibold tracking-tightish">Where the bubble sits</h3>
        <Button size="sm" variant="ghost" onClick={() => saveBot({ placement: { side: 'left', x: 20, y: 20 } })}>Bottom left</Button>
        <Button size="sm" variant="ghost" onClick={() => saveBot({ placement: { side: 'right', x: 20, y: 20 } })}>Bottom right</Button>
      </div>
      <p className="mt-0.5 text-[14px] text-muted">Drag the bubble. It stays there as people scroll.</p>
      <div className="mt-4 flex items-end gap-5">
        <div ref={frame} onPointerMove={move} onPointerUp={drop} onPointerLeave={drop}
          className="relative aspect-[16/10] min-w-0 flex-1 touch-none select-none overflow-hidden rounded-xl border border-line bg-subtle">
          <div className="flex h-8 items-center gap-1.5 border-b border-line bg-surface px-3">{[0, 1, 2].map((i) => <span key={i} className="h-2.5 w-2.5 rounded-full bg-line" />)}</div>
          <div className="space-y-2.5 p-[5%]">{[60, 85, 75, 50].map((w, i) => <div key={i} className="h-3 rounded-full bg-line/70" style={{ width: `${w}%` }} />)}</div>
          <button onPointerDown={(e) => { e.preventDefault(); setDrag(true) }} aria-label="Drag the chat bubble"
            className={cn('absolute grid place-items-center rounded-full text-white shadow-pop transition-transform', drag ? 'cursor-grabbing scale-110' : 'cursor-grab hover:scale-105')}
            style={{ width: B, height: B, background: bot.accent, bottom: pct(pos.y, H), [pos.side]: pct(pos.x, W) }}>
            <MessageCircle className="h-6 w-6" />
          </button>
        </div>
        {/* The same spot on a phone: same height up the screen, near the same edge. */}
        <div className="hidden shrink-0 text-center sm:block">
          <div className="relative aspect-[390/800] w-[120px] overflow-hidden rounded-[20px] border-[4px] border-ink/80 bg-subtle">
            <div className="space-y-1.5 p-3 pt-5">{[80, 95, 70].map((w, i) => <div key={i} className="h-1.5 rounded-full bg-line/70" style={{ width: `${w}%` }} />)}</div>
            <span className="absolute grid h-7 w-7 place-items-center rounded-full text-white shadow-pop"
              style={{ background: bot.accent, bottom: pct(Math.min(Math.max(pos.y, 8), 800 - 76), 800), [pos.side]: pct(Math.max(8, Math.min(pos.x, 16)), 390) }}>
              <MessageCircle className="h-3.5 w-3.5" />
            </span>
          </div>
          <p className="mt-2 text-[12.5px] text-muted">Phones</p>
        </div>
      </div>
    </section>
  )
}

/** The kinds of users the business has, so answers are only for the one asking. */
function UserTypes({ bot }: { bot: Bot }) {
  const [v, setV] = useState(bot.user_types ?? '')
  useEffect(() => setV(bot.user_types ?? ''), [bot.user_types])
  return (
    <div className="rounded-xl border border-line p-4">
      <p className="text-[14.5px] font-semibold">Kinds of users</p>
      <p className="mt-0.5 text-[13.5px] text-muted">If your site has different kinds of users, list them, e.g. Junior, Parent, Poster. Then add <code className="rounded bg-subtle px-1 py-0.5 text-[12.5px]">data-user-type="Junior"</code> to the line (or call <code className="rounded bg-subtle px-1 py-0.5 text-[12.5px]">SupportAI.identify(id, name, type)</code> after sign-in) and answers are just for that kind of user.</p>
      <div className="mt-3 flex gap-2">
        <input value={v} onChange={(e) => setV(e.target.value)} placeholder="e.g. Junior, Parent, Poster" className="h-10 flex-1 rounded-lg border border-line bg-surface px-3 text-[14px] outline-none focus:border-ink/40" />
        <Button size="sm" disabled={v === (bot.user_types ?? '')} onClick={() => saveBot({ user_types: v })}>Save</Button>
      </div>
    </div>
  )
}
