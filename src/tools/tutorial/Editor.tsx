import { useEffect, useState } from 'react'
import { motion } from 'framer-motion'
import { ArrowDown, ArrowLeft, ArrowUp, Crosshair, Eye, MousePointerClick, Plus, Trash2 } from 'lucide-react'
import { Button } from '@/components/ui/Button'
import { Input, Textarea } from '@/components/ui/Input'
import { Badge, Switch } from '@/components/ui/Controls'
import { toast } from '@/components/ui/Toast'
import { cn } from '@/lib/cn'
import scriptCode from '../../../widget/tutorial-ai.js?raw'
import { api, bridge, newId, refreshTutorials, setTutorialList, sessionKey, START_LABEL, styleOf, urlFor, useTa, type StartWhen, type Step, type Tutorial } from './api'
import { StepBubble } from './Look'
import { learnFrom } from './autowrite'
import { ManagerPanel } from './ManagerPanel'

/** Edit one tutorial: reword, reorder, remove or add steps, re-point them, preview on the real site, turn it on. */
export function Editor({ tutorial, onBack }: { tutorial: Tutorial; onBack: () => void }) {
  const site = useTa((s) => s.site)
  const [t, setT] = useState<Tutorial>(tutorial)
  const [saved, setSaved] = useState(JSON.stringify(tutorial))
  const [open, setOpen] = useState<string | undefined>(tutorial.steps[0]?.id)
  const [busy, setBusy] = useState(false)
  useEffect(() => { setT(tutorial); setSaved(JSON.stringify(tutorial)) }, [tutorial.id]) // eslint-disable-line react-hooks/exhaustive-deps
  const dirty = JSON.stringify(t) !== saved
  const siteUrl = site?.site_url ?? ''
  const style = styleOf(site)

  const patchStep = (id: string, p: Partial<Step>) => setT((x) => ({ ...x, steps: x.steps.map((s) => (s.id === id ? { ...s, ...p } : s)) }))
  const move = (i: number, d: number) => setT((x) => { const s = [...x.steps]; const j = i + d; if (j < 0 || j >= s.length) return x; [s[i], s[j]] = [s[j], s[i]]; return { ...x, steps: s } })
  const remove = (id: string) => setT((x) => ({ ...x, steps: x.steps.filter((s) => s.id !== id) }))
  const add = (after?: number) => {
    const prev = t.steps[after ?? t.steps.length - 1]
    const s: Step = { id: newId(), path: prev?.path ?? t.start_path, target: null, title: 'New step', text: '', action: 'next' }
    setT((x) => { const steps = [...x.steps]; steps.splice((after ?? steps.length - 1) + 1, 0, s); return { ...x, steps } })
    setOpen(s.id)
  }

  const save = async (patch: Partial<Tutorial> = {}, note = 'Saved') => {
    const next = { ...t, ...patch }
    setBusy(true)
    try {
      const r = await api<{ tutorial: Tutorial }>('owner.save_tutorial', { tutorial: next })
      const merged = { ...next, ...r.tutorial, stats: t.stats }
      setT(merged); setSaved(JSON.stringify(merged))
      setTutorialList((l) => l.map((x) => (x.id === merged.id ? merged : x)))
      // Learn the owner's wording for next time.
      useTa.getState().set({ learned: learnFrom(next.steps, useTa.getState().learned ?? {}) })
      refreshTutorials()
      toast.success(note)
    } catch (e) { toast.error((e as Error).message) } finally { setBusy(false) }
  }

  const startUrl = (from = 0) => {
    const p = t.steps.slice(0, from + 1).reverse().find((s) => s.path && !s.path.includes(':'))?.path || (t.start_path.includes(':') ? '' : t.start_path)
    return urlFor(siteUrl, p || '/')
  }
  const preview = async (from = 0) => {
    if (!bridge) return toast('Previews need the AI Business Hub desktop app.')
    if (!siteUrl) return toast.error('Add your website address first')
    const r = await bridge.preview({ key: sessionKey(t.user_type || 'everyone'), url: startUrl(from), code: scriptCode, tutorial: { ...t, id: t.id || 'draft' }, style, step: from })
    if (!r.ok) toast.error(r.error)
  }
  const pick = async (s: Step) => {
    if (!bridge) return toast('Pointing at things needs the AI Business Hub desktop app.')
    const r = await bridge.pick({ key: sessionKey(t.user_type || 'everyone'), url: urlFor(siteUrl, s.path && !s.path.includes(':') ? s.path : t.start_path || '/') })
    if (!r.ok) return toast.error(r.error)
    if (!r.result) return
    patchStep(s.id, { target: { selector: r.result.selector || undefined, text: r.result.text || undefined, tag: r.result.tag }, path: s.path && s.path.includes(':') ? s.path : r.result.path })
    toast.success('Got it. Save to keep it.')
  }
  const current = t.steps.find((s) => s.id === open)

  return (
    <div>
      <div className="mb-5 flex items-center gap-3">
        <button onClick={() => { if (!dirty || confirm('Leave without saving your changes?')) onBack() }} className="-ml-2 inline-flex items-center gap-1.5 rounded-lg px-2 py-1.5 text-[14px] font-medium text-muted hover:bg-subtle hover:text-ink"><ArrowLeft className="h-4 w-4" /> All tutorials</button>
        <div className="ml-auto flex items-center gap-2.5">
          {dirty && <span className="text-[13px] text-muted">Unsaved changes</span>}
          <Button variant="secondary" onClick={() => preview(0)}><Eye className="h-4 w-4" />Preview on my site</Button>
          <Button loading={busy} disabled={!dirty} onClick={() => save()}>Save</Button>
        </div>
      </div>

      <ManagerPanel t={t} onFix={(steps) => setT((x) => ({ ...x, steps }))} />
      <div className="grid grid-cols-[minmax(0,1fr)_340px] items-start gap-5">
        <div className="space-y-4">
          <section className="card p-5">
            <div className="flex items-start gap-4">
              <div className="flex-1"><Input label="Tutorial name (only you see this)" value={t.name} onChange={(e) => setT({ ...t, name: e.target.value })} /></div>
              <div className="pt-7"><Badge tone={t.user_type ? 'accent' : 'neutral'}>{t.user_type || 'Everyone'}</Badge></div>
            </div>
            <div className="mt-4 grid grid-cols-2 gap-3">
              <label className="block">
                <span className="label mb-1.5 block">Starts</span>
                <select value={t.start_when} onChange={(e) => setT({ ...t, start_when: e.target.value as StartWhen })} className="h-11 w-full rounded-xl border border-line bg-surface px-3 text-[15px] outline-none focus:border-ink/40">
                  {(Object.keys(START_LABEL) as StartWhen[]).map((k) => <option key={k} value={k}>{START_LABEL[k]}</option>)}
                </select>
              </label>
              <Input label="On the page" placeholder="/home" value={t.start_path} onChange={(e) => setT({ ...t, start_path: e.target.value })} />
            </div>
            {t.user_type && <p className="mt-2 text-[12.5px] text-muted">Shown to {t.user_type}. If your site doesn’t say who’s signed in, it starts when someone lands on this page.</p>}
          </section>

          <div className="space-y-2.5">
            {t.steps.map((s, i) => (
              <div key={s.id} className={cn('card overflow-hidden', open === s.id && 'ring-2 ring-accent/40')}>
                <div className="flex cursor-pointer items-center gap-3 px-4 py-3" onClick={() => setOpen(open === s.id ? undefined : s.id)}>
                  <span className="grid h-7 w-7 shrink-0 place-items-center rounded-full bg-subtle text-[13px] font-semibold">{i + 1}</span>
                  <div className="min-w-0 flex-1">
                    <p className="truncate text-[15px] font-semibold">{s.title || 'Untitled step'}</p>
                    <p className="truncate text-[12.5px] text-muted">{s.path || 'Any page'} · {s.target ? `points at “${s.target.text || s.target.selector}”` : 'no highlight'}{s.action === 'click' ? ' · they tap it' : ''}</p>
                  </div>
                  <div className="flex gap-0.5" onClick={(e) => e.stopPropagation()}>
                    <IconBtn label="Move up" onClick={() => move(i, -1)} disabled={i === 0}><ArrowUp className="h-4 w-4" /></IconBtn>
                    <IconBtn label="Move down" onClick={() => move(i, 1)} disabled={i === t.steps.length - 1}><ArrowDown className="h-4 w-4" /></IconBtn>
                    <IconBtn label="Preview from here" onClick={() => preview(i)}><Eye className="h-4 w-4" /></IconBtn>
                    <IconBtn label="Remove step" onClick={() => remove(s.id)}><Trash2 className="h-4 w-4" /></IconBtn>
                  </div>
                </div>
                {open === s.id && (
                  <motion.div initial={{ opacity: 0, height: 0 }} animate={{ opacity: 1, height: 'auto' }} className="space-y-3 border-t border-line px-4 pb-4 pt-3.5">
                    <Input label="Title" value={s.title} onChange={(e) => patchStep(s.id, { title: e.target.value })} maxLength={120} />
                    <Textarea label="What the character says" rows={3} value={s.text} onChange={(e) => patchStep(s.id, { text: e.target.value })} maxLength={600} />
                    <div className="grid grid-cols-2 gap-3">
                      <Input label="Page" placeholder="/home" value={s.path} onChange={(e) => patchStep(s.id, { path: e.target.value })} />
                      <label className="block">
                        <span className="label mb-1.5 block">To go on, they…</span>
                        <select value={s.action} onChange={(e) => patchStep(s.id, { action: e.target.value as Step['action'] })} className="h-11 w-full rounded-xl border border-line bg-surface px-3 text-[15px] outline-none focus:border-ink/40">
                          <option value="next">Press Next</option>
                          <option value="click">Tap the highlighted thing (or Next)</option>
                        </select>
                      </label>
                    </div>
                    <div>
                      <span className="label mb-1.5 block">Highlight</span>
                      <div className="flex items-center gap-2.5 rounded-xl border border-line p-3">
                        <Crosshair className="h-4 w-4 shrink-0 text-accent" />
                        <p className="min-w-0 flex-1 truncate text-[13.5px]">{s.target ? <>Circles <span className="font-medium">“{s.target.text || s.target.selector}”</span></> : <span className="text-muted">No highlight: the message shows in the middle</span>}</p>
                        {s.target && <Button size="sm" variant="ghost" onClick={() => patchStep(s.id, { target: null, action: 'next' })}>Remove</Button>}
                        <Button size="sm" variant="secondary" onClick={() => pick(s)}><MousePointerClick className="h-4 w-4" />Point at it</Button>
                      </div>
                      {s.target && <Input className="mt-2" placeholder="Words on the button" value={s.target.text ?? ''} onChange={(e) => patchStep(s.id, { target: { ...s.target, text: e.target.value } })} hint="I find it by these words if the page changes." />}
                    </div>
                    <div className="flex justify-end"><Button size="sm" variant="ghost" onClick={() => add(i)}><Plus className="h-4 w-4" />Add a step after this</Button></div>
                  </motion.div>
                )}
              </div>
            ))}
          </div>
          <Button variant="secondary" full onClick={() => add()}><Plus className="h-4 w-4" />Add step</Button>
        </div>

        <aside className="sticky top-4 space-y-4">
          <section className="card p-5">
            <div className="flex items-center gap-3">
              <div className="flex-1">
                <p className="text-[15px] font-semibold">{t.status === 'live' ? 'On' : 'Off'}</p>
                <p className="text-[13px] text-muted">{t.status === 'live' ? 'Showing on your website' : 'Only you can preview it'}</p>
              </div>
              <Switch label="Show on my website" checked={t.status === 'live'} onChange={(v) => save({ status: v ? 'live' : 'draft' }, v ? 'On. It shows on your website now (once the line is installed).' : 'Off. It won’t show on your website.')} />
            </div>
            {t.stats && t.stats.started > 0 && (
              <div className="mt-4 grid grid-cols-3 gap-2 border-t border-line pt-4 text-center">
                {[['Started', t.stats.started], ['Finished', t.stats.finished], ['Skipped', t.stats.skipped]].map(([l, v]) => <div key={l as string}><p className="text-[20px] font-semibold tabular-nums">{v}</p><p className="text-[12px] text-muted">{l}</p></div>)}
              </div>
            )}
            {t.id && t.status === 'live' && (
              <Button size="sm" variant="ghost" className="mt-3" onClick={async () => { if (!confirm('Show this tutorial once more to everyone, even people who finished or skipped it?')) return; try { await api('owner.show_again', { id: t.id }); toast.success('Everyone will see it again next time') } catch (e) { toast.error((e as Error).message) } }}>Show it again to everyone</Button>
            )}
          </section>
          {current && (
            <section className="card overflow-hidden">
              <p className="px-5 pt-4 text-[12.5px] font-medium text-muted">Step {t.steps.indexOf(current) + 1} looks like this</p>
              <div className="p-5 pt-3"><StepBubble style={style} step={current} index={t.steps.indexOf(current)} total={t.steps.length} /></div>
            </section>
          )}
        </aside>
      </div>
    </div>
  )
}

function IconBtn({ children, label, onClick, disabled }: { children: React.ReactNode; label: string; onClick: () => void; disabled?: boolean }) {
  return <button title={label} aria-label={label} disabled={disabled} onClick={onClick} className="grid h-8 w-8 place-items-center rounded-lg text-muted hover:bg-subtle hover:text-ink disabled:opacity-30">{children}</button>
}
