import type { StoreApi } from 'zustand'
import { create } from 'zustand'
import { useAccess } from './access'
import { useManagers } from './managers'
import { eq, merge3 } from './merge'
import { useStore, type TeamRef } from './store'
import type { Business, Notification } from './types'
import { useMkt } from '@/tools/marketing/store'
import { useVp } from '@/tools/pulse/api'
import { useSupport } from '@/tools/support/api'
import { useTa } from '@/tools/tutorial/api'

/*
 * Keeps the business the same on every computer in its team. Each part of the Hub's saved data (the business, pinned
 * widgets, each tool's data) is one row online. This sends what changed here, and brings in what changed elsewhere.
 * Works offline: changes wait on this computer and are combined with everyone else's later (merge.ts).
 *
 * Never shared: passwords and website sign-ins, linked Canva and social accounts (each computer links its own),
 * light or dark mode, and half-built tutorials.
 */

export const API_URL: string = import.meta.env.VITE_TEAM_API || 'https://jclxybujlsmbaevxpdim.supabase.co/functions/v1/team'
const MARK = 'abh-tools-owner' // see toolScope.ts

export class TeamError extends Error { constructor(msg: string, public code = '') { super(msg) } }
export async function teamApi<T = any>(action: string, data: Record<string, unknown> = {}): Promise<T> {
  let res: Response
  try {
    res = await fetch(API_URL, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ action, token: useStore.getState().account?.token, ...data }), signal: AbortSignal.timeout(45_000) })
  } catch { throw new TeamError('Can’t reach the Hub’s online service. Check your internet connection.', 'OFFLINE') }
  const body = await res.json().catch(() => ({}))
  if (!res.ok) throw new TeamError(body.error || 'The Hub’s online service isn’t answering. Please try again soon.', body.code || (body.error ? '' : 'OFFLINE'))
  return body as T
}

// ---------- what is shared ----------
type AnyStore = StoreApi<any>
interface Part { key: string; store: AnyStore; /** Not right now: half-finished here. */ wait?: () => boolean; raw?: (s: any) => unknown; get: (s: any) => unknown; put: (s: any, v: any) => object }

const field = (name: string, store: AnyStore, f: string): Part => ({ key: `${name}/${f}`, store, raw: (s) => s[f], get: (s) => s[f], put: (_s, v) => ({ [f]: v ?? undefined }) })
const fieldsOf = (store: AnyStore) => Object.entries(store.getState()).filter(([, v]) => typeof v !== 'function').map(([k]) => k)
/** The types of website users, without whether (and how) this computer is signed in as them. */
const shareTypes = (types: any[] = []) => types.map(({ signedIn: _s, skipped: _k, password: _p, ...t }) => t)
const localTypes = (types: any[] = [], mine: any[] = [], extra: object = {}) => types.map((t) => { const m = mine.find((x) => x.name === t.name); return { ...extra, ...t, signedIn: m?.signedIn ?? false, ...(m?.skipped ? { skipped: true } : {}), ...(m?.password ? { password: m.password } : {}) } })
/** One row for a whole small store. Things missing from the shared copy are cleared here too. */
const whole = (name: string, store: AnyStore, local: string[], types?: object): Part => ({
  key: `${name}/all`, store,
  get: (s) => Object.fromEntries(Object.entries(s).filter(([k, v]) => typeof v !== 'function' && !local.includes(k)).map(([k, v]) => [k, types && k === 'types' ? shareTypes(v as any[]) : v])),
  put: (s, v) => {
    const cleared = Object.fromEntries(fieldsOf(store).filter((k) => !local.includes(k) && !(k in v)).map((k) => [k, store.getInitialState()[k]]))
    return { ...cleared, ...v, ...(types ? { types: localTypes(v.types, s.types, types) } : {}) }
  },
})

const MKT_LOCAL = ['accounts', 'keepRunning']
function parts(keys: string[] = []): Part[] {
  const mktFields = new Set([...fieldsOf(useMkt), ...keys.filter((k) => k.startsWith('abh-marketing/')).map((k) => k.split('/')[1]!)])
  return [
    ...['business', 'notifications', 'waitlist', 'subscriptions', 'pinned'].map((f) => field('abh-store', useStore, f)),
    { key: 'abh-store/look', store: useStore, get: (s) => s.settings.design, put: (s, v) => ({ settings: { ...s.settings, design: v ?? undefined } }) },
    // Signing in again (or a teammate signing in on their own computer) is only shared once it's finished.
    { ...whole('abh-access', useAccess, [], {}), wait: () => useAccess.getState().status === 'new' },
    whole('abh-support-ai', useSupport, []),
    whole('abh-tutorial-ai', useTa, ['draft', 'editing'], { password: '' }),
    whole('abh-visitor-pulse', useVp, []),
    ...['off', 'support', 'tutorial'].map((f) => field('abh-managers', useManagers, f)),
    ...[...mktFields].filter((f) => !MKT_LOCAL.includes(f) && typeof (useMkt.getState() as any)[f] !== 'function').map((f) => field('abh-marketing', useMkt, f)),
  ]
}

