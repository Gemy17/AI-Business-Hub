import { sigOf, type Review } from '@/lib/managers'

/*
 * The Support AI manager (Refining AI for Support AI). It only knows Support AI's job: a Q&A list of questions
 * real customers would ask about THIS business, with answers that are true to the business's own website and
 * documents, written in the tone the owner picked.
 *
 * check() is the free part: plain code, no AI, no credits. It fixes what it safely can (a missing "?", leftover
 * formatting, an answer too long for the tone, a repeated question) and marks the rest "unsure". Only the unsure
 * ones are sent to the AI (see refine() in ./managerRun.ts), in one small batch.
 */

export type Tone = 'simple' | 'friendly' | 'detailed'
export interface QA { id: string; question: string; answer: string; status: string }
export interface Passage { text: string; words: Set<string>; title: string }
/** What the manager wants the tool to do with one Q&A. */
export interface Check {
  id: string
  verdict: Review['verdict']
  question: string
  answer: string
  notes: string[]
  /** Why it's unsure, for the AI (only when verdict is 'unsure'). */
  concerns: string[]
}

// Same word rules as Support AI's own matching, so "jobs" and "job", "posting" and "post" count as one word.
const STOP = new Set('a an and are as at be can do does for from how i if in is it me my of on or the to what when where which who why will with you your this that there their they them our we us get got has have had not no yes all any some just so than then too very also into out up about would could should was were been being its it’s im i’m see find tap page where there'.split(' '))
export const words = (s: string) => s.toLowerCase().replace(/[’']/g, '').replace(/[^a-z0-9$ ]/g, ' ').split(/\s+/).filter((w) => w.length > 2 && !STOP.has(w)).map((w) => w.replace(/(ing|ed|es|s)$/, ''))
const QWORD = /^(how|what|when|where|why|who|which|can|could|do|does|did|is|are|should|will|would|am|may|has|have)\b/i
const CAP: Record<Tone, { chars: number; sent: number }> = { simple: { chars: 170, sent: 2 }, friendly: { chars: 360, sent: 4 }, detailed: { chars: 900, sent: 12 } }
const SENT = /(?<!(?:^|\s)\d{1,2}[.)])(?<=[.!?])\s+/

/** Splits the business's knowledge into small passages (paragraphs and list lines) to check answers against. */
export function passages(docs: { title: string; content: string }[]): Passage[] {
  const out: Passage[] = []
  for (const d of docs) {
    const chunks = String(d.content ?? '').replace(/\r/g, '').split(/\n\s*\n|\n(?=#{1,4}\s|\*\*Q:|Q:)/)
    for (const c of chunks) {
      const text = c.replace(/\*\*/g, '').replace(/^#+\s*/gm, '').replace(/[ \t]+/g, ' ').trim()
      if (text.length < 15) continue
      // Long sections are cut into pieces of a few lines, so one sentence is matched against what's near it.
      const lines = text.split('\n')
      for (let i = 0; i < lines.length; i += 6) {
        const t = lines.slice(Math.max(0, i - 1), i + 7).join('\n')
        out.push({ text: t, words: new Set(words(t)), title: d.title })
      }
    }
  }
  return out
}

/** How much of `ws` one passage covers, at best (0 to 1), and which passage that is. */
function support(ws: string[], ps: Passage[]) {
  const uniq = [...new Set(ws)]
  if (!uniq.length) return { score: 1, at: -1 }
  let best = 0, at = -1
  ps.forEach((p, i) => {
    let hit = 0
    for (const w of uniq) if (p.words.has(w)) hit++
    const s = hit / uniq.length
    if (s > best) { best = s; at = i }
  })
  return { score: best, at }
}

/** The passages that best match a Q&A, for the AI to check it against. */
export function bestPassages(q: string, a: string, ps: Passage[], n = 3) {
  const ws = new Set([...words(q), ...words(q), ...words(a)])
  return ps
    .map((p) => { let s = 0; for (const w of ws) if (p.words.has(w)) s++; return { p, s } })
    .filter((x) => x.s > 0)
    .sort((x, y) => y.s - x.s)
    .slice(0, n)
    .map((x) => x.p.text.slice(0, 900))
}

const tidyAnswer = (a: string) => a
  .replace(/\*\*|__|`/g, '')
  .replace(/^#+\s*/gm, '')
  .replace(/^\s*(a|answer)\s*[:.-]\s*/i, '')
  .replace(/\|/g, ' ')
  .replace(/[ \t]+/g, ' ')
  .replace(/\s+([.,!?])/g, '$1')
  .trim()
const tidyQuestion = (q: string) => q.replace(/\*\*|__|`/g, '').replace(/^\s*(q|question)\s*[:.-]\s*/i, '').replace(/^#+\s*/, '').replace(/\s+/g, ' ').replace(/\s+\?/, '?').trim()
const capFirst = (s: string) => s.charAt(0).toUpperCase() + s.slice(1)

/** Cuts an answer down to the tone's size at a full sentence (never mid-sentence). '' if it can't be done well. */
function fitTone(a: string, tone: Tone) {
  const cap = CAP[tone]
  const sents = a.replace(/\n+/g, ' ').split(SENT).map((s) => s.trim()).filter(Boolean)
  const out: string[] = []
  for (const s of sents) {
    if (out.length >= cap.sent) break
    if ([...out, s].join(' ').length > cap.chars) break
    out.push(s)
  }
  const text = out.join(' ').replace(/:$/, '.')
  return text.length >= 25 ? text : ''
}

const PRICE_Q = /\b(how much|cost|costs|price|prices|pay|pays|paid|charge|rate|rates|earn|fee)\b/i
// The business's info says prices aren't fixed: they're suggested, or someone else sets them.
const FLEXIBLE = /suggested|starting price|set the (final )?(pay|price)|set by the|depends on the job|prices? (can )?var(y|ies)|negotiable/i
const HEDGED = /depend|set by|usually|from about|starts? (at|from)|around|between|\$\d+(\.\d+)? to \$\d+/i
/** Who sets the price, from the info ("Posters set the final pay" -> "Poster"). */
function priceSetter(knowledge: string) {
  const m = /\b([A-Z][a-z]{2,20}?)s? (?:set|sets|choose|chooses|decide|decides) the (?:final )?(?:pay|price|rate)/.exec(knowledge) ?? /set by the ([A-Z][a-z]{2,20})/.exec(knowledge)
  // "You set the price" or "We set the rates" isn't someone to name ("set by the You").
  return m && !/^(you|we|they|i|it|he|she|our|your|their|this|that|the|who)$/i.test(m[1]!) ? m[1]! : ''
}
/**
 * A price answer that states one fixed amount, when the info says prices aren't fixed, misleads customers
 * (they won't actually pay exactly that). It becomes: "It depends on the job and is set by the Poster. It's usually
 * $15 to $30 an hour." with the range from the info, or "It usually starts from about $15 for 45 mins." when the
 * info only gives a starting price. Never a made-up range.
 */
export function priceFix(q: string, a: string, raw: string) {
  if (!PRICE_Q.test(q) || !/\$\d/.test(a) || HEDGED.test(a) || !FLEXIBLE.test(raw)) return ''
  const setter = priceSetter(raw)
  const lead = setter ? `It depends on the job and is set by the ${setter}.` : 'It depends on the job.'
  // The thing being asked about ("tech help"), to find its line in the info.
  const subject = q.replace(/^(as an? \w+, )?/i, '').replace(/^(how much|what)\s+(is|are|does|do|for)?\s*(it|the|a|an)?\s*(cost|price|pay)?\s*(for|of)?\s*/i, '').replace(/\b(cost|costs|pay|pays|charge)\b.*$/i, '').replace(/[?.]+$/, '').trim().toLowerCase()
  const lines = raw.split(/\n|(?<=\.)\s+/).filter((l) => subject && l.toLowerCase().includes(subject))
  const range = lines.map((l) => /\$(\d+(?:\.\d+)?) to \$(\d+(?:\.\d+)?)([^.,;(]{0,20})/.exec(l)).find(Boolean)
  if (range) return `${lead} It's usually $${range[1]} to $${range[2]}${range[3].trimEnd()}.`
  const amt = /\$\d+(?:\.\d+)?(?:\s*(?:for \d+ ?(?:mins?|minutes|hours?|hrs?)|per hour|an hour|per job|each))?/i.exec(a)
  return amt ? `${lead} It usually starts from about ${amt[0]}.` : ''
}

/**
 * Checks every Q&A that's waiting for the owner. `all` is the whole list (approved ones too), so repeats of
 * approved questions are caught. Returns what to do with each one.
 */
export function check(items: QA[], all: QA[], ps: Passage[], o: { tone: Tone; businessName: string; userTypes?: string[] }): Check[] {
  // The business's own name is in lots of questions, so it doesn't make two questions the same ("Junior Jobs").
  // Its user types do ("as a Junior" vs "as a Parent"), so those words are kept.
  const typeWords = new Set((o.userTypes ?? []).flatMap((t) => words(t)))
  const ignore = new Set(words(o.businessName).filter((w) => !typeWords.has(w)))
  const kw = (s: string) => words(s).filter((w) => !ignore.has(w))
  const single = (t: string) => t.replace(/ies$/i, 'y').replace(/s$/i, '')
  const rawKnowledge = ps.map((p) => p.text).join('\n')
  const knowledgeText = rawKnowledge.toLowerCase()
  const seen: { id: string; ws: Set<string>; aws: Set<string>; approved: boolean }[] = all
    .filter((x) => x.status === 'approved')
    .map((x) => ({ id: x.id, ws: new Set(kw(x.question)), aws: new Set(words(x.answer)), approved: true }))
  const jac = (x: Set<string>, y: Set<string>) => (x.size && y.size ? [...x].filter((w) => y.has(w)).length / Math.max(x.size, y.size) : 0)
  const out: Check[] = []
  // "Other ways to ask": the free generator adds new wordings of a question with exactly the same answer, on purpose,
  // so the bot catches more ways customers ask. They're not repeats, and they need no AI.
  const byAnswer = new Map<string, QA[]>()
  for (const x of all) { const k = x.answer.trim(); if (k) byAnswer.set(k, [...(byAnswer.get(k) ?? []), x]) }
  const pos = new Map(all.map((x, i) => [x.id, i]))
  const sameQ = (x: string, y: string) => x.toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim() === y.toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim()

  for (const it of items) {
    // Only a wording added after the original counts (the list is oldest first), so the original still gets checked.
    const twin = (byAnswer.get(it.answer.trim()) ?? []).find((x) => x.id !== it.id && (pos.get(x.id) ?? 1e9) < (pos.get(it.id) ?? -1) && !sameQ(x.question, it.question))
    if (twin) {
      out.push({ id: it.id, verdict: 'good', question: it.question.trim(), answer: it.answer.trim(), notes: [`Another way customers ask “${twin.question.trim()}”, with the same answer`], concerns: [] })
      continue
    }
    const notes: string[] = [], concerns: string[] = []
    let remove = ''
    let q = tidyQuestion(it.question).replace(/\bi\b/g, 'I')
    let a = tidyAnswer(it.answer)
    if (q !== it.question.trim()) notes.push('Tidied the question')
    if (a !== it.answer.trim()) notes.push('Took leftover formatting out of the answer')

    // ---- the question: is it one a real customer would ask? ----
    if (/^what should i know about\b/i.test(q) || /^(overview|introduction|about|summary|contents?)\??$/i.test(q)) remove = 'Not a question a customer would ask'
    // "Where can I see Goals? (Juniors)" reads like a label, not a customer: "As a Junior, where can I see Goals?"
    const label = /^(.*?)\??\s*\(([A-Za-z ]{3,24})\)\s*\??$/.exec(q)
    const isType = (l: string) => (o.userTypes ?? []).some((t) => single(t).toLowerCase() === single(l.trim()).toLowerCase())
    if (label && isType(label[2])) {
      const who = single(label[2].trim())
      const rest = label[1].trim().replace(/[?.:!]+$/, '')
      q = `As a ${who}, ${rest.charAt(0).toLowerCase()}${rest.slice(1)}?`.replace(/^As a ([AEIOU])/, 'As an $1')
      notes.push('Reworded the question the way a customer would ask it')
    } else if (label) {
      // "What is Kids Coins? (KC)" -> "What is Kids Coins (KC)?"
      q = `${label[1].trim().replace(/[?.:!]+$/, '')} (${label[2].trim()})?`
      notes.push('Tidied the question')
    }
    if (q && /^[a-z]/.test(q)) { q = capFirst(q); if (!notes.includes('Tidied the question')) notes.push('Tidied the question') }
    if (!/\?$/.test(q)) {
      if (QWORD.test(q) || /^as an? \w+, /i.test(q)) { q = q.replace(/[.:!]+$/, '') + '?'; notes.push('Added the question mark') }
      else concerns.push('It doesn’t read like a question a customer would type')
    }
    const qn = q.split(/\s+/).length
    if (qn < 3) concerns.push('The question is very short')
    if (qn > 24) concerns.push('The question is too long for a customer to type')

    // Repeats: the same question twice is removed; a near-copy is left for a closer look.
    const qws = new Set(kw(q))
    if (!remove && qws.size) {
      for (const s of seen) {
        if (!s.ws.size) continue
        const sim = jac(qws, s.ws)
        if (sim < 0.75) continue
        // Same words but a different answer ("How much is pool cleaning?" vs "window cleaning") are different questions.
        const asim = jac(new Set(words(a)), s.aws)
        if (sim === 1 && asim >= 0.5) { remove = s.approved ? 'You already approved the same question' : 'The same question is already in the list'; break }
        if (asim >= 0.6) { concerns.push('Very like another question in the list'); break }
      }
    }

    // About this business: the question's main words must be in the business's info.
    const qs = support(words(q), ps)
    if (!remove && qws.size && qs.score < 0.5) concerns.push('This topic isn’t clearly in your website or documents')

    // ---- the answer: true to the business's info, answers the question, fits the tone ----
    if (a.length < 15) concerns.push('The answer is too short to help')
    if (a.replace(/[?.!]$/, '').toLowerCase() === q.replace(/[?.!]$/, '').toLowerCase()) concerns.push('The answer just repeats the question')
    if (/…$|\.\.\.$/.test(a)) {
      const cut = a.replace(/(…|\.\.\.)$/, '').split(SENT).slice(0, -1).join(' ')
      if (cut.length >= 25) { a = cut; notes.push('Removed a sentence that was cut off') }
      else concerns.push('The answer is cut off')
    }
    const cap = CAP[o.tone]
    const sentCount = a.split(SENT).filter(Boolean).length
    if (a.length > cap.chars || (o.tone === 'simple' && sentCount > cap.sent)) {
      const fit = fitTone(a, o.tone)
      if (fit) { a = fit; notes.push(`Shortened it to fit your “${o.tone}” tone`) }
      else concerns.push(`Too long for your “${o.tone}” tone`)
    }
    // Answers the question: shares at least one main word with it, or comes from the same part of the info.
    const qAll = words(q), aws = words(a)
    const overlap = qAll.some((w) => aws.includes(w))
    // No shared word: still fine if the answer comes from the part of the info that talks about the question.
    const as = support(aws, ps)
    const near = as.at >= 0 && qAll.some((w) => ps[as.at].words.has(w))
    if (!overlap && !near && qAll.length && aws.length) concerns.push('The answer may not answer this question')
    // True to the info: every sentence must be mostly found in one passage, and every number must be there too.
    for (const s of a.split(SENT)) {
      const sw = words(s)
      if (sw.length < 3) continue
      if (support(sw, ps).score < 0.55) { concerns.push('Part of the answer isn’t in your website or documents'); break }
    }
    const nums = a.match(/\$?\d[\d,.]*%?/g) ?? []
    for (const n of nums) {
      const bare = n.replace(/[.,]$/, '')
      if (!knowledgeText.includes(bare.toLowerCase())) { concerns.push(`“${bare}” isn’t in your website or documents`); break }
    }

    // (After the truth checks, which look at the answer's own facts.)
    // Prices that aren't fixed: say it depends and who sets it, with the range (never one exact amount).
    const pf = priceFix(q, a, rawKnowledge)
    if (pf) { a = pf; notes.push('Prices aren’t fixed, so it now says it depends on the job, who sets it, and the usual price') }
    seen.push({ id: it.id, ws: qws, aws: new Set(words(a)), approved: false })
    const verdict: Check['verdict'] = remove ? 'removed' : concerns.length ? 'unsure' : notes.length ? 'fixed' : 'good'
    out.push({ id: it.id, verdict, question: q, answer: a, notes: remove ? [remove] : verdict === 'good' ? ['Checked: a real customer question, true to your info, right tone'] : notes, concerns: remove ? [] : concerns })
  }
  return out
}

export const qaSig = (q: string, a: string) => sigOf(q.trim(), a.trim())

export interface InsightGroup { name: string; question_ids: string[]; top_question: string }
const GROUP_STOP = new Set('want need know tell help please thank thanks hello hi hey get can could would should does did make use work way time anyone someone something thing things'.split(' '))
/**
 * The manager groups real customer questions by topic for the Insights page. Free: plain code, no AI.
 * It finds the main words customers keep using (weighted by how often each question was asked), makes each
 * one a group, and puts every question in the group of its most specific shared word.
 */
export function groupByTopic(questions: { id: string; text: string; count: number }[]): InsightGroup[] {
  const list = questions.slice(0, 2000)
  const ws = new Map(list.map((q) => [q.id, [...new Set(words(q.text).filter((w) => !GROUP_STOP.has(w)))]]))
  // How each main word is usually written, for the group's name.
  const shown = new Map<string, Map<string, number>>()
  for (const q of list) for (const raw of q.text.toLowerCase().replace(/[’']/g, '').match(/[a-z0-9$]+/g) ?? []) {
    const k = words(raw)[0]
    if (!k) continue
    const m = shown.get(k) ?? new Map<string, number>()
    m.set(raw, (m.get(raw) ?? 0) + q.count)
    shown.set(k, m)
  }
  const weight = new Map<string, number>()
  for (const q of list) for (const w of ws.get(q.id) ?? []) weight.set(w, (weight.get(w) ?? 0) + q.count)
  // A topic needs at least 2 different questions.
  const qn = new Map<string, number>()
  for (const q of list) for (const w of ws.get(q.id) ?? []) qn.set(w, (qn.get(w) ?? 0) + 1)
  const seeds = [...weight.entries()].filter(([w]) => (qn.get(w) ?? 0) >= 2).sort((a, b) => b[1] - a[1]).slice(0, 15).map(([w]) => w)
  const groups = new Map<string, string[]>()
  for (const q of list) {
    const mine = ws.get(q.id) ?? []
    // The most specific shared word wins: "cancel" over "job" in "How do I cancel a job?".
    const seed = seeds.filter((w) => mine.includes(w)).sort((a, b) => (weight.get(a) ?? 0) - (weight.get(b) ?? 0))[0] ?? ''
    groups.set(seed, [...(groups.get(seed) ?? []), q.id])
  }
  const byId = new Map(list.map((q) => [q.id, q]))
  const label = (w: string) => { const m = shown.get(w); const best = m ? [...m.entries()].sort((a, b) => b[1] - a[1])[0][0] : w; return best.charAt(0).toUpperCase() + best.slice(1) }
  const out: InsightGroup[] = [...groups.entries()].map(([seed, ids]) => {
    const top = ids.map((id) => byId.get(id)!).sort((a, b) => b.count - a.count)[0]
    // A group of one question is just "Other".
    return { name: seed && ids.length > 1 ? label(seed) : 'Other', question_ids: ids, top_question: top?.text ?? '' }
  })
  // Merge the "Other"s.
  const other = out.filter((g) => g.name === 'Other')
  const rest = out.filter((g) => g.name !== 'Other')
  if (other.length) rest.push({ name: 'Other', question_ids: other.flatMap((g) => g.question_ids), top_question: other.map((g) => byId.get(g.question_ids[0])!).sort((a, b) => b.count - a.count)[0]?.text ?? '' })
  return rest
}
