import type { Ctx } from './brain'
import type { Network } from './store'

/*
 * Rough estimates, worked out from typical numbers for this kind of business (playbook base numbers) and the
 * plan. Always shown with a note that they are only guesses and may be completely wrong.
 */

const NET_X: Partial<Record<Network, number>> = { facebook: 1, instagram: 1.1, google: 0.8, x: 0.5, reddit: 0.7, youtube: 1.3, tiktok: 1.8 }

export interface Estimate { reach: [number, number]; clicks: [number, number]; customers: [number, number] }

const round = (n: number) => (n < 10 ? Math.round(n) : n < 100 ? Math.round(n / 5) * 5 : n < 1000 ? Math.round(n / 10) * 10 : Math.round(n / 100) * 100)

/** What a set of posts might bring. `followers` = how many follow the accounts (0 if unknown). */
export function estimatePosts(c: Ctx, posts: { networks: Network[] }[], extraFlyers = 0, reviews = 0): Estimate {
  const [lo, hi] = c.pb.base.reach
  let rLo = 0, rHi = 0
  for (const p of posts) for (const n of p.networks) { rLo += lo * (NET_X[n] ?? 1) * 0.6; rHi += hi * (NET_X[n] ?? 1) }
  // A flyer drop of about 200 letterboxes is seen by most households; reviews lift how many people choose you.
  rLo += extraFlyers * 120; rHi += extraFlyers * 200
  const cLo = rLo * c.pb.base.click * 0.6, cHi = rHi * c.pb.base.click * 1.3
  const lift = 1 + Math.min(reviews, 10) * 0.02
  return {
    reach: [round(rLo), round(rHi)],
    clicks: [round(cLo), round(cHi)],
    customers: [Math.max(0, Math.floor(cLo * c.pb.base.convert * lift)), Math.max(1, Math.ceil(cHi * c.pb.base.convert * lift))],
  }
}

/** A month of the plan, for goals. */
export function estimateMonth(c: Ctx, perWeek: number, networks: Network[]): Estimate {
  const posts = Array.from({ length: perWeek * 4 }, () => ({ networks }))
  return estimatePosts(c, posts, c.pb.local && c.pb.channels.some((x) => x.id === 'flyers') ? 2 : 0, 4)
}

export const range = ([a, b]: [number, number]) => (a === b ? a.toLocaleString() : `${a.toLocaleString()} to ${b.toLocaleString()}`)
