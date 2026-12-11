// Tutorial AI backend: one Supabase Edge Function for the tutorial script on
// the business's website and for the owner's Tutorial AI screens in the Hub.
// Deploy with "Verify JWT" OFF: the script on outside websites calls it with
// only the site's public key. Owner actions need the site's owner secret.
//
// AI is used ONLY while the owner builds a tutorial (owner.analyze and
// owner.generate, a fraction of a cent each with Haiku). Showing tutorials
// to users never calls the AI.
import { createClient } from 'npm:@supabase/supabase-js@2'
import Anthropic from 'npm:@anthropic-ai/sdk'

function serverKey() {
  const legacy = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')
  if (legacy) return legacy
  try { const keys = JSON.parse(Deno.env.get('SUPABASE_SECRET_KEYS') ?? '{}'); return keys.default ?? Object.values(keys)[0] } catch { return '' }
}
const db = createClient(Deno.env.get('SUPABASE_URL')!, serverKey() as string, { auth: { persistSession: false } })
// Haiku: the low-cost model. Only used while building a tutorial.
const MODEL = 'claude-haiku-5-5'
// The current script version (see VERSION in widget/tutorial-ai.js). Older cached copies reload themselves.
const SCRIPT_VERSION = 1
const MAX_INPUT = 180_000 // characters of website info sent to the AI per call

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
const publicSite = (s: Site) => ({ id: s.id, public_key: s.public_key, business_name: s.business_name, site_url: s.site_url, style: s.style ?? {}, created_at: s.created_at, has_ai: !!Deno.env.get('ANTHROPIC_API_KEY') })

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

// ---------- AI (only while building) ----------

function client() {
  const key = Deno.env.get('ANTHROPIC_API_KEY')
  if (!key) fail(503, 'The AI isn’t switched on yet.')
  return new Anthropic({ apiKey: key })
}
async function askJson(system: string, user: string, schema: Record<string, unknown>, maxTokens = 8000) {
  const res: any = await client().messages.create({
    model: MODEL,
    max_tokens: maxTokens,
    output_config: { effort: 'low', format: { type: 'json_schema', schema } },
    system,
    messages: [{ role: 'user', content: user.slice(0, MAX_INPUT) }],
  } as any)
  if (res.stop_reason === 'refusal') fail(422, 'The AI couldn’t write this one. Try again or change your note.')
  const text = (res.content ?? []).filter((b: any) => b.type === 'text').map((b: any) => b.text).join('').trim()
  try { return JSON.parse(text) } catch { return fail(502, 'The AI had a problem. Please try again.') }
}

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

const ANALYZE_SCHEMA = {
  type: 'object',
  properties: {
    summary: { type: 'string' },
    has_login: { type: 'boolean' },
    user_types: { type: 'array', items: { type: 'object', properties: { name: { type: 'string' }, description: { type: 'string' }, start_path: { type: 'string' } }, required: ['name', 'description', 'start_path'], additionalProperties: false } },
    pages: { type: 'array', items: { type: 'object', properties: { path: { type: 'string' }, title: { type: 'string' }, user_type: { type: 'string' }, why: { type: 'string' } }, required: ['path', 'title', 'user_type', 'why'], additionalProperties: false } },
  },
  required: ['summary', 'has_login', 'user_types', 'pages'],
  additionalProperties: false,
}

const GENERATE_SCHEMA = {
  type: 'object',
  properties: {
    steps: {
      type: 'array',
      items: {
        type: 'object',
        properties: {
          path: { type: 'string' },
          ref: { type: 'string' },
          target_text: { type: 'string' },
          title: { type: 'string' },
          text: { type: 'string' },
          action: { type: 'string', enum: ['next', 'click'] },
        },
        required: ['path', 'ref', 'target_text', 'title', 'text', 'action'],
        additionalProperties: false,
      },
    },
  },
  required: ['steps'],
  additionalProperties: false,
}

