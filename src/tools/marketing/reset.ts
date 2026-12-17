import { clearStore } from '@/lib/resetTool'
import { useStore } from '@/lib/store'
import { mkt } from './social/api'
import { useMkt } from './store'

/** Marketing AI's "Reset tool": posts, plans, designs, settings and this business's linked social accounts. */
export async function resetMarketing(_: { force: boolean }) {
  const biz = useStore.getState().business?.id
  if (mkt && biz) await mkt.forget({ business: biz, platform: 'all' }).catch(() => {})
  clearStore(useMkt as any)
}
