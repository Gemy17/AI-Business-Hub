import { useManagers } from '@/lib/managers'
import { clearStore, deleteOnline } from '@/lib/resetTool'
import { api, useTa } from './api'

/** Tutorial AI's "Reset tool": its site and tours (online and here), and its manager's notes. */
export async function resetTutorial({ force }: { force: boolean }) {
  if (useTa.getState().secret) await deleteOnline(() => api('owner.delete'), force)
  clearStore(useTa as any)
  localStorage.removeItem('tai-list-cache')
  useManagers.setState((s) => ({ tutorial: {}, off: { ...s.off, tutorial: undefined } }))
}
