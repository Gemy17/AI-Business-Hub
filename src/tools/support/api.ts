import { useCallback, useEffect, useRef, useState } from 'react'
import { create } from 'zustand'
import { persist } from 'zustand/middleware'

/*
 * Support AI talks to its hosted backend (a Supabase Edge Function), so the
 * chat bubble on the business's website, the knowledge and the team inbox
 * all stay in sync. This file holds the address, the keys for this
 * business's bot, and small hooks the screens use.
 */

export const API_URL: string = import.meta.env.VITE_SUPPORT_API || 'https://jclxybujlsmbaevxpdim.supabase.co/functions/v1/support'
// ?v= skips copies browsers saved of an older bubble. Keep it in step with VERSION in widget/support-ai.js.
export const WIDGET_SRC = 'https://cdn.jsdelivr.net/gh/Gemy17/AI-Business-Hub@main/widget/support-ai.js?v=3'
export const backendReady = !!API_URL

export interface Bot {
  id: string
  public_key: string
  business_name: string
  bot_name: string
  greeting: string
  accent: string
  instructions: string
  /** "AI answers new questions": it may work out answers from the business's own info. */
  auto_answer: boolean
  /** One per line: topics that always go to a person. */
  human_topics: string
  /** Chat history in the bubble: off (chats clear), on for everyone, or each person chooses. */
  history_mode: 'off' | 'on' | 'choose'
  /** how it writes: simple (short), friendly or detailed */
  tone: 'simple' | 'friendly' | 'detailed'
  /** where the bubble sits on the page */
  placement: { side: 'left' | 'right'; x: number; y: number }
  /** kinds of users, e.g. "Junior, Parent, Poster" */
  user_types: string
  has_ai_key: boolean
  created_at: string
  /** where the chat bubble was last seen running, e.g. juniorjobs.au */
  site_host?: string | null
  site_url?: string | null
  site_seen_at?: string | null
}

export interface Stats {
  chats: number
  chats_7d: number
  questions: number
  ai_answers: number
  needed_human: number
  solved_by_ai: number
  waiting: number
  unread: number
  /** Chats where the visitor answered "Did we answer your question?" */
  rated: number
  helpful: number
  not_helpful_open: number
  /** Chats where someone was rude, abusive or asked for something harmful. */
  flagged: number
  flagged_unseen: number
  learned_to_check: number
  days: { date: string; chats: number }[]
}

export interface Msg { id: number; role: 'visitor' | 'ai' | 'team' | 'system'; content: string; created_at: string }
export interface Conversation {
  id: string
  status: 'ai' | 'waiting' | 'human' | 'closed'
  needed_human: boolean
  visitor_name: string | null
  visitor_contact: string | null
  page_url: string | null
  created_at: string
  last_message_at: string
  handoff_at: string | null
  seen_by_owner: boolean
  rating: 'yes' | 'no' | null
  not_helpful: boolean
  flagged: boolean
  flag_reason: string | null
  flagged_at: string | null
  flag_seen: boolean
  visitor_id: string
  first_question: string
  last_message: { role: Msg['role']; content: string } | null
}
export interface LearnedAnswer {
  id: string
  question: string
  answer: string
  /** learned = not checked yet, trusted = a visitor said it helped, approved = you checked it */
  status: 'learned' | 'trusted' | 'approved' | 'rejected' | 'draft'
  /** chat = worked out in a customer chat, starter = from the starter Q&A list */
  source: 'chat' | 'starter'
  topic: string | null
  /** the owner's note on what needs fixing */
  feedback: string | null
  helpful_yes: number
  helpful_no: number
  conversation_id: string | null
  created_at: string
}
export interface QACounts { total: number; approved: number; to_check: number; starter: number; starter_approved: number }
export interface KnowledgeItem { id: string; kind: 'text' | 'file' | 'website' | 'template'; title: string; source: string | null; created_at: string; chars: number; preview: string }

