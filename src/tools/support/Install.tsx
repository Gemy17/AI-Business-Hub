import { useEffect, useState } from 'react'
import { useLocation } from 'react-router-dom'
import { AlertTriangle, Check, Copy, MessageCircle, Sparkles } from 'lucide-react'
import { Button } from '@/components/ui/Button'
import { Input, Textarea } from '@/components/ui/Input'
import { Badge, Segmented, Switch } from '@/components/ui/Controls'
import { toast } from '@/components/ui/Toast'
import { cn } from '@/lib/cn'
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
  return (
    <div className="grid grid-cols-[minmax(0,1fr)_380px] items-start gap-5">
      <div className="space-y-5">
        <EmbedCard bot={bot} />
        <LearningCard bot={bot} />
        <HistoryCard bot={bot} />
      </div>
      <LookCard bot={bot} />
    </div>
  )
}

function EmbedCard({ bot }: { bot: Bot }) {
  const [copied, setCopied] = useState(false)
  const [trying, setTrying] = useState(false)
  const code = embedCode(bot.public_key)
  const copy = async () => { await navigator.clipboard.writeText(code); setCopied(true); toast.success('Code copied'); setTimeout(() => setCopied(false), 2000) }
  return (
    <section className="card p-6">
      <h3 className="text-[17px] font-semibold tracking-tightish">Install on your website or app</h3>
      <p className="mt-1 text-[14.5px] text-muted">Paste this one line into your site, just before <code className="rounded bg-subtle px-1 py-0.5 text-[13px]">&lt;/body&gt;</code>. The chat bubble appears in the bottom-right corner for every visitor, signed in or not. Everything stays connected to this hub.</p>
      <div className="mt-4 flex items-center gap-3 rounded-xl border border-line p-3.5">
        <MessageCircle className="h-5 w-5 shrink-0 text-accent" />
        <p className="flex-1 text-[13.5px] text-muted"><span className="font-medium text-ink">Still testing?</span> Try the real chat bubble here, with your current settings. No need to publish your website.</p>
        <Button size="sm" variant="accent" onClick={() => setTrying(true)}>Try the chat bubble</Button>
      </div>
      <TryChat open={trying} onClose={() => setTrying(false)} />
      <div className="relative mt-4 overflow-hidden rounded-xl bg-ink text-bg">
        <pre className="overflow-x-auto whitespace-pre-wrap break-all p-4 pr-28 font-mono text-[13px] leading-relaxed">{code}</pre>
        <div className="absolute right-3 top-3"><Button size="sm" variant="accent" onClick={copy}>{copied ? <Check className="h-4 w-4" /> : <Copy className="h-4 w-4" />}{copied ? 'Copied' : 'Copy'}</Button></div>
      </div>
      <p className="mt-3 text-[13.5px] text-muted"><span className="font-medium text-ink">Does your site have logins?</span> Add <code className="rounded bg-subtle px-1 py-0.5 text-[12.5px]">data-user="USER_ID"</code> to the line (using each person’s user id) so every user gets their own private chat. Visitors who aren’t signed in each get their own chat automatically.</p>
      <div className="mt-5 grid grid-cols-2 gap-3 text-[13.5px]">
        {[
          ['Your own web app (React, Vite, plain HTML)', 'Paste it into index.html before </body>. For Junior Jobs, that’s the app’s index.html.'],
          ['WordPress', 'Use a plugin like “WPCode”: Code Snippets → Add Snippet → paste it → set it to the footer.'],
          ['Wix / Squarespace', 'Settings → Custom code (Wix) or Code Injection (Squarespace) → paste into the footer.'],
          ['Shopify', 'Online Store → Themes → Edit code → theme.liquid → paste before </body>.'],
        ].map(([t, d]) => (
          <div key={t} className="rounded-xl border border-line p-3.5"><p className="font-semibold">{t}</p><p className="mt-1 text-muted">{d}</p></div>
        ))}
      </div>
    </section>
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
            {bot.auto_answer && bot.has_ai_key && <Badge tone="good">On</Badge>}
            {bot.auto_answer && !bot.has_ai_key && <Badge tone="accent">Switching on soon</Badge>}
          </div>
          <p className="mt-1 text-[14.5px] text-muted">When a question isn’t in your saved answers, the AI works out the answer from your own website and documents and replies straight away, instead of sending it to your team. It never makes things up: if your info doesn’t cover it, it passes the chat to you.</p>
        </div>
        <Switch label="AI answers new questions" checked={bot.auto_answer} onChange={(v) => update({ auto_answer: v }, v ? 'On. New questions get answered from your own info.' : 'Off. New questions go to your team.')} />
      </div>
      {bot.auto_answer && !bot.has_ai_key && (
        <div className="mt-4 flex items-start gap-3 rounded-xl border border-accent/30 bg-accent/[0.06] px-4 py-3 text-[13.5px]">
          <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-accent" />
          <p><span className="font-semibold">The AI isn’t switched on yet.</span> <span className="text-muted">There’s nothing for you to set up. Until it is, new questions still go to your team.</span></p>
        </div>
      )}
      <ul className="mt-4 space-y-1.5 text-[13.5px] text-muted">
        <li className="flex gap-2"><Sparkles className="mt-0.5 h-4 w-4 shrink-0 text-accent" /><span>New answers are saved as “learned, not checked yet”. They’re reused for other customers once a customer says it helped, or you approve it in <span className="font-medium text-ink">Learned answers</span>.</span></li>
        <li className="flex gap-2"><Sparkles className="mt-0.5 h-4 w-4 shrink-0 text-accent" /><span>At the end, customers are asked “Did we answer your question?”. A “No” lands in <span className="font-medium text-ink">Team needed → Not helpful</span> for you to fix.</span></li>
        <li className="flex gap-2"><Sparkles className="mt-0.5 h-4 w-4 shrink-0 text-accent" /><span>Customers can always tap <span className="font-medium text-ink">Talk to a person</span>.</span></li>
      </ul>
      <div className="mt-5">
        <Textarea label="Always send these to a person (one per line)" rows={4} placeholder={'e.g. Refunds\nComplaints'} value={topics} onChange={(e) => setTopics(e.target.value)} />
        <p className="mt-1.5 text-[12.5px] text-muted">Even with the AI on, questions about these go straight to your team.</p>
        <div className="mt-3 flex justify-end"><Button size="sm" loading={busy} disabled={topics === bot.human_topics} onClick={() => update({ human_topics: topics }, 'Saved')}>Save topics</Button></div>
      </div>
    </section>
  )
}

