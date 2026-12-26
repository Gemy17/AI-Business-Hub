import { applyVoice, fill, vars, type Ctx } from './brain'
import type { CampaignKind, Offer, OfferKind } from './store'

/*
 * Ready-made words for every main tool, filled in with this business's own details (name, services, area,
 * link, what its customers are called). Written to work for any type of business. No AI: templates only.
 * {first} is left in on purpose: it becomes each person's first name when a message is sent.
 */

const pick = <T,>(list: T[], seed: number) => list[Math.abs(seed) % list.length]
const say = (c: Ctx, tpl: string, extra: Record<string, string> = {}, seed = 0) => {
  const out = fill(tpl, { first: '{first}', ...vars(c, extra, seed) })
  return out ? applyVoice(out, c.brand.voice) : ''
}
const firstThat = (c: Ctx, list: string[], extra: Record<string, string>, seed: number) => {
  for (let i = 0; i < list.length; i++) { const t = say(c, list[(seed + i) % list.length], extra, seed); if (t) return t }
  return ''
}

// ---------- Email & SMS ----------

export const CAMPAIGN_NAME: Record<CampaignKind, { label: string; sub: string }> = {
  news: { label: 'News and tips', sub: 'A friendly update, so they remember you' },
  offer: { label: 'An offer', sub: 'Your current deal, with an end date' },
  thanks: { label: 'Thank you', sub: 'After a job or a purchase' },
  comeback: { label: 'Come back', sub: 'For people you haven’t seen in a while' },
  reminder: { label: 'Reminder', sub: 'Time to book again, or something coming up' },
  event: { label: 'Something coming up', sub: 'A holiday, season or event' },
}

const EMAIL: Record<CampaignKind, { subject: string[]; body: string[] }> = {
  news: {
    subject: ['A quick tip from {name}', 'What’s new at {name}', 'This month at {name}'],
    body: [
      'Hi {first},\n\nA quick tip from the {name} team: {tip}\n\nIf you need help with {service}{area}, just reply to this email or visit {link}.\n\nThanks,\n{name}',
      'Hi {first},\n\nHere’s what’s new at {name}. We’ve been busy helping {customers}{area} with {service} and {service2}.\n\nOne tip while we’re here: {tip}\n\n{cta}: {link}\n\nThanks,\n{name}',
    ],
  },
  offer: {
    subject: ['{offerTitle}', 'A deal for you from {name}', 'Ends {ends}: {offerTitle}'],
    body: [
      'Hi {first},\n\n{offerTitle}. {offerDetails}\n\nIt ends {ends}, so don’t leave it too late.\n\n{cta}: {link}\n\n{terms}\n\nThanks,\n{name}',
    ],
  },
  thanks: {
    subject: ['Thank you from {name}', 'Thanks for choosing {name}'],
    body: [
      'Hi {first},\n\nThank you for choosing {name}. It means a lot to a local business like ours.\n\nIf you have a minute, an honest review helps other {customers} find us: {review}\n\nThanks again,\n{name}',
      'Hi {first},\n\nThanks so much for choosing {name}. If anything isn’t right, just reply and we’ll sort it out.\n\nKnow someone who needs {service}? We’d love the introduction.\n\n{name}',
    ],
  },
  comeback: {
    subject: ['We miss you at {name}', 'It’s been a while, {first}'],
    body: [
      'Hi {first},\n\nIt’s been a while! If you need {service} again, we’d love to help.\n\n{cta}: {link}\n\nThanks,\n{name}',
    ],
  },
  reminder: {
    subject: ['A friendly reminder from {name}', 'Time to book again?'],
    body: [
      'Hi {first},\n\nJust a friendly reminder from {name}: it might be time for {service} again.\n\n{cta}: {link}\n\nThanks,\n{name}',
    ],
  },
  event: {
    subject: ['{event} is coming up', 'Getting ready for {event}'],
    body: [
      'Hi {first},\n\n{event} is coming up. If you need {service} before then, now is a good time to get in touch.\n\n{cta}: {link}\n\nThanks,\n{name}',
    ],
  },
}

const SMS: Record<CampaignKind, string[]> = {
  news: ['{name}: {tip} Need help? {link}'],
  offer: ['{name}: {offerTitle}. Ends {ends}. {link}'],
  thanks: ['Thanks for choosing {name}, {first}! A quick review helps a lot: {review}', 'Thanks for choosing {name}, {first}!'],
  comeback: ['Hi {first}, it’s {name}. Need {service} again? We’d love to help: {link}'],
  reminder: ['Hi {first}, a reminder from {name}: time for {service} again? {link}'],
  event: ['{name}: {event} is coming up. Need {service} before then? {link}'],
}

