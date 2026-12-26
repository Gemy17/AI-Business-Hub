import { useMemo, useState } from 'react'
import { Copy, Mail, MessageSquare, Send, Trash2, UserPlus, Users } from 'lucide-react'
import { Button } from '@/components/ui/Button'
import { toast } from '@/components/ui/Toast'
import { cn } from '@/lib/cn'
import { useStore } from '@/lib/store'
import { useCtx } from '../brain'
import { upcoming } from '../kb/seasons'
import { checkMessage } from '../managers'
import { newId, useMkt, type CampaignKind } from '../store'
import { ComingSoon, copyText, ManagerNotesList, OffNote, SubTabs, ToolTop, useTab, fmtDay } from '../ui'
import { CAMPAIGN_NAME, campaignWords } from '../words'

type Tab = 'write' | 'people' | 'sent'
const field = 'h-10 w-full rounded-xl border border-line bg-surface px-3 text-[14px] outline-none focus:border-ink/40'
const firstName = (n: string) => n.trim().split(/\s+/)[0] || 'there'

/** Email & SMS (main tool): your customer list, ready-made messages, and sending from your own email or phone. */
export function EmailPage() {
  const on = useMkt((s) => !s.off.email)
  const count = useMkt((s) => s.contacts.length)
  const [tab, setTab] = useTab<Tab>(count ? 'write' : 'people')
  if (!on) return <OffNote name="Email & SMS" />
  return (
    <div>
      <ToolTop title="Email & SMS" sub="Keep in touch with your customers. People who already know you are the easiest to win back." />
      <SubTabs tabs={[{ id: 'write', label: 'Write a message', icon: Send }, { id: 'people', label: `Your customers (${count})`, icon: Users }, { id: 'sent', label: 'Sent', icon: Mail }]} value={tab} onChange={setTab} />
      {tab === 'write' && <Write goPeople={() => setTab('people')} />}
      {tab === 'people' && <People />}
      {tab === 'sent' && <Sent />}
    </div>
  )
}

