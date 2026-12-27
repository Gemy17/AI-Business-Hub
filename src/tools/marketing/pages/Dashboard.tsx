import { useEffect, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { motion } from 'framer-motion'
import { ArrowLeft, ArrowRight, GripVertical, Plus, Settings2, X } from 'lucide-react'
import { Button } from '@/components/ui/Button'
import { Sheet } from '@/components/ui/Sheet'
import { cn } from '@/lib/cn'
import { useCtx } from '../brain'
import { GROUPS, groupOf } from '../tools'
import { DEFAULT_PINS, STATS, statById } from '../stats'
import { useMkt, type Pin } from '../store'
import { EstimateNote } from '../ui'

/*
 * The Marketing dashboard: numbers the owner pinned from the mini-tools. "Arrange" lets them drag cards around,
 * make them small, medium or large, take them off, or add more.
 */

const SPAN: Record<Pin['size'], string> = { s: 'col-span-1', m: 'col-span-2', l: 'col-span-4' }

export function MarketingDashboard() {
  const nav = useNavigate()
  const c = useCtx()
  const s = useMkt()
  const [edit, setEdit] = useState(false)
  const [adding, setAdding] = useState(false)
  const [drag, setDrag] = useState<number | null>(null)
  useEffect(() => { if (!s.pinsSet && !s.pins.length) s.setPins(DEFAULT_PINS.map((id) => ({ id, size: id === 'brain.estimate' ? 'm' : 's' }))) }, [s])

  const pins = s.pins.filter((p) => statById(p.id))
  const move = (from: number, to: number) => {
    if (to < 0 || to >= pins.length || from === to) return
    const next = [...pins]; const [x] = next.splice(from, 1); next.splice(to, 0, x); s.setPins(next)
  }
  const resize = (i: number, size: Pin['size']) => s.setPins(pins.map((p, k) => (k === i ? { ...p, size } : p)))
  const remove = (i: number) => s.setPins(pins.filter((_, k) => k !== i))

  return (
    <div>
      <div className="mb-5 flex flex-wrap items-center gap-3">
        <div className="min-w-0 flex-1">
          <h2 className="text-[20px] font-semibold tracking-tight">Your marketing at a glance</h2>
          <p className="text-[14px] text-muted">Pin the numbers you care about from any tool, then arrange them how you like.</p>
        </div>
        {edit && <Button variant="secondary" onClick={() => setAdding(true)}><Plus className="h-4 w-4" />Add a number</Button>}
        <Button variant={edit ? 'accent' : 'secondary'} onClick={() => setEdit((e) => !e)}><Settings2 className="h-4 w-4" />{edit ? 'Done' : 'Arrange'}</Button>
      </div>

      {!pins.length ? (
        <div className="card grid place-items-center gap-3 p-12 text-center">
          <p className="text-[15px] font-medium">Nothing pinned yet</p>
          <p className="max-w-md text-[14px] text-muted">Press Pin next to a number in any tool, or add one here.</p>
          <Button variant="accent" onClick={() => { setEdit(true); setAdding(true) }}><Plus className="h-4 w-4" />Add a number</Button>
        </div>
      ) : (
        <div className="grid grid-cols-4 gap-4">
          {pins.map((p, i) => {
            const st = statById(p.id)!
            const v = st.get(s, c)
            const mini = groupOf(st.mini)
            return (
              <motion.section
                key={p.id}
                layout
                transition={{ type: 'spring', stiffness: 500, damping: 40 }}
                draggable={edit}
                onDragStart={() => setDrag(i)}
                onDragOver={(e) => { if (edit) e.preventDefault() }}
                onDrop={() => { if (drag !== null) move(drag, i); setDrag(null) }}
                onDragEnd={() => setDrag(null)}
                className={cn('card relative flex flex-col p-5', SPAN[p.size], edit && 'cursor-grab outline-dashed outline-2 outline-offset-2 outline-accent/40', drag === i && 'opacity-50')}
              >
                <div className="flex items-center gap-2">
                  {edit && <GripVertical className="h-4 w-4 text-faint" aria-hidden />}
                  <mini.icon className="h-4 w-4 text-accent" />
                  <p className="min-w-0 flex-1 truncate text-[13px] font-medium text-muted">{st.label}</p>
                  {!edit && <button onClick={() => nav(`/tools/marketing/${st.link}`)} className="rounded-lg p-1 text-faint hover:bg-subtle hover:text-ink" aria-label={`Open ${mini.name}`}><ArrowRight className="h-4 w-4" /></button>}
                  {edit && <button onClick={() => remove(i)} className="rounded-lg p-1 text-muted hover:bg-subtle hover:text-bad" aria-label="Take off the dashboard"><X className="h-4 w-4" /></button>}
                </div>
                <p className={cn('mt-3 font-semibold leading-none tracking-[-0.03em] tabular-nums', p.size === 's' ? 'text-[30px]' : 'text-[38px]')}>{v.value}</p>
                {v.sub && <p className="mt-2 line-clamp-2 text-[13px] text-muted">{v.sub}</p>}
                {typeof v.pct === 'number' && <div className="mt-3 h-2 rounded-full bg-subtle"><div className="h-2 rounded-full bg-accent transition-all" style={{ width: `${v.pct}%` }} /></div>}
                {st.estimate && <EstimateNote />}
                {edit && (
                  <div className="mt-4 flex flex-wrap items-center gap-1.5">
                    {(['s', 'm', 'l'] as const).map((z) => <button key={z} onClick={() => resize(i, z)} className={cn('h-8 rounded-lg px-2.5 text-[12.5px] font-medium', p.size === z ? 'bg-ink text-bg' : 'bg-subtle text-muted hover:text-ink')}>{{ s: 'Small', m: 'Medium', l: 'Large' }[z]}</button>)}
                    <span className="flex-1" />
                    <button onClick={() => move(i, i - 1)} disabled={i === 0} className="rounded-lg p-1.5 text-muted hover:bg-subtle disabled:opacity-30" aria-label="Move earlier"><ArrowLeft className="h-4 w-4" /></button>
                    <button onClick={() => move(i, i + 1)} disabled={i === pins.length - 1} className="rounded-lg p-1.5 text-muted hover:bg-subtle disabled:opacity-30" aria-label="Move later"><ArrowRight className="h-4 w-4" /></button>
                  </div>
                )}
              </motion.section>
            )
          })}
        </div>
      )}
      {edit && <p className="mt-3 text-[13px] text-muted">Drag a card onto another to swap places, or use the arrows.</p>}

      <Sheet open={adding} onClose={() => setAdding(false)} title="Add a number">
        <div className="space-y-5">
          {GROUPS.map((m) => {
            const list = STATS.filter((x) => m.minis.includes(x.mini))
            if (!list.length) return null
            return (
              <div key={m.name}>
                <p className="mb-2 flex items-center gap-2 text-[13px] font-semibold text-muted"><m.icon className="h-4 w-4" />{m.name}</p>
                <div className="space-y-1.5">
                  {list.map((x) => {
                    const on = pins.some((p) => p.id === x.id)
                    return (
                      <div key={x.id} className="flex items-center gap-3 rounded-xl bg-subtle px-3 py-2.5">
                        <div className="min-w-0 flex-1"><p className="text-[14px] font-medium">{x.label}</p><p className="truncate text-[12.5px] text-muted">Now: {x.get(s, c).value}</p></div>
                        <Button size="sm" variant={on ? 'secondary' : 'accent'} onClick={() => s.setPins(on ? pins.filter((p) => p.id !== x.id) : [...pins, { id: x.id, size: 's' }])}>{on ? 'Remove' : 'Add'}</Button>
                      </div>
                    )
                  })}
                </div>
              </div>
            )
          })}
        </div>
      </Sheet>
    </div>
  )
}
