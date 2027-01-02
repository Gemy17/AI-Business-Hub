import { create } from 'zustand'
import { persist } from 'zustand/middleware'
import type { GoalKind, Pillar } from './kb/playbooks'

/*
 * Marketing AI's saved data, on this computer, for this business only (lib/toolScope.ts wipes it when the
 * business on this computer changes). Nothing here is ever sent to another business.
 */

export type Network = 'facebook' | 'instagram' | 'google' | 'x' | 'reddit' | 'youtube' | 'tiktok'
export const NETWORKS: Network[] = ['facebook', 'instagram', 'google', 'x', 'reddit', 'youtube', 'tiktok']
export const NETWORK_NAME: Record<Network, string> = {
  facebook: 'Facebook', instagram: 'Instagram', google: 'Google Business', x: 'X (Twitter)', reddit: 'Reddit', youtube: 'YouTube', tiktok: 'TikTok',
}

export type MiniId = 'brain' | 'brand' | 'goals' | 'calendar' | 'writer' | 'design' | 'flyer' | 'reviews' | 'google' | 'social'
  | 'posts' | 'email' | 'offers' | 'leads' | 'ads' | 'video' | 'comments' | 'referrals' | 'pages' | 'seo' | 'trends' | 'results'

/** The 6 main tools: each has its own page and an on/off switch. Everything else is built in. */
export type MainId = 'posts' | 'reviews' | 'email' | 'offers' | 'leads' | 'ads'
export const MAIN_IDS: MainId[] = ['posts', 'reviews', 'email', 'offers', 'leads', 'ads']

export interface Contact { id: string; name: string; email: string; phone: string; addedAt: string; /** They said yes to hearing from the business. */ consent: boolean }
export type CampaignKind = 'news' | 'offer' | 'thanks' | 'comeback' | 'reminder' | 'event'
export interface Campaign { id: string; kind: CampaignKind; channel: 'email' | 'sms'; subject: string; body: string; at: string; sentTo: number }
export type OfferKind = 'percent' | 'first' | 'bundle' | 'season' | 'free-extra'
export interface Offer { id: string; kind: OfferKind; title: string; details: string; terms: string; ends: string; code: string; createdAt: string; active: boolean }
export interface Referral { give: string; get: string; code: string; on: boolean }
export type LeadStatus = 'new' | 'talking' | 'won' | 'lost'
export interface Lead { id: string; name: string; contact: string; what: string; source: WinSource; status: LeadStatus; at: string; next?: string; notes: string; followUps: number }
export interface Competitor { id: string; name: string; url: string; note: string }

export type PostStatus = 'draft' | 'waiting' | 'approved' | 'posted' | 'failed' | 'skipped'
export interface PostResult { network: Network; ok: boolean; url?: string; error?: string; at: string; manual?: boolean }
export interface Check { verdict: 'good' | 'fixed' | 'unsure'; notes: string[]; at: string; sig: string }

export interface Post {
  id: string
  createdAt: string
  pillar: Pillar
  /** The main words. Each network gets its own version of these (social/format.ts). */
  text: string
  /** YouTube and Reddit need a title. */
  title?: string
  /** The owner's own edits for one network. */
  edits?: Partial<Record<Network, string>>
  networks: Network[]
  /** When to post (ISO). */
  when: string
  status: PostStatus
  designId?: string
  /** A video the owner picked, for YouTube and TikTok. Full path on this computer. */
  video?: string
  from: MiniId
  event?: string
  template?: string
  results?: PostResult[]
  check?: Check
  /** What the owner asked for in the chat, so it can be written again in different words. */
  topic?: string
  /** The owner asked for no hashtags, or no link, on this post. */
  noTags?: boolean
  noLink?: boolean
}

/** A chat where the owner builds and changes posts by typing (chat/engine.ts). */
export interface ChatMsg { id: string; at: string; who: 'you' | 'ai'; text: string; posts?: string[]; chips?: string[]; link?: { label: string; to: string }; photo?: boolean }
export interface Chat { id: string; title: string; createdAt: string; updatedAt: string; /** The post being worked on now. */ postId?: string; postIds: string[]; msgs: ChatMsg[] }

export type TaskKind = 'flyer' | 'reviews' | 'google' | 'other'
export interface Task { id: string; date: string; kind: TaskKind; title: string; done: boolean; from: MiniId }

