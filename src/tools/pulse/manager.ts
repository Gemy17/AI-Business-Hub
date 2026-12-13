import { contrast, textOn } from '@/lib/theme'
import { ICONS, pickIcon } from './icons'
import { newId, urlFor, type Choice, type PulseConfig, type PulseStats, type PulseStyle } from './api'

/*
 * Visitor Pulse's Refining AI manager. It only knows about Visitor Pulse. Before the pop-up is saved it checks
 * the greeting, question, choices, messages, timing and design, and fixes what it can by itself. On the
 * dashboard it reads the results and suggests changes (e.g. a choice to add from what people typed in Other).
 *
 * All built-in checks: no AI, zero credits.
 */

const clip = (s: string, max: number) => {
  if (s.length <= max) return s
  const cut = s.slice(0, max)
  const end = Math.max(cut.lastIndexOf('. '), cut.lastIndexOf('! '), cut.lastIndexOf('? '))
  return end > max * 0.5 ? cut.slice(0, end + 1) : cut.replace(/\s+\S*$/, '') + '.'
}
const tidy = (s: string) => s.replace(/\s+/g, ' ').replace(/\s+([,.!?])/g, '$1').trim()
const cap = (s: string) => (s ? s.charAt(0).toUpperCase() + s.slice(1) : s)
const endWith = (s: string, p: string) => (!s || /[.!?…]$/.test(s) ? s : s + p)
const norm = (s: string) => s.toLowerCase().replace(/[^a-z0-9 ]/g, '').replace(/\s+/g, ' ').trim()

export interface ManagerCtx {
  siteUrl: string
  /** Words that should keep their capitals (business name, user types). */
  names: string[]
}

