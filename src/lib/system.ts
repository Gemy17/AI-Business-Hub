import { useEffect, useMemo, useState } from 'react'
import { useStore } from './store'
import { toast } from '@/components/ui/Toast'
import type { ScanProgress, ScanResult } from './types'
import { applyTheme, buildTheme } from './theme'

declare const __APP_VERSION__: string
export const APP_VERSION = __APP_VERSION__

export interface UpdateStatus { status: 'checking' | 'downloading' | 'latest' | 'ready' | 'error'; version?: string; percent?: number; message?: string }
interface DesktopBridge {
  platform: string
  info: () => Promise<{ version: string; platform: string; packaged: boolean }>
  checkForUpdates: () => Promise<void>
  installUpdate: () => Promise<void>
  setTheme: (dark: boolean, bar?: { color: string; symbol: string } | null) => Promise<void>
  onUpdate: (cb: (s: UpdateStatus) => void) => () => void
  /** The wide logo at the top of a website (its header wordmark), as a data URL. */
  siteWordmark?: (url: string) => Promise<{ ok: true; result: string | null } | { ok: false; error: string }>
  /** Where the website's "Become a ..." / "Get started" buttons lead. */
  siteEntries?: (url: string) => Promise<{ ok: true; result: { label: string; url: string }[] } | { ok: false; error: string }>
  /** Visitor Pulse: allow the business's website in a frame, and run the pop-up inside it. */
  pulseFrame?: (url: string) => Promise<{ ok: boolean }>
  pulseInject?: (url: string, code: string) => Promise<{ ok: true; result: number } | { ok: false; error: string }>
  getFont?: (name: string) => Promise<{ ok: true; result: { family: string; data: string } } | { ok: false; error: string }>
  scanWebsite?: (url: string) => Promise<{ ok: true; result: ScanResult } | { ok: false; error: string }>
  onScanProgress?: (cb: (p: ScanProgress) => void) => () => void
  /** Tutorial AI: present in app versions from 0.8.0. */
  tutorial?: TutorialBridge
}
type Res<T> = Promise<{ ok: true; result: T } | { ok: false; error: string }>
export interface ScannedElement { tag: string; text: string; selector: string; where: string }
export interface ScannedPage { path: string; url: string; title: string; text: string; elements: ScannedElement[]; /** A tab or menu view on the same address, e.g. 'My Kids'. */ view?: string }
export interface PickedTarget { selector: string; text: string; tag: string; path: string }
export interface TutorialBridge {
  login: (o: { key: string; url: string; email?: string; password?: string; label?: string }) => Res<{ url: string }>
  forget: (key: string) => Res<void>
  scan: (o: { key: string; urls: string[]; max?: number }) => Res<{ pages: ScannedPage[] }>
  preview: (o: { key: string; url: string; code: string; tutorial: unknown; style: unknown; step?: number }) => Res<unknown>
  pick: (o: { key: string; url: string }) => Res<PickedTarget | null>
  readFolder: () => Res<{ canceled: boolean; folder?: string; files?: number; routes?: string[]; summary?: string }>
  onProgress: (cb: (p: { pages: number; title: string }) => void) => () => void
}
/** Present when running as the installed desktop app. */
export const desktop = (window as unknown as { desktop?: DesktopBridge }).desktop
export const platform = desktop?.platform ?? 'web'
document.documentElement.dataset.platform = platform

/** Keeps light/dark in sync with the setting (and the computer's, when set to Auto). */
/** The business theme, when the owner has turned it on. */
export function useBrandTheme() {
  const brand = useStore((s) => (s.signedIn && s.onboarded && s.settings.design === 'business' ? s.business?.brand : undefined))
  return useMemo(() => (brand ? buildTheme(brand) : null), [brand])
}
/** True while the app is showing dark mode. */
export function useIsDark() {
  const theme = useStore((s) => s.settings.theme)
  const [sys, setSys] = useState(() => matchMedia('(prefers-color-scheme: dark)').matches)
  useEffect(() => { const mq = matchMedia('(prefers-color-scheme: dark)'); const f = () => setSys(mq.matches); mq.addEventListener('change', f); return () => mq.removeEventListener('change', f) }, [])
  return theme === 'dark' || (theme === 'system' && sys)
}

export function useThemeSync() {
  const theme = useStore((s) => s.settings.theme)
  const built = useBrandTheme()
  useEffect(() => {
    const mq = matchMedia('(prefers-color-scheme: dark)')
    const apply = () => {
      const root = document.documentElement
      const dark = theme === 'dark' || (theme === 'system' && mq.matches)
      root.classList.add('theme-transition')
      setTimeout(() => root.classList.remove('theme-transition'), 400)
      root.classList.toggle('dark', dark)
      const bar = applyTheme(built, dark)
      desktop?.setTheme(dark, bar).catch(() => {})
    }
    apply()
    mq.addEventListener('change', apply)
    return () => mq.removeEventListener('change', apply)
  }, [theme, built])
}

let lastStatus: UpdateStatus | null = null
const subs = new Set<(s: UpdateStatus | null) => void>()

/**
 * Auto-updates. The app checks on start and every hour, downloads new versions
 * quietly, and installs them next time it opens. A pop-up offers "Restart now".
 */
export function useAutoUpdate() {
  useEffect(() => {
    if (!desktop) return
    const off = desktop.onUpdate((s) => {
      lastStatus = s
      subs.forEach((f) => f(s))
      if (s.status === 'ready') toast.success(`Update ${s.version ?? ''} is ready`.replace('  ', ' '), { action: { label: 'Restart', onClick: () => desktop.installUpdate() }, sticky: true })
    })
    const prev = localStorage.getItem('abh-version')
    if (prev && prev !== APP_VERSION) setTimeout(() => toast.success(`Updated to version ${APP_VERSION}`), 900)
    localStorage.setItem('abh-version', APP_VERSION)
    return off
  }, [])
}

export function useUpdateStatus() {
  const [s, setS] = useState(lastStatus)
  useEffect(() => { subs.add(setS); return () => { subs.delete(setS) } }, [])
  return s
}

export function greeting() {
  const h = new Date().getHours()
  return h < 12 ? 'Good morning' : h < 17 ? 'Good afternoon' : 'Good evening'
}
