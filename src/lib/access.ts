import { create } from 'zustand'
import { persist } from 'zustand/middleware'
import { desktop, type ScannedPage } from './system'
import { useStore } from './store'

/*
 * Shared sign-ins: one per business, used by every tool.
 *
 * The first time a business starts any tool, a short setup asks for the
 * website, finds the types of users (e.g. Juniors, Parents, Posters), and signs
 * in to a test account for each, one at a time. What each type sees after
 * signing in is read once and kept here, so Support AI, Tutorial AI and every
 * later tool know it without asking again.
 *
 * Emails, passwords and PINs are NOT kept here. They stay encrypted in the
 * desktop app's main process (electron/access.cjs). This store only keeps a
 * hint of the email (e.g. "ju•••@gmail.com").
 */

export type SignInStep = 'email' | 'password' | 'code' | 'pin' | 'link'

export interface AccessType {
  name: string
  description: string
  start_path: string
  /** Browser session for this type: partition 'persist:tai-<key>'. Same as Tutorial AI's sessionKey(name). */
  key: string
  signedIn: boolean
  pages: ScannedPage[]
  scannedAt?: string
  /** Masked email hint only. */
  email?: string
  /** The owner chose to leave this type out. */
  skipped?: boolean
  /** The site sent this account to a setup page (e.g. /complete-setup), so it isn't fully set up yet. */
  setupPath?: string
  /** Every page address found in the site's code (for all types, so sort them by start, e.g. /junior/), including ones with a changing part (e.g. /junior/jobs/:jobId). */
  routes?: string[]
}

export interface SignInMethod {
  loginUrl: string
  /** What the first sign-in screen asks for. Later steps are learned while signing in. */
  first: '' | SignInStep
  /** Steps we've seen this site ask for, in order (e.g. email, code). */
  steps: SignInStep[]
  /** "Continue with Google" style buttons. */
  providers: string[]
}

interface AccessState {
  /** The business these sign-ins belong to. A new business starts fresh. */
  businessId?: string
  siteUrl: string
  status: 'new' | 'done' | 'skipped'
  hasLogin: boolean
  method?: SignInMethod
  summary: string
  publicPages: ScannedPage[]
  types: AccessType[]
  /** Tool-specific first-run steps already answered, e.g. { support: 'qa-done' }. */
  toolSteps: Record<string, string>
  set: (p: Partial<Omit<AccessState, 'set' | 'reset' | 'setType'>>) => void
  setType: (name: string, p: Partial<AccessType>) => void
  reset: () => void
}

const blank = { businessId: undefined, siteUrl: '', status: 'new' as const, hasLogin: false, method: undefined, summary: '', publicPages: [], types: [], toolSteps: {} }

export const useAccess = create<AccessState>()(
  persist(
    (set) => ({
      ...blank,
      set: (p) => set(p),
      setType: (name, p) => set((s) => ({ types: s.types.map((t) => (t.name === name ? { ...t, ...p } : t)) })),
      reset: () => set({ ...blank }),
    }),
    { name: 'abh-access', version: 1 },
  ),
)

/** Same as Tutorial AI's sessionKey, so both use one signed-in session per type. */
export const keyFor = (name: string) => 'type-' + (name || 'everyone').toLowerCase().replace(/[^a-z0-9]+/g, '-')

/** True once the shared setup is finished and knows at least one type of user. */
export function accessReady() {
  const s = useAccess.getState()
  return s.status === 'done' && s.types.length > 0 && s.businessId === useStore.getState().business?.id
}
export const typeByName = (name: string) => useAccess.getState().types.find((t) => t.name.toLowerCase() === name.toLowerCase())

/** The desktop app's sign-in helper (from version 0.9.0). */
/** One question from the site's own "finish setting up" screen. */
export interface SetupField { id: string; kind: 'text' | 'textarea' | 'email' | 'tel' | 'number' | 'date' | 'url' | 'password' | 'time' | 'month' | 'select' | 'choice' | 'checkbox'; label: string; options?: string[]; value?: string; checked?: boolean; required?: boolean; placeholder?: string; guess?: string; done?: boolean }
export interface SetupAnswer { id: string; label: string; kind: SetupField['kind']; value?: string | boolean; option?: string }
export interface AccessResult { heading?: string; intro?: string; fields?: SetupField[]; same?: boolean; creating?: boolean; state: 'done' | 'need' | 'manual' | 'setup'; need?: SignInStep; boxes?: number; message?: string; error?: string; url?: string; already?: boolean; failed?: boolean }
type Res<T> = Promise<{ ok: true; result: T } | { ok: false; error: string }>
export interface AccessBridge {
  probe: (url: string) => Res<{ found: boolean; loginUrl: string; first: '' | SignInStep; steps?: SignInStep[]; password: boolean; providers: string[] }>
  start: (o: { key: string; url: string; loginUrl?: string; provider?: string; checkUrl?: string; typeName?: string }) => Res<AccessResult>
  /** Answers the site's own setup questions (from 0.9.48). */
  setup?: (o: { key: string; answers: SetupAnswer[] }) => Res<AccessResult>
  /** Starts again with a different email (from 0.9.48). */
  back?: (o: { key: string; url: string; loginUrl?: string; provider?: string; typeName?: string }) => Res<AccessResult>
  answer: (o: { key: string; kind: SignInStep; value: string; force?: boolean }) => Res<AccessResult>
  manual: (o: { key: string }) => Res<AccessResult>
  cancel: (key: string) => Res<boolean>
  hints: () => Res<Record<string, { email: string; password: boolean; pin: boolean }>>
  forget: (key?: string) => Res<boolean>
  secure: () => Res<boolean>
  read?: (o: { key: string; start: string; url: string; publicPages: { path: string; text: string }[] }) => Res<{ pages: ScannedPage[]; setup: string; routes?: string[] }>
  onProgress?: (cb: (p: { pages: number; title: string }) => void) => () => void
}
export const accessBridge = (desktop as unknown as { access?: AccessBridge } | undefined)?.access

/** Signs every type out and forgets their saved details. */
export async function forgetAllSignIns() {
  await accessBridge?.forget().catch(() => {})
  // A team member only signs out here. What the team learned about the website stays.
  if (useStore.getState().account?.team?.role === 'member') { useAccess.setState((s) => ({ types: s.types.map((t) => ({ ...t, signedIn: false })) })); return }
  useAccess.getState().reset()
}

// A new business (e.g. after "Reset everything" and signing up again) starts with no sign-ins.
useStore.subscribe((s, prev) => {
  const id = s.business?.id
  if (id === prev.business?.id) return
  const a = useAccess.getState()
  if (a.businessId && a.businessId !== id) { accessBridge?.forget().catch(() => {}); a.reset() }
})

/** Does this tool need the first-run setup before its pages show? */
export function needsSetup(toolId: string, a = useAccess.getState(), businessId = useStore.getState().business?.id) {
  // Marketing AI works from the business details and website scan alone, so it needs no sign-in setup.
  if (toolId === 'marketing') return false
  const fresh = a.businessId !== businessId || a.status === 'new'
  if (fresh) return true
  return toolId === 'support' && !a.toolSteps.support
}
