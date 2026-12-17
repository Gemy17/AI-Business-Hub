import { Link } from 'react-router-dom'
import type { WidgetProps } from '@/tools/types'
import { mondayOf } from './plan'
import { useMkt } from './store'
import { fmtWhen } from './ui'

export function ReadyWidget(_: WidgetProps) {
  const waiting = useMkt((s) => s.posts.filter((p) => p.status === 'waiting').length)
  return (
    <div>
      <p className="text-[34px] font-semibold leading-none tracking-[-0.03em] tabular-nums">{waiting}</p>
      <p className="mt-2.5 text-[13px] text-muted">{waiting ? <Link className="underline-offset-2 hover:underline" to="/tools/marketing/approve">post{waiting > 1 ? 's' : ''} ready to approve</Link> : 'Nothing waiting for you'}</p>
    </div>
  )
}

export function WeekWidget(_: WidgetProps) {
  const posts = useMkt((s) => s.posts)
  const start = mondayOf().getTime(), end = start + 7 * 86_400_000
  const week = posts.filter((p) => p.status !== 'skipped' && +new Date(p.when) >= start && +new Date(p.when) < end)
  const next = posts.filter((p) => p.status === 'approved' && +new Date(p.when) > Date.now()).sort((a, b) => a.when.localeCompare(b.when))[0]
  return (
    <div>
      <p className="text-[34px] font-semibold leading-none tracking-[-0.03em] tabular-nums">{week.length}</p>
      <p className="mt-2.5 text-[13px] text-muted">{week.length ? 'posts planned this week' : 'No posts planned yet'}{next ? ` · next ${fmtWhen(next.when)}` : ''}</p>
    </div>
  )
}
