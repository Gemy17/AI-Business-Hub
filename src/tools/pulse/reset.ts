import { useManagers } from '@/lib/managers'
import { clearStore, deleteOnline } from '@/lib/resetTool'
import { api, useVp } from './api'

/** Visitor Pulse's "Reset tool": its pop-up and every answer and lead (online and here). */
export async function resetPulse({ force }: { force: boolean }) {
  if (useVp.getState().secret) await deleteOnline(() => api('owner.delete'), force)
  clearStore(useVp as any)
  useManagers.setState((s) => ({ off: { ...s.off, pulse: undefined } }))
}