export type DesignSize = 'square' | 'portrait' | 'story' | 'wide'
export interface Design {
  id: string
  createdAt: string
  template: string
  size: DesignSize
  headline: string
  sub: string
  /** A photo the owner added (shrunk JPEG data URL). */
  photo?: string
  photo2?: string
  /** Which brand colour leads: 0 main, 1 second, 2 dark, 3 light. */
  scheme: number
  check?: Check
  /** A finished picture from the owner's Canva (shrunk JPEG data URL). When set, it is the whole design. */
  image?: string
  /** The Canva design this was sent to or came from, so it can be opened and brought back again. */
  canva?: { id: string; edit: string; title?: string }
  /** Words on the button-style call to action (e.g. "Book online"). The website shows when it's empty. */
  cta?: string
  /** The owner's own design file (not from Canva). */
  own?: boolean
}

export type FlyerSize = 'A5' | 'A4' | 'DL' | 'A3'
export interface Flyer {
  id: string
  createdAt: string
  size: FlyerSize
  headline: string
  points: string[]
  offer: string
  qr: string
  contact: string
  photo?: string
  scheme: number
  copies: number
  area: string
  check?: Check
}

export interface ReviewAsk { id: string; name: string; contact: string; via: 'email' | 'sms' | 'copy'; at: string; reviewed?: boolean }

export interface Goal { kind: GoalKind; target: number; startedAt: string; logs: { at: string; n: number; note?: string }[] }

export type Voice = 'friendly' | 'professional' | 'fun' | 'calm'
export interface BrandKit {
  colors: string[]
  headFont: string
  bodyFont: string
  voice: Voice
  tagline: string
  /** The owner looked at the kit and said it's right. */
  confirmed: boolean
}

export type PostMode = 'approve' | 'auto'
export interface Account { linked: boolean; name?: string; mode: PostMode; target?: string; linkedAt?: string; error?: string }

/** Where a new customer or enquiry came from, as the owner tells it. Marketing AI does more of what works. */
export type WinSource = 'facebook' | 'instagram' | 'google' | 'reviews' | 'flyer' | 'word' | 'website' | 'tiktok' | 'other'
export const WIN_NAME: Record<WinSource, string> = { facebook: 'Facebook', instagram: 'Instagram', google: 'Google search or Maps', reviews: 'A review', flyer: 'A flyer or poster', word: 'Word of mouth', website: 'My website', tiktok: 'TikTok', other: 'Something else' }
export interface Win { id: string; at: string; source: WinSource }

export interface Pin { id: string; size: 's' | 'm' | 'l' }

export interface GbpProfile { review: string; hours: string; checklist: Record<string, boolean> }

interface MarketingState {
  /** The owner picked their business type (overrides the automatic match). */
  chosenType?: string
  area?: string
  link?: string
  offer?: string
  /** 0 = use the playbook's number. */
  perWeek: number
  posts: Post[]
  tasks: Task[]
  designs: Design[]
  flyers: Flyer[]
  reviews: ReviewAsk[]
  reviewMessage?: string
  goal?: Goal
  brand?: BrandKit
  accounts: Partial<Record<Network, Account>>
  /** Mini-tools the owner switched off. */
  off: Partial<Record<MiniId, boolean>>
  /** Refining AI managers the owner switched off (one per mini-tool). */
  managerOff: Partial<Record<MiniId, boolean>>
  /** "Do it all for me": plan, make and schedule every week without asking about the details. */
  auto: boolean
  /** Keep the Hub running in the system tray so scheduled posts still go out after the window is closed. */
  keepRunning: boolean
  pins: Pin[]
  pinsSet: boolean
  gbp: GbpProfile
  /** Weeks already planned (Monday dates, yyyy-mm-dd). */
  planned: string[]
  /** The first-time setup has been finished (or skipped). */
  setupDone: boolean
  /** Show every mini-tool and the detail pages (later the Pro plan). Basic shows Home, Posts, Flyers, Reviews. */
  pro: boolean
  /** New customers or enquiries the owner logged, with how they found the business. */
  wins: Win[]
  /** Which version of the setup this business finished. Bumped when the setup changes, so everyone sees the new one once. */
  setupVersion: number
  contacts: Contact[]
  campaigns: Campaign[]
  offers: Offer[]
  referral: Referral
  leads: Lead[]
  competitors: Competitor[]
  chats: Chat[]
  saveChat: (c: Chat) => void
  removeChat: (id: string) => void
  addWin: (source: WinSource) => void
  set: (p: Partial<MarketingState>) => void
  addPosts: (p: Post[]) => void
  updatePost: (id: string, p: Partial<Post>) => void
  removePost: (id: string) => void
  addTasks: (t: Task[]) => void
  updateTask: (id: string, p: Partial<Task>) => void
  removeTask: (id: string) => void
  saveDesign: (d: Design) => void
  removeDesign: (id: string) => void
  saveFlyer: (f: Flyer) => void
  removeFlyer: (id: string) => void
  addReview: (r: ReviewAsk) => void
  updateReview: (id: string, p: Partial<ReviewAsk>) => void
  setAccount: (n: Network, a: Partial<Account>) => void
  toggleMini: (id: MiniId, on: boolean) => void
  toggleManager: (id: MiniId, on: boolean) => void
  setPins: (p: Pin[]) => void
}

