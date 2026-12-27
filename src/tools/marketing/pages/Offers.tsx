import { useMemo, useState } from 'react'
import { Copy, Download, FileText, Gift, Megaphone, Tag, Trash2 } from 'lucide-react'
import { Button } from '@/components/ui/Button'
import { Switch } from '@/components/ui/Controls'
import { toast } from '@/components/ui/Toast'
import { cn } from '@/lib/cn'
import { applyVoice, useCtx, type Ctx } from '../brain'
import { checkOffer, checkPage, checkPost, checkReferral } from '../managers'
import { designForPost, postNetworks } from '../plan'
import { newId, useMkt, type Offer, type OfferKind } from '../store'
import { PinStat, ShowMore, copyText, ManagerNotesList, OffNote, SubTabs, ToolTop, useTab, fmtDay } from '../ui'
import { makeCode, OFFER_KIND, offerWords, pageHtml, pageWords, referralWords } from '../words'

type Tab = 'offer' | 'refer' | 'page'
const field = 'h-10 w-full rounded-xl border border-line bg-surface px-3 text-[14px] outline-none focus:border-ink/40'
const inDays = (n: number) => { const d = new Date(Date.now() + n * 86_400_000); return d.toISOString().slice(0, 10) }

/** Offers (main tool). Built in: Referrals and Page Writer. */
export function OffersPage() {
  const on = useMkt((s) => !s.off.offers)
  const [tab, setTab] = useTab<Tab>('offer')
  if (!on) return <OffNote name="Offers" />
  return (
    <div>
      <ToolTop title="Offers" sub="A good reason to choose you today. Make a deal, reward customers who send friends, and get a simple web page for it." />
      <SubTabs tabs={[{ id: 'offer', label: 'Deals', icon: Tag }, { id: 'refer', label: 'Refer a friend', icon: Gift }, { id: 'page', label: 'Web page', icon: FileText }]} value={tab} onChange={setTab} />
      {tab === 'offer' && <Deals />}
      {tab === 'refer' && <Refer />}
      {tab === 'page' && <PageWriter />}
    </div>
  )
}

/** Puts a ready post (with an offer picture) into Posts, waiting for the owner's OK. */
function postAbout(c: Ctx, text: string, headline: string, sub: string) {
  const s = useMkt.getState()
  const d = { ...designForPost(c, 'offer', text, undefined, s.posts.length), headline, sub, template: 'offer' }
  s.saveDesign(d)
  s.addPosts([checkPost({ id: newId(), createdAt: new Date().toISOString(), pillar: 'offer', text, networks: postNetworks(c), when: new Date(Date.now() + 2 * 3_600_000).toISOString(), status: 'waiting', designId: d.id, from: 'offers' }, c, s.posts)])
  toast.success('Post made, with a picture. It’s waiting in Posts.')
}

