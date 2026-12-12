import { useManagers, type Review } from '@/lib/managers'
import { API_URL, api, useSupport, type LearnedAnswer } from './api'
import { check, passages, priceFix, qaSig, type Check, type Tone } from './manager'

/*
 * Runs the Support AI manager over the Q&A list: free checks first, then the AI only for the ones still unsure,
 * then the fixes go back into the list. Nothing is approved for the owner; they get one button for that.
 */

const REFINE_URL: string = import.meta.env.VITE_REFINE_API || API_URL.replace(/\/support$/, '/refine')

async function refine<T = any>(action: string, data: Record<string, unknown> = {}): Promise<T> {
  const secret = useSupport.getState().secret
  const res = await fetch(REFINE_URL, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ action, secret, ...data }) })
  const body = await res.json().catch(() => ({}))
  if (!res.ok) throw new Error(body.error || 'The manager couldn’t run just now.')
  return body as T
}

export interface ManagerSummary { checked: number; good: number; fixed: number; removed: number; unsure: number; added: number; usedAI: boolean; cost: number }

let running: Promise<ManagerSummary> | undefined
export const managerBusy = () => !!running

/** Checks every Q&A that's waiting for the owner and hasn't been checked in its current form. */
export function runSupportManager(o: { all?: boolean; suggest?: number } = {}) {
  if (!running) running = run(o).finally(() => { running = undefined })
  return running
}

const TO_CHECK = new Set(['draft', 'learned', 'trusted'])

async function run({ all = false, suggest = 0 }: { all?: boolean; suggest?: number }): Promise<ManagerSummary> {
  const sum: ManagerSummary = { checked: 0, good: 0, fixed: 0, removed: 0, unsure: 0, added: 0, usedAI: false, cost: 0 }
  const [kn, list] = await Promise.all([
    refine<{ docs: { title: string; content: string }[]; tone: Tone; business_name: string; user_types: string }>('support.knowledge'),
    api<{ answers: LearnedAnswer[] }>('owner.answers', { filter: 'all' }),
  ])
  const reviews = useManagers.getState().support
  const answers = list.answers.filter((a) => a.source === 'starter')
  const items = answers.filter((a) => TO_CHECK.has(a.status) && (all || reviews[a.id]?.sig !== qaSig(a.question, a.answer)))
  const ps = passages(kn.docs)
  const opts = { tone: (kn.tone || 'simple') as Tone, businessName: kn.business_name, userTypes: kn.user_types.split(',').map((x) => x.trim()).filter(Boolean) }
  const checks = check(items.map((a) => ({ id: a.id, question: a.question, answer: a.answer, status: a.status })), answers, ps, opts)

  // The AI looks only at what the free checks couldn't settle.
  const unsure = checks.filter((c) => c.verdict === 'unsure')
  const ai = new Map<string, { verdict: 'good' | 'fix' | 'remove'; question: string; answer: string; note: string }>()
  let suggestions: { question: string; answer: string }[] = []
  if (unsure.length || suggest) {
    try {
      const r = await refine<{ results: { id: string; verdict: 'good' | 'fix' | 'remove'; question: string; answer: string; note: string }[]; suggestions: typeof suggestions; cost: number }>('support.ai', {
        items: unsure.map((c) => ({ id: c.id, question: c.question, answer: c.answer, concerns: c.concerns })),
        questions: answers.map((a) => a.question),
        suggest,
      })
      for (const x of r.results) ai.set(x.id, x)
      suggestions = r.suggestions
      sum.usedAI = true
      sum.cost = r.cost
    } catch { /* No AI right now: the unsure ones are left for the owner, with the reasons. */ }
  }

  const now = new Date().toISOString()
  const changes: { id: string; question?: string; answer?: string; remove?: boolean; reopen?: boolean }[] = []
  const out: Record<string, Review> = {}
  const final = (c: Check) => {
    const x = ai.get(c.id)
    if (c.verdict !== 'unsure' || !x) return { ...c, by: 'code' as const }
    if (x.verdict === 'remove') return { ...c, verdict: 'removed' as const, notes: [x.note || 'Customers wouldn’t ask this, or your info doesn’t answer it'], by: 'ai' as const }
    if (x.verdict === 'fix' && x.answer && x.question) return { ...c, verdict: 'fixed' as const, question: x.question, answer: x.answer, notes: [...c.notes, x.note || 'Made it match your info'], by: 'ai' as const }
    return { ...c, verdict: c.notes.length ? 'fixed' as const : 'good' as const, notes: c.notes.length ? c.notes : ['Checked closely: it’s right'], by: 'ai' as const }
  }
  for (const c0 of checks) {
    const c = final(c0)
    const orig = items.find((a) => a.id === c.id)!
    if (c.verdict === 'removed') changes.push({ id: c.id, remove: true })
    else if (c.question !== orig.question || c.answer !== orig.answer) changes.push({ id: c.id, question: c.question, answer: c.answer })
    const notes = c.verdict === 'unsure' ? c.concerns : c.notes
    out[c.id] = { verdict: c.verdict, notes, by: c.by, at: now, sig: qaSig(c.question, c.answer) }
    sum.checked++
    sum[c.verdict === 'removed' ? 'removed' : c.verdict]++
  }

  // Approved answers that give one fixed price when prices aren't fixed: fixed and sent back to "to check".
  const raw = ps.map((p) => p.text).join('\n')
  for (const a of answers) {
    if (a.status !== 'approved') continue
    const fixed = priceFix(a.question, a.answer, raw)
    if (!fixed) continue
    changes.push({ id: a.id, question: a.question, answer: fixed, reopen: true })
    out[a.id] = { verdict: 'fixed', notes: ['Prices aren’t fixed, so it now says it depends on the job, who sets it, and the usual price. Please approve it again'], by: 'code', at: now, sig: qaSig(a.question, fixed) }
    sum.fixed++
  }

  // Missing questions the AI found: the free checks look at them too, and only clean ones go in.
  const fresh = suggestions.length ? check(suggestions.map((s, i) => ({ id: 'new' + i, question: s.question, answer: s.answer, status: 'draft' })), answers, ps, opts).filter((c) => c.verdict === 'good' || c.verdict === 'fixed') : []
  if (changes.length || fresh.length) {
    const r = await refine<{ ids: string[] }>('support.apply', { changes, add: fresh.map((c) => ({ question: c.question, answer: c.answer })) })
    r.ids.forEach((id, i) => { out[id] = { verdict: 'good', notes: ['Added by the manager: customers ask this and it was missing'], by: 'ai', at: now, sig: qaSig(fresh[i].question, fresh[i].answer) } })
    sum.added = r.ids.length
  }
  useManagers.getState().saveSupport(out)
  return sum
}