function Write({ goPeople }: { goPeople: () => void }) {
  const c = useCtx()
  const s = useMkt()
  const b = useStore((st) => st.business)
  const [kind, setKind] = useState<CampaignKind>('news')
  const [channel, setChannel] = useState<'email' | 'sms'>('email')
  const [seed, setSeed] = useState(0)
  const offer = s.offers.find((o) => o.active && new Date(o.ends).getTime() > Date.now())
  const event = useMemo(() => upcoming(new Date(), 30, b?.state !== 'INTL').find((e) => !e.quiet), [b?.state])
  const made = useMemo(() => campaignWords(c, kind, { offer, review: s.gbp.review, event: event?.name, seed }), [c, kind, offer, s.gbp.review, event, seed])
  const [subject, setSubject] = useState<string | null>(null)
  const [body, setBody] = useState<string | null>(null)
  const subj = subject ?? made.subject
  const text = body ?? (channel === 'email' ? made.body : made.sms)
  const reset = () => { setSubject(null); setBody(null) }

  const okPeople = s.contacts.filter((p) => p.consent && (channel === 'email' ? p.email : p.phone))
  const reach = s.contacts.filter((p) => (channel === 'email' ? p.email : p.phone))
  const notes = checkMessage(channel, subj, text, okPeople.length, reach.length, b?.name || '')
  const personal = (n: string) => text.replaceAll('{first}', firstName(n))

  const record = (sentTo: number) => s.set({ campaigns: [{ id: newId(), kind, channel, subject: subj, body: text, at: new Date().toISOString(), sentTo }, ...s.campaigns].slice(0, 300) })
  const sendAll = () => {
    if (!okPeople.length) return toast.error('Add customers who said yes to messages first.')
    if (channel === 'email') {
      const bcc = okPeople.slice(0, 50).map((p) => p.email).join(',')
      window.open(`mailto:?bcc=${encodeURIComponent(bcc)}&subject=${encodeURIComponent(subj)}&body=${encodeURIComponent(text.replaceAll('{first}', 'there'))}`)
      if (okPeople.length > 50) toast(`Opened for the first 50. Most email apps take about 50 at a time; send the rest one by one below.`)
    } else {
      window.open(`sms:${okPeople.slice(0, 20).map((p) => p.phone.replace(/\s/g, '')).join(',')}?&body=${encodeURIComponent(text.replaceAll('{first}', 'there'))}`)
    }
    record(Math.min(okPeople.length, channel === 'email' ? 50 : 20))
  }
  const sendOne = (p: (typeof okPeople)[number]) => {
    if (channel === 'email') window.open(`mailto:${encodeURIComponent(p.email)}?subject=${encodeURIComponent(subj)}&body=${encodeURIComponent(personal(p.name))}`)
    else window.open(`sms:${p.phone.replace(/\s/g, '')}?&body=${encodeURIComponent(personal(p.name))}`)
  }

  return (
    <div className="grid grid-cols-[minmax(0,1.3fr)_minmax(0,1fr)] gap-5">
      <section className="card p-6">
        <p className="mb-2 text-[13px] font-semibold">What kind of message?</p>
        <div className="flex flex-wrap gap-1.5">{(Object.keys(CAMPAIGN_NAME) as CampaignKind[]).map((k) => <button key={k} onClick={() => { setKind(k); reset() }} title={CAMPAIGN_NAME[k].sub} className={cn('rounded-full px-3 py-1.5 text-[13px] font-medium', kind === k ? 'bg-ink text-bg' : 'bg-subtle text-muted hover:text-ink')}>{CAMPAIGN_NAME[k].label}</button>)}</div>
        {kind === 'offer' && !offer && <p className="mt-2 text-[12.5px] text-muted">No offer running yet. Make one in Offers and it’s used here.</p>}
        <div className="mt-4 flex gap-1.5">
          {(['email', 'sms'] as const).map((ch) => <button key={ch} onClick={() => { setChannel(ch); setBody(null) }} className={cn('inline-flex h-9 items-center gap-2 rounded-xl px-3 text-[13px] font-medium', channel === ch ? 'bg-ink text-bg' : 'bg-subtle text-muted')}>{ch === 'email' ? <Mail className="h-4 w-4" /> : <MessageSquare className="h-4 w-4" />}{ch === 'email' ? 'Email' : 'Text (SMS)'}</button>)}
          <Button size="sm" variant="ghost" onClick={() => { setSeed(seed + 1); reset() }}>Try other words</Button>
        </div>
        {channel === 'email' && <input value={subj} onChange={(e) => setSubject(e.target.value)} className={cn(field, 'mt-4 font-medium')} aria-label="Subject" />}
        <textarea value={text} onChange={(e) => setBody(e.target.value)} rows={channel === 'email' ? 11 : 4} className="mt-2 w-full rounded-xl border border-line bg-surface px-3 py-2 text-[14px] outline-none focus:border-ink/40" aria-label="Message" />
        <p className="text-[12px] text-muted">{'{first}'} becomes each person’s first name.{channel === 'sms' ? ` ${text.length} characters.` : ''}</p>
        <ManagerNotesList notes={notes} />
        <div className="mt-2 flex flex-wrap gap-2">
          <Button variant="accent" onClick={sendAll}><Send className="h-4 w-4" />Send to {okPeople.length} {okPeople.length === 1 ? 'person' : 'people'}</Button>
          <Button variant="ghost" onClick={() => copyText(channel === 'email' ? `${subj}\n\n${text}` : text)}><Copy className="h-4 w-4" />Copy</Button>
        </div>
        <ComingSoon className="mt-4" what="Sending by itself, on a schedule" />
      </section>
      <section className="card p-6">
        <h3 className="text-[15px] font-semibold">Send one by one</h3>
        <p className="mb-3 text-[13px] text-muted">Each one opens with their own name filled in.</p>
        {okPeople.length ? (
          <div className="max-h-[440px] space-y-1 overflow-auto">{okPeople.map((p) => (
            <div key={p.id} className="flex items-center gap-2 rounded-lg px-2 py-1.5 hover:bg-subtle"><span className="min-w-0 flex-1 truncate text-[13.5px]">{p.name || p.email || p.phone}</span><Button size="sm" variant="ghost" onClick={() => sendOne(p)}>Open</Button></div>
          ))}</div>
        ) : <div className="rounded-xl bg-subtle p-4 text-[13.5px] text-muted">No customers yet. <button onClick={goPeople} className="font-medium text-accent">Add your customers</button></div>}
      </section>
    </div>
  )
}

