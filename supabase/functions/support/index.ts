// Support AI backend: one Supabase Edge Function for the website chat bubble
// and for the owner's Support AI screens in the AI Business Hub app.
// Deploy with "Verify JWT" OFF: the chat bubble on outside websites calls it
// with only the bot's public key. Owner actions need the bot's owner secret.
import { createClient } from 'npm:@supabase/supabase-js@2'
import Anthropic from 'npm:@anthropic-ai/sdk'

// Newer projects give "secret" keys (SUPABASE_SECRET_KEYS, JSON); older ones the service role key.
function serverKey() {
  const legacy = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')
  if (legacy) return legacy
  try { const keys = JSON.parse(Deno.env.get('SUPABASE_SECRET_KEYS') ?? '{}'); return keys.default ?? Object.values(keys)[0] } catch { return '' }
}
const db = createClient(Deno.env.get('SUPABASE_URL')!, serverKey() as string, { auth: { persistSession: false } })
const MODEL = 'claude-opus-5-5'
const MAX_TEXT = 2000
const MAX_KNOWLEDGE_CHARS = 400_000

const cors = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
}
const json = (data: unknown, status = 200) => new Response(JSON.stringify(data), { status, headers: { ...cors, 'Content-Type': 'application/json' } })
class HttpError extends Error { constructor(public status: number, msg: string) { super(msg) } }
const fail = (status: number, msg: string): never => { throw new HttpError(status, msg) }
const clean = (s: unknown, max = MAX_TEXT) => String(s ?? '').replace(/\u0000/g, '').trim().slice(0, max)

type Bot = { id: string; public_key: string; owner_secret: string; business_name: string; bot_name: string; greeting: string; accent: string; ai_key: string | null; instructions: string; created_at: string }
const publicBot = (b: Bot) => ({ id: b.id, public_key: b.public_key, business_name: b.business_name, bot_name: b.bot_name, greeting: b.greeting, accent: b.accent, instructions: b.instructions, has_ai_key: !!(b.ai_key || Deno.env.get('ANTHROPIC_API_KEY')), created_at: b.created_at })

async function botByKey(key: unknown): Promise<Bot> {
  const { data } = await db.from('bots').select('*').eq('public_key', clean(key, 100)).maybeSingle()
  return data ?? fail(404, 'Unknown bot')
}
async function botBySecret(secret: unknown): Promise<Bot> {
  const { data } = await db.from('bots').select('*').eq('owner_secret', clean(secret, 100)).maybeSingle()
  return data ?? fail(401, 'Not allowed')
}
async function conversationFor(bot: Bot, id: unknown, visitorId?: unknown) {
  let q = db.from('conversations').select('*').eq('id', clean(id, 64)).eq('bot_id', bot.id)
  if (visitorId !== undefined) q = q.eq('visitor_id', clean(visitorId, 100))
  const { data } = await q.maybeSingle()
  return data ?? fail(404, 'Chat not found')
}
async function addMessage(conversationId: string, role: string, content: string) {
  const { data, error } = await db.from('messages').insert({ conversation_id: conversationId, role, content }).select().single()
  if (error) throw error
  return data
}
async function messagesAfter(conversationId: string, afterId = 0) {
  const { data } = await db.from('messages').select('id, role, content, created_at').eq('conversation_id', conversationId).gt('id', afterId).order('id')
  return data ?? []
}

// ---------- AI ----------

const HANDOFF_TEXT = 'Good question. I’m not sure about that one, so I’ve passed it to a team member. They’ll reply right here as soon as they can. If you need to go, leave your name and email below and they’ll get back to you.'

async function loadKnowledge(botId: string) {
  const { data } = await db.from('knowledge').select('title, content, kind').eq('bot_id', botId).order('created_at')
  let text = ''
  for (const k of data ?? []) {
    const part = `\n\n<source title="${(k.title || k.kind).replace(/"/g, "'")}">\n${k.content}\n</source>`
    if (text.length + part.length > MAX_KNOWLEDGE_CHARS) break
    text += part
  }
  return text
}

