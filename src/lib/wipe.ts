import { accessBridge, keyFor, useAccess } from './access'
import { useStore } from './store'
import { forgetAllCanva } from './canva'
import { stopSync } from './sync'
import { mkt } from '@/tools/marketing/social/api'

/**
 * A new person's account on this computer: their business must never see the last one's tools.
 * Signs every website test account out and removes every tool's saved data (keeps the new account), then restarts the screens.
 */
export async function clearToolDataForNewAccount(lastBusiness?: string, before?: () => void) {
  await stopSync()
  if (lastBusiness) await mkt?.forget({ business: lastBusiness, platform: 'all' }).catch(() => {})
  await accessBridge?.forget().catch(() => {})
  for (const k of ['public', ...useAccess.getState().types.map((t) => t.key)]) await accessBridge?.forget(k).catch(() => {})
  await forgetAllCanva()
  before?.()
  for (const k of Object.keys(localStorage)) if (k.startsWith('abh-') && k !== 'abh-version' && k !== 'abh-store') localStorage.removeItem(k)
  sessionStorage.clear()
  location.hash = '#/onboarding'
  location.reload()
}

/**
 * "Delete everything": removes the business and every tool's saved data on
 * this computer (Support AI, Tutorial AI, sign-ins, signed-in browser sessions),
 * then restarts the screens so nothing is remembered.
 */
export async function wipeEverything() {
  await stopSync()
  const biz = useStore.getState().business?.id
  if (biz) await mkt?.forget({ business: biz, platform: 'all' }).catch(() => {})
  const keys = new Set(useAccess.getState().types.map((t) => t.key))
  try {
    const ta = JSON.parse(localStorage.getItem('abh-tutorial-ai') || '{}') as { state?: { types?: { name: string }[] } }
    for (const t of ta.state?.types ?? []) keys.add(keyFor(t.name))
  } catch { /* nothing saved */ }
  keys.add('public')
  await accessBridge?.forget().catch(() => {})
  for (const k of keys) await accessBridge?.forget(k).catch(() => {})
  await forgetAllCanva()
  useStore.getState().resetEverything()
  useAccess.getState().reset()
  for (const k of Object.keys(localStorage)) if (k.startsWith('abh-') && k !== 'abh-version') localStorage.removeItem(k)
  sessionStorage.clear()
  location.hash = '#/welcome'
  location.reload()
}
