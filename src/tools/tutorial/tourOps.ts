import type { ScannedPage } from '@/lib/system'
import type { Step } from './api'
import { checkTour, type TourCheck, type TourSettings } from './manager'

/*
 * Quick changes the owner can make to a built tour (no AI): fix it, make it shorter, take a page out.
 */

/** The manager checks the tour and fixes it, again and again, until it has nothing left to fix. */
export function fixUntilGood(steps: Step[], settings: TourSettings, pages: ScannedPage[]): TourCheck {
  let r = checkTour({ steps, settings, pages })
  const fixes = [...r.fixes]
  for (let i = 0; i < 5 && r.fixes.length; i++) {
    const again = checkTour({ steps: r.steps, settings, pages })
    for (const f of again.fixes) if (!fixes.includes(f)) fixes.push(f)
    if (!again.fixes.length || JSON.stringify(again.steps) === JSON.stringify(r.steps)) { r = { ...again, fixes }; break }
    r = { ...again, fixes }
  }
  return { ...r, fixes }
}

/** One page (or tab) of the tour: its own steps (from..to), and the step before it that takes people there. */
export interface Segment { title: string; path: string; from: number; to: number; lead: number | null }
const isFinish = (s: Step) => !s.target && !s.path
const leads = (s: Step) => s.action === 'click' || /^next:/i.test(s.title)
export function segments(steps: Step[]): Segment[] {
  const end = steps.length && isFinish(steps[steps.length - 1]) ? steps.length - 1 : steps.length
  const out: Segment[] = []
  let start = 0
  for (let i = 0; i <= end; i++) {
    if (i === end || leads(steps[i])) {
      // steps[start..i-1] are this page's own steps; steps[i] (if a lead) takes people to the next page.
      if (i > start) {
        const first = steps[start]
        out.push({ title: clean(first.title || first.path), path: first.path, from: start, to: i - 1, lead: start > 0 && leads(steps[start - 1]) ? start - 1 : null })
      }
      start = i + 1
    }
  }
  return out
}
const clean = (t: string) => t.replace(/^(welcome to|your|the)\s+/i, '').replace(/\s+page$/i, '').replace(/!$/, '') || 'Page'
/** Takes one page out of the tour, with the step that took people there. The step that goes on to the next page now goes from the page before. */
export function removeSegment(steps: Step[], g: Segment): Step[] {
  const lead = g.lead
  if (lead === null) return steps // the first page is where the tour starts
  // A whole page goes with its tabs (the pages right after it at the same address).
  const all = segments(steps)
  const k = all.findIndex((x) => x.from === g.from)
  const isTab = k > 0 && all[k - 1].path === g.path
  if (!isTab) {
    let last = k
    while (all[last + 1] && all[last + 1].path === g.path) last++
    if (last > k) g = { ...g, to: all[last].to }
  }
  const prev = steps[lead].path
  const out: Step[] = []
  steps.forEach((s, i) => {
    if (i === lead || (i >= g.from && i <= g.to)) return
    out.push(i === g.to + 1 && leads(s) ? { ...s, path: prev } : s)
  })
  return out
}
/** Shorter: first the extra things on each page (keeping one), then the tabs, keeping every main page. */
export function makeShorter(steps: Step[]): Step[] {
  const pointOut = (s: Step) => s.action === 'next' && !!s.target
  const byPath = new Map<string, number[]>()
  steps.forEach((s, i) => { if (pointOut(s)) byPath.set(s.path, [...(byPath.get(s.path) ?? []), i]) })
  const extra = new Set<number>()
  for (const idx of byPath.values()) idx.slice(1).forEach((i) => extra.add(i))
  if (extra.size) return steps.filter((_, i) => !extra.has(i))
  // No extras left: take out the last tab (a page shown twice in a row, same address).
  const segs = segments(steps)
  for (let k = segs.length - 1; k > 0; k--) if (segs[k].path && segs[k].path === segs[k - 1].path) return removeSegment(steps, segs[k])
  // Then the point-outs themselves, leaving just the pages.
  const any = steps.findIndex((s, i) => i > 0 && pointOut(s))
  return any > 0 ? steps.filter((_, i) => i !== any) : steps
}
