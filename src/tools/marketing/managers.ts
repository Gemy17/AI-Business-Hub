import { businessKnowledge } from '@/lib/store'
import { sigOf } from '@/lib/managers'
import { contrast } from './draw'
import type { Ctx } from './brain'
import { managerOn, NETWORK_NAME, type Check, type Design, type Flyer, type Goal, type MiniId, type Post, type Task } from './store'
import { upcoming } from './kb/seasons'

/*
 * Refining AI managers for Marketing AI: one for each mini-tool, each built only for that mini-tool's work.
 * They fix what they safely can by themselves and flag the rest for the owner, in plain words.
 * Completely free: plain code rules, no AI, no internet. Each one can be switched off in Settings.
 */

const now = () => new Date().toISOString()
const result = (notes: string[], fixed: boolean, unsure: boolean, sig: string): Check => ({ verdict: unsure ? 'unsure' : fixed ? 'fixed' : 'good', notes, at: now(), sig })

const EMOJI = /\p{Extended_Pictographic}\uFE0F?/gu
const CLAIMS = /\b(guaranteed?|best in (?:town|australia|the world|[a-z]+)|cheapest|lowest price|number one|#1|no\.? ?1|100% (?:safe|guaranteed)|risk[- ]free|award[- ]winning|world[- ]class)\b/gi
const PRICE = /\$\s?\d[\d,]*(?:\.\d{2})?/g
const PHONE = /(?:\+?61[\s-]?|0)(?:[2-478](?:[\s-]?\d){8}|1[38]00(?:[\s-]?\d){6})/g

function words(s: string) { return new Set(s.toLowerCase().replace(/https?:\/\/\S+/g, '').split(/[^a-z0-9']+/).filter((w) => w.length > 2)) }
export function similar(a: string, b: string) {
  const A = words(a), B = words(b)
  if (!A.size || !B.size) return 0
  let same = 0
  for (const w of A) if (B.has(w)) same++
  return same / Math.min(A.size, B.size)
}

/** Tidies writing the same way for every network: spacing, capitals, shouting, too many ! and emojis. */
function tidy(text: string, name: string, notes: string[]) {
  let t = text
  const before = t
  t = t.replace(/[ \t]{2,}/g, ' ').replace(/\s+([,.!?])/g, '$1').trim()
  if (/^[a-z]/.test(t)) t = t.charAt(0).toUpperCase() + t.slice(1)
  const shouty = t.match(/\b[A-Z]{4,}\b/g)?.filter((w) => !/^(NSW|VIC|QLD|ACT|NDIS|HSC|VCE|ATAR|BBQ|DIY|SEO|FAQ|ABN|GST|CEO|COVID|USA|NBN|CCTV|HVAC|NAPLAN|IELTS|LED|RSVP|EOFY)$/.test(w) && w !== name.toUpperCase())
  if (shouty?.length) { for (const w of shouty) t = t.replace(w, w.charAt(0) + w.slice(1).toLowerCase()); notes.push('Changed words in capitals to normal case, so it doesn’t read as shouting.') }
  if ((t.match(/!/g) || []).length > 2) { let k = 0; t = t.replace(/!+/g, () => (++k <= 2 ? '!' : '.')); notes.push('Cut down the exclamation marks.') }
  const em = t.match(EMOJI) || []
  if (em.length > 4) { let k = 0; t = t.replace(EMOJI, (m) => (++k <= 3 ? m : '')); notes.push('Kept 3 emojis; more can look like spam.') }
  if (name && name.length > 2) {
    const re = new RegExp(`\\b${name.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}\\b`, 'gi')
    if ((t.match(re) || []).some((m) => m !== name)) { t = t.replace(re, name); notes.push(`Spelt the business name the right way: ${name}.`) }
  }
  if (!/[.!?…)"”\p{Extended_Pictographic}]$/u.test(t) && !/\S+\.\S+$/.test(t) && !/#\w+$/.test(t)) t += '.'
  return { text: t, changed: t !== before }
}

/** Post Writer, Social Autopilot and Google Business each have their own manager; this picks the right one. */
export function checkPost(p: Post, c: Ctx, others: Post[] = []): Post {
  const mini: MiniId = p.from === 'google' || (p.networks.length === 1 && p.networks[0] === 'google') ? 'google' : p.from === 'brain' ? 'brain' : 'writer'
  const mgr = mini === 'brain' ? 'writer' : mini
  if (!managerOn(mgr as MiniId)) return { ...p, check: undefined }
  const notes: string[] = []
  let unsure = false
  const name = c.b?.name || ''
  const tidied = tidy(p.text, name, notes)
  let text = tidied.text
  let fixed = tidied.changed

  const knowledge = businessKnowledge(c.b).toLowerCase()
  for (const price of new Set(text.match(PRICE) || [])) {
    const digits = price.replace(/[^\d.]/g, '')
    if (!knowledge.includes(digits)) { unsure = true; notes.push(`Check the price ${price}: it isn’t on your website or in your business info.`) }
  }
  for (const claim of new Set((text.match(CLAIMS) || []).map((x) => x.toLowerCase()))) { unsure = true; notes.push(`Can you prove “${claim}”? Claims like this must be true under consumer law.`) }

  if (['offer', 'cta', 'service', 'intro'].includes(p.pillar) && !p.noLink && c.link && !text.includes(c.link)) { text = `${text} ${c.link}`; fixed = true; notes.push('Added your link so people know where to go.') }

  const recent = others.filter((o) => o.id !== p.id && Date.now() - new Date(o.when).getTime() < 30 * 86_400_000)
  const twin = recent.find((o) => similar(o.text, text) > 0.8)
  if (twin) { unsure = true; notes.push(`Very like the post planned for ${new Date(twin.when).toLocaleDateString('en-AU', { day: 'numeric', month: 'short' })}. Change a few words or pick another topic.`) }

  if (mini === 'google') {
    if (PHONE.test(text)) { text = text.replace(PHONE, '').replace(/\s{2,}/g, ' ').trim(); fixed = true; notes.push('Took out the phone number: Google rejects posts with phone numbers in the words (use the Call button instead).') }
    if (/#\w+/.test(text)) { text = text.replace(/#\w+/g, '').replace(/\s{2,}/g, ' ').trim(); fixed = true; notes.push('Took out hashtags; they don’t work on Google.') }
    if (text.length > 1500) { text = text.slice(0, 1490).replace(/\s+\S*$/, '') + '…'; fixed = true; notes.push('Shortened it to Google’s 1,500 character limit.') }
    if (!p.designId) notes.push('Google posts with a photo get more views. Add one from Design Studio.')
  } else {
    const n = new Set(p.networks)
    if (n.has('instagram') && !p.designId) { unsure = true; notes.push('Instagram needs a picture. Add one from Design Studio.') }
    if ((n.has('youtube') || n.has('tiktok')) && !p.video) { unsure = true; const v = [n.has('youtube') && 'YouTube', n.has('tiktok') && 'TikTok'].filter(Boolean); notes.push(`${v.join(' and ')} ${v.length > 1 ? 'need' : 'needs'} a video. Pick one on the Posts page, or take ${v.length > 1 ? 'those' : 'it'} off this post.`) }
    if (n.has('x') && text.length > 280) notes.push('X allows 280 characters, so its version is shortened automatically.')
    if (n.has('reddit')) notes.push('Reddit: only post where the group allows business posts, and read its rules first.')
  }
  if (text.length < 25) { unsure = true; notes.push('Very short. Add a sentence about what you offer.') }
  return { ...p, text, check: result(notes, fixed, unsure, sigOf(text, p.networks.join(','))) }
}

/** Social Autopilot's manager: checks the schedule itself before anything goes out. */
export function checkSchedule(p: Post, c: Ctx, all: Post[]): { post: Post; notes: string[] } {
  if (!managerOn('social')) return { post: p, notes: [] }
  const notes: string[] = []
  let post = p
  const when = new Date(p.when)
  if (when.getHours() >= 22 || when.getHours() < 6) {
    const next = new Date(when); if (when.getHours() >= 22) next.setDate(next.getDate() + 1); next.setHours(9, 0, 0, 0)
    post = { ...post, when: next.toISOString() }
    notes.push('Moved from the middle of the night to 9am, when people are online.')
  }
  const quiet = upcoming(new Date(post.when), 0, c.b?.state !== 'INTL').find((e) => e.quiet)
  if (quiet) { const next = new Date(post.when); next.setDate(next.getDate() + 1); post = { ...post, when: next.toISOString() }; notes.push(`Moved off ${quiet.name}: few people see posts that day.`) }
  for (const n of post.networks) {
    const same = all.filter((o) => o.id !== p.id && o.networks.includes(n) && o.status !== 'skipped' && new Date(o.when).toDateString() === new Date(post.when).toDateString())
    if (same.length >= 2) notes.push(`That’s 3 posts on ${NETWORK_NAME[n]} in one day. One or two a day works better.`)
  }
  if (post.networks.includes('reddit') && !c.b) notes.push('Pick which Reddit group to post in (Social Autopilot, Reddit).')
  return { post, notes }
}

/** Design Studio's manager. */
export function checkDesign(d: Design, c: Ctx): Design {
  if (!managerOn('design')) return { ...d, check: undefined }
  const notes: string[] = []
  let fixed = false
  let unsure = false
  let out = { ...d }
  if (out.headline.length > 42) { out.headline = out.headline.slice(0, 40).replace(/\s+\S*$/, '') + '…'; fixed = true; notes.push('Shortened the headline so it’s readable on a phone.') }
  if (out.sub.length > 120) { out.sub = out.sub.slice(0, 118).replace(/\s+\S*$/, '') + '…'; fixed = true; notes.push('Shortened the small text.') }
  if (out.template === 'photo' && !out.photo) notes.push('This design looks best with a photo of your work. Drop one in.')
  if (out.template === 'beforeafter' && (!out.photo || !out.photo2)) { unsure = true; notes.push('Add both a before and an after photo.') }
  const [main, second, dark, light] = c.brand.colors
  const bg = [main, second, dark, light][out.scheme] || main
  if (contrast(bg, '#FFFFFF') < 3 && contrast(bg, '#111111') < 3) { out = { ...out, scheme: 2 }; fixed = true; notes.push('Switched to a darker colour so the words are easy to read.') }
  if (!c.b?.logo) notes.push('Add your logo in Settings so it shows on every design.')
  if (/\$\s?\d/.test(out.headline + out.sub) && !businessKnowledge(c.b).includes((out.headline + out.sub).match(/\$\s?\d[\d,.]*/)![0].replace(/\$\s?/, ''))) { unsure = true; notes.push('Check the price: it isn’t on your website.') }
  return { ...out, check: result(notes, fixed, unsure, sigOf(out.headline, out.sub, out.template, String(out.scheme))) }
}

/** Flyer & Poster Maker's manager: print rules. */
export function checkFlyer(f: Flyer, c: Ctx): Flyer {
  if (!managerOn('flyer')) return { ...f, check: undefined }
  const notes: string[] = []
  let fixed = false
  let unsure = false
  const out = { ...f, points: f.points.map((x) => x.trim()).filter(Boolean) }
  const maxPts = f.size === 'DL' || f.size === 'A5' ? 3 : 4
  if (out.points.length > maxPts) { out.points = out.points.slice(0, maxPts); fixed = true; notes.push(`Kept ${maxPts} points: more gets too small to read on a ${f.size} flyer.`) }
  out.points = out.points.map((x) => (x.length > 42 ? (fixed = true, x.slice(0, 40).replace(/\s+\S*$/, '') + '…') : x))
  if (out.headline.length > 44) { out.headline = out.headline.slice(0, 42).replace(/\s+\S*$/, '') + '…'; fixed = true; notes.push('Shortened the headline so it reads from a distance.') }
  if (out.qr && !/^https?:\/\//.test(out.qr)) { out.qr = 'https://' + out.qr.replace(/^\/+/, ''); fixed = true; notes.push('Made the QR link a full web address so phones open it.') }
  if (out.qr && !/[?&]utm_source=/.test(out.qr)) { out.qr += (out.qr.includes('?') ? '&' : '?') + 'utm_source=flyer&utm_medium=print' + (out.area ? '&utm_campaign=' + encodeURIComponent(out.area.toLowerCase().replace(/\s+/g, '-')) : ''); fixed = true; notes.push('Tagged the QR link, so visits from this flyer show up in your website stats.') }
  if (!out.qr && !out.contact) { unsure = true; notes.push('Add a phone, website or QR code so people can reach you.') }
  if (out.offer && !/\b(until|ends?|before|expires?|valid)\b/i.test(out.offer)) notes.push('Offers work better with an end date, e.g. “until 31 January”.')
  if (!c.b?.logo) notes.push('Add your logo in Settings so people recognise you.')
  if (out.copies > 2000) notes.push('That’s a lot of flyers. Try 200 to 500 in one suburb first and see what comes back.')
  notes.push('Printer tip: print at 100% size (no “fit to page”), on 150gsm paper or thicker.')
  return { ...out, check: result(notes, fixed, unsure, sigOf(out.headline, out.points.join('|'), out.offer, out.qr)) }
}

/** Review Booster's manager: Google's review rules and good manners. */
export function checkReviewMessage(msg: string, link: string): { text: string; check: Check } {
  const notes: string[] = []
  let fixed = false
  let unsure = false
  let t = msg.trim()
  if (/\b(5|five)[- ]?stars?\b/i.test(t)) { t = t.replace(/\b(?:a |an )?(?:5|five)[- ]?stars? (?:review|rating)\b/gi, 'a review').replace(/\b(5|five)[- ]?stars?\b/gi, 'honest'); fixed = true; notes.push('Took out “5 stars”: Google doesn’t allow asking for only good reviews.') }
  if (/\b(discount|% off|free|gift|voucher|reward|prize|entry|draw|cash)\b/i.test(t)) { unsure = true; notes.push('Offering anything in return for a review breaks Google’s rules and can get reviews removed.') }
  if (link && !t.includes(link)) { t = `${t}\n${link}`; fixed = true; notes.push('Added your Google review link.') }
  if (!link) { unsure = true; notes.push('Add your Google review link first (Review Booster, Settings).') }
  if (t.length > 320) notes.push('Long for a text message. Shorter messages get more replies.')
  return { text: t, check: result(notes, fixed, unsure, sigOf(t)) }
}

export function canAskAgain(contact: string, asks: { contact: string; at: string }[]) {
  if (!managerOn('reviews')) return { ok: true, why: '' }
  const last = asks.find((a) => a.contact.trim().toLowerCase() === contact.trim().toLowerCase())
  if (last && Date.now() - new Date(last.at).getTime() < 30 * 86_400_000) return { ok: false, why: `You asked ${contact} on ${new Date(last.at).toLocaleDateString('en-AU', { day: 'numeric', month: 'short' })}. The manager waits 30 days before asking again.` }
  const h = new Date().getHours()
  if (h >= 21 || h < 8) return { ok: true, why: 'It’s late. Messages sent between 8am and 8pm get better replies.' }
  return { ok: true, why: '' }
}

/** Brand Kit's manager. */
export function checkBrand(c: Ctx): string[] {
  if (!managerOn('brand')) return []
  const notes: string[] = []
  const [main, second] = c.brand.colors
  if (contrast(main, '#FFFFFF') < 3 && contrast(main, '#111111') < 4.5) notes.push('Your main colour is hard to read text on. Designs will add a darker band behind words.')
  if (main && second && contrast(main, second) < 1.4) notes.push('Your first two colours look almost the same. A stronger second colour makes offers stand out.')
  if (!c.b?.logo) notes.push('No logo yet. Add one in Settings, Business.')
  if (c.brand.tagline.length > 90) notes.push('Your tagline is long. Under 60 characters fits on designs.')
  if (!c.brand.confirmed) notes.push('Have a look and press “This is right” so every mini-tool uses it.')
  return notes
}

/** Goals & Plan's manager. */
export function checkGoal(g: Goal | undefined, high: number): string[] {
  if (!managerOn('goals') || !g) return []
  const notes: string[] = []
  if (g.target > Math.max(3, high * 3)) notes.push(`That target is well above what this plan usually gives (about ${high} a month). It’s fine to aim high, but you may need more posts, flyers or ads.`)
  if (g.target < 1) notes.push('Set a target of at least 1.')
  const age = (Date.now() - new Date(g.startedAt).getTime()) / 86_400_000
  if (age > 10 && !g.logs.length) notes.push('Log your results each week (one tap) so the plan can learn what works.')
  return notes
}

/** Content Calendar's manager. */
export function checkCalendar(posts: Post[], tasks: Task[], c: Ctx): string[] {
  if (!managerOn('calendar')) return []
  const notes: string[] = []
  const live = posts.filter((p) => p.status !== 'skipped' && new Date(p.when).getTime() > Date.now() - 86_400_000)
  const byDay = new Map<string, number>()
  for (const p of live) { const k = new Date(p.when).toDateString(); byDay.set(k, (byDay.get(k) ?? 0) + 1) }
  for (const [day, n] of byDay) if (n > 3) notes.push(`${n} posts on ${new Date(day).toLocaleDateString('en-AU', { weekday: 'short', day: 'numeric', month: 'short' })}. Spread them out.`)
  const sorted = live.map((p) => new Date(p.when).getTime()).sort((a, b) => a - b)
  for (let i = 1; i < sorted.length; i++) if (sorted[i] - sorted[i - 1] > 8 * 86_400_000) { notes.push('There’s a gap of more than a week with no posts. Posting regularly matters more than posting a lot.'); break }
  const waiting = live.filter((p) => p.status === 'waiting' && new Date(p.when).getTime() < Date.now() + 86_400_000)
  if (waiting.length) notes.push(`${waiting.length} post${waiting.length > 1 ? 's go' : ' goes'} out within a day but ${waiting.length > 1 ? 'are' : 'is'} still waiting for you to approve.`)
  const overdue = tasks.filter((t) => !t.done && new Date(t.date).getTime() < Date.now() - 86_400_000)
  if (overdue.length) notes.push(`${overdue.length} task${overdue.length > 1 ? 's are' : ' is'} overdue.`)
  if (!live.length) notes.push(`Nothing planned yet. Press “Plan my week” and it fills the calendar for a ${c.profile.type.toLowerCase()}.`)
  return notes
}

// ---------- Managers for the main tools added in the redesign ----------

const SPAMMY = /\b(act now|100% free|click here|limited time only|urgent|winner|cash prize|risk[- ]free|buy now|once in a lifetime)\b/gi

/** Email & SMS's manager: the Spam Act basics (consent, who it's from, a way to opt out), length and spammy words. */
export function checkMessage(channel: 'email' | 'sms', subject: string, body: string, consented: number, total: number, businessName: string): string[] {
  if (!managerOn('email')) return []
  const notes: string[] = []
  if (total && consented < total) notes.push(`${total - consented} of ${total} people haven’t said yes to messages. In Australia you need their OK first (the Spam Act), so they’re left out.`)
  if (!/stop|unsubscribe|opt out/i.test(body)) notes.push('Add a way to stop getting messages (for example “Reply STOP”). The law needs one in every message.')
  if (businessName && !body.toLowerCase().includes(businessName.toLowerCase())) notes.push(`Say who it’s from: add “${businessName}” to the message.`)
  if (channel === 'sms') {
    const len = body.length
    if (len > 160) notes.push(`${len} characters is ${Math.ceil(len / 153)} texts. Under 160 is one text and cheaper.`)
  } else {
    if (!subject.trim()) notes.push('Add a subject line.')
    if (subject.length > 60) notes.push('Short subject lines (under 50 characters) get opened more.')
    if (body.length > 1500) notes.push('Long emails get skimmed. Keep it to one main point.')
  }
  const spam = (subject + ' ' + body).match(SPAMMY)
  if (spam?.length) notes.push(`Words like “${spam[0]}” can send messages to spam folders.`)
  if (/\b[A-Z]{5,}\b/.test(subject)) notes.push('Avoid capitals in the subject. It reads as shouting and looks like spam.')
  if (body.includes('{first}') && !/\{first\}/.test(body.split('\n')[0] || '')) notes.push('The first name is used further down only. Most people expect it in the greeting.')
  return notes
}

/** Offers' manager: clear terms, an end date and claims the ACCC would question. */
export function checkOffer(title: string, details: string, terms: string, ends: string): string[] {
  if (!managerOn('offers')) return []
  const notes: string[] = []
  if (!ends) notes.push('Add an end date. Offers with a deadline get more people to act.')
  else if (new Date(ends).getTime() < Date.now()) notes.push('The end date has passed. Change it or switch the offer off.')
  else if (new Date(ends).getTime() > Date.now() + 90 * 86_400_000) notes.push('Over 3 months is a long time for an offer. A shorter one feels more special.')
  if (!terms.trim()) notes.push('Add short terms (who it’s for, one per person), so there’s no confusion later.')
  if (/\bfree\b/i.test(title + details) && !/\bwith\b|\bwhen\b|\bfirst\b/i.test(title + details + terms)) notes.push('If “free” needs something bought first, say so. The ACCC says “free” must really be free.')
  if (/(\d+)%/.test(title) && Number(/(\d+)%/.exec(title)![1]) >= 50) notes.push('Big discounts can cost more than they bring in. Check you still make money on it.')
  if (/\bwas \$|\busually \$|\bnormally \$/i.test(title + details)) notes.push('Only say “was $X” if you really charged that price recently, or it can mislead.')
  const claims = (title + ' ' + details).match(CLAIMS)
  if (claims?.length) notes.push(`“${claims[0]}” is a claim you’d need to prove.`)
  if (title.length > 60) notes.push('Shorter offer names are easier to remember.')
  return notes
}

export function checkReferral(give: string, get: string, code: string): string[] {
  if (!managerOn('referrals')) return []
  const notes: string[] = []
  if (!give.trim() || !get.trim()) notes.push('Say what the friend gets and what the customer gets. Both sides should win.')
  if (!/^[A-Z0-9]{4,12}$/.test(code)) notes.push('Use a short code with letters and numbers only (4 to 12), so it’s easy to type.')
  return notes
}

export function checkPage(head: string, sub: string, link: string, area: string): string[] {
  if (!managerOn('pages')) return []
  const notes: string[] = []
  if (head.length > 70) notes.push('The heading is long. Under 60 characters also fits Google’s results.')
  if (sub.length < 50) notes.push('Add a sentence on who you help and where. It helps people and Google.')
  if (!link) notes.push('Add your main link (Settings), so the button goes somewhere.')
  if (area && !(head + sub).toLowerCase().includes(area.toLowerCase())) notes.push(`Mention ${area} on the page. Local words help you show up in local searches.`)
  return notes
}

/** Leads' manager: nobody left waiting. */
export function checkLeads(leads: { name: string; contact: string; status: string; at: string; next?: string }[]): string[] {
  if (!managerOn('leads')) return []
  const notes: string[] = []
  const open = leads.filter((l) => l.status === 'new' || l.status === 'talking')
  const stale = open.filter((l) => l.status === 'new' && Date.now() - new Date(l.at).getTime() > 86_400_000)
  if (stale.length) notes.push(`${stale.length} new enquir${stale.length > 1 ? 'ies are' : 'y is'} over a day old. Replying within an hour wins far more jobs.`)
  const due = open.filter((l) => l.next && new Date(l.next).getTime() < Date.now())
  if (due.length) notes.push(`${due.length} follow-up${due.length > 1 ? 's are' : ' is'} due today.`)
  const noContact = open.filter((l) => !l.contact.trim())
  if (noContact.length) notes.push(`${noContact.length} enquir${noContact.length > 1 ? 'ies have' : 'y has'} no phone or email, so you can’t follow up.`)
  return notes
}

/** Ads' manager: each network's length limits and claims. */
export function checkAd(headline: string, text: string, link: string): string[] {
  if (!managerOn('ads')) return []
  const notes: string[] = []
  if (headline.length > 30) notes.push(`Google ad headlines fit 30 characters; this one is ${headline.length}.`)
  if (text.length > 125) notes.push('Facebook shows about 125 characters before “See more”.')
  if (text.length > 90) notes.push('Google ad descriptions fit 90 characters.')
  const claims = (headline + ' ' + text).match(CLAIMS)
  if (claims?.length) notes.push(`“${claims[0]}” needs proof, and ad platforms often reject it.`)
  if (!link) notes.push('Add your main link (Settings), so the ad sends people somewhere.')
  return notes
}

/** Reply helpers' manager (reviews and comments): polite, private for problems, no personal details. */
export function checkReply(text: string, mini: MiniId): string[] {
  if (!managerOn(mini)) return []
  const notes: string[] = []
  if (/\b(you are wrong|that's not true|liar|never happened)\b/i.test(text)) notes.push('Arguing in public puts other customers off. Stay calm and take it to a private chat.')
  if (PHONE.test(text) && mini === 'comments') notes.push('Check it’s your business number, never a customer’s.')
  PHONE.lastIndex = 0
  if (/\b(address|lives at|\d+ [a-z]+ (street|st|road|rd|ave))\b/i.test(text)) notes.push('Never post a customer’s address or private details.')
  if (text.length > 600) notes.push('Shorter replies read better. Two or three sentences is plenty.')
  return notes
}

export function checkVideo(caption: string): string[] {
  if (!managerOn('video')) return []
  const notes: string[] = []
  if (caption.length > 150) notes.push('Short captions work best on videos. Under 150 characters.')
  if (!/https?:|\.\w{2,}/.test(caption)) notes.push('Add your link or say where to find you.')
  return notes
}
