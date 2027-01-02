import { useState } from 'react'
import { RotateCcw } from 'lucide-react'
import { Button } from '@/components/ui/Button'
import { Sheet } from '@/components/ui/Sheet'
import { useStore } from '@/lib/store'
import { restartSignUp } from '@/lib/account'
import { cn } from '@/lib/cn'

/** "Restart sign up", on every sign up, login and setup screen: back to the very beginning, with nothing filled in. */
export function RestartSignUp({ className }: { className?: string }) {
  const account = useStore((s) => s.account)
  const business = useStore((s) => s.business)
  const signedIn = useStore((s) => s.signedIn)
  const [open, setOpen] = useState(false)
  const [busy, setBusy] = useState(false)
  const email = <b className="text-ink">{account?.user.email}</b>
  const go = async () => { setBusy(true); await restartSignUp() }

  return (
    <>
      <button type="button" onClick={() => setOpen(true)} className={cn('focus-ring no-drag inline-flex items-center gap-1.5 rounded-lg px-2.5 py-1.5 text-[13px] font-medium text-muted hover:bg-subtle hover:text-ink', className)}>
        <RotateCcw className="h-3.5 w-3.5" /> Restart sign up
      </button>
      <Sheet open={open} onClose={() => !busy && setOpen(false)} title="Restart sign up">
        <h2 className="text-[18px] font-semibold tracking-tightish">Go back to the very beginning?</h2>
        <p className="mt-1.5 text-[14px] leading-relaxed text-muted">
          {!account ? 'Everything you’ve typed here is cleared. Then you can sign up or log in.'
            : account.team ? <>This computer forgets {email} and everything saved here. {account.team.businessName || 'The business'} stays safe online, so you can log in again with the same email and password.</>
              : business && !account.token ? <>This computer forgets {email} and <b className="text-ink">{business.name}</b>. It was only ever saved on this computer, so it can’t be brought back.</>
                : signedIn ? <>The account you started for {email} and your answers so far are removed. You can sign up again with the same email.</>
                  : <>This computer forgets {email} and everything saved here. Then you can sign up or log in.</>}
        </p>
        <div className="mt-6 flex gap-2">
          <Button variant="secondary" full disabled={busy} onClick={() => setOpen(false)}>Cancel</Button>
          <Button full className="!bg-bad !text-white" loading={busy} onClick={go}>Restart</Button>
        </div>
      </Sheet>
    </>
  )
}
