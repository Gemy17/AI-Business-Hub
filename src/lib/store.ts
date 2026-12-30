import { create } from 'zustand'
import { persist } from 'zustand/middleware'
import type { Business, Notification, Settings, ThemePref, User } from './types'

/*
 * App data, saved on this computer and shared online with the business's team (see sync.ts).
 * Only real information the person enters is stored: no sample data.
 */

export const useSubscription = (toolId: string) => useStore((s) => s.subscriptions.find((x) => x.toolId === toolId))
export const useIsPinned = (toolId: string, widgetId: string) => useStore((s) => s.pinned.some((p) => p.toolId === toolId && p.widgetId === widgetId))

export const uid = () => Math.random().toString(36).slice(2, 10)

/** The business this person's online account belongs to. */
export interface TeamRef { businessId: string; businessName: string; role: 'owner' | 'member' }
/** `token` is this computer's key to the online account. Without it the account is only on this computer (older Hubs). */
export interface Account { user: User; passwordHash: string; token?: string; team?: TeamRef }

export interface Subscription {
  toolId: string
  status: 'trial' | 'active'
  startedAt: string
  trialEndsAt: string
  /** Trial reminders already sent ('3days', 'ended'). */
  reminded?: string[]
}
export interface Pin { toolId: string; widgetId: string }
const TRIAL_DAYS = 14

interface State {
  account?: Account
  signedIn: boolean
  onboarded: boolean
  introSeen: boolean
  business?: Business
  notifications: Notification[]
  /** Tools the person asked to hear about when they launch. */
  waitlist: string[]
  /** Tools this business has started (free trial or paid). */
  subscriptions: Subscription[]
  /** Tool widgets pinned to the main dashboard, in order. */
  pinned: Pin[]
  settings: Settings
  /** Shown once on the setup screen, e.g. after leaving a team. */
  notice?: string

  /** fresh: someone else's account was on this computer, so start with nothing of theirs. */
  signUp: (name: string, email: string, password: string, fresh?: boolean, online?: { id: string; token: string }) => void
  logIn: (email: string, password: string) => boolean
  /** Stand-in until real sign-in: sets a new password when the email matches this computer's account. */
  resetPassword: (email: string, password: string) => boolean
  logOut: () => void
  seeIntro: () => void
  completeOnboarding: (b: Omit<Business, 'id' | 'createdAt' | 'notes'> & { id?: string }, interested: string[]) => void
  updateBusiness: (patch: Partial<Business>) => void
  updateUser: (patch: Partial<User>) => void
  toggleWaitlist: (toolId: string) => void
  startTrial: (toolId: string) => void
  markReminded: (toolId: string, key: string) => void
  togglePin: (toolId: string, widgetId: string) => void
  /** Any tool can post to the dashboard with this. */
  notify: (n: Omit<Notification, 'id' | 'createdAt' | 'read'>) => void
  markRead: (id: string) => void
  markAllRead: () => void
  dismiss: (id: string) => void
  setTheme: (t: ThemePref) => void
  setSetting: <K extends keyof Settings>(k: K, v: Settings[K]) => void
  resetEverything: () => void
}

// Stand-in until real sign-in is connected. Not real security.
export const hash = (s: string) => {
  let h = 0
  for (let i = 0; i < s.length; i++) h = (Math.imul(31, h) + s.charCodeAt(i)) | 0
  return String(h)
}

export const passwordFits = (a: Account | undefined, email: string, password: string) =>
  !!a && a.user.email === email.trim().toLowerCase() && a.passwordHash === hash(password)

export const initial = {
  account: undefined,
  signedIn: false,
  onboarded: false,
  introSeen: false,
  business: undefined,
  notifications: [] as Notification[],
  waitlist: [] as string[],
  subscriptions: [] as Subscription[],
  pinned: [] as Pin[],
  settings: { theme: 'system', emailUpdates: true } as Settings,
  notice: undefined as string | undefined,
}

