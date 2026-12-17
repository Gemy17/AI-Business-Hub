import { useAccess } from '@/lib/access'
import { useManagers } from '@/lib/managers'
import { clearStore, deleteOnline } from '@/lib/resetTool'
import { api, backendReady, useSupport } from './api'

/** Support AI's "Reset tool": its assistant (knowledge, chats, Q&A list), its manager's notes, and its own setup step. */
export async function resetSupport({ force }: { force: boolean }) {
  if (backendReady && useSupport.getState().secret) await deleteOnline(() => api('owner.delete'), force)
  clearStore(useSupport as any)
  useManagers.setState((s) => ({ support: {}, off: { ...s.off, support: undefined } }))
  // Ask the tone and Q&A list questions again. The shared website sign-ins stay, other tools use them too.
  useAccess.setState((s) => { const { support: _s, ...rest } = s.toolSteps; return { toolSteps: rest } })
}