function Deals() {
  const c = useCtx()
  const s = useMkt()
  const [kind, setKind] = useState<OfferKind>('first')
  const [amount, setAmount] = useState('')
  const made = useMemo(() => offerWords(c, kind, amount), [c, kind, amount])
  const [title, setTitle] = useState<string | null>(null)
  const [details, setDetails] = useState<string | null>(null)
  const [terms, setTerms] = useState<string | null>(null)
  const [ends, setEnds] = useState(inDays(21))
  const [code, setCode] = useState(() => makeCode(c.b?.name, String(new Date().getFullYear() % 100)))
  const t = title ?? made.title, d = details ?? made.details, tr = terms ?? made.terms
  const notes = checkOffer(t, d, tr, ends)
  const save = () => {
    const o: Offer = { id: newId(), kind, title: t, details: d, terms: tr, ends: new Date(ends + 'T23:59:00').toISOString(), code, createdAt: new Date().toISOString(), active: true }
    s.set({ offers: [o, ...s.offers.map((x) => ({ ...x, active: false }))], offer: t })
    setTitle(null); setDetails(null); setTerms(null)
    toast.success('Offer saved. Posts and emails will use it.')
  }
  const text = (o: Pick<Offer, 'title' | 'details' | 'ends' | 'code'>) => applyVoice(`${o.title}! ${o.details} Ends ${new Date(o.ends).toLocaleDateString('en-AU', { day: 'numeric', month: 'long' })}.${o.code ? ` Use code ${o.code}.` : ''} ${c.pb.cta}: ${c.link}`, c.brand.voice)
  return (
    <div className="grid grid-cols-[minmax(0,1.2fr)_minmax(0,1fr)] gap-5">
      <section className="card p-6">
        <p className="mb-2 text-[13px] font-semibold">What kind of deal?</p>
        <div className="grid grid-cols-3 gap-2">{(Object.keys(OFFER_KIND) as OfferKind[]).map((k) => (
          <button key={k} onClick={() => { setKind(k); setTitle(null); setDetails(null); setTerms(null) }} className={cn('rounded-xl px-3 py-2.5 text-left ring-1 ring-inset', kind === k ? 'bg-ink text-bg ring-ink' : 'ring-line hover:bg-subtle')}>
            <span className="block text-[13.5px] font-semibold">{OFFER_KIND[k].label}</span><span className={cn('block text-[12px]', kind === k ? 'text-bg/70' : 'text-muted')}>{OFFER_KIND[k].sub}</span>
          </button>
        ))}</div>
        <label className="mt-4 block text-[13px]"><span className="label mb-1 block">How much? (e.g. 10%, $20, a free check-up)</span><input value={amount} onChange={(e) => { setAmount(e.target.value); setTitle(null) }} placeholder={OFFER_KIND[kind].example} className={field} /></label>
        <label className="mt-3 block text-[13px]"><span className="label mb-1 block">Offer</span><input value={t} onChange={(e) => setTitle(e.target.value)} className={cn(field, 'font-semibold')} /></label>
        <label className="mt-3 block text-[13px]"><span className="label mb-1 block">Ends</span><input type="date" value={ends} onChange={(e) => setEnds(e.target.value)} className={field} /></label>
        <ShowMore label="More options" className="mt-2">
          <label className="block text-[13px]"><span className="label mb-1 block">One line about it</span><input value={d} onChange={(e) => setDetails(e.target.value)} className={field} /></label>
          <label className="mt-3 block text-[13px]"><span className="label mb-1 block">Code (optional)</span><input value={code} onChange={(e) => setCode(e.target.value.toUpperCase().replace(/[^A-Z0-9]/g, ''))} className={field} /></label>
          <label className="mt-3 block text-[13px]"><span className="label mb-1 block">Small print</span><input value={tr} onChange={(e) => setTerms(e.target.value)} className={field} /></label>
        </ShowMore>
        <ManagerNotesList notes={notes} />
        <div className="mt-2 flex gap-2"><Button variant="accent" onClick={save}>Save this offer</Button></div>
      </section>
      <section className="card p-6">
        <div className="mb-3 flex items-center gap-2"><h3 className="flex-1 text-[16px] font-semibold">Your offers</h3><PinStat id="offers.now" /></div>
        {s.offers.length ? <div className="space-y-3">{s.offers.map((o) => {
          const over = new Date(o.ends).getTime() < Date.now()
          return (
            <div key={o.id} className="rounded-xl bg-subtle p-4">
              <div className="flex items-start gap-3">
                <div className="min-w-0 flex-1"><p className="text-[14.5px] font-semibold">{o.title}</p><p className="text-[12.5px] text-muted">{over ? 'Ended' : `Ends ${fmtDay(o.ends)}`}{o.code ? ` · code ${o.code}` : ''}</p></div>
                <Switch label="Offer on" checked={o.active && !over} onChange={(v) => s.set({ offers: s.offers.map((x) => ({ ...x, active: x.id === o.id ? v : v ? false : x.active })), offer: v ? o.title : '' })} />
              </div>
              <div className="mt-2 flex flex-wrap gap-1.5">
                <Button size="sm" variant="secondary" onClick={() => postAbout(c, text(o), o.title, o.code ? `Code ${o.code} · ${c.link}` : c.link)}><Megaphone className="h-4 w-4" />Make a post</Button>
                <Button size="sm" variant="ghost" onClick={() => copyText(text(o))}><Copy className="h-4 w-4" />Copy</Button>
                <Button size="sm" variant="ghost" onClick={() => s.set({ offers: s.offers.filter((x) => x.id !== o.id) })} aria-label="Delete"><Trash2 className="h-4 w-4" /></Button>
              </div>
            </div>
          )
        })}</div> : <p className="rounded-xl bg-subtle p-4 text-[13.5px] text-muted">No offers yet. A first-time deal is a great place to start.</p>}
      </section>
    </div>
  )
}

