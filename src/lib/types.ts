// Shared data model. Every tool will read and write the SAME business record,
// so what one tool learns, the others know too.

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
  /** e.g. 'Building & construction', 'Online platform or marketplace' */
  industry: string
  /** What the business does, in the owner's words. */
  about: string
  /** Only for building businesses. */
  buildTypes: string[]
  teamSize: string
  helpWith: string[]
  currentTools: string[]
  createdAt: string
  /** Extra info the owner writes in their own words; every tool's AI will read it. */
  notes: string
}

export interface Notification {
  id: string
  toolId: string // 'hub' or a tool id
  title: string
  body: string
  createdAt: string
  read: boolean
  /** In-app path that "Open" goes to. */
  link?: string
  kind?: 'action' | 'info' | 'success'
}

export interface Settings {
  theme: ThemePref
  emailUpdates: boolean
}