function systemPrompt(bot: Bot) {
  return `You are ${bot.bot_name}, the support assistant in the chat bubble on ${bot.business_name || 'this business'}'s website and app. You answer visitors' questions about ${bot.business_name || 'the business'} using ONLY the knowledge provided below.

How to answer:
- Be friendly, clear and short. Use plain Australian English.
- For "how do I..." questions, give numbered steps naming the exact buttons and pages, as written in the knowledge.
- Only state facts that are in the knowledge. Never guess prices, dates, policies, or anything about a person's own account, payment or job.
- If the knowledge doesn't answer the question, if the visitor asks for a person, or if it's about their own account, a payment problem, a complaint, a dispute or a safety concern, call the hand_to_team tool. Don't answer it yourself.
- If someone describes an emergency or immediate danger, tell them to call 000 first, then call hand_to_team.
- Plain text only: no markdown headings or tables. Simple numbered lists are fine.
${bot.instructions ? `\nExtra instructions from the business owner:\n${bot.instructions}\n` : ''}`
}

const handTool = {
  name: 'hand_to_team',
  description: 'Pass this chat to a human team member at the business. Use it whenever the knowledge does not answer the question, or the visitor needs a person.',
  input_schema: { type: 'object', properties: { reason: { type: 'string', description: 'One short line for the team: what the visitor needs.' } }, required: ['reason'], additionalProperties: false },
}

type Reply = { text: string; handoff: boolean; reason?: string }

async function askClaude(bot: Bot, history: { role: string; content: string }[]): Promise<Reply> {
  const apiKey = bot.ai_key || Deno.env.get('ANTHROPIC_API_KEY')
  if (!apiKey) return answerWithoutAI(bot, history)
  const knowledge = await loadKnowledge(bot.id)
  // Visitor and team messages become a simple user/assistant conversation.
  const msgs: { role: 'user' | 'assistant'; content: string }[] = []
  for (const m of history) {
    if (m.role === 'system') continue
    const role = m.role === 'visitor' ? 'user' : 'assistant'
    const text = m.role === 'team' ? `(Team member) ${m.content}` : m.content
    const last = msgs[msgs.length - 1]
    if (last && last.role === role) last.content += '\n\n' + text
    else msgs.push({ role, content: text })
  }
  while (msgs.length && msgs[0].role !== 'user') msgs.shift()
  if (!msgs.length) return { text: bot.greeting, handoff: false }

  const client = new Anthropic({ apiKey })
  const res: any = await client.beta.messages.create({
    model: MODEL,
    max_tokens: 1500,
    betas: ['server-side-fallback-2026-07-01'],
    fallbacks: 'default',
    output_config: { effort: 'low' },
    system: [
      { type: 'text', text: systemPrompt(bot) },
      { type: 'text', text: `<knowledge>${knowledge || '\n(No knowledge has been added yet.)\n'}</knowledge>`, cache_control: { type: 'ephemeral' } },
    ],
    tools: [handTool],
    tool_choice: { type: 'auto' },
    messages: msgs,
  } as any)

  if (res.stop_reason === 'refusal') return { text: HANDOFF_TEXT, handoff: true, reason: 'The AI could not answer this one.' }
  const text = (res.content ?? []).filter((b: any) => b.type === 'text').map((b: any) => b.text).join('\n').trim()
  const tool = (res.content ?? []).find((b: any) => b.type === 'tool_use' && b.name === 'hand_to_team')
  if (tool) return { text: HANDOFF_TEXT, handoff: true, reason: clean(tool.input?.reason, 300) }
  return { text: text || HANDOFF_TEXT, handoff: !text }
}

