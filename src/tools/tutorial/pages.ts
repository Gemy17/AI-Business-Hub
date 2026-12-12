/*
 * Naming and sorting the pages of a signed-in app, for any website (no AI).
 * Pages come from what we read while signed in, plus the page addresses
 * written in the site's own code (including ones like /jobs/:id).
 */

const clean = (s: string) => String(s || '').replace(/\s+/g, ' ').trim()
const single = (s: string) => clean(s).toLowerCase().replace(/ies$/, 'y').replace(/s$/, '')
const human = (seg: string) => { const w = seg.replace(/[-_]+/g, ' ').replace(/([a-z])([A-Z])/g, '$1 $2').trim().toLowerCase(); return w.charAt(0).toUpperCase() + w.slice(1) }

/** Buttons from tips pop-ups and the like, which aren't real tabs or pages. */
export const JUNK_VIEW = /\b(skip|tips?|got it|dismiss|close|next|previous|prev|back|done|ok|okay|cancel|later|maybe later|not now|continue|start tour|tour)\b/i
// A tab called just "Tips" is a real part of a page (e.g. Jobs › Tips); "Skip all tips" is not.
export const isJunkView = (view?: string) => !!view && view.split(/[›>]/).some((v) => !/^tips?$/i.test(clean(v)) && JUNK_VIEW.test(clean(v)))

/** A readable name from an address: /junior/jobs/:jobId → "Job details", /poster/jobs/new → "New job". */
export function nameFromPath(path: string, typeWords: string[] = []) {
  const segs = path.split('?')[0].split('/').filter(Boolean)
  const skip = new Set(typeWords.map(single))
  // Only the first part names the type (/junior/...); /poster/juniors is still "Juniors".
  const parts = segs.length > 1 && skip.has(single(segs[0])) ? segs.slice(1) : segs
  if (!parts.length) return 'Home'
  const last = parts[parts.length - 1]
  const prev = parts[parts.length - 2]
  const param = (s?: string) => !!s && (s.startsWith(':') || s.startsWith('[') || s === '*')
  if (param(last)) {
    // The name of the id says what it is: :courseId → "Course details".
    const named = last.replace(/^[:[]+|[\]?]+$/g, '').replace(/_?id$/i, '')
    if (named.length > 1) return `${human(named)} details`
    return prev && !param(prev) ? `${human(single(prev))} details` : 'Details'
  }
  if (/^(new|create|add)$/i.test(last) && prev) return `New ${single(prev)}`
  if (/^(edit|update)$/i.test(last) && prev) return `Edit ${single(param(prev) ? parts[parts.length - 3] ?? 'item' : prev)}`
  return human(last)
}

/** The best name for a page we read: the tab's words, a real heading, or the address. */
export function pageName(p: { path: string; title?: string; view?: string }, siteName: string, typeWords: string[], commonTitles: Set<string>) {
  if (p.view) return clean(p.view.split(/[›>]/).pop() || p.view)
  const t = clean(p.title || '').split(' · ')[0]
  const generic = !t || commonTitles.has(t.toLowerCase()) || (siteName && t.toLowerCase() === siteName.toLowerCase()) || t.length > 40
  return generic ? nameFromPath(p.path, typeWords) : t
}

/** Titles that show on lots of pages (usually the site's name), so they say nothing about the page. */
export function commonTitles(titles: string[]) {
  const n = new Map<string, number>()
  for (const t of titles) { const k = clean(t).split(' · ')[0].toLowerCase(); if (k) n.set(k, (n.get(k) ?? 0) + 1) }
  return new Set([...n].filter(([, c]) => c >= 3).map(([k]) => k))
}

/** Which type of user an address belongs to: /junior/... → Juniors, by its first part or the type's start page. */
export function typeOfRoute(route: string, types: { name: string; start_path?: string }[]) {
  const first = single(route.split('/').filter(Boolean)[0] ?? '')
  if (!first) return ''
  for (const t of types) {
    const tn = single(t.name)
    const sp = single((t.start_path || '').split('/').filter(Boolean)[0] ?? '')
    if (first === tn || (sp && first === sp) || (tn.length > 4 && (first.startsWith(tn) || tn.startsWith(first)) && first.length > 3)) return t.name
  }
  return ''
}

/** Addresses that are never part of a tour. */
export const NOT_A_TOUR_PAGE = /\/(admin|api|auth|login|log-in|sign-?in|sign-?up|signup|register|logout|log-out|pin|complete-setup|accept-terms|onboarding|callback|oauth|reset|forgot|verify|payment\/success)(\/|$)/i
