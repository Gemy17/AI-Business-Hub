import type { WidgetProps } from '@/tools/types'
import { useStats, useVp } from './api'
import { Reasons } from './Dashboard'

const NotReady = () => <p className="text-[13.5px] text-muted">Open Visitor Pulse to set up your pop-up.</p>
const Loading = () => <div className="h-[58px] animate-pulse rounded-xl bg-subtle" />

export function AnsweredWidget(_: WidgetProps) {
  const secret = useVp((s) => s.secret)
  const { stats, error, days } = useStats()
  if (!secret) return <NotReady />
  if (!stats) return error ? <p className="text-[13.5px] text-muted">{error}</p> : <Loading />
  return (
    <div>
      <p className="text-[34px] font-semibold leading-none tracking-[-0.03em] tabular-nums">{stats.answered ? stats.answered.toLocaleString() : '—'}</p>
      <p className="mt-2.5 text-[13px] text-muted">{stats.answered ? `visitors told you why they came, last ${days} days` : 'Shows once visitors answer'}</p>
    </div>
  )
}

export function TopReasonWidget({ placement }: WidgetProps) {
  const secret = useVp((s) => s.secret)
  const { stats, error } = useStats()
  if (!secret) return <NotReady />
  if (!stats) return error ? <p className="text-[13.5px] text-muted">{error}</p> : <Loading />
  const top = stats.choices[0]
  if (placement === 'dashboard' && stats.answered) return <div className="-mt-4"><Reasons stats={stats} limit={3} /></div>
  return (
    <div>
      <p className="truncate text-[26px] font-semibold leading-tight tracking-[-0.02em]">{top ? top.label : '—'}</p>
      <p className="mt-2.5 text-[13px] text-muted">{top ? `${Math.round((top.count / stats.answered) * 100)}% of answers` : 'The most picked choice shows here'}</p>
    </div>
  )
}
