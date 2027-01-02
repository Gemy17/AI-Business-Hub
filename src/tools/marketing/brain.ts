import { useMemo } from 'react'
import { useStore } from '@/lib/store'
import type { Business } from '@/lib/types'
import { analyse, type Profile } from './kb/match'
import { playbook, type Playbook, type Pillar } from './kb/playbooks'
import { TEMPLATES, one } from './kb/templates'
import { useMkt, type BrandKit, type Network, type Post, type Voice } from './store'

/*
 * The Marketing Brain's thinking, all in code: what this business is, what to say, and how to say it on each
 * network. Free and instant. Every function here only ever reads this business's own data.
 */

export interface Ctx { b?: Business; profile: Profile; pb: Playbook; brand: BrandKit; link: string; area: string; offer: string }

export function defaultBrand(b?: Business): BrandKit {
  const br = b?.brand
  const colors = [...new Set([br?.accent, ...(br?.colors || [])].filter((c): c is string => !!c && /^#[0-9a-f]{6}$/i.test(c)))]
  while (colors.length < 4) colors.push(['#111111', '#F59E0B', '#FFFFFF', '#F4F4F2'][colors.length])
  return {
    colors: colors.slice(0, 4),
    headFont: br?.headFont?.family || br?.font?.family || 'Inter',
    bodyFont: br?.design?.bodyFont?.family || br?.font?.family || 'Inter',
    voice: 'friendly',
    tagline: br?.design?.tagline || b?.website?.description?.slice(0, 90) || '',
    confirmed: false,
  }
}

export function contextFor(b: Business | undefined, s = useMkt.getState()): Ctx {
  const profile = analyse(b, s.chosenType)
  const pb = playbook(profile.family)
  const brand = s.brand ?? defaultBrand(b)
  const link = s.link || profile.action || profile.site || ''
  const area = s.area ?? profile.area
  const offer = s.offer ?? profile.offers[0] ?? pb.offers[0] ?? ''
  return { b, profile, pb, brand, link: tidyLink(link), area, offer }
}

/** The Brain's view of the business, kept up to date as the owner changes things. */
export function useCtx(): Ctx {
  const b = useStore((s) => s.business)
  const chosenType = useMkt((s) => s.chosenType)
  const brand = useMkt((s) => s.brand)
  const link = useMkt((s) => s.link)
  const area = useMkt((s) => s.area)
  const offer = useMkt((s) => s.offer)
  // eslint-disable-next-line react-hooks/exhaustive-deps
  return useMemo(() => contextFor(b), [b, chosenType, brand, link, area, offer])
}

export const tidyLink = (u: string) => u.replace(/^https?:\/\//, '').replace(/^www\./, '').replace(/\/$/, '')

export function vars(c: Ctx, extra: Record<string, string> = {}, seed = 0): Record<string, string> {
  const services = c.profile.services.length ? c.profile.services : [c.profile.type.toLowerCase()]
  const sv = (i: number) => (services[(seed + i) % services.length] || services[0]).toLowerCase()
  return {
    name: c.b?.name || 'us',
    service: sv(0),
    service2: services.length > 1 ? sv(1) : 'more',
    area: c.area ? ` in ${c.area}` : '',
    areaName: c.area,
    customers: c.pb.noun.customer,
    customerOne: one(c.pb.noun.customer),
    job: c.pb.noun.job,
    cta: c.pb.cta,
    ctaLower: c.pb.cta.charAt(0).toLowerCase() + c.pb.cta.slice(1),
    link: c.link,
    offer: c.offer ? c.offer.charAt(0).toLowerCase() + c.offer.slice(1) : '',
    tip: c.pb.tips[seed % Math.max(1, c.pb.tips.length)] || '',
    type: c.profile.type.toLowerCase(),
    event: '',
    ...extra,
  }
}

/** Fills a template. Returns null when it needs something this business doesn't have. */
export function fill(tpl: string, v: Record<string, string>): string | null {
  let missing = false
  const out = tpl.replace(/\{(\w+)\}/g, (_, k) => {
    const x = v[k]
    if (x === undefined || (x === '' && !['area'].includes(k))) { missing = true; return '' }
    return x
  })
  if (missing) return null
  return out.replace(/\s+([.,!?])/g, '$1').replace(/\s{2,}/g, ' ').trim()
}

const EMOJI = /\p{Extended_Pictographic}\uFE0F?/gu

/** Makes the words sound like the business's chosen voice. */
export function applyVoice(text: string, voice: Voice): string {
  let t = text
  if (voice === 'professional' || voice === 'calm') t = t.replace(EMOJI, '').replace(/\s{2,}/g, ' ').trim()
  if (voice === 'calm') t = t.replace(/!/g, '.')
  if (voice === 'professional') t = t.replace(/!+/g, (m, i) => (i < 40 ? '.' : m)).replace(/\bHi\b/, 'Hello')
  if (voice === 'fun' && !EMOJI.test(t)) t = `${t} 🎉`
  return t.replace(/\.\./g, '.').replace(/\s+([.,!?])/g, '$1')
}

/** Every template that fits this business for a pillar, family ones first. */
export function templatesFor(c: Ctx, pillar: Pillar): string[] {
  return [...(c.pb.posts[pillar] || []), ...TEMPLATES[pillar]]
}

/** Writes one post. Picks a template that hasn't been used lately, so posts don't repeat. */
export function writePost(c: Ctx, pillar: Pillar, opts: { seed?: number; event?: string; used?: string[]; template?: string } = {}) {
  const seed = opts.seed ?? Math.floor(Math.random() * 1000)
  const v = vars(c, { event: opts.event || '' }, seed)
  const list = opts.template ? [opts.template] : templatesFor(c, pillar)
  const used = new Set(opts.used || [])
  const order = [...list.keys()].map((i) => (i + seed) % list.length)
  const fresh = order.filter((i) => !used.has(list[i]))
  for (const i of [...fresh, ...order]) {
    const t = fill(list[i], v)
    if (t) return { text: applyVoice(t, c.brand.voice), template: list[i] }
  }
  const backup = fill(TEMPLATES.service[seed % TEMPLATES.service.length], v) || `${v.name}: ${v.service}. ${v.link}`
  return { text: applyVoice(backup, c.brand.voice), template: '' }
}

/** A short title (YouTube, Reddit) from the post's words. */
export function titleOf(text: string, max = 90) {
  const first = text.split(/(?<=[.!?])\s/)[0].replace(EMOJI, '').trim()
  return first.length <= max ? first : first.slice(0, max - 1).replace(/\s+\S*$/, '') + '…'
}

export const LIMITS: Record<Network, number> = { facebook: 63206, instagram: 2200, google: 1500, x: 280, reddit: 40000, youtube: 5000, tiktok: 2200 }
const HASHTAGS: Record<Network, number> = { facebook: 2, instagram: 8, google: 0, x: 2, reddit: 0, youtube: 3, tiktok: 5 }
const PHONE_RE = /(?:\+?61[\s-]?|0)(?:[2-478](?:[\s-]?\d){8}|1[38]00(?:[\s-]?\d){6})/g

export function hashtagsFor(c: Ctx, n: number) {
  const area = c.area ? [c.area.replace(/[^A-Za-z0-9]/g, '')] : []
  const name = (c.b?.name || '').replace(/[^A-Za-z0-9]/g, '')
  return [...new Set([name, ...area, ...c.pb.hashtags])].filter(Boolean).slice(0, n).map((h) => '#' + h.toLowerCase())
}

/** The version of a post for one network: its length, link and hashtag rules. */
export function formatFor(n: Network, p: Pick<Post, 'text' | 'title' | 'edits' | 'noTags'>, c: Ctx): { text: string; title?: string } {
  if (p.edits?.[n]) return { text: p.edits[n]!, title: p.title }
  let t = p.text.trim()
  const tags = p.noTags ? [] : hashtagsFor(c, HASHTAGS[n])
  const link = c.link
  switch (n) {
    case 'instagram':
      // Links in Instagram captions can't be clicked.
      if (link) t = t.replace(new RegExp(`(:?\\s*(at\\s+)?)${link.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}`), ' (link in bio)')
      return { text: `${t}\n\n${tags.join(' ')}`.trim() }
    case 'facebook':
      return { text: tags.length ? `${t}\n\n${tags.join(' ')}` : t }
    case 'google':
      // Google Business rejects posts with phone numbers in the words, and hashtags don't belong there.
      return { text: t.replace(PHONE_RE, '').replace(/#\w+/g, '').replace(/\s{2,}/g, ' ').slice(0, LIMITS.google).trim() }
    case 'x': {
      const tagText = tags.length ? ' ' + tags.join(' ') : ''
      let body = t
      // Links count as 23 characters on X.
      const len = (s: string) => s.replace(/\b[\w-]+\.[\w.-]+(?:\/\S*)?/g, 'x'.repeat(23)).length
      while (len(body + tagText) > 280 && body.includes(' ')) body = body.replace(/\s+\S+$/, '')
      if (body !== t) body = body.replace(/[,;:]$/, '') + '…'
      return { text: (body + (len(body + tagText) <= 280 ? tagText : '')).trim() }
    }
    case 'reddit':
      return { title: p.title || titleOf(t, 280), text: t.replace(EMOJI, '').replace(/#\w+/g, '').trim() }
    case 'youtube':
      return { title: (p.title || titleOf(t, 100)).slice(0, 100), text: `${t}\n\n${tags.join(' ')}`.slice(0, LIMITS.youtube) }
    case 'tiktok':
      return { text: `${t} ${tags.join(' ')}`.slice(0, LIMITS.tiktok) }
  }
}