/** Plain data, exactly as the database will keep it (it refuses empty characters and half emojis). */
const plain = (v: unknown): any => JSON.parse(JSON.stringify(v ?? null, (_k, x) => (typeof x === 'string' ? ((x as any).toWellFormed?.() ?? x).replace(/\u0000/g, '') : x)))

/** Two Hubs can announce the same news. Keep the first. */
function oneOfEach(list: Notification[]) {
  const same = (a: Notification, b: Notification) => a.toolId === b.toolId && a.title === b.title && a.body === b.body && a.link === b.link && Math.abs(+new Date(a.createdAt) - +new Date(b.createdAt)) < 10 * 60_000
  const first = (a: Notification, b: Notification) => a.createdAt < b.createdAt || (a.createdAt === b.createdAt && a.id < b.id)
  return list.filter((n) => !list.some((o) => o.id !== n.id && same(n, o) && first(o, n)))
}

function combine(key: string, base: any, mine: any, theirs: any) {
  // Both set the same tool up at the same moment: use the one that was saved first, never a mix of two.
  if (mine?.secret && theirs?.secret && mine.secret !== theirs.secret && !base?.secret) return theirs
  const out = merge3(base, mine, theirs)
  return key === 'abh-store/notifications' && Array.isArray(out) ? oneOfEach(out as Notification[]) : out
}

// ---------- the last copy everyone agreed on, kept in the app's own small database ----------
interface Doc { key: string; value: any; version: number }
let base = new Map<string, Doc>()
let baseFor = ''
const seen = new Map<string, unknown>()

const idb = () => new Promise<IDBDatabase>((ok, no) => { const r = indexedDB.open('abh-sync', 1); r.onupgradeneeded = () => r.result.createObjectStore('docs', { keyPath: 'key' }); r.onsuccess = () => ok(r.result); r.onerror = () => no(r.error) })
async function withDocs<T>(mode: IDBTransactionMode, fn: (s: IDBObjectStore) => IDBRequest<T> | void): Promise<T | undefined> {
  const d = await idb()
  try {
    return await new Promise((ok, no) => { const t = d.transaction('docs', mode); const r = fn(t.objectStore('docs')); t.oncomplete = () => ok(r ? r.result : undefined); t.onerror = () => no(t.error); t.onabort = () => no(t.error) })
  } finally { d.close() }
}
async function loadBase(businessId: string) {
  if (baseFor === businessId) return
  const all = (await withDocs<Doc[]>('readonly', (s) => s.getAll())) ?? []
  const mine = all.find((d) => d.key === '#business')?.value === businessId
  if (!mine) await withDocs('readwrite', (s) => { s.clear(); s.put({ key: '#business', value: businessId, version: 0 }) })
  base = new Map(mine ? all.filter((d) => d.key !== '#business').map((d) => [d.key, d]) : [])
  seen.clear()
  baseFor = businessId
}
const remember = async (docs: Doc[]) => { for (const d of docs) base.set(d.key, d); if (docs.length) await withDocs('readwrite', (s) => { for (const d of docs) s.put(d) }) }
async function forgetBase() { base = new Map(); baseFor = ''; seen.clear(); await withDocs('readwrite', (s) => { s.clear() }).catch(() => {}) }

// ---------- keeping in step ----------
export const useSyncState = create<{ at?: number; error?: string }>(() => ({}))
let stopped = false
let applying = false
let running: Promise<boolean> | null = null

function apply(p: Part, value: unknown) {
  applying = true
  try { p.store.setState(p.put(p.store.getState(), value)) } finally { applying = false }
}

/** Brings one online row into this computer, keeping changes made here that haven't been sent yet. */
function bringIn(p: Part, theirs: Doc) {
  const mine = plain(p.get(p.store.getState()))
  const merged = plain(combine(p.key, base.get(p.key)?.value, mine, theirs.value))
  if (!eq(merged, mine)) apply(p, merged)
}

const team = () => useStore.getState().account?.team
const setTeam = (t?: TeamRef) => useStore.setState((s) => (s.account ? { account: { ...s.account, team: t } } : {}))

