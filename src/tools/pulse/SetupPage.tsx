import { useMemo, useState } from 'react'
import { AnimatePresence, motion } from 'framer-motion'
import { ArrowDown, ArrowUp, Plus, ShieldCheck, Sparkles, Trash2 } from 'lucide-react'
import { Button } from '@/components/ui/Button'
import { Input, Textarea } from '@/components/ui/Input'
import { Segmented, Switch } from '@/components/ui/Controls'
import { toast } from '@/components/ui/Toast'
import { useStore } from '@/lib/store'
import { useAccess } from '@/lib/access'
import { managerOn, useManagerOn } from '@/lib/managers'
import { configOf, newId, saveSite, styleOf, useVp, type Choice, type PulseConfig } from './api'
import { makeSuggestion, managerCtx } from './Setup'
import { refine } from './manager'
import { PulseFrame } from './Preview'

/** Pages the business has, for the "take them to" box. */
export function useKnownPages() {
  const pages = useStore((s) => s.business?.website?.pages)
  const pub = useAccess((s) => s.publicPages)
  return useMemo(() => {
    const seen = new Set<string>()
    const out: { url: string; title: string }[] = []
    for (const p of [...(pages ?? []), ...(pub ?? [])]) {
      const url = p.url.replace(/#.*$/, '')
      if (seen.has(url)) continue
      seen.add(url); out.push({ url, title: p.title || url })
    }
    return out
  }, [pages, pub])
}

/** Saves through the manager (when it's on), and remembers what it tidied. */
export async function saveWithManager(config: PulseConfig, style = styleOf(useVp.getState().site)) {
  let fixed: string[] = []
  if (managerOn('pulse')) ({ config, style, fixed } = refine(config, style, managerCtx()))
  const site = await saveSite({ config, style })
  useVp.getState().set({ managerNote: fixed.length ? { at: new Date().toISOString(), fixed } : undefined })
  return { site, fixed }
}

export function ManagerNote() {
  const note = useVp((s) => s.managerNote)
  const on = useManagerOn('pulse')
  const [open, setOpen] = useState(false)
  if (!on || !note?.fixed.length) return null
  return (
    <div className="rounded-xl bg-accent/[0.07] px-4 py-3 text-[13.5px]">
      <button onClick={() => setOpen(!open)} className="flex w-full items-center gap-2 text-left font-medium">
        <ShieldCheck className="h-4 w-4 text-accent" />Your manager tidied {note.fixed.length} thing{note.fixed.length === 1 ? '' : 's'}
        <span className="ml-auto text-[12.5px] text-muted">{open ? 'Hide' : 'See what'}</span>
      </button>
      {open && <ul className="mt-2 space-y-1 pl-6 text-muted">{note.fixed.map((f) => <li key={f} className="list-disc">{f}</li>)}</ul>}
    </div>
  )
}

export function SetupPage() {
  const site = useVp((s) => s.site)!
  const saved = useMemo(() => configOf(site), [site])
  const [c, setC] = useState<PulseConfig>(saved)
  const [busy, setBusy] = useState('')
  const pages = useKnownPages()
  const dirty = JSON.stringify(c) !== JSON.stringify(saved)
  const up = (p: Partial<PulseConfig>) => setC((x) => ({ ...x, ...p }))
  const upChoice = (id: string, p: Partial<Choice>) => setC((x) => ({ ...x, choices: x.choices.map((ch) => (ch.id === id ? { ...ch, ...p } : ch)) }))
  const move = (i: number, d: number) => setC((x) => { const l = [...x.choices]; const [m] = l.splice(i, 1); l.splice(i + d, 0, m!); return { ...x, choices: l } })

  const save = async () => {
    setBusy('save')
    try { const { site: s, fixed } = await saveWithManager(c); setC(configOf(s)); toast.success(fixed.length ? 'Saved. Your manager tidied it first.' : 'Saved. It’s live on your website.') } catch (e) { toast.error((e as Error).message) } finally { setBusy('') }
  }
  const suggest = async () => {
    setBusy('suggest')
    try {
      let next = await makeSuggestion(c)
      if (managerOn('pulse')) next = refine(next, styleOf(site), managerCtx()).config
      setC(next); toast.success('New choices suggested from your website. Save to use them.')
    } catch (e) { toast.error((e as Error).message) } finally { setBusy('') }
  }

  return (
    <div className="grid grid-cols-[minmax(0,1fr)_400px] items-start gap-6">
      <div className="space-y-5">
        <section className="card space-y-4 p-6">
          <div className="flex items-start justify-between gap-4">
            <div>
              <h3 className="text-[17px] font-semibold tracking-tightish">What it says</h3>
              <p className="mt-0.5 text-[14px] text-muted">A friendly hello, then one question.</p>
            </div>
            <Button variant="secondary" size="sm" loading={busy === 'suggest'} onClick={suggest}><Sparkles className="h-4 w-4" />Suggest from my website</Button>
          </div>
          <Input label="Greeting" value={c.greeting} onChange={(e) => up({ greeting: e.target.value })} maxLength={120} />
          <Input label="Question" value={c.question} onChange={(e) => up({ question: e.target.value })} maxLength={160} />
        </section>

        <section className="card p-6">
          <h3 className="text-[17px] font-semibold tracking-tightish">Choices</h3>
          <p className="mt-0.5 text-[14px] text-muted">What visitors can pick. Each one can take them to a page, or tell them about it.</p>
          <div className="mt-4 space-y-3">
            <AnimatePresence initial={false}>
              {c.choices.map((ch, i) => (
                <motion.div key={ch.id} layout initial={{ opacity: 0, y: 6 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, height: 0 }} className="rounded-2xl border border-line p-4">
                  <div className="flex items-center gap-2">
                    <span className="grid h-7 w-7 shrink-0 place-items-center rounded-lg bg-subtle text-[13px] font-semibold text-muted">{i + 1}</span>
                    <Input aria-label="Choice" value={ch.label} onChange={(e) => upChoice(ch.id, { label: e.target.value })} maxLength={60} placeholder="e.g. Get a quote" />
                    <button aria-label="Move up" disabled={i === 0} onClick={() => move(i, -1)} className="grid h-9 w-9 shrink-0 place-items-center rounded-lg text-muted hover:bg-subtle disabled:opacity-30"><ArrowUp className="h-4 w-4" /></button>
                    <button aria-label="Move down" disabled={i === c.choices.length - 1} onClick={() => move(i, 1)} className="grid h-9 w-9 shrink-0 place-items-center rounded-lg text-muted hover:bg-subtle disabled:opacity-30"><ArrowDown className="h-4 w-4" /></button>
                    <button aria-label="Remove" onClick={() => setC((x) => ({ ...x, choices: x.choices.filter((y) => y.id !== ch.id) }))} className="grid h-9 w-9 shrink-0 place-items-center rounded-lg text-muted hover:bg-subtle hover:text-bad"><Trash2 className="h-4 w-4" /></button>
                  </div>
                  <div className="mt-3 pl-9">
                    <Segmented id={'act-' + ch.id} value={ch.action} onChange={(v) => upChoice(ch.id, { action: v })} options={[{ value: 'go', label: 'Take them to a page' }, { value: 'say', label: 'Tell them about it' }]} />
                    <div className="mt-3 space-y-2.5">
                      <Input list="vp-pages" aria-label="Page" value={ch.url} onChange={(e) => upChoice(ch.id, { url: e.target.value })} placeholder={ch.action === 'go' ? 'Which page? e.g. /contact' : 'Optional: a page to link to'} />
                      <Textarea aria-label="What it says" rows={2} value={ch.message} onChange={(e) => upChoice(ch.id, { message: e.target.value })} placeholder={ch.action === 'go' ? 'Optional: what it says while taking them there' : 'What it tells them'} />
                    </div>
                  </div>
                </motion.div>
              ))}
            </AnimatePresence>
            <datalist id="vp-pages">{pages.map((p) => <option key={p.url} value={p.url}>{p.title}</option>)}</datalist>
            {c.choices.length < 5 && (
              <button onClick={() => setC((x) => ({ ...x, choices: [...x.choices, { id: newId(), label: '', action: 'say', url: '', message: '' }] }))} className="flex w-full items-center justify-center gap-2 rounded-2xl border border-dashed border-line py-3 text-[14px] font-medium text-muted hover:bg-subtle hover:text-ink">
                <Plus className="h-4 w-4" />Add a choice
              </button>
            )}
          </div>
          <div className="mt-5 flex items-center justify-between gap-4 rounded-2xl bg-subtle px-4 py-3.5">
            <div><p className="text-[14.5px] font-medium">“Other” choice</p><p className="text-[13px] text-muted">Lets people type what they’re after.</p></div>
            <Switch label="Other choice" checked={c.other} onChange={(v) => up({ other: v })} />
          </div>
          {c.other && <div className="mt-3"><Input label="What it asks after “Other”" value={c.other_prompt} onChange={(e) => up({ other_prompt: e.target.value })} maxLength={120} /></div>}
          <div className="mt-3"><Input label="Thank-you message" value={c.thanks} onChange={(e) => up({ thanks: e.target.value })} maxLength={200} /></div>
        </section>
      </div>

      <aside className="sticky top-4 space-y-3">
        <PulseFrame config={c} style={styleOf(site)} />
        <ManagerNote />
        <div className="flex gap-2">
          <Button className="flex-1" loading={busy === 'save'} disabled={!dirty} onClick={save}>{dirty ? 'Save' : 'Saved'}</Button>
          {dirty && <Button variant="secondary" onClick={() => setC(saved)}>Undo</Button>}
        </div>
      </aside>
    </div>
  )
}
