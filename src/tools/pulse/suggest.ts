import type { Business, WebsitePage } from '@/lib/types'
import { blankConfig, newId, type Choice, type PulseConfig, type Question } from './api'
import { pickIcon } from './icons'

/** The short line under each choice, and its icon. */
const SUB: Record<string, [string | ((c: { name: string; worker?: string }) => string), string]> = {
  work: ['Earn money doing local jobs', 'work'],
  post: ['Get help with jobs around home', 'post'],
  parent: [(c) => (c.worker ? `Set up and oversee your ${c.worker}` : 'Set up and oversee your child'), 'parent'],
  quote: ['Tell us about your job', 'doc'],
  book: ['Pick a time that suits you', 'calendar'],
  homes: ['See what we’ve built', 'gallery'],
  buy: ['Explore homes for sale', 'home'],
  sell: ['Get a property appraisal', 'chart'],
  rent: ['Find your next place', 'key'],
  shop: ['Browse what we sell', 'shop'],
  menu: ['See what’s on today', 'food'],
  prices: ['See how our prices work', 'tag'],
  services: ['See what we can do for you', 'tools'],
  help: ['Answers to common questions', 'help'],
  contact: ['Talk to our team', 'mail'],
  about: ['See how it all works', 'info'],
  look: [(c) => `See how ${c.name || 'it'} works`, 'look'],
}

/*
 * Suggests the pop-up's choices from what the Hub already knows about the business: the pages read from its
 * website, the types of users found during setup (e.g. Juniors, Parents, Posters), the industry, and Support AI's
 * knowledge. Pure code, no AI, so it costs nothing.
 */

export interface SuggestInput {
  business?: Business
  /** Types of users from the shared setup, with the page each starts on. */
  types: { name: string; start_path?: string }[]
  /** Extra text the business has (e.g. Support AI's knowledge). */
  knowledge?: string
  siteUrl?: string
  /** The site's sign-in / sign-up page found during setup. */
  loginUrl?: string
  /** The page the website's own "Become a ..." / "Get started" button opens (e.g. juniorjobs.au/welcome). */
  entryUrl?: string
}

interface Intent {
  id: string
  label: string | ((ctx: Ctx) => string)
  /** Matches page addresses and titles. */
  page?: RegExp
  /** Matches words in the site's text. */
  text?: RegExp
  /** Matches the names of user types. */
  role?: RegExp
  industries?: RegExp
  /** Said when there's no page to send them to. */
  say: string | ((ctx: Ctx) => string)
  /** The button that shows them where to go. */
  button?: string
  /** Follow-up questions worth asking for this choice (short, tap-to-answer where possible). */
  ask?: (ctx: Ctx) => Question[]
  /** A choice that usually becomes an enquiry, so it's worth asking for their details. */
  lead?: boolean
}
const pickQ = (label: string, options: string[]): Question => ({ id: newId(), label, kind: 'pick', options })
const textQ = (label: string): Question => ({ id: newId(), label, kind: 'text', options: [] })
const HOME_TYPES = ['House', 'Apartment', 'Townhouse', 'Land']
const CHILDCARE = /child ?care|childcare|daycare|day care|kinder|preschool|early learning|long day care|oshc/i
interface Ctx { name: string; worker?: string; poster?: string; signup?: string; childcare?: boolean }

/** "Juniors" -> "Junior", so it reads "Parent of a Junior". */
const one = (n?: string) => n?.replace(/(?<=[a-z])s$/i, '')
const WORKER = /\b(junior|student|teen|worker|tradie|freelancer|candidate|job ?seeker|tasker|helper|cleaner|tutor|nanny|sitter|driver)s?\b/i
const POSTER = /\b(poster|employer|client|hirer|customer|buyer|host)s?\b/i
const PARENT = /\b(parent|guardian|carer)s?\b/i

