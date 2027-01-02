import { applyVoice, fill, vars, writePost, type Ctx } from '../brain'
import { upcoming, type SeasonEvent } from '../kb/seasons'
import type { Pillar } from '../kb/playbooks'
import type { Voice } from '../store'

/*
 * Turns what the owner typed ("20% off lawn mowing until Friday", "we just finished a deck in Hornsby") into a post.
 * It keeps the owner's own words and only adds facts the Hub already knows about THIS business (name, area, link,
 * services, tips). It never makes up prices, reviews or dates: when something is missing, `ask` says what to tell it.
 */

export type Kind = 'offer' | 'event' | 'hiring' | 'notice' | 'giveaway' | 'news' | 'result' | 'proof' | 'tip' | 'question' | 'team' | 'thanks' | 'intro' | 'service' | 'any'
export interface Written { text: string; template: string; pillar: Pillar; headline?: string; sub?: string; design?: string; event?: string; /** When the event starts, and how many days before it to post. */ on?: { start: Date; lead: number }; ask?: string }

export const cap = (s: string) => s.charAt(0).toUpperCase() + s.slice(1)
const low = (s: string) => (/^(I\b|[A-Z]{2,}|[A-Z][a-z]+ [A-Z])/.test(s) ? s : s.charAt(0).toLowerCase() + s.slice(1))
const flat = (s: string) => s.toLowerCase().replace(/[’‘]/g, "'")
export const sentences = (t: string) => t.split(/(?<=[.!?…]["”]?)\s+|\n+/).map((x) => x.trim()).filter(Boolean)
const end = (s: string) => (/[.!?…"”]$/.test(s.trim()) ? s.trim() : s.trim() + '.')
const unend = (s: string) => s.trim().replace(/[.!,;:\s]+$/, '')

const EVENT_WORDS: [RegExp, string][] = [
  [/new year/, 'newyear'], [/valentine/, 'valentines'], [/easter/, 'easter'], [/halloween/, 'halloween'], [/black friday/, 'blackfriday'],
  [/christmas|xmas/, 'christmas'], [/mother'?s'? day|mums? day/, 'mothersday'], [/father'?s'? day|dads? day/, 'fathersday'], [/australia day/, 'ausday'],
  [/back to school/, 'backtoschool'], [/school holidays?/, 'holidays'], [/melbourne cup/, 'melbcup'], [/end of (?:the )?financial year|eofy/, 'eofy'], [/tax time/, 'taxtime'],
  [/king'?s birthday/, 'kingsbday'], [/labour day/, 'longweekend'],
]
export function eventIn(topic: string, c: Ctx): { ev: SeasonEvent; words: RegExp } | undefined {
  const hit = EVENT_WORDS.find(([re]) => re.test(flat(topic)))
  const ev = hit && upcoming(new Date(), 364, c.b?.state !== 'INTL').find((e) => e.id === hit[1])
  return hit && ev ? { ev, words: hit[0] } : undefined
}

export function kindOf(topic: string, c: Ctx): Kind {
  const t = flat(topic)
  if (/\b(giveaway|competition|win a|raffle|prize)\b/.test(t)) return 'giveaway'
  if (/\b(we're hiring|we are hiring|hiring|vacanc(?:y|ies)|join our team|staff wanted|job opening)\b/.test(t)) return 'hiring'
  if (/\d+ ?(?:%|percent)(?: off)?|\$\d+ off|half price|\bsale\b|\bdiscounts?\b|\bspecials?\b|\bdeals?\b|\boffers?\b|2 for 1|two for one|buy one|\bfree (?!time|to)\w+|\bfirst \w+ free\b/.test(t)) return 'offer'
  if (/\b(closed|closing|opening hours|open late|holiday hours|trading hours|reopen\w*|back open|cancelled|postponed)\b|\bopen (?:on |this |over |all )/.test(t)) return 'notice'
  if (/\b(reviews?|testimonials?|happy customers?|feedback|five star|5 ?star)\b/.test(t)) return 'proof'
  if (/\b(just finished|finished|completed|wrapped up|before and after|transformation|latest (?:job|project)|recent (?:job|project))\b/.test(t)) return 'result'
  if (eventIn(topic, c)) return 'event'
  if (/\b(tips?|how to|advice|mistakes?|reasons? (?:to|why))\b/.test(t)) return 'tip'
  if (/\b(thank|thanks|grateful)\b/.test(t)) return 'thanks'
  if (/\b(who we are|about us|our business|introduc\w+ (?:us|ourselves|my business|our business)|my business|what we do)\b/.test(t)) return 'intro'
  if (/\b(launch\w*|introducing|brand new|new|now (?:offer|do|open|available|in)\w*|just (?:started|added|opened))\b/.test(t)) return 'news'
  if (/\b(our team|the team|meet (?:the|our)|staff|founder|the owner)\b/.test(t)) return 'team'
  if (/\?$|\b(ask (?:people|customers|followers)|poll)\b/.test(t)) return 'question'
  const thing = t.replace(/^(?:our|my|the|an?|some) /, '')
  if (/^[a-z]+ing$|^(?:[a-z-]+ ){1,2}[a-z]+ing$/.test(thing) || (thing.length > 3 && thing.split(' ').length < 4 && (c.b?.website?.pages || []).some((p) => p.text.toLowerCase().includes(thing)))) return 'service'
  if (c.profile.services.some((s) => s.length > 3 && (t.includes(s.toLowerCase()) || s.toLowerCase().split(' ').some((w) => w.length > 4 && t.includes(w))))) return 'service'
  return 'any'
}

const PILLAR: Record<Kind, Pillar> = { offer: 'offer', event: 'seasonal', hiring: 'team', notice: 'local', giveaway: 'question', news: 'service', result: 'proof', proof: 'proof', tip: 'tip', question: 'question', team: 'team', thanks: 'local', intro: 'intro', service: 'service', any: 'service' }
const DESIGN: Record<Kind, string> = { offer: 'offer', event: 'event', hiring: 'announce', notice: 'announce', giveaway: 'announce', news: 'announce', result: 'headline', proof: 'quote', tip: 'tip', question: 'headline', team: 'headline', thanks: 'headline', intro: 'headline', service: 'headline', any: 'headline' }

/** A full thought ("we just finished a deck") rather than a thing ("our new deck service"). */
const statement = (t: string) =>
  /^(?:we|i|you|they|it|he|she|there|don't|do not|come|book|get|call|visit)\b(?:'(?:re|ve|ll|m|s|d))?\s/i.test(flat(t)) ||
  /^(?:our|my|the|this|these|all|every|\w+,?)(?: [\w'-]+){0,4} (?:is|are|was|were|has|have|will|can|now|just) /i.test(flat(t)) && !/^(?:how|why|what|when|where|who|which)\b/i.test(t)

const BODY: Partial<Record<Kind, string[]>> = {
  offer: ['{Topic}! {cta} at {link}', 'Good news{area}: {topic}. {cta}: {link}', 'Been meaning to get in touch? Here’s your reason: {topic}. {cta}: {link}'],
  event: ['{event} {are} coming up, and we’ve got something for you: {topic}. {cta}: {link}', 'Getting ready for {event}? Think {bare}. {cta}: {link}'],
  hiring: ['We’re hiring! {name} is looking for {role}{area}. Sound like you, or someone you know? Get in touch: {link}', 'Want to work with us? {name} is looking for {role}. Send us a message or visit {link}'],
  notice: ['A quick update from {name} about {topic}. Any questions? Send us a message.'],
  giveaway: ['Giveaway time! {Topic}. Comment below to enter. Good luck!', '{Topic}! Want to be in it? Tell us why in the comments 👇'],
  news: ['Something new at {name}: {topic}! Be one of the first to try it. {cta}: {link}', 'We’ve been working on something. Say hello to {topic}! {cta}: {link}', 'New at {name}: {topic}. Want to know more? Ask us below or visit {link}'],
  result: ['Fresh off the list: {topic}. We love how this one turned out. Want the same? {cta}: {link}', 'Another one done: {topic}. Got something similar in mind? {cta}: {link}'],
  tip: ['Let’s talk about {topic}. Got a question? Ask us below and we’ll answer. {link}'],
  question: ['{Topic}? Tell us below 👇'],
  team: ['Say hello to {topic}! The people behind {name}{area}. Say hi in the comments 👋'],
  thanks: ['A big thank you from all of us at {name}. {Topic}. We couldn’t do it without you 💛'],
  service: ['Need a hand with {bare}{area}? That’s what we do at {name}. {cta}: {link}', 'Got {bare} on your to-do list? Let us help. {name} makes it easy. {cta}: {link}', 'Spotlight on {bare}. Done by {name}{area}, so you don’t have to worry about it. {cta}: {link}'],
  any: ['Let’s talk about {topic}. Want to know more? Ask us below or visit {link}', 'Today at {name}, it’s all about {topic}. {cta}: {link}', '{Topic}: it matters to us at {name}. Tell us what you think below, or visit {link}'],
}
const CLOSERS: Partial<Record<Kind, string[]>> & { any: string[] } = {
  any: ['Want to know more? {cta}: {link}', '{cta}: {link}', 'Any questions? Ask us below, or visit {link}'],
  offer: ['{cta}: {link}', 'Don’t leave it too late. {cta}: {link}', 'Want in? {cta}: {link}'],
  notice: ['Any questions? Send us a message.', 'Thanks for understanding. You can always reach us at {link}'],
  result: ['Want the same? {cta}: {link}', 'Got something similar in mind? {cta}: {link}', 'Ready for yours? {cta}: {link}'],
  hiring: ['Sound like you, or someone you know? Get in touch: {link}', 'Interested? Send us a message or visit {link}'],
  giveaway: ['Comment below to enter. Good luck!', 'Tell us why it should be you 👇'],
  thanks: ['Thank you for being part of it 💛', 'We couldn’t do it without you.'],
  question: ['Tell us below 👇'],
}

/** A few words for the picture, cut at a sensible place. */
export function headlineOf(s: string, max = 40) {
  const t = unend(s.replace(/^(?:that |our |my |the |an? )/i, ''))
  if (t.length <= max) return cap(t)
  const first = t.split(/[,.;:!?]| (?:because|so that|which|until|and|but|with|for) /)[0].trim()
  if (first.length >= 8 && first.length <= max) return cap(first)
  let out = ''
  for (const w of t.split(' ')) { if ((out + ' ' + w).trim().length > max) break; out = (out + ' ' + w).trim() }
  return cap(out.replace(/\s+(?:a|an|the|in|on|at|of|for|to|and|with|our|your|is|are|until|from|by|this|that)$/i, ''))
}

export function writeAbout(c: Ctx, raw: string, seed: number, used: string[] = [], quote = ''): Written {
  const topic = unend(raw.replace(/\s+/g, ' ').replace(/^(?:that|how|the fact that) (?=we|our|i |you)/i, '')).replace(/\bmy\b/g, 'our')
  const plan = (pillar: Pillar, event?: SeasonEvent): Written => { const w = writePost(c, pillar, { seed, used, event: event?.hook }); return { ...w, pillar, event: event?.name } }
  if (!topic) return plan(c.pb.pillars[seed % c.pb.pillars.length])
  const kind = kindOf(topic, c)
  const pillar = PILLAR[kind]
  const ev = eventIn(topic, c)
  const bare = topic.replace(/^(?:our|the|an?|some) /i, '').replace(/ services?$/i, '')
  const v: Record<string, string> = { ...vars(c, { event: ev?.ev.name || '', are: ev?.ev.id === 'holidays' ? 'are' : 'is' }, seed), topic: low(topic), Topic: cap(topic), bare: low(bare) }
  // Don't say the area twice.
  if (c.area && flat(topic).includes(flat(c.area))) v.area = ''
  if (ev) {
    if (ev.ev.id === 'holidays') v.event = 'the school holidays'
    // "babysitting for the school holidays" -> "babysitting", because the event is already in the sentence.
    const only = topic.replace(new RegExp(`[, ]*(?:(?:for|this|on|in|over|during|before|at) )*(?:the |our )?(?:${ev.words.source})\\b`, 'i'), '').trim()
    if (only.length > 3) { v.topic = low(only); v.Topic = cap(only); v.bare = low(only.replace(/^(?:our|the|an?|some) /i, '')) }
  }
  const f = (list: string[]) => { for (let i = 0; i < list.length; i++) { const tpl = list[(seed + i) % list.length]; const t = fill(tpl, v); if (t) return { t, tpl } } return { t: '', tpl: '' } }
  const until = topic.match(/\b(?:until|till|ends?|this|before|only on|from|on) .{3,28}$/i)?.[0]
  const look = { pillar, design: DESIGN[kind], headline: headlineOf(kind === 'offer' && until ? topic.slice(0, -until.length) || topic : topic), sub: kind === 'offer' && until ? cap(until) : c.brand.tagline || `${c.b?.name || ''}${c.area ? `, ${c.area}` : ''}`, event: ev?.ev.name, on: ev && { start: ev.ev.start, lead: ev.ev.lead } }

  if (kind === 'intro') return plan('intro')
  // Only the event ("a post for Christmas"): the ready-made seasonal posts are best.
  if (ev && topic.replace(new RegExp(ev.words.source, 'i'), '').replace(/\b(the|our|a|for|is|coming|up|day|season|post|celebrating|happy|merry)\b|[^a-z]/gi, '').length < 3) return { ...plan('seasonal', ev.ev), on: look.on, design: 'event', headline: ev.ev.name, sub: look.sub }
  if (kind === 'proof') {
    if (quote) return { ...look, text: `“${unend(quote)}.” ${f(['Thank you, this made our week! {cta}: {link}', 'Words like this are why we do it. Thank you! {cta}: {link}']).t}`, template: '', headline: 'Kind words', sub: quote.length > 110 ? sentences(quote)[0].slice(0, 110) : quote }
    return { ...look, text: f(['Thank you to everyone who has taken the time to leave {name} a review. It helps other {customers} find us. {link}', 'Used {name} lately? We’d love to hear how it went. Your review helps other {customers} find us. {link}']).t, template: '', headline: 'Thank you for your reviews', design: 'headline', ask: 'I don’t make up reviews. Paste a real one in “quote marks” and I’ll build the post around it.' }
  }
  if (kind === 'tip') {
    const words = flat(topic).split(/[^a-z]+/).filter((w) => w.length > 3 && !/^(tips?|about|advice|with|your|have|that|some|quick|helpful|useful)$/.test(w))
    const tip = c.pb.tips.find((x) => words.some((w) => flat(x).includes(w))) || (words.length ? '' : c.pb.tips[seed % Math.max(1, c.pb.tips.length)])
    if (tip) return { ...look, text: fill('Quick tip: {tip} Got a question? Ask us below.', { ...v, tip: end(tip) })!, template: '', headline: 'Quick tip', sub: tip }
    if (!statement(topic)) return { ...look, text: f(BODY.tip!).t, template: '', ask: 'Tell me the actual tip in your own words (say “add …”) and I’ll put it in.' }
  }
  if (kind === 'hiring') {
    const role = flat(topic).match(/(?:hiring|looking for|vacancy for|need(?:ing)?)\s+(.+)/)?.[1]
    if (!statement(topic) || role) { const w = f(BODY.hiring!.map((x) => x.replace('{role}', role ? role.replace(/[{}]/g, '') : 'new people to join the team'))); return { ...look, text: w.t, template: w.tpl, headline: 'We’re hiring!', sub: cap(role || 'Come and work with us') } }
  }
  const parts = sentences(raw.trim())
  if (statement(topic) || parts.length > 1) {
    // The owner's own words, tidied, with a next step on the end. A long paste is cut to its first few sentences.
    let body = ''
    for (const s of parts) { if (body && (body + s).length > 420) break; body = (body + ' ' + end(cap(s.replace(/^that (?=we|our|i )/i, '')))).trim() }
    const close = f(CLOSERS[kind] || CLOSERS.any)
    return { ...look, text: `${body}${/\?$/.test(body) && kind !== 'question' ? '' : ' ' + close.t}`.trim(), template: '', headline: headlineOf(parts[0]) }
  }
  const w = f(BODY[kind] || BODY.any!)
  return { ...look, text: w.t || plan('service').text, template: w.tpl, ask: kind === 'notice' ? 'Tell me the days and times (say “add …”) and I’ll put them in.' : undefined }
}

// ---------- changing the words ----------

const OPENERS: Partial<Record<Tone, string[]>> = {
  fun: ['Warning: good news ahead 😄', 'Drop everything (gently) 🎉', 'Plot twist: this one’s actually useful 😂'],
  friendly: ['Hi everyone! 👋', 'Hello, lovely people 👋'],
  exciting: ['This is a big one! 🎉', 'We’ve been waiting to share this! 🎉'],
}
export type Tone = Voice | 'exciting'
const ALL_OPENERS = Object.values(OPENERS).flat()
const PLAIN: [RegExp, string][] = [[/\bwe[’']re\b/gi, 'we are'], [/\bwe[’']ve\b/gi, 'we have'], [/\bwe[’']ll\b/gi, 'we will'], [/\bwe[’']d\b/gi, 'we would'], [/\bdon[’']t\b/gi, 'do not'], [/\bcan[’']t\b/gi, 'cannot'], [/\bcouldn[’']t\b/gi, 'could not'], [/\bit[’']s\b/gi, 'it is'], [/\bthat[’']s\b/gi, 'that is'], [/\byou[’']re\b/gi, 'you are']]

export function retone(text: string, tone: Tone, seed: number) {
  let t = text
  for (const o of ALL_OPENERS) if (t.startsWith(o)) t = t.slice(o.length).trim()
  const pool = OPENERS[tone]
  if (pool) return `${pool[seed % pool.length]} ${t}`
  if (tone === 'professional') for (const [re, to] of PLAIN) t = t.replace(re, (m) => (/^[A-Z]/.test(m) ? cap(to) : to))
  return tone === 'exciting' ? t : applyVoice(t, tone)
}

export function shorten(text: string, link: string) {
  let t = text
  for (const o of ALL_OPENERS) if (t.startsWith(o)) t = t.slice(o.length).trim()
  const s = sentences(t)
  const hasLink = (x: string) => !!link && x.includes(link)
  if (s.length > 2) return [s[0], ...s.slice(1).filter((x, i, a) => hasLink(x) || (!a.some(hasLink) && i === a.length - 1))].join(' ')
  if (s.length === 2 && hasLink(s[1]) && s[1].length > link.length + 2) return `${s[0]} ${link}`
  if (s.length === 2) return s[0]
  return null
}

export function lengthen(c: Ctx, text: string, seed: number) {
  const v = vars(c, {}, seed)
  const pool = ['We’re {name}, and we help {customers}{area} with {service}.', 'Not sure if it’s right for you? Send us a message and we’ll give you a straight answer.', 'One more thing worth knowing: {tip}', 'Know someone who’d like this? Share it with them.']
    .map((x) => fill(x, v)).filter((x): x is string => !!x && !text.includes(x.slice(0, 24)))
  if (!pool.length) return null
  const two = pool.length > 1 && text.length < 200 ? [pool[0], pool[1]] : [pool[0]]
  return insert(text, two.join(' '), c.link)
}

/** Puts a sentence in before the "book here: link" part, or at the start or end when asked. */
export function insert(text: string, extra: string, link: string, where?: 'start' | 'end') {
  const s = sentences(text)
  const x = end(cap(extra.trim()))
  if (where === 'start') return [x, ...s].join(' ')
  let i = s.findIndex((y, k) => k > 0 && link && y.includes(link))
  // Keep "Any questions?" next to "Ask us at ...".
  if (i > 1 && s[i - 1].endsWith('?')) i--
  if (where === 'end' || i < 0) return [...s, x].join(' ')
  return [...s.slice(0, i), x, ...s.slice(i)].join(' ')
}
export const addEmoji = (text: string, seed: number) => { const e = ['✨', '🙌', '💛', '👏', '⭐'][seed % 5]; const s = sentences(text); return `${s[0]} ${e}${s.length > 1 ? ' ' + s.slice(1).join(' ') : ''}` }
