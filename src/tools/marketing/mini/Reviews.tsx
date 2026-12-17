import { useMemo, useState } from 'react'
import QRCode from 'qrcode'
import { Copy, Mail, MessageSquare, QrCode, Star } from 'lucide-react'
import { Button } from '@/components/ui/Button'
import { toast } from '@/components/ui/Toast'
import { useStore } from '@/lib/store'
import { cn } from '@/lib/cn'
import { useCtx } from '../brain'
import { download } from '../draw'
import { canAskAgain, checkReviewMessage } from '../managers'
import { newId, useMkt } from '../store'
import { ManagerNotes, MiniHeader, PinStat, ShowMore, fmtDay } from '../ui'

export function ReviewsPage() {
  const b = useStore((st) => st.business)
  const c = useCtx()
  const s = useMkt()
  const link = s.gbp.review.trim()
  const defaultMsg = `Hi {first}, thanks for choosing ${b?.name || 'us'}! If you have a minute, we’d love an honest review on Google. It really helps other ${c.pb.noun.customer} find us.`
  const [msg, setMsg] = useState(s.reviewMessage || defaultMsg)
  const [name, setName] = useState('')
  const [contact, setContact] = useState('')
  const checked = useMemo(() => checkReviewMessage(msg, link), [msg, link])
  const finalFor = (n: string) => checked.text.replace(/\{first\}/g, n.trim().split(/\s+/)[0] || 'there')
  const isEmail = /@/.test(contact)
  const ask = async (via: 'email' | 'sms' | 'copy') => {
    const gate = canAskAgain(contact || name, s.reviews)
    if (!gate.ok) { toast.error(gate.why); return }
    const text = finalFor(name)
    if (via === 'email') window.open(`mailto:${encodeURIComponent(contact)}?subject=${encodeURIComponent(`Thanks from ${b?.name || 'us'}`)}&body=${encodeURIComponent(text)}`)
    else if (via === 'sms') window.open(`sms:${contact.replace(/[^\d+]/g, '')}?body=${encodeURIComponent(text)}`)
    else { try { await navigator.clipboard.writeText(text) } catch { /* blocked */ } }
    s.addReview({ id: newId(), name: name.trim() || contact.trim(), contact: contact.trim(), via, at: new Date().toISOString() })
    setName(''); setContact('')
    toast.success(via === 'copy' ? 'Copied. Paste it in a message to them.' : 'Opened your ' + (via === 'email' ? 'email' : 'messages') + ' app with the message ready')
    if (gate.why) toast(gate.why)
  }
  const qr = async () => { if (!link) return; download(await QRCode.toDataURL(link, { width: 1200, margin: 2 }), 'google-review-qr.png'); toast.success('QR code saved. Put it on your counter, receipts or invoices.') }
  const month = s.reviews.filter((r) => new Date(r.at).getMonth() === new Date().getMonth())

  return (
    <div>
      <MiniHeader id="reviews" />
      <div className="grid grid-cols-[minmax(0,1fr)_minmax(0,1fr)] gap-5">
        <div className="space-y-5">
          <section className="card p-6">
            <h3 className="text-[16px] font-semibold">Ask a happy customer</h3>
            <p className="mt-1 text-[13.5px] text-muted">Best time for a {c.profile.type.toLowerCase()}: {c.pb.reviewWhen.charAt(0).toLowerCase() + c.pb.reviewWhen.slice(1)}</p>
            <div className="mt-4 grid grid-cols-2 gap-3">
              <label className="block"><span className="label mb-1 block">Their name</span><input value={name} onChange={(e) => setName(e.target.value)} className="h-11 w-full rounded-xl border border-line bg-surface px-3 text-[15px] outline-none focus:border-ink/40" /></label>
              <label className="block"><span className="label mb-1 block">Email or mobile</span><input value={contact} onChange={(e) => setContact(e.target.value)} className="h-11 w-full rounded-xl border border-line bg-surface px-3 text-[15px] outline-none focus:border-ink/40" /></label>
            </div>
            <div className="mt-4 flex flex-wrap gap-2">
              <Button variant="accent" disabled={!link || !contact.trim()} onClick={() => ask(isEmail ? 'email' : 'sms')}>{isEmail ? <Mail className="h-4 w-4" /> : <MessageSquare className="h-4 w-4" />}{isEmail ? 'Send by email' : 'Send by text'}</Button>
              <Button variant="secondary" disabled={!link} onClick={() => ask('copy')}><Copy className="h-4 w-4" />Copy message</Button>
            </div>
            {!link && <p className="mt-3 text-[13px] text-amber-700 dark:text-amber-300">Add your Google review link below first.</p>}
            <p className="mt-3 text-[12.5px] text-muted">Your email or messages app opens with the message ready, so it comes from you. Automatic sending is coming soon.</p>
          </section>
          <section className="card p-6">
            <h3 className="mb-2 text-[16px] font-semibold">Your Google review link</h3>
            <input defaultValue={link} onBlur={(e) => s.set({ gbp: { ...s.gbp, review: e.target.value.trim() } })} placeholder="https://g.page/r/.../review" className="h-11 w-full rounded-xl border border-line bg-surface px-3 text-[14px] outline-none focus:border-ink/40" />
            <ShowMore label="How to find it" className="mt-1">
              <ol className="space-y-1 text-[13px] text-muted">
                <li>1. Open business.google.com (or search your business name on Google while signed in).</li>
                <li>2. Press <b>Ask for reviews</b> (or “Get more reviews”).</li>
                <li>3. Copy the link it shows and paste it here.</li>
              </ol>
            </ShowMore>
            <div className="mt-3 flex gap-2">
              <Button size="sm" variant="secondary" disabled={!link} onClick={qr}><QrCode className="h-4 w-4" />Download a review QR code</Button>
              {link && <Button size="sm" variant="ghost" onClick={() => window.open(link, '_blank')}>Test the link</Button>}
            </div>
          </section>
          <section className="card p-6">
            <h3 className="mb-2 text-[16px] font-semibold">The message</h3>
            <textarea value={msg} onChange={(e) => setMsg(e.target.value)} onBlur={() => s.set({ reviewMessage: msg })} rows={4} className="w-full rounded-xl border border-line bg-surface p-3 text-[14px] leading-relaxed outline-none focus:border-ink/40" />
            <p className="mt-1 text-[12px] text-muted">{'{first}'} becomes their first name.</p>
            <ManagerNotes check={checked.check} />
          </section>
        </div>
        <section className="card p-6">
          <div className="mb-3 flex items-center gap-2"><h3 className="flex-1 text-[16px] font-semibold">Requests</h3><span className="text-[13px] text-muted">{month.length} this month</span><PinStat id="reviews.sent" /></div>
          {s.reviews.length ? (
            <div className="divide-y divide-line">
              {s.reviews.slice(0, 40).map((r) => (
                <div key={r.id} className="flex items-center gap-3 py-2.5">
                  <div className="min-w-0 flex-1"><p className="truncate text-[14px] font-medium">{r.name}</p><p className="text-[12.5px] text-muted">{fmtDay(r.at)} · {{ email: 'email', sms: 'text', copy: 'copied' }[r.via]}</p></div>
                  <button onClick={() => s.updateReview(r.id, { reviewed: !r.reviewed })} className={cn('inline-flex items-center gap-1 rounded-full px-2.5 py-1 text-[12px] font-semibold ring-1 ring-inset', r.reviewed ? 'bg-good/10 text-good ring-good/30' : 'text-muted ring-line hover:bg-subtle')}><Star className={cn('h-3 w-3', r.reviewed && 'fill-current')} />{r.reviewed ? 'Left a review' : 'Mark as reviewed'}</button>
                </div>
              ))}
            </div>
          ) : <p className="text-[13.5px] text-muted">People you ask show up here, so you never ask the same person twice in a month.</p>}
          <ShowMore label="Google’s review rules" className="mt-4">
            <ul className="space-y-1 text-[13px] text-muted">
              <li>• Ask every customer, not only the happy ones you pick.</li>
              <li>• Never offer anything in return for a review.</li>
              <li>• Don’t write reviews for yourself or ask staff and family to.</li>
              <li>• The manager blocks messages that break these rules.</li>
            </ul>
          </ShowMore>
        </section>
      </div>
    </div>
  )
}
