import { formatFor, titleOf, writePost, type Ctx } from '../brain'
import { DESIGN_TEMPLATES, palette, rgb, SIZES } from '../draw'
import { upcoming } from '../kb/seasons'
import type { Pillar } from '../kb/playbooks'
import { checkDesign, checkPost, checkSchedule } from '../managers'
import { designForPost, ensureWeek, postNetworks } from '../plan'
import { NETWORK_NAME, newId, useMkt, type Chat, type ChatMsg, type Design, type DesignSize, type Network, type Post } from '../store'
import { publish } from '../social/api'
import { videoScripts } from '../words'
import { parseWhen, say, WHEN } from './when'
import { addEmoji, cap, headlineOf, insert, lengthen, retone, sentences, shorten, writeAbout, type Tone } from './write'

/*
 * The Marketing chat's brain. Reads what the owner types, works out what they want, and does it with the tools
 * Marketing AI already has: the post writer, Design Studio, the calendar, the accounts and the free managers.
 * All plain code on this computer: no AI service, no credits, and it only ever sees this business's own data.
 */

type Reply = Omit<ChatMsg, 'id' | 'at' | 'who'>

// ---------- reading ----------
const NETS: [Network, string][] = [['facebook', 'facebook|fb|face book'], ['instagram', 'instagram|insta|ig'], ['google', 'google(?: business| maps)?'], ['x', 'twitter|x(?: \\(twitter\\))?'], ['reddit', 'reddit'], ['youtube', 'youtube|you tube|yt'], ['tiktok', 'tiktok|tik tok']]
const NET = `(?:${NETS.map(([, r]) => r).join('|')})`
const NET_LIST = `(?:my |our |the )?${NET}(?:(?:,| and| &|, and) (?:my |our |on )?${NET})*(?: (?:page|account|feed|only))?`
const netsIn = (t: string): Network[] => NETS.filter(([, r]) => new RegExp(`(?:^|[^a-z])(?:${r})(?=$|[^a-z])`, 'i').test(t)).map(([n]) => n)
const names = (n: Network[]) => { const l = n.map((x) => NETWORK_NAME[x].replace(' (Twitter)', '')); return l.length > 1 ? `${l.slice(0, -1).join(', ')} and ${l[l.length - 1]}` : l[0] || '' }

const TONES: [Tone, RegExp][] = [
  ['fun', /\b(?:fun(?:ny|nier|ner)?|playful|humou?r(?:ous)?|silly|cheeky|jok(?:e|ey|ing))\b/],
  ['professional', /\b(?:professional|formal|serious|corporate|businesslike)\b/],
  ['calm', /\b(?:calm(?:er)?|relaxed|gentle|softer|chill)\b/],
  ['exciting', /\b(?:excit(?:ing|ed)|energetic|hype|punch(?:y|ier)|bold(?:er)?|catch(?:y|ier))\b/],
  ['friendly', /\b(?:friendl(?:y|ier)|warm(?:er)?|casual|nicer)\b/],
]
const toneIn = (t: string) => TONES.find(([, re]) => re.test(t))?.[0]

const STYLES: [RegExp, string][] = [[/before (?:and|&) after/, 'beforeafter'], [/announcement/, 'announce'], [/\boffer\b/, 'offer'], [/\btip\b/, 'tip'], [/quote|happy customer|review/, 'quote'], [/coming up|event/, 'event'], [/\bphoto\b/, 'photo'], [/headline|big words|plain|simple/, 'headline']]
const SIZE_WORDS: [RegExp, DesignSize][] = [[/\bsquare\b/, 'square'], [/\bportrait\b|\btall(?:er)?\b/, 'portrait'], [/\bstor(?:y|ies)\b|\bvertical\b|\breels?\b/, 'story'], [/\bwide(?:r)?\b|\blandscape\b/, 'wide']]
const COLOURS: Record<string, string> = { black: '#111111', dark: '#111111', white: '#ffffff', light: '#ffffff', red: '#dc2626', orange: '#f97316', yellow: '#facc15', gold: '#eab308', green: '#16a34a', blue: '#2563eb', navy: '#1e3a8a', teal: '#0d9488', purple: '#7c3aed', pink: '#ec4899', brown: '#78350f', grey: '#6b7280', gray: '#6b7280' }

/** Fixes small typing slips in the words this chat listens for ("shoter", "instgram"). */
const VOCAB = ['instagram', 'facebook', 'youtube', 'reddit', 'tiktok', 'google', 'shorter', 'longer', 'funnier', 'friendlier', 'professional', 'tomorrow', 'monday', 'tuesday', 'wednesday', 'thursday', 'friday', 'saturday', 'sunday', 'headline', 'emojis', 'hashtags', 'picture', 'photo', 'colour', 'change', 'replace', 'remove', 'delete', 'approve', 'schedule', 'another', 'different', 'version', 'create', 'write', 'christmas', 'offer', 'square', 'portrait', 'button']
function slip(a: string, b: string) {
  if (Math.abs(a.length - b.length) > 1 || a[0] !== b[0]) return false
  let i = 0; while (i < a.length && a[i] === b[i]) i++
  let j = 0; while (j < Math.min(a.length, b.length) - i && a[a.length - 1 - j] === b[b.length - 1 - j]) j++
  const da = a.length - i - j, db = b.length - i - j
  return (da <= 1 && db <= 1) || (da === 2 && db === 2 && a[i] === b[i + 1] && a[i + 1] === b[i])
}
const unslip = (t: string, vocab = VOCAB) => t.replace(/[a-z]{5,}/gi, (w) => { const l = w.toLowerCase(); return VOCAB.includes(l) || vocab.some((v) => l === v + 's' || l === v + 'd') ? w : vocab.find((v) => slip(l, v)) ?? w })
const CERTAIN = ['instagram', 'facebook', 'tomorrow', 'monday', 'tuesday', 'wednesday', 'thursday', 'friday', 'saturday', 'sunday']

const bestHour = (c: Ctx) => (day: number) => c.pb.times.find(([d]) => d === day)?.[1] ?? c.pb.times[0]?.[1] ?? 10

/** The next good times to post for this kind of business that aren't taken yet. */
function nextSlots(c: Ctx, n: number, from = new Date()): Date[] {
  const taken = new Set(useMkt.getState().posts.filter((p) => p.status === 'waiting' || p.status === 'approved').map((p) => new Date(p.when).getTime()))
  const now = new Date(), out: Date[] = []
  for (let k = 0; out.length < n && k < 60; k++) for (const [day, hour] of c.pb.times) {
    const d = new Date(from.getFullYear(), from.getMonth(), from.getDate() + k, hour)
    if (d.getDay() === day && out.length < n && d.getTime() > now.getTime() + 30 * 60_000 && !taken.has(d.getTime())) out.push(d)
  }
  while (out.length < n) out.push(new Date(now.getTime() + (out.length + 1) * 86_400_000))
  return out.sort((a, b) => a.getTime() - b.getTime())
}

// ---------- undo (while the Hub is open) ----------
type Snap = { posts: { id: string; post?: Post; design?: Design }[]; postId?: string }
const past = new Map<string, Snap[]>()
const snap = (chat: Chat, ids: string[]) => {
  const s = useMkt.getState()
  const list = past.get(chat.id) ?? []
  list.push({ postId: chat.postId, posts: ids.map((id) => { const post = s.posts.find((p) => p.id === id); return { id, post, design: s.designs.find((d) => d.id === post?.designId) } }) })
  past.set(chat.id, list.slice(-20))
}
function undo(chat: Chat): Reply {
  const last = past.get(chat.id)?.pop()
  if (!last) return { text: 'There’s nothing to undo.' }
  const s = useMkt.getState()
  for (const { id, post, design } of last.posts) {
    if (s.posts.find((p) => p.id === id)?.status === 'posted') return { text: 'That post has already gone out, so I can’t undo it.' }
    if (!post) { s.updatePost(id, { status: 'skipped' }); chat.postIds = chat.postIds.filter((x) => x !== id); continue }
    if (design) s.saveDesign(design)
    s.updatePost(id, { text: post.text, edits: post.edits, networks: post.networks, when: post.when, status: post.status === 'approved' ? 'waiting' : post.status, designId: post.designId, check: post.check, topic: post.topic, noTags: post.noTags, noLink: post.noLink, pillar: post.pillar, event: post.event, template: post.template })
  }
  chat.postId = last.postId
  return { text: 'Undone.', posts: last.postId ? [last.postId] : undefined }
}

