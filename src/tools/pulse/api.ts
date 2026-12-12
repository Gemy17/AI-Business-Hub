import { useEffect } from 'react'
import { create } from 'zustand'
import { persist } from 'zustand/middleware'

/*
 * Visitor Pulse AI talks to its own hosted backend (a Supabase Edge Function in the same project as the other
 * tools). The pop-up on the business's website reads the live question and choices from there and sends back
 * what each visitor picked. No AI is used anywhere: suggestions and the manager are built-in code.
 */

export const API_URL: string = import.meta.env.VITE_PULSE_API || 'https://jclxybujlsmbaevxpdim.supabase.co/functions/v1/pulse'
// ?v= skips copies browsers saved of an older script. Keep it in step with VERSION in widget/visitor-pulse.js.
export const SCRIPT_SRC = 'https://cdn.jsdelivr.net/gh/Gemy17/AI-Business-Hub@main/widget/visitor-pulse.js?v=1'

export type ChoiceAction = 'go' | 'say'
export interface Choice {
  id: string
  label: string
  /** 'go' = take them to a page. 'say' = tell them about it (with an optional link). */
  action: ChoiceAction
  url: string
  message: string
}
export interface When {
  /** Seconds after the page opens. */
  delay: number
  pages: 'all' | 'list'
  paths: string[]
  how_often: 'once' | 'every_visit' | 'always'
}
export interface PulseConfig {
  greeting: string
  question: string
  choices: Choice[]
  other: boolean
  other_prompt: string
  thanks: string
  when: When
}
export interface PulseStyle {
  accent: string
  accent_ink: string
  bg: string
  ink: string
  muted: string
  button: string
  button_ink: string
  /** Body font and heading font (Google Fonts or system fonts). '' = a clean system font. */
  font: string
  head_font: string
  radius: number
  position: 'bottom-left' | 'bottom-right' | 'center'
  /** Small logo picture (data URL), '' for none. */
  logo: string
}
export interface PulseSite {
  id: string
  public_key: string
  business_name: string
  site_url: string
  config: Partial<PulseConfig>
  style: Partial<PulseStyle>
  live: boolean
  site_host: string | null
  site_seen_at: string | null
  created_at: string
}
export interface PulseStats {
  days: number
  shown: number
  shown_people: number
  answered: number
  closed: number
  all_time_answered: number
  choices: { id: string; label: string; count: number }[]
  others: { text: string; page: string | null; at: string }[]
  pages: { path: string; count: number }[]
  series: { date: string; shown: number; answered: number }[]
}

export const DEFAULT_WHEN: When = { delay: 4, pages: 'all', paths: [], how_often: 'once' }
export const blankConfig = (): PulseConfig => ({
  greeting: 'Hi there, I’m here to help.',
  question: 'What are you looking for today?',
  choices: [],
  other: true,
  other_prompt: 'What are you looking for?',
  thanks: 'Thanks for letting us know!',
  when: { ...DEFAULT_WHEN },
})
export const configOf = (site?: PulseSite): PulseConfig => {
  const b = blankConfig()
  const c = site?.config ?? {}
  return { ...b, ...c, choices: c.choices ?? [], when: { ...b.when, ...(c.when ?? {}) } }
}
export const DEFAULT_STYLE: PulseStyle = { accent: '#FF6B1A', accent_ink: '#FFFFFF', bg: '#FFFFFF', ink: '#111111', muted: '#666666', button: '#F4F4F2', button_ink: '#111111', font: '', head_font: '', radius: 14, position: 'bottom-left', logo: '' }
export const styleOf = (site?: PulseSite): PulseStyle => ({ ...DEFAULT_STYLE, ...(site?.style ?? {}) })

interface VpState {
  secret?: string
  site?: PulseSite
  /** What the manager last did to the setup, in plain words (shown small, never as a score). */
  managerNote?: { at: string; fixed: string[] }
  set: (p: Partial<Pick<VpState, 'secret' | 'site' | 'managerNote'>>) => void
}
export const useVp = create<VpState>()(persist((set) => ({ set: (p) => set(p) }), { name: 'abh-visitor-pulse', version: 1 }))

export class ApiError extends Error {}
export async function api<T = any>(action: string, data: Record<string, unknown> = {}): Promise<T> {
  const secret = useVp.getState().secret
  let res: Response
  try {
    res = await fetch(API_URL, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ action, secret, ...data }) })
  } catch {
    throw new ApiError('Can’t reach Visitor Pulse. Check your internet connection.')
  }
  const body = await res.json().catch(() => ({}))
  if (res.status === 404 && !body.error) throw new ApiError('Visitor Pulse’s online service is still being switched on. Try again soon.')
  if (!res.ok) throw new ApiError(body.error || 'Something went wrong. Please try again.')
  return body as T
}

/** Saves part of the site (config, style, live, site_url) and keeps the local copy in step. */
export async function saveSite(patch: Partial<Pick<PulseSite, 'site_url' | 'live'>> & { config?: PulseConfig; style?: PulseStyle }) {
  const r = await api<{ site: PulseSite }>('owner.update', { patch })
  useVp.getState().set({ site: r.site })
  return r.site
}

export const embedCode = (key: string) => `<script src="${SCRIPT_SRC}" data-site="${key}" async></script>`
export const newId = () => 'c' + Math.random().toString(36).slice(2, 8)
export const hostOf = (u: string) => { try { return new URL(/^https?:/i.test(u) ? u : 'https://' + u).hostname.replace(/^www\./, '') } catch { return u } }
export function urlFor(site: string, p: string) {
  try { return new URL(p || '/', /^https?:/i.test(site) ? site : 'https://' + site).href } catch { return p }
}

/** Results shared by the dashboard and pinned widgets: one request every 30 s while any is open. */
const useStatsStore = create<{ stats?: PulseStats; error?: string; users: number; days: number }>(() => ({ users: 0, days: 30 }))
let timer: ReturnType<typeof setInterval> | undefined
export async function refreshStats() {
  if (!useVp.getState().secret) return
  try { useStatsStore.setState({ stats: await api<PulseStats>('owner.stats', { days: useStatsStore.getState().days }), error: undefined }) } catch (e) { useStatsStore.setState({ error: (e as Error).message }) }
}
export function setStatsDays(days: number) { useStatsStore.setState({ days }); refreshStats() }
export function useStats() {
  useEffect(() => {
    useStatsStore.setState((s) => ({ users: s.users + 1 }))
    if (!timer) { refreshStats(); timer = setInterval(refreshStats, 30000) }
    return () => {
      const n = useStatsStore.getState().users - 1
      useStatsStore.setState({ users: n })
      if (n <= 0 && timer) { clearInterval(timer); timer = undefined }
    }
  }, [])
  const stats = useStatsStore((s) => s.stats)
  const error = useStatsStore((s) => s.error)
  const days = useStatsStore((s) => s.days)
  return { stats, error, days, refresh: refreshStats }
}