/** Makes a choice label short, clear and button-like. */
export function tidyLabel(label: string, names: string[]) {
  let l = tidy(label).replace(/^(click|tap) (here )?(to |for )?/i, '').replace(/^(please|i want to|i'?d like to|i am looking to)\s+/i, '').replace(/[.!?:;,]+$/, '')
  // Sentence case, but keep names and short all-caps words (FAQ, NDIS).
  const keep = new Map(names.filter((n) => !/\s/.test(n.trim())).map((w) => [w.toLowerCase().replace(/[^a-z]/g, ''), w.replace(/[^A-Za-z]/g, '')] as const))
  l = l.split(' ').map((w, i) => {
    const k = w.toLowerCase().replace(/[^a-z]/g, '')
    if (keep.has(k) && keep.get(k)) return w.replace(/[A-Za-z]+/, keep.get(k)!)
    if (/^[A-Z0-9]{2,5}$/.test(w)) return w
    return i === 0 ? cap(w.toLowerCase()) : w.toLowerCase()
  }).join(' ')
  l = l.replace(/^i(’|')m\b/i, 'I’m').replace(/\bi(’|')m\b/g, 'I’m')
  const w = l.split(' ')
  if (w.length > 5) l = w.slice(0, 5).join(' ')
  return l.slice(0, 32).trim()
}

export interface Checked<T> { value: T; fixed: string[] }

export function checkConfig(c: PulseConfig, ctx: ManagerCtx): Checked<PulseConfig> {
  const fixed: string[] = []
  const note = (s: string) => { if (!fixed.includes(s)) fixed.push(s) }
  const out: PulseConfig = { ...c, when: { ...c.when }, choices: c.choices.map((x) => ({ ...x })) }

  // The line under the heading: short and friendly.
  let g = tidy(out.greeting)
  if (!g) { g = 'Choose what brings you here and we’ll take you to the right place.'; note('Added a friendly line under the heading') }
  if (g.length > 110) { g = clip(g, 110); note('Made the line under the heading shorter') }
  g = endWith(cap(g), '.')
  if (g !== out.greeting) out.greeting = g

  // Heading: one short question that fits on a line or two.
  let q = tidy(out.question)
  if (!q) { q = 'How can we help you today?'; note('Added the heading') }
  q = q.replace(/[.!]+$/, '')
  if (q.length > 60) { q = clip(q, 60).replace(/[.!]+$/, ''); note('Made the heading shorter so it fits nicely') }
  q = cap(q)
  if (!q.endsWith('?')) { q += '?'; note('Made the question end with a question mark') }
  out.question = q

  // Choices: short button words, no repeats, no extra "Other" (it's built in), 2 to 5 of them.
  const seen: string[] = []
  const choices: Choice[] = []
  for (const ch of out.choices) {
    const label = tidyLabel(ch.label, ctx.names)
    if (!label) { note('Removed an empty choice'); continue }
    if (label !== tidy(ch.label)) note('Tidied the choice wording')
    const n = norm(label)
    if (/^(other|something else|others?)$/.test(n)) { out.other = true; note('Used the built-in “Other” instead of a second one'); continue }
    if (seen.some((s) => s === n || (s.length > 5 && n.length > 5 && (s.includes(n) || n.includes(s))))) { note('Removed a choice that repeated another one'); continue }
    seen.push(n)
    const x: Choice = { ...ch, id: ch.id || newId(), label, sub: tidy(ch.sub ?? '').replace(/[.!]+$/, ''), icon: ch.icon ?? '' }
    // Every choice gets an icon and a short line under it, like a well-designed menu.
    if (!x.icon || !ICONS[x.icon]) { x.icon = pickIcon(label); note('Gave each choice a matching icon') }
    if (x.sub.length > 44) { x.sub = x.sub.slice(0, 44).replace(/\s+\S*$/, ''); note('Made the small line under a choice shorter') }
    if (x.sub && norm(x.sub) === norm(label)) { x.sub = ''; note('Removed a line that just repeated the choice') }
    x.sub = cap(x.sub)
    // Links: full addresses on the business's site.
    if (x.url) {
      const full = /^https?:/i.test(x.url) ? x.url : urlFor(ctx.siteUrl, x.url)
      if (full !== x.url) { x.url = full; note('Fixed a page link') }
    }
    if (x.action === 'go' && !x.url) { x.action = 'say'; note('A choice had no page to go to, so it now explains instead') }
    // Messages: short, friendly, full sentences.
    let m = tidy(x.message)
    if (x.action === 'say' && !m) {
      m = x.url ? `Great! Tap below to see everything about ${label.toLowerCase()}.` : `Thanks! We can help with that. Have a look around, or get in touch any time.`
      note('Wrote a short reply for a choice that had none')
    }
    if (m.length > 220) { m = clip(m, 220); note('Made a reply shorter') }
    m = endWith(cap(m), '.')
    if (m && /\b(click here|kindly|utilise|leverage)\b/i.test(m)) { m = m.replace(/\bclick here\b/gi, 'tap below').replace(/\bkindly\b/gi, 'please').replace(/\butilise\b/gi, 'use').replace(/\bleverage\b/gi, 'use'); note('Made a reply sound more natural') }
    x.message = m
    // A reply with a link gets one clear button that shows them where to go.
    if (x.action === 'say' && x.url) {
      let b = tidy(x.button ?? '').replace(/[.!]+$/, '')
      if (!b) { b = /sign|join|register|welcome|login|start/i.test(x.url) ? 'Sign up' : 'Take a look'; note('Added a button that shows them where to go') }
      x.button = cap(clip(b, 20))
    } else delete x.button
    // Follow-up questions: at most 3, each a short question with 2 to 6 answers to tap (or a typed answer).
    if (x.questions?.length) {
      const qs = x.questions.map((q) => {
        let label = cap(clip(tidy(q.label), 80))
        if (label && !/[?]$/.test(label)) label = label.replace(/[.!:]+$/, '') + '?'
        const options = [...new Set((q.options ?? []).map((o) => clip(tidy(o), 30)).filter(Boolean))]
        const kind: 'pick' | 'text' = q.kind === 'pick' && options.length >= 2 ? 'pick' : 'text'
        if (q.kind === 'pick' && kind === 'text') note('A question had fewer than 2 answers to pick, so people can type their answer instead')
        if (options.length > 6) note('Kept 6 answers on a question (more is hard to pick from)')
        return { ...q, id: q.id || newId(), label, kind, options: kind === 'pick' ? options.slice(0, 6) : [] }
      }).filter((q) => q.label)
      if (qs.length > 3) note('Kept 3 follow-up questions on a choice (more and people give up)')
      x.questions = qs.slice(0, 3)
    }
    choices.push(x)
  }
  if (choices.length > 6) { choices.length = 6; note('Kept the 6 most important choices (more is too many to read)') }
  if (choices.length < 2) {
    if (!choices.some((x) => norm(x.label) === 'just looking')) choices.push({ id: newId(), label: 'Just looking', sub: 'Have a look around', icon: 'look', action: 'say', url: '', message: 'No worries, have a look around! If you need anything, we’re here to help.' })
    note('Added a “Just looking” choice so people always have something to pick')
  }
  out.choices = choices

  // Other and thanks.
  let op = tidy(out.other_prompt) || 'What are you looking for?'
  op = endWith(cap(clip(op, 80)), '?')
  out.other_prompt = op
  out.other_note = endWith(cap(clip(tidy(out.other_note ?? '') || 'Not sure? Tell us what you’re looking for.', 110)), '.')
  out.other_label = tidy(out.other_label ?? '').replace(/[.!]+$/, '').slice(0, 30) || 'Something else'
  let t = tidy(out.thanks)
  if (!t) { t = 'Thanks for your answer!'; note('Added a thank-you message') }
  if (t.length > 90) { t = clip(t, 90); note('Made the thank-you shorter') }
  out.thanks = endWith(cap(t), '!')

  // Timing: give people a moment to see the page first, but not so long they leave.
  const d = Number(out.when.delay) || 0
  if (d < 2) { out.when.delay = 2; note('Waits 2 seconds so people see your page first') }
  if (d > 30) { out.when.delay = 20; note('Shows after 20 seconds, as many visitors leave sooner') }
  if (out.when.pages === 'list' && !out.when.paths.length) { out.when.pages = 'all'; note('No pages were picked, so it shows on every page') }

  return { value: out, fixed }
}

// ---------- design ----------

const hex = (h: string) => { const m = /^#([\da-f]{6})$/i.exec(h); return m ? [0, 2, 4].map((i) => parseInt(m[1]!.slice(i, i + 2), 16)) : null }
const toHex = (c: number[]) => '#' + c.map((v) => Math.max(0, Math.min(255, Math.round(v))).toString(16).padStart(2, '0')).join('')
const mix = (a: string, b: string, t: number) => { const x = hex(a), y = hex(b); return x && y ? toHex(x.map((v, i) => v + (y[i]! - v) * t)) : a }

const sat = (h: string) => { const c = hex(h); if (!c) return 0; const mx = Math.max(...c), mn = Math.min(...c); return mx === 0 ? 0 : (mx - mn) / mx }
const lightness = (h: string) => { const c = hex(h); return c ? (Math.max(...c) + Math.min(...c)) / 510 : 1 }
/** Fonts made for logos and posters: lovely in a logo, hard to read as a heading. */
const LOUD = /\b(luckiest guy|bangers|lobster|pacifico|bungee|creepster|press start|fredericka|monoton|shrikhand|chewy|caveat brush|permanent marker|rubik (mono|glitch|wet)|black ops|special elements|frijole|titan one|bowlby)\b/i

export function checkStyle(s: PulseStyle): Checked<PulseStyle> {
  const fixed: string[] = []
  const out = { ...s, position: 'center' as const }
  // A clean window: a white or very light, calm background, never a loud brand colour.
  if (sat(out.bg) > 0.18 || lightness(out.bg) < 0.9) { out.bg = '#FFFFFF'; fixed.push('Made the window white so it looks clean') }
  // Text: a calm dark colour (a hint of the brand is fine, a bright colour isn't).
  if (sat(out.ink) > 0.5 && lightness(out.ink) > 0.25) { out.ink = mix(out.ink, '#000000', 0.75); fixed.push('Made the text a calm dark colour') }
  if (contrast(out.bg, out.ink) < 7) { out.ink = contrast(out.bg, '#14181F') >= 7 ? '#14181F' : textOn(out.bg); fixed.push('Made the text easier to read') }
  // The brand colour stays exactly the website's (never darkened or changed): it's used for icons, links and the button.
  // Keep the website's own button text colour; only change it if it's truly unreadable.
  if (contrast(out.accent, out.accent_ink) < 2) { out.accent_ink = textOn(out.accent); fixed.push('Made the button text easier to read') }
  if (contrast(out.bg, out.muted) < 4.5) { out.muted = mix(out.ink, out.bg, 0.3); fixed.push('Made the small text easier to read') }
  if (out.head_font && LOUD.test(out.head_font)) { out.head_font = out.font; fixed.push('Used your text font for headings, as your logo font is hard to read in sentences') }
  if (out.radius > 20) { out.radius = 20; fixed.push('Softened the corners a little') }
  return { value: out, fixed: [...new Set(fixed)] }
}

/** Runs both checks until nothing changes (at most 3 rounds). */
export function refine(c: PulseConfig, s: PulseStyle, ctx: ManagerCtx) {
  let config = c, style = s
  const fixed: string[] = []
  for (let i = 0; i < 3; i++) {
    const a = checkConfig(config, ctx), b = checkStyle(style)
    config = a.value; style = b.value
    const n = [...a.fixed, ...b.fixed].filter((x) => !fixed.includes(x))
    if (!n.length) break
    fixed.push(...n)
  }
  return { config, style, fixed }
}

// ---------- results ----------

export interface Insight {
  id: string
  text: string
  /** A one-click change the owner can make. */
  apply?: { label: string; change: (c: PulseConfig) => PulseConfig }
}

const STOP = new Set('a an the and or but to of for in on at by with from is are am was be been i im i’m me my we our you your it its this that these those there here what how can do does just want looking look need find get some any about more info information please thanks thank hi hello have has had will would could should like know there their them they any anything something stuff thing things where when who why which'.split(' '))

/** Groups what people typed in "Other" by their main words. */
export function groupOthers(others: { text: string }[]) {
  const counts: Record<string, { word: string; n: number; examples: string[] }> = {}
  for (const o of others) {
    const ws = new Set(o.text.toLowerCase().replace(/[^a-z0-9\s]/g, ' ').split(/\s+/).filter((w) => w.length > 2 && !STOP.has(w)).map((w) => w.replace(/(ies)$/, 'y').replace(/(?<!s)s$/, '')))
    for (const w of ws) {
      counts[w] ??= { word: w, n: 0, examples: [] }
      counts[w].n++
      if (counts[w].examples.length < 3) counts[w].examples.push(o.text)
    }
  }
  return Object.values(counts).sort((a, b) => b.n - a.n)
}

export function insights(stats: PulseStats, config: PulseConfig): Insight[] {
  const out: Insight[] = []
  const total = stats.answered
  if (!total) return out
  const top = stats.choices[0]
  if (top && total >= 5) out.push({ id: 'top', text: `Most visitors (${Math.round((top.count / total) * 100)}%) come for “${top.label}”. Make sure it’s easy to find on your home page.` })

  const groups = groupOthers(stats.others).filter((g) => g.n >= 3 && g.n / total >= 0.08)
  for (const g of groups.slice(0, 2)) {
    const label = cap(g.word)
    if (config.choices.some((c) => norm(c.label).split(' ').some((w) => w.replace(/s$/, '') === g.word))) continue
    out.push({
      id: 'other-' + g.word,
      text: `${g.n} people typed something about “${g.word}” in Other (e.g. “${g.examples[0]}”). It could be its own choice.`,
      apply: config.choices.length < 6 ? { label: `Add “${label}”`, change: (c) => ({ ...c, choices: [...c.choices, { id: newId(), label, sub: '', icon: pickIcon(label), action: 'say', url: '', message: '' }] }) } : undefined,
    })
  }

  if (total >= 40) {
    for (const ch of config.choices) {
      const n = stats.choices.find((x) => x.id === ch.id)?.count ?? 0
      if (n / total < 0.03 && config.choices.length > 2) {
        out.push({ id: 'low-' + ch.id, text: `Hardly anyone picks “${ch.label}” (${n} of ${total}). Taking it off makes the pop-up quicker to read.`, apply: { label: 'Take it off', change: (c) => ({ ...c, choices: c.choices.filter((x) => x.id !== ch.id) }) } })
      }
    }
  }

  if (stats.shown >= 50) {
    const rate = total / stats.shown
    if (rate < 0.15) out.push({
      id: 'rate',
      text: `Only ${Math.round(rate * 100)}% of people who see the pop-up answer it. Showing it a few seconds later often helps.`,
      apply: config.when.delay < 10 ? { label: 'Show it after 10 seconds', change: (c) => ({ ...c, when: { ...c.when, delay: 10 } }) } : undefined,
    })
  }
  return out
}
