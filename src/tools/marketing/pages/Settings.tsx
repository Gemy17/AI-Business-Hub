import { useNavigate } from 'react-router-dom'
import { RotateCcw, ShieldCheck, Trash2 } from 'lucide-react'
import { Button } from '@/components/ui/Button'
import { Switch } from '@/components/ui/Controls'
import { toast } from '@/components/ui/Toast'
import { useStore } from '@/lib/store'
import { MINIS } from '../minis'
import { NETWORKS, useMkt } from '../store'
import { mkt } from '../social/api'
import { Chip, ShowMore } from '../ui'
import { ResetToolCard } from '@/components/ResetToolCard'
import { useCtx } from '../brain'
import { BusinessStep } from './Setup'

export function MarketingSettings() {
  const s = useMkt()
  const nav = useNavigate()
  const c = useCtx()
  const biz = useStore((st) => st.business?.id || '')
  const forgetAll = async () => {
    if (mkt && biz) await mkt.forget({ business: biz, platform: 'all' })
    for (const n of NETWORKS) s.setAccount(n, { linked: false, name: undefined, target: undefined })
    toast.success('Every linked account was removed from this computer.')
  }
  return (
    <div className="mx-auto max-w-3xl space-y-5">
      <section className="card p-6">
        <div className="flex items-center gap-3">
          <div className="flex-1">
            <h3 className="text-[16px] font-semibold">Do it all for me</h3>
            <p className="text-[13.5px] text-muted">Plans and makes every week’s posts by itself. Accounts on Autopilot post them; the rest wait for you.</p>
          </div>
          <Switch label="Do it all for me" checked={s.auto} onChange={(v) => s.set({ auto: v })} />
        </div>
        <div className="mt-4 flex items-center gap-3 border-t border-line pt-4">
          <div className="flex-1">
            <h3 className="text-[15px] font-semibold">Keep posting when the window is closed</h3>
            <p className="text-[13px] text-muted">Keeps the Hub in the tray while posts are waiting to go out.</p>
          </div>
          <Switch label="Keep running in the tray" checked={s.keepRunning} onChange={(v) => s.set({ keepRunning: v })} />
        </div>
      </section>
      <section className="card p-6"><BusinessStep c={c} /></section>
      <section className="card flex items-center gap-3 p-6">
        <div className="flex-1">
          <h3 className="text-[16px] font-semibold">Show all tools</h3>
          <p className="text-[13.5px] text-muted">Shows the Brain, a dashboard you arrange, and every mini-tool (calendar, design studio, brand kit, goals and more). They already run in the background either way.</p>
        </div>
        <Switch label="Show all tools" checked={s.pro} onChange={(v) => s.set({ pro: v })} />
      </section>
      {s.pro && <section className="card p-6">
        <div className="mb-1 flex items-center gap-2"><ShieldCheck className="h-5 w-5 text-accent" /><h3 className="flex-1 text-[16px] font-semibold">Refining AI managers</h3><Chip tone="good">Free</Chip></div>
        <p className="mb-3 text-[13.5px] text-muted">Each mini-tool has its own manager that checks its work before you see it. They use no AI credits.</p>
        <div className="divide-y divide-line">
          {MINIS.map((m) => (
            <div key={m.id} className="flex items-center gap-3 py-2.5">
              <m.icon className="h-4 w-4 text-muted" />
              <span className="flex-1 text-[14px]">{m.name} manager</span>
              <Switch label={`${m.name} manager`} checked={!s.managerOff[m.id]} onChange={(v) => s.toggleManager(m.id, v)} />
            </div>
          ))}
        </div>
        <ShowMore className="mt-2" label="What do the managers check?">
          <ul className="list-disc space-y-1 pl-5 text-[13px] text-muted">
            <li>Posts: tidy wording, prices or promises your business info doesn’t back up, repeats, missing links, and each network’s rules.</li>
            <li>Schedule: no posts at night or too many in one day.</li>
            <li>Designs and flyers: text that’s too long, colours that are hard to read, QR links that work and are tracked.</li>
            <li>Review requests: follows Google’s rules (no rewards, no asking for 5 stars) and never asks the same person twice in 30 days.</li>
          </ul>
        </ShowMore>
      </section>}
      <section className="card p-6">
        <h3 className="text-[16px] font-semibold">Setup</h3>
        <p className="mt-1 text-[13.5px] text-muted">Pick your tools and set them up again. Nothing you’ve made is deleted.</p>
        <Button className="mt-3" size="sm" variant="secondary" onClick={() => { s.set({ setupDone: false }); nav('/tools/marketing') }}><RotateCcw className="h-4 w-4" />Run setup again</Button>
      </section>
      <section className="card p-6">
        <h3 className="text-[16px] font-semibold">Linked accounts</h3>
        <p className="mt-1 text-[13.5px] text-muted">Sign-ins are locked on this computer and only used for this business.</p>
        <Button className="mt-3" size="sm" variant="danger" onClick={forgetAll}><Trash2 className="h-4 w-4" />Unlink every account</Button>
      </section>
      <ResetToolCard toolId="marketing" removes={['Every post, plan and scheduled post', 'Your designs, flyers and review requests', 'Your linked social accounts and Marketing settings']} />
    </div>
  )
}
