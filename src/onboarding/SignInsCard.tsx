import { useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { Check, KeyRound, Loader2, RefreshCw, ScanSearch, TriangleAlert, Users } from 'lucide-react'
import { Section } from '@/components/Bits'
import { Button } from '@/components/ui/Button'
import { Sheet } from '@/components/ui/Sheet'
import { toast } from '@/components/ui/Toast'
import { accessBridge, forgetAllSignIns, useAccess } from '@/lib/access'
import { useStore } from '@/lib/store'
import { readAllAgain } from './readPages'

/** Settings → Business: the sign-ins every tool shares. */
export function SignInsCard() {
  const a = useAccess()
  const businessId = useStore((s) => s.business?.id)
  const firstTool = useStore((s) => s.subscriptions[0]?.toolId)
  const nav = useNavigate()
  const [confirm, setConfirm] = useState(false)
  const [reading, setReading] = useState('')
  const readAgain = async () => {
    setReading('Starting…')
    try { const n = await readAllAgain(setReading); toast.success(`Read ${n} signed-in page${n === 1 ? '' : 's'}. All your tools are up to date.`) } catch (e) { toast.error((e as Error).message) } finally { setReading('') }
  }
  const mine = a.businessId === businessId && a.status !== 'new'
  const changeAccount = async (name: string, key: string) => {
    await accessBridge?.forget(key).catch(() => {})
    a.setType(name, { signedIn: false, skipped: false, setupPath: undefined, pages: [], email: undefined })
    a.set({ status: 'new', toolSteps: { ...useAccess.getState().toolSteps, resume: 'signin' } })
    nav(firstTool ? `/tools/${firstTool}` : '/tools')
  }
  const again = () => {
    a.set({ status: 'new', types: a.types.map((t) => ({ ...t, signedIn: false, skipped: false })) })
    nav(firstTool ? `/tools/${firstTool}` : '/tools')
  }
  return (
    <Section title="Website sign-ins" action={<span className="flex items-center gap-1.5 text-[12.5px] text-muted"><KeyRound className="h-3.5 w-3.5" />Shared by all your tools</span>}>
      <div className="p-5">
        {mine && a.types.length ? (
          <div className="space-y-2">
            {a.types.map((t) => (
              <div key={t.name} className="flex items-center gap-3 rounded-xl border border-line px-4 py-2.5">
                <Users className="h-4 w-4 text-accent" />
                <span className="flex-1 text-[14.5px] font-medium">{t.name}</span>
                <span className="text-[13px] text-muted">{t.signedIn ? <span className="inline-flex items-center gap-1"><Check className="h-3.5 w-3.5 text-good" />{t.pages.length} pages{t.email ? ` · ${t.email}` : ''}</span> : t.setupPath ? <span className="inline-flex items-center gap-1"><TriangleAlert className="h-3.5 w-3.5 text-accent" />Account not finished ({t.setupPath})</span> : 'Not signed in'}</span>
                {firstTool && <Button size="sm" variant="ghost" onClick={() => changeAccount(t.name, t.key)}>{t.signedIn ? 'Change account' : 'Sign in'}</Button>}
              </div>
            ))}
          </div>
        ) : <p className="text-[13.5px] text-muted">Not set up yet. It runs the first time you start a tool.</p>}
        {reading && <p className="mt-3 flex items-center gap-2 text-[13px] text-muted"><Loader2 className="h-3.5 w-3.5 animate-spin" />{reading}</p>}
        <div className="mt-4 flex gap-2">
          {mine && a.types.some((t) => t.signedIn || t.setupPath) && <Button variant="secondary" size="sm" loading={!!reading} onClick={readAgain}><ScanSearch className="h-4 w-4" />Read pages again</Button>}
          <Button variant="secondary" size="sm" disabled={!firstTool} onClick={again}><RefreshCw className="h-4 w-4" />{mine ? 'Set up again' : 'Set up now'}</Button>
          {mine && <Button variant="ghost" size="sm" onClick={() => setConfirm(true)}>Sign out of all</Button>}
        </div>
      </div>
      <Sheet open={confirm} onClose={() => setConfirm(false)} title="Sign out of all">
        <p className="text-[14.5px] text-muted">Your tools will forget every test account’s sign-in, email, password and PIN on this computer. You can set them up again any time.</p>
        <div className="mt-6 flex justify-end gap-2">
          <Button variant="ghost" onClick={() => setConfirm(false)}>Cancel</Button>
          <Button variant="danger" onClick={async () => { await forgetAllSignIns(); setConfirm(false); toast('Signed out of all test accounts') }}>Sign out of all</Button>
        </div>
      </Sheet>
    </Section>
  )
}