export function campaignWords(c: Ctx, kind: CampaignKind, o: { offer?: Offer; review?: string; event?: string; seed?: number } = {}) {
  const seed = o.seed ?? 0
  const extra: Record<string, string> = {
    offerTitle: o.offer?.title || c.offer || '', offerDetails: o.offer?.details || '', ends: o.offer?.ends ? new Date(o.offer.ends).toLocaleDateString('en-AU', { day: 'numeric', month: 'long' }) : '',
    terms: o.offer?.terms || '', review: o.review || '', event: o.event || '',
  }
  const t = EMAIL[kind]
  const body = firstThat(c, t.body, extra, seed) || firstThat(c, EMAIL.news.body, extra, seed)
  const subject = firstThat(c, t.subject, extra, seed) || `News from ${c.b?.name || 'us'}`
  const sms = firstThat(c, SMS[kind], extra, seed) || firstThat(c, SMS.news, extra, seed)
  return { subject, body: body + '\n\nDon’t want these emails? Just reply STOP.', sms: sms + ' Reply STOP to opt out' }
}

// ---------- Offers ----------

export const OFFER_KIND: Record<OfferKind, { label: string; sub: string; example: string }> = {
  first: { label: 'First-time deal', sub: 'Gets new people to try you', example: '10% off your first booking' },
  percent: { label: 'Money off', sub: 'Simple and easy to understand', example: '15% off this month' },
  bundle: { label: 'Bundle', sub: 'Two things together for less', example: 'Book two services, save $20' },
  'free-extra': { label: 'Free extra', sub: 'Something small added on', example: 'A free check-up with every job' },
  season: { label: 'Seasonal', sub: 'Tied to a time of year', example: 'Summer special' },
}

export function offerWords(c: Ctx, kind: OfferKind, amount: string) {
  const v = vars(c)
  const a = amount.trim()
  const title = {
    first: `${a || '10%'} off your first ${c.pb.noun.job}`,
    percent: `${a || '15%'} off ${v.service}`,
    bundle: `Book ${v.service} and ${v.service2 === 'more' ? 'another service' : v.service2} together and save ${a || '$20'}`,
    'free-extra': `Free ${a || 'extra'} with every ${c.pb.noun.job}`,
    season: `${a || 'Seasonal'} special on ${v.service}`,
  }[kind]
  const details = {
    first: `New to ${v.name}? Try us for less.`,
    percent: `For a limited time${c.area ? ` for ${c.pb.noun.customer} in ${c.area}` : ''}.`,
    bundle: 'Two jobs, one visit, less to pay.',
    'free-extra': 'A little something extra, on us.',
    season: `Get sorted before the season changes.`,
  }[kind]
  const terms = kind === 'first' ? 'New customers only. One per person. Can’t be used with other offers.' : 'While the offer lasts. Can’t be used with other offers.'
  return { title: title.charAt(0).toUpperCase() + title.slice(1), details, terms }
}

export const makeCode = (name = '', extra = '') => (name.replace(/[^a-z]/gi, '').slice(0, 5) + extra).toUpperCase() || 'THANKS'

export function referralWords(c: Ctx, give: string, get: string, code: string) {
  const v = vars(c)
  return {
    card: `Love ${v.name}? Share the love. Give a friend ${give || '10% off'} and get ${get || '10% off'} your next ${c.pb.noun.job}. Use code ${code}.`,
    share: `Hey! I use ${v.name} for ${v.service}${v.area}. Use my code ${code} to get ${give || '10% off'}: ${v.link}`,
    thanks: `Thanks for sending a friend our way! Your ${get || 'reward'} is waiting for your next ${c.pb.noun.job}.`,
  }
}

// ---------- Page Writer ----------

export function pageWords(c: Ctx, o?: Offer) {
  const v = vars(c)
  const head = o ? o.title : `${v.service.charAt(0).toUpperCase() + v.service.slice(1)}${v.area}`
  const sub = o ? o.details : `${v.name} helps ${c.pb.noun.customer}${v.area} with ${v.service}${v.service2 !== 'more' ? ` and ${v.service2}` : ''}.`
  const points = [
    ...(c.profile.services.slice(0, 3).map((x) => `${x.charAt(0).toUpperCase() + x.slice(1)}`)),
    c.area ? `Local to ${c.area}` : 'Friendly, local service',
  ].slice(0, 4)
  const faq = [
    { q: `How do I ${c.pb.cta.toLowerCase()}?`, a: `Tap the button on this page${c.profile.phone ? ` or call ${c.profile.phone}` : ''}.` },
    ...(c.area ? [{ q: `Do you cover ${c.area}?`, a: `Yes, we help ${c.pb.noun.customer} in ${c.area} and nearby.` }] : []),
    ...(o ? [{ q: 'When does the offer end?', a: `${new Date(o.ends).toLocaleDateString('en-AU', { day: 'numeric', month: 'long', year: 'numeric' })}. ${o.terms}` }] : []),
  ]
  return { head, sub, points, cta: c.pb.cta, faq }
}