function People() {
  const s = useMkt()
  const [name, setName] = useState('')
  const [email, setEmail] = useState('')
  const [phone, setPhone] = useState('')
  const [consent, setConsent] = useState(true)
  const [paste, setPaste] = useState('')
  const add = () => {
    if (!email.trim() && !phone.trim()) return toast.error('Add an email or a phone number.')
    if (email && !/^\S+@\S+\.\S+$/.test(email.trim())) return toast.error('That email doesn’t look right.')
    if (s.contacts.some((p) => (email && p.email === email.trim().toLowerCase()) || (phone && p.phone === phone.trim()))) return toast.error('They’re already on your list.')
    s.set({ contacts: [{ id: newId(), name: name.trim(), email: email.trim().toLowerCase(), phone: phone.trim(), consent, addedAt: new Date().toISOString() }, ...s.contacts] })
    setName(''); setEmail(''); setPhone('')
  }
  const importList = () => {
    const rows = paste.split(/\n+/).map((l) => l.split(/[,\t;]/).map((x) => x.trim())).filter((r) => r.some(Boolean))
    const have = new Set(s.contacts.flatMap((p) => [p.email, p.phone]).filter(Boolean))
    const added = rows.map((r) => {
      const em = r.find((x) => /^\S+@\S+\.\S+$/.test(x))?.toLowerCase() || ''
      const ph = r.find((x) => /^[+\d][\d\s()-]{7,}$/.test(x)) || ''
      const nm = r.find((x) => x && x !== em && x !== ph && !/@/.test(x)) || ''
      return { id: newId(), name: nm, email: em, phone: ph, consent: true, addedAt: new Date().toISOString() }
    }).filter((p) => (p.email || p.phone) && !have.has(p.email) && !have.has(p.phone))
    s.set({ contacts: [...added, ...s.contacts] })
    setPaste('')
    toast.success(`Added ${added.length} ${added.length === 1 ? 'person' : 'people'}`)
  }
  return (
    <div className="grid grid-cols-[minmax(0,1fr)_minmax(0,1.2fr)] gap-5">
      <div className="space-y-5">
        <section className="card p-6">
          <h3 className="mb-3 text-[16px] font-semibold">Add a customer</h3>
          <div className="space-y-2">
            <input value={name} onChange={(e) => setName(e.target.value)} placeholder="Name" className={field} />
            <input value={email} onChange={(e) => setEmail(e.target.value)} placeholder="Email" className={field} />
            <input value={phone} onChange={(e) => setPhone(e.target.value)} placeholder="Mobile" className={field} />
          </div>
          <label className="mt-3 flex items-start gap-2 text-[13px]"><input type="checkbox" checked={consent} onChange={(e) => setConsent(e.target.checked)} className="mt-0.5" />They said yes to getting messages from us</label>
          <Button className="mt-3" variant="secondary" onClick={add}><UserPlus className="h-4 w-4" />Add</Button>
        </section>
        <section className="card p-6">
          <h3 className="text-[16px] font-semibold">Paste a list</h3>
          <p className="text-[13px] text-muted">One person per line: name, email, mobile. Only add people who said yes to hearing from you.</p>
          <textarea value={paste} onChange={(e) => setPaste(e.target.value)} rows={5} placeholder={'Sam Lee, sam@example.com, 0400 000 000'} className="mt-2 w-full rounded-xl border border-line bg-surface px-3 py-2 text-[13.5px] outline-none focus:border-ink/40" />
          <Button className="mt-2" size="sm" variant="secondary" disabled={!paste.trim()} onClick={importList}>Add these people</Button>
        </section>
      </div>
      <section className="card p-6">
        <h3 className="mb-3 text-[16px] font-semibold">Your customers ({s.contacts.length})</h3>
        {s.contacts.length ? (
          <div className="max-h-[560px] divide-y divide-line overflow-auto">{s.contacts.map((p) => (
            <div key={p.id} className="flex items-center gap-3 py-2">
              <div className="min-w-0 flex-1"><p className="truncate text-[14px] font-medium">{p.name || p.email || p.phone}</p><p className="truncate text-[12.5px] text-muted">{[p.email, p.phone].filter(Boolean).join(' · ')}</p></div>
              <label className="flex items-center gap-1.5 text-[12px] text-muted"><input type="checkbox" checked={p.consent} onChange={(e) => s.set({ contacts: s.contacts.map((x) => (x.id === p.id ? { ...x, consent: e.target.checked } : x)) })} />Said yes</label>
              <button onClick={() => s.set({ contacts: s.contacts.filter((x) => x.id !== p.id) })} className="rounded-lg p-1.5 text-muted hover:bg-subtle hover:text-bad" aria-label="Remove"><Trash2 className="h-4 w-4" /></button>
            </div>
          ))}</div>
        ) : <p className="rounded-xl bg-subtle p-4 text-[13.5px] text-muted">No one yet. Add past customers who said they’re happy to hear from you.</p>}
        <p className="mt-3 text-[12px] text-muted">Kept on this computer, for this business only.</p>
      </section>
    </div>
  )
}

function Sent() {
  const list = useMkt((s) => s.campaigns)
  if (!list.length) return <div className="card p-6 text-[14px] text-muted">Nothing sent yet.</div>
  return (
    <div className="card divide-y divide-line">{list.map((m) => (
      <div key={m.id} className="flex items-center gap-3 px-6 py-3">
        {m.channel === 'email' ? <Mail className="h-4 w-4 text-muted" /> : <MessageSquare className="h-4 w-4 text-muted" />}
        <div className="min-w-0 flex-1"><p className="truncate text-[14px] font-medium">{m.channel === 'email' ? m.subject : m.body.slice(0, 80)}</p><p className="text-[12.5px] text-muted">{CAMPAIGN_NAME[m.kind].label} · {fmtDay(m.at)} · {m.sentTo} {m.sentTo === 1 ? 'person' : 'people'}</p></div>
      </div>
    ))}</div>
  )
}
