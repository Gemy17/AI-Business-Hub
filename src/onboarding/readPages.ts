import { desktop, type ScannedPage } from '@/lib/system'
import { accessBridge, useAccess, type AccessType } from '@/lib/access'
import { api as supportApi, useSupport } from '@/tools/support/api'
import { shareWithSupport } from './shareWithTools'

const urlFor = (site: string, p: string) => { try { return new URL(p || '/', /^https?:/i.test(site) ? site : 'https://' + site).href } catch { return site } }
const pathOf = (u: string) => { try { const x = new URL(u); return x.hash.startsWith('#/') ? x.hash.slice(1) : x.pathname } catch { return '' } }

/**
 * Reads every page one signed-in type of user can see (menus, tabs and the
 * site's own page addresses) and saves it to the shared store. No AI.
 * Returns how many in-app pages were found.
 */
export async function readType(t: AccessType, landed: string | undefined, onProgress?: (n: number, title: string) => void) {
  const a = useAccess.getState()
  const start = landed || (t.start_path ? urlFor(a.siteUrl, t.start_path) : a.siteUrl)
  let pages: ScannedPage[] = []
  let setup = ''
  let routes: string[] | undefined
  const fullReader = !!accessBridge?.read
  if (accessBridge?.read) {
    const off = accessBridge.onProgress?.((p) => onProgress?.(p.pages, p.title))
    const r = await accessBridge.read({ key: t.key, start, url: a.siteUrl, publicPages: a.publicPages.map((p) => ({ path: p.path, text: p.text })) })
    off?.()
    if (!r.ok) throw new Error(r.error)
    pages = r.result.pages
    setup = r.result.setup
    routes = r.result.routes
  } else if (desktop?.tutorial) {
    // Older desktop app: the simpler reader.
    const off = desktop.tutorial.onProgress((p) => onProgress?.(p.pages, p.title))
    const r = await desktop.tutorial.scan({ key: t.key, urls: [start], max: 18 })
    off()
    if (r.ok) pages = r.result.pages
  }
  const pub = new Set(a.publicPages.map((p) => p.path.replace(/\/$/, '') || '/'))
  // The full reader already leaves out pages that look the same as the public ones. A web app whose signed-in home
  // is also "/" (the sign-in form turns into the app) keeps it, because what's on it is different.
  const inApp = fullReader ? pages : pages.filter((p) => !pub.has(p.path) || p.view)
  const firstApp = inApp.find((p) => !p.view)?.path
  useAccess.getState().setType(t.name, {
    signedIn: inApp.length > 0,
    ...(inApp.length ? { skipped: false } : {}),
    pages,
    ...(routes ? { routes } : {}),
    scannedAt: new Date().toISOString(),
    setupPath: inApp.length ? undefined : setup || undefined,
    start_path: (t.start_path && pages.some((p) => p.path === t.start_path) ? t.start_path : '') || firstApp || t.start_path || (landed ? pathOf(landed) : ''),
  })
  return { found: inApp.length, setup }
}

/** Reads every signed-in type again (Settings → Website sign-ins), then tells the tools. */
export async function readAllAgain(onProgress?: (msg: string) => void) {
  const types = useAccess.getState().types.filter((t) => t.signedIn || t.setupPath)
  // All user types at once (each has its own hidden window and sign-in), so it takes as long as the biggest one.
  let seen = 0
  onProgress?.(`Reading ${types.map((t) => t.name).join(', ')}…`)
  const found = await Promise.all(types.map((t) => readType(t, undefined, () => { seen++; onProgress?.(`Reading your app… ${Math.ceil(seen / types.length)} screens`) }).then((r) => r.found).catch(() => 0)))
  const total = found.reduce((a, b) => a + b, 0)
  await tellTools()
  return total
}

/** Gives Support AI the pages and the list of user types. */
export async function tellTools() {
  await shareWithSupport().catch(() => 0)
  if (useSupport.getState().secret) {
    const names = useAccess.getState().types.filter((t) => t.name !== 'Everyone' && !t.skipped).map((t) => t.name.replace(/ies$/, 'y').replace(/s$/, ''))
    if (names.length) await supportApi('owner.update', { patch: { user_types: names.join(', ') } }).catch(() => {})
  }
}
