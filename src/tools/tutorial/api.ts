import { useCallback, useEffect, useRef, useState } from 'react'
import { create } from 'zustand'
import { persist } from 'zustand/middleware'
import { desktop, type ScannedPage } from '@/lib/system'

/*
 * Tutorial AI talks to its own hosted backend (a Supabase Edge Function in the
 * same project as Support AI). The script on the business's website reads the
 * live tutorials from there, so changes show up straight away.
 */

export const API_URL: string = import.meta.env.VITE_TUTORIAL_API || 'https://jclxybujlsmbaevxpdim.supabase.co/functions/v1/tutorial'
// ?v= skips copies browsers saved of an older script. Keep it in step with VERSION in widget/tutorial-ai.js.
export const SCRIPT_SRC = 'https://cdn.jsdelivr.net/gh/Gemy17/AI-Business-Hub@main/widget/tutorial-ai.js?v=8'
export const bridge = desktop?.tutorial

export interface TaStyle {
  /** A small picture (data URL) of the character, uploaded by the owner. '' = the built-in smiley, 'none' = no character. */
  character: string
  /** Which built-in character it is (so it takes a new button colour), when it isn't uploaded. */
  character_id?: string
  character_name: string
  accent: string
  theme: 'light' | 'dark'
  /** Font name. '' = use the website's own font. */
  font: string
  side: 'left' | 'right'
  dim: number
}
export interface Site {
  id: string
  public_key: string
  business_name: string
  site_url: string
  style: Partial<TaStyle>
  has_ai: boolean
  created_at: string
}
export interface Target { selector?: string; text?: string; tag?: string }
export interface Step { id: string; path: string; target: Target | null; title: string; text: string; action: 'next' | 'click' }
export type StartWhen = 'first_login' | 'first_visit' | 'manual'
export interface Tutorial {
  id?: string
  name: string
  user_type: string
  start_when: StartWhen
  start_path: string
  steps: Step[]
  status: 'draft' | 'live'
  version?: number
  updated_at?: string
  stats?: { started: number; finished: number; skipped: number; last_7d: number }
}

/** One type of user, and what we learned about the pages they see. */
export interface UserType {
  name: string
  description: string
  start_path: string
  email: string
  /** Test passwords stay on this computer only. */
  password: string
  signedIn: boolean
  pages: ScannedPage[]
  scannedAt?: string
  /** The site sent this test account to a setup page (not finished signing up). */
  setupPath?: string
  /** Page addresses from the site's own code, e.g. /jobs/:id. */
  routes?: string[]
}

/** What the owner chose while building, kept so leaving the page loses nothing. */
export interface Draft {
  stage: 'site' | 'reading' | 'types' | 'logins' | 'pages' | 'writing'
  siteUrl: string
  known: boolean
  prompt: string
  files?: { folder: string; files: number; routes: string[]; summary: string }
  publicPages: ScannedPage[]
  summary: string
  hasLogin: boolean
  types: UserType[]
  perType: boolean
  /** Paths ticked per tutorial (key = type name, or 'Everyone'). */
  chosen: Record<string, string[]>
  /** Pages suggested from what we know, per type. */
  suggested: Record<string, { path: string; title: string }[]>
  startWhen: StartWhen
  /** What we know about the site as text (owner's note, Support AI, business profile). */
  info?: string
  /** Using the website, user types and sign-ins set up once for all tools. */
  shared?: boolean
  /** When those pages were read, so a newer read refreshes the draft. */
  readAt?: string
  /** How much the tour covers: each main page, every page and tab, or every feature. */
  depth?: 'simple' | 'normal' | 'deep'
  /** About how long the tour should take people, in seconds (10 s to 10 min). */
  seconds?: number
  /** How many things to point out on each page. */
  perPage?: number
}

const noPassword = (t: UserType): UserType => ({ ...t, password: '' })

interface TaState {
  secret?: string
  site?: Site
  draft?: Draft
  /** Which tutorial is open in the editor. */
  editing?: string
  /** Saved logins and page reads per user type, reused for previews and editing. */
  types: UserType[]
  /** The owner's own wording from earlier edits, reused in new tutorials. */
  learned: Record<string, { title: string; text: string }>
  set: (p: Partial<Pick<TaState, 'secret' | 'site' | 'draft' | 'editing' | 'types' | 'learned'>>) => void
}

export const useTa = create<TaState>()(
  persist((set) => ({ types: [], learned: {}, set: (p) => set(p) }), {
    name: 'abh-tutorial-ai',
    version: 2,
    // Never keep test passwords on disk in plain text (shared sign-ins keep them encrypted).
    partialize: (s) => ({ ...s, types: s.types.map(noPassword), draft: s.draft && { ...s.draft, types: s.draft.types.map(noPassword) } }),
    migrate: (old) => { const s = old as TaState; return { ...s, types: (s.types ?? []).map(noPassword), draft: s.draft && { ...s.draft, types: s.draft.types.map(noPassword) } } as TaState },
  }),
)

