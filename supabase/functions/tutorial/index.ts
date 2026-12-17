// Tutorial AI backend: one Supabase Edge Function for the tutorial script on
// the business's website and for the owner's Tutorial AI screens in the Hub.
// Deploy with "Verify JWT" OFF: the script on outside websites calls it with
// only the site's public key. Owner actions need the site's owner secret.
//
// No AI service is called here, ever: Tutorial AI writes tutorials with its own
// built-in writer in the Hub, so it uses zero AI credits.
import { createClient } from 'npm:@supabase/supabase-js@2'

function serverKey() {
  const legacy = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')
  if (legacy) return legacy
  try { const keys = JSON.parse(Deno.env.get('SUPABASE_SECRET_KEYS') ?? '{}'); return keys.default ?? Object.values(keys)[0] } catch { return '' }
}
const db = createClient(Deno.env.get('SUPABASE_URL')!, serverKey() as string, { auth: { persistSession: false } })
// The current script version (see VERSION in widget/tutorial-ai.js). Older cached copies reload themselves.
const SCRIPT_VERSION = 9

const cors = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
}
const json = (data: unknown, status = 200) => new Response(JSON.stringify(data), { status, headers: { ...cors, 'Content-Type': 'application/json' } })
class HttpError extends Error { constructor(public status: number, msg: string) { super(msg) } }
const fail = (status: number, msg: string): never => { throw new HttpError(status, msg) }
const clean = (s: unknown, max = 2000) => String(s ?? '').replace(/\u0000/g, '').trim().slice(0, max)

type Site = { id: string; public_key: string; owner_secret: string; business_name: string; site_url: string; style: Record<string, unknown>; created_at: string }
type Tutorial = { id: string; site_id: string; name: string; user_type: string; start_when: string; start_path: string; steps: unknown[]; status: string; version: number; created_at: string; updated_at: string }
const publicSite = (s: Site) => ({ id: s.id, public_key: s.public_key, business_name: s.business_name, site_url: s.site_url, style: s.style ?? {}, created_at: s.created_at, has_ai: false })

async function siteByKey(key: unknown): Promise<Site> {
  const { data } = await db.from('tutorial_sites').select('*').eq('public_key', clean(key, 100)).maybeSingle()
  return data ?? fail(404, 'Unknown site')
}
async function siteBySecret(secret: unknown): Promise<Site> {
  const { data } = await db.from('tutorial_sites').select('*').eq('owner_secret', clean(secret, 100)).maybeSingle()
  return data ?? fail(401, 'Not allowed')
}

// ---------- steps ----------

type Step = { id: string; path: string; target: { selector?: string; text?: string; tag?: string } | null; title: string; text: string; action: 'next' | 'click' }
function cleanSteps(raw: unknown): Step[] {
  if (!Array.isArray(raw)) return []
  return raw.slice(0, 60).map((s: any, i) => {
    const t = s?.target && typeof s.target === 'object' ? { selector: clean(s.target.selector, 400) || undefined, text: clean(s.target.text, 120) || undefined, tag: clean(s.target.tag, 20) || undefined } : null
    return {
      id: clean(s?.id, 40) || `s${Date.now().toString(36)}${i}`,
      path: clean(s?.path, 300),
      target: t && (t.selector || t.text) ? t : null,
      title: clean(s?.title, 120),
      text: clean(s?.text, 600),
      action: s?.action === 'click' ? 'click' : 'next',
    }
  }).filter((s) => s.title || s.text)
}
const START = ['first_login', 'first_visit', 'manual']

// Support AI's knowledge about this business, when the owner also uses Support AI.
async function supportKnowledge(secret: unknown) {
  const s = clean(secret, 100)
  if (!s) return ''
  const { data: bot } = await db.from('bots').select('id').eq('owner_secret', s).maybeSingle()
  if (!bot) return ''
  const { data } = await db.from('knowledge').select('title, content').eq('bot_id', bot.id).order('created_at')
  let text = ''
  for (const k of data ?? []) {
    const part = `\n\n## ${k.title}\n${k.content}`
    if (text.length + part.length > 60_000) break
    text += part
  }
  return text
}

// ---------- handler ----------

