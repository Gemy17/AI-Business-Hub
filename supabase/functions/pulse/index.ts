// Visitor Pulse AI backend: one Supabase Edge Function for the pop-up on the
// business's website and for the owner's Visitor Pulse screens in the Hub.
// Deploy with "Verify JWT" OFF: the pop-up on outside websites calls it with
// only the site's public key. Owner actions need the site's owner secret.
//
// No AI service is called here, ever. Suggestions and the Refining AI manager
// run as built-in code in the Hub, so Visitor Pulse uses zero AI credits.
import { createClient } from 'npm:@supabase/supabase-js@2'

function serverKey() {
  const legacy = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')
  if (legacy) return legacy
  try { const keys = JSON.parse(Deno.env.get('SUPABASE_SECRET_KEYS') ?? '{}'); return keys.default ?? Object.values(keys)[0] } catch { return '' }
}
const db = createClient(Deno.env.get('SUPABASE_URL')!, serverKey() as string, { auth: { persistSession: false } })
// The current pop-up script version (see VERSION in widget/visitor-pulse.js). Older cached copies reload themselves.
const SCRIPT_VERSION = 7

const cors = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
}
const json = (data: unknown, status = 200) => new Response(JSON.stringify(data), { status, headers: { ...cors, 'Content-Type': 'application/json' } })
class HttpError extends Error { constructor(public status: number, msg: string) { super(msg) } }
const fail = (status: number, msg: string): never => { throw new HttpError(status, msg) }
const clean = (s: unknown, max = 2000) => String(s ?? '').replace(/\u0000/g, '').trim().slice(0, max)
const colour = (c: unknown, d: string) => (/^#[\da-f]{6}$/i.test(String(c)) ? String(c) : d)

type Site = { id: string; public_key: string; owner_secret: string; business_name: string; site_url: string; config: any; style: any; live: boolean; site_host: string | null; site_seen_at: string | null; created_at: string }
const publicSite = (s: Site) => ({ id: s.id, public_key: s.public_key, business_name: s.business_name, site_url: s.site_url, config: s.config ?? {}, style: s.style ?? {}, live: s.live, site_host: s.site_host, site_seen_at: s.site_seen_at, created_at: s.created_at })

async function siteByKey(key: unknown): Promise<Site> {
  const { data } = await db.from('pulse_sites').select('*').eq('public_key', clean(key, 100)).maybeSingle()
  return data ?? fail(404, 'Unknown site')
}
async function siteBySecret(secret: unknown): Promise<Site> {
  const { data } = await db.from('pulse_sites').select('*').eq('owner_secret', clean(secret, 100)).maybeSingle()
  return data ?? fail(401, 'Not allowed')
}

// ---------- cleaning what the Hub saves ----------

function cleanConfig(c: any) {
  c = c && typeof c === 'object' ? c : {}
  const choices = (Array.isArray(c.choices) ? c.choices : []).slice(0, 8).map((x: any, i: number) => ({
    id: clean(x?.id, 40) || `c${i + 1}`,
    label: clean(x?.label, 60),
    sub: clean(x?.sub, 80),
    icon: clean(x?.icon, 20),
    action: x?.action === 'go' ? 'go' : 'say',
    url: clean(x?.url, 500),
    message: clean(x?.message, 400),
    button: clean(x?.button, 30),
    // Up to 3 short follow-up questions (e.g. "What type of home?") and whether to ask for their details.
    questions: (Array.isArray(x?.questions) ? x.questions : []).slice(0, 3).map((q: any, j: number) => ({
      id: clean(q?.id, 40) || `q${j + 1}`,
      label: clean(q?.label, 100),
      kind: q?.kind === 'text' ? 'text' : 'pick',
      options: (Array.isArray(q?.options) ? q.options : []).slice(0, 8).map((o: unknown) => clean(o, 40)).filter(Boolean),
      field: clean(q?.field, 60),
    })).filter((q: any) => q.label && (q.kind === 'text' || q.options.length >= 2)),
    lead: !!x?.lead,
  })).filter((x: any) => x.label)
  const f = c.features && typeof c.features === 'object' ? c.features : {}
  const w = c.when && typeof c.when === 'object' ? c.when : {}
  return {
    greeting: clean(c.greeting, 120),
    question: clean(c.question, 160),
    choices,
    other: c.other !== false,
    other_prompt: clean(c.other_prompt, 120),
    other_note: clean(c.other_note, 140),
    other_label: clean(c.other_label, 40),
    thanks: clean(c.thanks, 200),
    lead_note: clean(c.lead_note, 160),
    // Extras the owner can switch on or off in Settings.
    features: { questions: false, autofill: false, leads: false, handoff: f.handoff !== false },
    when: {
      delay: Math.max(0, Math.min(120, Number(w.delay) || 0)),
      pages: ['home', 'all', 'list'].includes(w.pages) ? w.pages : 'home',
      paths: (Array.isArray(w.paths) ? w.paths : []).slice(0, 30).map((p: unknown) => clean(p, 200)).filter(Boolean),
      how_often: ['once', 'every_visit', 'always'].includes(w.how_often) ? w.how_often : 'once',
    },
  }
}
function cleanStyle(st: any) {
  st = st && typeof st === 'object' ? st : {}
  const logo = typeof st.logo === 'string' && /^data:image\/(png|jpeg|webp|gif|svg\+xml);base64,/.test(st.logo) && st.logo.length < 400_000 ? st.logo : ''
  return {
    accent: colour(st.accent, '#FF6B1A'),
    accent_ink: colour(st.accent_ink, '#FFFFFF'),
    bg: colour(st.bg, '#FFFFFF'),
    ink: colour(st.ink, '#111111'),
    muted: colour(st.muted, '#666666'),
    button: colour(st.button, '#F4F4F2'),
    button_ink: colour(st.button_ink, '#111111'),
    font: clean(st.font, 80),
    head_font: clean(st.head_font, 80),
    radius: Math.max(0, Math.min(28, Number(st.radius) || 0)),
    position: 'center',
    logo,
    logo_bg: /^#[\da-f]{6}$/i.test(st.logo_bg) ? st.logo_bg : '',
  }
}
const hostOf = (u: string) => { try { return new URL(u).hostname.replace(/^www\./, '') } catch { return '' } }
const pathOf = (u: unknown) => { try { return new URL(String(u)).pathname.slice(0, 200) } catch { return clean(u, 200) } }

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

// ---------- results ----------

async function stats(s: Site, days: number) {
  const since = new Date(Date.now() - days * 864e5).toISOString()
  const rows: any[] = []
  for (let from = 0; from < 100_000; from += 1000) {
    const { data } = await db.from('pulse_events').select('kind, choice_id, choice_label, other_text, page_path, visitor_id, created_at, data').eq('site_id', s.id).gte('created_at', since).order('created_at', { ascending: false }).range(from, from + 999)
    rows.push(...(data ?? []))
    if (!data || data.length < 1000) break
  }
  const shown = rows.filter((r) => r.kind === 'shown')
  const answered = rows.filter((r) => r.kind === 'answered')
  const closed = rows.filter((r) => r.kind === 'closed')
  const uniq = (list: any[]) => new Set(list.map((r) => r.visitor_id)).size
  const byChoice: Record<string, { id: string; label: string; count: number }> = {}
  for (const r of answered) {
    const id = r.choice_id || 'other'
    byChoice[id] ??= { id, label: r.choice_label || 'Other', count: 0 }
    byChoice[id].count++
  }
  const pages: Record<string, number> = {}
  for (const r of answered) if (r.page_path) pages[r.page_path] = (pages[r.page_path] ?? 0) + 1
  const dayMap: Record<string, { date: string; shown: number; answered: number }> = {}
  for (let i = days - 1; i >= 0; i--) { const d = new Date(Date.now() - i * 864e5).toISOString().slice(0, 10); dayMap[d] = { date: d, shown: 0, answered: 0 } }
  for (const r of rows) { const d = dayMap[String(r.created_at).slice(0, 10)]; if (d) { if (r.kind === 'shown') d.shown++; if (r.kind === 'answered') d.answered++ } }
  // What happened after each choice: went to the page, arrived, took the next step there, left details.
  const steps: Record<string, { picked: number; went: number; acted: number; leads: number }> = {}
  const step = (id: string) => (steps[id] ??= { picked: 0, went: 0, acted: 0, leads: 0 })
  const once = (kind: string) => { const seen = new Set<string>(); return rows.filter((r) => r.kind === kind && !seen.has(r.visitor_id + '|' + r.choice_id) && seen.add(r.visitor_id + '|' + r.choice_id)) }
  for (const r of answered) step(r.choice_id || 'other').picked++
  for (const r of once('went')) step(r.choice_id || 'other').went++
  for (const r of once('acted')) step(r.choice_id || 'other').acted++
  const leadRows = rows.filter((r) => r.kind === 'lead')
  for (const r of leadRows) step(r.choice_id || 'other').leads++
  const answers: Record<string, Record<string, Record<string, number>>> = {}
  for (const r of rows.filter((x) => x.kind === 'details' && x.data?.answers)) {
    const byQ = (answers[r.choice_id || 'other'] ??= {})
    for (const [q, v] of Object.entries(r.data.answers as Record<string, string>)) { const m = (byQ[q] ??= {}); const k = String(v).slice(0, 60); m[k] = (m[k] ?? 0) + 1 }
  }
  const { count: total } = await db.from('pulse_events').select('id', { count: 'exact', head: true }).eq('site_id', s.id).eq('kind', 'answered')
  return {
    days,
    shown: shown.length,
    shown_people: uniq(shown),
    answered: answered.length,
    closed: closed.length,
    all_time_answered: total ?? 0,
    choices: Object.values(byChoice).sort((a, b) => b.count - a.count),
    others: answered.filter((r) => r.other_text).slice(0, 300).map((r) => ({ text: r.other_text, page: r.page_path, at: r.created_at })),
    pages: Object.entries(pages).sort((a, b) => b[1] - a[1]).slice(0, 10).map(([path, count]) => ({ path, count })),
    series: Object.values(dayMap),
    steps,
    answers,
    leads: leadRows.slice(0, 200).map((r) => ({ choice: r.choice_label || 'Other', name: r.data?.name ?? '', contact: r.data?.contact ?? '', answers: r.data?.answers ?? {}, page: r.page_path, at: r.created_at })),
  }
}

// ---------- handler ----------

async function handle(body: any) {
  const a = String(body.action ?? '')

  // The pop-up on the business's website (public, no AI)
  if (a === 'widget.config') {
    const s = await siteByKey(body.key)
    const host = hostOf(clean(body.page_url, 500))
    // Remember where the pop-up runs, at most every 10 minutes (not for the Hub's own preview).
    if (!body.preview && host && (!s.site_seen_at || Date.now() - +new Date(s.site_seen_at) > 10 * 60_000 || s.site_host !== host)) {
      await db.from('pulse_sites').update({ site_host: host, site_seen_at: new Date().toISOString() }).eq('id', s.id)
    }
    return { script_version: SCRIPT_VERSION, live: s.live, business_name: s.business_name, config: s.config ?? {}, style: s.style ?? {} }
  }
  if (a === 'widget.event') {
    if (body.preview) return { ok: true }
    const s = await siteByKey(body.key)
    const kind = ['shown', 'answered', 'closed', 'details', 'went', 'arrived', 'acted', 'lead', 'handoff'].includes(body.kind) ? body.kind : fail(400, 'Unknown event')
    const visitor = clean(body.visitor_id, 120) || 'anon'
    // One of each per visitor every 10 minutes, so a reloading page can't fill the results.
    let q = db.from('pulse_events').select('id', { count: 'exact', head: true }).eq('site_id', s.id).eq('visitor_id', visitor).eq('kind', kind)
    if (kind !== 'answered' && kind !== 'shown' && kind !== 'closed') q = q.eq('choice_id', clean(body.choice_id, 40) || 'other')
    const { count } = await q.gte('created_at', new Date(Date.now() - 10 * 60_000).toISOString())
    if (count) return { ok: true, repeat: true }
    let choice_id: string | null = null, choice_label: string | null = null, other_text: string | null = null, data: any = null
    if (kind !== 'shown' && kind !== 'closed') {
      const id = clean(body.choice_id, 40)
      const c = (s.config?.choices ?? []).find((x: any) => x.id === id)
      if (c) { choice_id = c.id; choice_label = c.label } else { choice_id = 'other'; choice_label = 'Other'; other_text = clean(body.other, 300) || null }
      // Follow-up answers, keyed by the question's words.
      const qs = c?.questions ?? []
      const ans: Record<string, string> = {}
      for (const [k, v] of Object.entries(body.answers && typeof body.answers === 'object' ? body.answers : {}).slice(0, 5)) {
        const q = qs.find((x: any) => x.id === k); if (q && clean(v, 100)) ans[q.label] = clean(v, 100)
      }
      if (kind === 'lead') {
        const name = clean(body.name, 80), contact = clean(body.contact, 120)
        if (!contact) fail(400, 'Missing contact')
        data = { name, contact, answers: ans }
      } else if (Object.keys(ans).length) data = { answers: ans }
    }
    await db.from('pulse_events').insert({ site_id: s.id, kind, choice_id, choice_label, other_text, page_path: pathOf(body.page_url), visitor_id: visitor, data })
    return { ok: true }
  }

  // Set-up (called once by the Hub when a business starts Visitor Pulse)
  if (a === 'site.create') {
    const { data, error } = await db.from('pulse_sites').insert({ business_name: clean(body.business_name, 120), site_url: clean(body.site_url, 300), config: cleanConfig(body.config), style: cleanStyle(body.style) }).select().single()
    if (error) throw error
    return { owner_secret: data.owner_secret, site: publicSite(data) }
  }

  // Owner (needs the owner secret)
  const s = await siteBySecret(body.secret)
  switch (a) {
    case 'owner.site': return { site: publicSite(s) }
    // "Reset tool": removes this business's site and everything under it. Only the site that owns this secret.
    case 'owner.delete': {
      const { error } = await db.from('pulse_sites').delete().eq('id', s.id)
      if (error) throw error
      return { ok: true }
    }
    case 'owner.update': {
      const p = body.patch ?? {}
      const patch: Record<string, unknown> = { updated_at: new Date().toISOString() }
      if ('business_name' in p) patch.business_name = clean(p.business_name, 120)
      if ('site_url' in p) patch.site_url = clean(p.site_url, 300)
      if ('live' in p) patch.live = !!p.live
      if (p.config) patch.config = cleanConfig(p.config)
      if (p.style) patch.style = cleanStyle(p.style)
      const { data, error } = await db.from('pulse_sites').update(patch).eq('id', s.id).select().single()
      if (error) throw error
      return { site: publicSite(data) }
    }
    case 'owner.stats': return await stats(s, Math.max(1, Math.min(365, Number(body.days) || 30)))
    case 'owner.clear': {
      await db.from('pulse_events').delete().eq('site_id', s.id)
      return { ok: true }
    }
    case 'owner.leads': {
      // New "leave your details" answers since the Hub last looked, for its notifications.
      const since = new Date(Number(new Date(clean(body.since, 40))) || Date.now() - 7 * 864e5).toISOString()
      const { data } = await db.from('pulse_events').select('choice_label, data, created_at').eq('site_id', s.id).eq('kind', 'lead').gt('created_at', since).order('created_at').limit(50)
      return { leads: (data ?? []).map((r: any) => ({ choice: r.choice_label || 'Other', name: r.data?.name ?? '', contact: r.data?.contact ?? '', at: r.created_at })) }
    }
    case 'owner.known': return { text: await supportKnowledge(body.support_secret) }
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