export const useStore = create<State>()(
  persist(
    (set, get) => ({
      ...initial,

      signUp: (name, email, password, fresh, online) =>
        set({
          ...(fresh ? { ...initial, settings: get().settings } : {}),
          account: { token: online?.token, user: { id: online?.id ?? uid(), name, email: email.trim().toLowerCase(), provider: 'email' }, passwordHash: hash(password) },
          signedIn: true,
          onboarded: false,
          introSeen: true,
        }),
      logIn: (email, password) => {
        if (!passwordFits(get().account, email, password)) return false
        set({ signedIn: true })
        return true
      },
      resetPassword: (email, password) => {
        const a = get().account
        if (!a || a.user.email !== email.trim().toLowerCase()) return false
        set({ account: { ...a, passwordHash: hash(password) } })
        return true
      },
      logOut: () => set({ signedIn: false }),
      seeIntro: () => set({ introSeen: true }),

      completeOnboarding: (b, interested) => {
        const business: Business = { ...b, id: b.id || uid(), createdAt: new Date().toISOString(), notes: '' }
        set({
          business,
          onboarded: true,
          notice: undefined,
          waitlist: interested,
          notifications: [{
            id: uid(), toolId: 'hub', createdAt: new Date().toISOString(), read: false, kind: 'success',
            title: `${business.name} is set up`,
            body: 'Your business profile is saved. When your AI tools launch, they’ll already know your business.',
            link: '/settings/business',
          }],
        })
      },

      updateBusiness: (patch) => set((s) => (s.business ? { business: { ...s.business, ...patch } } : {})),
      updateUser: (patch) => set((s) => (s.account ? { account: { ...s.account, user: { ...s.account.user, ...patch } } } : {})),
      toggleWaitlist: (id) => set((s) => ({ waitlist: s.waitlist.includes(id) ? s.waitlist.filter((x) => x !== id) : [...s.waitlist, id] })),

      startTrial: (toolId) => {
        if (get().subscriptions.some((x) => x.toolId === toolId)) return
        const now = Date.now()
        set((s) => ({ subscriptions: [...s.subscriptions, { toolId, status: 'trial', startedAt: new Date(now).toISOString(), trialEndsAt: new Date(now + TRIAL_DAYS * 86_400_000).toISOString() }] }))
      },
      markReminded: (toolId, key) => set((s) => ({ subscriptions: s.subscriptions.map((x) => (x.toolId === toolId ? { ...x, reminded: [...(x.reminded ?? []), key] } : x)) })),
      togglePin: (toolId, widgetId) =>
        set((s) => ({
          pinned: s.pinned.some((p) => p.toolId === toolId && p.widgetId === widgetId)
            ? s.pinned.filter((p) => !(p.toolId === toolId && p.widgetId === widgetId))
            : [...s.pinned, { toolId, widgetId }],
        })),

      notify: (n) => set((s) => ({ notifications: [{ ...n, id: uid(), createdAt: new Date().toISOString(), read: false }, ...s.notifications] })),
      markRead: (id) => set((s) => ({ notifications: s.notifications.map((n) => (n.id === id ? { ...n, read: true } : n)) })),
      markAllRead: () => set((s) => ({ notifications: s.notifications.map((n) => ({ ...n, read: true })) })),
      dismiss: (id) => set((s) => ({ notifications: s.notifications.filter((n) => n.id !== id) })),

      setTheme: (theme) => set((s) => ({ settings: { ...s.settings, theme } })),
      setSetting: (k, v) => set((s) => ({ settings: { ...s.settings, [k]: v } })),
      resetEverything: () => set({ ...initial }),
    }),
    {
      name: 'abh-store',
      version: 3,
      // Version 1 held sample data: drop it, keep what the person entered.
      migrate: (old: unknown, version: number) => {
        const o = (old ?? {}) as Record<string, unknown>
        const fixBiz = (b: unknown) => (b ? { industry: 'Building & construction', about: '', ...(b as object) } : b)
        if (version >= 2) return { subscriptions: [], pinned: [], ...o, business: fixBiz(o.business) } as unknown as State
        const { employees: _e, finances: _f, subscriptions: _s, payment: _p, ...rest } = o
        void _e; void _f; void _s; void _p
        const notifications = Array.isArray(rest.notifications) ? (rest.notifications as Notification[]).filter((n) => n.toolId === 'hub') : []
        return { ...rest, business: fixBiz(rest.business), notifications, subscriptions: [], pinned: [] } as unknown as State
      },
    },
  ),
)

/**
 * Everything the business has told us, as plain text for an AI tool:
 * profile, the owner's own notes, and the pages read from their website.
 */
export function businessKnowledge(b = useStore.getState().business): string {
  if (!b) return ''
  const lines = [
    `Business: ${b.name}`,
    `Industry: ${b.industry}`,
    b.about && `What it does: ${b.about}`,
    b.state && `Based in: ${b.state === 'AUS' ? 'Australia-wide' : b.state === 'INTL' ? 'outside Australia' : b.state}`,
    b.abn && `ABN: ${b.abn}`,
    b.notes && `Owner's notes:\n${b.notes}`,
  ].filter(Boolean)
  const site = b.website?.pages.map((p) => `--- ${p.title || p.url} (${p.url}) ---\n${p.text}`).join('\n\n')
  return lines.join('\n') + (site ? `\n\nWebsite (${b.website!.url}):\n${site}` : '')
}