function Refer() {
  const c = useCtx()
  const s = useMkt()
  const r = s.referral.code ? s.referral : { ...s.referral, code: makeCode(c.b?.name, 'FRIEND') }
  const setR = (p: Partial<typeof r>) => s.set({ referral: { ...r, ...p } })
  const w = referralWords(c, r.give, r.get, r.code)
  return (
    <div className="grid grid-cols-[minmax(0,1fr)_minmax(0,1.2fr)] gap-5">
      <section className="card p-6">
        <div className="flex items-center gap-3"><h3 className="flex-1 text-[16px] font-semibold">Reward customers who send friends</h3><Switch label="Referrals on" checked={r.on} onChange={(v) => setR({ on: v })} /></div>
        <p className="text-[13.5px] text-muted">Word of mouth is the best marketing there is. A small thank-you on both sides makes it happen more.</p>
        <label className="mt-4 block text-[13px]"><span className="label mb-1 block">The friend gets</span><input value={r.give} onChange={(e) => setR({ give: e.target.value })} placeholder="10% off their first booking" className={field} /></label>
        <label className="mt-3 block text-[13px]"><span className="label mb-1 block">Your customer gets</span><input value={r.get} onChange={(e) => setR({ get: e.target.value })} placeholder="$20 off their next booking" className={field} /></label>
        <label className="mt-3 block text-[13px]"><span className="label mb-1 block">Code</span><input value={r.code} onChange={(e) => setR({ code: e.target.value.toUpperCase().replace(/[^A-Z0-9]/g, '') })} className={field} /></label>
        <ManagerNotesList notes={checkReferral(r.give, r.get, r.code)} />
      </section>
      <section className="card space-y-3 p-6">
        {[{ k: 'Card or post', v: w.card }, { k: 'Message customers share with friends', v: w.share }, { k: 'Thank-you when a friend comes', v: w.thanks }].map((x) => (
          <div key={x.k} className="rounded-xl bg-subtle p-4"><p className="label">{x.k}</p><p className="mt-1 text-[14px]">{x.v}</p><Button className="mt-2" size="sm" variant="ghost" onClick={() => copyText(x.v)}><Copy className="h-4 w-4" />Copy</Button></div>
        ))}
        <Button variant="secondary" onClick={() => postAbout(c, w.card, 'Refer a friend', `Code ${r.code}`)}><Megaphone className="h-4 w-4" />Make a post about it</Button>
      </section>
    </div>
  )
}

function PageWriter() {
  const c = useCtx()
  const s = useMkt()
  const [about, setAbout] = useState<string>('service')
  const offer = s.offers.find((o) => o.id === about)
  const w0 = useMemo(() => pageWords(c, offer), [c, offer])
  const [head, setHead] = useState<string | null>(null)
  const [sub, setSub] = useState<string | null>(null)
  const w = { ...w0, head: head ?? w0.head, sub: sub ?? w0.sub }
  const html = pageHtml(c, w, c.link)
  const save = () => { const url = URL.createObjectURL(new Blob([html], { type: 'text/html' })); const a = document.createElement('a'); a.href = url; a.download = `${(offer?.title || c.profile.services[0] || 'page').toLowerCase().replace(/[^a-z0-9]+/g, '-').slice(0, 40)}.html`; a.click(); setTimeout(() => URL.revokeObjectURL(url), 2000) }
  return (
    <div className="grid grid-cols-[minmax(0,1fr)_minmax(0,1.2fr)] gap-5">
      <section className="card p-6">
        <h3 className="text-[16px] font-semibold">A simple page for your website</h3>
        <p className="text-[13.5px] text-muted">Written for you. Download it, or copy the words into your website builder.</p>
        <label className="mt-4 block text-[13px]"><span className="label mb-1 block">What is it about?</span>
          <select value={about} onChange={(e) => { setAbout(e.target.value); setHead(null); setSub(null) }} className={field}>
            <option value="service">Your main service</option>
            {s.offers.map((o) => <option key={o.id} value={o.id}>Offer: {o.title}</option>)}
          </select>
        </label>
        <label className="mt-3 block text-[13px]"><span className="label mb-1 block">Heading</span><input value={w.head} onChange={(e) => setHead(e.target.value)} className={field} /></label>
        <label className="mt-3 block text-[13px]"><span className="label mb-1 block">First line</span><textarea value={w.sub} onChange={(e) => setSub(e.target.value)} rows={3} className="w-full rounded-xl border border-line bg-surface px-3 py-2 text-[14px] outline-none focus:border-ink/40" /></label>
        <ManagerNotesList notes={checkPage(w.head, w.sub, c.link, c.area)} />
        <div className="mt-2 flex gap-2">
          <Button variant="accent" onClick={save}><Download className="h-4 w-4" />Download the page</Button>
          <Button variant="ghost" onClick={() => copyText([w.head, w.sub, ...w.points.map((p) => `• ${p}`), w.cta, ...w.faq.map((f) => `${f.q}\n${f.a}`)].join('\n\n'), 'Words copied')}><Copy className="h-4 w-4" />Copy the words</Button>
        </div>
      </section>
      <section className="card overflow-hidden p-0">
        <iframe title="Page preview" srcDoc={html} sandbox="" className="h-[560px] w-full border-0 bg-white" />
      </section>
    </div>
  )
}
