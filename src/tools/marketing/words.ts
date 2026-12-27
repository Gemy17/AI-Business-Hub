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

export interface Scene { time: string; film: string; say: string; text?: string }
export interface VideoScript { id: string; title: string; why: string; length: string; scenes: Scene[]; caption: string; tips: string[] }

/** Full video scripts, scene by scene: what to film, what to say and the words to put on screen. Free, from templates. */
export function videoScripts(c: Ctx, seed = 0): VideoScript[] {
  const v = vars(c, {}, seed)
  const tips = c.pb.tips.length ? c.pb.tips : ['Ask questions before you book, a good business is happy to explain.']
  const tip = (i: number) => tips[(seed + i) % tips.length].replace(/\.$/, '')
  const where = v.areaName ? ` in ${v.areaName}` : ''
  const tags = c.pb.hashtags.slice(0, 4).map((h) => (h.startsWith('#') ? h : '#' + h)).join(' ')
  const cta = `${v.cta}${v.link ? `: ${v.link}` : ''}`
  const shared = ['Hold your phone upright (vertical) and film near a window or outside for good light.', 'Say the first line in the first 2 seconds: that’s when people decide to keep watching.', 'Add the on-screen words in the TikTok, Instagram or CapCut app (all free).']
  const list: VideoScript[] = [
    { id: 'signs', title: `3 things every ${v.customerOne} should know`, why: 'Useful videos get saved and shared, and show you know your stuff.', length: '25–35 seconds',
      scenes: [
        { time: '0–2s', film: 'You, looking at the camera, holding up three fingers.', say: `Three things every ${v.customerOne} should know.`, text: `3 things you should know` },
        { time: '2–10s', film: 'Show the first problem up close.', say: `Number one: ${tip(0).toLowerCase()}.`, text: '1' },
        { time: '10–18s', film: 'Show the second problem.', say: `Number two: ${tip(1).toLowerCase()}.`, text: '2' },
        { time: '18–26s', film: 'Show the third problem, or you fixing it.', say: `And number three: ${tip(2).toLowerCase()}.`, text: '3' },
        { time: '26–32s', film: 'Back to you, smiling. Point at the screen.', say: `Need a hand? We’re ${v.name}${where}. ${v.cta}.`, text: cta },
      ], caption: `3 things every ${v.customerOne} should know. Save this for later! ${cta} ${tags}`, tips: shared },
    { id: 'before', title: 'Before and after', why: 'The most watched kind of video for anyone who makes things better.', length: '10–20 seconds',
      scenes: [
        { time: '0–3s', film: 'The “before”, filmed from one spot. Move slowly.', say: '(No talking. Use a trending sound.)', text: 'Before 😬' },
        { time: '3–4s', film: 'Snap your fingers or cover the lens with your hand.', say: '', text: '' },
        { time: '4–10s', film: 'The “after”, from exactly the same spot and angle.', say: '', text: 'After ✨' },
        { time: '10–14s', film: 'A slow close-up of the best detail.', say: '', text: `${v.name}${where}` },
      ], caption: `Before ➜ after. Swipe-worthy? ${cta} ${tags}`, tips: ['Mark where you stand with tape so the before and after line up.', ...shared.slice(0, 1)] },
    { id: 'tip', title: 'One quick tip', why: 'Shows you know your stuff, and people save and share it.', length: '20–30 seconds',
      scenes: [
        { time: '0–3s', film: 'Close to the camera, like you’re telling a friend a secret.', say: `Here’s a tip most people don’t know.`, text: `${v.customers.charAt(0).toUpperCase() + v.customers.slice(1)}, save this 📌` },
        { time: '3–18s', film: 'Show the tip with your hands, step by step.', say: `${tip(0)}.`, text: tip(0).slice(0, 60) },
        { time: '18–24s', film: 'Back to your face.', say: `It can save you a lot of hassle. Follow for more tips from ${v.name}.`, text: 'Follow for more' },
      ], caption: `Quick tip from ${v.name} 💡 Save it for later. ${tags}`, tips: shared },
    { id: 'day', title: 'A day at work', why: 'People choose businesses they feel they know.', length: '15–30 seconds',
      scenes: [
        { time: '0–2s', film: 'Your morning: coffee, keys, opening up, or loading the van.', say: `Come to work with me at ${v.name}.`, text: 'A day in my life 👋' },
        { time: '2–15s', film: `4 or 5 quick clips (2 seconds each) of a real ${v.job}.`, say: '(Music only, or say one word over each clip.)', text: '' },
        { time: '15–22s', film: 'A happy customer, or the finished result.', say: 'And that’s why I love what I do.', text: '' },
        { time: '22–26s', film: 'You waving goodbye.', say: `See you next time${where}!`, text: cta },
      ], caption: `A day at ${v.name} ${tags}`, tips: ['Film lots of short clips during the day; you only need 2 seconds of each.', ...shared.slice(0, 1)] },
    { id: 'price', title: '“How much will it cost?”', why: 'The question everyone wants answered before they call.', length: '30–45 seconds',
      scenes: [
        { time: '0–3s', film: 'You, straight to camera.', say: `“How much will it cost?” It’s the question we get the most, so let me explain.`, text: `How much does it cost? 💸` },
        { time: '3–20s', film: 'Talk through the 2 or 3 things that change the price, counting on your fingers.', say: `It depends on a few things: how big the ${v.job} is, what’s needed, and the time it takes.`, text: 'What changes the price' },
        { time: '20–32s', film: 'Show an example of your work.', say: `We always give you a clear price before we start, so there are no surprises.`, text: 'No surprises' },
        { time: '32–38s', film: 'Back to you.', say: `${v.cta} and we’ll give you a price for yours.`, text: cta },
      ], caption: `The honest answer to “how much?” ${cta} ${tags}`, tips: ['Don’t give exact prices unless they’re always the same; explain what changes them.', ...shared.slice(0, 2)] },
    { id: 'owner', title: 'Meet the owner', why: 'A face and a story build trust fast.', length: '20–40 seconds',
      scenes: [
        { time: '0–3s', film: 'You at work, then turning to the camera.', say: `Hi, I’m the owner of ${v.name}.`, text: `Meet the owner 👋` },
        { time: '3–18s', film: 'Old photos, or you doing what you love.', say: `I started ${v.name} because I wanted ${v.customers}${where} to get ${v.service} done properly.`, text: 'Why I started' },
        { time: '18–28s', film: 'A finished job or a happy customer.', say: `What I love most is seeing ${v.customers} happy at the end.`, text: '' },
        { time: '28–34s', film: 'Back to you, smiling.', say: `If you need ${v.service}, I’d love to help.`, text: cta },
      ], caption: `The face behind ${v.name} 💛 ${tags}`, tips: ['Speak like you would to a new customer. It doesn’t need to be perfect.', ...shared.slice(0, 1)] },
    { id: 'review', title: 'Reading a 5-star review', why: 'Shows real proof from real customers.', length: '15–25 seconds',
      scenes: [
        { time: '0–3s', film: 'Hold your phone up showing a review (blur the surname).', say: 'This review made our week.', text: '⭐⭐⭐⭐⭐' },
        { time: '3–15s', film: 'Read the best line out loud, then show the work it was about.', say: '“(read the best line of the review)”', text: '' },
        { time: '15–20s', film: 'You or the team, saying thanks.', say: `Thank you! Reviews like this help a small business like ours so much.`, text: 'Thank you 🙏' },
      ], caption: `Thank you for the kind words! ${cta} ${tags}`, tips: ['Ask the customer first, and only show their first name.', ...shared.slice(0, 1)] },
  ]
  if (v.offer) list.push({ id: 'offer', title: 'Your offer, in 15 seconds', why: 'Gives people a reason to act now.', length: '10–15 seconds',
    scenes: [
      { time: '0–3s', film: 'You, excited, pointing at the screen.', say: `Quick one: we’ve got a deal on.`, text: '🔥 Special offer' },
      { time: '3–10s', film: 'Show the service or product the deal is for.', say: `Right now it’s ${v.offer}.`, text: v.offer },
      { time: '10–14s', film: 'Back to you.', say: `Not for long, so ${v.ctaLower}.`, text: cta },
    ], caption: `${v.offer.charAt(0).toUpperCase() + v.offer.slice(1)} for a limited time! ${cta} ${tags}`, tips: shared.slice(0, 2) })
  return list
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
