import { useEffect } from 'react'
import { motion } from 'framer-motion'
import { Eye, GraduationCap, Pencil, Plus, Trash2 } from 'lucide-react'
import { Button } from '@/components/ui/Button'
import { Badge, Empty, Switch } from '@/components/ui/Controls'
import { toast } from '@/components/ui/Toast'
import { useStore } from '@/lib/store'
import { timeAgo } from '@/lib/cn'
import scriptCode from '../../../widget/tutorial-ai.js?raw'
import { api, bridge, refreshTutorials, setTutorialList, sessionKey, START_LABEL, styleOf, urlFor, useTa, useTutorials, type Tutorial } from './api'
import { Builder, newDraft } from './Builder'
import { Editor } from './Editor'

/** Tutorial AI's home: the list of tutorials, or the builder, or one tutorial being edited. */
export function TutorialsPage() {
  const draft = useTa((s) => s.draft)
  const editing = useTa((s) => s.editing)
  const site = useTa((s) => s.site)
  const business = useStore((s) => s.business)
  const { list, error } = useTutorials()
  const open = (id?: string) => useTa.getState().set({ editing: id })
  const build = () => useTa.getState().set({ draft: newDraft(site?.site_url || business?.website?.url || ''), editing: undefined })
  // A tutorial that was deleted elsewhere: back to the list.
  useEffect(() => { if (editing && list && !list.some((t) => t.id === editing)) open(undefined) }, [editing, list])

  if (draft) return <Builder onDone={(id) => open(id)} />
  const current = list?.find((t) => t.id === editing)
  if (current) return <Editor tutorial={current} onBack={() => open(undefined)} />
  if (!list) return error ? <p className="card p-6 text-[14.5px] text-muted">{error}</p> : <div className="h-64 animate-pulse rounded-2xl bg-subtle" />
  if (!list.length) {
    return (
      <div className="card">
        <Empty icon={<GraduationCap className="h-6 w-6" />} title="No tutorials yet"
          body="I’ll read your website, ask you a few quick questions, and write a step-by-step tour for each type of user. You can check and change every step before it goes live."
          action={<Button variant="accent" size="lg" onClick={build}><Plus className="h-4 w-4" />Build my first tutorial</Button>} />
      </div>
    )
  }
  const totals = list.reduce((a, t) => ({ s: a.s + (t.stats?.started ?? 0), f: a.f + (t.stats?.finished ?? 0), k: a.k + (t.stats?.skipped ?? 0) }), { s: 0, f: 0, k: 0 })
  return (
    <div>
      <div className="mb-5 flex items-center gap-4">
        <div className="flex flex-1 gap-8">
          {[['People shown a tutorial', totals.s], ['Finished', totals.f], ['Skipped', totals.k]].map(([l, v]) => (
            <div key={l as string}><p className="text-[28px] font-semibold leading-none tracking-[-0.03em] tabular-nums">{(v as number).toLocaleString()}</p><p className="mt-1.5 text-[13px] text-muted">{l}</p></div>
          ))}
        </div>
        <Button variant="accent" onClick={build}><Plus className="h-4 w-4" />New tutorial</Button>
      </div>
      <div className="grid grid-cols-2 gap-4">
        {list.map((t, i) => <TutorialCard key={t.id} t={t} i={i} onEdit={() => open(t.id)} />)}
      </div>
    </div>
  )
}

function TutorialCard({ t, i, onEdit }: { t: Tutorial; i: number; onEdit: () => void }) {
  const site = useTa((s) => s.site)
  const live = t.status === 'live'
  const toggle = async (v: boolean) => {
    // Flip it on screen straight away; put it back if the save fails.
    const status = v ? 'live' : 'draft'
    setTutorialList((l) => l.map((x) => (x.id === t.id ? { ...x, status } : x)))
    try { await api('owner.save_tutorial', { tutorial: { ...t, status } }); toast.success(v ? `${t.name} is on` : `${t.name} is off`); refreshTutorials() } catch (e) { setTutorialList((l) => l.map((x) => (x.id === t.id ? { ...x, status: t.status } : x))); toast.error((e as Error).message) }
  }
  const del = async () => {
    if (!confirm(`Delete “${t.name}”? This can’t be undone.`)) return
    try { await api('owner.delete_tutorial', { id: t.id }); setTutorialList((l) => l.filter((x) => x.id !== t.id)); toast.success('Deleted'); refreshTutorials() } catch (e) { toast.error((e as Error).message) }
  }
  const preview = async () => {
    if (!bridge) return toast('Previews need the AI Business Hub desktop app.')
    const first = t.steps.find((s) => s.path && !s.path.includes(':'))?.path || '/'
    const r = await bridge.preview({ key: sessionKey(t.user_type || 'everyone'), url: urlFor(site?.site_url ?? '', first), code: scriptCode, tutorial: t, style: styleOf(site), step: 0 })
    if (!r.ok) toast.error(r.error)
  }
  const pct = t.stats?.started ? Math.round((t.stats.finished / t.stats.started) * 100) : null
  return (
    <motion.section initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: i * 0.04 }} className="card flex flex-col p-5">
      <div className="flex items-start gap-3">
        <div className="min-w-0 flex-1">
          <div className="flex items-center gap-2"><p className="truncate text-[17px] font-semibold tracking-tightish">{t.name}</p>{live ? <Badge tone="good">On</Badge> : <Badge>Off</Badge>}</div>
          <p className="mt-0.5 text-[13.5px] text-muted">{t.user_type || 'Everyone'} · {t.steps.length} steps · {START_LABEL[t.start_when].toLowerCase()}</p>
        </div>
        <Switch label="Show on my website" checked={live} onChange={toggle} />
      </div>
      <div className="mt-4 grid grid-cols-3 gap-2 rounded-xl bg-subtle p-3 text-center">
        <div><p className="text-[18px] font-semibold tabular-nums">{t.stats?.started ?? 0}</p><p className="text-[12px] text-muted">Started</p></div>
        <div><p className="text-[18px] font-semibold tabular-nums">{pct === null ? '—' : `${pct}%`}</p><p className="text-[12px] text-muted">Finished</p></div>
        <div><p className="text-[18px] font-semibold tabular-nums">{t.stats?.skipped ?? 0}</p><p className="text-[12px] text-muted">Skipped</p></div>
      </div>
      <div className="mt-4 flex items-center gap-1.5">
        <Button size="sm" onClick={onEdit}><Pencil className="h-4 w-4" />Edit steps</Button>
        <Button size="sm" variant="secondary" onClick={preview}><Eye className="h-4 w-4" />Preview</Button>
        <span className="ml-auto text-[12px] text-muted">{t.updated_at ? `Changed ${timeAgo(t.updated_at)}` : ''}</span>
        <button title="Delete" aria-label="Delete" onClick={del} className="grid h-8 w-8 place-items-center rounded-lg text-muted hover:bg-subtle hover:text-bad"><Trash2 className="h-4 w-4" /></button>
      </div>
    </motion.section>
  )
}