export function pageHtml(c: Ctx, w: ReturnType<typeof pageWords>, link: string) {
  const esc = (s: string) => s.replace(/[&<>"]/g, (ch) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[ch]!))
  const [main, , dark, light] = c.brand.colors
  const url = link ? (link.startsWith('http') ? link : `https://${link}`) : '#'
  return `<!DOCTYPE html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>${esc(w.head)} | ${esc(c.b?.name || '')}</title><meta name="description" content="${esc(w.sub)}">
<style>body{margin:0;font-family:${esc(c.brand.bodyFont)},system-ui,sans-serif;background:${light};color:${dark};line-height:1.55}main{max-width:720px;margin:0 auto;padding:48px 22px}h1{font-family:${esc(c.brand.headFont)},system-ui,sans-serif;font-size:40px;line-height:1.1;margin:0 0 12px}p.sub{font-size:19px;opacity:.8}ul{padding-left:20px}li{margin:6px 0}a.btn{display:inline-block;margin:18px 0;padding:14px 22px;border-radius:12px;background:${main};color:#fff;text-decoration:none;font-weight:700}h2{margin-top:36px}details{margin:10px 0}</style></head>
<body><main><p><b>${esc(c.b?.name || '')}</b></p><h1>${esc(w.head)}</h1><p class="sub">${esc(w.sub)}</p><ul>${w.points.map((x) => `<li>${esc(x)}</li>`).join('')}</ul><a class="btn" href="${esc(url)}">${esc(w.cta)}</a>
<h2>Questions</h2>${w.faq.map((f) => `<details><summary>${esc(f.q)}</summary><p>${esc(f.a)}</p></details>`).join('')}</main></body></html>`
}

// ---------- Ads (words only; making ad pictures and running ads come later) ----------

export function adWords(c: Ctx, seed = 0) {
  const v = vars(c, {}, seed)
  const headlines = [
    `${v.service.charAt(0).toUpperCase() + v.service.slice(1)}${v.area}`,
    c.offer ? c.offer : `${c.pb.cta} today`,
    `Trusted by local ${c.pb.noun.customer}`,
    `${v.name}: ${v.service}`,
  ].map((h) => h.slice(0, 30))
  const texts = [
    `Need ${v.service}${v.area}? ${v.name} makes it easy. ${c.pb.cta}.`,
    `${c.offer ? c.offer + '. ' : ''}Friendly, reliable ${v.service} from ${v.name}.`,
    `${v.name} helps ${c.pb.noun.customer}${v.area} with ${v.service}${v.service2 !== 'more' ? ` and ${v.service2}` : ''}. ${c.pb.cta}.`,
  ].map((t) => applyVoice(t, c.brand.voice).slice(0, 125))
  return { headlines, texts, link: c.link }
}

// ---------- Video Planner ----------

export function videoIdeas(c: Ctx) {
  const v = vars(c)
  return [
    { title: 'Behind the scenes', length: '15–30 seconds', shots: [`Show yourself getting ready for a ${c.pb.noun.job}`, 'A close-up of your tools or workspace', 'Wave and say your business name'], caption: `A day at ${v.name} 👋 ${v.link}` },
    { title: 'Before and after', length: '10–20 seconds', shots: ['Film the “before” for 3 seconds', 'Film the “after” from the same spot', 'End on your logo or a thumbs up'], caption: `Before ➜ after. ${c.pb.cta}: ${v.link}` },
    { title: 'Quick tip', length: '20–40 seconds', shots: ['Look at the camera and say “Here’s a quick tip”', `Show the tip: ${v.tip || 'something useful your customers should know'}`, 'Say “Follow for more”'], caption: `Quick tip from ${v.name}. ${v.link}` },
    { title: 'Meet the team', length: '15–30 seconds', shots: ['Each person says their name and one fun fact', 'A group wave at the end'], caption: `The people behind ${v.name} 💛` },
    { title: 'Answer a question', length: '20–45 seconds', shots: ['Read out a question customers often ask', 'Answer it simply in under 30 seconds', `Finish with “${c.pb.cta}”`], caption: `You asked, we answered. ${v.link}` },
  ]
}

// ---------- Comment Helper ----------

export type CommentKind = 'question' | 'praise' | 'complaint' | 'price' | 'booking'
export const COMMENT_KIND: Record<CommentKind, string> = { question: 'A question', praise: 'Something nice', complaint: 'A complaint', price: 'Asking about price', booking: 'Wants to book' }

export function guessComment(text: string): CommentKind {
  const t = text.toLowerCase()
  if (/\b(price|cost|how much|\$|quote|rate)\b/.test(t)) return 'price'
  if (/\b(book|available|availability|appointment|when can|slot)\b/.test(t)) return 'booking'
  if (/\b(bad|terrible|worst|disappoint|late|rude|never|refund|angry|not happy|unhappy|awful)\b/.test(t)) return 'complaint'
  if (/\?/.test(t)) return 'question'
  return 'praise'
}

export function commentReplies(c: Ctx, kind: CommentKind, name = '') {
  const v = vars(c)
  const hi = name ? `Hi ${name.split(' ')[0]}, ` : 'Hi, '
  const contact = c.profile.phone ? `call us on ${c.profile.phone}` : c.profile.email ? `email ${c.profile.email}` : 'send us a message'
  const r: Record<CommentKind, string[]> = {
    question: [`${hi}great question! Send us a message and we’ll help you out.`, `${hi}thanks for asking. The quickest way is to ${contact}.`],
    praise: [`Thank you so much${name ? `, ${name.split(' ')[0]}` : ''}! 😊 That means a lot to the whole team.`, `${hi}thank you! We loved helping.`],
    complaint: [`${hi}we’re sorry to hear this. Please ${contact} so we can make it right.`, `${hi}thanks for telling us. This isn’t the experience we want for anyone. Could you ${contact}? We’d like to fix it.`],
    price: [`${hi}it depends on the ${c.pb.noun.job}. Send us a message with a few details and we’ll give you a price.`, `${hi}thanks for asking! Prices depend on what you need. You can ${contact} for a quote.`],
    booking: [`${hi}we’d love to help! You can ${c.pb.cta.toLowerCase()} here: ${v.link}`, `${hi}yes! The easiest way is to ${contact}, or ${c.pb.cta.toLowerCase()} at ${v.link}.`],
  }
  return r[kind].map((x) => applyVoice(x, c.brand.voice))
}

// ---------- Review replies ----------

export function reviewReplies(c: Ctx, stars: number, name = '', text = '') {
  const v = vars(c)
  const first = name.split(' ')[0]
  const hi = first ? `Hi ${first}, ` : 'Hi, '
  const mentions = c.profile.services.find((x) => text.toLowerCase().includes(x.toLowerCase()))
  const contact = c.profile.phone ? `call us on ${c.profile.phone}` : 'contact us directly'
  if (stars >= 4) return [
    `${hi}thank you so much for the kind review! We loved helping you${mentions ? ` with ${mentions}` : ''}. See you next time. ${v.name}`,
    `Thanks${first ? `, ${first}` : ''}! Reviews like this make our day. We really appreciate you choosing ${v.name}.`,
  ]
  if (stars === 3) return [
    `${hi}thanks for your feedback. We’re glad parts went well, and we’d love to hear how we could do better. Please ${contact}. ${v.name}`,
  ]
  return [
    `${hi}we’re sorry your experience wasn’t what you expected. We take this seriously and would like to make it right. Please ${contact}. ${v.name}`,
    `${hi}thank you for letting us know, and we apologise. Could you ${contact}? We’d like to understand what happened and fix it.`,
  ]
}

// ---------- Lead follow-ups ----------

export function followUp(c: Ctx, step: number, name = '', what = '') {
  const v = vars(c)
  const hi = name ? `Hi ${name.split(' ')[0]}` : 'Hi'
  const list = [
    `${hi}, thanks for getting in touch with ${v.name}${what ? ` about ${what}` : ''}. When is a good time to chat?`,
    `${hi}, just checking in from ${v.name}. Do you still need help${what ? ` with ${what}` : ''}? Happy to answer any questions.`,
    `${hi}, it’s ${v.name} again. No pressure at all. If you’d still like help${what ? ` with ${what}` : ''}, just reply and we’ll sort it.`,
  ]
  return applyVoice(pick(list, Math.min(step, list.length - 1)), c.brand.voice)
}
