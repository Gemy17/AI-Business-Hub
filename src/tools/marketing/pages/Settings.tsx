import { useNavigate } from 'react-router-dom'
import { Palette, RotateCcw, ShieldCheck, Trash2 } from 'lucide-react'
import { Button } from '@/components/ui/Button'
import { Switch } from '@/components/ui/Controls'
import { toast } from '@/components/ui/Toast'
import { useStore } from '@/lib/store'
import { BUILT_IN, MAIN } from '../tools'
import { NETWORKS, useMkt, type MiniId } from '../store'
import { mkt } from '../social/api'
import { Chip } from '../ui'
import { ResetToolCard } from '@/components/ResetToolCard'
import { useCtx } from '../brain'
import { BusinessStep } from './Setup'

/** Every part that has its own checker. Posts are checked by the Post Writer's manager. */
const MANAGERS: { id: MiniId; name: string }[] = [
  { id: 'writer', name: 'Posts' }, { id: 'reviews', name: 'Reviews' }, { id: 'email', name: 'Email & SMS' }, { id: 'offers', name: 'Offers' },
  { id: 'leads', name: 'Leads' }, { id: 'ads', name: 'Ads' }, { id: 'calendar', name: 'Calendar' }, { id: 'design', name: 'Design Studio' },
  { id: 'social', name: 'Social Autopilot' }, { id: 'video', name: 'Video Planner' }, { id: 'comments', name: 'Comment Helper' },
  { id: 'referrals', name: 'Referrals' }, { id: 'pages', name: 'Page Writer' }, { id: 'brand', name: 'Brand Kit' }, { id: 'google', name: 'Google Business' },
]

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
      <section className="card p-6">
        <h3 className="text-[16px] font-semibold">Your tools</h3>
        <p className="mb-2 text-[13.5px] text-muted">Switch off anything you don’t need. It disappears from the top bar, and the Brain stops giving you jobs for it. Nothing is deleted.</p>
        <div className="divide-y divide-line">{MAIN.map((m) => (
          <div key={m.id} className="flex items-center gap-3 py-3">
            <span className="grid h-9 w-9 place-items-center rounded-xl bg-accent/10 text-accent"><m.icon className="h-4 w-4" /></span>
            <div className="min-w-0 flex-1"><p className="text-[14.5px] font-medium">{m.name}</p><p className="text-[12.5px] text-muted">{m.desc}</p></div>
            <Switch label={m.name} checked={!s.off[m.id]} onChange={(v) => s.toggleMini(m.id, v)} />
          </div>
        ))}</div>
      </section>
      <section className="card p-6">
        <h3 className="text-[16px] font-semibold">Built in</h3>
        <p className="mb-3 text-[13.5px] text-muted">These are part of the tools above and just work. There’s nothing to switch on.</p>
        <div className="grid grid-cols-2 gap-x-5 gap-y-3">{BUILT_IN.map((x) => (
          <div key={x.id} className="flex gap-3">
            <x.icon className="mt-0.5 h-4 w-4 shrink-0 text-muted" />
            <div className="min-w-0"><p className="text-[14px] font-medium">{x.name} <span className="text-[12px] font-normal text-muted">in {x.where}</span></p><p className="text-[12.5px] text-muted">{x.what}</p></div>
          </div>
        ))}</div>
        <Button className="mt-4" size="sm" variant="secondary" onClick={() => nav('/tools/marketing/tools/brand')}><Palette className="h-4 w-4" />Edit Brand Kit (colours, fonts, voice)</Button>
      </section>
      <section className="card p-6">
        <div className="mb-1 flex items-center gap-2"><ShieldCheck className="h-5 w-5 text-accent" /><h3 className="flex-1 text-[16px] font-semibold">Refining AI managers</h3><Chip tone="good">Free</Chip></div>
        <p className="mb-3 text-[13.5px] text-muted">Each part has its own manager that checks its work before you see it: wording, rules (like spam and Google review rules), dates and links. They use no AI credits.</p>
        <div className="grid grid-cols-2 gap-x-6">{MANAGERS.map((m) => (
          <div key={m.id} className="flex items-center gap-3 border-b border-line py-2.5">
            <span className="flex-1 text-[14px]">{m.name}</span>
            <Switch label={`${m.name} manager`} checked={!s.managerOff[m.id]} onChange={(v) => s.toggleManager(m.id, v)} />
          </div>
        ))}</div>
      </section>
      <section className="card p-6"><BusinessStep c={c} /></section>
      <section className="card p-6">
        <h3 className="text-[16px] font-semibold">Setup</h3>
        <p className="mt-1 text-[13.5px] text-muted">Go through the 3 quick setup steps again. Nothing you’ve made is deleted.</p>
        <Button className="mt-3" size="sm" variant="secondary" onClick={() => { s.set({ setupDone: false, setupVersion: 0 }); nav('/tools/marketing') }}><RotateCcw className="h-4 w-4" />Run setup again</Button>
      </section>
      <section className="card p-6">
        <h3 className="text-[16px] font-semibold">Linked accounts</h3>
        <p className="mt-1 text-[13.5px] text-muted">Sign-ins are locked on this computer and only used for this business.</p>
        <Button className="mt-3" size="sm" variant="danger" onClick={forgetAll}><Trash2 className="h-4 w-4" />Unlink every account</Button>
      </section>
      <ResetToolCard toolId="marketing" removes={['Every post, chat, plan and scheduled post', 'Your designs, review requests, emails, offers and enquiries', 'Your linked social accounts and Marketing settings']} />
    </div>
  )
}
