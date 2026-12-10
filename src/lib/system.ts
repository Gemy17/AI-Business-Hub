import { useEffect, useState } from 'react'
import { useRegisterSW } from 'virtual:pwa-register/react'
import { useStore } from './store'
import { toast } from '@/components/ui/Toast'

declare const __APP_VERSION__: string
export const APP_VERSION = __APP_VERSION__

/** Keeps the <html class="dark"> in sync with the theme setting (and the system, if set to Auto). */
export function useThemeSync() {
  const theme = useStore((s) => s.settings.theme)
  useEffect(() => {
    const mq = matchMedia('(prefers-color-scheme: dark)')
    const apply = (animate: boolean) => {
      const root = document.documentElement
      const dark = theme === 'dark' || (theme === 'system' && mq.matches)
      if (animate) {
        root.classList.add('theme-transition')
        setTimeout(() => root.classList.remove('theme-transition'), 400)
      }
      root.classList.toggle('dark', dark)
      document.querySelector('meta[name="theme-color"]')?.setAttribute('content', dark ? '#0A0A0A' : '#FFFFFF')
    }
    apply(true)
    const onChange = () => apply(true)
    mq.addEventListener('change', onChange)
    return () => mq.removeEventListener('change', onChange)
  }, [theme])
}

/**
 * Auto-updates. The installed app checks for a new version on launch and every
 * 30 minutes. A new version downloads in the background and switches over by
 * itself; afterwards we show a small "Updated" pop-up.
 */
export function useAutoUpdate() {
  useRegisterSW({
    onRegisteredSW(_url, reg) {
      if (reg) setInterval(() => reg.update().catch(() => {}), 30 * 60_000)
    },
  })
  useEffect(() => {
    const prev = localStorage.getItem('abh-version')
    if (prev && prev !== APP_VERSION) setTimeout(() => toast.success(`Updated to version ${APP_VERSION}`), 800)
    localStorage.setItem('abh-version', APP_VERSION)
  }, [])
}

interface BIPEvent extends Event { prompt: () => Promise<void>; userChoice: Promise<{ outcome: string }> }
let deferred: BIPEvent | null = null
const listeners = new Set<() => void>()
if (typeof window !== 'undefined') {
  window.addEventListener('beforeinstallprompt', (e) => { e.preventDefault(); deferred = e as BIPEvent; listeners.forEach((l) => l()) })
  window.addEventListener('appinstalled', () => { deferred = null; listeners.forEach((l) => l()); toast.success('AI Business Hub is installed') })
}

/** "Install app" support: Chrome/Edge give a one-click prompt; Safari needs manual steps. */
export function useInstall() {
  const [, force] = useState(0)
  useEffect(() => { const l = () => force((n) => n + 1); listeners.add(l); return () => { listeners.delete(l) } }, [])
  const installed = typeof window !== 'undefined' && (matchMedia('(display-mode: standalone)').matches || (navigator as unknown as { standalone?: boolean }).standalone === true)
  const isSafari = /^((?!chrome|android|crios|fxios|edg).)*safari/i.test(navigator.userAgent)
  const isIOS = /iphone|ipad|ipod/i.test(navigator.userAgent)
  return {
    installed,
    canPrompt: !!deferred,
    manualSteps: isIOS ? 'Tap the Share button, then “Add to Home Screen”.' : isSafari ? 'In Safari, choose File → Add to Dock.' : 'Open this page in Chrome or Edge, then click the install icon in the address bar.',
    install: async () => {
      if (!deferred) return false
      await deferred.prompt()
      const r = await deferred.userChoice
      deferred = null
      return r.outcome === 'accepted'
    },
  }
}

export function greeting() {
  const h = new Date().getHours()
  return h < 12 ? 'Good morning' : h < 17 ? 'Good afternoon' : 'Good evening'
}
