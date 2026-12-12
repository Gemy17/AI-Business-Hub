// Refining AI backend: the managers that check each AI tool's work before the owner sees it.
// Its own Edge Function (separate from "support" and "tutorial"), deployed with "Verify JWT" OFF.
// Owner actions need the tool's owner secret, the same one the Hub already holds.
//
// Most checking happens for free in the Hub (src/tools/support/manager.ts). This function only:
//   - gives the Hub the business's knowledge to check against,
//   - saves the fixes the manager made (without approving anything: the owner still has the last word),
//   - asks a small AI model about the few Q&As the free checks couldn't settle (Support AI only).
import { createClient } from 'npm:@supabase/supabase-js@2'
import Anthropic from 'npm:@anthropic-ai/sdk'

function serverKey() {
  const legacy = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')
  if (legacy) return legacy
  try { const keys = JSON.parse(Deno.env.get('SUPABASE_SECRET_KEYS') ?? '{}'); return keys.default ?? Object.values(keys)[0] } catch { return '' }
}
const db = createClient(Deno.env.get('SUPABASE_URL')!, serverKey() as string, { auth: { persistSession: false } })
// The low-cost model ($0.10 in / $0.50 out per million tokens). A whole review is usually well under one cent.
const MODEL = 'claude-haiku-5-5'
const PRICE_IN = 0.10 / 1e6, PRICE_OUT = 0.50 / 1e6, PRICE_CACHE_READ = 0.005 / 1e6, PRICE_CACHE_WRITE = 0.125 / 1e6
const MAX_ITEMS = 150
const MAX_KNOWLEDGE = 200_000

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

const TONES: Record<string, string> = {
  simple: 'Happy and simple: 1 or 2 short sentences, about 25 words or fewer (at most 170 characters). Short everyday words.',
  friendly: 'Friendly and clear: 2 to 4 short sentences (at most 360 characters).',
  detailed: 'Detailed: explain fully, with the steps (at most 900 characters).',
}

const reviewSchema = {
  type: 'object',
  properties: {
    results: {
      type: 'array',
      items: {
        type: 'object',
        properties: {
          id: { type: 'string' },
          verdict: { type: 'string', enum: ['good', 'fix', 'remove'] },
          question: { type: 'string' },
          answer: { type: 'string' },
          note: { type: 'string' },
        },
        required: ['id', 'verdict', 'question', 'answer', 'note'],
        additionalProperties: false,
      },
    },
    suggestions: {
      type: 'array',
      items: {
        type: 'object',
        properties: { question: { type: 'string' }, answer: { type: 'string' } },
        required: ['question', 'answer'],
        additionalProperties: false,
      },
    },
  },
  required: ['results', 'suggestions'],
  additionalProperties: false,
}

const insightsSchema = {
  type: 'object',
  properties: {
    groups: {
      type: 'array',
      items: {
        type: 'object',
        properties: { name: { type: 'string' }, question_ids: { type: 'array', items: { type: 'string' } }, top_question: { type: 'string' } },
        required: ['name', 'question_ids', 'top_question'],
        additionalProperties: false,
      },
    },
  },
  required: ['groups'],
  additionalProperties: false,
}

