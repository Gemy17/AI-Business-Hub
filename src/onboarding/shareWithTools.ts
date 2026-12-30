import { businessKnowledge } from '@/lib/store'
import { useAccess, type AccessType } from '@/lib/access'
import { api as supportApi, useSupport, type KnowledgeItem } from '@/tools/support/api'

/*
 * Glue between the shared sign-ins and the tools. No AI: only text.
 */

/** What we already know about the business as text, to help spot its types of users. */
export async function knownText() {
  const parts: string[] = []
  if (useSupport.getState().secret) {
    try {
      const { items } = await supportApi<{ items: KnowledgeItem[] }>('owner.knowledge')
      const pick = [...items].sort((a, b) => (a.kind === 'template' ? -1 : 0) - (b.kind === 'template' ? -1 : 0)).filter((k) => !k.title.startsWith(SIGNED_IN)).slice(0, 4)
      for (const k of pick) {
        try { const r = await supportApi<{ item: { content: string } }>('owner.knowledge_get', { id: k.id }); parts.push(r.item.content) } catch { /* fine without it */ }
      }
    } catch { /* fine without it */ }
  }
  parts.push(businessKnowledge())
  return parts.join('\n\n')
}

const SIGNED_IN = 'What signed-in users see: '

/** One user type's pages as plain text Support AI can answer from. */
function pagesText(t: AccessType, site: string) {
  const who = t.name === 'Everyone' ? 'signed-in user' : `signed-in ${t.name.replace(/ies$/, 'y').replace(/s$/, '')}`
  const lines = [`What a ${who} sees on ${site}.`, t.name !== 'Everyone' && t.description && `${t.name}: ${t.description}`].filter(Boolean) as string[]
  for (const p of t.pages) {
    lines.push('', `### ${p.title || p.path} (page ${p.path})`)
    const buttons = [...new Set(p.elements.filter((e) => e.tag !== 'heading' && e.text).map((e) => `${e.text}${e.where && e.where !== 'page' ? ` (${e.where})` : ''}`))].slice(0, 40)
    if (buttons.length) lines.push(`Buttons and links: ${buttons.join(', ')}`)
    if (p.text) lines.push(p.text.slice(0, 2500))
  }
  return lines.join('\n')
}

/** Gives Support AI what each type of user sees after signing in (adds or updates one knowledge item per type). */
export async function shareWithSupport() {
  if (!useSupport.getState().secret) return 0
  const a = useAccess.getState()
  const types = a.types.filter((t) => (t.signedIn || t.email) && t.pages.length) // email: a teammate signed this type in on their computer
  if (!types.length) return 0
  const { items } = await supportApi<{ items: KnowledgeItem[] }>('owner.knowledge')
  let n = 0
  for (const t of types) {
    const title = SIGNED_IN + (t.name === 'Everyone' ? 'Users' : t.name)
    const content = pagesText(t, a.siteUrl)
    const old = items.find((k) => k.title === title)
    if (old) await supportApi('owner.knowledge_update', { id: old.id, title, content })
    else await supportApi('owner.knowledge_add', { kind: 'website', title, source: a.siteUrl, content })
    n++
  }
  // Types the owner removed or renamed (no longer in the list at all): their old pages would only confuse the assistant.
  const keep = new Set(types.map((t) => SIGNED_IN + (t.name === 'Everyone' ? 'Users' : t.name)))
  for (const k of items) if (k.title.startsWith(SIGNED_IN) && !keep.has(k.title) && !a.types.some((t) => t.name !== 'Everyone' && SIGNED_IN + t.name === k.title)) await supportApi('owner.knowledge_delete', { id: k.id }).catch(() => {})
  return n
}
