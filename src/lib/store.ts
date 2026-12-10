import { create } from 'zustand'
import { persist } from 'zustand/middleware'
import type { Business, Employee, MonthFigure, Notification, PaymentMethod, Settings, Subscription, ThemePref, User } from './types'
import { demoEmployees, demoFinances, demoNotifications } from './demo'

/*
 * Local data layer.
 * For now everything lives on this device (localStorage) with demo data, so the
 * app works with no server. The shape matches the future cloud database
 * (one record per business, shared by every tool), so swapping this file for a
 * real backend later doesn't change any screen.
 */

export const uid = () => Math.random().toString(36).slice(2, 10)
const DAY = 86_400_000

interface Account { user: User; passwordHash: string }

interface State {
  account?: Account
  signedIn: boolean
  onboarded: boolean
  introSeen: boolean
  business?: Business
  employees: Employee[]
  finances: MonthFigure[]
  notifications: Notification[]
  subscriptions: Subscription[]
  payment?: PaymentMethod
  waitlist: string[]
  settings: Settings

  // auth
  signUp: (name: string, email: string, password: string, provider?: User['provider']) => void
  logIn: (email: string, password: string) => boolean
  logOut: () => void
  seeIntro: () => void

  // onboarding
  completeOnboarding: (b: Omit<Business, 'id' | 'createdAt' | 'notes'>, tools: string[], payment?: PaymentMethod) => void

  // business
  updateBusiness: (patch: Partial<Business>) => void
  updateEmployee: (id: string, patch: Partial<Employee>) => void

  // tools
  startTrial: (toolId: string) => void
  removeTool: (toolId: string) => void
  joinWaitlist: (toolId: string) => void

  // notifications (any tool can post)
  notify: (n: Omit<Notification, 'id' | 'createdAt' | 'read'>) => void
  markRead: (id: string) => void
  markAllRead: () => void

  setTheme: (t: ThemePref) => void
  setSetting: <K extends keyof Settings>(k: K, v: Settings[K]) => void
  resetEverything: () => void
}

// Not real security: this is a stand-in until real sign-in is connected.
const hash = (s: string) => {
  let h = 0
  for (let i = 0; i < s.length; i++) h = (Math.imul(31, h) + s.charCodeAt(i)) | 0
  return String(h)
}

const initial = {
  account: undefined,
  signedIn: false,
  onboarded: false,
  introSeen: false,
  business: undefined,
  employees: [] as Employee[],
  finances: [] as MonthFigure[],
  notifications: [] as Notification[],
  subscriptions: [] as Subscription[],
  payment: undefined,
  waitlist: [] as string[],
  settings: { theme: 'system', emailUpdates: true, pushNotifications: true } as Settings,
}

export const useStore = create<State>()(
  persist(
    (set, get) => ({
      ...initial,

      signUp: (name, email, password, provider = 'email') =>
        set({
          account: { user: { id: uid(), name, email: email.trim().toLowerCase(), provider }, passwordHash: hash(password) },
          signedIn: true,
          onboarded: false,
          introSeen: true,
        }),

      logIn: (email, password) => {
        const a = get().account
        if (!a || a.user.email !== email.trim().toLowerCase() || a.passwordHash !== hash(password)) return false
        set({ signedIn: true })
        return true
      },

      logOut: () => set({ signedIn: false }),
      seeIntro: () => set({ introSeen: true }),

      completeOnboarding: (b, tools, payment) => {
        const now = Date.now()
        const business: Business = { ...b, id: uid(), createdAt: new Date(now).toISOString(), notes: '' }
        const subscriptions: Subscription[] = tools.map((toolId) => ({
          toolId,
          status: 'trial',
          startedAt: new Date(now).toISOString(),
          trialEndsAt: new Date(now + 14 * DAY).toISOString(),
        }))
        const firstName = get().account?.user.name.split(' ')[0] ?? 'there'
        set({
          business,
          subscriptions,
          payment,
          onboarded: true,
          employees: demoEmployees(),
          finances: demoFinances(),
          notifications: demoNotifications(tools, firstName),
        })
      },

      updateBusiness: (patch) => set((s) => (s.business ? { business: { ...s.business, ...patch } } : {})),
      updateEmployee: (id, patch) =>
        set((s) => ({ employees: s.employees.map((e) => (e.id === id ? { ...e, ...patch } : e)) })),

      startTrial: (toolId) => {
        if (get().subscriptions.some((s) => s.toolId === toolId)) return
        const now = Date.now()
        set((s) => ({
          subscriptions: [
            ...s.subscriptions,
            { toolId, status: 'trial', startedAt: new Date(now).toISOString(), trialEndsAt: new Date(now + 14 * DAY).toISOString() },
          ],
        }))
      },
      removeTool: (toolId) => set((s) => ({ subscriptions: s.subscriptions.filter((x) => x.toolId !== toolId) })),
      joinWaitlist: (toolId) => set((s) => ({ waitlist: s.waitlist.includes(toolId) ? s.waitlist : [...s.waitlist, toolId] })),

      notify: (n) =>
        set((s) => ({
          notifications: [{ ...n, id: uid(), createdAt: new Date().toISOString(), read: false }, ...s.notifications],
        })),
      markRead: (id) => set((s) => ({ notifications: s.notifications.map((n) => (n.id === id ? { ...n, read: true } : n)) })),
      markAllRead: () => set((s) => ({ notifications: s.notifications.map((n) => ({ ...n, read: true })) })),

      setTheme: (theme) => set((s) => ({ settings: { ...s.settings, theme } })),
      setSetting: (k, v) => set((s) => ({ settings: { ...s.settings, [k]: v } })),
      resetEverything: () => set({ ...initial }),
    }),
    { name: 'abh-store', version: 1 },
  ),
)

/** Convenience: is this tool in the business's "My tools"? */
export const useHasTool = (toolId: string) => useStore((s) => s.subscriptions.some((x) => x.toolId === toolId))