export class ApiError extends Error {}

export async function api<T = any>(action: string, data: Record<string, unknown> = {}): Promise<T> {
  const secret = useTa.getState().secret
  let res: Response
  try {
    res = await fetch(API_URL, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ action, secret, ...data }) })
  } catch {
    throw new ApiError('Can’t reach Tutorial AI. Check your internet connection.')
  }
  const body = await res.json().catch(() => ({}))
  if (res.status === 404 && !body.error) throw new ApiError('Tutorial AI’s online service is still being switched on. Try again soon.')
  if (!res.ok) throw new ApiError(body.error || 'Something went wrong. Please try again.')
  return body as T
}

/** Loads data from the backend, refreshes every `every` ms while the screen is open. */
export function useLive<T>(action: string, every = 20000) {
  const [value, setValue] = useState<T>()
  const [error, setError] = useState<string>()
  const alive = useRef(true)
  const load = useCallback(async () => {
    try { const v = await api<T>(action); if (alive.current) { setValue(v); setError(undefined) } } catch (e) { if (alive.current) setError((e as Error).message) }
  }, [action])
  useEffect(() => {
    alive.current = true
    load()
    const t = every ? setInterval(load, every) : undefined
    return () => { alive.current = false; if (t) clearInterval(t) }
  }, [load, every])
  return { value, error, reload: load }
}

export const embedCode = (key: string) => `<script src="${SCRIPT_SRC}" data-site="${key}" async></script>`

export const defaultStyle = (accent?: string): TaStyle => ({ character: '', character_name: '', accent: accent || '#FF6B1A', theme: 'light', font: '', side: 'left', dim: 0.6 })
export const styleOf = (site?: Site, accent?: string): TaStyle => ({ ...defaultStyle(accent), ...(site?.style ?? {}) })

export const sessionKey = (type: string) => 'type-' + (type || 'everyone').toLowerCase().replace(/[^a-z0-9]+/g, '-')
export const newId = () => 's' + Math.random().toString(36).slice(2, 9)

/** The page address for a path on the business's site. */
export function urlFor(site: string, p: string) {
  try { return new URL(p || '/', /^https?:/i.test(site) ? site : 'https://' + site).href } catch { return site }
}
export const hostOf = (u: string) => { try { return new URL(/^https?:/i.test(u) ? u : 'https://' + u).hostname.replace(/^www\./, '') } catch { return u } }

export const START_LABEL: Record<StartWhen, string> = {
  first_login: 'The first time they sign in',
  first_visit: 'The first time anyone visits',
  manual: 'Only when they ask for it',
}

/** Stats shared by the tutorial list and the pinned widgets: one request every 30s.
 *  The last list is kept on this computer, so the page shows straight away and updates quietly. */
const LIST_KEY = 'tai-list-cache'
const cachedList = (): Tutorial[] | undefined => { try { const c = JSON.parse(localStorage.getItem(LIST_KEY) || 'null'); return c && c.secret === useTa.getState().secret ? c.list : undefined } catch { return undefined } }
const useListStore = create<{ list?: Tutorial[]; error?: string; users: number }>(() => ({ users: 0, list: cachedList() }))
let listTimer: ReturnType<typeof setInterval> | undefined
/** Show a change right away (saved, switched on, deleted), before the server answers. */
export function setTutorialList(fn: (list: Tutorial[]) => Tutorial[]) {
  const list = fn(useListStore.getState().list ?? [])
  useListStore.setState({ list })
  try { localStorage.setItem(LIST_KEY, JSON.stringify({ secret: useTa.getState().secret, list })) } catch { /* full */ }
}
export async function refreshTutorials() {
  if (!useTa.getState().secret) return
  try { const list = (await api<{ tutorials: Tutorial[] }>('owner.tutorials')).tutorials; setTutorialList(() => list); useListStore.setState({ error: undefined }) } catch (e) { useListStore.setState({ error: (e as Error).message }) }
}
export function useTutorials() {
  useEffect(() => {
    useListStore.setState((s) => ({ users: s.users + 1 }))
    if (!listTimer) { refreshTutorials(); listTimer = setInterval(refreshTutorials, 30000) }
    return () => {
      const n = useListStore.getState().users - 1
      useListStore.setState({ users: n })
      if (n <= 0 && listTimer) { clearInterval(listTimer); listTimer = undefined }
    }
  }, [])
  const list = useListStore((s) => s.list)
  const error = useListStore((s) => s.error)
  return { list, error, refresh: refreshTutorials }
}