export const newId = () => Math.random().toString(36).slice(2, 10)

export const useMkt = create<MarketingState>()(
  persist(
    (set) => ({
      perWeek: 0,
      posts: [],
      tasks: [],
      designs: [],
      flyers: [],
      reviews: [],
      accounts: {},
      off: {},
      managerOff: {},
      auto: false,
      keepRunning: false,
      pins: [],
      pinsSet: false,
      gbp: { review: '', hours: '', checklist: {} },
      setupDone: false,
      pro: false,
      wins: [],
      setupVersion: 0,
      contacts: [],
      campaigns: [],
      offers: [],
      referral: { give: '', get: '', code: '', on: false },
      leads: [],
      competitors: [],
      chats: [],
      planned: [],
      set: (p) => set(p),
      saveChat: (c) => set((s) => ({ chats: [{ ...c, msgs: c.msgs.slice(-80) }, ...s.chats.filter((x) => x.id !== c.id)].slice(0, 40) })),
      removeChat: (id) => set((s) => ({ chats: s.chats.filter((x) => x.id !== id) })),
      addWin: (source) => set((s) => ({ wins: [{ id: newId(), at: new Date().toISOString(), source }, ...s.wins].slice(0, 2000) })),
      addPosts: (p) => set((s) => ({ posts: [...s.posts, ...p].slice(-600) })),
      updatePost: (id, p) => set((s) => ({ posts: s.posts.map((x) => (x.id === id ? { ...x, ...p } : x)) })),
      removePost: (id) => set((s) => ({ posts: s.posts.filter((x) => x.id !== id) })),
      addTasks: (t) => set((s) => ({ tasks: [...s.tasks, ...t].slice(-400) })),
      updateTask: (id, p) => set((s) => ({ tasks: s.tasks.map((x) => (x.id === id ? { ...x, ...p } : x)) })),
      removeTask: (id) => set((s) => ({ tasks: s.tasks.filter((x) => x.id !== id) })),
      saveDesign: (d) => set((s) => ({ designs: [d, ...s.designs.filter((x) => x.id !== d.id)].slice(0, 60) })),
      removeDesign: (id) => set((s) => ({ designs: s.designs.filter((x) => x.id !== id) })),
      saveFlyer: (f) => set((s) => ({ flyers: [f, ...s.flyers.filter((x) => x.id !== f.id)].slice(0, 30) })),
      removeFlyer: (id) => set((s) => ({ flyers: s.flyers.filter((x) => x.id !== id) })),
      addReview: (r) => set((s) => ({ reviews: [r, ...s.reviews].slice(0, 1000) })),
      updateReview: (id, p) => set((s) => ({ reviews: s.reviews.map((x) => (x.id === id ? { ...x, ...p } : x)) })),
      setAccount: (n, a) => set((s) => ({ accounts: { ...s.accounts, [n]: { linked: false, mode: 'approve', ...s.accounts[n], ...a } } })),
      toggleMini: (id, on) => set((s) => ({ off: { ...s.off, [id]: !on } })),
      toggleManager: (id, on) => set((s) => ({ managerOff: { ...s.managerOff, [id]: !on } })),
      setPins: (p) => set({ pins: p, pinsSet: true }),
    }),
    { name: 'abh-marketing', version: 1 },
  ),
)

export const useMiniOn = (id: MiniId) => useMkt((s) => !s.off[id])
export const useManagerOn = (id: MiniId) => useMkt((s) => !s.managerOff[id])
export const managerOn = (id: MiniId) => !useMkt.getState().managerOff[id]