function sourceBlock(body: any, knowledge: string) {
  const parts: string[] = []
  if (body.site_url) parts.push(`Website: ${clean(body.site_url, 300)}`)
  if (knowledge) parts.push(`<known_info source="what our other tools already know about this business">${knowledge}</known_info>`)
  else if (body.hub_info) parts.push(`<known_info source="the business profile and website pages the Hub read">${clean(body.hub_info, 40_000)}</known_info>`)
  const files = clean(body.files, 70_000)
  if (files) parts.push(`<site_files note="summary of the site's own source files: routes and the words on screen">\n${files}\n</site_files>`)
  const prompt = clean(body.prompt, 3000)
  if (prompt) parts.push(`<owner_note>${prompt}</owner_note>`)
  return parts.join('\n\n')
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

    case 'owner.analyze': {
      const knowledge = await supportKnowledge(body.support_secret)
      const pages = Array.isArray(body.pages) ? body.pages.slice(0, 40) : []
      const pageText = pages.map((p: any) => `### ${clean(p.path, 300)} (${clean(p.title, 120)})${p.user_type ? ` [seen when signed in as ${clean(p.user_type, 60)}]` : ''}\nButtons and links: ${(Array.isArray(p.labels) ? p.labels : []).slice(0, 60).map((l: unknown) => clean(l, 60)).join(' | ')}\n${clean(p.text, 1500)}`).join('\n\n')
      const out = await askJson(
        `You help a business owner set up step-by-step tutorials (a guided tour with a dimmed screen and a highlight on each button) for the people who use their website or web app. Read what we know about the site and answer as JSON.
- summary: one plain sentence saying what the site is for.
- has_login: true if people sign in or make an account.
- user_types: the different kinds of signed-in users that see different pages or menus (for example "Juniors", "Parents", "Posters", or "Customers" and "Staff"). Use the site's own words, plural. Leave out admins and staff-only areas unless the owner's note asks for them. If everyone sees the same thing, return one type named "Everyone". start_path is the page each type lands on after signing in (a path like /junior/home), or "" if unknown.
- pages: the pages a new user of each type most needs to learn, in a sensible order, up to 8 per type. Use paths that appear in the info. user_type is one of your user_types names. why: a few words.
Only use what's in the info. Don't invent pages.`,
        `${sourceBlock(body, knowledge)}\n\n<pages_we_read>\n${pageText || '(none)'}\n</pages_we_read>`,
        ANALYZE_SCHEMA, 4000,
      )
      return { ...out, known: !!knowledge }
    }

    case 'owner.generate': {
      const knowledge = await supportKnowledge(body.support_secret)
      const type = clean(body.user_type, 60)
      const pages = Array.isArray(body.pages) ? body.pages.slice(0, 20) : []
      const pageText = pages.map((p: any) => {
        const els = (Array.isArray(p.elements) ? p.elements : []).slice(0, 90).map((e: any) => `  ${clean(e.ref, 12)}: ${clean(e.tag, 12)} "${clean(e.text, 70)}"${e.where ? ` (${clean(e.where, 30)})` : ''}`).join('\n')
        return `### Page ${clean(p.path, 300)} (${clean(p.title, 120)})${p.scanned ? '' : ' (not read directly: use target_text)'}\n${els ? `Things on this page you can point at:\n${els}` : ''}\n${clean(p.text, 1200)}`
      }).join('\n\n')
      const when = body.start_when === 'first_visit' ? 'the first time someone visits' : body.start_when === 'manual' ? 'when the person asks for it' : 'the first time someone signs in'
      const out = await askJson(
        `You write short, friendly step-by-step tutorials for a website or web app. The tutorial shows a dimmed screen with a highlight circle on one thing at a time, and a little character says what to do. It starts ${when}. Write it for: ${type && type !== 'Everyone' ? type : 'every user'}.

Rules:
- 5 to 14 steps. Go through the chosen pages in order, showing the most useful things on each.
- Step 1 welcomes them (no target). The last step says they're all set and where to get help (no target).
- Each step points at ONE thing. Use its ref from the list (e.g. "e12"). If the page wasn't read directly, leave ref empty and put the exact words on that button or menu item in target_text (from the info), e.g. "Jobs". For a step with no target, leave both empty.
- To move to the next page, the step before must point at the menu item or link that goes there, with action "click" and text like "Tap Jobs to see jobs near you." Otherwise use action "next".
- path is the page the step shows on, exactly as given (keep :id style parts).
- title: 2 to 5 words. text: one or two short sentences, max 30 words, plain Australian English, warm and simple, talking to the user as "you". Say what the thing does and why it helps.
- Only describe what's in the info. Never invent features, prices or rules.`,
        `${sourceBlock(body, knowledge)}\n\n<chosen_pages>\n${pageText || '(none)'}\n</chosen_pages>`,
        GENERATE_SCHEMA, 6000,
      )
      return out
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
