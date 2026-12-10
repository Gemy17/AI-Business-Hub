import { useStore } from '@/lib/store'
import { api, backendReady, useSupport, type Conversation } from './api'
import { syncProfileNow } from './syncProfile'

/*
 * While the hub is open, checks every 30 seconds for chats that need a person
 * and posts one notification per chat to the main dashboard.
 */
let started = false
export function startSupportNotifier() {
  if (started || !backendReady) return
  started = true
  const check = async () => {
    const { secret, notified } = useSupport.getState()
    const subscribed = useStore.getState().subscriptions.some((s) => s.toolId === 'support')
    if (!secret || !subscribed) return
    syncProfileNow()
    try {
      const { conversations } = await api<{ conversations: Conversation[] }>('owner.conversations', { filter: 'team' })
      const fresh = conversations.filter((c) => c.status === 'waiting' && !notified.includes(c.id))
      for (const c of fresh) {
        useStore.getState().notify({
          toolId: 'support',
          kind: 'action',
          title: 'A customer needs a person',
          body: c.first_question ? `“${c.first_question.slice(0, 140)}”` : 'The AI passed a chat to your team.',
          link: `/tools/support/team?chat=${c.id}`,
        })
      }
      // Someone was rude, abusive or asked for something harmful.
      const { conversations: flagged } = await api<{ conversations: Conversation[] }>('owner.conversations', { filter: 'flagged' })
      const newFlags = flagged.filter((c) => !c.flag_seen && !notified.includes('flag:' + c.id))
      for (const c of newFlags) {
        const who = c.visitor_name || (c.visitor_id.startsWith('u_') ? `User ${c.visitor_id.slice(2)}` : 'A website visitor')
        useStore.getState().notify({
          toolId: 'support',
          kind: 'action',
          title: 'Chat flagged by Support AI',
          body: `${who}: ${c.flag_reason || 'rude or harmful message'}`,
          link: `/tools/support/team?list=flagged&chat=${c.id}`,
        })
      }
      const ids = [...fresh.map((c) => c.id), ...newFlags.map((c) => 'flag:' + c.id)]
      if (ids.length) useSupport.getState().set({ notified: [...notified, ...ids].slice(-500) })
    } catch { /* offline: try again next time */ }
  }
  setTimeout(check, 4000)
  setInterval(check, 30000)
}