/** The manager's review of one Q&A, if it still applies (the owner hasn't changed it since). */
export function reviewOf(a: LearnedAnswer, reviews: Record<string, Review>) {
  const r = reviews[a.id]
  return r && r.sig === qaSig(a.question, a.answer) ? r : undefined
}

/** Approves every Q&A the manager passed (good or fixed), in one go. */
export async function approvePassed(answers: LearnedAnswer[]) {
  const reviews = useManagers.getState().support
  const ids = answers.filter((a) => TO_CHECK.has(a.status) && !a.feedback && ['good', 'fixed'].includes(reviewOf(a, reviews)?.verdict ?? '')).map((a) => a.id)
  for (let i = 0; i < ids.length; i += 6) await Promise.all(ids.slice(i, i + 6).map((id) => api('owner.answer_update', { id, op: 'approve' })))
  return ids.length
}

export interface InsightGroup { name: string; question_ids: string[]; top_question: string }
const insightCache: { sig?: string; groups?: InsightGroup[] } = {}
/**
 * The manager groups real customer questions by topic (for the Insights page). One small AI request, and only
 * when the questions changed since last time (cached for this session of the app). Throws if the AI can't run,
 * so the page can fall back to its free groups.
 */
export async function groupQuestions(questions: { id: string; text: string; count: number }[]): Promise<InsightGroup[]> {
  const list = questions.slice(0, 300)
  const sig = qaSig(list.map((q) => q.id).sort().join(','), '')
  if (insightCache.sig === sig && insightCache.groups) return insightCache.groups
  const r = await refine<{ groups: InsightGroup[] }>('support.insights', { questions: list })
  insightCache.sig = sig
  insightCache.groups = r.groups
  return r.groups
}