// With no AI key yet, answer only when a saved question clearly matches. Otherwise hand to the team.
const STOP = new Set('a an and are as at be can do does for from how i if in is it me my of on or the to what when where which who why will with you your'.split(' '))
const words = (s: string) => s.toLowerCase().replace(/[^a-z0-9$ ]/g, ' ').split(/\s+/).filter((w) => w.length > 2 && !STOP.has(w)).map((w) => w.replace(/(ing|ed|es|s)$/, ''))
async function answerWithoutAI(bot: Bot, history: { role: string; content: string }[]): Promise<Reply> {
  const question = [...history].reverse().find((m) => m.role === 'visitor')?.content ?? ''
  const knowledge = await loadKnowledge(bot.id)
  const pairs = [...knowledge.matchAll(/\*\*Q: ([^*]+)\*\*\s*\nA: ([\s\S]*?)(?=\n\n\*\*Q:|\n\n#|\n<\/source>|$)/g)].map((m) => ({ q: m[1], a: m[2].trim() }))
  const qw = new Set(words(question))
  let best = { score: 0, a: '' }
  for (const p of pairs) {
    const pw = words(p.q)
    if (!pw.length) continue
    const hit = pw.filter((w) => qw.has(w)).length
    const score = hit / Math.max(pw.length, qw.size)
    if (score > best.score) best = { score, a: p.a }
  }
  if (best.score > 0.5) return { text: best.a, handoff: false }
  return { text: HANDOFF_TEXT, handoff: true, reason: 'No matching answer saved yet.' }
}

// ---------- website text ----------

function htmlToText(html: string) {
  return html
    .replace(/<(script|style|noscript|svg)[\s\S]*?<\/\1>/gi, ' ')
    .replace(/<(br|\/p|\/div|\/li|\/h[1-6]|\/tr)>/gi, '\n')
    .replace(/<[^>]+>/g, ' ')
    .replace(/&nbsp;/g, ' ').replace(/&amp;/g, '&').replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&#39;|&rsquo;/g, "'").replace(/&quot;/g, '"')
    .replace(/[ \t]+/g, ' ').replace(/\n\s*\n+/g, '\n\n').trim()
}
async function readWebsite(start: string) {
  const url = new URL(start.startsWith('http') ? start : 'https://' + start)
  if (!/^https?:$/.test(url.protocol)) fail(400, 'Use a normal website address')
  const seen = new Set<string>(); const queue = [url.href]; const pages: string[] = []
  while (queue.length && pages.length < 12) {
    const href = queue.shift()!
    if (seen.has(href)) continue
    seen.add(href)
    try {
      const r = await fetch(href, { headers: { 'User-Agent': 'SupportAI-Reader/1.0' }, redirect: 'follow', signal: AbortSignal.timeout(10000) })
      if (!r.ok || !(r.headers.get('content-type') ?? '').includes('html')) continue
      const html = await r.text()
      const text = htmlToText(html)
      if (text.length > 80) pages.push(`Page: ${href}\n${text.slice(0, 30000)}`)
      for (const m of html.matchAll(/href="([^"#]+)"/g)) {
        try { const u = new URL(m[1], href); if (u.origin === url.origin && !/\.(png|jpe?g|gif|svg|pdf|zip|css|js|ico|webp)$/i.test(u.pathname)) queue.push(u.origin + u.pathname) } catch { /* skip */ }
      }
    } catch { /* skip page */ }
  }
  return pages.join('\n\n')
}

// ---------- actions ----------

async function handle(body: any) {
  const a = String(body.action ?? '')

  // Chat bubble (public)
  if (a === 'widget.config') {
    const b = await botByKey(body.key)
    return { bot_name: b.bot_name, greeting: b.greeting, accent: b.accent, business_name: b.business_name }
  }
  if (a === 'widget.send') {
    const b = await botByKey(body.key)
    const visitor = clean(body.visitor_id, 100) || fail(400, 'Missing visitor')
    const text = clean(body.text) || fail(400, 'Empty message')
    let conv: any
    if (body.conversation_id) conv = await conversationFor(b, body.conversation_id, visitor)
    else {
      const { data, error } = await db.from('conversations').insert({ bot_id: b.id, visitor_id: visitor, page_url: clean(body.page_url, 500) || null }).select().single()
      if (error) throw error
      conv = data
      await addMessage(conv.id, 'ai', b.greeting)
    }
    const { count } = await db.from('messages').select('id', { count: 'exact', head: true }).eq('conversation_id', conv.id).eq('role', 'visitor')
    if ((count ?? 0) >= 60) fail(429, 'This chat is very long. Please start a new one.')
    const after = Number(body.after_id ?? 0)
    await addMessage(conv.id, 'visitor', text)
    const now = new Date().toISOString()
    if (conv.status === 'ai' || conv.status === 'closed') {
      const { data: hist } = await db.from('messages').select('role, content').eq('conversation_id', conv.id).order('id', { ascending: false }).limit(30)
      let reply: Reply
      try { reply = await askClaude(b, (hist ?? []).reverse()) } catch (e) { console.error('AI error', e); reply = { text: HANDOFF_TEXT, handoff: true, reason: 'The AI had a problem answering.' } }
      await addMessage(conv.id, 'ai', reply.text)
      if (reply.handoff) {
        await addMessage(conv.id, 'system', `Passed to the team: ${reply.reason ?? 'needs a person'}`)
        await db.from('conversations').update({ status: 'waiting', needed_human: true, handoff_at: now, last_message_at: now, seen_by_owner: false }).eq('id', conv.id)
      } else {
        await db.from('conversations').update({ status: 'ai', ai_answers: (conv.ai_answers ?? 0) + 1, last_message_at: now }).eq('id', conv.id)
      }
    } else {
      await db.from('conversations').update({ last_message_at: now, seen_by_owner: false }).eq('id', conv.id)
    }
    const fresh = await conversationFor(b, conv.id)
    return { conversation_id: conv.id, status: fresh.status, messages: (await messagesAfter(conv.id, after)).filter((m) => m.role !== 'system') }
  }
  if (a === 'widget.poll') {
    const b = await botByKey(body.key)
    const conv = await conversationFor(b, body.conversation_id, body.visitor_id)
    return { status: conv.status, messages: (await messagesAfter(conv.id, Number(body.after_id ?? 0))).filter((m) => m.role !== 'system') }
  }
  if (a === 'widget.contact') {
    const b = await botByKey(body.key)
    const conv = await conversationFor(b, body.conversation_id, body.visitor_id)
    await db.from('conversations').update({ visitor_name: clean(body.name, 120) || null, visitor_contact: clean(body.contact, 200) || null, seen_by_owner: false }).eq('id', conv.id)
    await addMessage(conv.id, 'system', `Visitor left their details: ${clean(body.name, 120)} ${clean(body.contact, 200)}`)
    return { ok: true }
  }

  // Set-up (called once by the hub when a business starts Support AI)
  if (a === 'bot.create') {
    const name = clean(body.business_name, 120)
    const { data: bot, error } = await db.from('bots').insert({ business_name: name, bot_name: clean(body.bot_name, 60) || 'Support', greeting: `Hi! I’m the ${name || 'support'} assistant. How can I help?` }).select().single()
    if (error) throw error
    const template = clean(body.template, 60)
    if (template) {
      const { data: t } = await db.from('knowledge_templates').select('*').eq('id', template).maybeSingle()
      if (t) await db.from('knowledge').insert({ bot_id: bot.id, kind: 'template', title: t.title, content: t.content, source: 'Pre-loaded' })
    }
    return { owner_secret: bot.owner_secret, bot: publicBot(bot) }
  }

  // Owner (needs the owner secret)
  const b = await botBySecret(body.secret)
  switch (a) {
    case 'owner.bot': return { bot: publicBot(b) }
    case 'owner.update': {
      const p = body.patch ?? {}
      const patch: Record<string, string> = {}
      if (p.bot_name !== undefined) patch.bot_name = clean(p.bot_name, 60) || 'Support'
      if (p.greeting !== undefined) patch.greeting = clean(p.greeting, 300)
      if (p.accent !== undefined && /^#[0-9a-f]{6}$/i.test(p.accent)) patch.accent = p.accent
      if (p.instructions !== undefined) patch.instructions = clean(p.instructions, 4000)
      if (p.business_name !== undefined) patch.business_name = clean(p.business_name, 120)
      const { data } = await db.from('bots').update(patch).eq('id', b.id).select().single()
      return { bot: publicBot(data) }
    }
    case 'owner.set_ai_key': {
      const key = clean(body.ai_key, 300)
      if (key) {
        try { await new Anthropic({ apiKey: key }).models.list({ limit: 1 }) } catch (e: any) { fail(400, e?.status === 401 ? 'That key didn’t work. Check you copied all of it.' : 'Couldn’t check the key right now. Try again in a minute.') }
      }
      const { data } = await db.from('bots').update({ ai_key: key || null }).eq('id', b.id).select().single()
      return { bot: publicBot(data) }
    }
    case 'owner.stats': {
      const { data } = await db.from('conversations').select('status, needed_human, ai_answers, created_at, handoff_at, seen_by_owner').eq('bot_id', b.id).order('created_at', { ascending: false }).limit(5000)
      const convs = data ?? []
      const { count: questions } = await db.from('messages').select('id, conversations!inner(bot_id)', { count: 'exact', head: true }).eq('role', 'visitor').eq('conversations.bot_id', b.id)
      const since = Date.now() - 7 * 86400000
      const days: { date: string; chats: number }[] = []
      for (let i = 13; i >= 0; i--) {
        const d = new Date(Date.now() - i * 86400000).toISOString().slice(0, 10)
        days.push({ date: d, chats: convs.filter((c) => c.created_at.slice(0, 10) === d).length })
      }
      return {
        chats: convs.length,
        chats_7d: convs.filter((c) => new Date(c.created_at).getTime() >= since).length,
        questions: questions ?? 0,
        ai_answers: convs.reduce((n, c) => n + (c.ai_answers ?? 0), 0),
        needed_human: convs.filter((c) => c.needed_human).length,
        solved_by_ai: convs.filter((c) => !c.needed_human).length,
        waiting: convs.filter((c) => c.status === 'waiting').length,
        unread: convs.filter((c) => !c.seen_by_owner).length,
        days,
      }
    }
    case 'owner.conversations': {
      let q = db.from('conversations').select('*').eq('bot_id', b.id).order('last_message_at', { ascending: false }).limit(200)
      if (body.filter === 'team') q = q.in('status', ['waiting', 'human'])
      const { data } = await q
      const list = data ?? []
      const ids = list.map((c) => c.id)
      const last: Record<string, { role: string; content: string }> = {}
      const first: Record<string, string> = {}
      if (ids.length) {
        const { data: msgs } = await db.from('messages').select('conversation_id, role, content, id').in('conversation_id', ids).neq('role', 'system').order('id', { ascending: true }).limit(5000)
        for (const m of msgs ?? []) { last[m.conversation_id] = m; if (m.role === 'visitor' && !first[m.conversation_id]) first[m.conversation_id] = m.content }
      }
      return { conversations: list.map((c) => ({ ...c, first_question: first[c.id] ?? '', last_message: last[c.id] ?? null })) }
    }
    case 'owner.conversation': {
      const conv = await conversationFor(b, body.id)
      if (!conv.seen_by_owner) await db.from('conversations').update({ seen_by_owner: true }).eq('id', conv.id)
      return { conversation: { ...conv, seen_by_owner: true }, messages: await messagesAfter(conv.id, 0) }
    }
    case 'owner.reply': {
      const conv = await conversationFor(b, body.id)
      const text = clean(body.text) || fail(400, 'Empty reply')
      await addMessage(conv.id, 'team', text)
      await db.from('conversations').update({ status: 'human', last_message_at: new Date().toISOString(), seen_by_owner: true }).eq('id', conv.id)
      if (body.teach_question && body.teach_answer) {
        await db.from('knowledge').insert({ bot_id: b.id, kind: 'text', title: 'Answered by the team', source: 'Team reply', content: `**Q: ${clean(body.teach_question, 500)}**\nA: ${clean(body.teach_answer, 4000)}` })
      }
      return { messages: await messagesAfter(conv.id, 0) }
    }
    case 'owner.set_status': {
      const conv = await conversationFor(b, body.id)
      const status = ['ai', 'closed', 'human', 'waiting'].includes(body.status) ? body.status : fail(400, 'Bad status')
      await db.from('conversations').update({ status, seen_by_owner: true }).eq('id', conv.id)
      if (status === 'ai') await addMessage(conv.id, 'system', 'Handed back to the AI')
      if (status === 'closed') await addMessage(conv.id, 'system', 'Marked as done')
      return { ok: true }
    }
    case 'owner.knowledge': {
      const { data } = await db.from('knowledge').select('id, kind, title, source, created_at, content').eq('bot_id', b.id).order('created_at', { ascending: false })
      return { items: (data ?? []).map((k) => ({ ...k, chars: k.content.length, preview: k.content.slice(0, 300), content: undefined })) }
    }
    case 'owner.knowledge_get': {
      const { data } = await db.from('knowledge').select('*').eq('bot_id', b.id).eq('id', clean(body.id, 64)).maybeSingle()
      return { item: data ?? fail(404, 'Not found') }
    }
    case 'owner.knowledge_add': {
      const content = clean(body.content, 300_000)
      if (content.length < 3) fail(400, 'There’s nothing to add')
      const kind = ['text', 'file', 'website'].includes(body.kind) ? body.kind : 'text'
      const { data, error } = await db.from('knowledge').insert({ bot_id: b.id, kind, title: clean(body.title, 200) || 'Notes', source: clean(body.source, 500) || null, content }).select('id').single()
      if (error) throw error
      return { id: data.id }
    }
    case 'owner.knowledge_update': {
      await db.from('knowledge').update({ title: clean(body.title, 200), content: clean(body.content, 300_000) }).eq('bot_id', b.id).eq('id', clean(body.id, 64))
      return { ok: true }
    }
    case 'owner.knowledge_delete': {
      await db.from('knowledge').delete().eq('bot_id', b.id).eq('id', clean(body.id, 64))
      return { ok: true }
    }
    case 'owner.read_website': {
      const text = await readWebsite(clean(body.url, 500))
      if (text.length < 200) fail(422, 'That site didn’t give us readable text (some sites only load in a browser). Try another page, or paste the text instead.')
      const { data } = await db.from('knowledge').insert({ bot_id: b.id, kind: 'website', title: new URL(clean(body.url, 500).startsWith('http') ? clean(body.url, 500) : 'https://' + clean(body.url, 500)).hostname, source: clean(body.url, 500), content: text.slice(0, 300_000) }).select('id').single()
      return { id: data?.id, chars: text.length }
    }
    case 'owner.test': {
      // Owner tries the bot inside the hub without making a chat in the inbox.
      const history = Array.isArray(body.history) ? body.history.slice(-20).map((m: any) => ({ role: m.role === 'visitor' ? 'visitor' : 'ai', content: clean(m.content) })) : []
      return await askClaude(b, history)
    }
  }
  fail(400, 'Unknown action')
}

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: cors })
  if (req.method !== 'POST') return json({ ok: true, service: 'support-ai' })
  try {
    const body = await req.json().catch(() => ({}))
    return json(await handle(body))
  } catch (e) {
    if (e instanceof HttpError) return json({ error: e.message }, e.status)
    console.error(e)
    return json({ error: 'Something went wrong. Please try again.' }, 500)
  }
})