async function once(): Promise<boolean> {
  const s = useStore.getState()
  if (stopped || !s.signedIn || !s.onboarded || !s.business || !s.account) return true
  if (!s.account.token) return true // an older account that is only on this computer
  try {
    if (!s.account.team) {
      const r = await teamApi<{ team: TeamRef }>('business.create', { id: s.business.id, name: s.business.name })
      setTeam(r.team)
    }
    const businessId = team()!.businessId
    if (useStore.getState().business?.id !== businessId) return false
    await loadBase(businessId)
    const { docs } = await teamApi<{ docs: Doc[] }>('sync.pull', { businessId, versions: Object.fromEntries([...base].map(([k, d]) => [k, d.version])) })
    if (stopped) return false
    const list = parts([...base.keys(), ...docs.map((d) => d.key)])
    for (const d of docs) { const p = list.find((x) => x.key === d.key); if (p) bringIn(p, d) }
    await remember(docs)
    for (const p of list) {
      if (p.wait?.()) continue
      for (let i = 0; i < 4; i++) {
        if (stopped) return false
        const raw = p.raw?.(p.store.getState())
        if (p.raw && base.has(p.key) && seen.get(p.key) === raw && seen.has(p.key)) break
        const mine = plain(p.get(p.store.getState()))
        const b = base.get(p.key)
        if (b ? eq(mine, b.value) : mine === null) { if (p.raw && b) seen.set(p.key, raw); break }
        const r = await teamApi<{ version?: number; conflict?: Doc | null }>('sync.push', { businessId, key: p.key, value: mine, base: b?.version ?? 0 })
        if (r.version) { await remember([{ key: p.key, value: mine, version: r.version }]); continue }
        if (stopped) return false
        // Someone else saved first: combine, then try again.
        if (r.conflict) { bringIn(p, r.conflict); await remember([r.conflict]) }
      }
    }
    useSyncState.setState({ at: Date.now(), error: undefined })
    return true
  } catch (e) {
    const code = (e as TeamError).code
    if (stopped) return false
    if (code === 'NO_TEAM' && team()) { await leftTeam(`You’re no longer in ${team()!.businessName || 'that'}’s team.`); return false }
    if (code === 'SIGNED_OUT') { useStore.setState((x) => ({ signedIn: false, account: x.account && { ...x.account, token: undefined } })); return false }
    useSyncState.setState({ error: (e as Error).message })
    return false
  }
}

/** Sends and fetches everything now. True when this computer is up to date (or isn't part of a team). */
export function syncNow(): Promise<boolean> {
  running ??= once().finally(() => { running = null })
  return running
}

let started = false
export function startSync() {
  if (started) return
  started = true
  let last = 0, active = Date.now(), timer: ReturnType<typeof setTimeout> | undefined
  const go = () => { last = Date.now(); syncNow() }
  const soon = () => { if (applying) return; clearTimeout(timer); timer = setTimeout(go, 900) }
  for (const s of [useStore, useAccess, useSupport, useTa, useVp, useManagers, useMkt] as AnyStore[]) s.subscribe(soon)
  for (const e of ['pointerdown', 'keydown'] as const) window.addEventListener(e, () => { active = Date.now() })
  window.addEventListener('focus', () => { active = Date.now(); if (Date.now() - last > 3000) go() })
  // Every 8 seconds while someone is using the Hub, once a minute when it's in the background.
  setInterval(() => { const quiet = document.hidden || Date.now() - active > 5 * 60_000; if (Date.now() - last >= (quiet ? 60_000 : 8000)) go() }, 2000)
  go()
}

/** Stops for good (until the screens restart), before this computer's data is cleared: clearing must never reach the team. */
export async function stopSync() { stopped = true; await forgetBase() }

/** True when this computer should do a job that must only happen once for the whole team. */
export async function claimJob(key: string) {
  if (!team()) return true
  try { return (await teamApi<{ yours: boolean }>('job.claim', { key })).yours } catch { return false }
}
export async function finishJob(key: string, ok: boolean) { if (team()) await teamApi('job.finish', { key, ok }).catch(() => {}) }

// ---------- joining and leaving ----------
/** Loads the team's business onto this computer, then restarts the screens on the dashboard. */
export async function openTeam() {
  const t = team()
  if (!t) throw new TeamError('You’re not in a team yet.')
  await running?.catch(() => {})
  const { docs } = await teamApi<{ docs: Doc[] }>('sync.pull', { businessId: t.businessId, versions: {} })
  const biz = docs.find((d) => d.key === 'abh-store/business')?.value as Business | undefined
  if (!biz) throw new TeamError('The business is still being saved online. Ask the owner to open their Hub, then try again.')
  await forgetBase()
  await loadBase(t.businessId)
  applying = true
  try {
    localStorage.setItem(MARK, t.businessId)
    for (const s of [useAccess, useSupport, useTa, useVp, useManagers, useMkt] as AnyStore[]) s.setState(s.getInitialState(), true)
  } finally { applying = false }
  const list = parts(docs.map((d) => d.key))
  for (const p of list) { const d = docs.find((x) => x.key === p.key); if (d) apply(p, d.value) }
  await remember(docs)
  const { buildTheme } = await import('./theme')
  const s = useStore.getState()
  const look = s.settings.design === 'business' && biz.brand ? buildTheme(biz.brand) : null
  if (look) s.setTheme(look.native)
  useStore.setState({ onboarded: true, signedIn: true, notice: undefined })
  location.hash = '#/'
  location.reload()
}

/** Not in the team any more: its business and tools go from this computer. The person's own account stays. */
export async function leftTeam(notice: string) {
  stopped = true // not stopSync(): this can be called from inside a running sync
  const { clearToolDataForNewAccount } = await import('./wipe')
  const { initial } = await import('./store')
  const s = useStore.getState()
  const last = s.business?.id
  // The business goes right before the restart, so the open page never has to draw without it.
  await clearToolDataForNewAccount(last, () => useStore.setState({ ...initial, settings: { ...s.settings, design: 'hub' }, introSeen: true, signedIn: true, account: s.account && { ...s.account, team: undefined }, notice }))
}
