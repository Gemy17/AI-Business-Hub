import type { ScannedElement, ScannedPage } from '@/lib/system'
import type { Step, Target } from './api'

/*
 * Tutorial AI's own writer. No AI service, no credits: it reads what we know
 * about the website (its routes, menus, buttons, tabs and headings, plus any
 * business info and Support AI knowledge) and writes the steps from that.
 * It also reuses the wording the owner chose in earlier edits ("learned").
 */

const id = () => 's' + Math.random().toString(36).slice(2, 9)
const clean = (s: string) => String(s || '').replace(/[^\p{L}\p{N}&'’ ]+/gu, ' ').replace(/\s+/g, ' ').trim()
const key = (s: string) => clean(s).toLowerCase()
const cap = (s: string) => s.charAt(0).toUpperCase() + s.slice(1)
const words = (s: string) => key(s).split(' ').filter(Boolean)
const trimPath = (p: string) => (p.replace(/[?#].*$/, '').replace(/\/+$/, '') || '/')
const titleCase = (seg: string) => seg.split(/[-_]+/).filter(Boolean).map(cap).join(' ')
const plural = (s: string) => (/s$/i.test(s) ? s : /y$/i.test(s) && !/[aeiou]y$/i.test(s) ? s.slice(0, -1) + 'ies' : s + 's')
const single = (s: string) => key(s).replace(/ies$/, 'y').replace(/s$/, '')

// Parts of a site that are never a "type of user".
const NOT_TYPES = new Set('admin api app about help faq faqs support contact jobs job sign signin sign-in signup sign-up login log-in logout register join onboarding pin payment payments terms privacy policy website welcome home dashboard settings profile account search blog news shop store cart checkout products product posts post page pages docs legal careers pricing features how it works community auth zite-auth complete-setup accept-terms manifest.json assets static public course courses series notifications messages'.split(' '))
const RISKY = /log ?out|sign ?out|delete|remove|cancel|unsubscribe|close account|deactivate|report|block/i
const ACTION = /^(post|find|search|create|add|new|start|apply|book|get|browse|explore|invite|upload|claim|withdraw|cash out|request|link|set up|setup|connect|view all|see all)\b/i

/** What each common menu word is for, in plain words. */
const PURPOSE: [RegExp, string][] = [
  [/^(home|dashboard|overview)$/, 'get back to your home page any time'],
  [/^(find )?jobs?$|^my jobs$|^gigs?$|^tasks?$/, 'find and manage jobs'],
  [/money|earnings|wallet|cash|balance|payouts?/, 'see your money and earnings'],
  [/rewards?|points|coins|badges/, 'see your rewards'],
  [/learn|courses?|training|academy|lessons?/, 'learn new skills'],
  [/profile|account|me$/, 'see your profile and settings'],
  [/settings|preferences/, 'change your settings'],
  [/messages?|inbox|chats?|conversations?/, 'read and send messages'],
  [/notifications?|alerts|updates/, 'see your updates'],
  [/schedule|calendar|bookings?|appointments?/, 'see what’s booked'],
  [/help|support|faqs?|contact/, 'get help when you need it'],
  [/search|explore|discover|browse/, 'find what you’re looking for'],
  [/kids?|children|family/, 'see your kids'],
  [/safety|security|parental/, 'manage safety settings'],
  [/orders?|purchases/, 'see your orders'],
  [/cart|basket/, 'see your cart'],
  [/billing|payments?|invoices?|subscriptions?/, 'see your payments'],
  [/reports?|analytics|stats|insights/, 'see how things are going'],
  [/team|members|users|staff|people/, 'see your team'],
  [/projects?/, 'see your projects'],
  [/products?|shop|store/, 'browse the shop'],
  [/documents?|files/, 'find your files'],
  [/juniors?/, 'see the Juniors you’ve worked with'],
]
function purposeOf(label: string) {
  const k = key(label)
  for (const [re, p] of PURPOSE) if (re.test(k)) return p
  return ''
}

/** "- Jobs: tabs for Find Jobs, ..." style lines in what we know, per label. Lines near a user type win. */
function knownLines(info: string) {
  const out: { label: string; text: string; context: string }[] = []
  let context = ''
  for (const raw of info.split('\n')) {
    const line = raw.trim()
    if (!line) continue
    if (!/^[-*•]/.test(line)) context = line
    const m = /^[-*•]\s*\**([^:*]{2,40})\**\s*:\s*(.{8,})$/.exec(line)
    if (m) out.push({ label: key(m[1]), text: m[2].trim(), context: key(context) })
  }
  return out
}
function describe(label: string, type: string, lines: ReturnType<typeof knownLines>, others: string[] = []) {
  const k = key(label)
  const t = single(type)
  const hits = lines.filter((l) => l.label === k)
  // Never borrow another user type's description.
  const foreign = (c: string) => others.some((o) => single(o) !== t && c.includes(single(o)))
  const best = hits.find((l) => t && l.context.includes(t)) ?? hits.find((l) => !foreign(l.context))
  if (!best) return ''
  // First sentence, short.
  let s = best.text.split(/(?<=[.!?])\s/)[0].replace(/\s+/g, ' ').trim()
  const w = s.split(' ')
  if (w.length > 28) s = w.slice(0, 26).join(' ').replace(/[,;:]$/, '') + '…'
  if (/^your\b/i.test(s)) return 'Here you’ll see ' + s.replace(/^your/i, 'your')
  if (/^(tap|use|go|see|find|check|open|choose|pick|add|post|view|manage|set|track|keep|get|learn|earn)\b/i.test(s)) return cap(s)
  return 'Here you’ll find ' + (/^[a-z]/.test(s) ? s : s)
}

function sentence(s: string) { s = s.trim(); return s && !/[.!?…]$/.test(s) ? s + '.' : s }

/** A short name for a page: its menu word, else the end of its address. */
function pageLabel(path: string, title: string, siteName: string, menu: string[]) {
  const segs = trimPath(path).split('/').filter((x) => x && !x.startsWith(':'))
  const last = segs[segs.length - 1] ?? ''
  const m = menu.find((x) => single(x) === single(last) || words(x).includes(key(last)))
  if (m) return clean(m)
  const t = clean(title.split(/\s[|\-–—·:]\s/)[0])
  if (t && t.length <= 24 && key(t) !== key(siteName)) return t
  return last ? titleCase(last) : 'Home'
}

// ---------- user types ----------

export interface Found {
  summary: string
  hasLogin: boolean
  types: { name: string; description: string; start_path: string }[]
  pages: { path: string; title: string; user_type: string }[]
}

/** Spots the types of users and the pages each one sees, from routes, menus and what we know. */
export function findTypes({ routes, pages, info, siteName, about }: { routes: string[]; pages: ScannedPage[]; info: string; siteName: string; about: string }): Found {
  const allRoutes = [...new Set([...routes, ...pages.map((p) => p.path)].map(trimPath))]
  const score = new Map<string, number>()
  const strong = new Set<string>() // seen in the site itself (addresses, buttons), not only in text
  let fromText = false
  const bump = (name: string, n: number) => { const s = single(name); if (!s || s.length < 3 || NOT_TYPES.has(s) || NOT_TYPES.has(s + 's')) return; score.set(s, (score.get(s) ?? 0) + n); if (!fromText) strong.add(s) }
  // 1. Address parts with their own pages: /junior/home, /junior/jobs ...
  const bySeg = new Map<string, string[]>()
  for (const r of allRoutes) { const segs = r.split('/').filter(Boolean); if (segs.length >= 2 && !segs[0].startsWith(':')) bySeg.set(segs[0], [...(bySeg.get(segs[0]) ?? []), r]) }
  for (const [seg, rs] of bySeg) if (rs.length >= 2 || rs.some((r) => /\/(home|dashboard)$/.test(r))) bump(seg, rs.length >= 3 ? 3 : 2)
  // 2. Separate sign-up or onboarding pages per type: /onboarding/parent, /signup/teacher
  for (const r of allRoutes) { const m = /^\/(?:onboarding|signup|sign-up|register|join)\/([a-z][\w-]+)$/i.exec(r); if (m && !/^:/.test(m[1])) bump(m[1], 3) }
  // 3. What we know: "Juniors (bottom menu): ...", "### Parent setup", "For Parents", "Sign in as a Junior"
  const typeWords = /\b([A-Z][a-z]{2,20})s?\s+(?:\(|setup|accounts?\b|sign[- ]?up|onboarding|menu|dashboard)|\bfor ([A-Z][a-z]{2,20}s)\b|\bas an? ([A-Z][a-z]{2,20})\b/g
  fromText = true
  for (const m of info.matchAll(typeWords)) bump(m[1] || m[2] || m[3], 1)
  fromText = false
  // 4. Buttons like "I'm a Parent", "Join as a Poster" on the public pages.
  for (const p of pages) for (const e of p.elements) { const m = /\b(?:i'?m an?|i am an?|join as an?|sign up as an?|for)\s+([a-z]{3,20})/i.exec(e.text); if (m) bump(m[1], 2) }
  // Types the site itself shows win; text-only guesses count only when the site shows none.
  const names = [...score.entries()].filter(([n, v]) => (strong.size ? strong.has(n) && v >= 2 : v >= 3)).sort((a, b) => b[1] - a[1]).slice(0, 6).map(([n]) => n)

  const types = names.map((n) => {
    const seg = [...bySeg.keys()].find((s) => single(s) === n)
    const rs = seg ? (bySeg.get(seg) ?? []) : []
    const start = rs.find((r) => /\/(home|dashboard)$/.test(r)) ?? (allRoutes.includes('/' + seg) ? '/' + seg : rs[0] ?? '')
    const display = plural(cap(n))
    const desc = ((info.match(new RegExp(`${display}\\s*\\(([^)]{3,60})\\)`))?.[1]) ?? '').replace(/.*menu.*/i, '')
    return { name: display, description: desc, start_path: start }
  })
  const out = types.length ? types : [{ name: 'Everyone', description: '', start_path: '' }]

  // Pages per type: their own routes (no :id pages), ordered like their menu.
  const lines = knownLines(info)
  const result: Found['pages'] = []
  for (const t of out) {
    const seg = t.name === 'Everyone' ? '' : [...bySeg.keys()].find((s) => single(s) === single(t.name))
    let rs = (seg ? bySeg.get(seg) ?? [] : allRoutes).filter((r) => !r.includes(':') && r.split('/').length <= 3 && !/\/(new|edit|success|cancel|callback)$/.test(r))
    if (!seg) rs = rs.filter((r) => !/^\/(admin|api|pin|payment|accept-terms|zite-auth|complete-setup|manifest)/.test(r))
    // Menu order from what we know ("Juniors (bottom menu): Home, Jobs, Money") or from scanned menus.
    const menuLine = info.match(new RegExp(`${t.name}[^\\n:]{0,30}menu[^\\n:]*:\\s*([^\\n]+)`, 'i'))?.[1] ?? ''
    const menu = menuLine.split(/,|\band\b/).map((x) => clean(x.replace(/\.$/, ''))).filter(Boolean)
    const rank = (r: string) => { const last = r.split('/').pop() ?? ''; const i = menu.findIndex((m) => single(m) === single(last)); return i < 0 ? (/(home|dashboard)$/.test(r) ? -1 : 50) : i }
    rs.sort((a, b) => rank(a) - rank(b))
    for (const r of rs.slice(0, 8)) result.push({ path: r, title: pageLabel(r, pages.find((p) => trimPath(p.path) === r)?.title ?? '', siteName, menu), user_type: t.name })
    void lines
  }
  const hasLogin = allRoutes.some((r) => /sign-?in|log-?in|signup|sign-up|register|join|auth/.test(r)) || pages.some((p) => p.elements.some((e) => /^(log ?in|sign ?in|sign ?up|join|get started|create account)$/i.test(clean(e.text)))) || /\bsign(ing)? in\b|\blog in\b/i.test(info) || out.length > 1
  const summary = sentence(about || info.split('\n').map((l) => l.trim()).find((l) => l.length > 40 && !/^[#*-]/.test(l)) || '')
  return { summary: summary.length > 220 ? summary.slice(0, 217) + '…' : summary, hasLogin, types: out, pages: result }
}

// ---------- steps ----------

export interface WritePage {
  path: string; title: string; page?: ScannedPage
  /** Seen signed out: may show things other user types do. */ public?: boolean
  /** A tab inside a page (same address): the words on its button, e.g. "Find". */ tap?: string
  /** The page that tab belongs to, e.g. "Jobs". */ base?: string
}
/** simple: each main page. normal: every page and tab, one line each. deep: every feature on every page and tab. */
export type Depth = 'simple' | 'normal' | 'deep'
export interface Phrase { title: string; text: string }

/** Writes a tour for one type of user from the pages they'll see. */
export interface WriteArgs { type: string; pages: WritePage[]; info: string; siteName: string; startWhen: string; learned?: Record<string, Phrase>; others?: string[]; depth?: Depth; /** How many things to point out on each page. */ perPage?: number }
/** Seconds a person spends on one step, on average (read it, tap). */
export const SECONDS_PER_STEP = 6
/**
 * Writes a tour that takes about `seconds` to go through. What goes in, in this order:
 *  1. every main page, with its one key thing (always, even past the time picked),
 *  2. the tabs inside those pages, the first tab of each page before the second of any,
 *  3. more things on each page, up to what the owner asked for.
 * Going over the time is fine for the main pages; the rest only goes in while there's time.
 */
export function fitSteps(args: WriteArgs, seconds: number): Step[] {
  const budget = Math.max(3, Math.round(seconds / SECONDS_PER_STEP))
  const want = args.perPage ?? 2
  // Pages in the order of the app's own menu (Home, Jobs, Money, Rewards, Learn, Profile), each with its tabs.
  const menu = (args.pages[0]?.page?.elements ?? []).filter((e) => /menu|top bar/.test(e.where) && e.tag !== 'heading').map((e) => single(clean(e.text)))
  const rank = (p: WritePage) => {
    const words = [single(p.tap || ''), single(p.base || ''), single(p.title.split(/\s*[›·]\s*/)[0]), single(p.path.split('/').filter(Boolean).pop() ?? '')]
    const i = menu.findIndex((m) => words.includes(m))
    return i < 0 ? 999 : i
  }
  const groups: WritePage[][] = []
  for (const p of args.pages) { const g = groups.find((x) => x[0].path === p.path); if (g) g.push(p); else groups.push([p]) }
  const sorted = [groups[0], ...groups.slice(1).sort((a, b) => rank(a[0]) - rank(b[0]))].filter(Boolean)
  // The same tab shown on two pages (e.g. Job History on Jobs and on Profile) only goes in once.
  const seenTab = new Set<string>()
  const order = sorted.flat().filter((p) => { if (!p.tap) return true; const k = key(p.page?.title || p.title); if (seenTab.has(k)) return false; seenTab.add(k); return true })
  // A tab that's also in the app's bottom menu (Parents: My Kids, Jobs, Safety on /parent/home) is a main page.
  const isMain = (p: WritePage) => !p.tap || (p.path === args.pages[0]?.path && menu.includes(single(p.tap)))
  const main = order.filter(isMain)
  const tabs = order.filter((p) => !isMain(p))
  // Tabs in the order they're worth adding: round-robin across their pages.
  const byBase = new Map<string, WritePage[]>()
  for (const t of tabs) byBase.set(t.path, [...(byBase.get(t.path) ?? []), t])
  const queue: WritePage[] = []
  for (let round = 0; queue.length < tabs.length; round++) for (const list of byBase.values()) if (list[round]) queue.push(list[round])
  // Keep each tab right after its own page, in the owner's order.
  const pick = (chosen: Set<WritePage>) => order.filter((p) => isMain(p) || chosen.has(p))
  const write = (pages: WritePage[], per: number) => writeSteps({ ...args, pages, perPage: per })
  const base = Math.min(1, want)
  let chosen = new Set<WritePage>()
  let steps = write(main.length ? main : order, base)
  for (const t of queue) {
    const next = new Set(chosen).add(t)
    const s2 = write(pick(next), base)
    if (s2.length > budget) break
    chosen = next; steps = s2
  }
  for (let per = base + 1; per <= want; per++) {
    const s2 = write(pick(chosen), per)
    if (s2.length > budget) break
    steps = s2
  }
  return steps
}
export function writeSteps({ type, pages, info, siteName, startWhen, learned = {}, others = [], depth = 'normal', perPage }: WriteArgs): Step[] {
  const deep = depth === 'deep'
  const partsMax = perPage ?? (deep ? 12 : depth === 'simple' ? 3 : 2)
  const pickMax = deep ? 12 : depth === 'simple' ? 3 : 1
  const lines = knownLines(info)
  const describeT = (label: string) => describe(label, type, lines, others)
  const everyone = !type || type === 'Everyone'
  const menuOf = (p?: ScannedPage) => (p?.elements ?? []).filter((e) => /menu|top bar|header/.test(e.where) && e.tag !== 'heading').map((e) => clean(e.text)).filter(Boolean)
  const allMenus = [...new Set(pages.flatMap((p) => menuOf(p.page)))]
  const knownMenu = (info.match(new RegExp(`${everyone ? '' : type}[^\\n:]{0,30}menu[^\\n:]*:\\s*([^\\n]+)`, 'i'))?.[1] ?? '').split(/,|\band\b/).map((x) => clean(x.replace(/\.$/, ''))).filter(Boolean)
  const menuWords = [...allMenus, ...knownMenu]
  const steps: Step[] = []
  const used = new Set<string>()
  // Tabs get their own steps, so don't point them out as buttons too.
  for (const wp of pages) if (wp.tap) used.add(key(wp.tap))
  const say = (k: string, fallback: Phrase): Phrase => learned[k] ?? fallback
  const target = (e: ScannedElement | undefined, text: string): Target => (e ? { selector: e.selector || undefined, text: clean(e.text) || text, tag: e.tag === 'link' ? 'a' : e.tag === 'heading' ? undefined : e.tag } : { text })

  steps.push({
    id: id(), path: pages[0]?.path ?? '', target: null, action: 'next',
    title: `Welcome to ${siteName || 'the app'}!`,
    text: startWhen === 'first_visit' ? 'Hi! Here’s a quick tour so you know where everything is. It only takes a minute.' : 'Hi! Great to have you. Here’s a quick tour so you know where everything is. It only takes a minute.',
  })

  pages.forEach((wp, i) => {
    const p = wp.page
    const label = wp.tap || pageLabel(wp.path, wp.title || p?.title || '', siteName, menuWords)
    used.add(key(label))
    // On the page: a couple of the most useful things (main buttons, tabs, a search box).
    // Never point a type at another type's job (e.g. "Post a Job" for Juniors), on pages anyone can see.
    const notMine = (txt: string) => wp.public && !everyone && (key(txt).includes('your ' + single(type)) || others.some((o) => { const st = single(o).replace(/er$/, ''); return single(o) !== single(type) && st.length >= 4 && words(txt)[0] === st }))
    const els = (p?.elements ?? []).filter((e) => e.text && !RISKY.test(e.text) && !notMine(e.text) && !/menu|footer|top bar/.test(e.where) && e.tag !== 'heading' && e.text.length <= 40)
    const scoreEl = (e: ScannedElement) => (e.tag === 'tab' ? 3 : 0) + (ACTION.test(clean(e.text)) ? 4 : 0) + (e.tag === 'button' ? 2 : 0) + (e.tag === 'input' ? 1 : 0) + (describeT(e.text) ? 3 : 0) - (used.has(key(e.text)) ? 10 : 0)
    const known = describeT(label)
    if (i === 0 && known) {
      steps.push({ id: id(), path: wp.path, target: null, action: 'next', ...say(key(label), { title: `Your ${label} page`, text: sentence(known) }) })
    }
    // The parts of this page we know about ("Home: your Jobs summary, Job Invitations, Money Earned…"): point at each one we can see.
    const parts = (known.replace(/^Here you’ll (see|find)\s*/i, '').replace(/^(your\s+)?tabs? for\s+/i, '').replace(/…$/, '').split(/,|\band\b/).map((x) => clean(x.replace(/^(your|the|a)\s+/i, '').replace(/\(.*?\)/g, '').replace(/\.$/, ''))).filter((x) => x.length > 2 && x.length < 40))
    let shown = 0
    for (const part of parts) {
      if (shown >= partsMax || used.has(key(part))) continue
      const el = (p?.elements ?? []).find((e) => e.text && !notMine(e.text) && !used.has(key(e.text)) && (key(e.text) === key(part) || (single(e.text).startsWith(single(part)) && e.text.length < part.length + 20)))
      if (!el) continue
      used.add(key(part)); shown++
      const known2 = describeT(part)
      const why = known2 || (purposeOf(part) ? `Here you can ${purposeOf(part)}` : `Here you’ll see your ${part}`)
      steps.push({ id: id(), path: wp.path, target: target(el, part), action: 'next', ...say(key(part), { title: cap(part), text: sentence(why) }) })
    }
    const pick = [...new Map(els.map((e) => [key(e.text), e])).values()].sort((a, b) => scoreEl(b) - scoreEl(a)).filter((e) => scoreEl(e) > 0 || ((deep || (perPage ?? 0) >= 4) && !used.has(key(e.text)))).slice(0, perPage !== undefined ? Math.max(0, perPage - shown) : pickMax)
    for (const e of pick) {
      const name = clean(e.text)
      used.add(key(name))
      const why = describeT(name) || purposeOf(name)
      const isTab = e.tag === 'tab'
      steps.push({
        id: id(), path: wp.path, target: target(e, name), action: 'next',
        ...say(key(name), {
          title: isTab ? `The ${name} tab` : name,
          text: sentence(why ? (isTab ? `Use ${name} to ${why.charAt(0).toLowerCase() + why.slice(1)}` : `${cap(name)}: ${why}`) : isTab ? `Tap ${name} to see this part` : `Tap ${name} when you’re ready to use it`),
        }),
      })
    }
    // Go to the next page through its menu item, or to the next tab through its button.
    const next = pages[i + 1]
    if (next) {
      const nextLabel = next.tap || pageLabel(next.path, next.title || next.page?.title || '', siteName, menuWords)
      const what = describeT(nextLabel)
      const why = purposeOf(nextLabel)
      if (next.tap) {
        const isTap = (e: ScannedElement) => e.tag !== 'heading' && !/footer/.test(e.where) && key(clean(e.text)) === key(next.tap!)
        const tabEl = (p?.elements ?? []).find(isTap) ?? (next.page?.elements ?? []).find(isTap)
        const base = next.base || 'this page'
        steps.push({
          id: id(), path: wp.path, target: target(tabEl, next.tap), action: 'click',
          ...say('go:' + key(next.tap), { title: `Open ${next.tap}`, text: sentence(`Tap ${next.tap}${why ? ` to ${why}` : ` to see that part of ${base}`}`) }),
        })
        // What this tab is for: from what we know, or its own heading (e.g. "My Schedule").
        const head = (next.page?.elements ?? []).find((e) => e.tag === 'heading' && key(e.text) !== key(base) && key(e.text) !== key(next.tap!) && e.text.length < 50)
        // "Jobs: tabs for Find Jobs (jobs near you to apply for), ..." tells us what the Find tab shows.
        const baseRaw = lines.find((l) => l.label === key(base) && (!l.context || !others.some((o) => single(o) !== single(type) && l.context.includes(single(o)))))?.text ?? ''
        const inBase = new RegExp(`\\b${next.tap.replace(/[.*+?^${'$'}{}()|[\]\\]/g, '\\$&')}\\b[^,(]{0,25}\\(([^)]{3,80})\\)`, 'i').exec(baseRaw)?.[1]
        const line = what || (inBase ? `Here you’ll see ${inBase}` : '') || (why ? `This is where you ${why}` : head ? `Here you’ll see ${clean(head.text).replace(/^(my|your)\s+/i, 'your ')}` : `This is the ${next.tap} part of ${base}`)
        steps.push({ id: id(), path: next.path, target: null, action: 'next', ...say(key(nextLabel), { title: next.tap, text: sentence(line) }) })
        return
      }
      // Another part of the app (e.g. /parent/... to /poster/...): its menu has a button with the same name that goes somewhere else.
      const area = (x: string) => x.split('/').filter(Boolean)[0] ?? ''
      const crossArea = area(wp.path) !== area(next.path)
      const navEl = crossArea ? undefined : (p?.elements ?? []).find((e) => /menu|top bar|header/.test(e.where) && (single(clean(e.text)) === single(nextLabel) || words(e.text).includes(key(nextLabel)))) ??
        (p?.elements ?? []).find((e) => e.tag === 'link' && e.selector.includes(`"${next.path}"`))
      if (!navEl && (!next.page || crossArea)) {
        // A page we know from the site's code but couldn't open, or another part of the app: the tour takes them there.
        // "Home" in the poster part reads as "Poster Home", and isn't "your home page".
        const homeLike = /^(home|dashboard)$/i.test(nextLabel)
        const shown = crossArea && !key(nextLabel).includes(key(area(next.path))) ? `${cap(area(next.path))} ${nextLabel}` : nextLabel
        const why2 = crossArea && homeLike ? '' : why
        const what2 = crossArea && homeLike ? '' : what
        steps.push({ id: id(), path: wp.path, target: null, action: 'next', ...say('go:' + key(shown), { title: `Next: ${shown}`, text: sentence(`Now let’s look at ${shown}${why2 ? `, where you ${why2}` : ''}`) }) })
        steps.push({ id: id(), path: next.path, target: null, action: 'next', ...say(key(shown), { title: shown, text: sentence(what2 || (why2 ? `This is where you ${why2}` : crossArea && homeLike ? `This is the ${cap(area(next.path))} side of the app, with its own menu` : `This is your ${shown} page`)) }) })
        return
      }
      steps.push({
        id: id(), path: wp.path, target: target(navEl, nextLabel), action: 'click',
        ...say('go:' + key(nextLabel), {
          title: nextLabel === 'Home' ? 'Back home' : `Open ${nextLabel}`,
          text: sentence(`Tap ${nextLabel}${why ? ` to ${why}` : ''}`),
        }),
      })
      // Normal and in-depth tours say what every page is for, even when we only know its name.
      const line = what || (depth !== 'simple' ? (why ? `This is where you ${why}` : `This is your ${nextLabel} page`) : '')
      if (line) steps.push({ id: id(), path: next.path, target: null, action: 'next', ...say(key(nextLabel), { title: nextLabel, text: sentence(line) }) })
    }
  })

  // Menu items we haven't shown yet (e.g. tabs that aren't separate pages): point them out on the last page.
  const last = pages[pages.length - 1]
  if (last) {
    const lastEls = last.page?.elements ?? []
    const extra = knownMenu.length ? knownMenu : menuOf(last.page)
    let added = 0
    for (const m of extra) {
      if (added >= 3 || used.has(key(m)) || RISKY.test(m) || /^home$/i.test(m)) continue
      const why = describeT(m) || (purposeOf(m) ? `Tap ${m} to ${purposeOf(m)}` : '')
      if (!why) continue
      // Only point at it if it's really on this page.
      const el = lastEls.find((e) => single(clean(e.text)) === single(m))
      if (!el) continue
      used.add(key(m)); added++
      steps.push({ id: id(), path: last.path, target: target(el, m), action: 'next', ...say(key(m), { title: m, text: sentence(why) }) })
    }
  }

  // Finish, pointing at help if the site has it.
  const help = [...pages.flatMap((p) => p.page?.elements ?? [])].find((e) => /^(help( centre| center)?|support|contact support|faqs?|get help)$/i.test(clean(e.text)))
  const helpKnown = /contact support/i.test(info) ? 'Contact Support' : /help cent(re|er)/i.test(info) ? 'the Help Centre' : ''
  steps.push({
    id: id(), path: '', target: null, action: 'next',
    title: 'You’re all set!',
    text: help ? `That’s the tour. If you get stuck, tap ${clean(help.text)}.` : helpKnown ? `That’s the tour. If you get stuck, look for ${helpKnown}.` : 'That’s the tour. Have fun, and come back to it any time.',
  })
  // Long enough to cover every page they picked, short enough to finish.
  const most = depth === 'deep' ? 250 : depth === 'normal' ? 400 : 45
  return steps.length > most ? [...steps.slice(0, most - 1), steps[steps.length - 1]] : steps
}

/** Remembers the owner's own wording, so the next tour uses it. */
export function learnFrom(steps: Step[], prev: Record<string, Phrase>) {
  const out = { ...prev }
  for (const s of steps) {
    if (!s.target?.text || !s.title || !s.text) continue
    out[(s.action === 'click' ? 'go:' : '') + key(s.target.text)] = { title: s.title, text: s.text }
  }
  return Object.fromEntries(Object.entries(out).slice(-300))
}