function HistoryCard({ bot }: { bot: Bot }) {
  const mode = bot.history_mode ?? 'off'
  const set = async (history_mode: Bot['history_mode']) => {
    try { const r = await api<{ bot: Bot }>('owner.update', { patch: { history_mode } }); useSupport.getState().set({ bot: r.bot }); toast.success('Saved. Your website chat updates straight away.') } catch (e) { toast.error((e as Error).message) }
  }
  const NOTE: Record<Bot['history_mode'], string> = {
    off: 'Chats aren’t kept for customers. Each chat clears after 30 minutes or when they tap New chat. You still see every chat here.',
    on: 'Every customer’s chats are saved. A history button at the top left of the chat lets them reopen or archive old chats.',
    choose: 'Customers get a small “Save” switch at the top of the chat. While it’s on, a history button appears top left to reopen or archive old chats. If it’s off, chats clear like normal.',
  }
  return (
    <section id="history" className="card scroll-mt-6 p-6">
      <h3 className="text-[17px] font-semibold tracking-tightish">Chat history for customers</h3>
      <p className="mt-1 text-[14.5px] text-muted">Choose whether people can see their old chats in the chat bubble. This never uses AI credits.</p>
      <div className="mt-4">
        <Segmented id="history-mode" value={mode} onChange={set} options={[{ value: 'off', label: 'Off' }, { value: 'on', label: 'On for everyone' }, { value: 'choose', label: 'Let customers choose' }]} />
      </div>
      <p className="mt-3 text-[13.5px] text-muted">{NOTE[mode]}</p>
      {mode !== 'off' && <p className="mt-2 text-[12.5px] text-muted">Saved chats stay on the customer’s own device. If your site has logins and you added <code className="rounded bg-subtle px-1 py-0.5">data-user</code>, each signed-in person only ever sees their own chats, even on a shared computer.</p>}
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
    try { const r = await api<{ bot: Bot }>('owner.update', { patch: { bot_name: name, greeting, accent, instructions } }); useSupport.getState().set({ bot: r.bot }); toast.success('Saved. Your website chat updates straight away.') } catch (e) { toast.error((e as Error).message) } finally { setBusy(false) }
  }
  return (
    <section className="card sticky top-4 p-6">
      <h3 className="text-[17px] font-semibold tracking-tightish">Name and look</h3>
      <div className="mt-4 overflow-hidden rounded-2xl border border-line">
        <div className="flex items-center gap-2.5 px-4 py-3 text-white" style={{ background: accent }}>
          <span className="grid h-7 w-7 place-items-center rounded-full bg-white/25 text-[13px] font-bold">{(name || 'S').charAt(0).toUpperCase()}</span>
          <span className="text-[14.5px] font-semibold">{name || 'Support'}</span>
        </div>
        <div className="bg-subtle p-3"><div className="w-fit max-w-[90%] rounded-2xl rounded-bl-md border border-line bg-surface px-3 py-2 text-[13.5px]">{greeting}</div></div>
        <div className="flex justify-end bg-subtle px-3 pb-3"><span className="grid h-10 w-10 place-items-center rounded-full text-white shadow-pop" style={{ background: accent }}><MessageCircle className="h-5 w-5" /></span></div>
      </div>
      <div className="mt-5 space-y-4">
        <Input label="Assistant’s name" placeholder="e.g. JJ Helper" value={name} onChange={(e) => setName(e.target.value)} maxLength={60} />
        <Textarea label="First message" rows={2} value={greeting} onChange={(e) => setGreeting(e.target.value)} />
        <div>
          <span className="label mb-1.5 block">Colour</span>
          <div className="flex gap-2">
            {COLOURS.map((c) => <button key={c} onClick={() => setAccent(c)} className={cn('h-8 w-8 rounded-full ring-offset-2 ring-offset-surface transition-shadow', accent === c && 'ring-2 ring-ink')} style={{ background: c }} aria-label={c} />)}
          </div>
        </div>
        <Textarea label="Extra instructions (optional)" rows={3} placeholder="e.g. Always mention we reply within 24 hours. Keep answers short." value={instructions} onChange={(e) => setInstructions(e.target.value)} />
        <Button full loading={busy} disabled={!dirty || !name.trim()} onClick={save}>Save</Button>
      </div>
    </section>
  )
}
