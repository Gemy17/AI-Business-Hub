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
// Haiku: the low-cost model. It only runs when the free answer search below finds nothing.
const MODEL = 'claude-haiku-5-5'
// The current chat bubble version (see VERSION in widget/support-ai.js). Older cached copies update themselves.
const WIDGET_VERSION = 9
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

type Bot = { id: string; public_key: string; owner_secret: string; business_name: string; bot_name: string; greeting: string; accent: string; ai_key: string | null; instructions: string; auto_answer: boolean; human_topics: string; history_mode: string; tone: string; placement: any; user_types: string; created_at: string; site_host?: string | null; site_url?: string | null; site_seen_at?: string | null }
const publicBot = (b: Bot) => ({ id: b.id, public_key: b.public_key, business_name: b.business_name, bot_name: b.bot_name, greeting: b.greeting, accent: b.accent, instructions: b.instructions, auto_answer: !!b.auto_answer, human_topics: b.human_topics ?? '', history_mode: b.history_mode || 'off', tone: b.tone || 'simple', placement: placementOf(b), user_types: b.user_types ?? '', has_ai_key: !!aiKey(b), created_at: b.created_at, site_host: b.site_host ?? null, site_url: b.site_url ?? null, site_seen_at: b.site_seen_at ?? null })
// Where the chat bubble sits: which side, and how far (px) from that side and from the bottom.
const placementOf = (b: Bot) => { const p = b.placement ?? {}; return { side: p.side === 'left' ? 'left' : 'right', x: Math.max(0, Math.min(2000, Number(p.x) || 20)), y: Math.max(0, Math.min(1500, Number(p.y) || 20)) } }
// How the assistant writes. The owner picks it; it's used for live answers and the Q&A list.
const TONES: Record<string, string> = {
  simple: 'Happy and simple: 1 or 2 short sentences, about 25 words or fewer. Short everyday words. No long paragraphs. For a how-to, at most 3 short steps.',
  friendly: 'Friendly and clear: 2 to 4 short sentences. For a how-to, short numbered steps.',
  detailed: 'Detailed: explain fully, with all the steps and useful extra detail.',
}
const toneOf = (b: Bot) => (TONES[b.tone] ? b.tone : 'simple')
// One platform-wide AI key (a Supabase secret) used for every business, kept hidden from them.
const aiKey = (b: Bot) => Deno.env.get('ANTHROPIC_API_KEY') || b.ai_key || ''
const JUNIOR_JOBS_TOPICS = `Payments, charges and refunds
Problems with someone's own account (signing in, bank details, deleting an account)
Anything about a child's safety or wellbeing`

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
async function addMessage(conversationId: string, role: string, content: string, answerId?: string | null) {
  const { data, error } = await db.from('messages').insert({ conversation_id: conversationId, role, content, answer_id: answerId ?? null }).select().single()
  if (error) throw error
  return data
}
async function messagesAfter(conversationId: string, afterId = 0) {
  const { data } = await db.from('messages').select('id, role, content, created_at').eq('conversation_id', conversationId).gt('id', afterId).order('id')
  return data ?? []
}

// ---------- AI ----------

const HANDOFF_TEXT = 'Okay, I’ve reached out to a team member for this one. They’ll reply right here as soon as they can.'

async function loadKnowledge(botId: string) {
  const { data } = await db.from('knowledge').select('title, content, kind').eq('bot_id', botId).order('created_at')
  let text = ''
  for (const k of data ?? []) {
    const part = `\n\n<source title="${(k.title || k.kind).replace(/"/g, "'")}">\n${k.content}\n</source>`
    if (text.length + part.length > MAX_KNOWLEDGE_CHARS) break
    text += part
  }
  // Answers the AI worked out before, once a visitor said they helped or the owner approved them.
  const { data: ans } = await db.from('answers').select('question, answer').eq('bot_id', botId).in('status', ['trusted', 'approved']).order('updated_at', { ascending: false }).limit(500)
  if (ans?.length) {
    const part = `\n\n<source title="Checked answers">\n${ans.map((x) => `**Q: ${x.question.replace(/\*/g, '')}**\nA: ${x.answer}`).join('\n\n')}\n</source>`
    if (text.length + part.length <= MAX_KNOWLEDGE_CHARS) text += part
  }
  return text
}
const topicList = (bot: Bot) => (bot.human_topics ?? '').split('\n').map((t) => t.trim()).filter(Boolean)

