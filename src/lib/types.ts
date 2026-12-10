// Shared data model. Every tool reads and writes the SAME business record,
// so e.g. Support AI can see staff that Bookkeeping AI knows about.

export type ThemePref = 'light' | 'dark' | 'system'

export interface User {
  id: string
  name: string
  email: string
  provider: 'email' | 'google'
}

export interface Business {
  id: string
  name: string
  abn: string
  state: string
  logo?: string // data URL
  buildTypes: string[]
  teamSize: string
  helpWith: string[]
  currentTools: string[]
  createdAt: string
  // Extra info the owner adds in their own words; every tool's AI reads it.
  notes: string
}

export interface Employee {
  id: string
  name: string
  role: string
  email?: string
  phone?: string
  startDate?: string
  tfnProvided?: boolean
  superFund?: string
  bankProvided?: boolean
}

export interface MonthFigure {
  month: string // e.g. "2026-07"
  revenue: number
  expenses: number
}

export interface Notification {
  id: string
  toolId: string // 'hub' or a tool id
  title: string
  body: string
  createdAt: string
  read: boolean
  /** In-app path the "Show more" button opens, e.g. /tools/bookkeeping/staff?focus=e1 */
  link?: string
  kind?: 'action' | 'info' | 'success'
}

export interface Subscription {
  toolId: string
  status: 'trial' | 'active'
  startedAt: string
  trialEndsAt: string
}

export interface PaymentMethod {
  brand: string
  last4: string
  expiry: string
}

export interface Settings {
  theme: ThemePref
  emailUpdates: boolean
  pushNotifications: boolean
}
