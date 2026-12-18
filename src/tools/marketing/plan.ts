import { CHANNEL_NAME, GOAL_NAME, type Channel, type Pillar } from './kb/playbooks'
import { upcoming, addDays, type SeasonEvent } from './kb/seasons'
import { writePost, type Ctx } from './brain'
import { newId, useMkt, type Design, type Network, type Post, type Task } from './store'
import { checkPost, checkDesign } from './managers'
import { adjustments, provenNetworks } from './learn'

/*
 * The weekly plan. Every Monday (or when the owner asks) the Brain fills the week with posts at the best times
 * for this kind of business, a seasonal post when something is coming up, a Google Business update, review
 * requests and a flyer drop for local businesses. All from the playbook and the calendar, no AI.
 */

export const ymd = (d: Date) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`
export function mondayOf(d = new Date()) { const x = new Date(d.getFullYear(), d.getMonth(), d.getDate()); return addDays(x, -((x.getDay() + 6) % 7)) }
const weekNo = (d: Date) => Math.floor(mondayOf(d).getTime() / (7 * 86_400_000))

const SOCIAL: Network[] = ['facebook', 'instagram', 'x', 'reddit']

/** Which networks the week's picture posts go to: linked accounts first, else the playbook's best. */
export function postNetworks(c: Ctx): Network[] {
  const acc = useMkt.getState().accounts
  const linked = SOCIAL.filter((n) => acc[n]?.linked)
  // What brought real customers goes first (the owner's "I got a new customer" answers).
  const proven = provenNetworks().filter((n) => SOCIAL.includes(n))
  if (linked.length) return [...new Set([...proven.filter((n) => acc[n]?.linked || n === 'facebook' || n === 'instagram'), ...linked])]
  const best = c.pb.channels.map((x) => x.id).filter((id): id is Network => (SOCIAL as string[]).includes(id))
  return [...new Set([...proven, ...(best.length ? best : ['facebook', 'instagram']).slice(0, 2) as Network[]])].slice(0, 3)
}

const AU = (c: Ctx) => c.b?.state !== 'INTL'

export function eventsThisWeek(c: Ctx, monday: Date): SeasonEvent[] {
  const evs = upcoming(monday, 7, AU(c))
  return evs.filter((e) => !e.quiet && (c.pb.events.includes(e.id) || ['christmas', 'newyear', 'easter'].includes(e.id)))
}

export const headlineFor = (c: Ctx, pillar: Pillar, text: string, event?: string): { headline: string; sub: string; template: string } => {
  const name = c.b?.name || ''
  const svc = c.profile.services[0] || c.profile.type
  const cap = (s: string) => s.charAt(0).toUpperCase() + s.slice(1)
  switch (pillar) {
    case 'offer': return { headline: cap(c.offer || c.pb.offers[0] || 'Special offer'), sub: c.link || name, template: 'offer' }
    case 'tip': return { headline: 'Quick tip', sub: (c.pb.tips.find((t) => text.includes(t.slice(0, 20))) || c.pb.tips[0] || '').slice(0, 110), template: 'tip' }
    case 'proof': return { headline: `Another happy ${c.pb.noun.customer.replace(/s$/, '')}!`, sub: `Thank you for choosing ${name}`, template: 'quote' }
    case 'seasonal': return { headline: event || 'Coming up', sub: `${cap(svc)} · ${c.link || name}`, template: 'event' }
    case 'intro': return { headline: `Meet ${name}`, sub: c.brand.tagline || cap(svc), template: 'headline' }
    case 'faq': return { headline: 'You asked', sub: text.split(/(?<=[?!.”"])\s/)[0].slice(0, 100), template: 'tip' }
    case 'team': return { headline: 'Meet the team', sub: name, template: 'photo' }
    case 'question': return { headline: 'Your turn', sub: text.split(/(?<=[?])\s/)[0].slice(0, 100), template: 'headline' }
    case 'behind': return { headline: 'Behind the scenes', sub: name, template: 'photo' }
    case 'local': return { headline: c.area ? `Proudly local in ${c.area}` : 'Proudly local', sub: name, template: 'headline' }
    default: return { headline: cap(svc), sub: `${c.pb.cta} · ${c.link || name}`, template: 'headline' }
  }
}

/** A matching picture for a post, drawn later by Design Studio in the brand's colours. */
export function designForPost(c: Ctx, pillar: Pillar, text: string, event?: string, seed = 0): Design {
  const h = headlineFor(c, pillar, text, event)
  const d: Design = { id: newId(), createdAt: new Date().toISOString(), template: h.template, size: 'square', headline: h.headline, sub: h.sub, scheme: seed % 3 }
  return checkDesign(d, c)
}

/** A time that already passed this week moves to the next sensible hour (8am to 8pm), spaced out. */
function soonest(now: number, i: number): Date {
  const d = new Date(now + (i + 1) * 3_600_000)
  d.setMinutes(0, 0, 0)
  if (d.getHours() < 8) d.setHours(9 + i, 0, 0, 0)
  else if (d.getHours() >= 20) { d.setDate(d.getDate() + 1); d.setHours(9 + i, 0, 0, 0) }
  return d
}

export function planWeek(c: Ctx, monday = mondayOf()): { posts: Post[]; tasks: Task[]; designs: Design[] } {
  const s = useMkt.getState()
  const n = Math.max(1, Math.min(14, s.perWeek || c.pb.perWeek))
  const nets = postNetworks(c)
  const wk = weekNo(monday)
  const used = s.posts.slice(-40).map((p) => p.template || '')
  const now = Date.now()

  // Times: the playbook's best slots, then the same hours on other days if more posts are wanted.
  const slots: Date[] = []
  for (let k = 0; slots.length < n && k < 4; k++) {
    for (const [day, hour] of c.pb.times) {
      if (slots.length >= n) break
      const dd = addDays(monday, ((day + 6) % 7 + k * 2) % 7)
      dd.setHours(hour, 0, 0, 0)
      if (!slots.some((x) => x.getTime() === dd.getTime())) slots.push(dd)
    }
  }
  slots.sort((a, b) => a.getTime() - b.getTime())

  const events = eventsThisWeek(c, monday)
  const pillars = c.pb.pillars
  const posts: Post[] = []
  const designs: Design[] = []
  const auto = nets.every((x) => s.accounts[x]?.linked && s.accounts[x]?.mode === 'auto')

  slots.forEach((when, i) => {
    if (when.getTime() < now) when = soonest(now, i)
    const quiet = upcoming(when, 0, AU(c)).find((e) => e.quiet)
    if (quiet) when = addDays(when, 1)
    const ev = i === 1 ? events[0] : undefined
    const pillar: Pillar = ev ? 'seasonal' : pillars[(wk * 3 + i) % pillars.length]
    const w = writePost(c, pillar, { seed: wk * 7 + i, event: ev?.hook, used })
    used.push(w.template)
    const design = designForPost(c, pillar, w.text, ev?.name, wk + i)
    designs.push(design)
    const post: Post = { id: newId(), createdAt: new Date().toISOString(), pillar, text: w.text, template: w.template, networks: [...nets], when: when.toISOString(), status: auto ? 'approved' : 'waiting', designId: design.id, from: 'brain', event: ev?.name }
    posts.push(checkPost(post, c, s.posts.concat(posts)))
  })

  const tasks: Task[] = []
  const top = c.pb.channels.slice(0, 5).map((x) => x.id)
  if (top.includes('google') || adjustments().extraGoogle) {
    const when = addDays(monday, 3); when.setHours(9, 0, 0, 0)
    const pillar: Pillar = events[0] ? 'seasonal' : (['service', 'offer', 'proof', 'tip'] as Pillar[])[wk % 4]
    const w = writePost(c, pillar, { seed: wk * 11, event: events[0]?.hook, used })
    const design = designForPost(c, pillar, w.text, events[0]?.name, wk + 5)
    designs.push(design)
    const gp: Post = { id: newId(), createdAt: new Date().toISOString(), pillar, text: w.text, template: w.template, networks: ['google'], when: (when.getTime() < now ? soonest(now, 1) : when).toISOString(), status: s.accounts.google?.linked && s.accounts.google.mode === 'auto' ? 'approved' : 'waiting', designId: design.id, from: 'google' }
    posts.push(checkPost(gp, c, s.posts.concat(posts)))
  }
  const adj = adjustments()
  if (top.includes('reviews') || c.pb.local || adj.moreReviews) tasks.push({ id: newId(), date: ymd(addDays(monday, 1)), kind: 'reviews', title: 'Ask this week’s happy customers for a Google review', done: false, from: 'reviews' })
  if (adj.moreReviews) tasks.push({ id: newId(), date: ymd(addDays(monday, 4)), kind: 'reviews', title: 'Ask a few more happy customers for a review', done: false, from: 'reviews' })
  if ((top.includes('flyers') && wk % 2 === 0) || adj.flyerWeekly) tasks.push({ id: newId(), date: ymd(addDays(monday, 2)), kind: 'flyer', title: `Flyer drop${c.area ? ' in ' + c.area : ' near your last job'}`, done: false, from: 'flyer' })
  return { posts, tasks, designs }
}

/** Plans the week if it isn't planned yet. Returns how many posts were added. */
export function ensureWeek(c: Ctx, monday = mondayOf(), force = false): number {
  const s = useMkt.getState()
  const key = ymd(monday)
  if (!force && s.planned.includes(key)) return 0
  if (force) {
    // Re-planning replaces this week's posts that haven't been approved or posted yet.
    const end = addDays(monday, 7).getTime()
    const keep = s.posts.filter((p) => { const t = new Date(p.when).getTime(); return !(t >= monday.getTime() && t < end && (p.status === 'waiting' || p.status === 'draft') && (p.from === 'brain' || p.from === 'google')) })
    s.set({ posts: keep })
  }
  const { posts, tasks, designs } = planWeek(c, monday)
  designs.forEach((d) => useMkt.getState().saveDesign(d))
  useMkt.getState().addPosts(posts)
  if (!force) useMkt.getState().addTasks(tasks)
  useMkt.getState().set({ planned: [...new Set([...useMkt.getState().planned, key])].slice(-60) })
  return posts.length
}

/** Plain words: which channels this business should use and why. */
export const channelPlan = (c: Ctx) => c.pb.channels.map((x) => ({ id: x.id as Channel, name: CHANNEL_NAME[x.id], why: x.why }))
export const goalOptions = (c: Ctx) => c.pb.goals.map((g) => ({ id: g, ...GOAL_NAME[g] }))