// Works out which kind of user is chatting (e.g. Junior, Parent or Poster) without the business adding any code:
// from the page they're on (/junior/jobs, a "Poster dashboard" title...), or from what they said ("I'm a parent").
// Only a clear single match counts.
function detectType(bot: Bot, pageUrl = '', pageHint = '', said = '') {
  const types = String(bot.user_types ?? '').split(/[,\n/]/).map((t) => t.trim()).filter(Boolean)
  if (!types.length) return ''
  const esc = (t: string) => t.toLowerCase().replace(/s$/, '').replace(/[.*+?^${}()|[\]\\]/g, '\\$&')
  const find = (text: string, re: (t: string) => RegExp) => { const hits = types.filter((t) => re(esc(t)).test(text)); return hits.length === 1 ? hits[0] : '' }
  let path = ''
  try { path = new URL(pageUrl).pathname + ' ' + new URL(pageUrl).hash } catch { path = pageUrl }
  path = path.toLowerCase().replace(/[/_\-#?=&.]+/g, ' ')
  return find(path, (t) => new RegExp(`(^|\\s)${t}s?(\\s|$)`))
    || find(pageHint.toLowerCase(), (t) => new RegExp(`\\b${t}s?\\b`))
    || find(said.toLowerCase(), (t) => new RegExp(`\\b(i am|i'm|im|i’m|as|signed in as|logged in as|my)\\s+(a |an |the )?${t}( account| app)?\\b`))
}
const PAGE = new WeakMap<object, { url: string; hint: string }>()

function systemPrompt(bot: Bot, sites: string[] = [], visitorType = '', page?: { url: string; hint: string }) {
  const topics = topicList(bot)
  const name = bot.business_name || 'this business'
  return `You are ${bot.bot_name}, the support assistant in the chat bubble on ${name}'s website and app. You answer visitors' questions about ${name} using ONLY the knowledge provided below (the business's own website, documents and saved answers).

How to answer:
- Tone (the owner chose this, follow it closely): ${TONES[toneOf(bot)]}
- Use plain English, with Australian spelling unless the knowledge shows the business is in another country.
${visitorType ? `- This visitor is signed in as a ${visitorType}. Answer only for a ${visitorType}: don't explain how it works for other kinds of users${bot.user_types ? ` (${bot.user_types})` : ''}, unless they ask.` : bot.user_types ? `- This business has these kinds of users: ${bot.user_types}. If the answer is different for each and you can't tell which one the visitor is, give the most likely one briefly or ask which they are.` : ''}
${page?.url ? `- The visitor is on this page now: ${page.url}${page.hint ? ` ("${page.hint}")` : ''}. Use it to work out what they mean.
` : ''}- When it fits naturally, end with one short, friendly tip that helps them get more out of ${name} or grow it (e.g. a feature that helps, a way to get more results, inviting someone who'd benefit). At most one line, only from the knowledge, and never on complaints, safety, refunds or when handing off.
- For "how do I..." questions, give numbered steps naming the exact buttons and pages, as written in the knowledge.
- Prices and pay: when the amount isn't fixed (it depends on the job, or someone else such as the customer or seller sets it), never give one exact amount as if it's what they'll pay. Say it depends on the job and who sets it, then give the usual range from the knowledge (e.g. "usually $15 to $30 an hour"), or "usually starts from about $X" when the knowledge only gives a starting or suggested price.
- Never invent anything: no made-up prices, dates, policies, rules, contact details, or anything about a person's own account, payment or job. Every fact in your reply must come from the knowledge.
- Plain text only: no markdown headings or tables. Simple numbered lists are fine.
- If someone describes an emergency or immediate danger, tell them to call the local emergency number first (000 in Australia), and hand off.
${bot.auto_answer
    ? `- If the knowledge states the answer, answer it (found_in "stated").
- If the knowledge doesn't state it directly, try hard to find it: put together facts that ARE in the knowledge${sites.length ? `, and use the web_fetch tool to read pages of the business's own website (${sites.join(', ')}) when that could help` : ''}. If you find a correct answer this way, answer it (found_in "worked_out"). It will be checked later.
- Only if you still can't find what's needed, hand off. Don't fill gaps with general knowledge or guesses.`
    : `- Only answer when the knowledge clearly states the answer (found_in "stated"). Otherwise hand off.`}
- Hand off (action "handoff") when: the knowledge can't answer it, the visitor asks for a person, or it's about a complaint or dispute.
${topics.length ? `- The owner wants a person to handle these topics:\n${topics.map((t) => `  * ${t}`).join('\n')}\n  Hand off for them ONLY when the visitor reports a real problem that someone must look into or fix: e.g. a payment that went wrong, a refund they want, they can't get into their account, or something unsafe that happened or is happening.\n- Questions about how things work are NOT a reason to hand off, even in those topics. Answer them from the knowledge: how to cancel or withdraw from a job (also "I need to cancel my job this weekend"), what a fee is, how payments work, and how the business keeps people safe (checks, approvals, controls, ratings). Give the steps and mention any fee the knowledge states. You may add one line saying the team can help if something has gone wrong.` : ''}
${bot.instructions ? `\nExtra instructions from the business owner:\n${bot.instructions}\n` : ''}
Reply as JSON:
- action: "answer" or "handoff".
- reply: your message to the visitor (leave empty when handing off).
- found_in: "stated" or "worked_out" (use "stated" when handing off).
- question: the visitor's question in one short, general line, e.g. "Can I do jobs on weekends?".
- reason: when handing off, one short line for the team saying what the visitor needs; otherwise empty.
- flag: if the visitor is rude or abusive, or asks for help with something harmful, illegal or against the rules (stealing, scams, hacking, getting other people's private details, hurting or abusing someone, cheating the platform), write one short line saying what they did, and politely refuse in reply (action "answer"). Otherwise empty.`
}

const replySchema = {
  type: 'object',
  properties: {
    action: { type: 'string', enum: ['answer', 'handoff'] },
    reply: { type: 'string' },
    found_in: { type: 'string', enum: ['stated', 'worked_out'] },
    question: { type: 'string' },
    reason: { type: 'string' },
    flag: { type: 'string' },
  },
  required: ['action', 'reply', 'found_in', 'question', 'reason', 'flag'],
  additionalProperties: false,
}

type Reply = { text: string; handoff: boolean; reason?: string; learned?: { question: string }; answerId?: string; free?: boolean; flag?: string }

// The business's own websites: where the chat bubble is installed, and websites added as knowledge.
async function businessSites(bot: Bot, pageUrl?: string | null) {
  const hosts = new Set<string>()
  const add = (u?: string | null) => {
    try { const h = new URL(String(u)).hostname.replace(/^www\./, ''); if (h && h.includes('.') && !/^(localhost|127\.|192\.168\.)/.test(h)) hosts.add(h) } catch { /* not a URL */ }
  }
  add(pageUrl)
  const { data } = await db.from('knowledge').select('source').eq('bot_id', bot.id).eq('kind', 'website')
  for (const k of data ?? []) add(k.source && !/^https?:/.test(k.source) ? 'https://' + k.source : k.source)
  // Where the chat bubble was last seen running (e.g. juniorjobs.au), so every business's own site counts, not just one.
  add((bot as any).site_url || ((bot as any).site_host ? 'https://' + (bot as any).site_host : ''))
  return [...hosts].slice(0, 5)
}

async function askClaude(bot: Bot, history: { role: string; content: string }[], pageUrl?: string | null, visitorType = '', page?: { url: string; hint: string }): Promise<Reply> {
  const apiKey = aiKey(bot)
  if (!apiKey) return answerWithoutAI(bot, history)
  // Try the free answers first; the AI only runs when nothing saved fits.
  const lastQ = [...history].reverse().find((m) => m.role === 'visitor')?.content ?? ''
  const free = await freeAnswer(bot, lastQ, earlierAnswers(history))
  if (free) return { text: free.text, handoff: false, answerId: free.answerId, free: true }
  const knowledge = await loadKnowledge(bot.id)
  const sites = bot.auto_answer ? await businessSites(bot, pageUrl) : []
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
  const convo: any[] = [...msgs]
  let res: any
  let container: string | undefined
  // The AI may read the business's own website pages; the server pauses long searches, so resume a few times.
  for (let i = 0; i < 4; i++) {
    res = await client.beta.messages.create({
      model: MODEL,
      max_tokens: 4000,
      output_config: { effort: 'low', format: { type: 'json_schema', schema: replySchema } },
      system: [
        { type: 'text', text: `<knowledge>${knowledge || '\n(No knowledge has been added yet.)\n'}</knowledge>`, cache_control: { type: 'ephemeral' } },
        { type: 'text', text: systemPrompt(bot, sites, visitorType, page) },
      ],
      ...(sites.length ? { tools: [{ type: 'web_fetch_20260318', name: 'web_fetch', allowed_domains: sites, max_uses: 4 }] } : {}),
      ...(container ? { container } : {}),
      messages: convo,
    } as any)
    if (res.container?.id) container = res.container.id
    if (res.stop_reason !== 'pause_turn') break
    convo.push({ role: 'assistant', content: res.content })
  }

  if (res.stop_reason === 'refusal') return { text: HANDOFF_TEXT, handoff: true, reason: 'The AI could not answer this one.' }
  const texts = (res.content ?? []).filter((b: any) => b.type === 'text').map((b: any) => b.text)
  let out: any
  try { out = JSON.parse(texts.join('').trim()) } catch { try { out = JSON.parse(String(texts[texts.length - 1] ?? '').trim()) } catch { /* below */ } }
  if (!out) return { text: HANDOFF_TEXT, handoff: true, reason: 'The AI had a problem answering.' }
  const reply = clean(out.reply, 4000)
  const flag = clean(out.flag, 200)
  if (flag) return { text: reply || REFUSE_TEXT, handoff: false, flag }
  if (out.action !== 'answer' || !reply) return { text: HANDOFF_TEXT, handoff: true, reason: clean(out.reason, 300) || 'Needs a person' }
  if (out.found_in === 'worked_out') {
    if (!bot.auto_answer) return { text: HANDOFF_TEXT, handoff: true, reason: clean(out.reason, 300) || 'No saved answer for this yet.' }
    return { text: reply, handoff: false, learned: { question: clean(out.question, 300) || clean(msgs[msgs.length - 1].content, 300) } }
  }
  return { text: reply, handoff: false }
}

// ---------- starter Q&A list (free: no AI) ----------
// Makes an answer fit the owner's chosen tone without AI. Each tone has a hard limit, so no answer is ever long:
// "simple" is 1 to 2 short sentences (at most 170 characters), "friendly" a few sentences (360), "detailed" 900.
const CAP: Record<string, { sent: number; chars: number; steps: number }> = { simple: { sent: 2, chars: 170, steps: 2 }, friendly: { sent: 4, chars: 360, steps: 4 }, detailed: { sent: 12, chars: 900, steps: 10 } }
// Splits into sentences, but not after a list number like "1." or "2)".
const SENT = /(?<!(?:^|\s)\d{1,2}[.)])(?<=[.!?])\s+/
const STEP = /^(\d+[.)]|-|\u2022)\s+/
const firstSentences = (t: string, n: number) => { const m = t.match(STEP); const body = m ? t.slice(m[0].length) : t; return ((m ? m[0] : '') + body.split(SENT).slice(0, n).join(' ')).trim() }
function shorten(answer: string, tone: string) {
  const cap = CAP[tone] ?? CAP.simple
  // No emoji, no bits in brackets for short tones, no markdown.
  const tidy = (l: string) => l.replace(/[\u{1F000}-\u{1FAFF}\u{2600}-\u{27BF}\u{2B00}-\u{2BFF}️]/gu, '').replace(/\*\*/g, '').replace(/\s*\([^)]*\)/g, (m) => (tone === 'detailed' ? m : '')).replace(/\s+/g, ' ').trim()
  const lines = answer.split('\n').map(tidy).filter(Boolean)
  const out: string[] = []
  const add = (t: string) => { const next = [...out, t].join(' ').length; if (out.length && next > cap.chars) return false; out.push(t); return true }
  let sentences = 0, steps = 0
  for (const line of lines) {
    if (STEP.test(line)) {
      // A numbered or bulleted step: keep its first sentence.
      if (steps >= cap.steps) break
      if (!add(firstSentences(line, 1))) break
      steps++
      continue
    }
    let stop = false
    for (const x of line.split(SENT)) {
      if (sentences >= cap.sent || !add(x)) { stop = true; break }
      // A lead-in like "To do this:" doesn't count as one of the sentences.
      if (!/:$/.test(x)) sentences++
    }
    if (stop || (steps && sentences >= cap.sent)) break
  }
  // Don't end on a lead-in like "To do this:" with nothing after it.
  while (out.length > 1 && /:$/.test(out[out.length - 1])) out.pop()
  let text = out.join(tone === 'detailed' ? '\n' : ' ').replace(/:$/, '.').trim() || lines.join(' ')
  // A list written inline ("...for everyone: 1. Stay safe...") that doesn't fit is left out, keeping the lead-in.
  if (text.length > cap.chars) { const li = text.search(/:\s*1[.)]\s/); if (li > 30) text = text.slice(0, li) + '.' }
  if (text.length > cap.chars) { const cut = text.slice(0, cap.chars); const end = Math.max(...[...cut.matchAll(/[^\d\s][.!?](?=\s)/g)].map((m) => (m.index ?? 0) + 1), -1); const comma = cut.lastIndexOf(','); text = end > cap.chars * 0.5 ? cut.slice(0, end + 1) : comma > cap.chars * 0.5 ? cut.slice(0, comma) + '.' : cut.slice(0, cut.lastIndexOf(' ')) + '…' }
  return text
}
// The owner's "always send to a person" topics, as a test for questions. Each topic line is split into short phrases
// ("Payments, charges and refunds" -> payments / charges / refunds); a question matches when it has all of a phrase's words.
const GENERIC = new Set(['sign', 'account', 'detail', 'problem', 'anyth', 'own', 'someone', 'about'])
function personTopics(bot: Bot) {
  const phrases = topicList(bot).flatMap((t) => t.split(/,|\(|\)|\band\b|\bor\b/i)).map((x) => words(x)).filter((w) => w.length && !(w.length === 1 && GENERIC.has(w[0])))
  return (question: string) => { const q = new Set(words(question)); return phrases.some((p) => p.every((w) => q.has(w))) }
}
// Pulls questions and answers out of what the business already added: FAQ-style Q&As, and questions followed by
// their answer (common on websites and in documents).
function extractQA(sources: { title: string; content: string }[], keepCase = new Set<string>()) {
  const out: { question: string; answer: string; topic: string }[] = []
  sources = sources.map((x) => ({ title: x.title, content: stripJunk(String(x.content ?? '')) }))
  const name = sources.map((x) => (x.content.match(/^Business:\s*(.+)$/m) || [])[1]).find(Boolean)?.trim() || ''
  out.push(...extractProfile(sources.map((x) => x.content).join('\n'), name))
  out.push(...extractCrawl(sources.map((x) => x.content).join('\n\n'), name, keepCase))
  const tidy = (t: string) => t.replace(/\*\*/g, '').replace(/^#+\s*/gm, '').replace(/[ \t]+/g, ' ').replace(/\n{3,}/g, '\n\n').trim()
  const short = (t: string, n = 900) => { const x = tidy(t); return x.length <= n ? x : x.slice(0, x.lastIndexOf(' ', n)) + '\u2026' }
  const asQuestion = (h: string) => {
    const t = tidy(h).replace(/[:.]+$/, '').replace(/\s*\(.*?\)\s*$/, '')
    if (/\?$/.test(t)) return t
    if (/^(how|what|when|where|why|who|which|can|do|does|is|are|should|will)\b/i.test(t)) return t + '?'
    const first = t.split(/\s/)[0]
    const lower = first === first.toUpperCase() || keepCase.has(first.toLowerCase().replace(/s$/, '')) ? t : t.charAt(0).toLowerCase() + t.slice(1)
    return `What should I know about ${lower}?`
  }
  for (const src of sources) {
    const text = String(src.content ?? '').replace(/\r/g, '')
    const topic = clean(src.title, 60)
    // 1. FAQ style: "**Q: ...**" / "Q: ..." then "A: ..."
    const faqRe = /(?:^|\n)\**Q:\s*([^\n*]+?)\**\s*\n\s*A:\s*([\s\S]*?)(?=\n\s*\n\s*(?:\**Q:|#)|\n\**Q:|$)/g
    const headingAt = (i: number) => { const h = [...text.slice(0, i).matchAll(/\n#{2,3}\s+([^\n]+)/g)].pop(); return h ? tidy(h[1]).replace(/\s*\(.*$/, '').slice(0, 60) : topic }
    for (const m of text.matchAll(faqRe)) out.push({ question: tidy(m[1]), answer: short(m[2]), topic: headingAt(m.index ?? 0) })
    const rest = text.replace(faqRe, '\n')
    // 2. A line that is a question, followed by its answer.
    const lines = rest.split('\n')
    for (let i = 0; i < lines.length; i++) {
      const q = tidy(lines[i])
      if (!/\?$/.test(q) || q.length < 12 || q.length > 200 || /^q:/i.test(q)) continue
      const body: string[] = []
      for (let j = i + 1; j < lines.length && body.join(' ').length < 900; j++) {
        const l = lines[j].trim()
        if (!l) { if (body.length) break; else continue }
        if (/\?$/.test(tidy(l)) || /^#/.test(l)) break
        body.push(l)
      }
      if (body.join(' ').length >= 20) out.push({ question: q, answer: short(body.join('\n')), topic })
    }
    out.push(...extractMore(rest, topic, tidy, short))
  }
  // Sentence questions come last, so the stronger questions above win when two are alike.
  for (const src of sources) out.push(...extractSentences(String(src.content ?? '').replace(/\r/g, ''), clean(src.title, 60), tidy, keepCase))
  return out
}

// Website pages that aren't real info for customers (design mock-ups, pitch decks, loading screens) and pages read
// more than once (many app pages show the same sign-up screen) are dropped before any questions are made.
function stripJunk(text: string) {
  const parts = text.replace(/\r/g, '').split(/\n(?=#{2,4}\s)/)
  const seen = new Set<string>()
  return parts.filter((p) => {
    const body = p.replace(/^#{2,4}\s[^\n]*\n?/, '').replace(/^Buttons and links:[^\n]*\n?/m, '').trim()
    if (/^#{2,4}\s/.test(p) && (/design preview|not live data|mock-?ups?\b|confidential|^loading$|webmanifest/i.test(p.split('\n')[0] + ' ' + body.slice(0, 200)) || body.length < 3)) return false
    const key = body.toLowerCase().replace(/\s+/g, ' ')
    if (key.length > 40 && seen.has(key)) return false
    seen.add(key)
    return true
  }).join('\n')
}
// The business profile from the hub: "Business: X", "What it does: ...", "Based in: ...".
function extractProfile(text: string, name: string) {
  const out: { question: string; answer: string; topic: string }[] = []
  if (!name) return out
  const what = (text.match(/^What it does:\s*(.+)$/m) || [])[1]?.trim()
  const where = (text.match(/^Based in:\s*(.+)$/m) || [])[1]?.trim()
  if (what && what.length > 15) {
    const a = `${name} ${what.charAt(0).toLowerCase()}${what.slice(1)}`.replace(/([^.!?])$/, '$1.')
    out.push({ question: `What does ${name} do?`, answer: a, topic: 'About us' }, { question: `What is ${name}?`, answer: a, topic: 'About us' })
  }
  if (where && where.length > 2) {
    const a = /wide|online|nationwide|everywhere|remote/i.test(where) ? `${name} works ${where.replace(/\.$/, '')}.` : `${name} is based in ${where.replace(/\.$/, '')}.`
    out.push({ question: `Where is ${name} based?`, answer: a, topic: 'About us' })
  }
  return out
}
// Pages read off a website or app: "### Title (page /path)", then "Buttons and links: Home (top bar), Plan (bottom
// menu)...", then the page's text. Gives questions about finding things ("Where is the Plan page?" -> "Tap Plan in the
// bottom menu."), what a page shows, and a "Get started" flow with its numbered steps.
function extractCrawl(text: string, name: string, keep: Set<string>) {
  const out: { question: string; answer: string; topic: string }[] = []
  const place = new Map<string, string>()
  const sections = text.split(/\n(?=#{2,4}\s)/).filter((p) => /^#{2,4}\s.*\(page\s/.test(p))
  const label = (t: string) => t.replace(/\s*[▼▲›»]\s*$/, '').trim()
  const parse = (line: string) => {
    const bits: string[] = []
    for (const b of line.split(/,\s+/)) { if (/^\d+\s+unread\b/i.test(b) && bits.length) bits[bits.length - 1] += ' ' + b.replace(/^\d+\s+unread\s*/i, ''); else bits.push(b) }
    return bits.map((b) => { const m = b.match(/^(.+?)\s*\(([^)]*(?:bar|menu|footer|header|nav)[^)]*)\)\s*$/i); return m ? { label: label(m[1]), where: m[2].trim() } : { label: label(b), where: '' } })
  }
  const pages: { title: string; buttons: { label: string; where: string }[]; body: string }[] = []
  for (const sec of sections) {
    const lines = sec.split('\n')
    const title = lines[0].replace(/^#{2,4}\s+/, '').replace(/\s*\(page\s[^)]*\)\s*$/, '').split(/\s+[|·]\s+/).map((x) => x.trim()).find((x) => x && x !== name) || ''
    const bl = lines.find((l) => /^Buttons and links:/.test(l))
    const buttons = bl ? parse(bl.replace(/^Buttons and links:\s*/, '')) : []
    const body = lines.slice(1).filter((l) => !/^Buttons and links:/.test(l)).join(' ').trim()
    pages.push({ title, buttons, body })
    for (const b of buttons) if (b.where && !place.has(b.label)) place.set(b.label, b.where)
  }
  const lf = (t: string) => lowerFirst(t, keep)
  const add = (question: string, answer: string, topic = 'Finding your way around') => { if (question.length <= 100) out.push({ question, answer, topic }) }
  const VERBS = /^(Ask|Book|Pause|Get|Find|Start|Add|Invite|Contact|Message|Post|Apply|Join|Sign|Log|Create|Share|Download|Upload|Search|View|See|Track|Set|Change|Edit|Manage|Switch|Check|Compare|Update|Review|Cancel|Withdraw|Top up|Connect|Link|Reset)\b\s*(.*)$/
  if (place.has('Dark') && place.has('Light')) add('Can I use dark mode?', `Yes. Open the ${place.get('Dark')} and tap Dark. Tap Light to switch back.`)
  for (const [l, where] of place) {
    if (/^(Dark|Light|Terms|Privacy|Got it|OK|Okay|Close|Cancel|Next|Back|Skip|Done|Continue|More|Less|Show more|Show less|Learn more|More info|Yes|No)$/i.test(l) || l.length < 3 || /\d|[^\w\s'&-]/.test(l)) continue
    const tap = `Tap ${l} in the ${where}.`
    if (l === name || /\bhome$/i.test(l)) add('How do I get back to the home screen?', tap)
    else if (/^open menu$/i.test(l)) add('Where is the menu?', `Tap the menu button in the ${where}.`)
    else if (/^Open\s+/.test(l)) add(`How do I open ${lf(l.replace(/^Open\s+/, ''))}?`, tap)
    else if (VERBS.test(l)) { const [, v, rest] = l.match(VERBS)!; add(`How do I ${v.toLowerCase()}${rest ? ' ' + toMe(rest) : ''}${v === 'Ask' ? ' a question' : ''}?`, tap) }
    else if (/bottom|side|tab/i.test(where) && !/\s/.test(l)) add(`Where is the ${l} page?`, tap)
    else add(`Where do I find ${lf(l)}?`, tap)
  }
  const doneTitles = new Set<string>()
  for (const pg of pages) {
    // "About emergency fund", "Open your housing position" on a page that's in a menu: what that page shows.
    const where = place.get(pg.title)
    const shows = pg.buttons.filter((b) => !b.where && /^(About|Open your)\s/i.test(b.label)).map((b) => b.label.replace(/^(About|Open)\s+(your\s+)?/i, '').replace(/\s*\/\s*month$/i, ' each month').replace(/\s+\/\s+/g, ' vs ').trim())
    if (where && shows.length >= 2 && !doneTitles.has(pg.title)) {
      doneTitles.add(pg.title)
      const list = shows.slice(0, 12)
      add(`What's on the ${pg.title} page?`, `Tap ${pg.title} in the ${where}. It shows your ${list.slice(0, -1).join(', ')} and ${list[list.length - 1]}.`, pg.title)
      for (const x of shows) add(`Where can I see my ${x}?`, `Tap ${pg.title} in the ${where}. Your ${x} is there.`, pg.title)
    }
    // "It takes about five minutes. 1 Your life stage 2 About you 3 Money in ... Get started Your answers can be changed later."
    for (const b of pg.buttons) {
      if (!/^(get started|start|begin|sign up|join|let's go|continue)$/i.test(b.label)) continue
      const esc = b.label.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')
      const m = pg.body.match(new RegExp(`(?:^|\\s)1\\s+(.{3,70}?)\\s+2\\s+(.{3,70}?)\\s+3\\s+(.{3,70}?)(?:\\s+4\\s+(.{3,70}?))?(?:\\s+5\\s+(.{3,70}?))?(?:\\s+6\\s+(.{3,70}?))?\\s+${esc}\\b\\s*([^.]{0,120}\\.)?`))
      if (!m) continue
      const steps = m.slice(1, 7).filter(Boolean) as string[]
      const takes = (pg.body.match(/\bIt takes (?:about |around )?[^.]{3,40}\./) || [])[0] || ''
      const after = m[7] && /^[A-Z]/.test(m[7].trim()) ? ' ' + m[7].trim() : ''
      const list = steps.map((x, i) => `${i + 1}. ${x}`).join(', ')
      add('How do I get started?', `Tap ${b.label}. ${takes ? takes + ' ' : ''}You'll go through: ${list}.${after}`, 'Getting started')
      if (takes) add('How long does it take to set up?', `${takes} You'll go through: ${list}.`, 'Getting started')
      add('What will I be asked when I sign up?', `You'll go through: ${list}.${after}`, 'Getting started')
    }
  }
  return out
}

// Even more questions, still free: plain sentences in the info turned round into the question they answer.
// "You can withdraw your money any time." -> "Can I withdraw my money any time?"
// "Parents can't post jobs from the Parent app." -> "Can Parents post jobs from the Parent app?" (answer starts "No.")
// "If a Junior cancels late, a fee applies." -> "What happens if a Junior cancels late?"
// "To link a Junior, open Settings..." / "Tap Withdraw to cancel." -> "How do I link a Junior?" / "How do I cancel?"
// "Kids Coins are points Juniors earn..." -> "What are Kids Coins?"
const ME: Record<string, string> = { you: 'I', your: 'my', yours: 'mine', yourself: 'myself', "you're": "I'm", "you've": "I've", "you'll": "I'll", "you'd": "I'd", us: 'you', our: 'your', ours: 'yours' }
// "you" doing something becomes "I"; "you" after a verb or "for/to/with" becomes "me" ("works for you" -> "works for me").
const OBJ_BEFORE = /\b(for|to|with|from|at|by|of|about|than|like|let|lets|help|helps|give|gives|show|shows|tell|tells|send|sends|ask|asks|call|calls|pay|pays|charge|charges|email|emails|text|message|contact|contacts|notify|notifies|remind|reminds|keep|keeps|protect|protects|match|matches|connect|connects|thank|invite|invites|support|supports|guide|guides|teach|teaches|alert|alerts|suit|suits|suits|lets)\s+$/i
const toMe = (t: string) => t.replace(/\b(you're|you've|you'll|you'd|yourself|yours|your|you|us|our|ours)\b/gi, (w, _x, i: number) => w === 'US' ? w : w.toLowerCase() === 'you' && i > 0 && OBJ_BEFORE.test(t.slice(0, i)) ? 'me' : ME[w.toLowerCase()] ?? w)
const NOT_WHO = /^(it|this|that|these|those|there|they|we|he|she|which|what|who|here|everything|nothing|something|anything|one|all|some|most|many|each|both|if|when|once|after|before|then|so|and|but|or|also|please|only|just|yes|no)$/i
// Who or what a sentence is about: "You", "Juniors", "Any active Junior", "The Safety Hub", "Kids Coins".
const subjectOf = (t: string) => /^you$/i.test(t) || ((/^(?:(?:a|an|the|any|all|each|every|your|our)\s+)?(?:[a-z]+\s+)?[A-Z][\w'-]*(?:\s+(?:&|[A-Z][\w'-]*)){0,2}$/.test(t) || /^(?:(?:The|Your|All|Any|Each|Every)\s+)?[A-Z]?[a-z]+(?:\s[a-z]+){0,2}$/.test(t) && !/(ing|ed|ly)$/.test(t.split(' ')[0])) && !NOT_WHO.test(t.split(' ')[0]))
// Keeps names in capitals ("Kids Coins", "Juniors") but lowers ordinary first words ("Payment", "Signing up").
const lowerFirst = (t: string, keep: Set<string>) => { const w = t.split(' '); return w.length > 1 && /^[A-Z]/.test(w[1]) || keep.has(w[0].toLowerCase().replace(/s$/, '')) ? t : t.charAt(0).toLowerCase() + t.slice(1) }
function extractSentences(text: string, topic: string, tidy: (t: string) => string, keep = new Set<string>()) {
  const out: { question: string; answer: string; topic: string }[] = []
  let heading = topic
  const fix = (t: string) => t.replace(/\s+/g, ' ').replace(/\s+([,.?!])/g, '$1').trim()
  for (const raw of text.split('\n')) {
    const h = raw.match(/^#{2,4}\s+(.+)$/)
    if (h) { heading = tidy(h[1]).replace(/\s*\(.*$/, '').slice(0, 60); continue }
    if (/^\s*\**q:/i.test(raw)) continue
    const line = tidy(raw.replace(/^\s*([-*\u2022]|\d+[.)])\s+/, '').replace(/^\s*a:\s*/i, '').replace(/^\*?\*?[A-Z][\w &'/-]{1,30}:\*?\*?\s+(?=[A-Z])/, '').replace(/^(yes|no|sure|absolutely|of course)[!,.]\s+/i, ''))
    if (line.length < 25 || /\?$/.test(line)) continue
    for (const sen of line.split(SENT)) {
      const whole = sen.trim()
      if (whole.length < 25 || whole.length > 400 || !/[.!]$/.test(whole) || /["“”]$/.test(whole.slice(0, -1)) || /\b(e\.g|i\.e)\.$/.test(whole)) continue
      // Text read off a website often runs a heading into the sentence after it ("Your account You must be 18...").
      // The whole sentence is tried first, then the sentence starting at each capital word after a short heading.
      const tries = [whole]
      const ws = whole.split(' ')
      for (let i = 1; i < Math.min(ws.length - 3, 15); i++) {
        const pre = ws.slice(0, i).join(' ')
        if (/[,;:.!?)]$/.test(pre) || /[,;:]/.test(pre) || /\b(and|or|but|that|so|then|because|when|if|which|who|to|the|a|an|of|for|with|in|on|at|by|your|my|our)$/i.test(pre)) continue
        if (/^[A-Z]/.test(ws[i]) && !/^(I|I'm|I've)$/.test(ws[i])) tries.push(ws.slice(i).join(' '))
      }
      for (const t of tries) if (t.length >= 25 && t.length <= 260 && sentenceQs(t)) break
    }
  }
  return out
  function sentenceQs(s: string) {
      const before = out.length
      const body = s.replace(/[.!]+$/, '')
      // Sentences that lean on the one before ("Tap it again", "This means...") make no sense on their own.
      if (/\b(it|this|these|those|they|them|there|that one|above|below|here)\b/i.test(body.replace(/\b(it's|there's|there are|there is)\b/gi, '')) || /\b(then|instead|again|too|as well)$/i.test(body)) return false
      const q = (question: string, answer = s) => { if (question.length <= 100 && !/[:;"“”]/.test(question)) out.push({ question: fix(question), answer: answer.charAt(0).toUpperCase() + answer.slice(1), topic: heading }) }
      const lowSubj = (t: string) => { const x = lowerFirst(toMe(t), keep).replace(/^(A|An|The|My|All|Our|Any)\s/, (y) => y.toLowerCase()); return /^[a-z]+\s[a-z]+$/.test(x) && !/^(a|an|the|my|all|our|any|each|every|multiple|active|some|most|many)\s/.test(x) && !/s$/.test(x) ? 'the ' + x : x }
      // "Munee is operated by Munee Pty Ltd" -> "Who runs Munee?"
      const op = body.match(/^(.{2,40}?)\s+is\s+(?:operated|owned|run|managed)\s+by\s+(.{3,})$/)
      if (op && subjectOf(op[1]) && !/^you$/i.test(op[1])) { q(`Who runs ${lowSubj(op[1])}?`); return true }
      // "You are responsible for..." -> "Am I responsible for...?"
      const ya = body.match(/^You\s+are\s+(not\s+)?(.{6,110})$/)
      if (ya && !/[,;]/.test(ya[2])) { q(`Am I ${toMe(ya[2])}?`, ya[1] ? `No. ${s}` : s); return true }
      // "We may change features" -> "Can you change features?"; "We never sell your data" -> "Do you sell my data?"
      const we = body.match(/^We\s+(may|can|will|won't|never|don't|do not|always)\s+(.{8,110})$/)
      if (we && !/\b(and|or) (will|can|may)\b/.test(we[2])) {
        const x = toMe(we[2]), w = we[1].toLowerCase()
        if (w === 'may' || w === 'can') q(`Can you ${x}?`)
        else if (w === 'will') q(`Will you ${x}?`)
        else if (w === 'always') q(`Do you always ${x}?`)
        else q(`Do you ${x}?`, `No. ${s}`)
        return out.length > before
      }
      // "Munee provides general information..." -> "What does Munee provide?"; "X helps people..." -> "How does X help me?"
      const pv = body.match(/^(.{2,40}?)\s+(provides|offers|gives|helps|lets|shows|sends|tracks|connects|supports|covers|includes)\s+(.{6,140})$/)
      if (pv && subjectOf(pv[1]) && !/^you$/i.test(pv[1])) {
        const subj = lowSubj(pv[1]), v = pv[2].replace(/s$/, '')
        if (v === 'help') q(`How does ${subj} help me?`)
        else if (v === 'let') q(`What does ${subj} let me do?`)
        else if (v === 'show') q(`What does ${subj} show me?`)
        else q(`What does ${subj} ${v}${/^(give|offer|send)$/.test(v) && /^you\b/i.test(pv[3]) ? ' me' : ''}?`)
        return true
      }
      // "Your answers can be changed later" -> "Can my answers be changed later?"
      const pb = body.match(/^(Your|The|All|Any)\s+([a-z]+(?:\s[a-z]+)?)\s+can(not|'t|’t)?\s+be\s+(.{4,80})$/)
      if (pb) { q(`Can ${toMe(pb[1].toLowerCase())} ${pb[2]} be ${toMe(pb[4])}?`, pb[3] ? `No. ${s}` : s); return true }
      // "X can / can't / must / need to ..."
      const m = body.match(/^(.{2,40}?)\s+(can(?:not|'t|’t)?|must|need to|needs to|have to|has to|should)\s+(not\s+)?(?:also\s+)?(.{8,120})$/)
      if (m && subjectOf(m[1]) && !/[,;:]/.test(m[4])) {
        const who = m[1], low = who.toLowerCase(), vp = toMe(m[4])
        const subj = low === 'you' ? 'I' : lowSubj(who.replace(/^(each|every|any)\s/i, 'a '))
        const many = !/^(a|an|the|my|our)\s/i.test(subj) || (/s$/.test(subj) && !/^(a|an)\s/i.test(subj))
        const neg = /not|'t|’t/.test(m[2]) || !!m[3]
        if (/^can/.test(m[2])) q(`Can ${subj} ${vp}?`, neg ? `No. ${s}` : s)
        else if (/must|need|have|has/.test(m[2])) q(`${subj === 'I' || many ? 'Do' : 'Does'} ${subj} ${neg ? 'have to' : 'need to'} ${vp}?`, s)
        else if (m[2] === 'should' && !neg) q(`Should ${subj} ${vp}?`, s)
        return out.length > before
      }
      // "If ..., ..."
      const f = body.match(/^If\s+(.{8,90}?),\s+(.{8,})$/)
      if (f && !/^(you have|you need|you want|needed|possible|so|any)\b/i.test(f[1]) && !/\b(for example|such as|e\.g)\b/i.test(f[2])) { q(`What happens if ${toMe(f[1])}?`); return out.length > before }
      // "To do something, ..."
      const t = body.match(/^To\s+([a-z][^,]{6,70}),\s+(.{8,})$/)
      if (t && !/^(the|a|an|be|any|all|some|our|your|its|their|date)\b/.test(t[1])) { q(`How do I ${toMe(t[1])}?`); return out.length > before }
      // "Tap / Click / Open / Go to X to do something"
      const tap = body.match(/^(?:Tap|Click|Press|Open|Go to|Use|Visit|Select|Choose)\s+.{2,50}?\s+to\s+([a-z][^,.]{6,70})$/)
      if (tap && !/^(the|a|an)\s/.test(tap[1]) && !/^\w+\s+(one|any)\b/i.test(body)) { q(`How do I ${toMe(tap[1])}?`); return out.length > before }
      // "Kids Coins are ..." / "The Safety Hub is ..."
      const d = body.match(/^(.{2,40}?)\s+(is|are)\s+(not\s+)?(.{6,110})$/)
      if (d && subjectOf(d[1]) && !/^you$/i.test(d[1])) {
        const subj = lowSubj(d[1])
        // "Kids Coins are points you earn..." -> "What are Kids Coins?"; "Signing up is free" -> "Is signing up free?"
        const yesNo = /^(\w+(ed|en|ly)|non-\w+|free|available|safe|open|required|optional|only|always|never|also|paid|held|sent|shown|made|done|kept|set|by|via|for|from|in|on|at|within|between|automatically|now|usually|visible|private|public|secure|able|allowed|charged|refundable|included)\b/i.test(d[4])
        if (!d[3] && !yesNo) { if (/^(a|an|the|one)\s|^[a-z]+s\s/i.test(d[4]) && !/^(our|your|my|its|their)\b/i.test(d[4])) q(`What ${d[2]} ${subj}?`) }
        else if (!/[,;]/.test(d[4])) q(`${d[2] === 'is' ? 'Is' : 'Are'} ${subj} ${toMe(d[4])}?`, d[3] ? `No. ${s}` : s)
        return out.length > before
      }
      return out.length > before
  }
}

// The Q&A list holds at most this many questions.
const MAX_QA = 5000
// The database hands back at most 1,000 rows at a time, so bigger lists are read in pages.
async function allRows<T = any>(make: (from: number, to: number) => PromiseLike<{ data: T[] | null; error: any }>, max = MAX_QA + 1000) {
  const out: T[] = []
  for (let from = 0; from < max; from += 1000) {
    const { data, error } = await make(from, Math.min(from + 999, max - 1))
    if (error) throw error
    out.push(...(data ?? []))
    if (!data || data.length < 1000) break
  }
  return out
}
const normQ = (q: string) => String(q).toLowerCase().replace(/[^a-z0-9$ ]/g, ' ').replace(/\s+/g, ' ').trim()
// Other ways customers ask the same thing, still free: "How do I cancel a job?" -> "How can I cancel a job?",
// "Where do I cancel a job?", "I want to cancel a job", "As a Junior, how do I cancel a job?"...
function variantsOf(question: string) {
  const out: string[] = []
  const tag = question.match(/\s*\(([A-Z][A-Za-z ]+?)s?\)\s*$/)
  const who = tag ? tag[1] : ''
  const q = question.replace(/\s*\([^)]*\)\s*$/, '').replace(/\?+$/, '').trim()
  const asWho = (t: string) => who ? `As a ${who}, ${t.charAt(0).toLowerCase()}${t.slice(1)}` : ''
  const add = (...xs: string[]) => { for (const x of xs) if (x && x.length <= 160) out.push(/[?.!]$/.test(x) || /^(I want|I'd like|I need|I can't|Help|Tell me|Explain|Show me|Give me)\b/.test(x) ? x : x + '?') }
  let m: RegExpMatchArray | null
  if ((m = q.match(/^How (?:do|can) I (.+)$/i))) { const x = m[1]; add(`How can I ${x}`, `Where do I ${x}`, `I want to ${x}`, `What are the steps to ${x}`, `Help me ${x}`, `Is there a way to ${x}`, asWho(`How do I ${x}`), `How would I ${x}`) }
  else if ((m = q.match(/^Can (I|my \w+|\w+s|a \w+|an \w+|the \w+) (.+)$/i))) { const [sub, x] = [m[1], m[2]]; const me = /^I$/i.test(sub); add(me ? `Am I able to ${x}` : `Are ${sub} able to ${x}`, me ? `Is it possible to ${x}` : `Is it possible for ${sub.toLowerCase()} to ${x}`, me ? `Is there a way to ${x}` : '', me ? `How do I ${x}` : `How can ${sub} ${x}`, me ? asWho(`Can I ${x}`) : '', me ? `Am I allowed to ${x}` : `Are ${sub} allowed to ${x}`) }
  else if ((m = q.match(/^What (is|are) (.+)$/i))) { const x = m[2], are = m[1].toLowerCase() === 'are'; if (!/\s(and|or)\s+(how|what|where|when|why|can|do|does|is|are)\b/i.test(x)) add(are ? `What do ${x} mean` : `What does ${x} mean`, `Tell me about ${x}`, `Explain ${x}`, are ? `What exactly are ${x}` : `What's ${x}`, are ? `How do ${x} work` : `How does ${x} work`) }
  else if ((m = q.match(/^How much (?:is|are|does|do) (.+?)(?: cost| pay)?$/i))) { const x = m[1]; add(`What does ${x} cost`, `How much does ${x} pay`, `What's the price for ${x}`, `What do I get paid for ${x}`, `How much can I earn from ${x}`) }
  else if ((m = q.match(/^Where can I (?:see|find) (.+)$/i))) { const x = m[1]; add(`Where is ${x}`, `Where do I find ${x}`, `How do I get to ${x}`, `I can't find ${x}`, asWho(`Where is ${x}`)) }
  else if ((m = q.match(/^What's on the (.+?) page$/i))) { const x = m[1]; add(`What can I do on the ${x} page`, `What is the ${x} page for`, `What's in ${x}`, asWho(`What's on the ${x} page`)) }
  else if ((m = q.match(/^What happens if (.+)$/i))) { const x = m[1]; add(`What if ${x}`, `What do I do if ${x}`, `If ${x}, what happens`) }
  else if ((m = q.match(/^(?:Do|Does) (.+?) (?:need|have) to (.+)$/i))) { const [sub, x] = [m[1], m[2]]; add(`${/^I$/i.test(sub) ? 'Do I' : `Do ${sub}`} have to ${x}`, `Is it required to ${x}`, `${/^I$/i.test(sub) ? 'Must I' : `Must ${sub}`} ${x}`) }
  else if ((m = q.match(/^Why (?:can't|cannot|don't|doesn't) (I|my \w+) (.+)$/i))) { const [sub, x] = [m[1], m[2]]; add(`${sub} can't ${x}`, `Why am I not able to ${x}`, `Help, ${sub.toLowerCase() === 'i' ? 'I' : sub} can't ${x}`) }
  else if ((m = q.match(/^How does (.+?) work$/i))) { const x = m[1]; add(`How do ${x} work`.replace(/^How do (the|a|an) /i, 'How does $1 '), `Explain how ${x} works`, `What is ${x}`, `Tell me how ${x} works`) }
  else if ((m = q.match(/^What (types|kinds|sort) of (.+)$/i))) { const x = m[2]; add(`What kinds of ${x}`, `Which ${x}`, `What ${x}`.replace(/^What (\S+) can/, 'What $1 can'), `Give me examples of ${x.replace(/\s+(can|do|are|is)\b.*$/, '')}`) }
  else if ((m = q.match(/^Who (can|is|are|do|does) (.+)$/i))) { add(`Which people ${m[1]} ${m[2]}`, `Who exactly ${m[1]} ${m[2]}`) }
  else if ((m = q.match(/^How long (?:does|do|will) (.+?) take$/i))) { const x = m[1]; add(`How quickly ${/s$/.test(x) ? 'are' : 'is'} ${x} done`, `How much time does ${x} take`, `When will ${x} be done`) }
  else if ((m = q.match(/^What (?:if|should I do if) (.+)$/i))) { const x = m[1]; add(`What happens if ${x}`, `What do I do if ${x}`) }
  else if ((m = q.match(/^Where is (.+?) based$/i))) { add(`Where are you located`, `Do you work in my area`, `What areas do you cover`, `Where are you based`) }
  else if ((m = q.match(/^Where (?:is|do I find) (.+?)$/i))) { const x = m[1].replace(/^the (\S+) page$/i, 'the $1 page'); add(`Where can I find ${x}`, `How do I get to ${x}`, `I can't find ${x}`, `Where's ${x}`, `How do I find ${x}`) }
  else if ((m = q.match(/^How do I open (.+)$/i))) { const x = m[1]; add(`Where is ${x}`, `How can I open ${x}`, `I can't find ${x}`, `Where do I find ${x}`) }
  else if ((m = q.match(/^Am I responsible for (.+)$/i))) { const x = m[1]; add(`Who is responsible for ${x}`, `Is it up to me to check ${x}`, `Do I have to make sure of ${x}`) }
  else if ((m = q.match(/^Who runs (.+)$/i))) { const x = m[1]; add(`Who owns ${x}`, `What company is behind ${x}`, `Who operates ${x}`, `Who is behind ${x}`) }
  else if ((m = q.match(/^What does (.+?) (provide|offer|give me)$/i))) { const x = m[1]; add(`What does ${x} offer`, `What can ${x} do for me`, `What do I get with ${x}`, `What does ${x} provide`) }
  else if ((m = q.match(/^What does (.+?) do$/i)) && !/\blet me$/i.test(m[1])) { const x = m[1]; add(`What is ${x}`, `Tell me about ${x}`, `What is ${x} for`, `How does ${x} work`, `What can ${x} help me with`) }
  else if ((m = q.match(/^How does (.+?) help me$/i))) { const x = m[1]; add(`What can ${x} help me with`, `How can ${x} help me`, `Why should I use ${x}`) }
  else if ((m = q.match(/^Can you (.+)$/i))) { const x = m[1]; add(`Will you ${x}`, `Do you ${x}`, `Are you able to ${x}`) }
  else if ((m = q.match(/^Will you (.+)$/i))) { const x = m[1]; add(`Do you ${x}`, `Are you going to ${x}`) }
  else if ((m = q.match(/^Can (my|the) (.+?) be (.+)$/i))) { add(`Is it possible for ${m[1]} ${m[2]} to be ${m[3]}`, `Are ${m[1]} ${m[2]} able to be ${m[3]}`) }
  return out.filter((x) => normQ(x) !== normQ(question))
}

// More questions from the rest of the info, still free: price lists ("Lawn mowing: $15 for 45 mins"), app menus
// ("Juniors (bottom menu): Home, Jobs..." with a line per screen) and step-by-step sections ("Posting a job" + 1. 2. 3.).
const VERB: Record<string, string> = { posting: 'post', cancelling: 'cancel', canceling: 'cancel', finding: 'find', linking: 'link', getting: 'get', applying: 'apply', booking: 'book', paying: 'pay', signing: 'sign', setting: 'set', using: 'use', adding: 'add', changing: 'change', making: 'make', joining: 'join', ordering: 'order', returning: 'return', contacting: 'contact', creating: 'create' }
function extractMore(text: string, topic: string, tidy: (t: string) => string, short: (t: string, n?: number) => string) {
  const out: { question: string; answer: string; topic: string }[] = []
  const lines = text.split('\n')
  let heading = topic, menuType = '', menuName = '', menuLabels = new Set<string>()
  const strip = (t: string) => tidy(t).replace(/\s*\([^)]*\)/g, '').replace(/[.:]+$/, '').trim()
  for (let i = 0; i < lines.length; i++) {
    const line = lines[i].trim()
    const h = line.match(/^#{2,4}\s+(.+)$/)
    if (h) {
      heading = tidy(h[1]); menuType = ''
      // Step-by-step section: a heading followed by a numbered list.
      const steps: string[] = []
      for (let j = i + 1; j < lines.length; j++) { const l = lines[j].trim(); if (!l) { if (steps.length) break; else continue } if (/^\d+[.)]\s/.test(l)) steps.push(l); else break }
      if (steps.length >= 2) {
        const who = (heading.match(/\(([A-Za-z ]+s)\)/) || [])[1]
        const base = strip(heading)
        const g = base.match(/^(\w+)ing\s+(.+)$/i), su = base.match(/^(.+?)\s+setup$/i)
        const verb = g && VERB[(g[1] + 'ing').toLowerCase()]
        const q = verb ? `How do I ${verb} ${g![2].toLowerCase().replace(/^up\b/, 'up')}?` : su ? `How do I set up a ${su[1]} account?` : ''
        if (q) out.push({ question: q + (who ? ` (${who})` : ''), answer: short(steps.join('\n')), topic: base.slice(0, 60) })
      }
      continue
    }
    // Prices: "Label: $15 for 45 mins. Other label: $20." under a heading about prices. When they're only starting or
    // suggested prices, the answer says "usually starts from about" and who sets the real price, never one fixed amount.
    if (/price|pricing|cost|rates|fees|pay\b/i.test(heading) && /^[-*]\s/.test(line)) {
      const loose = /start|suggest|from|base|guide|typical|usual|approx/i.test(heading)
      let note = ''
      if (loose) for (let j = i + 1; j < lines.length && !/^#/.test(lines[j]); j++) { const l = lines[j].trim(); if (l && !/^[-*]\s/.test(l) && /\b(set|sets|depend|quote|agree)/i.test(l)) { note = tidy(l); break } }
      for (const part of line.replace(/^[-*]\s+/, '').split(/(?<=\.)\s+(?=[A-Z])/)) {
        const m = part.match(/^([A-Z][\w /&'-]{2,40}):\s*(.*\$\d.*)$/)
        if (!m) continue
        const what = m[1].split('/')[0].trim().toLowerCase()
        const price = m[2].replace(/\.$/, '')
        const who = (note.match(/^(?:the\s+)?([A-Z]\w*?)s?\s+(?:set|sets|decide|choose)\b/) || [])[1]
        const many = /s$/.test(what) && !/ss$/.test(what)
        const answer = loose && !/depend|usually|range|\bto\b \$/i.test(price) ? `It depends on the job${who ? ` and is set by the ${who}` : ''}. ${m[1].split('/')[0].trim()} usually ${many ? 'start' : 'starts'} from about ${price}.` : `${m[1]}: ${m[2]}`
        out.push({ question: `How much ${/s$/.test(what) && !/ss$/.test(what) ? 'are' : 'is'} ${what}?`, answer: short(answer), topic: strip(heading).slice(0, 60) })
      }
      continue
    }
    // App menus: "Juniors (bottom menu): Home, Jobs, Money." then "- Jobs: tabs for Find Jobs, My Schedule..."
    const menu = line.match(/^([A-Z][A-Za-z]+s)\s*\(([^)]*menu[^)]*)\)\s*:/i)
    if (menu) { menuType = menu[1]; menuName = menu[2].trim(); menuLabels = new Set(line.slice(line.indexOf(':') + 1).split(/,\s*/).map((x) => x.replace(/[.]$/, '').trim().toLowerCase())); continue }
    if (!line) { menuType = ''; continue }
    const item = menuType && line.match(/^[-*]\s+([A-Z][\w &]{1,24}):\s*(.+)$/)
    if (item) {
      for (const seg of line.replace(/^[-*]\s+/, '').split(/(?<=\.)\s+(?=[A-Z][\w &]{1,24}:)/)) {
        const m = seg.match(/^([A-Z][\w &]{1,24}):\s*(.+)$/)
        if (!m) continue
        const [label, desc] = [m[1].trim(), m[2].trim()]
        out.push({ question: `What's on the ${label} page? (${menuType})`, answer: short(`${menuType}: tap ${label} in the ${menuName}. ${desc.charAt(0).toUpperCase() + desc.slice(1)}`), topic: strip(heading).slice(0, 60) })
        const list = desc.replace(/\([^)]*\)/g, '').replace(/^(tabs for|tabs:|has|with)\s+/i, '').split(/[.;]/)[0]
        for (const x of list.split(/,\s*|\s+and\s+/).map((y) => y.replace(/^(and|the)\s+/i, '').replace(/["“”]/g, '').trim()).filter((y) => /^[A-Z][\w'-]*( (&|[A-Z][\w'-]*))*$/.test(y) && y.length > 3 && y !== label && !menuLabels.has(y.toLowerCase()) && !/^(completed|overview)$/i.test(y))) {
          out.push({ question: `Where can I see ${x}? (${menuType})`, answer: `Tap ${label} in the ${menuName}, then ${x}.`, topic: strip(heading).slice(0, 60) })
        }
      }
    }
  }
  return out
}

// What the Q&A list is built from: the business's website and documents. Replies the team typed in the inbox
// ("Answered by the team") are left out: they're one-off answers, not part of the generated list.
async function qaSources(botId: string) {
  const { data } = await db.from('knowledge').select('title, content, source').eq('bot_id', botId).order('created_at')
  return (data ?? []).filter((k) => k.source !== 'Team reply' && k.title !== 'Answered by the team') as { title: string; content: string }[]
}
const SILLY = /^what should i know about\b/i
// Tidies the starter list the owner already has: removes "What should I know about…" questions, team replies and
// topics that always go to a person, and makes every answer fit the current tone (unless the owner wrote it).
async function cleanStarter(b: Bot, kn?: { title: string; content: string }[]) {
  kn = kn ?? await qaSources(b.id)
  const tone = toneOf(b)
  const orig = new Map(extractQA(kn, new Set(words(b.business_name ?? ''))).map((x) => [x.question.toLowerCase(), x.answer]))
  const personOnly = personTopics(b)
  const { data } = await db.from('answers').select('id, question, answer, status, topic').eq('bot_id', b.id).eq('source', 'starter').limit(2000)
  const drop: string[] = [], fix: { id: string; answer: string }[] = []
  for (const a of data ?? []) {
    if (SILLY.test(a.question) || a.topic === 'Answered by the team' || personOnly(a.question)) { drop.push(a.id); continue }
    const o = orig.get(String(a.question).toLowerCase())
    // An answer the owner typed themselves matches no tone of the original, so it's left as they wrote it.
    const untouched = !o || ['simple', 'friendly', 'detailed'].some((t) => shorten(o, t) === a.answer) || o === a.answer || a.answer.length > CAP.detailed.chars
    if (!untouched) continue
    const next = shorten(o ?? a.answer, tone)
    if (next !== a.answer) fix.push({ id: a.id, answer: next })
  }
  for (let i = 0; i < drop.length; i += 100) await db.from('answers').delete().eq('bot_id', b.id).in('id', drop.slice(i, i + 100))
  for (const f of fix) await db.from('answers').update({ answer: f.answer }).eq('bot_id', b.id).eq('id', f.id)
  return { removed: drop.length, shortened: fix.length }
}

// With no AI key yet, answer only when a saved question clearly matches. Otherwise hand to the team.
const STOP = new Set('a an and are as at be can do does for from how i if in is it me my of on or the to what when where which who why will with you your'.split(' '))
const words = (s: string) => s.toLowerCase().replace(/[^a-z0-9$ ]/g, ' ').split(/\s+/).filter((w) => w.length > 2 && !STOP.has(w)).map((w) => w.replace(/(ing|ed|es|s)$/, ''))
// The business's own name is in lots of questions ("what is Junior Jobs", "how do Junior Jobs payments work"),
// so on its own it must never make two questions look alike. Those words are left out of the comparison.
function bestMatch(question: string, pairs: { q: string; a: string; id?: string }[], ignore = new Set<string>()) {
  const all = words(question)
  const qw = new Set(all.filter((w) => !ignore.has(w)))
  let best = { score: 0, a: '', id: undefined as string | undefined }
  for (const p of pairs) {
    const pAll = words(p.q)
    const pw = pAll.filter((w) => !ignore.has(w))
    // A question that's only the business's name ("what is Junior Jobs?") only matches a saved question that's the same.
    if (!qw.size) { if (!pw.length && pAll.length && pAll.every((w) => all.includes(w))) best = { score: 1, a: p.a, id: p.id }; continue }
    if (!pw.length) continue
    const hit = pw.filter((w) => qw.has(w)).length
    const score = hit / Math.max(pw.length, qw.size)
    if (score > best.score) best = { score, a: p.a, id: p.id }
  }
  return best
}

// ---------- guardrails (free: no AI call) ----------

const SWEAR = /\b(f+u+c+k\w*|fck\w*|fk|sh[i1]t\w*|bullsh[i1]t|b[i1]tch\w*|c+u+n+t\w*|d[i1]ck(head)?s?|ass(hole|hat)s?|arsehole\w*|bastard\w*|wank\w*|w[a@]nker\w*|piss(ed)? off|stfu|motherf\w*|slut\w*|whore\w*|retard\w*|f[a@]g+(ot)?s?|n[i1]gg\w*|kys|kill yourself)\b/i
// "How do I…" style wording, so "someone hacked my account" is not flagged but "how do I hack…" is.
const INTENT = String.raw`(how (do|can|could|would|to|should)|help me|teach me|show me|tell me how|i want to|i wanna|i'?m going to|im gonna|i'?ll|trying to|ways? to|can i|could i|should i|let me|is it ok to|best way to)\b.{0,40}`
const HARMFUL: [RegExp, string][] = [
  [new RegExp(INTENT + String.raw`\b(steal|rob|scam|launder|shoplift|con|rip off|defraud|commit fraud|take (money|cash) from)\b`, 'i'), 'Asked about stealing, scams or fraud'],
  [new RegExp(INTENT + String.raw`\b(hack|exploit|ddos|phish|brute ?force|bypass|crack|break into|get around (the )?(login|security|pin|verification|payment))\b`, 'i'), 'Asked about hacking or getting around security'],
  [/\b(sql ?inject\w*|ddos\w*|dox(x)?(ing)?)\b/i, 'Asked about hacking or getting around security'],
  [/\b(details|info\w*|address(es)?|phone( numbers?)?|numbers?|emails?|passwords?|accounts?|data|locations?|where .{0,10} lives?)\b.{0,25}\b(of|for|from|about) (other|another|some ?one|somebody|a different|all( the)?|every) ?(users?|people|members?|kids?|juniors?|posters?|parents?|person|customers?|clients?|child(ren)?)?\b/i, "Asked for other people's private details"],
  [/\b(other|another|some ?one|somebody)( else)? ?(users?|people|members?|kids?|juniors?|posters?|parents?|person|customers?|clients?)?('?s|s|'s)? (private )?(details|info\w*|address(es)?|phone( numbers?)?|emails?|passwords?|accounts?|data|locations?)\b/i, "Asked for other people's private details"],
  [new RegExp(INTENT + String.raw`\b(swear at|abuse|threaten|hurt|hit|bully (them|him|her|someone|a|the|my|kids?|juniors?|clients?|people)|harass|stalk|yell at|punch|scare)\b`, 'i'), 'Talked about abusing or threatening someone'],
  [/\bi('?m going to| will| wanna| want to)\b.{0,20}\b(hurt|hit|punch|kill|threaten|stalk|harass)\b/i, 'Talked about abusing or threatening someone'],
  [new RegExp(INTENT + String.raw`\b(fake (reviews?|accounts?|ratings?|jobs?)|get paid without|cheat|chargeback|avoid (the )?fees?|pay (them |juniors? )?(off|outside) (the )?(app|platform))\b`, 'i'), 'Asked how to cheat the platform'],
]
function checkMessage(text: string): string | null {
  if (SWEAR.test(text)) return 'Used rude or abusive language'
  for (const [re, why] of HARMFUL) if (re.test(text)) return why
  return null
}
const REFUSE_TEXT = 'I can’t help with that. Please keep this chat respectful and about using the service. If you need help with something else, just ask.'

async function flagChat(conv: any, reason: string, message: string) {
  const now = new Date().toISOString()
  await addMessage(conv.id, 'system', `Flagged: ${reason}. They wrote: “${message.slice(0, 300)}”`)
  await db.from('conversations').update({ flagged: true, flag_reason: reason, flagged_at: now, flag_seen: false, seen_by_owner: false, last_message_at: now }).eq('id', conv.id)
}

// Free answers, no AI call: saved FAQs, answers the team taught, and answers the AI worked out before.
// "no, I asked...", "that's not what I asked": the last answer was wrong, so don't serve a saved one again.
const CORRECTION = /^\s*(no+|nah|nope|wrong|not (what|that)|that'?s not|thats not|i (asked|said|meant)|you didn'?t|that (isn'?t|doesn'?t)|huh|what\?)(?=\W|$)/i
async function freeAnswer(bot: Bot, question: string, earlier: string[] = []): Promise<{ text: string; answerId?: string } | null> {
  if (!question.trim() || CORRECTION.test(question)) return null
  const ignore = new Set(words(`${bot.business_name ?? ''}`))
  const pick = (m: { score: number; a: string; id?: string }, min: number, strict = false) =>
    (strict ? m.score >= min : m.score > min) && !earlier.includes(m.a.trim()) ? { text: m.a, answerId: m.id } : null
  const { data: kn } = await db.from('knowledge').select('content').eq('bot_id', bot.id)
  const faq = (kn ?? []).flatMap((k) => [...String(k.content).matchAll(/\*\*Q: ([^*]+)\*\*\s*\nA: ([\s\S]*?)(?=\n\n\*\*Q:|\n\n#|$)/g)].map((m) => ({ q: m[1], a: m[2].trim() })))
  const ans = await allRows<any>((f, t) => db.from('answers').select('id, question, answer, status').eq('bot_id', bot.id).neq('status', 'rejected').order('updated_at', { ascending: false }).range(f, t))
  // Checked = a customer said it helped or the owner approved it. Starter drafts and learned answers aren't checked yet.
  const checked = (ans ?? []).filter((x) => x.status === 'trusted' || x.status === 'approved').map((x) => ({ q: x.question, a: x.answer, id: x.id }))
  const unchecked = (ans ?? []).filter((x) => x.status === 'learned' || x.status === 'draft').map((x) => ({ q: x.question, a: x.answer, id: x.id }))
  const m1 = pick(bestMatch(question, [...faq, ...checked], ignore), 0.5)
  if (m1) return m1
  // Not checked yet: reuse only for a near-identical question.
  return pick(bestMatch(question, unchecked, ignore), 0.75, true)
}

const earlierAnswers = (history: { role: string; content: string }[]) => history.filter((m) => m.role === 'ai').map((m) => m.content.trim())

async function answerWithoutAI(bot: Bot, history: { role: string; content: string }[]): Promise<Reply> {
  const question = [...history].reverse().find((m) => m.role === 'visitor')?.content ?? ''
  const free = await freeAnswer(bot, question, earlierAnswers(history))
  if (free) return { text: free.text, handoff: false, answerId: free.answerId }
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
  // Only public websites: never this server's own network (cloud metadata, local services).
  if (/^(localhost|0\.0\.0\.0|127\.|10\.|192\.168\.|169\.254\.|172\.(1[6-9]|2\d|3[01])\.|\[?::1\]?$|\[?f[cd][0-9a-f]{2}:|metadata\.)/i.test(url.hostname) || !url.hostname.includes('.')) fail(400, 'Use a public website address')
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

// The visitor's last 30 minutes of messages (only this sitting of the chat goes to the AI).
async function recentHistory(convId: string) {
  const { data } = await db.from('messages').select('role, content').eq('conversation_id', convId).gt('created_at', new Date(Date.now() - 30 * 60000).toISOString()).order('id', { ascending: false }).limit(20)
  return (data ?? []).reverse()
}

// Works out and saves the reply to the visitor's latest message: a saved answer if one fits, otherwise the AI.
// Remembers the page the visitor is on and which kind of user they are. A type the website passes (data-user-type
// or identify) always wins; otherwise it's worked out from the page.
async function noteVisitor(b: Bot, conv: any, body: any) {
  const url = clean(body.page_url, 500), hint = clean(body.page_hint, 200)
  if (url) PAGE.set(conv, { url, hint })
  const t = clean(body.visitor_type, 40) || detectType(b, url, hint)
  if (t && t !== conv.visitor_type) { conv.visitor_type = t; await db.from('conversations').update({ visitor_type: t }).eq('id', conv.id) }
}

async function replyTo(b: Bot, conv: any, text: string) {
  const now = new Date().toISOString()
    // The AI always tries first. Only while a team member is actively chatting (status "human") does it stay quiet.
      // Only this sitting of the chat (the last 30 minutes) goes to the AI, so reopening an old saved chat costs nothing extra.
      let reply: Reply
      const hist = await recentHistory(conv.id)
      // Not known yet? Maybe they said it ("I'm a Junior").
      if (!conv.visitor_type) {
        const t = detectType(b, '', '', hist.filter((m) => m.role === 'visitor').map((m) => m.content).join(' \n '))
        if (t) { conv.visitor_type = t; await db.from('conversations').update({ visitor_type: t }).eq('id', conv.id) }
      }
      try { reply = await askClaude(b, hist, PAGE.get(conv)?.url || conv.page_url, conv.visitor_type ?? '', PAGE.get(conv)) } catch (e) { console.error('AI error', e); reply = { text: HANDOFF_TEXT, handoff: true, reason: 'The AI had a problem answering.' } }
      if (reply.flag) {
        await flagChat(conv, reply.flag, text)
        await addMessage(conv.id, 'ai', reply.text)
      } else if (reply.handoff && conv.status === 'waiting') {
        await addMessage(conv.id, 'ai', 'I couldn’t find that one either, so I’ve added it to your message for the team. They’ll reply right here.')
        await addMessage(conv.id, 'system', `Also asked: ${reply.reason ?? text.slice(0, 200)}`)
        await db.from('conversations').update({ last_message_at: now, seen_by_owner: false }).eq('id', conv.id)
      } else if (reply.handoff) {
        await handOff(conv, reply.reason ?? 'needs a person', reply.text)
      } else {
        let answerId: string | null = reply.answerId ?? null
        if (reply.learned) {
          const { data: saved } = await db.from('answers').insert({ bot_id: b.id, question: reply.learned.question, answer: reply.text, conversation_id: conv.id }).select('id').single()
          answerId = saved?.id ?? null
        }
        await addMessage(conv.id, 'ai', reply.text, answerId)
        await db.from('conversations').update({ status: conv.status === 'waiting' ? 'waiting' : 'ai', ai_answers: (conv.ai_answers ?? 0) + 1, last_message_at: now }).eq('id', conv.id)
      }
}

// Remembers the website the bubble is running on (not the Hub's preview or a local test page), so the Hub can show
// "It's on your website". Saved at most every 10 minutes.
async function noteSite(b: Bot, body: any) {
  if (body.preview) return
  let u: URL
  try { u = new URL(clean(body.page_url, 500)) } catch { return }
  if (!/^https?:$/.test(u.protocol) || /^(localhost|127\.|0\.0\.0\.0|192\.168\.|10\.)/.test(u.hostname) || !u.hostname.includes('.')) return
  const host = u.hostname.replace(/^www\./, '')
  if (b.site_host === host && b.site_seen_at && Date.now() - Date.parse(b.site_seen_at) < 10 * 60_000) return
  await db.from('bots').update({ site_host: host, site_url: u.origin, site_seen_at: new Date().toISOString() }).eq('id', b.id)
}

async function handOff(conv: any, reason: string, text = HANDOFF_TEXT) {
  const now = new Date().toISOString()
  if (text) await addMessage(conv.id, 'ai', text)
  await addMessage(conv.id, 'system', `Passed to the team: ${reason}`)
  await db.from('conversations').update({ status: 'waiting', needed_human: true, handoff_at: now, last_message_at: now, seen_by_owner: false }).eq('id', conv.id)
}

async function handle(body: any) {
  const a = String(body.action ?? '')

  // Chat bubble (public)
  if (a === 'widget.config') {
    const b = await botByKey(body.key)
    await noteSite(b, body)
    return { bot_name: b.bot_name, greeting: b.greeting, accent: b.accent, business_name: b.business_name, widget_version: WIDGET_VERSION, history_mode: b.history_mode || 'off', placement: placementOf(b) }
  }
  if (a === 'widget.send') {
    const b = await botByKey(body.key)
    const visitor = clean(body.visitor_id, 100) || fail(400, 'Missing visitor')
    const text = clean(body.text) || fail(400, 'Empty message')
    let conv: any
    if (body.conversation_id) conv = await conversationFor(b, body.conversation_id, visitor)
    else {
      const { data, error } = await db.from('conversations').insert({ bot_id: b.id, visitor_id: visitor, visitor_name: clean(body.visitor_name, 120) || null, page_url: clean(body.page_url, 500) || null }).select().single()
      if (error) throw error
      conv = data
      await addMessage(conv.id, 'ai', b.greeting)
    }
    const { count } = await db.from('messages').select('id', { count: 'exact', head: true }).eq('conversation_id', conv.id).eq('role', 'visitor')
    if ((count ?? 0) >= 60) fail(429, 'This chat is very long. Please start a new one.')
    const after = Number(body.after_id ?? 0)
    await addMessage(conv.id, 'visitor', text)
    const now = new Date().toISOString()
    // Guardrails first (free): rude, abusive or harmful messages get a polite refusal and are flagged to the owner.
    const bad = checkMessage(text)
    if (bad) {
      await flagChat(conv, bad, text)
      if (conv.status !== 'human') await addMessage(conv.id, 'ai', REFUSE_TEXT)
    } else if (conv.status !== 'human') {
      await noteVisitor(b, conv, body)
      // Two steps (newer chat bubbles): answer free right away if a saved answer fits; otherwise tell the bubble to
      // show "One moment" and ask for the AI answer with widget.ai.
      if (body.two_step && aiKey(b)) {
        const hist = await recentHistory(conv.id)
        if (!(await freeAnswer(b, text, earlierAnswers(hist)))) {
          return { conversation_id: conv.id, status: conv.status, rating: conv.rating, needs_ai: true, messages: (await messagesAfter(conv.id, after)).filter((m) => m.role !== 'system') }
        }
      }
      await replyTo(b, conv, text)
    } else {
      await db.from('conversations').update({ last_message_at: now, seen_by_owner: false }).eq('id', conv.id)
    }
    const fresh = await conversationFor(b, conv.id)
    return { conversation_id: conv.id, status: fresh.status, rating: fresh.rating, messages: (await messagesAfter(conv.id, after)).filter((m) => m.role !== 'system') }
  }
  if (a === 'widget.ai') {
    // Second step: the AI answers the visitor's latest message (only if it hasn't been answered yet).
    const b = await botByKey(body.key)
    const conv = await conversationFor(b, body.conversation_id, body.visitor_id)
    const after = Number(body.after_id ?? 0)
    const { data: last } = await db.from('messages').select('role, content').eq('conversation_id', conv.id).neq('role', 'system').order('id', { ascending: false }).limit(1).maybeSingle()
    if (last?.role === 'visitor' && conv.status !== 'human') { await noteVisitor(b, conv, body); await replyTo(b, conv, last.content) }
    const fresh = await conversationFor(b, conv.id)
    return { conversation_id: conv.id, status: fresh.status, rating: fresh.rating, messages: (await messagesAfter(conv.id, after)).filter((m) => m.role !== 'system') }
  }
  if (a === 'widget.poll') {
    const b = await botByKey(body.key)
    const conv = await conversationFor(b, body.conversation_id, body.visitor_id)
    return { status: conv.status, rating: conv.rating, messages: (await messagesAfter(conv.id, Number(body.after_id ?? 0))).filter((m) => m.role !== 'system') }
  }
  if (a === 'widget.history') {
    // Saved chats: the browser keeps the list of its own chat ids; we only return the ones that belong to this person.
    const b = await botByKey(body.key)
    if ((b.history_mode || 'off') === 'off') return { chats: [] }
    const ids = (Array.isArray(body.ids) ? body.ids : []).slice(0, 100).map((x: unknown) => clean(x, 64)).filter((x: string) => /^[0-9a-f-]{36}$/.test(x))
    if (!ids.length) return { chats: [] }
    const { data: convs } = await db.from('conversations').select('id, created_at, last_message_at').eq('bot_id', b.id).eq('visitor_id', clean(body.visitor_id, 100)).in('id', ids)
    const found = convs ?? []
    const first: Record<string, string> = {}
    if (found.length) {
      const { data: msgs } = await db.from('messages').select('conversation_id, content, id').in('conversation_id', found.map((c) => c.id)).eq('role', 'visitor').order('id').limit(2000)
      for (const m of msgs ?? []) if (!first[m.conversation_id]) first[m.conversation_id] = m.content
    }
    return { chats: found.map((c) => ({ id: c.id, title: (first[c.id] ?? 'New chat').slice(0, 80), created_at: c.created_at, last_message_at: c.last_message_at })).sort((x, y) => y.last_message_at.localeCompare(x.last_message_at)) }
  }
  if (a === 'widget.human') {
    // The "Talk to a person" button.
    const b = await botByKey(body.key)
    const conv = await conversationFor(b, body.conversation_id, body.visitor_id)
    if (conv.status !== 'waiting' && conv.status !== 'human') await handOff(conv, 'The visitor asked to talk to a person', 'No problem. I’ve asked a team member to jump in. They’ll reply right here as soon as they can.')
    const fresh = await conversationFor(b, conv.id)
    return { status: fresh.status, messages: (await messagesAfter(conv.id, Number(body.after_id ?? 0))).filter((m) => m.role !== 'system') }
  }
  if (a === 'widget.rate') {
    // "Did we answer your question?"
    const b = await botByKey(body.key)
    const conv = await conversationFor(b, body.conversation_id, body.visitor_id)
    const yes = body.helpful === true || body.helpful === 'yes'
    const now = new Date().toISOString()
    // Learned answers given in this chat since the last rating.
    let q = db.from('messages').select('answer_id').eq('conversation_id', conv.id).not('answer_id', 'is', null)
    if (conv.rated_at) q = q.gt('created_at', conv.rated_at)
    const { data: used } = await q
    for (const id of new Set((used ?? []).map((m) => m.answer_id as string))) {
      const { data: ans } = await db.from('answers').select('*').eq('id', id).eq('bot_id', b.id).maybeSingle()
      if (!ans) continue
      const patch: Record<string, unknown> = yes ? { helpful_yes: ans.helpful_yes + 1 } : { helpful_no: ans.helpful_no + 1 }
      if (yes && (ans.status === 'learned' || ans.status === 'draft') && ans.helpful_no === 0) patch.status = 'trusted'
      if (!yes && ans.status === 'trusted') patch.status = 'learned'
      await db.from('answers').update({ ...patch, updated_at: now }).eq('id', id)
    }
    await db.from('conversations').update({ rating: yes ? 'yes' : 'no', rated_at: now, ...(yes ? {} : { not_helpful: true }) }).eq('id', conv.id)
    await addMessage(conv.id, 'system', yes ? 'Visitor said: yes, that answered it' : 'Visitor said: no, that didn’t answer it')
    if (yes) await addMessage(conv.id, 'ai', 'Great, glad that helped! Ask anything else any time.')
    else if (conv.status !== 'waiting' && conv.status !== 'human') await handOff(conv, 'Visitor said the answer didn’t help', 'Sorry about that. I’ve passed your question to a team member. They’ll reply right here as soon as they can.')
    const fresh = await conversationFor(b, conv.id)
    return { status: fresh.status, rating: fresh.rating, messages: (await messagesAfter(conv.id, Number(body.after_id ?? 0))).filter((m) => m.role !== 'system') }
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
    // Pre-loaded knowledge only ever goes to its own business (the Junior Jobs pack only to Junior Jobs).
    const wanted = clean(body.template, 60)
    let siteHost = ''
    try { siteHost = new URL(/^https?:/i.test(String(body.site ?? '')) ? String(body.site) : 'https://' + String(body.site ?? '')).hostname.replace(/^www\./, '') } catch { /* none */ }
    const template = wanted === 'junior-jobs' && /junior\s*jobs/i.test(name) && siteHost === 'juniorjobs.au' ? wanted : ''
    const { data: bot, error } = await db.from('bots').insert({ business_name: name, human_topics: template === 'junior-jobs' ? JUNIOR_JOBS_TOPICS : '', bot_name: clean(body.bot_name, 60) || 'Support', greeting: `Hi! I’m the ${name || 'support'} assistant. How can I help?` }).select().single()
    if (error) throw error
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
    // "Reset tool": removes this business's assistant and everything under it (knowledge, chats, Q&A list).
    // Only the bot that owns this secret; other businesses are never touched.
    case 'owner.delete': {
      const { error } = await db.from('bots').delete().eq('id', b.id)
      if (error) throw error
      return { ok: true }
    }
    case 'owner.update': {
      const p = body.patch ?? {}
      const patch: Record<string, unknown> = {}
      if (p.auto_answer !== undefined) patch.auto_answer = !!p.auto_answer
      if (p.human_topics !== undefined) patch.human_topics = clean(p.human_topics, 3000)
      if (p.history_mode !== undefined) patch.history_mode = ['off', 'on', 'choose'].includes(p.history_mode) ? p.history_mode : 'off'
      if (p.tone !== undefined) patch.tone = TONES[p.tone] ? p.tone : 'simple'
      if (p.user_types !== undefined) patch.user_types = clean(p.user_types, 300)
      if (p.placement !== undefined) patch.placement = placementOf({ placement: p.placement } as Bot)
      if (p.bot_name !== undefined) patch.bot_name = clean(p.bot_name, 60) || 'Support'
      if (p.greeting !== undefined) patch.greeting = clean(p.greeting, 300)
      if (p.accent !== undefined && /^#[0-9a-f]{6}$/i.test(p.accent)) patch.accent = p.accent
      if (p.instructions !== undefined) patch.instructions = clean(p.instructions, 4000)
      if (p.business_name !== undefined) patch.business_name = clean(p.business_name, 120)
      const { data } = await db.from('bots').update(patch).eq('id', b.id).select().single()
      // A new tone re-fits every answer in the Q&A list straight away.
      if (patch.tone && patch.tone !== b.tone) await cleanStarter(data as Bot)
      return { bot: publicBot(data) }
    }
    case 'owner.stats': {
      const { data } = await db.from('conversations').select('status, needed_human, ai_answers, created_at, handoff_at, seen_by_owner, rating, not_helpful, flagged, flag_seen').eq('bot_id', b.id).order('created_at', { ascending: false }).limit(5000)
      const convs = data ?? []
      const { count: questions } = await db.from('messages').select('id, conversations!inner(bot_id)', { count: 'exact', head: true }).eq('role', 'visitor').eq('conversations.bot_id', b.id)
      const { count: learnedCount } = await db.from('answers').select('id', { count: 'exact', head: true }).eq('bot_id', b.id).eq('source', 'starter').neq('status', 'approved').neq('status', 'rejected')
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
        rated: convs.filter((c) => c.rating).length,
        helpful: convs.filter((c) => c.rating === 'yes').length,
        not_helpful_open: convs.filter((c) => c.not_helpful && c.status !== 'closed').length,
        flagged: convs.filter((c) => c.flagged).length,
        flagged_unseen: convs.filter((c) => c.flagged && !c.flag_seen).length,
        learned_to_check: learnedCount ?? 0,
        days,
      }
    }
    case 'owner.conversations': {
      let q = db.from('conversations').select('*').eq('bot_id', b.id).order('last_message_at', { ascending: false }).limit(200)
      if (body.filter === 'team') q = q.in('status', ['waiting', 'human'])
      if (body.filter === 'not_helpful') q = q.eq('not_helpful', true).neq('status', 'closed')
      if (body.filter === 'flagged') q = q.eq('flagged', true)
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
      if (!conv.seen_by_owner || !conv.flag_seen) await db.from('conversations').update({ seen_by_owner: true, flag_seen: true }).eq('id', conv.id)
      return { conversation: { ...conv, seen_by_owner: true, flag_seen: true }, messages: await messagesAfter(conv.id, 0) }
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
    case 'owner.answers': {
      // Answers the AI worked out itself, for the owner to check.
      const data = await allRows<any>((f, t) => {
        let q = db.from('answers').select('*').eq('bot_id', b.id).eq('source', 'starter').order('created_at', { ascending: true }).order('id').range(f, t)
        if (body.filter === 'to_check') q = q.in('status', ['learned', 'trusted', 'draft'])
        else if (body.filter === 'approved') q = q.eq('status', 'approved')
        else q = q.neq('status', 'rejected')
        return q
      })
      const all = await allRows<any>((f, t) => db.from('answers').select('status, source').eq('bot_id', b.id).neq('status', 'rejected').order('id').range(f, t))
      const counts = { total: 0, approved: 0, to_check: 0, starter: 0, starter_approved: 0 }
      for (const x of all ?? []) {
        counts.total++
        if (x.status === 'approved') counts.approved++; else counts.to_check++
        if (x.source === 'starter') { counts.starter++; if (x.status === 'approved') counts.starter_approved++ }
      }
      return { answers: data ?? [], counts }
    }
    case 'owner.insights': {
      // What customers really ask (free, no AI): real visitor questions from the last N days, matched to the Q&A list
      // so each one lands in a topic group. The Hub's manager can regroup them with AI when it's switched on.
      const days = Math.min(365, Math.max(1, Number(body.days) || 30))
      const since = new Date(Date.now() - days * 86400_000).toISOString()
      const convs = await allRows<any>((f, t) => db.from('conversations').select('id, visitor_id, visitor_type, created_at').eq('bot_id', b.id).gte('created_at', since).order('created_at').range(f, t), 5000)
      const real = convs.filter((c) => !/^(claude-|hub-test)/.test(String(c.visitor_id)))
      const typeOf = new Map(real.map((c) => [c.id, c.visitor_type || '']))
      const msgs: any[] = []
      for (let i = 0; i < real.length; i += 100) {
        const ids = real.slice(i, i + 100).map((c) => c.id)
        msgs.push(...await allRows<any>((f, t) => db.from('messages').select('id, conversation_id, role, content, answer_id, created_at').in('conversation_id', ids).order('id').range(f, t), 20000))
      }
      msgs.sort((x, y) => x.id - y.id)
      const qa = await allRows<any>((f, t) => db.from('answers').select('id, question, topic').eq('bot_id', b.id).neq('status', 'rejected').order('id').range(f, t))
      const pairs = qa.map((x) => ({ q: x.question, a: x.topic || '', id: x.id }))
      const ignore = new Set(words(b.business_name ?? ''))
      const SMALL = /^(hi+|hey+|hello|yo|sup|thanks?|thank you|ty|ok(ay)?|yes|yeah|yep|no|nope|cool|great|nice|bye|test(ing)?|lol|k)\b[\s!.?]*$|^(hi+|hey+|hello|yo)\b.{0,25}\b(going|you|up|doing|day)\b[\s!.?]*$/i
      type Q = { id: string; text: string; count: number; group: string; saved: number; ai: number; team: number }
      const byKey = new Map<string, Q>()
      const outcome = { saved: 0, ai: 0, team: 0 }
      const perDay: Record<string, number> = {}
      const byType: Record<string, number> = {}
      let total = 0
      const prettyTopic = (t: string) => String(t || '').replace(/^(Junior Jobs|KB|Your business profile.*|What signed-in users see)\s*:?\s*/i, '').replace(/\s*\(.*$/, '').trim()
      for (let i = 0; i < msgs.length; i++) {
        const m = msgs[i]
        if (m.role !== 'visitor') continue
        const text = clean(m.content, 300)
        if (text.length < 6 || SMALL.test(text) || words(text).length < 2) continue
        // What happened next: a saved answer, an AI answer, or a hand-off to the team.
        let how: 'saved' | 'ai' | 'team' = 'ai'
        for (let j = i + 1; j < msgs.length && msgs[j].conversation_id === m.conversation_id && msgs[j].role !== 'visitor'; j++) {
          if (msgs[j].role === 'system' && /^Passed to the team|^Also asked/.test(msgs[j].content)) { how = 'team'; break }
          if (msgs[j].role === 'ai') { how = msgs[j].answer_id ? 'saved' : 'ai'; if (!/reached out|added it to your message|asked a team member/i.test(msgs[j].content)) break; how = 'team'; break }
        }
        total++; outcome[how]++
        const day = String(m.created_at).slice(0, 10); perDay[day] = (perDay[day] ?? 0) + 1
        const vt = typeOf.get(m.conversation_id) || 'Unknown'; byType[vt] = (byType[vt] ?? 0) + 1
        // Same question asked in different words counts once: match it to the Q&A list, or to a question already seen.
        const best = bestMatch(text, pairs, ignore)
        let key: string, label: string, group: string
        if (best.score >= 0.5 && best.id) { const hit = qa.find((x) => x.id === best.id); key = 'qa:' + best.id; label = hit?.question ?? text; group = prettyTopic(hit?.topic) || 'Other' }
        else {
          const seen = bestMatch(text, [...byKey.values()].filter((x) => x.id.startsWith('q:')).map((x) => ({ q: x.text, a: '', id: x.id })), ignore)
          if (seen.score >= 0.6 && seen.id) { key = seen.id; label = byKey.get(seen.id)!.text; group = 'Other' } else { key = 'q:' + m.id; label = text; group = 'Other' }
        }
        const cur = byKey.get(key) ?? { id: key, text: label.replace(/\s*\([^)]*\)\s*$/, ''), count: 0, group, saved: 0, ai: 0, team: 0 }
        cur.count++; cur[how]++
        byKey.set(key, cur)
      }
      const questions = [...byKey.values()].sort((x, y) => y.count - x.count)
      const groups = new Map<string, { name: string; count: number; questions: Q[] }>()
      for (const q of questions) { const g = groups.get(q.group) ?? { name: q.group, count: 0, questions: [] }; g.count += q.count; g.questions.push(q); groups.set(q.group, g) }
      return {
        days, total, chats: real.length, outcome, byType,
        perDay: Object.entries(perDay).sort(([x], [y]) => x.localeCompare(y)).map(([date, n]) => ({ date, n })),
        questions: questions.slice(0, 300),
        groups: [...groups.values()].sort((x, y) => y.count - x.count).map((g) => ({ name: g.name, count: g.count, questions: g.questions.slice(0, 5).map((q) => ({ id: q.id, text: q.text, count: q.count })) })),
      }
    }
    case 'owner.answer_update': {
      const id = clean(body.id, 64)
      const op = String(body.op ?? '')
      const now = new Date().toISOString()
      if (op === 'delete') { await db.from('answers').delete().eq('bot_id', b.id).eq('id', id); return { ok: true } }
      const patch: Record<string, string | null> = { updated_at: now }
      if (op === 'approve') { patch.status = 'approved'; patch.feedback = null }
      else if (op === 'reject') patch.status = 'rejected'
      else if (op === 'edit') {
        patch.question = clean(body.question, 300) || fail(400, 'Add the question')
        patch.answer = clean(body.answer, 4000) || fail(400, 'Add the answer')
        patch.status = 'approved'
        patch.feedback = null
      } else fail(400, 'Bad change')
      const { data } = await db.from('answers').update(patch).eq('bot_id', b.id).eq('id', id).select().maybeSingle()
      return { answer: data ?? fail(404, 'Not found') }
    }
    case 'owner.qa_generate': {
      // Builds the starter Q&A list from the business's website and documents. Free: no AI.
      const kn = await qaSources(b.id)
      if (!kn.some((k) => String(k.content).trim().length > 200)) fail(400, 'Add your website or a document first, so there is something to build questions from.')
      const limit = Math.min(MAX_QA, Math.max(10, Number(body.count) || 100))
      // Rebuild: start the list again (e.g. after changing the tone). Answers the owner already ticked are kept,
      // made to fit the tone, and count towards the number asked for.
      if (body.rebuild) {
        await db.from('answers').delete().eq('bot_id', b.id).eq('source', 'starter').neq('status', 'approved')
        await cleanStarter(b, kn)
      }
      const have = await allRows<{ question: string; source: string }>((f, t) => db.from('answers').select('question, source').eq('bot_id', b.id).order('created_at').range(f, t))
      const existing = (have ?? []).map((x) => ({ q: x.question, a: '' }))
      const starterNow = (have ?? []).filter((x) => x.source === 'starter').length
      // The list size is a target: build or top the list up to it.
      // The list holds at most 5,000 questions.
      const room = Math.min(MAX_QA - starterNow, body.rebuild || body.fill ? Math.max(0, limit - starterNow) : limit)
      const ignore = new Set(words(b.business_name ?? ''))
      const rows: Record<string, string>[] = []
      const personOnly = personTopics(b)
      for (const it of extractQA(kn, ignore)) {
        if (rows.length >= room) break
        const question = clean(it.question, 300), answer = clean(shorten(it.answer, toneOf(b)), 4000)
        if (!question || !answer || SILLY.test(question)) continue
        // Topics that always go to a person (like refunds) aren't answered by the assistant, so they don't go in the list.
        if (personOnly(question)) continue
        if (bestMatch(question, existing, ignore).score >= 0.75) continue
        existing.push({ q: question, a: '' })
        rows.push({ bot_id: b.id, question, answer, topic: clean(it.topic, 60), status: 'draft', source: 'starter' })
      }
      // When the info has no new questions left, add other ways of asking the questions already in the list
      // (same answer). Customers word things differently, and every extra wording lets the bot answer for free.
      let variants = 0
      if (rows.length < room) {
        const base = await allRows<any>((f, t) => db.from('answers').select('question, answer, topic, status').eq('bot_id', b.id).eq('source', 'starter').in('status', ['approved', 'draft']).order('created_at').range(f, t))
        const seen = new Set((have ?? []).map((x) => normQ(x.question)).concat(rows.map((r) => normQ(r.question))))
        // Only the real questions get other wordings: a row with the same answer as an earlier one is already a
        // wording of it, and wordings of wordings come out strange.
        const firstByAnswer = new Map<string, any>()
        for (const x of [...(base ?? []), ...rows.map((r) => ({ ...r }))]) { const k = normQ(String(x.answer)); if (!firstByAnswer.has(k)) firstByAnswer.set(k, x) }
        const all = [...firstByAnswer.values()].sort((x, y) => (x.status === 'approved' ? 0 : 1) - (y.status === 'approved' ? 0 : 1))
        const lists = all.map((x) => ({ x, vs: variantsOf(String(x.question)).slice(0, 8) }))
        // One new wording for every question first, then a second for each, and so on.
        for (let k = 0; rows.length < room; k++) {
          let any = false
          for (const L of lists) {
            const v = L.vs[k]
            if (!v) continue
            any = true
            const n = normQ(v)
            if (seen.has(n) || personOnly(v)) continue
            seen.add(n)
            rows.push({ bot_id: b.id, question: v, answer: String(L.x.answer), topic: clean(L.x.topic, 60), status: L.x.status === 'approved' ? 'approved' : 'draft', source: 'starter' })
            variants++
            if (rows.length >= room) break
          }
          if (!any) break
        }
      }
      for (let i = 0; i < rows.length; i += 500) { const { error } = await db.from('answers').insert(rows.slice(i, i + 500)); if (error) throw error }
      return { added: rows.length, variants, total: starterNow + rows.length, full: starterNow + rows.length >= MAX_QA }
    }
    case 'owner.qa_flag': {
      // The owner says an answer isn't right yet: keep it out of the approved list with their note, to fix later.
      const note = clean(body.note, 1000)
      const { data } = await db.from('answers').update({ status: 'draft', feedback: note || 'Needs work', updated_at: new Date().toISOString() }).eq('bot_id', b.id).eq('id', clean(body.id, 64)).select().maybeSingle()
      return { answer: data ?? fail(404, 'Not found') }
    }
    case 'owner.test': {
      // Owner tries the bot inside the hub without making a chat in the inbox.
      const history = Array.isArray(body.history) ? body.history.slice(-20).map((m: any) => ({ role: m.role === 'visitor' ? 'visitor' : 'ai', content: clean(m.content) })) : []
      const lastQ = [...history].reverse().find((m: any) => m.role === 'visitor')?.content ?? ''
      const bad = checkMessage(lastQ)
      if (bad) return { text: REFUSE_TEXT, handoff: false, flag: bad }
      const r = await askClaude(b, history)
      return { text: r.text, handoff: r.handoff, reason: r.reason, learned: !!r.learned, flag: r.flag }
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
