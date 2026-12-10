import { useEffect } from 'react'
import { businessKnowledge, useStore } from '@/lib/store'
import { api, useSupport, type KnowledgeItem } from './api'

/*
 * Keeps one knowledge item, "Your business profile and website", in step with
 * the shared business record (profile, owner's notes, scanned website pages),
 * so a new business never has to paste its site in by hand.
 * Runs when Support AI opens and every 30 seconds from the notifier; it only
 * sends anything when the profile text has changed.
 */
const TITLE = 'Your business profile and website (from the hub)'
let running = false

export async function syncProfileNow() {
  const { secret, profileKnowledgeId, profileSynced, set } = useSupport.getState()
  const business = useStore.getState().business
  if (!secret || !business || running) return
  const text = businessKnowledge(business)
  if (text.trim().length < 40) return
  const stamp = text.length + ':' + hash(text)
  if (profileSynced === stamp) return
  running = true
  try {
    let id = profileKnowledgeId
    if (id) {
      const { items } = await api<{ items: KnowledgeItem[] }>('owner.knowledge')
      if (!items.some((k) => k.id === id)) id = undefined // the owner removed it: add it back fresh
    }
    if (id) await api('owner.knowledge_update', { id, title: TITLE, content: text })
    else {
      const r = await api<{ id: string }>('owner.knowledge_add', { kind: 'website', title: TITLE, source: business.website?.url ?? 'AI Business Hub profile', content: text })
      set({ profileKnowledgeId: r.id })
    }
    set({ profileSynced: stamp })
  } catch { /* try again next time */ } finally { running = false }
}

export function useSyncBusinessProfile() {
  const secret = useSupport((s) => s.secret)
  const business = useStore((s) => s.business)
  useEffect(() => { syncProfileNow() }, [secret, business])
}

function hash(s: string) {
  let h = 0
  for (let i = 0; i < s.length; i++) h = (Math.imul(31, h) + s.charCodeAt(i)) | 0
  return (h >>> 0).toString(36)
}
