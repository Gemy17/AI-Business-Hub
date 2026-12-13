import { useEffect, useMemo, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { AnimatePresence, motion } from 'framer-motion'
import { Check, CheckCircle2, Flag, ListChecks, Loader2, Pencil, Search, ShieldCheck, Sparkles, ThumbsDown, ThumbsUp, Trash2, Wand2 } from 'lucide-react'
import { Button } from '@/components/ui/Button'
import { Badge, Empty, Segmented } from '@/components/ui/Controls'
import { Input, Textarea } from '@/components/ui/Input'
import { toast } from '@/components/ui/Toast'
import { timeAgo } from '@/lib/cn'
import { AddKnowledge } from './Knowledge'
import { useManagerOn, useManagers, type Review } from '@/lib/managers'
import { qaToast } from './qaToast'
import { api, useLive, useStats, useSupport, type KnowledgeItem, type LearnedAnswer, type QACounts } from './api'
import { approvePassed, reviewOf, runSupportManager, type ManagerSummary } from './managerRun'

type Filter = 'to_check' | 'approved' | 'all'
type Count = '50' | '100' | '200' | '300'
const COUNTS: { value: Count; label: string }[] = [{ value: '50', label: '50' }, { value: '100', label: '100' }, { value: '200', label: '200' }, { value: '300', label: '300' }]

/**
 * The business's Q&A list: a starter list built (free, no AI) from their website and documents, plus answers the
 * AI worked out in customer chats. The owner ticks the good ones, flags the ones that need work and fixes them.
 * Approved answers are served free and given to the AI as checked facts.
 */
export function LearnedPage() {
  const [filter, setFilter] = useState<Filter>('to_check')
  const [search, setSearch] = useState('')
  // Long lists show 100 at a time.
  const [shown, setShown] = useState(100)
  useEffect(() => setShown(100), [filter, search])
  const { value, error, reload } = useLive<{ answers: LearnedAnswer[]; counts: QACounts }>('owner.answers', { filter }, 30000)
  const { refresh } = useStats()
  const changed = () => { reload(); refresh() }
  // Only the Q&As built for the owner (the starter list), not answers from customer chats.
  const raw = value?.counts
  const counts = raw && { ...raw, total: raw.starter, approved: raw.starter_approved, to_check: raw.starter - raw.starter_approved }
  // The Refining AI manager checks new Q&As by itself (when it's on), before the owner gets to them.
  const managerOn = useManagerOn('support')
  const reviews = useManagers((s) => s.support)
  const [mgr, setMgr] = useState<{ busy: boolean; last?: ManagerSummary; error?: string }>({ busy: false })
  const unchecked = (value?.answers ?? []).filter((a) => a.source === 'starter' && a.status !== 'approved' && !reviewOf(a, reviews)).length
  const runManager = async (all = false) => {
    setMgr((m) => ({ ...m, busy: true, error: undefined }))
    try {
      const last = await runSupportManager({ all })
      setMgr({ busy: false, last })
      if (last.fixed || last.removed || last.added) changed()
    } catch (e) { setMgr({ busy: false, error: (e as Error).message }) }
  }
  useEffect(() => { if (managerOn && unchecked > 0 && !mgr.busy && !mgr.error) runManager() }, [managerOn, unchecked]) // eslint-disable-line react-hooks/exhaustive-deps
  const list = useMemo(() => {
    const q = search.trim().toLowerCase()
    const all = (value?.answers ?? []).filter((a) => a.source === 'starter')
    // Ones the owner flagged come first, so they get fixed, then the ones the manager wasn't sure about.
    const rank = (a: LearnedAnswer) => (a.feedback ? 2 : 0) + (managerOn && reviewOf(a, reviews)?.verdict === 'unsure' ? 1 : 0)
    // Newest first, so questions just generated are at the top.
    const sorted = [...all].sort((a, b) => rank(b) - rank(a) || Date.parse(b.created_at) - Date.parse(a.created_at))
    return q ? sorted.filter((a) => (a.question + ' ' + a.answer + ' ' + (a.topic ?? '')).toLowerCase().includes(q)) : sorted
  }, [value, search, reviews, managerOn])

  if (value && counts && counts.starter === 0) return <BuildList onBuilt={changed} />

  return (
    <div className="space-y-5">
      {counts && <Progress counts={counts} onBuilt={changed} />}
      {managerOn && value && <ManagerBar answers={value.answers.filter((a) => a.source === 'starter')} reviews={reviews} state={mgr} onRun={() => runManager(true)} onApproved={changed} />}
      <div className="flex items-center gap-3">
        <div className="relative flex-1">
          <Search className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-faint" />
          <input value={search} onChange={(e) => setSearch(e.target.value)} placeholder="Search questions and answers"
            className="h-11 w-full rounded-xl border border-line bg-surface pl-10 pr-4 text-[14.5px] outline-none focus:border-ink/40 focus:ring-4 focus:ring-ink/[0.06]" />
        </div>
        <Segmented id="qa-filter" value={filter} onChange={setFilter} options={[
          { value: 'to_check', label: `To check${counts ? ` (${counts.to_check})` : ''}` },
          { value: 'approved', label: `Approved${counts ? ` (${counts.approved})` : ''}` },
          { value: 'all', label: 'All' },
        ]} />
      </div>
      {error && <p className="text-[14px] text-muted">{error}</p>}
      {!value && !error && <div className="space-y-3">{[0, 1].map((i) => <div key={i} className="h-32 animate-pulse rounded-2xl bg-subtle" />)}</div>}
      {value && !list.length && (
        <div className="card p-10"><Empty icon={<Sparkles className="h-5 w-5" />} title={search ? 'Nothing matches that' : filter === 'to_check' ? 'Nothing left to check' : 'Nothing here yet'} body={filter === 'to_check' && !search ? 'Every answer is checked. Add more info in Knowledge, then tap Find more questions.' : ''} /></div>
      )}
      <AnimatePresence initial={false}>
        {list.slice(0, shown).map((a) => <AnswerCard key={a.id} a={a} review={managerOn ? reviewOf(a, reviews) : undefined} onChange={changed} />)}
      </AnimatePresence>
      {list.length > shown && (
        <div className="flex justify-center"><Button variant="secondary" onClick={() => setShown(shown + 100)}>Show more ({list.length - shown} left)</Button></div>
      )}
    </div>
  )
}

function Progress({ counts, onBuilt }: { counts: QACounts; onBuilt: () => void }) {
  const nav = useNavigate()
  const [busy, setBusy] = useState(false)
  const pct = counts.total ? Math.round((counts.approved / counts.total) * 100) : 0
  const ready = counts.starter > 0 && counts.starter_approved === counts.starter
  const [busyAll, setBusyAll] = useState(false)
  // Generate new questions: the owner picks how many. Free: they come from the website and documents.
  const [genOpen, setGenOpen] = useState(false)
  const [started, setStarted] = useState(0)
  const [howMany, setHowMany] = useState<'100' | '250' | '500' | '1000' | '5000'>('100')
  const bot = useSupport((s) => s.bot)
  const live = !!bot?.site_seen_at && Date.now() - Date.parse(bot.site_seen_at) < 14 * 86400_000
  const generate = async () => {
    setBusy(true); setStarted(Date.now())
    try {
      const r = await api<{ added: number; variants?: number; total: number; full?: boolean }>('owner.qa_generate', { count: Number(howMany) })
      qaToast(r, Number(howMany))
      setGenOpen(false)
      onBuilt()
    } catch (e) { toast.error((e as Error).message) } finally { setBusy(false) }
  }
  // Start again (e.g. after changing how it talks). Answers already ticked are kept.
  const redo = async () => {
    setBusyAll(true)
    try { const r = await api<{ added: number }>('owner.qa_generate', { count: Math.max(100, counts.starter), rebuild: true }); toast.success(`Rebuilt: ${r.added} question${r.added === 1 ? '' : 's'} to check`); onBuilt() } catch (e) { toast.error((e as Error).message) } finally { setBusyAll(false) }
  }
  return (
    <section className="card p-6">
      <div className="flex items-start gap-4">
        <span className={`grid h-11 w-11 shrink-0 place-items-center rounded-2xl ${ready ? 'bg-emerald-500/10 text-emerald-600' : 'bg-accent/10 text-accent'}`}>{ready ? <CheckCircle2 className="h-5 w-5" /> : <ListChecks className="h-5 w-5" />}</span>
        <div className="flex-1">
          <h3 className="text-[17px] font-semibold tracking-tightish">{ready ? 'Your Q&A list is all checked. Ready to publish.' : `${counts.approved} of ${counts.total} answers checked`}</h3>
          <p className="mt-1 text-[14px] text-muted">{ready
            ? 'Every starter answer is approved. Put the chat bubble on your website whenever you like.'
            : 'Read each answer. Tap Good if it’s right, or Needs work and say what’s wrong, then fix it. Checked answers are given straight to customers, at no AI cost.'}</p>
          {genOpen && (
            <div className="mt-4 flex flex-wrap items-center gap-2.5 rounded-xl border border-line p-3 text-[13.5px] text-muted">
              <span>How many new questions?</span>
              <Segmented id="qa-gen" value={howMany} onChange={setHowMany} options={(['100', '250', '500', '1000', '5000'] as const).map((v) => ({ value: v, label: v }))} />
              <Button size="sm" variant="accent" loading={busy} onClick={generate}><Wand2 className="h-4 w-4" /> Generate</Button>
              <button className="text-muted hover:text-ink" onClick={() => setGenOpen(false)}>Cancel</button>
              {busy && <Working since={started} />}
            </div>
          )}
          <div className="mt-4 h-2 overflow-hidden rounded-full bg-subtle"><motion.div className={`h-full rounded-full ${ready ? 'bg-emerald-500' : 'bg-accent'}`} initial={false} animate={{ width: `${pct}%` }} /></div>
        </div>
        <div className="flex shrink-0 flex-col gap-2">
          {live
            ? <button onClick={() => nav('/tools/support/install')} className="inline-flex h-9 items-center justify-center gap-1.5 rounded-xl bg-emerald-500/10 px-3 text-[13.5px] font-semibold text-emerald-700 dark:text-emerald-400"><CheckCircle2 className="h-4 w-4" /> On your website</button>
            : <Button size="sm" variant={ready ? 'accent' : 'secondary'} onClick={() => nav('/tools/support/install')}>Put it on my website</Button>}
          <Button size="sm" variant="secondary" onClick={() => setGenOpen(!genOpen)}><Wand2 className="h-4 w-4" /> Generate questions</Button>
          <Button size="sm" variant="ghost" loading={busyAll} onClick={redo}>Start the list again</Button>
        </div>
      </div>
    </section>
  )
}

/** A live "still working" line, as making a big list can take a minute. */
function Working({ since }: { since: number }) {
  const [now, setNow] = useState(Date.now())
  useEffect(() => { const t = setInterval(() => setNow(Date.now()), 500); return () => clearInterval(t) }, [])
  const s = Math.max(0, Math.round((now - since) / 1000))
  return (
    <div className="w-full">
      <p className="text-[13px]">Reading your info and writing questions… {s}s</p>
      <div className="mt-1.5 h-1.5 overflow-hidden rounded-full bg-subtle"><motion.div className="h-full w-1/3 rounded-full bg-accent" animate={{ x: ['-100%', '300%'] }} transition={{ repeat: Infinity, duration: 1.4, ease: 'easeInOut' }} /></div>
    </div>
  )
}

/** First time: add the website and documents, then build the starter list. */
function BuildList({ onBuilt }: { onBuilt: () => void }) {
  const { value: kn, reload } = useLive<{ items: KnowledgeItem[] }>('owner.knowledge', {}, 0)
  const [busy, setBusy] = useState(false)
  const [count, setCount] = useState<Count>('100')
  const items = kn?.items ?? []
  const build = async () => {
    setBusy(true)
    try {
      const r = await api<{ added: number; variants?: number; total?: number }>('owner.qa_generate', { count: Number(count) })
      if (r.added) qaToast(r, Number(count))
      else toast.error('Couldn’t find questions in your info yet. Add an FAQ page, a guide or a document with questions and answers.')
      onBuilt()
    } catch (e) { toast.error((e as Error).message) } finally { setBusy(false) }
  }
  return (
    <div className="grid grid-cols-[minmax(0,1fr)_400px] items-start gap-5">
      <section className="card p-7">
        <span className="grid h-11 w-11 place-items-center rounded-2xl bg-accent/10 text-accent"><ListChecks className="h-5 w-5" /></span>
        <h2 className="mt-4 text-[22px] font-semibold tracking-tightish">Set up your Q&A list</h2>
        <p className="mt-1.5 max-w-xl text-[14.5px] text-muted">Your assistant gets a list of the questions customers ask most, with answers taken from your website and documents. You check each one, so it gives the right answer every time. It isn’t limited to this list, but it’s a strong start. This costs nothing.</p>
        <ol className="mt-6 space-y-4">
          <Step n={1} done={items.length > 0} title="Add your website and documents" body={items.length ? `Added: ${items.map((i) => i.title).slice(0, 4).join(', ')}${items.length > 4 ? ` and ${items.length - 4} more` : ''}. Add FAQs, guides, price lists or policies on the right.` : 'Use the panel on the right. Your website from setup is added automatically.'} />
          <Step n={2} done={false} title="Build the list" body="It pulls out the questions and answers in your website and documents, and keeps each answer as short as the tone you picked in settings. Replies your team typed and topics that always go to a person are left out." />
          <Step n={3} done={false} title="Check every answer" body="Tick the good ones. Flag the ones that need work and fix them. When they’re all ticked, it’s ready to publish." />
        </ol>
        <div className="mt-6 flex flex-wrap items-center gap-3">
          <span className="text-[14px] text-muted">Up to</span>
          <Segmented id="qa-count" value={count} onChange={setCount} options={COUNTS} />
          <span className="text-[14px] text-muted">questions</span>
          <Button variant="accent" loading={busy} disabled={!items.length} onClick={build}><Wand2 className="h-4 w-4" /> Build my Q&A list</Button>
        </div>
      </section>
      <AddKnowledge onAdded={reload} />
    </div>
  )
}

function Step({ n, done, title, body }: { n: number; done: boolean; title: string; body: string }) {
  return (
    <li className="flex gap-3.5">
      <span className={`grid h-7 w-7 shrink-0 place-items-center rounded-full text-[13px] font-semibold ${done ? 'bg-emerald-500 text-white' : 'bg-subtle text-muted ring-1 ring-inset ring-line'}`}>{done ? <Check className="h-4 w-4" /> : n}</span>
      <div><p className="text-[15px] font-semibold">{title}</p><p className="mt-0.5 text-[13.5px] text-muted">{body}</p></div>
    </li>
  )
}

const STATUS: Record<LearnedAnswer['status'], { label: string; tone: 'accent' | 'good' | 'neutral' | 'bad' }> = {
  draft: { label: 'To check', tone: 'accent' },
  learned: { label: 'From a customer chat, to check', tone: 'accent' },
  trusted: { label: 'A customer said it helped', tone: 'good' },
  approved: { label: 'Checked by you', tone: 'neutral' },
  rejected: { label: 'Turned off', tone: 'bad' },
}

function AnswerCard({ a, review, onChange }: { a: LearnedAnswer; review?: Review; onChange: () => void }) {
  const [mode, setMode] = useState<'view' | 'edit' | 'flag'>('view')
  const [q, setQ] = useState(a.question)
  const [ans, setAns] = useState(a.answer)
  const [note, setNote] = useState(a.feedback ?? '')
  const [busy, setBusy] = useState<string>()
  const run = async (op: 'approve' | 'edit' | 'delete', done: string) => {
    setBusy(op)
    try { await api('owner.answer_update', { id: a.id, op, question: q, answer: ans }); toast.success(done); setMode('view'); onChange() } catch (e) { toast.error((e as Error).message) } finally { setBusy(undefined) }
  }
  const flag = async () => {
    setBusy('flag')
    try { await api('owner.qa_flag', { id: a.id, note }); toast('Flagged. Fix it now with Edit, or come back to it later.'); setMode('view'); onChange() } catch (e) { toast.error((e as Error).message) } finally { setBusy(undefined) }
  }
  const s = STATUS[a.status] ?? STATUS.draft
  return (
    <motion.section layout initial={{ opacity: 0, y: 6 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, height: 0, marginTop: 0 }} className="card overflow-hidden p-5">
      <div className="flex items-center gap-2 text-[12.5px] text-muted">
        {a.feedback && a.status !== 'approved' ? <Badge tone="bad">Needs work</Badge> : <Badge tone={s.tone}>{s.label}</Badge>}
        {a.topic && <span className="rounded-full bg-subtle px-2 py-0.5">{a.topic}</span>}
        {a.helpful_yes > 0 && <span className="inline-flex items-center gap-1 text-emerald-600"><ThumbsUp className="h-3.5 w-3.5" />{a.helpful_yes}</span>}
        {a.helpful_no > 0 && <span className="inline-flex items-center gap-1 text-red-600 dark:text-red-400"><ThumbsDown className="h-3.5 w-3.5" />{a.helpful_no}</span>}
        <span className="ml-auto">{timeAgo(a.created_at)}</span>
      </div>
      {mode === 'edit' ? (
        <div className="mt-3 space-y-3">
          {a.feedback && <p className="rounded-xl bg-red-500/[0.06] px-3.5 py-2.5 text-[13.5px]"><span className="font-medium">Your note:</span> {a.feedback}</p>}
          <Input label="Question" value={q} onChange={(e) => setQ(e.target.value)} />
          <Textarea label="Answer" rows={6} value={ans} onChange={(e) => setAns(e.target.value)} />
          <div className="flex justify-end gap-2">
            <Button size="sm" variant="secondary" onClick={() => { setMode('view'); setQ(a.question); setAns(a.answer) }}>Cancel</Button>
            <Button size="sm" loading={busy === 'edit'} disabled={!q.trim() || !ans.trim()} onClick={() => run('edit', 'Fixed and approved')}><Check className="h-4 w-4" /> Save and approve</Button>
          </div>
        </div>
      ) : (
        <>
          <p className="mt-3 text-[15px] font-semibold">{a.question}</p>
          <p className="mt-1.5 whitespace-pre-wrap text-[14.5px] leading-relaxed text-muted">{a.answer}</p>
          {review && a.status !== 'approved' && <ManagerNote r={review} />}
          {a.feedback && a.status !== 'approved' && mode !== 'flag' && <p className="mt-3 rounded-xl bg-red-500/[0.06] px-3.5 py-2.5 text-[13.5px]"><span className="font-medium">Needs work:</span> {a.feedback}</p>}
          {mode === 'flag' ? (
            <div className="mt-4 space-y-3">
              <Textarea label="What’s wrong with it?" rows={3} placeholder="e.g. The price is $20 now, and mention parents must approve first." value={note} onChange={(e) => setNote(e.target.value)} autoFocus />
              <div className="flex justify-end gap-2">
                <Button size="sm" variant="secondary" onClick={() => setMode('view')}>Cancel</Button>
                <Button size="sm" variant="secondary" loading={busy === 'flag'} onClick={flag}><Flag className="h-4 w-4" /> Flag it for later</Button>
                <Button size="sm" onClick={() => setMode('edit')}><Pencil className="h-4 w-4" /> Fix it now</Button>
              </div>
            </div>
          ) : (
            <div className="mt-4 flex flex-wrap items-center gap-2">
              {a.status !== 'approved' && <Button size="sm" variant="accent" loading={busy === 'approve'} onClick={() => run('approve', 'Ticked. Customers get this answer for free now.')}><Check className="h-4 w-4" /> Good</Button>}
              <Button size="sm" variant="secondary" onClick={() => setMode('flag')}><Flag className="h-4 w-4" /> Needs work</Button>
              <Button size="sm" variant="secondary" onClick={() => setMode('edit')}><Pencil className="h-4 w-4" /> Edit</Button>
              <Button size="sm" variant="ghost" loading={busy === 'delete'} onClick={() => run('delete', 'Removed')}><Trash2 className="h-4 w-4" /> Remove</Button>
            </div>
          )}
        </>
      )}
    </motion.section>
  )
}

/** What the manager did with one Q&A, in one line. */
function ManagerNote({ r }: { r: Review }) {
  const unsure = r.verdict === 'unsure'
  const head = unsure ? 'Manager isn’t sure:' : r.verdict === 'fixed' ? 'Manager fixed it:' : 'Manager checked it:'
  return (
    <p className={`mt-3 flex items-start gap-2 rounded-xl px-3.5 py-2.5 text-[13px] ${unsure ? 'bg-accent/[0.07]' : 'bg-good/[0.07]'}`}>
      <ShieldCheck className={`mt-0.5 h-4 w-4 shrink-0 ${unsure ? 'text-accent' : 'text-good'}`} />
      <span><span className="font-medium">{head}</span> <span className="text-muted">{r.notes.join('. ').replace(/\.\./g, '.')}{unsure ? '. Please look at this one.' : '.'}</span></span>
    </p>
  )
}

/** The manager's summary above the list: what it checked, and one button to approve everything it passed. */
function ManagerBar({ answers, reviews, state, onRun, onApproved }: { answers: LearnedAnswer[]; reviews: Record<string, Review>; state: { busy: boolean; last?: ManagerSummary; error?: string }; onRun: () => void; onApproved: () => void }) {
  const [busy, setBusy] = useState(false)
  const waiting = answers.filter((a) => a.status !== 'approved')
  const rv = waiting.map((a) => reviewOf(a, reviews)).filter(Boolean) as Review[]
  const passed = waiting.filter((a) => !a.feedback && ['good', 'fixed'].includes(reviewOf(a, reviews)?.verdict ?? '')).length
  const unsure = rv.filter((r) => r.verdict === 'unsure').length
  const fixed = rv.filter((r) => r.verdict === 'fixed').length
  const approve = async () => {
    setBusy(true)
    try { const n = await approvePassed(answers); toast.success(`Approved ${n} answer${n === 1 ? '' : 's'}. Customers get them for free now.`); onApproved() } catch (e) { toast.error((e as Error).message) } finally { setBusy(false) }
  }
  const last = state.last
  return (
    <section className="card flex flex-wrap items-center gap-4 p-5">
      <span className="grid h-10 w-10 shrink-0 place-items-center rounded-2xl bg-accent/10 text-accent">{state.busy ? <Loader2 className="h-5 w-5 animate-spin" /> : <ShieldCheck className="h-5 w-5" />}</span>
      <div className="min-w-[240px] flex-1">
        <p className="text-[15px] font-semibold">{state.busy ? 'Your manager is checking the list…' : waiting.length ? `Manager passed ${passed} of ${waiting.length} waiting` : 'Manager: everything is checked'}</p>
        <p className="mt-0.5 text-[13.5px] text-muted">
          {state.error ? state.error : state.busy ? 'Free checks first, then a closer look at anything it isn’t sure about.'
            : [fixed && `${fixed} fixed`, last?.removed && `${last.removed} removed`, last?.added && `${last.added} missing question${last.added === 1 ? '' : 's'} added`, unsure && `${unsure} for you to look at (shown first)`].filter(Boolean).join(' · ') || 'Nothing needed fixing.'}
        </p>
      </div>
      <div className="flex gap-2">
        <Button size="sm" variant="ghost" disabled={state.busy} onClick={onRun}>Check again</Button>
        {passed > 0 && <Button size="sm" variant="accent" loading={busy} disabled={state.busy} onClick={approve}><Check className="h-4 w-4" /> Approve the {passed} it passed</Button>}
      </div>
    </section>
  )
}
