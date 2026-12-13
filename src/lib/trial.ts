// Each tool's own 14-day free trial, counted from the day the business started that tool.
// When it ends the tool keeps working, free, until payments are built.
import { useEffect, useState } from 'react'
import type { Subscription } from './store'
import { useStore } from './store'
import { getTool } from '@/tools/registry'

export const TRIAL_DAYS = 14
const DAY = 86_400_000

export function trialInfo(sub: Subscription, now = Date.now()) {
  const end = new Date(sub.trialEndsAt).getTime()
  const left = Math.max(0, Math.ceil((end - now) / DAY))
  const day = Math.min(TRIAL_DAYS, Math.max(1, TRIAL_DAYS - left + 1))
  return { left, day, ended: sub.status === 'trial' && now >= end }
}

/** "Free trial · 9 days left", "Free trial · last day", or "Free for now" once it's over. */
export function trialLabel(sub: Subscription, now = Date.now(), short = false) {
  if (sub.status !== 'trial') return 'Active'
  const { left, ended } = trialInfo(sub, now)
  if (ended) return 'Free for now'
  if (left <= 1) return short ? 'Trial · last day' : 'Free trial · last day'
  return short ? `Trial · ${left}d left` : `Free trial · ${left} days left`
}

/** The time now, updated every few minutes, so day counts move on while the Hub stays open. */
export function useNow(every = 5 * 60_000) {
  const [now, setNow] = useState(Date.now())
  useEffect(() => { const t = setInterval(() => setNow(Date.now()), every); return () => clearInterval(t) }, [every])
  return now
}

/** One notification with 3 days left, and one when a trial ends (the tool keeps working). */
export function useTrialReminders() {
  const now = useNow()
  useEffect(() => {
    const s = useStore.getState()
    for (const sub of s.subscriptions) {
      if (sub.status !== 'trial') continue
      const { left, ended } = trialInfo(sub, now)
      const name = getTool(sub.toolId)?.name ?? 'Your tool'
      const sent = sub.reminded ?? []
      const send = (k: string, title: string, body: string) => {
        if (sent.includes(k)) return
        s.markReminded(sub.toolId, k)
        s.notify({ toolId: sub.toolId, title, body, kind: 'info', link: `/tools/${sub.toolId}` })
      }
      if (ended) send('ended', `${name} trial is over`, 'You can keep using it for free for now. Nothing is charged.')
      else if (left <= 3) send('3days', `${name}: ${left === 1 ? 'last day' : `${left} days left`} of your free trial`, 'It keeps working after the trial, free for now.')
    }
  }, [now])
}