function managerPrompt(b: Bot, suggest: number) {
  const tone = TONES[b.tone] ?? TONES.simple
  return `You are the Support AI manager for "${b.business_name}". Support AI is a customer-help chat bubble on this business's website. It keeps a Q&A list: questions customers ask, with answers it gives straight away. Your only job is to make that list excellent before the owner sees it, so the owner doesn't have to fix it.

A good Q&A:
- The question is one a real customer of THIS business would type into a help chat, in their own everyday words (e.g. "How do I cancel a job?", "Is it safe for my son?"). Not a heading, not a label, not "What should I know about...".
- It is about this business, not general knowledge.
- The answer is true to the business knowledge above. Every fact, number, price, name and step must be in the knowledge. Never invent anything.
- The answer actually answers the question, with the most useful thing first (where to tap, what happens).
- Tone: ${tone}
- Plain text. No markdown, no "A:", no emoji.
- Prices and pay: if the knowledge says prices are suggested, starting prices, or set by someone (like the person posting the job), never give one fixed amount as what they'll pay. Say it depends on the job and who sets it, then give the usual range from the knowledge, or "usually starts from about $X" if the knowledge only gives a starting price. Never invent a range.
${b.user_types ? `- Customers are: ${b.user_types}. If the answer differs by type, the question should say which type ("As a Parent, ...").` : ''}
${b.human_topics ? `- These always go to a person, so they must not be in the list (verdict "remove"): ${b.human_topics.replace(/\n+/g, '; ')}` : ''}

For each item you get the free checker's concerns. For each one return:
- verdict "good" if it is fine as it is (copy question and answer unchanged),
- verdict "fix" with the improved question and/or answer (only using facts from the knowledge),
- verdict "remove" if it can't be made good from the knowledge, or customers wouldn't ask it.
- note: one short plain sentence for the owner saying what you changed or why (e.g. "Made the answer match the website: it's $15, not $20."). Empty for "good".
${suggest > 0 ? `Also look at the list of questions already in the Q&A list. Suggest up to ${suggest} important questions customers would really ask that are missing and that the knowledge answers clearly (especially safety and trust, cancelling, costs and how-to). Give each a short answer in the tone above. Suggest none rather than weak ones.` : 'Return an empty suggestions list.'}`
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
    case 'support.ai': {
      // Only the Q&As the free checks couldn't settle. One request, Haiku, knowledge cached.
      const apiKey = Deno.env.get('ANTHROPIC_API_KEY') ?? ''
      if (!apiKey) fail(503, 'The AI isn’t switched on yet.')
      const items = (Array.isArray(body.items) ? body.items : []).slice(0, MAX_ITEMS).map((x: any) => ({
        id: clean(x.id, 64), question: clean(x.question, 300), answer: clean(x.answer, 1500),
        concerns: (Array.isArray(x.concerns) ? x.concerns : []).slice(0, 6).map((c: unknown) => clean(c, 160)),
      })).filter((x: any) => x.id && x.question)
      const suggest = Math.max(0, Math.min(10, Number(body.suggest) || 0))
      if (!items.length && !suggest) return { results: [], suggestions: [], cost: 0 }
      const docs = await knowledge(b.id)
      let kn = ''
      for (const d of docs) { if (kn.length > MAX_KNOWLEDGE) break; kn += `\n## ${d.title}\n${d.content}\n` }
      const questions = (Array.isArray(body.questions) ? body.questions : []).slice(0, 1000).map((q: unknown) => '- ' + clean(q, 200)).join('\n')
      const client = new Anthropic({ apiKey })
      const res: any = await client.beta.messages.create({
        model: MODEL,
        max_tokens: 16000,
        output_config: { effort: 'low', format: { type: 'json_schema', schema: reviewSchema } },
        system: [
          { type: 'text', text: `<knowledge>${kn.slice(0, MAX_KNOWLEDGE)}</knowledge>`, cache_control: { type: 'ephemeral' } },
          { type: 'text', text: managerPrompt(b, suggest) },
        ],
        messages: [{ role: 'user', content: `<items>\n${JSON.stringify(items)}\n</items>${suggest ? `\n<already_in_the_list>\n${questions}\n</already_in_the_list>` : ''}` }],
      } as any)
      const u = res.usage ?? {}
      const cost = (u.input_tokens ?? 0) * PRICE_IN + (u.output_tokens ?? 0) * PRICE_OUT + (u.cache_read_input_tokens ?? 0) * PRICE_CACHE_READ + (u.cache_creation_input_tokens ?? 0) * PRICE_CACHE_WRITE
      if (res.stop_reason === 'refusal') return { results: [], suggestions: [], cost }
      const text = (res.content ?? []).filter((x: any) => x.type === 'text').map((x: any) => x.text).join('')
      let out: any = {}
      try { out = JSON.parse(text) } catch { /* below */ }
      const ids = new Set(items.map((x: any) => x.id))
      const results = (Array.isArray(out.results) ? out.results : []).filter((r: any) => ids.has(r.id)).map((r: any) => ({
        id: r.id, verdict: ['good', 'fix', 'remove'].includes(r.verdict) ? r.verdict : 'good', question: clean(r.question, 300), answer: clean(r.answer, 4000), note: clean(r.note, 300),
      }))
      const suggestions = (Array.isArray(out.suggestions) ? out.suggestions : []).slice(0, suggest).map((s: any) => ({ question: clean(s.question, 300), answer: clean(s.answer, 4000) })).filter((s: any) => s.question && s.answer)
      return { results, suggestions, cost: Math.round(cost * 1e6) / 1e6 }
    }
    case 'support.insights': {
      // Groups real customer questions by topic for the Insights page. One small Haiku request; the Hub caches
      // the result and only asks again when there are new questions.
      const apiKey = Deno.env.get('ANTHROPIC_API_KEY') ?? ''
      if (!apiKey) fail(503, 'The AI isn’t switched on yet.')
      const qs = (Array.isArray(body.questions) ? body.questions : []).slice(0, 300)
        .map((x: any) => ({ id: clean(x.id, 64), text: clean(x.text, 300), count: Math.max(1, Number(x.count) || 1) }))
        .filter((x: any) => x.id && x.text)
      if (!qs.length) return { groups: [], cost: 0 }
      const client = new Anthropic({ apiKey })
      const res: any = await client.beta.messages.create({
        model: MODEL,
        max_tokens: 8000,
        output_config: { effort: 'low', format: { type: 'json_schema', schema: insightsSchema } },
        system: `You are the Support AI manager for "${b.business_name}". You get the real questions customers asked its help chat, each with how many times it was asked. Group them by what the customer wanted, into at most 10 groups. Each group gets a short plain name of 1 to 4 words that the owner will understand (e.g. "Cancelling a job", "Pay and prices", "Safety and trust"). Every question id goes in exactly one group; put stray ones in "Other". For each group, top_question is the most asked question in it, written as one clear customer question.`,
        messages: [{ role: 'user', content: JSON.stringify(qs) }],
      } as any)
      const u = res.usage ?? {}
      const cost = (u.input_tokens ?? 0) * PRICE_IN + (u.output_tokens ?? 0) * PRICE_OUT
      if (res.stop_reason === 'refusal') return { groups: [], cost }
      let out: any = {}
      try { out = JSON.parse((res.content ?? []).filter((x: any) => x.type === 'text').map((x: any) => x.text).join('')) } catch { /* below */ }
      const ids = new Set(qs.map((x: any) => x.id))
      const used = new Set<string>()
      const groups = (Array.isArray(out.groups) ? out.groups : []).map((g: any) => ({
        name: clean(g.name, 60) || 'Other',
        question_ids: (Array.isArray(g.question_ids) ? g.question_ids : []).map((x: unknown) => String(x)).filter((x: string) => ids.has(x) && !used.has(x) && used.add(x)),
        top_question: clean(g.top_question, 300),
      })).filter((g: any) => g.question_ids.length)
      // Anything the AI left out still counts, under Other.
      const left = qs.filter((x: any) => !used.has(x.id)).map((x: any) => x.id)
      if (left.length) { const other = groups.find((g: any) => g.name === 'Other'); if (other) other.question_ids.push(...left); else groups.push({ name: 'Other', question_ids: left, top_question: '' }) }
      return { groups, cost: Math.round(cost * 1e6) / 1e6 }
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
