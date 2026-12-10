import { useEffect, useState } from 'react'
import { useLocation } from 'react-router-dom'
import { AlertTriangle, Check, Copy, KeyRound, MessageCircle, ShieldCheck, Sparkles } from 'lucide-react'
import { Button } from '@/components/ui/Button'
import { Input, Textarea } from '@/components/ui/Input'
import { Badge, Switch } from '@/components/ui/Controls'
import { toast } from '@/components/ui/Toast'
import { cn } from '@/lib/cn'
import { api, embedCode, useSupport, type Bot } from './api'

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
        <AiCard bot={bot} />
        <LearningCard bot={bot} />
      </div>
      <LookCard bot={bot} />
    </div>
  )
}

function EmbedCard({ bot }: { bot: Bot }) {
  const [copied, setCopied] = useState(false)
  const code = embedCode(bot.public_key)
  const copy = async () => { await navigator.clipboard.writeText(code); setCopied(true); toast.success('Code copied'); setTimeout(() => setCopied(false), 2000) }
  return (
    <section className="card p-6">
      <h3 className="text-[17px] font-semibold tracking-tightish">Install on your website or app</h3>
      <p className="mt-1 text-[14.5px] text-muted">Paste this one line into your site, just before <code className="rounded bg-subtle px-1 py-0.5 text-[13px]">&lt;/body&gt;</code>. The chat bubble appears in the bottom-right corner for every visitor, signed in or not. Everything stays connected to this hub.</p>
      <div className="relative mt-4 overflow-hidden rounded-xl bg-ink text-bg">
        <pre className="overflow-x-auto whitespace-pre-wrap break-all p-4 pr-28 font-mono text-[13px] leading-relaxed">{code}</pre>
        <div className="absolute right-3 top-3"><Button size="sm" variant="accent" onClick={copy}>{copied ? <Check className="h-4 w-4" /> : <Copy className="h-4 w-4" />}{copied ? 'Copied' : 'Copy'}</Button></div>
      </div>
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

function AiCard({ bot }: { bot: Bot }) {
  const [key, setKey] = useState('')
  const [busy, setBusy] = useState(false)
  const save = async (value: string) => {
    setBusy(true)
    try {
      const r = await api<{ bot: Bot }>('owner.set_ai_key', { ai_key: value })
      useSupport.getState().set({ bot: r.bot }); setKey('')
      toast.success(value ? 'AI connected. Your assistant can answer anything your knowledge covers.' : 'AI disconnected')
    } catch (e) { toast.error((e as Error).message) } finally { setBusy(false) }
  }
  return (
    <section id="ai" className="card scroll-mt-6 p-6">
      <div className="flex items-center gap-2.5">
        <h3 className="text-[17px] font-semibold tracking-tightish">AI brain</h3>
        {bot.has_ai_key ? <Badge tone="good">Connected</Badge> : <Badge tone="accent">Basic mode</Badge>}
      </div>
      {bot.has_ai_key ? (
        <p className="mt-1 text-[14.5px] text-muted">Your assistant uses Claude to answer from your knowledge. Chats don’t use anyone’s Claude subscription; they’re billed to the business’s own AI account at roughly one or two cents per message.</p>
      ) : (
        <>
          <p className="mt-1 text-[14.5px] text-muted">Without this, it only answers questions that match your saved FAQs and sends the rest to your team. To let it understand and answer anything, paste an Anthropic API key. Chats then don’t use anyone’s Claude subscription or credits; they’re billed to that AI account, roughly one or two cents per message.</p>
          <ol className="mt-3 list-decimal space-y-1 pl-5 text-[13.5px] text-muted">
            <li>Go to <span className="font-medium text-ink">console.anthropic.com</span> and sign in.</li>
            <li>Click <span className="font-medium text-ink">Billing</span> and add some credit (for example $10).</li>
            <li>Click <span className="font-medium text-ink">API keys</span> → <span className="font-medium text-ink">Create key</span>, copy it, and paste it here.</li>
          </ol>
        </>
      )}
      <div className="mt-4 flex gap-2">
        <div className="flex-1"><Input type="password" placeholder={bot.has_ai_key ? 'Paste a new key to replace it' : 'sk-ant-…'} value={key} onChange={(e) => setKey(e.target.value)} /></div>
        <Button loading={busy} disabled={!key.trim()} onClick={() => save(key.trim())}><KeyRound className="h-4 w-4" /> {bot.has_ai_key ? 'Replace' : 'Connect'}</Button>
      </div>
      <p className="mt-2 flex items-center gap-1.5 text-[12.5px] text-muted"><ShieldCheck className="h-3.5 w-3.5" /> The key is stored on Support AI’s server only, never in the website code.</p>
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
            {bot.auto_answer && !bot.has_ai_key && <Badge tone="accent">Waiting for the AI brain</Badge>}
          </div>
          <p className="mt-1 text-[14.5px] text-muted">When a question isn’t in your saved answers, the AI works out the answer from your own website and documents and replies straight away, instead of sending it to your team. It never makes things up: if your info doesn’t cover it, it passes the chat to you.</p>
        </div>
        <Switch label="AI answers new questions" checked={bot.auto_answer} onChange={(v) => update({ auto_answer: v }, v ? 'On. New questions get answered from your own info.' : 'Off. New questions go to your team.')} />
      </div>
      {bot.auto_answer && !bot.has_ai_key && (
        <div className="mt-4 flex items-start gap-3 rounded-xl border border-accent/30 bg-accent/[0.06] px-4 py-3 text-[13.5px]">
          <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-accent" />
          <p><span className="font-semibold">This needs the AI brain.</span> <span className="text-muted">Until a key is added above, new questions still go to your team.</span></p>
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
