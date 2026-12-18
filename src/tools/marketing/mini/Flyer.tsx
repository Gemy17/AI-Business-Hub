import { useEffect, useMemo, useRef, useState } from 'react'
import { CalendarPlus, Download, ExternalLink, FileDown, ImagePlus, Save, Trash2, X } from 'lucide-react'
import { useCanvaStatus } from '@/components/Canva'
import { editInCanva } from '@/lib/canva'
import { Button } from '@/components/ui/Button'
import { toast } from '@/components/ui/Toast'
import { useStore } from '@/lib/store'
import { cn } from '@/lib/cn'
import { useCtx } from '../brain'
import { PAPER, download, fileName, palette, renderFlyer, shrinkPhoto } from '../draw'
import { checkFlyer } from '../managers'
import { ymd } from '../plan'
import { addDays } from '../kb/seasons'
import { newId, useMkt, type Flyer, type FlyerSize } from '../store'
import { mkt } from '../social/api'
import { ManagerNotes, MiniHeader, PinStat, ShowMore } from '../ui'

export function FlyerPage() {
  const b = useStore((s) => s.business)
  const c = useCtx()
  const s = useMkt()
  const fresh = (): Flyer => ({
    id: newId(), createdAt: new Date().toISOString(), size: 'A5', headline: c.pb.flyer.headline,
    points: [...c.pb.flyer.points.slice(0, 2), c.profile.services[0] ? `${c.profile.services[0].charAt(0).toUpperCase()}${c.profile.services[0].slice(1)}` : c.pb.flyer.points[2]].filter(Boolean) as string[],
    offer: c.offer ? c.offer.charAt(0).toUpperCase() + c.offer.slice(1) : '',
    qr: c.link ? (c.link.startsWith('http') ? c.link : `https://${c.link}`) : '',
    contact: [c.profile.phone, c.link || c.profile.site?.replace(/^https?:\/\//, '')].filter(Boolean).join('\n'),
    scheme: 0, copies: 200, area: c.area,
  })
  const [f, setF] = useState<Flyer>(fresh)
  const checked = useMemo(() => checkFlyer(f, c), [f, c])
  const [img, setImg] = useState('')
  const photoRef = useRef<HTMLInputElement>(null)
  useEffect(() => { let live = true; renderFlyer(checked, c.brand, b, 0.6).then((u) => live && setImg(u)); return () => { live = false } }, [checked, c.brand, b])
  const set = (p: Partial<Flyer>) => setF((x) => ({ ...x, ...p }))
  const save = () => { s.saveFlyer(checked); toast.success('Flyer saved') }
  const pdf = async () => {
    const full = await renderFlyer(checked, c.brand, b, 2)
    const [wmm, hmm] = PAPER[f.size].mm.replace(' mm', '').split(' × ').map(Number)
    if (!mkt) { download(full, fileName(f.headline, 'png')); return }
    const r = await mkt.pdf({ image: full, wmm, hmm, name: fileName(`${b?.name || 'flyer'} ${f.size}`, 'pdf') })
    if (r.ok && r.result) { s.saveFlyer(checked); toast.success('PDF saved, ready to print') } else if (!r.ok) toast.error(r.error)
  }

  return (
    <div>
      <MiniHeader id="flyer" />
      <div className="grid grid-cols-[minmax(0,1fr)_minmax(0,1fr)] gap-5">
        <section className="card space-y-4 p-6">
          <div>
            <p className="label mb-2">Size</p>
            <div className="flex flex-wrap gap-2">{(Object.keys(PAPER) as FlyerSize[]).map((k) => <button key={k} onClick={() => set({ size: k })} className={cn('rounded-xl px-3 py-2 text-left text-[13px] ring-1 ring-inset', f.size === k ? 'bg-ink text-bg ring-ink' : 'ring-line hover:bg-subtle')}><b>{k}</b> <span className="opacity-70">{PAPER[k].mm}</span></button>)}</div>
          </div>
          <label className="block"><span className="label mb-1 block">Headline</span><input value={f.headline} onChange={(e) => set({ headline: e.target.value })} className="h-11 w-full rounded-xl border border-line bg-surface px-3 text-[15px] outline-none focus:border-ink/40" /></label>
          <div>
            <p className="label mb-1">Points (one per line)</p>
            <textarea value={f.points.join('\n')} onChange={(e) => set({ points: e.target.value.split('\n') })} rows={4} className="w-full rounded-xl border border-line bg-surface p-3 text-[14px] outline-none focus:border-ink/40" />
          </div>
          <label className="block"><span className="label mb-1 block">Offer (optional)</span><input value={f.offer} onChange={(e) => set({ offer: e.target.value })} placeholder={c.pb.offers[0]} className="h-11 w-full rounded-xl border border-line bg-surface px-3 text-[15px] outline-none focus:border-ink/40" /></label>
          <div className="grid grid-cols-2 gap-3">
            <label className="block"><span className="label mb-1 block">QR code opens</span><input value={f.qr} onChange={(e) => set({ qr: e.target.value })} placeholder="https://yourwebsite.com" className="h-11 w-full rounded-xl border border-line bg-surface px-3 text-[14px] outline-none focus:border-ink/40" /></label>
            <label className="block"><span className="label mb-1 block">Suburb you’ll drop it in</span><input value={f.area} onChange={(e) => set({ area: e.target.value })} className="h-11 w-full rounded-xl border border-line bg-surface px-3 text-[14px] outline-none focus:border-ink/40" /></label>
          </div>
          <label className="block"><span className="label mb-1 block">Contact details</span><textarea value={f.contact} onChange={(e) => set({ contact: e.target.value })} rows={2} className="w-full rounded-xl border border-line bg-surface p-3 text-[14px] outline-none focus:border-ink/40" /></label>
          <div className="flex flex-wrap items-center gap-2">
            {[0, 1, 2].map((i) => { const p = palette(c.brand, i); return <button key={i} onClick={() => set({ scheme: i })} aria-label={`Colour set ${i + 1}`} className={cn('grid h-10 w-12 place-items-center rounded-xl text-[12px] font-bold ring-2', f.scheme === i ? 'ring-ink' : 'ring-transparent')} style={{ background: p.bg, color: p.ink }}>Aa</button> })}
            <input ref={photoRef} type="file" accept="image/*" className="hidden" onChange={async (e) => { const x = e.target.files?.[0]; e.target.value = ''; if (x) set({ photo: await shrinkPhoto(x, 1800) }) }} />
            <Button variant="secondary" onClick={() => photoRef.current?.click()}><ImagePlus className="h-4 w-4" />{f.photo ? 'Change photo' : 'Add a photo'}</Button>
            {f.photo && <Button variant="ghost" onClick={() => set({ photo: undefined })}><X className="h-4 w-4" />Remove</Button>}
          </div>
          <label className="flex items-center gap-3"><span className="label">How many to print</span><input type="number" min={1} value={f.copies} onChange={(e) => set({ copies: Math.max(1, Number(e.target.value) || 1) })} className="h-10 w-28 rounded-xl border border-line bg-surface px-3" /></label>
          <ManagerNotes check={checked.check} />
        </section>
        <section className="card p-6">
          <div className="mb-3 flex items-center justify-between"><h3 className="text-[16px] font-semibold">Preview</h3><PinStat id="flyer.made" /></div>
          <div className="grid place-items-center rounded-2xl bg-subtle p-4">{img ? <img src={img} alt="Flyer preview" className="max-h-[560px] w-auto max-w-full shadow-pop" /> : <div className="aspect-[1/1.41] w-2/3 animate-pulse rounded bg-line" />}</div>
          <div className="mt-4 flex flex-wrap gap-2">
            <Button variant="accent" onClick={pdf}><FileDown className="h-4 w-4" />Download print PDF</Button>
            <Button variant="secondary" onClick={async () => download(await renderFlyer(checked, c.brand, b, 2), fileName(f.headline, 'png'))}><Download className="h-4 w-4" />Picture</Button>
            <EditInCanva flyer={checked} />
            <Button variant="ghost" onClick={save}><Save className="h-4 w-4" />Save</Button>
            <Button variant="ghost" onClick={() => { s.saveFlyer(checked); s.addTasks([{ id: newId(), date: ymd(addDays(new Date(), 3)), kind: 'flyer', title: `Drop ${f.copies} flyers${f.area ? ' in ' + f.area : ''}`, done: false, from: 'flyer' }]); toast.success('Flyer drop added to your calendar') }}><CalendarPlus className="h-4 w-4" />Plan a drop</Button>
          </div>
          <ShowMore label="Printing tips" className="mt-3">
            <ul className="space-y-1 text-[13px] text-muted">
              <li>• Office printers: print at 100% (“actual size”), not “fit to page”.</li>
              <li>• Print shops accept this PDF. Ask for 150gsm gloss or thicker.</li>
              <li>• Scans of the QR code show up in your website stats as coming from “flyer”.</li>
              <li>• Counting scans inside the Hub is coming soon.</li>
            </ul>
          </ShowMore>
        </section>
      </div>
      {s.flyers.length > 0 && (
        <section className="card mt-5 p-6">
          <h3 className="mb-3 text-[16px] font-semibold">Saved flyers</h3>
          <div className="divide-y divide-line">
            {s.flyers.map((x) => (
              <div key={x.id} className="flex items-center gap-3 py-2.5">
                <p className="flex-1 text-[14px]"><b>{x.headline}</b> <span className="text-muted">· {x.size} · {x.copies} copies{x.area ? ` · ${x.area}` : ''}</span></p>
                <Button size="sm" variant="ghost" onClick={() => setF({ ...x })}>Open</Button>
                <Button size="sm" variant="ghost" onClick={() => s.removeFlyer(x.id)} aria-label="Delete"><Trash2 className="h-4 w-4" /></Button>
              </div>
            ))}
          </div>
        </section>
      )}
    </div>
  )
}

/** Sends the flyer to the business's linked Canva at the same paper size, to finish it there. */
function EditInCanva({ flyer }: { flyer: Flyer }) {
  const st = useCanvaStatus()
  const c = useCtx()
  const b = useStore((x) => x.business)
  const [busy, setBusy] = useState(false)
  if (!st.linked) return null
  const go = async () => {
    setBusy(true)
    try {
      const png = await renderFlyer(flyer, c.brand, b, 2)
      await editInCanva(png, { title: flyer.headline || 'Flyer', width: PAPER[flyer.size].w * 2, height: PAPER[flyer.size].h * 2 })
      toast.success('Opened in Canva')
    } catch (e) { toast.error((e as Error).message) } finally { setBusy(false) }
  }
  return <Button variant="secondary" loading={busy} onClick={go}><ExternalLink className="h-4 w-4" />Edit in Canva</Button>
}
