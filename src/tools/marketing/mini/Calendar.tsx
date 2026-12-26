import { useMemo, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { ChevronLeft, ChevronRight, Plus, Sparkles } from 'lucide-react'
import { Button } from '@/components/ui/Button'
import { Segmented } from '@/components/ui/Controls'
import { toast } from '@/components/ui/Toast'
import { cn } from '@/lib/cn'
import { useCtx } from '../brain'
import { PILLAR_NAME } from '../kb/playbooks'
import { eventsFor, addDays } from '../kb/seasons'
import { checkCalendar } from '../managers'
import { ensureWeek, mondayOf, ymd } from '../plan'
import { NETWORK_NAME, newId, useMkt } from '../store'
import { ManagerList, MiniHeader, PinStat } from '../ui'

export function CalendarPage() {
  const nav = useNavigate()
  const c = useCtx()
  const s = useMkt()
  const [view, setView] = useState<'week' | 'month'>('week')
  const [start, setStart] = useState(() => mondayOf())
  const [newTask, setNewTask] = useState('')
  const au = c.b?.state !== 'INTL'
  const events = useMemo(() => [...eventsFor(start.getFullYear() - 1, au), ...eventsFor(start.getFullYear(), au), ...eventsFor(start.getFullYear() + 1, au)], [start, au])
  const evOn = (d: Date) => events.filter((e) => d >= new Date(e.start.getFullYear(), e.start.getMonth(), e.start.getDate()) && d <= e.end && (c.pb.events.includes(e.id) || ['xmasday', 'christmas', 'easter', 'newyear', 'ausday', 'holidays'].includes(e.id)) && !['spring', 'summer', 'autumn', 'winter', 'taxtime'].includes(e.id))
  const live = s.posts.filter((p) => p.status !== 'skipped')

  const days = view === 'week'
    ? Array.from({ length: 7 }, (_, i) => addDays(start, i))
    : (() => { const first = new Date(start.getFullYear(), start.getMonth(), 1); const m0 = mondayOf(first); return Array.from({ length: 42 }, (_, i) => addDays(m0, i)) })()
  const step = (k: number) => setStart(view === 'week' ? addDays(start, 7 * k) : new Date(start.getFullYear(), start.getMonth() + k, 1))
  const title = view === 'week' ? `Week of ${start.toLocaleDateString('en-AU', { day: 'numeric', month: 'long' })}` : start.toLocaleDateString('en-AU', { month: 'long', year: 'numeric' })

  return (
    <div>
      <MiniHeader id="calendar" />
      <div className="mb-4 flex flex-wrap items-center gap-3">
        <Button variant="ghost" size="sm" onClick={() => step(-1)} aria-label="Back"><ChevronLeft className="h-4 w-4" /></Button>
        <h3 className="min-w-[200px] text-[17px] font-semibold">{title}</h3>
        <Button variant="ghost" size="sm" onClick={() => step(1)} aria-label="Next"><ChevronRight className="h-4 w-4" /></Button>
        <Button variant="ghost" size="sm" onClick={() => setStart(view === 'week' ? mondayOf() : new Date())}>Today</Button>
        <span className="flex-1" />
        <PinStat id="calendar.week" />
        <Segmented id="cal-view" value={view} onChange={(v) => { setView(v); setStart(v === 'week' ? mondayOf() : new Date()) }} options={[{ value: 'week', label: 'Week' }, { value: 'month', label: 'Month' }]} />
        <Button variant="secondary" onClick={() => nav('/tools/marketing/approve?tab=write')}><Plus className="h-4 w-4" />Add a post</Button>
        {view === 'week' && <Button variant="accent" onClick={() => { const n = ensureWeek(c, start, s.planned.includes(ymd(start))); toast.success(n ? `Planned ${n} posts` : 'Already planned') }}><Sparkles className="h-4 w-4" />Plan this week for me</Button>}
      </div>
      <div className={cn('grid grid-cols-7 gap-2', view === 'month' && 'gap-1.5')}>
        {view === 'month' && ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'].map((d) => <p key={d} className="px-1 text-[12px] font-semibold text-muted">{d}</p>)}
        {days.map((d) => {
          const posts = live.filter((p) => new Date(p.when).toDateString() === d.toDateString())
          const tasks = s.tasks.filter((t) => t.date === ymd(d))
          const evs = evOn(d)
          const today = d.toDateString() === new Date().toDateString()
          const other = view === 'month' && d.getMonth() !== start.getMonth()
          return (
            <div key={d.toISOString()} className={cn('rounded-xl border p-2', view === 'week' ? 'min-h-[260px]' : 'min-h-[96px]', today ? 'border-accent/60 bg-accent/5' : 'border-line bg-surface', other && 'opacity-40')}>
              <p className="text-[12px] font-semibold text-muted">{view === 'week' ? d.toLocaleDateString('en-AU', { weekday: 'short', day: 'numeric', month: 'short' }) : d.getDate()}</p>
              {evs.slice(0, view === 'week' ? 3 : 1).map((e) => <p key={e.id + e.name} className={cn('mt-1 truncate rounded-md px-1.5 py-0.5 text-[11px] font-medium', e.quiet ? 'bg-bad/10 text-bad' : 'bg-accent/10 text-accent')} title={e.name}>{e.name}{e.quiet ? ' · no posts' : ''}</p>)}
              <div className="mt-1.5 space-y-1.5">
                {posts.map((p) => view === 'week' ? (
                  <button key={p.id} onClick={() => nav('/tools/marketing/approve')} className="block w-full rounded-lg bg-subtle p-2 text-left hover:bg-line">
                    <p className="text-[11px] font-semibold text-muted">{new Date(p.when).toLocaleTimeString('en-AU', { hour: 'numeric', minute: '2-digit' })} · {p.networks.map((n) => NETWORK_NAME[n].split(' ')[0]).join(', ')}</p>
                    <p className="line-clamp-3 text-[12px] leading-snug">{p.text}</p>
                    <p className={cn('mt-0.5 text-[10.5px] font-semibold', p.status === 'posted' ? 'text-good' : p.status === 'waiting' ? 'text-amber-600' : p.status === 'failed' ? 'text-bad' : 'text-muted')}>{PILLAR_NAME[p.pillar]} · {{ waiting: 'needs OK', approved: 'approved', posted: 'posted', failed: 'didn’t go out', draft: 'draft', skipped: '' }[p.status]}</p>
                  </button>
                ) : <p key={p.id} className="truncate rounded bg-subtle px-1 text-[10.5px]">{PILLAR_NAME[p.pillar]}</p>)}
                {tasks.map((t) => (
                  <label key={t.id} className={cn('flex items-start gap-1.5 rounded-lg bg-subtle p-1.5 text-[11.5px]', t.done && 'opacity-60')}>
                    <input type="checkbox" checked={t.done} onChange={(e) => s.updateTask(t.id, { done: e.target.checked })} className="mt-0.5" />
                    <span className={cn(t.done && 'line-through')}>{t.title}</span>
                  </label>
                ))}
              </div>
            </div>
          )
        })}
      </div>
      <div className="mt-4 grid grid-cols-[minmax(0,1fr)_minmax(0,1fr)] gap-5">
        <div className="card flex items-center gap-2 p-4">
          <input value={newTask} onChange={(e) => setNewTask(e.target.value)} placeholder="Add a task for today, e.g. Take photos of the new job" className="h-10 flex-1 rounded-xl border border-line bg-surface px-3 text-[14px]" />
          <Button variant="secondary" disabled={!newTask.trim()} onClick={() => { s.addTasks([{ id: newId(), date: ymd(new Date()), kind: 'other', title: newTask.trim(), done: false, from: 'calendar' }]); setNewTask('') }}>Add</Button>
        </div>
        <ManagerList mini="calendar" notes={checkCalendar(s.posts, s.tasks, c)} />
      </div>
    </div>
  )
}
