// Refining AI backend: the managers that check each AI tool's work before the owner sees it.
// Its own Edge Function (separate from "support" and "tutorial"), deployed with "Verify JWT" OFF.
// Owner actions need the tool's owner secret, the same one the Hub already holds.
//
// All checking happens for free in the Hub (src/tools/support/manager.ts). This function only:
//   - gives the Hub the business's knowledge to check against,
//   - saves the fixes the manager made (without approving anything: the owner still has the last word).
// It never calls an AI model: Gemy's rule is that the managers are completely free.
import { createClient } from 'npm:@supabase/supabase-js@2'

function serverKey() {
  const legacy = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')
  if (legacy) return legacy
  try { const keys = JSON.parse(Deno.env.get('SUPABASE_SECRET_KEYS') ?? '{}'); return keys.default ?? Object.values(keys)[0] } catch { return '' }
}
const db = createClient(Deno.env.get('SUPABASE_URL')!, serverKey() as string, { auth: { persistSession: false } })

const cors = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
}
const json = (data: unknown, status = 200) => new Response(JSON.stringify(data), { status, headers: { ...cors, 'Content-Type': 'application/json' } })
class HttpError extends Error { constructor(public status: number, msg: string) { super(msg) } }
const fail = (status: number, msg: string): never => { throw new HttpError(status, msg) }
const clean = (s: unknown, max = 2000) => String(s ?? '').replace(/\u0000/g, '').trim().slice(0, max)

type Bot = { id: string; business_name: string; tone: string; user_types: string; human_topics: string; instructions: string }
async function botBySecret(secret: unknown): Promise<Bot> {
  const { data } = await db.from('bots').select('id, business_name, tone, user_types, human_topics, instructions').eq('owner_secret', clean(secret, 100)).maybeSingle()
  return data ?? fail(401, 'Not allowed')
}
// Same sources the Q&A list is built from: the website and documents, not one-off team replies.
async function knowledge(botId: string) {
  const { data } = await db.from('knowledge').select('title, content, source').eq('bot_id', botId).order('created_at')
  return (data ?? []).filter((k) => k.source !== 'Team reply' && k.title !== 'Answered by the team').map((k) => ({ title: String(k.title ?? ''), content: String(k.content ?? '') }))
}

async function handle(body: any) {
  const action = String(body.action ?? '')
  if (!action.startsWith('support.')) fail(400, 'Unknown action')
  const b = await botBySecret(body.secret)
  switch (action) {
    case 'support.knowledge': {
      // Everything the free checks need, in one go.
      return { docs: await knowledge(b.id), tone: b.tone || 'simple', business_name: b.business_name, user_types: b.user_types ?? '' }
    }
    case 'support.apply': {
      // The manager's fixes. Fixed Q&As stay "to check" (never approved here). Removed ones are turned off, not
      // deleted, so nothing is lost.
      const changes = Array.isArray(body.changes) ? body.changes.slice(0, 1000) : []
      const now = new Date().toISOString()
      let fixed = 0, removed = 0, added = 0
      for (const c of changes) {
        const id = clean(c.id, 64)
        if (!id) continue
        if (c.remove) {
          const { error } = await db.from('answers').update({ status: 'rejected', updated_at: now }).eq('bot_id', b.id).eq('id', id).neq('status', 'approved')
          if (!error) removed++
          continue
        }
        const question = clean(c.question, 300), answer = clean(c.answer, 4000)
        if (!question || !answer) continue
        // reopen: an approved answer the manager had to correct goes back to "to check" for the owner to approve again.
        const q = db.from('answers').update(c.reopen ? { question, answer, status: 'draft', updated_at: now } : { question, answer, updated_at: now }).eq('bot_id', b.id).eq('id', id)
        const { error } = await (c.reopen ? q : q.neq('status', 'approved'))
        if (!error) fixed++
      }
      // New questions the manager found missing go in as "to check", like the rest of the starter list.
      const add = (Array.isArray(body.add) ? body.add.slice(0, 20) : [])
        .map((x: any) => ({ bot_id: b.id, question: clean(x.question, 300), answer: clean(x.answer, 4000), topic: 'Added by the manager', status: 'draft', source: 'starter' }))
        .filter((x: any) => x.question && x.answer)
      let ids: string[] = []
      if (add.length) { const { data, error } = await db.from('answers').insert(add).select('id'); if (error) throw error; added = add.length; ids = (data ?? []).map((x: any) => x.id) }
      return { fixed, removed, added, ids }
    }
  }
  fail(400, 'Unknown action')
}

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: cors })
  if (req.method !== 'POST') return json({ ok: true, service: 'refine' })
  try {
    const body = await req.json().catch(() => ({}))
    return json(await handle(body))
  } catch (e) {
    if (e instanceof HttpError) return json({ error: e.message }, e.status)
    console.error(e)
    return json({ error: 'Something went wrong. Please try again.' }, 500)
  }
})