const INTENTS: Intent[] = [
  { id: 'work', label: 'Find work', role: WORKER, page: /\b(find-?work|jobs|earn|become|join-as|junior)\b/i, text: /\b(earn (their own |your own |some )?money|find (local )?(work|jobs)|apply for jobs)\b/gi, button: 'Sign up now', say: (c) => `Sign up now as a ${c.worker ?? 'member'} to get your first job. It’s free and only takes a couple of minutes.` },
  { id: 'post', label: 'Post a job', role: POSTER, page: /\b(post-?a-?job|post|hire|hiring|poster)\b/i, text: /\b(post (a )?jobs?|get (it|jobs) done|hire (a|someone))\b/gi, button: 'Sign up now', say: (c) => `Sign up as a ${c.poster ?? 'member'} and post your first job. ${c.worker ? c.worker + 's' : 'People'} nearby will see it straight away.` },
  { id: 'parent', label: (c) => (c.worker ? `Parent of a ${c.worker}` : 'I’m a parent'), role: PARENT, page: /\b(parents?|families)\b/i, text: /\b(parents?|guardians?)\b/gi, button: 'Sign up now', say: (c) => `Sign up as a Parent, then link to your ${c.worker ?? 'child'} so you can keep an eye on their jobs.` },
  { id: 'quote', label: 'Get a quote', page: /\b(quote|estimate|enquir)/i, text: /\b(free quote|get a quote|request a quote|estimate)\b/gi, industries: /build|trade|service/i, lead: true, ask: () => [textQ('What do you need done?'), textQ('Which suburb are you in?')], say: 'Tell us about your job and we’ll get back to you with a quote.' },
  { id: 'book', label: 'Book a time', page: /\b(book|booking|appointment|schedule|reserve)/i, text: /\b(book (now|online|a)|make a booking|appointment)\b/gi, lead: true, ask: (c) => (c.childcare ? [pickQ('How old is your child?', ['Under 1', '1 to 2', '3 to 5', 'School age']), pickQ('How many days a week?', ['1', '2', '3', '4', '5'])] : []), say: (c) => (c.childcare ? 'Great! Book a tour or a spot for your child online. It only takes a minute.' : 'You can book a time that suits you online.') },
  { id: 'homes', label: 'See our work', page: /\b(projects?|portfolio|gallery|our-homes|homes|designs)\b/i, text: /\b(our (projects|homes|designs|work)|portfolio|gallery)\b/gi, industries: /build|trade/i, say: 'Have a look at some of the work we’ve done.' },
  { id: 'buy', label: 'Buy a home', page: /\b(buy|for-sale|listings|properties)\b/i, text: /\b(homes? for sale|buy(ing)? a (home|house|property))\b/gi, lead: true, ask: () => [pickQ('What type of home?', HOME_TYPES), textQ('Which suburb?'), pickQ('What’s your budget?', ['Under $600k', '$600k to $900k', '$900k to $1.5m', 'Over $1.5m'])], say: 'See the homes we have for sale right now.' },
  { id: 'sell', label: 'Sell my home', page: /\b(sell|appraisal)\b/i, text: /\b(sell(ing)? your (home|house|property)|appraisal)\b/gi, lead: true, ask: () => [pickQ('What type of home?', HOME_TYPES), textQ('Which suburb?')], say: 'Get a free appraisal and find out what your home is worth.' },
  { id: 'rent', label: 'Rent a place', page: /\b(rent|lease|rentals)\b/i, text: /\b(for rent|rental properties|lease)\b/gi, ask: () => [pickQ('What type of place?', ['House', 'Apartment', 'Townhouse', 'Room']), pickQ('How many bedrooms?', ['1', '2', '3', '4+']), pickQ('Weekly budget?', ['Under $500', '$500 to $800', 'Over $800'])], say: 'See the places we have for rent.' },
  { id: 'shop', label: 'Shop products', page: /\b(shop|store|products|collections)\b/i, text: /\b(shop now|add to cart|our products)\b/gi, industries: /retail/i, say: 'Have a look through our products.' },
  { id: 'menu', label: 'See the menu', page: /\b(menu|food|drinks)\b/i, text: /\b(our menu|see the menu)\b/gi, industries: /hospitality/i, say: 'Here’s what’s on the menu.' },
  { id: 'prices', label: 'See prices', page: /\b(pricing|prices|plans|fees|rates)\b/i, text: /\b(pricing|prices|how much|fees|per hour)\b/gi, say: 'Here’s how our prices work.' },
  { id: 'services', label: 'Our services', page: /\b(services?|what-we-do|solutions)\b/i, text: /\b(our services|what we do|we offer)\b/gi, say: 'Here’s what we can help you with.' },
  { id: 'help', label: 'Get help', page: /\b(help|support|faq|faqs)\b/i, text: /\b(help cent(re|er)|faq|support)\b/gi, say: 'Our help page has answers to the most common questions.' },
  { id: 'contact', label: 'Contact us', page: /\b(contact|get-in-touch|enquiry)\b/i, text: /\b(contact us|get in touch|call us|email us)\b/gi, say: 'You can reach our team any time. We usually reply quickly.' },
  { id: 'about', label: 'Learn about us', page: /\b(about|our-story|how-it-works|who-we-are)\b/i, text: /\b(about us|how it works|our story)\b/gi, say: (c) => `Here’s a quick look at ${c.name || 'us'} and how it works.` },
]