interface SupportState {
  secret?: string
  bot?: Bot
  /** Chats we already told the owner about, so each one notifies once. */
  notified: string[]
  /** The knowledge item that mirrors the shared business profile and website. */
  profileKnowledgeId?: string
  profileSynced?: string
  set: (p: Partial<Pick<SupportState, 'secret' | 'bot' | 'notified' | 'profileKnowledgeId' | 'profileSynced'>>) => void
  reset: () => void
}

export const useSupport = create<SupportState>()(
  persist(
    (set) => ({ notified: [], set: (p) => set(p), reset: () => set({ secret: undefined, bot: undefined, notified: [], profileKnowledgeId: undefined, profileSynced: undefined }) }),
    { name: 'abh-support-ai', version: 1 },
  ),
)

export class ApiError extends Error {}

export async function api<T = any>(action: string, data: Record<string, unknown> = {}): Promise<T> {
  if (!backendReady) throw new ApiError('Support AI’s online service isn’t switched on yet.')
  const secret = useSupport.getState().secret
  let res: Response
  try {
    res = await fetch(API_URL, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ action, secret, ...data }) })
  } catch {
    throw new ApiError('Can’t reach Support AI. Check your internet connection.')
  }
  const body = await res.json().catch(() => ({}))
  if (!res.ok) throw new ApiError(body.error || 'Something went wrong. Please try again.')
  return body as T
}

/** Loads data from the backend, refreshes every `every` ms while the screen is open. */
export function useLive<T>(action: string, data: Record<string, unknown> = {}, every = 10000) {
  const [value, setValue] = useState<T>()
  const [error, setError] = useState<string>()
  const key = JSON.stringify(data)
  const alive = useRef(true)
  const load = useCallback(async () => {
    try {
      const v = await api<T>(action, JSON.parse(key))
      if (alive.current) { setValue(v); setError(undefined) }
    } catch (e) {
      if (alive.current) setError((e as Error).message)
    }
  }, [action, key])
  useEffect(() => {
    alive.current = true
    load()
    const t = every ? setInterval(load, every) : undefined
    return () => { alive.current = false; if (t) clearInterval(t) }
  }, [load, every])
  return { value, error, reload: load, loading: value === undefined && !error }
}

export const embedCode = (publicKey: string) => `<script src="${WIDGET_SRC}" data-bot="${publicKey}" async></script>`

/**
 * Junior Jobs' own business only: the name AND its website (juniorjobs.au). Another business that happens to be
 * called something like "Junior Jobs Cleaning" must never get Junior Jobs' pre-loaded knowledge.
 */
export function isJuniorJobs(name?: string, site?: string) {
  let host = ''
  try { host = new URL(/^https?:/i.test(site ?? '') ? site! : 'https://' + (site ?? '')).hostname.replace(/^www\./, '') } catch { /* no site */ }
  return /junior\s*jobs/i.test(name ?? '') && host === 'juniorjobs.au'
}

/* Stats are shared by the dashboard and the pinned widgets: one request every 15s, however many are on screen. */
const useStatsStore = create<{ stats?: Stats; error?: string; users: number }>(() => ({ users: 0 }))
let statsTimer: ReturnType<typeof setInterval> | undefined
async function refreshStats() {
  if (!useSupport.getState().secret) return
  try { useStatsStore.setState({ stats: await api<Stats>('owner.stats'), error: undefined }) } catch (e) { useStatsStore.setState({ error: (e as Error).message }) }
}
export function useStats() {
  useEffect(() => {
    const s = useStatsStore.getState()
    useStatsStore.setState({ users: s.users + 1 })
    if (!statsTimer) { refreshStats(); statsTimer = setInterval(refreshStats, 15000) }
    return () => {
      const n = useStatsStore.getState().users - 1
      useStatsStore.setState({ users: n })
      if (n <= 0 && statsTimer) { clearInterval(statsTimer); statsTimer = undefined }
    }
  }, [])
  const stats = useStatsStore((s) => s.stats)
  const error = useStatsStore((s) => s.error)
  return { stats, error, refresh: refreshStats }
}
