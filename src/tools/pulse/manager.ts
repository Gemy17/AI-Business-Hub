import { contrast, textOn } from '@/lib/theme'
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
  const keep = new Set(names.flatMap((n) => n.split(/\s+/)).map((w) => w.toLowerCase()))
  l = l.split(' ').map((w, i) => {
    if (/^[A-Z0-9]{2,5}$/.test(w) || keep.has(w.toLowerCase().replace(/[^a-z]/g, ''))) return w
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

  // Greeting: short and friendly.
  let g = tidy(out.greeting)
  if (!g) { g = 'Hi there, I’m here to help.'; note('Added a friendly greeting') }
  if (g.length > 60) { g = clip(g, 60); note('Made the greeting shorter') }
  g = endWith(cap(g), '.')
  if (g !== out.greeting) out.greeting = g

  // Question: one short question.
  let q = tidy(out.question)
  if (!q) { q = 'What are you looking for today?'; note('Added the question') }
  q = q.replace(/[.!]+$/, '')
  if (q.length > 80) { q = clip(q, 80).replace(/[.!]+$/, ''); note('Made the question shorter') }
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
    const x: Choice = { ...ch, id: ch.id || newId(), label }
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
    choices.push(x)
  }
  if (choices.length > 5) { choices.length = 5; note('Kept the 5 most important choices (more is too many to read)') }
  if (choices.length < 2) {
    if (!choices.some((x) => norm(x.label) === 'just looking')) choices.push({ id: newId(), label: 'Just looking', action: 'say', url: '', message: 'No worries, have a look around! If you need anything, we’re here to help.' })
    note('Added a “Just looking” choice so people always have something to pick')
  }
  out.choices = choices

  // Other and thanks.
  let op = tidy(out.other_prompt) || 'What are you looking for?'
  op = endWith(cap(clip(op, 80)), '?')
  out.other_prompt = op
  let t = tidy(out.thanks)
  if (!t) { t = 'Thanks for letting us know!'; note('Added a thank-you message') }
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

export function checkStyle(s: PulseStyle): Checked<PulseStyle> {
  const fixed: string[] = []
  const out = { ...s }
  if (contrast(out.bg, out.ink) < 4.5) { out.ink = textOn(out.bg); fixed.push('Made the text easier to read') }
  if (contrast(out.accent, out.accent_ink) < 4.5) { out.accent_ink = textOn(out.accent); fixed.push('Made the greeting easier to read on your colour') }
  if (contrast(out.button, out.button_ink) < 4.5) { out.button_ink = textOn(out.button); fixed.push('Made the choice buttons easier to read') }
  if (contrast(out.button, out.bg) < 1.06) { out.button = mix(out.bg, out.ink, 0.06); out.button_ink = textOn(out.button); fixed.push('Made the choice buttons stand out from the card') }
  if (contrast(out.bg, out.muted) < 3) { out.muted = mix(out.ink, out.bg, 0.35); fixed.push('Made the small text easier to read') }
  if (out.radius > 24) { out.radius = 24; fixed.push('Softened the corners a little') }
  return { value: out, fixed }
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
      apply: config.choices.length < 5 ? { label: `Add “${label}”`, change: (c) => ({ ...c, choices: [...c.choices, { id: newId(), label, action: 'say', url: '', message: '' }] }) } : undefined,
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