/** Fallback choices per industry, when the website doesn't show enough. */
const INDUSTRY: [RegExp, string[]][] = [
  [/build/i, ['quote', 'homes', 'contact']],
  [/trade|home services/i, ['quote', 'book', 'contact']],
  [/platform|marketplace/i, ['about', 'help', 'contact']],
  [/retail/i, ['shop', 'help', 'contact']],
  [/hospitality/i, ['menu', 'book', 'contact']],
  [/professional/i, ['services', 'book', 'prices']],
  [/health/i, ['book', 'services', 'prices']],
  [CHILDCARE, ['book', 'prices', 'contact']],
]

// The page a "Become a ..." or "Get started" button opens, e.g. Junior Jobs' welcome page with Sign in / Sign up.
const WELCOME = /\b(welcome|get-?started|start|join|onboarding)\b/i
const SIGNUP = /\b(sign-?up|register|join|get-started|create-account|login|log-in|signin|sign-in)\b/i

const pathOf = (u: string) => { try { return new URL(u).pathname.toLowerCase() } catch { return u.toLowerCase() } }
const words = (s: string) => s.replace(/[-_/]+/g, ' ')

export function suggestConfig(input: SuggestInput, current?: PulseConfig): PulseConfig {
  const b = input.business
  const name = b?.name ?? ''
  const pages: WebsitePage[] = b?.website?.pages ?? []
  const types = input.types.filter((t) => t.name)
  const typeNames = types.map((t) => t.name)
  const allText = [b?.about ?? '', b?.website?.description ?? '', ...pages.map((p) => p.text), input.knowledge ?? ''].join('\n')
  // A sign-up page beats a welcome page, and a welcome page beats a sign-in page.
  const joinPage = pages.find((p) => /\b(join|sign-?up|register|create-account)\b/i.test(words(pathOf(p.url))))
  const welcomePage = joinPage ?? pages.find((p) => WELCOME.test(words(pathOf(p.url))))
  const signupPage = pages.find((p) => SIGNUP.test(pathOf(p.url)) || SIGNUP.test(words(p.title)))
  const ctx: Ctx = {
    name,
    worker: one(typeNames.find((n) => WORKER.test(n))),
    poster: one(typeNames.find((n) => POSTER.test(n))),
    signup: input.entryUrl || welcomePage?.url || signupPage?.url || input.loginUrl || undefined,
    childcare: CHILDCARE.test(`${b?.industry ?? ''} ${b?.about ?? ''} ${name}`),
  }

  // "Find work" / "Post a job" / "Parent of a ..." only fit job marketplaces like Junior Jobs. A shop whose user
  // type is "Customer" must not be offered "Post a job".
  const jobsSite = /\b(post (a )?jobs?|find (local )?(work|jobs)|apply for jobs|hire (a|someone)|get (it|jobs) done|earn (their own |your own |some )?money)\b/i.test(allText)
  const scored = INTENTS.map((it) => {
    let score = 0
    const role = it.role && (it.id === 'parent' || jobsSite) ? types.find((t) => it.role!.test(t.name)) : undefined
    if (role) score += 6
    let page: WebsitePage | undefined
    if (it.page) {
      // Never the home page: they're usually already on it.
      const inner = pages.filter((p) => pathOf(p.url).replace(/\/+$/, '') !== '')
      page = inner.find((p) => it.page!.test(words(pathOf(p.url)))) ?? inner.find((p) => it.page!.test(p.title))
      if (page) score += 3
    }
    if (it.text) score += Math.min(3, (allText.match(it.text) || []).length * 0.5)
    if (it.industries && b?.industry && it.industries.test(b.industry)) score += 1
    return { it, score, role, page }
  })

  // Role choices first (who they are tells the business the most), then the strongest page matches.
  let picked = scored.filter((s) => s.score >= 2.5).sort((a, b) => (b.role ? 1 : 0) - (a.role ? 1 : 0) || b.score - a.score).slice(0, 3)
  if (picked.length < 3 && b?.industry) {
    const extra = INDUSTRY.find(([re]) => re.test(b.industry))?.[1] ?? ['about', 'contact']
    for (const id of extra) {
      if (picked.length >= 3) break
      if (picked.some((p) => p.it.id === id)) continue
      const s = scored.find((x) => x.it.id === id)
      if (s) picked.push(s)
    }
  }
  // Nothing on the website to point at (for example a web app behind a sign-in): choices that still make sense.
  if (!picked.length && !pages.length) {
    const signup = ctx.signup
    const choices: Choice[] = [
      { id: newId(), label: 'Create an account', sub: `Get started with ${name || 'us'}`, icon: pickIcon('join'), action: 'say', url: signup ?? '', message: `It only takes a minute to sign up and get started.`, button: signup ? 'Sign up' : undefined },
      { id: newId(), label: 'I already have an account', sub: 'Sign in and carry on', icon: pickIcon('account'), action: 'say', url: input.loginUrl ?? '', message: 'Welcome back! Sign in to pick up where you left off.', button: input.loginUrl ? 'Sign in' : undefined },
      { id: newId(), label: 'Just looking', sub: (SUB.look![0] as (c: Ctx) => string)(ctx), icon: 'look', action: 'say', url: '', message: `No worries! We’re here if you need anything.` },
    ]
    const base = current ?? blankConfig()
    return { ...base, choices, other_label: base.other_label || 'Something else' }
  }
  if (!picked.length) picked = scored.filter((s) => ['services', 'prices', 'contact'].includes(s.it.id))

  const choices: Choice[] = picked.map(({ it, role, page }) => {
    const label = typeof it.label === 'function' ? it.label(ctx) : it.label
    const message = typeof it.say === 'function' ? it.say(ctx) : it.say
    const [subOf, icon] = SUB[it.id] ?? ['', pickIcon(label)]
    const sub = typeof subOf === 'function' ? subOf(ctx) : subOf
    // One simple pop-up (Gemy): no follow-up questions or details step, the button goes straight to the page.
    const more = {}
    // Tell them what to do next, with one button that shows them where (it never moves them around by itself).
    // Without a page to show, a choice that promises one ("Here's our menu") would lead nowhere: say something useful instead.
    if (!page && !role && it.page) return { id: newId(), label, sub, icon, action: 'say', url: '', message: it.lead ? message : `Our team can help with that. Use the chat or contact details on this page and we’ll point you the right way.`, ...more }
    if (page && !role) return { id: newId(), label, sub, icon, action: 'say', url: page.url, message, button: 'Take a look', ...more }
    // Types of users start by signing up, so the button goes to the sign-up page when there is one.
    const url = role ? ctx.signup ?? page?.url ?? '' : ''
    return { id: newId(), label, sub, icon, action: 'say', url, message, button: url ? it.button ?? 'Take a look' : undefined, ...more }
  })
  if (choices.length < 4) choices.push({ id: newId(), label: 'Just looking', sub: (SUB.look![0] as (c: Ctx) => string)(ctx), icon: 'look', action: 'say', url: '', message: `No worries! Scroll down to see how ${name || 'it all'} works. We’re here if you need anything.` })

  const base = current ?? blankConfig()
  const contact = pages.find((p) => /\b(contact|get-in-touch)\b/i.test(pathOf(p.url)))
  return { ...base, choices, other_note: contact || name ? 'Not sure? Our team can point you in the right direction.' : base.other_note, other_label: base.other_label || 'Something else' }
}
