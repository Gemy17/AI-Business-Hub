import type { Business } from '@/lib/types'
import { BUSINESS_TYPES, INDUSTRY_FAMILY, type BizType } from './types'
import { playbook, type Playbook } from './playbooks'

/*
 * Works out what kind of business this is, for free, from what the Hub already has: the name, the owner's
 * description, the industry picked at sign-up, and the pages read from the website. Every one of the business
 * types in types.ts is scored against that text; the best match picks the marketing playbook. It also pulls out
 * the services, the area, the phone, the email and the main sign-up or booking link, so posts can use them.
 * Only this business's own information is read.
 */

export interface Profile {
  type: string
  family: string
  /** 0..1, how sure the match is. */
  sure: number
  others: { type: string; family: string }[]
  services: string[]
  area: string
  site: string
  /** The page that turns a visitor into a customer (sign up, book, quote, contact). */
  action: string
  phone: string
  email: string
  /** Offers already on the website (e.g. "first job free"). */
  offers: string[]
}

const STOP = new Set(['and', 'or', 'the', 'of', 'for', 'a', 'an', 'shop', 'store', 'company', 'business', 'service', 'services', 'provider', 'online', 'studio', 'centre', 'center', 'school', 'club', 'agent', 'brand', 'products', 'seller', 'maker', 'local'])
const esc = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')

function count(text: string, term: string) {
  const m = text.match(new RegExp(`(?:^|[^a-z0-9])${esc(term)}(?:s|es)?(?=$|[^a-z0-9])`, 'g'))
  return m ? m.length : 0
}