// ---------- making ----------
const MAKE = /^(?:(?:ok(?:ay)?|hey|hi|now|also|all ?right|alright|so|and|then|cool|great|thanks)[,!. ]+)*(?:(?:can|could|would|will) (?:you|u|we) |please |pls |i(?:'d| would) like (?:you to )?|i (?:want|need) (?:you to )?|let's |lets |help me |go ahead and )*(?:please |also |just )*(?:(?:build|make|create|write|generate|do|draft|design|give|prepare|whip up|put together|set up|come up with|want|need|have|get)(?: me| us| up)? ?)?/i
const THING = /^((?:[\w%'-]+ ){0,6}?)(posts?|ads?|adverts?|captions?|stor(?:y|ies)|something)\b(?! (?:says?|is|was|has|looks?|needs?)\b)(.*)$/is
const LEAD = /^[\s,:-]*(?:that(?:'s| is| are)? |which is |please )?(?:all )?(?:that|about|regarding|based (?:on|off|around)(?: of)?|for|saying|says|telling (?:people|everyone|customers)(?: that| about)?|to (?:say|tell (?:people|everyone|customers)|promote|advertise|announce|sell|share|let (?:people|everyone|customers) know|celebrate)(?: that| about)?|promoting|announcing|advertising|celebrating|on|of|with|where|to)\b[\s:,-]*(?:this|the following)?(?=\s*:)?[\s:,-]*/i
const COUNT: Record<string, number> = { two: 2, three: 3, four: 4, five: 5, six: 6, seven: 7, couple: 2, few: 3, some: 3 }

interface Ask { topics: string[]; n: number; nets: Network[]; when?: ReturnType<typeof parseWhen>; /** Spread them out from this day ("for next week"). */ from?: Date; tone?: Tone; size?: DesignSize }

/** "Make me a funny Instagram post for Friday about our summer sale" -> what, where, when and how. */
function readCreate(o: string, c: Ctx, hasPost: boolean): Ask | null {
  const t = o.replace(/[’‘]/g, "'").trim()
  const made = t.match(MAKE)?.[0] ?? ''
  const body = t.slice(made.length)
  const m = body.match(THING)
  const verb = /\b(?:build|make|create|write|generate|do|draft|design|give|prepare|whip|put|set|come|want|need|like|get)\b/i.test(made)
  if (!m) return null
  const pre = m[1].toLowerCase(), thing = m[2].toLowerCase()
  let rest = m[3]
  if (hasPost && /\b(?:the|this|that|my|it|your)\b/.test(pre) && !LEAD.test(rest)) return null
  if (hasPost && !verb && !/\b(?:an?|new|another|one|more|\d+)\b/.test(pre) && !LEAD.test(rest)) return null
  if (thing === 'something' && !LEAD.test(rest)) return null
  // "post it on Friday", "add something about..." are changes, not new posts.
  if (/\b(?:add|change|remove|delete|open|show|edit|switch|approve|move|schedule|undo|duplicate)\b/.test(pre) || /^ (?:it|this|now)\b/i.test(rest) || (!pre && !verb && /^ that\b/i.test(rest))) return null
  const ask: Ask = { topics: [], n: 1, nets: netsIn(pre), tone: toneIn(pre), size: thing.startsWith('stor') ? 'story' : SIZE_WORDS.find(([re]) => re.test(pre))?.[1] }
  const num = pre.match(/\b(\d+|two|three|four|five|six|seven|couple|few|some)\b/)?.[1]
  if (num && /s$|ies$/.test(thing)) ask.n = Math.min(7, Math.max(1, COUNT[num] ?? +num))
  const week = rest.match(/^ (?:for |to go out |over )?(next|this|the) (?:week|7 days)\b/i)
  if (week) { if (week[1].toLowerCase() === 'next') { const d = new Date(); ask.from = new Date(d.getFullYear(), d.getMonth(), d.getDate() + (((8 - d.getDay()) % 7) || 7)) } rest = rest.slice(week[0].length) }
  // Where and when, straight after "post": "a post for instagram on friday about ..."
  for (let k = 0; k < 3; k++) {
    const where = rest.match(new RegExp(`^ (?:for|on|to|in) ${NET_LIST}(?=$|[ ,.:])`, 'i'))
    if (where) { ask.nets.push(...netsIn(where[0])); rest = rest.slice(where[0].length); continue }
    const when = rest.match(new RegExp(`^ (?:for |on |to go out |going out |scheduled for )*(${WHEN})(?=$|[ ,.:]+(?:about|for|that|saying|to|on|with|based)\\b|[.,]?$)`, 'i'))
    if (when) { ask.when = parseWhen(when[1], bestHour(c)); rest = rest.slice(when[0].length); continue }
    break
  }
  // "a post that tells parents their kids can earn money" -> "Parents, your kids can earn money"
  const told = rest.match(/^ (?:that |which |to )?(?:tells?|telling|lets?|letting) (?:our |my |the )?(\w+)(?: know)?(?: that)? ((?!about\b).+)$/is)
  let topic = told ? (/^(?:people|everyone|them|customers|clients|users|followers)$/i.test(told[1]) ? told[2] : `${cap(told[1])}, ${told[2].replace(/\btheir\b/gi, 'your').replace(/\bthey\b/gi, 'you')}`) : rest.replace(LEAD, '').trim()
  for (let k = 0; k < 4; k++) {
    topic = topic.replace(/[\s,]+(?:please|pls|thanks|thank you|or whatever|or something|and stuff)[.!]?$/i, '').trim()
    const where = topic.match(new RegExp(`(?:^|[\\s,]+)(?:for|on|to) ${NET_LIST}[.!]?$`, 'i'))
    if (where) { ask.nets.push(...netsIn(where[0])); topic = topic.slice(0, -where[0].length); continue }
    const tone = topic.match(/[\s,]+(?:in an? |with an? |but |make it |keep it )?(?:really |very |bit )?([a-z]+) ?(?:way|tone|style|voice)?[.!]?$/i)
    if (tone && /\b(?:in an?|with an?|but|make it|keep it|way|tone|style|voice)\b/i.test(tone[0]) && toneIn(tone[1].toLowerCase())) { ask.tone = toneIn(tone[1].toLowerCase()); topic = topic.slice(0, -tone[0].length); continue }
    const when = topic.match(new RegExp(`[\\s,]+(?:to go out|going out|to post|scheduled for|schedule (?:it )?for|to be posted)(?: on)? (${WHEN})[.!]?$`, 'i'))
    if (when) { ask.when = parseWhen(when[1], bestHour(c)); topic = topic.slice(0, -when[0].length); continue }
    break
  }
  ask.topics = topic.split(/\s*(?:,|,? and|\.)\s+(?:then )?(?:one|another|another one|a post|another post|a second one)\s+(?:about|for|on)\s+/i).map((x) => x.trim()).slice(0, 7)
  ask.nets = [...new Set(ask.nets)]
  return ask
}

function create(c: Ctx, chat: Chat, ask: Ask, quote: string, photo?: string): Reply {
  const s0 = useMkt.getState()
  const jobs = ask.topics.length > 1 ? ask.topics : Array.from({ length: ask.n }, () => ask.topics[0] || '')
  const nets = ask.nets.length ? ask.nets : postNetworks(c)
  const slots = nextSlots(c, jobs.length, ask.from)
  const used = s0.posts.slice(-40).map((p) => p.template || '')
  const made: Post[] = []
  let need = ''
  jobs.forEach((topic, i) => {
    const s = useMkt.getState()
    const seed = s.posts.length + i
    const w = writeAbout(c, topic, seed, used, quote)
    if (w.template) used.push(w.template)
    need ||= w.ask || ''
    const text = ask.tone ? retone(w.text, ask.tone, seed) : writeVoice(c, w.text)
    const base = designForPost(c, w.pillar, text, w.event, seed)
    const d = checkDesign({ ...base, ...(w.headline ? { headline: w.headline, sub: w.sub ?? '', template: w.design || base.template } : {}), ...(ask.size ? { size: ask.size } : {}), ...(photo ? { photo, template: w.design === 'offer' ? 'offer' : 'photo' } : {}) }, c)
    s.saveDesign(d)
    let p: Post = { id: newId(), createdAt: new Date().toISOString(), pillar: w.pillar, text, template: w.template, networks: nets, when: slots[i].toISOString(), status: 'waiting', designId: d.id, from: nets.length === 1 && nets[0] === 'google' ? 'google' : 'writer', event: w.event, topic: topic || undefined }
    if (ask.when && !i) p.when = ask.when.date.toISOString()
    else if (w.on && !ask.from && w.on.start.getTime() - 86_400_000 * Math.min(5, w.on.lead) > Date.now()) { const d = new Date(w.on.start); d.setDate(d.getDate() - Math.min(5, w.on.lead)); d.setHours(bestHour(c)(d.getDay()), 0, 0, 0); p.when = d.toISOString() }
    else p = checkSchedule(p, c, s.posts).post
    made.push(checkPost(p, c, s.posts))
    s.addPosts([made[made.length - 1]])
  })
  const ids = made.map((p) => p.id)
  const list = past.get(chat.id) ?? []
  list.push({ postId: chat.postId, posts: ids.map((id) => ({ id })) }); past.set(chat.id, list.slice(-20))
  chat.postIds = [...chat.postIds, ...ids]
  chat.postId = ids[0]
  if (chat.title === 'New chat') chat.title = headlineOf(ask.topics[0] || titleOf(made[0].text), 34)
  const one = made[0]
  const text = made.length > 1
    ? `Done. I made ${made.length} posts with pictures, for ${names(nets)}. The first one is for ${say(one.when)}. Click any of them to work on it.`
    : `Here’s your post, with a picture. It’s set for ${say(one.when)} on ${names(nets)}, and it won’t go out until you approve it.`
  return { text: [text, ask.when?.note, need, flags(one)].filter(Boolean).join('\n\n'), posts: ids, chips: need ? ['Write it differently', 'Undo'] : ['Make it shorter', 'Make it funnier', 'Different picture', 'Approve it'] }
}
const writeVoice = (c: Ctx, text: string) => (c.brand.voice === 'professional' || c.brand.voice === 'calm' ? retone(text, c.brand.voice, 0) : text)
/** What the free manager wants the owner to look at. */
const flags = (p: Post) => (p.check?.verdict === 'unsure' ? p.check.notes.filter((n) => /^(Check the price|Can you prove|Very like|YouTube|TikTok|Instagram needs)/.test(n)).slice(0, 2).join(' ') : '')

// ---------- changing ----------
interface Draft { p: Post; d?: Design; moved: boolean }
type Change = string | { no: string } | null

const WORDS_OF = /^(?:the )?(headline|title|heading|big words|big text|main text on (?:the )?picture|small words|small text|subtitle|sub ?heading|button(?: text| words)?|cta|text|words|wording|caption|post|topic|subject|colou?rs?|time|date|day|style|design|template|size|picture|image|photo|tone|link)(?: (?:on|of|in) (?:the )?(?:picture|image|post|photo|design))?$/i

/** Changes one thing in the draft. Returns what was done, why it can't be, or null when this isn't a change. */
function change(o: string, c: Ctx, x: Draft, un: (s: string) => string, seed: number): Change {
  const t = o.replace(/[’‘]/g, "'").replace(/^(?:(?:ok(?:ay)?|and|then|also|now|but|actually|hmm|no(?=,)|yes|yeah|cool|great|nice|alright)[, ]+)*(?:(?:can|could|would) you |please |pls |i want (?:you )?to |i'd like to |let's |just |maybe )*(?:please |also |just )*/i, '').replace(/[,]? (?:please|pls|thanks)[.!]?$/i, '').trim().replace(/[.!]$/, '')
  const l = t.toLowerCase()
  const plain = (s: string) => un(s).replace(/^["“'‘]+|["”'’]+$/g, '').trim()
  const { p } = x
  const pic = (patch: Partial<Design>, note: string): Change => {
    if (!x.d) { x.d = designForPost(c, p.pillar, p.text, p.event, seed) ; p.designId = x.d.id }
    if (x.d.image && !('image' in patch)) return { no: 'This picture is your own finished design, so I can’t change the inside of it. Say “use a template” to swap it for one I can edit.' }
    x.d = { ...x.d, ...patch }; return note
  }
  const words = (text: string, note: string): Change => { p.text = text; p.edits = {}; return note }
  let m: RegExpMatchArray | null

  // Set a part directly
  const part = (key: string, val: string): Change => {
    const k = key.toLowerCase(), v = plain(val)
    if (!v) return null
    if (/headline|title|heading|big|main/.test(k) && !/sub/.test(k)) return pic({ headline: cap(v) }, `The big words on the picture now say “${cap(v)}”.`)
    if (/small|sub ?title|sub ?heading/.test(k)) return pic({ sub: cap(v) }, `The small words on the picture now say “${cap(v)}”.`)
    if (/button|cta/.test(k)) return pic({ cta: cap(v) }, `The button on the picture now says “${cap(v)}”.`)
    if (/topic|subject/.test(k)) return rewrite(v)
    if (/colou?r/.test(k)) return colour(v.toLowerCase())
    if (/time|date|day/.test(k)) return timing(v)
    if (/style|design|template|picture|image|photo|size/.test(k)) return look(v.toLowerCase())
    if (/tone/.test(k)) { const tone = toneIn(v.toLowerCase()); return tone ? words(retone(p.text, tone, seed), `Made it more ${tone === 'fun' ? 'fun' : tone}.`) : null }
    if (/link/.test(k)) return /\./.test(v) && c.link && p.text.includes(c.link) ? words(p.text.split(c.link).join(v), `Changed the link to ${v}.`) : null
    p.noLink = !!c.link && !v.includes(c.link)
    return words(cap(v), 'Used your words exactly.')
  }
  const rewrite = (topic: string): Change => {
    const w = writeAbout(c, topic, seed)
    p.noLink = false; p.topic = topic; p.pillar = w.pillar; p.event = w.event; p.template = w.template
    if (!x.d?.image && w.headline) pic({ headline: w.headline, sub: w.sub ?? '', template: x.d?.photo ? x.d.template : w.design || 'headline' }, '')
    return words(writeVoice(c, w.text), `Rewrote it about ${topic.length > 60 ? 'that' : `“${topic}”`}.${w.ask ? ' ' + w.ask : ''}`)
  }
  const colour = (v: string): Change => {
    const name = Object.keys(COLOURS).find((k) => new RegExp(`\\b${k}(?:er)?\\b`).test(v))
    const cur = x.d?.scheme ?? 0
    if (!name) return pic({ scheme: (cur + 1) % 4 }, 'Tried the next of your brand colours.')
    const dist = (a: string) => { const A = rgb(a), B = rgb(COLOURS[name]); return Math.hypot(A[0] - B[0], A[1] - B[1], A[2] - B[2]) }
    const best = [0, 1, 2, 3].map((i) => ({ i, n: dist(palette(c.brand, i).bg) })).sort((a, b) => a.n - b.n)[0]
    if (best.n > 110) return { no: `${cap(name)} isn’t one of your brand colours, and pictures always use those so everything matches. You can change them in your Brand Kit (Settings), or say “different colours”.` }
    return pic({ scheme: best.i }, `Made the picture ${name}, from your brand colours.`)
  }
  const look = (v: string): Change => {
    if (x.d?.image && /template/.test(v)) return pic({ image: undefined, own: undefined, canva: undefined }, 'Swapped to a template I can edit.')
    const size = SIZE_WORDS.find(([re]) => re.test(v))
    if (size) return pic({ size: size[1] }, `Changed the picture to the ${SIZES[size[1]].label.toLowerCase()} size.`)
    const st = STYLES.find(([re]) => re.test(v))
    if (st) { const info = DESIGN_TEMPLATES.find((y) => y.id === st[1])!; return pic({ template: st[1] }, `Changed the picture to the “${info.name}” style.${info.needs && !x.d?.photo ? ' It needs a photo: add one with the picture button below.' : ''}`) }
    if (Object.keys(COLOURS).some((k) => new RegExp(`\\b${k}(?:er)?\\b`).test(v)) || /colou?r/.test(v)) return colour(v)
    return null
  }
  const nextLook = (): Change => { const ids = DESIGN_TEMPLATES.filter((y) => !y.needs || (y.needs === 'photo' && x.d?.photo)).map((y) => y.id); const i = ids.indexOf(x.d?.template || ''); return pic({ template: ids[(i + 1) % ids.length], scheme: ((x.d?.scheme ?? 0) + 1) % 3 }, 'Here’s a different picture.') }
  const timing = (v: string): Change => {
    const w = parseWhen(unslip(v), bestHour(c), new Date(p.when))
    if (!w) return null
    p.when = w.date.toISOString(); x.moved = true
    return `It’s now set for ${say(w.date)}.${w.note ? ' ' + w.note : ''}`
  }

  if ((m = t.match(/^(?:make|set|have|change|update|edit)?\s*(?:the )?(headline|title|heading|big words|big text|small words|small text|subtitle|sub ?heading|button|text|words|wording|caption|post)(?: (?:on|of|in) (?:the )?(?:picture|image|post|design))?(?: (?:to |should |now )?(?:say|says|read|be)|\s*:| to(?: say| be)?)\s*:?\s+(.+)$/is)) && !(/^(?:text|words|wording|caption|post)$/i.test(m[1]) && (toneIn(m[2].toLowerCase()) && m[2].split(' ').length < 4 || new RegExp(`^(?:on |for )?${WHEN}$`, 'i').test(m[2])))) return part(m[1], m[2])
  if ((m = l.match(/^(?:change|edit|update|fix) (?:the |my )?(headline|title|heading|big words|small words|subtitle|button|text|words|wording|caption|time|date|day|topic)(?: on (?:the )?picture)?$/))) return { no: `What should it be? Type “change the ${m[1]} to …”.` }
  if ((m = t.match(/^(?:make (?:it|the post|this) say|have it say|it should say|(?:use|write) (?:these|this|exactly)(?: words| exactly)?)[\s:]+(.+)$/is))) return part('text', m[1])
  if ((m = t.match(/^(?:make|change|rewrite|redo) (?:it|this|this post|the post|the topic|this one)(?: to be)?(?: to| so it's)? (?:about|be about)\s+(.+)$/is)) || (m = t.match(/^(?:change|switch) the (?:topic|subject) to\s+(.+)$/is))) return rewrite(plain(m[1]))

  // Swap words
  if ((m = t.match(/^(?:change|replace|swap|switch|correct|fix)\s+(.+?)\s+(?:to|with|for|into)\s+(.+)$/is))) {
    const from = plain(m[1]), to = plain(m[2])
    const key = from.match(WORDS_OF)
    if (key) return part(key[1], m[2])
    if (/^(?:it|this|this post)$/i.test(from)) { const r = timing(to) ?? look(to.toLowerCase()); if (r) return r }
    const find = from.replace(/^the (?:words?|bit|part) /i, '')
    const re = new RegExp(find.replace(/[.*+?^${}()|[\]\\]/g, '\\$&').replace(/['’‘]/g, "['’‘]"), 'gi')
    const keep = (hit: string) => (/^[A-Z]/.test(hit) ? cap(to) : to)
    let hit = false
    // The link stays as it is, even when a word in it matches.
    const swapped = c.link && !find.includes('.') ? p.text.split(c.link).map((y) => y.replace(re, keep)).join(c.link) : p.text.replace(re, keep)
    if (swapped !== p.text) { words(swapped, ''); hit = true }
    re.lastIndex = 0
    if (x.d && !x.d.image && re.test(x.d.headline + '\n' + x.d.sub + '\n' + (x.d.cta || ''))) { x.d = { ...x.d, headline: x.d.headline.replace(re, keep), sub: x.d.sub.replace(re, keep), cta: x.d.cta?.replace(re, keep) }; hit = true }
    // "change 5pm to 6pm": not in the words, so it's the posting time.
    if (!hit && new RegExp(`^${WHEN}$`, 'i').test(find)) { const r = timing(to); if (r) return r }
    return hit ? `Changed “${find}” to “${to}”.` : { no: `I can’t find “${find}” in this post. Copy the words just as they are in the post, or edit them on the right.` }
  }

  // Take things out
  if (/^(?:no|without|remove|delete|take out|take off|take|get rid of|cut|drop|lose|don't (?:post|put|use|include)|not)\b/.test(l)) {
    const what = t.replace(/^(?:no|without|remove|delete|take out|take off|take|get rid of|cut|drop|lose|don't (?:post|put|use|include)(?: it)?|not)\s*/i, '').replace(/^(?:all )?(?:of )?(?:the |any |my |our )?/i, '').replace(/ (?:out|off|away)$/i, '')
    const w = what.toLowerCase()
    if (/^(?:it|this|post|this post|that|that post)$/.test(w)) return null // the whole post: handled by the caller
    if (/^emojis?/.test(w)) return words(p.text.replace(/\s*\p{Extended_Pictographic}[\uFE0F\u200D\p{Extended_Pictographic}]*/gu, ''), 'Took out the emojis.')
    if (/^hash ?tags?/.test(w)) { p.noTags = true; return words(p.text.replace(/\s*#\w+/g, ''), 'Took out the hashtags.') }
    if (/^(?:link|website|web ?site link|url)/.test(w)) { p.noLink = true; return words(noLink(p.text, c.link), 'Took out the link.') }
    if (/^(?:photo|picture|image)/.test(w)) { if (x.d?.photo) return pic({ photo: undefined, photo2: undefined, template: x.d.template === 'photo' || x.d.template === 'beforeafter' ? 'headline' : x.d.template }, 'Took your photo out of the picture.'); x.d = undefined; p.designId = undefined; return 'Took the picture off the post.' }
    if (/^button/.test(w)) return { no: 'The button is part of the design, so it can’t come off, but I can change its words. Say “change the button to …”.' }
    const nets = netsIn(w)
    if (nets.length && new RegExp(`^(?:it )?(?:from |on |to )?${NET_LIST}$`, 'i').test(w)) { const left = p.networks.filter((n) => !nets.includes(n)); if (!left.length) return { no: 'It needs at least one place to go. Say where you want it, like “put it on Facebook”.' }; p.networks = left; p.edits = {}; return `Took off ${names(nets)}. It now goes to ${names(left)}.` }
    const s = sentences(p.text)
    const nth = w.match(/^(first|second|third|last) (?:sentence|line|part|bit)/)
    const keepSome = (list: string[], note: string): Change => (list.length ? words(list.join(' '), note) : { no: 'That would leave the post empty. Tell me what it should say instead.' })
    if (nth) { const i = { first: 0, second: 1, third: 2, last: s.length - 1 }[nth[1]]!; return keepSome(s.filter((_, k) => k !== i), `Took out the ${nth[1]} sentence.`) }
    const find = plain(what.replace(/^(?:words?|bit|part|sentence|line)(?: (?:about|that says|saying|with))? /i, ''))
    if (find.length > 1) {
      const norm = (y: string) => y.toLowerCase().replace(/[’‘]/g, "'")
      const about = /^(?:bit|part|sentence|line)/i.test(what)
      const i = norm(p.text).indexOf(norm(find))
      if (i >= 0 && !about) return keepSome([(p.text.slice(0, i) + p.text.slice(i + find.length)).replace(/\s{2,}/g, ' ').replace(/\s+([.,!?])/g, '$1').trim()].filter(Boolean), `Took out “${find}”.`)
      const k = s.findIndex((y) => norm(y).includes(norm(find)))
      if (k >= 0) return keepSome(s.filter((_, j) => j !== k), `Took out the part about ${find}.`)
      return { no: `I can’t find “${find}” in this post.` }
    }
  }

  // Put things in
  if ((m = t.match(/^(?:add|include|mention|say|tell (?:them|people|everyone)|put(?: in)?|also|insert|attach|use)\s*:?\s+(.+)$/is))) {
    const what = m[1].trim(), w = what.toLowerCase()
    const first = l.split(' ')[0]
    if (/^(?:an? |some |more |a few )?emojis?\b/.test(w)) return words(addEmoji(p.text, seed), 'Added an emoji.')
    const tags = what.match(/#\w+/g)
    if (/^(?:the |some |more )?hash ?tags?\b/.test(w) && !tags) { p.noTags = false; return 'Hashtags are on. Each network gets its own set when it goes out (none on Google or Reddit, where they don’t work).' }
    if (tags && !what.replace(/#\w+|\band\b|hash ?tags?|the|[\s,]/gi, '')) return words(`${p.text} ${tags.filter((y) => !p.text.includes(y)).join(' ')}`.trim(), `Added ${tags.join(' ')}.`)
    if (/^(?:the |our |my |a )?(?:link|website|web ?site|url|booking link)$/.test(w)) { p.noLink = false; if (!c.link) return { no: 'I don’t know your website link yet. Add it in Settings, or say “add” and type the link.' }; return p.text.includes(c.link) ? 'Your link is already in there.' : words(`${p.text} ${c.link}`, 'Added your link.') }
    if (/^(?:the |our |my |a )?(?:phone|number|phone number|mobile)$/.test(w)) return c.profile.phone ? words(insert(p.text, `Call us on ${c.profile.phone}`, c.link), 'Added your phone number.') : { no: 'I couldn’t find your phone number on your website. Say “add call us on” and then the number.' }
    if (/^(?:the |our |my |an? )?email(?: address)?$/.test(w)) return c.profile.email ? words(insert(p.text, `Email us at ${c.profile.email}`, c.link), 'Added your email address.') : { no: 'I couldn’t find your email on your website. Say “add email us at” and then the address.' }
    if (/^(?:an? |the |my |our |this |another )?(?:photo|picture|image)s?\b/.test(w)) return { no: 'Press the picture button next to the message box and pick your photo. I’ll put it on this post.' }
    if (first === 'use') { const r = look(w); if (r) return r }
    const nets = netsIn(w)
    if (nets.length && new RegExp(`^(?:it |this )?(?:to |on )?${NET_LIST}(?: (?:too|as well|also))?$`, 'i').test(w)) return network(nets, !/^put/.test(l) || /\b(?:too|also|as well)\b/.test(l))
    if (first !== 'put' && first !== 'use' && first !== 'also' && first !== 'attach' || /^(?:put|also) (?:in |say |mention |that )/.test(l)) {
      const where = w.match(/ (?:at|to|in) the (start|beginning|top|end|bottom)$/)?.[1]
      const body = plain(what.replace(/ (?:at|to|in) the (?:start|beginning|top|end|bottom)$/i, '').replace(/^(?:(?:in |also |say |mention |them |people )*(?:that |how )?(?:we also have |there's also )?)/i, (h) => h.replace(/^(?:in|also|say|mention|them|people|that|how|\s)+/i, '')).replace(/^(?:something|a (?:bit|line|sentence|part)) (?:saying|that says)(?: that)? /i, '').replace(/^(?:something|a (?:bit|line|sentence|part)) (?:about|on)(?: how)? (?=we|our|i )/i, '').replace(/^(?:something|a (?:bit|line|sentence|part)) (?:about|on) /i, 'we’re all about '))
      if (body.length > 1) return words(insert(p.text, body, c.link, where ? (/start|beg|top/.test(where) ? 'start' : 'end') : undefined), `Added “${body.length > 70 ? body.slice(0, 66) + '…' : body}”.`)
    }
  }

  function network(nets: Network[], more: boolean): Change {
    p.networks = more ? [...new Set([...p.networks, ...nets])] : nets
    p.edits = {}
    return `It now goes to ${names(p.networks)}.`
  }

  if (/\b(?:headline|title|words|text|font|logo|button)\b.*\b(?:bigger|smaller|larger|move|left|right|cent(?:er|re))\b/.test(l)) return { no: 'The words on the picture size themselves to fit. Fewer words come out bigger: try “change the headline to …” with something short.' }
  // Everything else can be combined in one go ("shorter and funnier")
  const done: string[] = []
  const add = (r: Change) => { if (typeof r === 'string' && r) done.push(r); return r }
  const short = l.split(/\s+/).length <= 16
  if (!short) return null
  if (/\b(?:different|another|new|other|change(?: the)?|next|nicer|better)\b.*\b(?:picture|image|design|template|style|look)\b/.test(l) && !STYLES.some(([re]) => re.test(l)) && !/colou?r/.test(l)) { add(nextLook()); return done.join(' ') || nextLook() }
  if (/\b(?:another version|different words|write it differently|differently|try again|reword|rewrite|redo|re-?write|new words|different version|start over|something else|new version|don't like it|i hate it)\b/.test(l) && !toneIn(l)) {
    for (let k = 0; k < 4; k++) {
      const w = p.topic ? writeAbout(c, p.topic, seed + k) : { ...writePost(c, p.pillar, { seed: seed + k, event: p.event, used: [p.template || ''] }) }
      if (writeVoice(c, w.text) !== p.text && !p.text.startsWith(w.text.slice(0, 60))) { p.template = w.template; const nt = writeVoice(c, w.text); return words(p.noLink ? noLink(nt, c.link) : nt, 'Here it is in different words.') }
    }
    const other = retone(p.text, (['friendly', 'exciting', 'fun'] as Tone[])[seed % 3], seed)
    return words(other, 'That’s your own wording, so I kept it and changed the opening. Tell me what to change, or type the words you want.')
  }
  if (/\b(?:short(?:er|en)?|less words|fewer words|too long|trim|cut it down|briefer|simpler|simplify)\b/.test(l)) { const n = shorten(p.text, c.link); if (n && n !== p.text) add(words(n, 'Made it shorter.')); else return { no: 'It’s already about as short as it can be. Tell me which words to take out.' } }
  else if (/\b(?:long(?:er)?|more (?:detail|info|words|text)\w*|too short|expand|lengthen|bigger text)\b/.test(l)) { const n = lengthen(c, p.text, seed); if (n) add(words(n, 'Made it longer, using what I know about your business.')); else return { no: 'I’ve added everything I know. Say “add …” with what else you want in it.' } }
  const tone = /\b(?:make|more|less|sound|be|keep|tone|bit|too)\b/.test(l) || l.split(' ').length <= 3 ? toneIn(l) : undefined
  if (tone) { const less = /\b(?:less|not so|too|not as)\b/.test(l); const to: Tone = less ? (tone === 'professional' ? 'friendly' : 'professional') : tone; add(words(retone(p.text, to, seed), less ? `Toned that down.` : `Made it more ${tone}.`)) }
  if (/\bemojis?\b/.test(l) && !done.length) add(/\b(?:no|less|fewer|without)\b/.test(l) ? words(p.text.replace(/\s*\p{Extended_Pictographic}\uFE0F?/gu, ''), 'Took out the emojis.') : words(addEmoji(p.text, seed), 'Added an emoji.'))
  const nets = netsIn(l)
  if (nets.length && new RegExp(`\\b(?:on|to|for|only|just|also|and|as)\\b|^${NET_LIST}$`).test(l)) add(network(nets, /\b(?:also|too|as well|add)\b/.test(l) && !/\b(?:only|just)\b/.test(l)))
  if (/\b(?:post|move|schedule|set|send|put|change|go|goes|make|do|publish|reschedule)\b/.test(l) || new RegExp(`^(?:on |for |this )?${WHEN}$`).test(l)) { const r = timing(l.replace(new RegExp(`\\b${NET}\\b`, 'g'), '')); if (r) add(r) }
  if (!done.length || /picture|image|design|colou?r|photo/.test(l)) {
    const r = /\b(?:picture|image|design|photo|colou?rs?|style|template|it|size)\b/.test(l) && /\b(?:make|use|change|try|turn|different|other|new)\b/.test(l) ? look(l) : null
    if (r && typeof r !== 'string') return r
    add(r)
  }
  return done.length ? done.join(' ') : null
}

/** The post without its link, or the "book here:" sentence that only leads to it. */
function noLink(text: string, link: string) {
  if (!link || !text.includes(link)) return text
  const out = sentences(text).filter((y) => !(y.includes(link) && y.replace(link, '').length < 34)).map((y) => (y.includes(link) ? y.split(link).join('').replace(/(?:,? or)?(?:\s+(?:at|visit))?\s*:?\s*$/, '').trim() : y)).filter(Boolean).join(' ')
  return out || text.split(link).join('').trim()
}

// ---------- finding posts ----------
function findPost(t: string, chat: Chat): Post | undefined {
  const s = useMkt.getState()
  const live = s.posts.filter((p) => p.status !== 'skipped')
  const mine = chat.postIds.map((id) => live.find((p) => p.id === id)).filter((p): p is Post => !!p)
  const i = mine.findIndex((p) => p.id === chat.postId)
  if (/\b(?:previous|last one|go back|back to the last)\b/.test(t)) return mine[i - 1]
  if (/\bnext (?:one|post)\b/.test(t)) return mine[i + 1]
  const nth = t.match(/\b(?:post |number |#)?(first|second|third|fourth|fifth|last|1st|2nd|3rd|4th|5th)\b|\b(?:post|number|#) ?(\d)\b/)
  if (nth) { const k = nth[2] ? +nth[2] - 1 : nth[1] === 'last' ? mine.length - 1 : ['first', 'second', 'third', 'fourth', 'fifth'].indexOf(nth[1]) >= 0 ? ['first', 'second', 'third', 'fourth', 'fifth'].indexOf(nth[1]) : parseInt(nth[1]) - 1; return mine[k] }
  const key = t.split(/[^a-z0-9%$]+/).filter((w) => w.length > 2 && !/^(the|post|posts|one|open|show|switch|edit|about|for|that|with|work|goto|let|lets|now|back|please|can|you|want|change|other|different|tell|see|look|from|this|and)$/.test(w))
  if (!key.length) return undefined
  const score = (p: Post) => { const d = new Date(p.when).toLocaleDateString('en-AU', { weekday: 'long', month: 'long', day: 'numeric' }).toLowerCase(); const hay = `${p.text} ${p.topic || ''} ${p.event || ''} ${d} ${s.designs.find((y) => y.id === p.designId)?.headline || ''}`.toLowerCase(); return key.filter((w) => hay.includes(w)).length + (chat.postIds.includes(p.id) ? 0.5 : 0) }
  const best = live.filter((p) => p.status !== 'posted').map((p) => ({ p, n: score(p) })).sort((a, b) => b.n - a.n)[0]
  return best && best.n >= 1 ? best.p : undefined
}

export const STARTERS = (c: Ctx): string[] => {
  const ev = upcoming(new Date(), 30, c.b?.state !== 'INTL').find((e) => !e.quiet && e.end > new Date() && !['spring', 'summer', 'autumn', 'winter', 'taxtime', 'storm', 'endoflease'].includes(e.id))
  const sv = c.profile.services[0]
  return [sv && `Make a post about ${sv.toLowerCase()}`, c.offer && `Write a post about ${c.offer.charAt(0).toLowerCase() + c.offer.slice(1)}`, ev && `Build me a post for ${ev.name}`, 'Make 3 posts for next week'].filter((x): x is string => !!x)
}
const HELP = 'Tell me what you want in plain words. For example:\n• “Build me a post about our summer sale for Friday 3pm on Instagram”\n• “Make it shorter” or “make it funnier”\n• “Change Saturday to Sunday” or “add that we’re open late”\n• “Change the headline to Big summer sale”\n• “Different picture” or “make it a story”\n• “Show my posts” or “open the Christmas post”\n• “Undo”, “copy this post” or “approve it”'

/** Splits "make it shorter and post it Friday" into separate jobs, without breaking up the owner's own words. */
function clauses(t: string): string[] {
  const list = t.split(/(?:,|;|\.)?\s+(?:and then|and|then|also|but)\s+(?=(?:also |then |please )*(?:make (?:it|the|this)|keep it|post it|schedule (?:it|this)|put it|move it|send it|set (?:it|the)|change (?:it|the)|add|remove|delete|take (?:out|off)|replace|use (?:a|the)|approve|mention|include)\b)|[.;,\n]\s*(?=(?:also |then |please )*(?:make it|keep it|post it|schedule it|put it on|move it|change the|add|remove|replace|approve it)\b)/i)
  return list.map((x) => x.trim()).filter(Boolean)
}

/** Answers one message and does what it asks. Changes `chat` (the caller saves it). */
async function respond(c: Ctx, chat: Chat, raw: string, photo?: string, retry = false): Promise<Reply> {
  const s = useMkt.getState()
  const quotes: string[] = []
  const masked = unslip(raw.trim(), CERTAIN).replace(/["“]([^"“”]+)["”]/g, (_, q) => { quotes.push(q); return `“${quotes.length - 1}”` })
  const un = (t: string) => t.replace(/“(\d+)”/g, (_, i) => quotes[+i] ?? '')
  const unq = (t: string) => t.replace(/“(\d+)”/g, (_, i) => `“${quotes[+i]}”`)
  const l = masked.toLowerCase().replace(/[’‘]/g, "'").replace(/[.!]+$/, '').trim()
  const cur = s.posts.find((p) => p.id === chat.postId && p.status !== 'skipped')
  const show = (p: Post, text: string, extra: Partial<Reply> = {}): Reply => { chat.postId = p.id; if (!chat.postIds.includes(p.id)) chat.postIds = [...chat.postIds, p.id]; return { text, posts: [p.id], ...extra } }

  // Only a photo
  if (photo && !l) {
    if (!cur) return { text: 'Nice photo. What should the post say? Send it again with a few words, like “make a post about our new deck”.' }
    if (cur.status === 'posted') return { text: 'This post has already gone out. Say “copy this post” to make a new one from it.' }
    snap(chat, [cur.id])
    putPhoto(c, cur, photo)
    return { text: 'Added your photo to the picture.', posts: [cur.id], chips: ['Different picture', 'Approve it'] }
  }

  if (/^(?:undo|undo that|go back|put it back|revert)(?: please)?$/.test(l)) return undo(chat)
  if (/^(?:hi|hey|hello|yo|good (?:morning|afternoon|evening))(?: there)?$/.test(l)) return { text: `Hi! What should we post about for ${c.b?.name || 'your business'}?`, chips: STARTERS(c) }
  if (/^(?:help|what can you do|how does this work|what do i (?:say|type)|what can i (?:say|ask)).{0,20}$/.test(l)) return { text: HELP, chips: STARTERS(c).slice(0, 2) }
  if (/^(?:thanks|thank you|thx|ta|cheers|great|nice|perfect|awesome|love it|i love it|looks? (?:good|great|amazing)|that's (?:good|great|perfect)|cool|good job|ok|okay|yes|yep)(?: (?:thanks|thank you|so much))?$/.test(l)) return cur && cur.status === 'waiting' ? { text: 'Glad you like it. Approve it and it goes out on time, or keep changing it.', chips: ['Approve it', 'Make another post'] } : { text: 'Happy to help. Want to make another one?', chips: STARTERS(c).slice(0, 3) }

  // Ideas
  if (/\b(?:ideas?|what (?:should|can|could|do) (?:i|we) post|don't know what to post|suggest\w*|inspiration)\b/.test(l) && l.length < 90) return { text: 'Here are some that suit your business. Pick one and I’ll make it.', chips: [...new Set([...STARTERS(c).slice(0, 3), 'Make a post with a quick tip', 'Make a post about our happy customers', 'Make a post that introduces our business'])] }

  // Videos use the Video Planner's scripts
  if (/\b(?:video|tiktok script|reel script|script)\b/.test(l) && /\b(?:make|write|create|build|need|want|idea|give)\b/.test(l)) {
    const v = videoScripts(c, chat.msgs.length); const pick = v.find((y) => l.split(/\W+/).some((w) => w.length > 3 && !['make', 'write', 'video', 'about', 'script'].includes(w) && y.title.toLowerCase().includes(w))) ?? v[chat.msgs.length % v.length]
    return { text: `I can’t film it, but here’s a script you can film on your phone: “${pick.title}” (${pick.length}).\n\n${pick.scenes.map((y) => `${y.time}: ${y.film}${y.say ? ` Say: “${y.say.replace(/[“”]/g, '')}”` : ''}`).join('\n')}`, link: { label: 'See all video scripts', to: '/tools/marketing/approve?tab=videos' } }
  }
  if (/\b(?:email|newsletter|sms|text message)\b/.test(l) && /\b(?:make|write|create|build|send)\b/.test(l) && !/\bposts?\b|\badd\b/.test(l)) return { text: 'This chat is for posts. Emails and texts are made on the Email & SMS page, and it writes the words for you too.', link: { label: 'Open Email & SMS', to: '/tools/marketing/email' } }
  if (/^(?:plan|make|build|do|create|redo) (?:me )?(?:my |the |this |all my |all )?(?:week|week's posts|weekly posts)\b/.test(l)) {
    const before = new Set(s.posts.map((p) => p.id)); const n = ensureWeek(c)
    const ids = useMkt.getState().posts.filter((p) => !before.has(p.id)).map((p) => p.id)
    if (!n) return { text: 'This week is already planned. I can show you the posts, or make extra ones.', chips: ['Show my posts', 'Make 3 posts for next week'] }
    chat.postIds.push(...ids); chat.postId = ids[0]
    return { text: `Planned your week: ${n} posts, each with a picture. Click one to work on it.`, posts: ids }
  }

  // Looking around
  if (/^(?:show|see|list|view|what are|open)(?: me)?(?: all)?(?: of)? ?(?:my|the|our|all)? ?(?:other |upcoming |waiting )?posts\b/.test(l)) {
    const list = s.posts.filter((p) => p.status === 'waiting' || p.status === 'approved').sort((a, b) => a.when.localeCompare(b.when)).slice(0, 8)
    return list.length ? { text: 'Here’s what’s coming up. Click one to work on it.', posts: list.map((p) => p.id) } : { text: 'You don’t have any posts waiting. Want me to make some?', chips: STARTERS(c) }
  }
  if (/^(?:let's |lets |can you |can we |please |i want to )*(?:open|go (?:back )?to|switch to|show|edit|work on|back to|find|previous|next (?:one|post)|go back to)\b/.test(l) && /\bposts?\b|\bone\b|\bprevious\b|#\d|number/.test(l) && !LEADISH.test(l)) {
    const p = findPost(l, chat)
    return p ? show(p, `This is the one for ${say(p.when)}. What should I change?`, { chips: ['Make it shorter', 'Different picture', 'Approve it'] }) : { text: 'I couldn’t find that post. Pick one below, or tell me a word that’s in it.', posts: s.posts.filter((y) => y.status === 'waiting' || y.status === 'approved').slice(-6).map((y) => y.id) }
  }

  // New posts
  const pieces = clauses(masked)
  const ask = readCreate(pieces[0] ?? '', c, !!cur)
  const bare = !cur && !ask && !retry && !/\?$/.test(l) && l.split(/\s+/).length >= 2 && !/^(?:make it|change|remove|delete|approve|add|replace|post it|schedule|move|undo|copy|duplicate)\b/.test(l)
  if (ask || bare) {
    const todo: Ask = ask ? { ...ask, topics: ask.topics.map(un) } : { topics: [un(masked).replace(MAKE, '')], n: 1, nets: [] }
    // "Make 3 posts for next week" is a time, not something to write about.
    if (/^(?:the |this )?(?:next week|this week|the week|week|me|us|my business|our business|my socials?|social media|this|it)?$/i.test(todo.topics[0])) todo.topics = ['']
    const r = create(c, chat, todo, ask ? quotes.join(' ') : '', photo)
    const rest = ask ? pieces.slice(1) : []
    if (rest.length) { const more = edit(c, chat, rest, un, false); if (more) return { ...r, text: `Here’s your post, with a picture. ${more.text}\n\nIt won’t go out until you approve it.` } }
    return r
  }

  if (!cur) {
    if (!retry && unslip(raw) !== raw) return respond(c, chat, unslip(raw), photo, true)
    return { text: 'Which post? Tell me what to make, or say “show my posts” to pick one.', chips: ['Show my posts', ...STARTERS(c).slice(0, 2)] }
  }

  // Questions about this post
  if (/^(?:when|what time|what day)\b/.test(l)) return { text: `It’s set for ${say(cur.when)}${cur.status === 'approved' ? ' and approved.' : ', but it needs your approval first.'}`, chips: ['Approve it'] }
  if (/^(?:where|which (?:accounts?|networks?|apps?))\b/.test(l)) return { text: `It goes to ${names(cur.networks)}. Say “add TikTok” or “only Facebook” to change that.` }
  if (/^(?:how|what) (?:does|will|would|do) (?:it|this|that) look\b/.test(l) || /^(?:show|preview)\b.*\b(?:on|for)\b/.test(l)) { const n = netsIn(l)[0] ?? cur.networks[0]; const f = formatFor(n, cur, c); return { text: `On ${NETWORK_NAME[n]} it reads:\n\n${f.title ? f.title + '\n\n' : ''}${f.text}` } }
  if (/^(?:is (?:it|this) (?:good|ok|okay|ready|fine)|check (?:it|this)|what do you think)/.test(l)) return { text: cur.check?.notes.length ? `I checked it:\n${cur.check.notes.map((n) => `• ${n}`).join('\n')}` : 'I checked the spelling of your name, prices, claims, length and links, and found nothing to fix.', chips: ['Approve it'] }
  if (/^(?:copy|duplicate|clone|make a copy(?: of)?|make another (?:one )?like)\b/.test(l)) {
    const d = s.designs.find((y) => y.id === cur.designId)
    const nd = d && { ...d, id: newId(), createdAt: new Date().toISOString() }
    if (nd) s.saveDesign(nd)
    const p: Post = { ...cur, id: newId(), createdAt: new Date().toISOString(), status: 'waiting', results: undefined, designId: nd?.id, when: nextSlots(c, 1)[0].toISOString(), from: 'writer' }
    s.addPosts([p])
    return show(p, `Made a copy for ${say(p.when)}. Change a few words so it isn’t the same post twice.`, { chips: ['Write it differently', 'Different picture'] })
  }
  if (cur.status === 'posted') return { text: 'This post has already gone out, so I can’t change it. I can make a copy for you to change.', chips: ['Copy this post'] }

  if (/^(?:delete|remove|skip|scrap|get rid of|bin|trash)(?: (?:it|this|this post|the post|that|this one))?$/.test(l)) {
    snap(chat, [cur.id]); s.updatePost(cur.id, { status: 'skipped' })
    chat.postIds = chat.postIds.filter((x) => x !== cur.id); chat.postId = chat.postIds[chat.postIds.length - 1]
    return { text: 'Deleted that post.', chips: ['Undo', 'Show my posts'] }
  }
  // Going out: only ever on the owner's clear yes.
  const linked = cur.networks.filter((n) => s.accounts[n]?.linked)
  if (/^yes,? post it now$/.test(l)) {
    if (!linked.length) return notLinked(cur)
    s.updatePost(cur.id, { status: 'approved' })
    const r = await publish({ ...cur, status: 'approved' })
    if (!r.length) return { text: 'I approved it, but it couldn’t be sent from this computer just now. It goes out at its set time.', posts: [cur.id] }
    return { text: r.map((y) => (y.ok ? `Posted to ${NETWORK_NAME[y.network]}.` : `${NETWORK_NAME[y.network]} didn’t work: ${y.error}`)).join('\n'), posts: [cur.id] }
  }
  if (/^(?:post|publish|send|share)(?: (?:it|this|this post|that))?(?: (?:right )?now| straight away| immediately)?$/.test(l)) return linked.length ? { text: `Post it to ${names(linked)} right now? It can’t be taken back from here.`, chips: ['Yes, post it now', 'Approve it'] } : notLinked(cur)
  if (/^(?:approve|approved|i approve)(?: (?:it|this|this post|that|the post))?$/.test(l)) { snap(chat, [cur.id]); return approve(c, cur) }

  const r = edit(c, chat, pieces, un, !retry, photo)
  if (r) return r
  if (!retry && unslip(raw) !== raw) return respond(c, chat, unslip(raw), photo, true)
  const words = unq(masked).replace(/[.!?]+$/, '')
  return words.split(/\s+/).length >= 3 && words.length < 140 && !/\?$/.test(l)
    ? { text: 'I’m not sure what you want me to do with that. Is it a new post, or something to add to this one?', chips: [`Add ${words}`, `Make a new post saying ${words}`] }
    : { text: 'I didn’t catch that one. I’m free and built for posts, so short, plain requests work best.', chips: ['What can you do?', 'Make it shorter', 'Different picture', 'Show my posts'] }
}
const LEADISH = /\b(?:make|create|build|write)\b/

function approve(c: Ctx, cur: Post): Reply {
  const s = useMkt.getState()
  const f = flags(cur)
  const past = new Date(cur.when).getTime() < Date.now()
  const when = past ? nextSlots(c, 1)[0].toISOString() : cur.when
  s.updatePost(cur.id, { status: 'approved', when })
  const un = cur.networks.filter((n) => !s.accounts[n]?.linked)
  return {
    text: [`Approved.${un.length < cur.networks.length ? ` It goes out ${say(when)}.` : ''}`, un.length ? `${names(un)} ${un.length > 1 ? 'aren’t' : 'isn’t'} linked yet, so it can’t post there by itself. Link ${un.length > 1 ? 'them' : 'it'}, or post it yourself from the Posts page.` : '', f].filter(Boolean).join('\n\n'),
    posts: [cur.id], link: un.length ? { label: 'Link accounts', to: '/tools/marketing/approve?tab=accounts' } : undefined, chips: ['Make another post'],
  }
}
const notLinked = (p: Post): Reply => ({ text: `${names(p.networks)} ${p.networks.length > 1 ? 'aren’t' : 'isn’t'} linked yet, so I can’t post for you. Link your accounts, or open Posts and use “Post it yourself”.`, link: { label: 'Link accounts', to: '/tools/marketing/approve?tab=accounts' } })

function putPhoto(c: Ctx, cur: Post, photo: string) {
  const s = useMkt.getState()
  const d = s.designs.find((y) => y.id === cur.designId) ?? designForPost(c, cur.pillar as Pillar, cur.text, cur.event)
  const second = d.template === 'beforeafter' && d.photo && !d.photo2
  const next = checkDesign({ ...d, image: undefined, own: undefined, canva: undefined, ...(second ? { photo2: photo } : { photo }), template: d.template === 'beforeafter' || d.template === 'offer' ? d.template : 'photo' }, c)
  s.saveDesign(next)
  s.updatePost(cur.id, checkPost({ ...cur, designId: next.id, status: cur.status === 'posted' ? 'posted' : 'waiting' }, c, s.posts))
}

/** Runs each part of the message on the current post. Null when none of it was understood. */
function edit(c: Ctx, chat: Chat, pieces: string[], un: (s: string) => string, keepUndo: boolean, photo?: string): Reply | null {
  const s = useMkt.getState()
  const cur = s.posts.find((p) => p.id === chat.postId)
  if (!cur) return null
  const x: Draft = { p: { ...cur }, d: s.designs.find((d) => d.id === cur.designId), moved: false }
  const before = x.d
  const notes: string[] = [], nos: string[] = [], missed: string[] = []
  let yes = false
  for (const piece of pieces) {
    if (/^(?:please )?approve (?:it|this)[.!]?$/i.test(piece)) { yes = true; continue }
    const r = change(piece, c, x, un, chat.msgs.length)
    if (typeof r === 'string') notes.push(r)
    else if (r) nos.push(r.no)
    else missed.push(un(piece))
  }
  if (!notes.length && !nos.length && !yes && !photo) return null
  if (notes.length || photo) {
    if (keepUndo) snap(chat, [cur.id])
    if (x.d && x.d !== before) { x.d = checkDesign(x.d, c); s.saveDesign(x.d) }
    // A changed post always needs a fresh yes before it goes out.
    const was = cur.status === 'approved'
    s.updatePost(cur.id, { noTags: x.p.noTags, noLink: x.p.noLink, ...checkPost({ ...x.p, designId: x.d?.id, status: 'waiting' }, c, s.posts) })
    if (photo) { putPhoto(c, useMkt.getState().posts.find((p) => p.id === cur.id)!, photo); notes.push('Added your photo.') }
    if (was && !yes) notes.push('It was approved before, so approve it again when you’re happy.')
  }
  const now = useMkt.getState().posts.find((p) => p.id === cur.id)!
  const ok = yes && !nos.length && !missed.length ? approve(c, now) : null
  const text = [notes.join(' '), nos.join(' '), missed.length && (notes.length || nos.length) ? `I didn’t get this part: “${missed.join('”, “')}”.` : '', ok?.text, notes.length && !ok && flags(now) !== flags(cur) ? flags(now) : ''].filter(Boolean).join('\n\n')
  return { text, posts: notes.length || ok ? [cur.id] : undefined, link: ok?.link, chips: notes.length && !ok ? ['Undo', 'Approve it'] : undefined }
}

// ---------- the chat itself ----------
export function newChat(postId?: string): Chat {
  const at = new Date().toISOString()
  const p = postId ? useMkt.getState().posts.find((x) => x.id === postId) : undefined
  return { id: newId(), title: p ? headlineOf(titleOf(p.text), 34) : 'New chat', createdAt: at, updatedAt: at, postId: p?.id, postIds: p ? [p.id] : [], msgs: p ? [{ id: newId(), at, who: 'ai', text: `Let’s work on this one. It’s set for ${say(p.when)}. What should I change?`, posts: [p.id], chips: ['Make it shorter', 'Write it differently', 'Different picture'] }] : [] }
}

export async function send(c: Ctx, chat: Chat, text: string, photo?: string): Promise<Chat> {
  const next: Chat = { ...chat, postIds: [...chat.postIds], msgs: [...chat.msgs] }
  let r: Reply
  try { r = await respond(c, next, text, photo) } catch (e) { console.error(e); r = { text: 'Something went wrong with that one. Nothing was sent out. Try saying it another way.' } }
  const at = new Date().toISOString()
  if (next.title === 'New chat' && text.trim()) next.title = headlineOf(text.replace(MAKE, ''), 34) || 'New chat'
  next.msgs.push({ id: newId(), at, who: 'ai', ...r }); next.updatedAt = at
  useMkt.getState().saveChat(next)
  return next
}
