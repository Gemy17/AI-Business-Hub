import { accessBridge, keyFor, useAccess } from './access'
import { useStore } from './store'

/**
 * "Delete everything": removes the business and every tool's saved data on
 * this computer (Support AI, Tutorial AI, sign-ins, signed-in browser sessions),
 * then restarts the screens so nothing is remembered.
 */
export async function wipeEverything() {
  const keys = new Set(useAccess.getState().types.map((t) => t.key))
  try {
    const ta = JSON.parse(localStorage.getItem('abh-tutorial-ai') || '{}') as { state?: { types?: { name: string }[] } }
    for (const t of ta.state?.types ?? []) keys.add(keyFor(t.name))
  } catch { /* nothing saved */ }
  keys.add('public')
  await accessBridge?.forget().catch(() => {})
  for (const k of keys) await accessBridge?.forget(k).catch(() => {})
  useStore.getState().resetEverything()
  useAccess.getState().reset()
  for (const k of Object.keys(localStorage)) if (k.startsWith('abh-') && k !== 'abh-version') localStorage.removeItem(k)
  sessionStorage.clear()
  location.hash = '#/welcome'
  location.reload()
}
