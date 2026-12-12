import { create } from 'zustand'
import { persist } from 'zustand/middleware'

/*
 * Refining AI: a manager on top of each AI tool. Every tool has its own manager, built only for that tool
 * (the Support AI manager knows nothing about tutorials, and the other way round). It checks the tool's work
 * before the owner sees it, makes the tool fix what's wrong, and tells the owner what it did.
 *
 * Each manager runs free code checks first. Only items those checks can't settle go to a small AI model, and
 * only where the tool allows AI at all. The owner turns each manager on or off in that tool's settings.
 */

export type ManagedTool = 'support' | 'tutorial' | 'pulse'

/** What a manager decided about one item (a Q&A, a tutorial). */
export type Verdict = 'good' | 'fixed' | 'unsure' | 'removed'
export interface Review {
  verdict: Verdict
  /** Plain words, shown to the owner: what it fixed, or what it's unsure about. */
  notes: string[]
  /** 'code' = the free checks settled it, 'ai' = the AI looked at it. */
  by: 'code' | 'ai'
  at: string
  /** A fingerprint of the item as the manager left it. If the owner changes it, it gets checked again. */
  sig: string
}

/** Tutorial reports also keep the score and the owner's settings the tour was checked against. */
export interface TourReport extends Review {
  score: number
  /** What it couldn't fix by itself, for the owner. (notes = what it fixed.) */
  issues: string[]
  settings: { seconds: number; perPage: number; paths: string[] }
}

interface ManagerState {
  /** On or off per tool. On unless the owner turns it off. */
  off: Partial<Record<ManagedTool, boolean>>
  support: Record<string, Review>
  tutorial: Record<string, TourReport>
  setOn: (tool: ManagedTool, on: boolean) => void
  saveSupport: (r: Record<string, Review>) => void
  saveTutorial: (id: string, r: TourReport) => void
}

export const useManagers = create<ManagerState>()(
  persist(
    (set) => ({
      off: {},
      support: {},
      tutorial: {},
      setOn: (tool, on) => set((s) => ({ off: { ...s.off, [tool]: !on } })),
      saveSupport: (r) => set((s) => ({ support: Object.fromEntries(Object.entries({ ...s.support, ...r }).slice(-3000)) })),
      saveTutorial: (id, r) => set((s) => ({ tutorial: { ...s.tutorial, [id]: r } })),
    }),
    { name: 'abh-managers', version: 1 },
  ),
)

export const managerOn = (tool: ManagedTool) => !useManagers.getState().off[tool]
export const useManagerOn = (tool: ManagedTool) => useManagers((s) => !s.off[tool])

/** A short fingerprint of some text, to notice when an item changed after it was checked. */
export function sigOf(...parts: string[]) {
  let h = 5381
  for (const c of parts.join('\u0001')) h = ((h << 5) + h + c.charCodeAt(0)) | 0
  return (h >>> 0).toString(36)
}