async function handle(body: any) {
  const a = String(body.action ?? '')

  // Tutorial script on the business's website (public, no AI)
  if (a === 'widget.config') {
    const s = await siteByKey(body.key)
    const { data } = await db.from('tutorials').select('id, name, user_type, start_when, start_path, steps, version').eq('site_id', s.id).eq('status', 'live').order('created_at')
    const user = clean(body.user_id, 120)
    let done: { tutorial_id: string; status: string; version: number }[] = []
    if (user && data?.length) {
      const { data: p } = await db.from('tutorial_progress').select('tutorial_id, status, version').eq('site_id', s.id).eq('user_id', user).in('status', ['finished', 'skipped'])
      done = p ?? []
    }
    const style = { ...(s.style ?? {}) }
    return {
      script_version: SCRIPT_VERSION,
      style,
      tutorials: (data ?? []).map((t) => ({ ...t, done: done.some((d) => d.tutorial_id === t.id && d.version >= t.version) })),
    }
  }
  if (a === 'widget.progress') {
    const s = await siteByKey(body.key)
    const user = clean(body.user_id, 120) || fail(400, 'Missing user')
    const tid = clean(body.tutorial_id, 64)
    const { data: t } = await db.from('tutorials').select('id, version').eq('id', tid).eq('site_id', s.id).maybeSingle()
    if (!t) fail(404, 'Unknown tutorial')
    const status = ['started', 'finished', 'skipped'].includes(body.status) ? body.status : 'started'
    await db.from('tutorial_progress').upsert({ site_id: s.id, tutorial_id: t!.id, user_id: user, status, step: Math.max(0, Math.min(999, Number(body.step) || 0)), version: t!.version, updated_at: new Date().toISOString() }, { onConflict: 'tutorial_id,user_id' })
    return { ok: true }
  }

  // Set-up (called once by the Hub when a business starts Tutorial AI)
  if (a === 'site.create') {
    const { data, error } = await db.from('tutorial_sites').insert({ business_name: clean(body.business_name, 120), site_url: clean(body.site_url, 300), style: body.style && typeof body.style === 'object' ? body.style : {} }).select().single()
    if (error) throw error
    return { owner_secret: data.owner_secret, site: publicSite(data) }
  }

  // Owner (needs the owner secret)
  const s = await siteBySecret(body.secret)
  switch (a) {
    case 'owner.site': return { site: publicSite(s) }
    // "Reset tool": removes this business's site and everything under it. Only the site that owns this secret.
    case 'owner.delete': {
      const { error } = await db.from('tutorial_sites').delete().eq('id', s.id)
      if (error) throw error
      return { ok: true }
    }
    case 'owner.update': {
      const p = body.patch ?? {}
      const patch: Record<string, unknown> = {}
      if ('business_name' in p) patch.business_name = clean(p.business_name, 120)
      if ('site_url' in p) patch.site_url = clean(p.site_url, 300)
      if (p.style && typeof p.style === 'object') {
        const st = p.style
        const character = typeof st.character === 'string' && /^data:image\/(png|jpeg|webp|gif);base64,/.test(st.character) && st.character.length < 400_000 ? st.character : ''
        patch.style = {
          character,
          character_name: clean(st.character_name, 40),
          accent: /^#[\da-f]{6}$/i.test(st.accent) ? st.accent : '#FF6B1A',
          theme: st.theme === 'dark' ? 'dark' : 'light',
          font: clean(st.font, 120),
          side: st.side === 'right' ? 'right' : 'left',
          dim: Math.max(0.3, Math.min(0.85, Number(st.dim) || 0.6)),
        }
      }
      const { data, error } = await db.from('tutorial_sites').update(patch).eq('id', s.id).select().single()
      if (error) throw error
      return { site: publicSite(data) }
    }
    case 'owner.tutorials': {
      const { data } = await db.from('tutorials').select('*').eq('site_id', s.id).order('created_at')
      const { data: prog } = await db.from('tutorial_progress').select('tutorial_id, status, updated_at').eq('site_id', s.id).limit(50_000)
      const week = Date.now() - 7 * 864e5
      const stats = (id: string) => {
        const p = (prog ?? []).filter((x) => x.tutorial_id === id)
        return { started: p.length, finished: p.filter((x) => x.status === 'finished').length, skipped: p.filter((x) => x.status === 'skipped').length, last_7d: p.filter((x) => +new Date(x.updated_at) > week).length }
      }
      return { tutorials: (data ?? []).map((t: Tutorial) => ({ ...t, stats: stats(t.id) })) }
    }
    case 'owner.save_tutorial': {
      const t = body.tutorial ?? {}
      const row: Record<string, unknown> = {
        name: clean(t.name, 80) || 'Tutorial',
        user_type: clean(t.user_type, 60),
        start_when: START.includes(t.start_when) ? t.start_when : 'first_login',
        start_path: clean(t.start_path, 300),
        steps: cleanSteps(t.steps),
        status: t.status === 'live' ? 'live' : 'draft',
        updated_at: new Date().toISOString(),
      }
      if (t.id) {
        const { data, error } = await db.from('tutorials').update(row).eq('id', clean(t.id, 64)).eq('site_id', s.id).select().single()
        if (error) throw error
        return { tutorial: data }
      }
      const { data, error } = await db.from('tutorials').insert({ ...row, site_id: s.id }).select().single()
      if (error) throw error
      return { tutorial: data }
    }
    case 'owner.delete_tutorial': {
      await db.from('tutorials').delete().eq('id', clean(body.id, 64)).eq('site_id', s.id)
      return { ok: true }
    }
    case 'owner.show_again': {
      // Everyone sees this tutorial once more, even people who finished or skipped it.
      const { data: t } = await db.from('tutorials').select('version').eq('id', clean(body.id, 64)).eq('site_id', s.id).maybeSingle()
      if (!t) fail(404, 'Tutorial not found')
      await db.from('tutorials').update({ version: t!.version + 1, updated_at: new Date().toISOString() }).eq('id', clean(body.id, 64))
      return { ok: true }
    }

    case 'owner.known': {
      // What Support AI already knows about this business (no AI involved).
      return { text: await supportKnowledge(body.support_secret) }
    }
  }
  fail(400, 'Unknown action')
}

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: cors })
  if (req.method !== 'POST') return json({ error: 'POST only' }, 405)
  try {
    const body = await req.json().catch(() => ({}))
    return json(await handle(body))
  } catch (e) {
    if (e instanceof HttpError) return json({ error: e.message }, e.status)
    console.error(e)
    return json({ error: 'Something went wrong. Please try again.' }, 500)
  }
})
