import { ShieldCheck } from 'lucide-react'
import { Switch } from '@/components/ui/Controls'
import { toast } from '@/components/ui/Toast'
import { useManagerOn, useManagers, type ManagedTool } from '@/lib/managers'

/** The on/off switch for a tool's Refining AI manager, shown in that tool's settings. */
export function ManagerCard({ tool, does, cost }: { tool: ManagedTool; does: string[]; cost: string }) {
  const on = useManagerOn(tool)
  const set = (v: boolean) => { useManagers.getState().setOn(tool, v); toast.success(v ? 'Manager on. It checks the work before you see it.' : 'Manager off. You check the work yourself.') }
  return (
    <section id="manager" className="card scroll-mt-6 p-6">
      <div className="flex items-start gap-4">
        <span className="grid h-10 w-10 shrink-0 place-items-center rounded-2xl bg-accent/10 text-accent"><ShieldCheck className="h-5 w-5" /></span>
        <div className="flex-1">
          <h3 className="text-[17px] font-semibold tracking-tightish">Refining AI manager</h3>
          <p className="mt-0.5 text-[14px] text-muted">Checks this tool’s work and makes it fix problems, so you don’t have to.</p>
        </div>
        <Switch label="Refining AI manager" checked={on} onChange={set} />
      </div>
      {on && (
        <ul className="mt-4 space-y-1.5 text-[13.5px] text-muted">
          {does.map((d) => <li key={d} className="flex gap-2"><span className="mt-[7px] h-1.5 w-1.5 shrink-0 rounded-full bg-accent" />{d}</li>)}
          <li className="pt-1 text-[12.5px]">{cost}</li>
        </ul>
      )}
    </section>
  )
}
