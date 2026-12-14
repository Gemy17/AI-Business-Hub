import { useEffect } from 'react'
import { businessKnowledge, useStore } from '@/lib/store'
import { useAccess } from '@/lib/access'
import { api, useSupport, type Bot, type KnowledgeItem } from './api'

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
  syncUserTypes()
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

// The kinds of users found in setup (e.g. Junior, Parent, Poster) let the assistant tell who it's talking to,
// from the page they're on, with no code for the business to add.
let typesSent = ''
function syncUserTypes() {
  // "Everyone" means the site has one kind of user: nothing to tell apart.
  const types = useAccess.getState().types.filter((t) => t.name && t.name !== 'Everyone' && !t.skipped).map((t) => t.name.replace(/ies$/, 'y').replace(/s$/, '')).join(', ')
  const bot = useSupport.getState().bot
  if (!types || !bot || bot.user_types || typesSent === types) return
  typesSent = types
  api<{ bot: Bot }>('owner.update', { patch: { user_types: types } }).then((r) => useSupport.getState().set({ bot: r.bot })).catch(() => { typesSent = '' })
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
