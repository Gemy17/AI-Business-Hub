import type { StoreApi, UseBoundStore } from 'zustand'
import { useStore } from './store'

/** The online copy couldn't be removed. The owner can try again, or reset this computer only. */
export class ResetOnlineError extends Error {}

type Persisted = UseBoundStore<StoreApi<any>> & { persist?: { clearStorage: () => void }; getInitialState: () => any }

/** Puts a saved tool store back to how it was before the tool was ever used, and removes it from disk. */
export function clearStore(store: Persisted) {
  store.setState(store.getInitialState(), true)
  store.persist?.clearStorage()
}

/** Removes the tool's online copy. Throws ResetOnlineError (unless forced) so nothing is cleared half-way. */
export async function deleteOnline(run: () => Promise<unknown>, force: boolean) {
  try { await run() } catch (e) {
    if (!force) throw new ResetOnlineError((e as Error).message || 'Couldn’t reach the online service.')
  }
}

/**
 * The part every tool shares: its pins on the main dashboard and its notifications go, then the screens restart
 * on the tool, which shows its setup again. The free trial is kept (it still counts from the day it started).
 */
export function finishReset(toolId: string) {
  useStore.setState((s) => ({
    pinned: s.pinned.filter((p) => p.toolId !== toolId),
    notifications: s.notifications.filter((n) => n.toolId !== toolId),
  }))
  location.hash = `#/tools/${toolId}`
  location.reload()
}
