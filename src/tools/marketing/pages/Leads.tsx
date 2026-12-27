import { useState } from 'react'
import { Copy, Mail, MessageSquare, Phone, Plus, Trash2 } from 'lucide-react'
import { Button } from '@/components/ui/Button'
import { toast } from '@/components/ui/Toast'
import { cn } from '@/lib/cn'
import { useCtx } from '../brain'
import { checkLeads } from '../managers'
import { newId, useMkt, WIN_NAME, type Lead, type LeadStatus, type WinSource } from '../store'
import { copyText, ManagerNotesList, OffNote, PinStat, ToolTop, fmtDay } from '../ui'
import { followUp } from '../words'

const STATUS: Record<LeadStatus, string> = { new: 'New', talking: 'Talking', won: 'Won', lost: 'Not this time' }
const SOURCES: WinSource[] = ['google', 'facebook', 'instagram', 'website', 'reviews', 'word', 'tiktok', 'other']
const field = 'h-10 w-full rounded-xl border border-line bg-surface px-3 text-[14px] outline-none focus:border-ink/40'
/** Follow up after 1, 3 and 7 days. */
const GAPS = [1, 3, 7]

/** Leads (main tool): everyone who got in touch, in one list, with follow-ups so nobody slips away. */
export function LeadsPage() {
  const c = useCtx()
  const s = useMkt()
  const [show, setShow] = useState<LeadStatus | 'open'>('open')
  const [adding, setAdding] = useState(false)
  const [f, setF] = useState({ name: '', contact: '', what: '', source: 'google' as WinSource })
  if (s.off.leads) return <OffNote name="Leads" />

  const upd = (id: string, p: Partial<Lead>) => s.set({ leads: s.leads.map((l) => (l.id === id ? { ...l, ...p } : l)) })
  const add = () => {
    if (!f.name.trim() && !f.contact.trim()) return toast.error('Add a name or a phone or email.')
    s.set({ leads: [{ id: newId(), ...f, name: f.name.trim(), contact: f.contact.trim(), what: f.what.trim(), status: 'new', at: new Date().toISOString(), next: new Date().toISOString(), notes: '', followUps: 0 }, ...s.leads] })
    setF({ name: '', contact: '', what: '', source: f.source }); setAdding(false)
    toast.success('Added. Reply soon: the first business to reply usually wins the job.')
  }
  const setStatus = (l: Lead, st: LeadStatus) => {
    upd(l.id, { status: st, next: st === 'won' || st === 'lost' ? undefined : l.next })
    if (st === 'won' && l.status !== 'won') { s.addWin(l.source); toast.success(`Nice! Counted as a new customer from ${WIN_NAME[l.source].toLowerCase()}.`) }
  }
  const followed = (l: Lead) => { const n = l.followUps + 1; upd(l.id, { followUps: n, status: l.status === 'new' ? 'talking' : l.status, next: n < GAPS.length ? new Date(Date.now() + GAPS[n] * 86_400_000).toISOString() : undefined }) }
  const contactLink = (l: Lead, msg: string) => /@/.test(l.contact) ? `mailto:${encodeURIComponent(l.contact)}?subject=${encodeURIComponent(`Re: ${l.what || 'your enquiry'}`)}&body=${encodeURIComponent(msg)}` : `sms:${l.contact.replace(/\s/g, '')}?&body=${encodeURIComponent(msg)}`

  const list = s.leads.filter((l) => (show === 'open' ? l.status === 'new' || l.status === 'talking' : l.status === show))
  const count = (st: LeadStatus) => s.leads.filter((l) => l.status === st).length
  const month = s.leads.filter((l) => new Date(l.at).getMonth() === new Date().getMonth())
  const won = month.filter((l) => l.status === 'won').length

  return (
    <div>
      <ToolTop title="Leads" sub="Everyone who asks about your business. Reply fast and follow up, and more of them become customers.">
        <Button variant="accent" onClick={() => setAdding((a) => !a)}><Plus className="h-4 w-4" />Add an enquiry</Button>
      </ToolTop>
      {adding && (
        <section className="card mb-5 grid grid-cols-4 gap-3 p-5">
          <input value={f.name} onChange={(e) => setF({ ...f, name: e.target.value })} placeholder="Name" className={field} />
          <input value={f.contact} onChange={(e) => setF({ ...f, contact: e.target.value })} placeholder="Phone or email" className={field} />
          <input value={f.what} onChange={(e) => setF({ ...f, what: e.target.value })} placeholder="What they want" className={field} />
          <select value={f.source} onChange={(e) => setF({ ...f, source: e.target.value as WinSource })} className={field} aria-label="How they found you">{SOURCES.map((x) => <option key={x} value={x}>Found you on: {WIN_NAME[x]}</option>)}</select>
          <div className="col-span-4 flex justify-end gap-2"><Button variant="ghost" onClick={() => setAdding(false)}>Cancel</Button><Button variant="accent" onClick={add}>Add</Button></div>
        </section>
      )}
      <div className="mb-4 grid grid-cols-3 gap-3">
        {[{ n: month.length, l: 'enquiries this month', pin: 'leads.open' }, { n: won, l: 'won this month', pin: 'leads.won' }, { n: month.length ? `${Math.round((won / month.length) * 100)}%` : '–', l: 'of enquiries won', pin: '' }].map((x) => (
          <div key={x.l} className="card px-5 py-4"><div className="flex items-start justify-between"><p className="text-[26px] font-semibold leading-none tabular-nums">{x.n}</p>{x.pin && <PinStat id={x.pin} />}</div><p className="mt-1.5 text-[12.5px] text-muted">{x.l}</p></div>
        ))}
      </div>
      <ManagerNotesList notes={checkLeads(s.leads)} />
      <div className="mb-3 mt-2 flex flex-wrap gap-1.5">
        {(['open', 'won', 'lost'] as const).map((k) => <button key={k} onClick={() => setShow(k)} className={cn('rounded-full px-3 py-1.5 text-[13px] font-medium', show === k ? 'bg-ink text-bg' : 'bg-subtle text-muted hover:text-ink')}>{k === 'open' ? `Open (${count('new') + count('talking')})` : `${STATUS[k]} (${count(k)})`}</button>)}
      </div>
      {list.length ? (
        <div className="space-y-3">{list.map((l) => {
          const msg = followUp(c, l.followUps, l.name, l.what)
          const due = l.next && new Date(l.next).getTime() < Date.now()
          return (
            <section key={l.id} className="card p-5">
              <div className="flex flex-wrap items-center gap-3">
                <div className="min-w-0 flex-1">
                  <p className="text-[15px] font-semibold">{l.name || l.contact}{l.what && <span className="font-normal text-muted"> · {l.what}</span>}</p>
                  <p className="text-[12.5px] text-muted">{fmtDay(l.at)} · from {WIN_NAME[l.source].toLowerCase()}{l.contact && l.name ? ` · ${l.contact}` : ''}{l.next && (l.status === 'new' || l.status === 'talking') ? ` · ${due ? 'follow up today' : `follow up ${fmtDay(l.next)}`}` : ''}</p>
                </div>
                <div className="flex gap-1">{(Object.keys(STATUS) as LeadStatus[]).map((st) => <button key={st} onClick={() => setStatus(l, st)} className={cn('rounded-lg px-2.5 py-1 text-[12.5px] font-medium', l.status === st ? (st === 'won' ? 'bg-good text-white' : 'bg-ink text-bg') : 'bg-subtle text-muted hover:text-ink')}>{STATUS[st]}</button>)}</div>
                <button onClick={() => s.set({ leads: s.leads.filter((x) => x.id !== l.id) })} className="rounded-lg p-1.5 text-muted hover:bg-subtle hover:text-bad" aria-label="Delete"><Trash2 className="h-4 w-4" /></button>
              </div>
              {(l.status === 'new' || l.status === 'talking') && l.followUps < GAPS.length && (
                <div className={cn('mt-3 rounded-xl p-3', due ? 'bg-accent/10' : 'bg-subtle')}>
                  <p className="text-[12px] font-semibold text-muted">{l.followUps === 0 ? 'First reply' : `Follow-up ${l.followUps}`}</p>
                  <p className="mt-1 text-[14px]">{msg}</p>
                  <div className="mt-2 flex flex-wrap gap-1.5">
                    {l.contact && <Button size="sm" variant="secondary" onClick={() => { window.open(contactLink(l, msg)); followed(l) }}>{/@/.test(l.contact) ? <Mail className="h-4 w-4" /> : <MessageSquare className="h-4 w-4" />}Send</Button>}
                    {l.contact && !/@/.test(l.contact) && <Button size="sm" variant="ghost" onClick={() => { window.open(`tel:${l.contact.replace(/\s/g, '')}`); followed(l) }}><Phone className="h-4 w-4" />Call</Button>}
                    <Button size="sm" variant="ghost" onClick={() => copyText(msg)}><Copy className="h-4 w-4" />Copy</Button>
                    <Button size="sm" variant="ghost" onClick={() => followed(l)}>I’ve done it</Button>
                  </div>
                </div>
              )}
              <input defaultValue={l.notes} onBlur={(e) => upd(l.id, { notes: e.target.value })} placeholder="Notes" className="mt-3 h-9 w-full rounded-lg bg-subtle px-3 text-[13px] outline-none" />
            </section>
          )
        })}</div>
      ) : <div className="card p-6 text-[14px] text-muted">{show === 'open' ? 'No open enquiries. When someone calls, messages or emails, add them here so nobody slips away.' : 'Nothing here yet.'}</div>}
    </div>
  )
}
