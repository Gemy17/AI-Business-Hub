import { useMkt, WIN_NAME, type Network, type Win, type WinSource } from './store'

/*
 * The loop's "learn" step, free and simple: the owner taps "I got a new customer" and says how they found the
 * business. Marketing AI counts the last 90 days and does more of what brings people in. No AI, no guessing.
 */

const DAYS = 90

export function recentWins(wins: Win[] = useMkt.getState().wins, days = DAYS) {
  const from = Date.now() - days * 86_400_000
  return wins.filter((w) => new Date(w.at).getTime() >= from)
}

/** How many customers each source brought lately, best first. */
export function working(wins?: Win[]): { source: WinSource; name: string; n: number }[] {
  const count = new Map<WinSource, number>()
  for (const w of recentWins(wins)) count.set(w.source, (count.get(w.source) || 0) + 1)
  return [...count.entries()].sort((a, b) => b[1] - a[1]).map(([source, n]) => ({ source, name: WIN_NAME[source], n }))
}

const AS_NETWORK: Partial<Record<WinSource, Network>> = { facebook: 'facebook', instagram: 'instagram', tiktok: 'tiktok' }

/** Social networks that brought customers, to put first in the weekly plan. */
export function provenNetworks(): Network[] {
  return working().filter((x) => x.n >= 1 && AS_NETWORK[x.source]).map((x) => AS_NETWORK[x.source]!)
}

/** What the plan changes because of what's working, in plain words. */
export function adjustments(): { flyerWeekly: boolean; extraGoogle: boolean; moreReviews: boolean; notes: string[] } {
  const w = working()
  const n = (s: WinSource) => w.find((x) => x.source === s)?.n || 0
  const flyerWeekly = n('flyer') >= 2
  const extraGoogle = n('google') >= 2
  const moreReviews = n('reviews') >= 2 || n('word') >= 3
  const notes: string[] = []
  if (flyerWeekly) notes.push('Flyers are bringing people in, so there’s a flyer drop every week now.')
  if (extraGoogle) notes.push('Google is working, so there’s a Google update every week.')
  if (moreReviews) notes.push('Reviews and word of mouth are working, so you’re reminded to ask for reviews twice a week.')
  for (const net of provenNetworks()) notes.push(`${WIN_NAME[net as WinSource]} brought customers, so posts go there first.`)
  return { flyerWeekly, extraGoogle, moreReviews, notes }
}
