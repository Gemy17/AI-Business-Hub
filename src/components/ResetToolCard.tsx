import { useState } from 'react'
import { RotateCcw } from 'lucide-react'
import { Button } from '@/components/ui/Button'
import { Sheet } from '@/components/ui/Sheet'
import { toast } from '@/components/ui/Toast'
import { finishReset, ResetOnlineError } from '@/lib/resetTool'
import { getTool } from '@/tools/registry'

/**
 * "Reset tool", for the bottom of any tool's settings page. Asks first, then wipes that one tool's data for this
 * business (here and online) and opens the tool's setup again. Other tools, the shared website sign-ins and
 * other businesses are never touched. The tool gives what to wipe as ToolDef.reset.
 */
export function ResetToolCard({ toolId, removes }: { toolId: string; /** What this tool loses, in plain words. */ removes: string[] }) {
  const [open, setOpen] = useState(false)
  const [busy, setBusy] = useState(false)
  const [onlineError, setOnlineError] = useState<string>()
  const name = getTool(toolId)?.name ?? 'this tool'

  const run = async (force: boolean) => {
    const tool = getTool(toolId)
    if (!tool?.reset) return
    setBusy(true); setOnlineError(undefined)
    try {
      await tool.reset({ force })
      toast(`Resetting ${name}…`)
      finishReset(toolId)
    } catch (e) {
      setBusy(false)
      if (e instanceof ResetOnlineError) setOnlineError(e.message)
      else toast.error((e as Error).message || 'Couldn’t reset it. Please try again.')
    }
  }
  const close = () => { if (!busy) { setOpen(false); setOnlineError(undefined) } }

  return (
    <>
      <section className="card flex items-center gap-4 p-6">
        <div className="flex-1">
          <h3 className="text-[15.5px] font-semibold">Reset {name}</h3>
          <p className="mt-0.5 text-[13.5px] text-muted">Deletes everything in {name} for this business and takes you back to its setup. Your other tools aren’t touched.</p>
        </div>
        <Button variant="danger" onClick={() => setOpen(true)}><RotateCcw className="h-4 w-4" />Reset tool</Button>
      </section>
      <Sheet open={open} onClose={close} title={`Reset ${name}`}>
        <h2 className="text-[18px] font-semibold tracking-tightish">Reset {name}?</h2>
        {onlineError ? (
          <>
            <p className="mt-1.5 text-[14px] text-muted">Couldn’t delete the online copy: {onlineError}</p>
            <p className="mt-2 text-[14px] text-muted">You can try again, or reset it on this computer only. The online copy then stays, but nothing uses it any more.</p>
            <div className="mt-6 flex gap-2">
              <Button variant="secondary" full disabled={busy} onClick={() => run(false)}>Try again</Button>
              <Button full loading={busy} className="!bg-bad !text-white" onClick={() => run(true)}>Reset this computer only</Button>
            </div>
          </>
        ) : (
          <>
            <p className="mt-1.5 text-[14px] text-muted">This deletes, for this business only:</p>
            <ul className="mt-2 list-disc space-y-1 pl-5 text-[14px]">
              {removes.map((r) => <li key={r}>{r}</li>)}
            </ul>
            <p className="mt-3 text-[13.5px] text-muted">Kept: your business details, your website sign-ins, your other tools, and your free trial (it keeps counting from the day it started). This can’t be undone.</p>
            <div className="mt-6 flex gap-2">
              <Button variant="secondary" full disabled={busy} onClick={close}>Cancel</Button>
              <Button full loading={busy} className="!bg-bad !text-white" onClick={() => run(false)}>Reset {name}</Button>
            </div>
          </>
        )}
      </Sheet>
    </>
  )
}
