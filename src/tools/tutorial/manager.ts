import type { ScannedElement, ScannedPage } from '@/lib/system'
import { sigOf, type TourReport } from '@/lib/managers'
import type { Step } from './api'
import { SECONDS_PER_STEP, fromVerb } from './autowrite'
const sentence = (s: string) => { s = s.trim(); return s && !/[.!?…]$/.test(s) ? s + '.' : s }

/*
 * The Tutorial AI manager (Refining AI for Tutorial AI). It only knows tutorials. It checks a tour against what
 * the owner asked for (how long, how many things per page, which pages) and against the real pages: does it move
 * smoothly from page to page, does it point at the main thing on each page, do the words match what it points at,
 * and does it look tidy. It fixes what it can by itself and reports the rest.
 *
 * Tutorial AI uses no AI credits, so neither does its manager: all of this is plain code.
 */

export interface TourSettings { seconds: number; perPage: number; paths: string[] }
export interface TourCheck { steps: Step[]; score: number; fixes: string[]; issues: string[] }


const clean = (s: string) => String(s || '').replace(/[^\p{L}\p{N}&'’ ]+/gu, ' ').replace(/\s+/g, ' ').trim()
const key = (s: string) => clean(s).toLowerCase()
const words = (s: string) => key(s).split(' ').filter((w) => w.length > 2).map((w) => w.replace(/(ing|ed|es|s)$/, ''))
const norm = (p: string) => (String(p || '').replace(/[?#].*$/, '').replace(/\/+$/, '') || '/')
const cap = (s: string) => s.charAt(0).toUpperCase() + s.slice(1)
const RISKY = /log ?out|sign ?out|delete|remove|cancel|unsubscribe|close account|deactivate|report|block/i
const ACTION = /^(post|find|search|create|add|new|start|apply|book|get|browse|explore|invite|upload|claim|request|set up|setup|connect)\b/i
const labelOf = (p: string) => { const last = norm(p).split('/').filter((x) => x && !x.startsWith(':')).pop() ?? ''; return last ? last.split(/[-_]+/).map(cap).join(' ') : 'Home' }
const isPointOut = (s: Step) => s.action === 'next' && !!s.target && !!(s.target.text || s.target.selector)
const isFinish = (s: Step) => !s.target && !s.path

/** How likely an element is to be the main thing on its page. */
function mainScore(e: ScannedElement) {
  if (!e.text || RISKY.test(e.text) || /menu|footer|top bar|header/.test(e.where) || e.text.length > 40) return -1
  return (ACTION.test(clean(e.text)) ? 4 : 0) + (e.tag === 'tab' ? 3 : 0) + (e.tag === 'button' ? 2 : 0) + (e.tag === 'input' ? 1 : 0)
}

export function checkTour(input: { steps: Step[]; settings: TourSettings; pages: ScannedPage[] }): TourCheck {
  const { settings, pages } = input
  const fixes: string[] = [], issues: string[] = []
  const fix = (m: string) => { if (!fixes.includes(m)) fixes.push(m) }
  let steps = input.steps.map((s) => ({ ...s, target: s.target ? { ...s.target } : null }))
  const pageAt = (path: string) => pages.find((p) => !p.view && norm(p.path) === norm(path)) ?? pages.find((p) => norm(p.path) === norm(path))
  // Tabs share an address (Parents: My Kids, Jobs, Safety on /parent/home): something on any of them counts as on the page.
  const onOne = (p: ScannedPage, text: string) => p.elements.some((e) => key(e.text) === key(text) || key(e.text).includes(key(text))) || key(p.text).includes(key(text))
  const onPage = (p: ScannedPage | undefined, text: string) => !p || !text || pages.filter((x) => norm(x.path) === norm(p.path)).some((x) => onOne(x, text))

  // ---- does it look nice? ----
  const before = steps.length
  steps = steps.filter((s) => (s.title?.trim() || s.text?.trim()) && !(s.target?.text && RISKY.test(s.target.text) && s.action === 'next'))
  if (steps.length < before) fix('Removed empty steps and steps pointing at risky buttons (like Log out)')
  for (const s of steps) {
    const t0 = s.title, x0 = s.text
    s.title = (s.title || '').replace(/\s+/g, ' ').trim()
    s.text = (s.text || '').replace(/\s+/g, ' ').trim()
    // Raw page addresses or code in the words ("/junior/home", "undefined") read as broken.
    s.text = s.text.replace(/(^|\s)(\/[a-z][\w-]*(?:\/[\w:-]+)*)/gi, (_m, sp, p) => (key(s.text).includes(key(labelOf(p))) ? '' : `${sp}${labelOf(p)}`)).replace(/\s+([.,!?])/g, '$1').replace(/\b(undefined|null|NaN|\[object Object\])\b/g, '').replace(/\s+/g, ' ').trim()
    s.title = s.title.replace(/\b(undefined|null|NaN)\b/g, '').trim() || (s.target?.text ? cap(clean(s.target.text)) : labelOf(s.path))
    if (s.title.length > 48) s.title = s.title.slice(0, s.title.lastIndexOf(' ', 46)).replace(/[,:;]$/, '')
    if (s.text.length > 260) { const cut = s.text.slice(0, 260); const end = Math.max(cut.lastIndexOf('. '), cut.lastIndexOf('! '), cut.lastIndexOf('? ')); s.text = end > 60 ? cut.slice(0, end + 1) : cut.slice(0, cut.lastIndexOf(' ')) + '…' }
    s.title = cap(s.title)
    if (s.text) { s.text = cap(s.text); if (!/[.!?…]$/.test(s.text)) s.text += '.' }
    if (s.title !== t0 || s.text !== x0) fix('Tidied the wording so every step reads cleanly')
  }
  // The same step twice in a row.
  const n1 = steps.length
  steps = steps.filter((s, i) => i === 0 || key(s.title + s.text) !== key(steps[i - 1].title + steps[i - 1].text))
  if (steps.length < n1) fix('Removed a step that said the same thing twice')

  // ---- does it start and finish properly? ----
  if (!steps.length || steps[0].target || steps[0].action !== 'next') { steps.unshift({ id: 'w' + Math.random().toString(36).slice(2, 8), path: steps[0]?.path ?? '', target: null, action: 'next', title: 'Welcome!', text: 'Here’s a quick tour so you know where everything is.' }); fix('Added a welcome at the start') }
  if (!isFinish(steps[steps.length - 1])) { steps.push({ id: 'f' + Math.random().toString(36).slice(2, 8), path: '', target: null, action: 'next', title: 'You’re all set!', text: 'That’s the tour. Come back to it any time.' }); fix('Added a friendly finish at the end') }

  // ---- does it move smoothly? A "tap to go to the next page" step must lead somewhere. ----
  const n2 = steps.length
  steps = steps.filter((s, i) => {
    if (s.action !== 'click') return true
    const next = steps[i + 1]
    return !!next && !isFinish(next) && next.action !== 'click'
  })
  if (steps.length < n2) fix('Removed a “tap here to go on” step that led nowhere (the tour got cut there)')
  // Coming back to a page it already left feels jumpy.
  const order: string[] = []
  for (const s of steps) { if (!s.path) continue; const p = norm(s.path); if (order[order.length - 1] !== p) order.push(p) }
  const back = order.find((p, i) => order.indexOf(p) < i)
  if (back) issues.push(`It goes back to ${labelOf(back)} after leaving it. Move those steps together.`)

  // ---- things per page, as the owner asked ----
  // Counted per page part: tabs on one address (Parents: My Kids, Jobs, Safety on /parent/home) each get their own.
  const byPath = new Map<string, number[]>()
  let part = 0
  steps.forEach((s, i) => { if (!isPointOut(s)) { part++; return } const k = norm(s.path) + '#' + part; byPath.set(k, [...(byPath.get(k) ?? []), i]) })
  const drop = new Set<number>()
  for (const [, idx] of byPath) if (idx.length > settings.perPage) idx.slice(settings.perPage).forEach((i) => drop.add(i))
  if (drop.size) { steps = steps.filter((_, i) => !drop.has(i)); fix(settings.perPage ? `Kept it to ${settings.perPage} thing${settings.perPage === 1 ? '' : 's'} per page, as you asked` : 'Took out the extra things on each page, as you asked') }

  // ---- is it showing the main thing on each page, and do the words match it? ----
  const used = new Set(steps.filter((s) => s.target?.text).map((s) => key(s.target!.text!)))
  for (const path of [...new Set(steps.filter(isPointOut).map((s) => norm(s.path)))]) {
    const page = pageAt(path)
    if (!page?.elements.length) continue
    const mine = steps.filter((s) => isPointOut(s) && norm(s.path) === path)
    const best = [...page.elements].filter((e) => mainScore(e) >= 0 && !used.has(key(e.text))).sort((a, b) => mainScore(b) - mainScore(a))[0]
    for (const s of mine) {
      if (onPage(page, s.target!.text ?? '')) continue
      // It points at something that isn't on the page: point at the main thing instead.
      if (best) {
        const name = clean(best.text)
        s.target = { selector: best.selector || undefined, text: name, tag: best.tag === 'link' ? 'a' : best.tag === 'heading' ? undefined : best.tag }
        s.title = cap(name); s.text = sentence(fromVerb(name) || `Tap ${name} when you’re ready to use it`)
        used.add(key(name))
        fix(`On ${labelOf(path)}, it pointed at something that isn’t on the page, so it points at “${name}” now`)
      } else issues.push(`On ${labelOf(path)}, a step points at something that isn’t on the page.`)
    }
    // The page's main button (like "Post a Job") should be the first thing shown, not a minor one.
    const now = steps.filter((s) => isPointOut(s) && norm(s.path) === path)
    const top = [...page.elements].filter((e) => mainScore(e) >= 4).sort((a, b) => mainScore(b) - mainScore(a))[0]
    if (top && now.length) {
      const name = clean(top.text)
      let main = now.find((s) => key(s.target?.text ?? '') === key(name))
      if (!main) {
        main = now[now.length - 1]
        main.target = { selector: top.selector || undefined, text: name, tag: top.tag === 'link' ? 'a' : top.tag }
        main.title = cap(name); main.text = sentence(fromVerb(name) || `Tap ${name} to get started`)
        used.add(key(name))
      }
      if (main !== now[0]) { steps = steps.filter((s) => s !== main); steps.splice(steps.indexOf(now[0]), 0, main) }
      if (main !== now[0] || main.text === sentence(fromVerb(name) || `Tap ${name} to get started`)) fix(`On ${labelOf(path)}, it now shows the main thing first: “${name}”`)
    }
  }
  // Words that don't match what's highlighted confuse people.
  for (const s of steps) {
    if (!isPointOut(s) || !s.target?.text) continue
    const tw = words(s.target.text)
    if (!tw.length) continue
    const said = new Set(words(s.title + ' ' + s.text))
    if (tw.some((w) => said.has(w))) continue
    const name = clean(s.target.text)
    s.title = cap(name)
    // The words were about something else too: say what this one is.
    if (!tw.some((w) => words(s.text).includes(w))) s.text = s.target.tag === 'tab' ? `Tap ${name} to see this part.` : sentence(fromVerb(name) || `Tap ${name} when you’re ready to use it`)
    fix('Made steps match the button they point at')
  }
  // Words that say nothing ("Tap X when you’re ready to use it", "This is your X page"): say what it's for.
  // A point-out step that still says nothing is taken out, since it doesn't help anyone.
  const VAGUE = /when you’re ready to use it|to get started\.$|^This is your .{1,30} page\.$|to see this part\.$/
  const n3 = steps.length
  steps = steps.filter((s) => {
    if (!VAGUE.test(s.text)) return true
    const better = fromVerb(s.target?.text || s.title)
    if (better && !VAGUE.test(sentence(better))) { s.text = sentence(better.startsWith('Tap here') || s.target ? better : better.replace('Tap here to', 'Here you can')); fix('Made vague steps say what each thing is for'); return true }
    return !isPointOut(s) || s.target?.tag === 'tab'
  })
  if (steps.length < n3) fix('Took out steps that didn’t say anything useful')

  // ---- length, as the owner asked ----
  const est = () => steps.length * SECONDS_PER_STEP
  if (est() > settings.seconds * 1.25) {
    // Shorter: take out extra things on the busiest pages first, keeping one per page.
    for (;;) {
      if (est() <= settings.seconds * 1.1) break
      const counts = new Map<string, number[]>()
      let seg = 0
      steps.forEach((s, i) => { if (!isPointOut(s)) { seg++; return } const k = norm(s.path) + '#' + seg; counts.set(k, [...(counts.get(k) ?? []), i]) })
      const busiest = [...counts.values()].filter((x) => x.length > 1).sort((a, b) => b.length - a.length)[0]
      if (!busiest) break
      steps.splice(busiest[busiest.length - 1], 1)
      fix('Made it shorter to fit the time you picked')
    }
    if (est() > settings.seconds * 1.25) issues.push(`It takes about ${fmt(est())}, longer than the ${fmt(settings.seconds)} you picked. Untick a page or two.`)
  }

  // ---- every page the owner picked ----
  const visited = new Set(steps.map((s) => norm(s.path)))
  const missing = settings.paths.map((p) => norm(p.split('#')[0])).filter((p, i, a) => !p.includes(':') && a.indexOf(p) === i && !visited.has(p))
  if (missing.length) issues.push(`It doesn’t visit ${missing.slice(0, 4).map(labelOf).join(', ')}${missing.length > 4 ? ` and ${missing.length - 4} more` : ''}${est() >= settings.seconds * 0.9 ? ' (there wasn’t time in the length you picked)' : ''}.`)

  const score = Math.max(0, Math.min(100, 100 - issues.length * 12 - Math.max(0, fixes.length - 3) * 2))
  return { steps, score, fixes, issues }
}

const fmt = (s: number) => (s < 60 ? `${s} sec` : s % 60 ? `${Math.floor(s / 60)} min ${s % 60} sec` : `${s / 60} min`)
export const tourSig = (steps: Step[]) => sigOf(JSON.stringify(steps.map((s) => [s.path, s.title, s.text, s.target?.text ?? '', s.action])))

/** What gets saved and shown to the owner for one tutorial. */
export function reportOf(r: TourCheck, settings: TourSettings): TourReport {
  return { verdict: r.issues.length ? 'unsure' : r.fixes.length ? 'fixed' : 'good', notes: r.fixes, issues: r.issues, by: 'code', at: new Date().toISOString(), sig: tourSig(r.steps), score: r.score, settings }
}