function termsOf(t: BizType): { term: string; w: number }[] {
  const nameWords = t.name.toLowerCase().replace(/\(.*?\)/g, '').split(/[^a-z0-9’']+/).filter((w) => w.length > 2 && !STOP.has(w))
  const name = t.name.toLowerCase().replace(/\(.*?\)/g, '').trim()
  return [
    { term: name, w: 3 },
    ...nameWords.map((w) => ({ term: w, w: 1 })),
    ...t.words.map((w) => ({ term: w, w: w.includes(' ') ? 2 : 1.2 })),
  ]
}

const TERMS = BUSINESS_TYPES.map((t) => ({ t, terms: termsOf(t) }))

/** Scores every known business type against the business's own text. */
export function rankTypes(b: Pick<Business, 'name' | 'about' | 'industry' | 'website'>) {
  const parts: [string, number][] = [
    [b.name || '', 3],
    [b.about || '', 3],
    [b.industry === 'Something else' ? '' : b.industry || '', 1.5],
    [b.website?.description || '', 3],
    [(b.website?.pages || []).map((p) => p.title).join(' . '), 2],
    [(b.website?.pages || []).map((p) => p.text.slice(0, 6000)).join(' . '), 0.35],
  ]
  const texts = parts.map(([s, w]) => [s.toLowerCase(), w] as const)
  const fam = INDUSTRY_FAMILY[b.industry]
  const scored = TERMS.map(({ t, terms }) => {
    let s = 0
    for (const { term, w } of terms) for (const [text, tw] of texts) if (text) s += Math.min(count(text, term), 8) * w * tw
    if (fam && t.family === fam) s *= 1.25
    return { t, s }
  }).sort((a, b2) => b2.s - a.s)
  return scored
}

const PHONE = /(?:\+?61[\s-]?|0)(?:[2-478](?:[\s-]?\d){8}|1[38]00(?:[\s-]?\d){6}|13(?:[\s-]?\d){4})/
const EMAIL = /[a-z0-9._%+-]+@[a-z0-9.-]+\.[a-z]{2,}/i
const STATES = /\b(NSW|VIC|QLD|SA|WA|TAS|ACT|NT)\b/
const PLACE = /\b(?:in|across|around|serving|servicing|based in|throughout)\s+((?:[A-Z][a-z]+(?:[ -](?:[A-Z][a-z]+))?)(?:,? (?:and|&) [A-Z][a-z]+(?: [A-Z][a-z]+)?)?)(?=[\s,.!]|$)/g
const NOT_PLACE = /^(The|Our|Your|We|You|This|That|Australia|Business|Home|Homes|Life|Time|Touch|Person|Store|Stock|Order|Minutes|Seconds|January|February|March|April|May|June|July|August|September|October|November|December|Monday|Tuesday|Wednesday|Thursday|Friday|Saturday|Sunday|English|Google|Facebook|Instagram|App|One|All|Every|Each|Just|Real|Safe|Fact|Total|Advance|Addition|General|Particular|Return|Place|Case|Order|Need|Love)\b/

function findArea(text: string, state: string): string {
  const tally = new Map<string, number>()
  for (const m of text.matchAll(PLACE)) {
    const p = m[1].trim()
    if (NOT_PLACE.test(p) || p.length < 4) continue
    tally.set(p, (tally.get(p) ?? 0) + 1)
  }
  const best = [...tally.entries()].sort((a, b) => b[1] - a[1])[0]
  if (best && best[1] >= 1) return best[0]
  const st = text.match(STATES)?.[1] || (state && !['AUS', 'INTL'].includes(state) ? state : '')
  return st
}

const SKIP_PAGE = /^(home|about|about us|contact|contact us|login|log in|sign in|sign up|register|privacy|terms|faq|blog|news|cart|checkout|account|careers|404|page not found|welcome)\b/i

function findServices(b: Pick<Business, 'website'>, t: BizType): string[] {
  const text = (b.website?.pages || []).map((p) => p.text).join(' ').toLowerCase()
  const fromType = t.services.filter((s) => text.includes(s.toLowerCase().split(' ')[0]))
  const fromPages = (b.website?.pages || [])
    .map((p) => (p.title || '').split(/\s[|–—-]\s/)[0].trim())
    .filter((x) => x && x.length <= 40 && !SKIP_PAGE.test(x) && !/\b(pty|ltd|inc)\b/i.test(x))
  const all = [...fromPages, ...fromType, ...t.services]
  const seen = new Set<string>()
  return all.filter((s) => { const k = s.toLowerCase(); if (seen.has(k)) return false; seen.add(k); return true }).slice(0, 8)
}

function findAction(b: Pick<Business, 'website'>, family: string) {
  const pages = b.website?.pages || []
  const order = family === 'marketplace' || family === 'software'
    ? [/sign-?up|register|join|get-?started|welcome|download/i, /book|quote|contact/i]
    : family === 'ecommerce' || family === 'retail'
      ? [/shop|store|products|collections/i, /contact/i]
      : [/book|quote|enquir|appointment/i, /contact/i, /sign-?up|register|join/i]
  for (const re of order) { const p = pages.find((x) => re.test(x.url) || re.test(x.title)); if (p) return p.url }
  return b.website?.url || ''
}

const OFFER = /\b(?:first [a-z ]{2,20}free|free (?:quote|trial|consultation|delivery|shipping|first [a-z]+|lesson|class|appraisal|check)|\d{1,2}% off[a-z ]{0,25}|no (?:joining|booking|call-out) fee)\b/gi

export function analyse(b: Business | undefined, chosenType?: string): Profile {
  const empty: Profile = { type: 'General business', family: 'general', sure: 0, others: [], services: [], area: '', site: '', action: '', phone: '', email: '', offers: [] }
  if (!b) return empty
  const ranked = rankTypes(b)
  const forced = chosenType ? BUSINESS_TYPES.find((t) => t.name === chosenType) : undefined
  const top = forced ?? (ranked[0]?.s > 0 ? ranked[0].t : undefined)
  const fallbackFamily = INDUSTRY_FAMILY[b.industry] || 'general'
  const type = top ?? { name: 'General business', family: fallbackFamily, words: [], services: [] }
  const total = ranked.slice(0, 5).reduce((n, x) => n + x.s, 0) || 1
  const sure = forced ? 1 : top ? Math.min(1, ranked[0].s / total + Math.min(ranked[0].s, 40) / 80) : 0
  const allText = [b.about, b.website?.description, ...(b.website?.pages || []).map((p) => p.text)].filter(Boolean).join('\n')
  const offers = [...new Set((allText.match(OFFER) || []).map((o) => o.trim().replace(/^\w/, (c) => c.toUpperCase())))].slice(0, 4)
  return {
    type: type.name,
    family: type.family,
    sure,
    others: ranked.filter((x) => x.s > 0 && x.s >= (ranked[0]?.s || 0) * 0.4 && x.t.name !== type.name).slice(0, 4).map((x) => ({ type: x.t.name, family: x.t.family })),
    services: findServices(b, type),
    area: findArea(allText, b.state),
    site: b.website?.url || '',
    action: findAction(b, type.family),
    phone: (allText.match(PHONE)?.[0] || '').trim(),
    email: (allText.match(EMAIL)?.[0] || '').toLowerCase(),
    offers,
  }
}

export const playbookFor = (p: Profile): Playbook => playbook(p.family)
