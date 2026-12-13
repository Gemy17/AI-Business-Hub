import { useStore } from '@/lib/store'
import { api, useVp } from './api'

/*
 * While the Hub is open, checks every minute for people who left their details in the pop-up
 * and posts one notification each to the main dashboard. No AI is used.
 */
let started = false
export function startPulseNotifier() {
  if (started) return
  started = true
  const check = async () => {
    const { secret, site, leadsSeen } = useVp.getState()
    const subscribed = useStore.getState().subscriptions.some((s) => s.toolId === 'pulse')
    if (!secret || !subscribed || !site?.config?.features?.leads) return
    // The first check only notes the time, so old details don't all arrive at once.
    if (!leadsSeen) { useVp.getState().set({ leadsSeen: new Date().toISOString() }); return }
    try {
      const { leads } = await api<{ leads: { choice: string; name: string; contact: string; at: string }[] }>('owner.leads', { since: leadsSeen })
      for (const l of leads) {
        useStore.getState().notify({
          toolId: 'pulse',
          kind: 'action',
          title: `${l.name || 'Someone'} left their details`,
          body: `${l.choice} · ${l.contact}`,
          link: '/tools/pulse',
        })
      }
      if (leads.length) useVp.getState().set({ leadsSeen: leads[leads.length - 1]!.at })
    } catch { /* offline: try again next time */ }
  }
  setTimeout(check, 5000)
  setInterval(check, 60000)
}
