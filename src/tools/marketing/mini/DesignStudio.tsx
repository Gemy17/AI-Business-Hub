import { useEffect, useMemo, useRef, useState } from 'react'
import { useNavigate, useSearchParams } from 'react-router-dom'
import { Download, ExternalLink, ImagePlus, Loader2, RotateCcw, Save, Send, Trash2, Upload, X } from 'lucide-react'
import { Button } from '@/components/ui/Button'
import { toast } from '@/components/ui/Toast'
import { useStore } from '@/lib/store'
import { cn } from '@/lib/cn'
import { useCtx, writePost } from '../brain'
import { DESIGN_TEMPLATES, SIZES, closestSize, download, fileName, palette, renderDesign, shrinkDataUrl, shrinkPhoto } from '../draw'
import { CanvaMark, CanvaPicker, openCanva, useCanvaStatus } from '@/components/Canva'
import { canvaPicture, editInCanva, linkCanva } from '@/lib/canva'
import { checkDesign, checkPost } from '../managers'
import { headlineFor, postNetworks } from '../plan'
import { newId, useMkt, type Design, type DesignSize } from '../store'
import { DesignImage, ManagerNotes, MiniHeader, PinStat, ShowMore } from '../ui'

export function DesignStudioPage() {
  const nav = useNavigate()
  const [params, setParams] = useSearchParams()
  const b = useStore((s) => s.business)
  const c = useCtx()
  const s = useMkt()
  const editId = params.get('edit')
  const forPost = params.get('post')
  const start = (): Design => {
    const ex = editId ? s.designs.find((d) => d.id === editId) : undefined
    if (ex) return ex
    const h = headlineFor(c, 'service', '')
    return { id: newId(), createdAt: new Date().toISOString(), template: 'headline', size: 'square', headline: h.headline, sub: h.sub, scheme: 0, cta: c.pb.cta }
  }
  const [d, setD] = useState<Design>(start)
  useEffect(() => { setD(start()) }, [editId]) // eslint-disable-line react-hooks/exhaustive-deps
  const checked = useMemo(() => checkDesign(d, c), [d, c])
  const file1 = useRef<HTMLInputElement>(null)
  const file2 = useRef<HTMLInputElement>(null)
  const set = (patch: Partial<Design>) => setD((x) => ({ ...x, ...patch }))
  const addPhoto = async (f: File | undefined, key: 'photo' | 'photo2') => { if (!f) return; try { set({ [key]: await shrinkPhoto(f) }) } catch (e) { toast.error((e as Error).message) } }
  const isNew = !s.designs.some((x) => x.id === d.id)

  const save = () => {
    const final = checked
    s.saveDesign(final)
    if (forPost) { s.updatePost(forPost, { designId: final.id }); setParams({ tab: 'week' }); toast.success('Picture added to the post'); nav('/tools/marketing/approve'); return final }
    toast.success(isNew ? 'Design saved' : 'Design updated')
    return final
  }
  const toPost = () => {
    const final = save()
    if (forPost) return
    const w = writePost(c, final.template === 'offer' ? 'offer' : final.template === 'tip' ? 'tip' : final.template === 'quote' ? 'proof' : 'service', { seed: Date.now() % 997 })
    const post = checkPost({ id: newId(), createdAt: new Date().toISOString(), pillar: 'service', text: w.text, template: w.template, networks: postNetworks(c), when: new Date(Date.now() + 3 * 3_600_000).toISOString(), status: 'waiting', designId: final.id, from: 'writer' }, c, s.posts)
    s.addPosts([post])
    toast.success('Post made with this picture. It’s in Ready to approve.', { action: { label: 'Open', onClick: () => nav('/tools/marketing/approve') } })
  }
  const own = useRef<HTMLInputElement>(null)
  const importOwn = async (files: FileList | null) => {
    if (!files?.length) return
    let last: Design | undefined
    for (const f of Array.from(files).slice(0, 10)) {
      try {
        const url = await new Promise<string>((res, rej) => { const r = new FileReader(); r.onload = () => res(String(r.result)); r.onerror = () => rej(new Error('Couldn’t read that file.')); r.readAsDataURL(f) })
        const image = await shrinkDataUrl(url)
        const img = new Image(); await new Promise((r) => { img.onload = r; img.onerror = r; img.src = image })
        last = { id: newId(), createdAt: new Date().toISOString(), template: 'headline', size: closestSize(img.width, img.height), headline: f.name.replace(/\.[a-z0-9]+$/i, '').replace(/[-_]+/g, ' '), sub: '', scheme: 0, image, own: true }
        s.saveDesign(last)
      } catch { toast.error(`“${f.name}” isn’t a picture we can use. Try a PNG or JPG.`) }
    }
    if (!last) return
    if (forPost) { s.updatePost(forPost, { designId: last.id }); toast.success('Your design is on the post'); nav('/tools/marketing/approve'); return }
    setParams({ tab: 'pictures', edit: last.id })
    toast.success(files.length > 1 ? `${files.length} designs added` : 'Your design is in. Make a post with it below.')
  }

  return (
    <div>
      <MiniHeader id="design" />
      <input ref={own} type="file" accept="image/png,image/jpeg,image/webp,image/gif" multiple className="hidden" onChange={(e) => { importOwn(e.target.files); e.target.value = '' }} />
      <div className="mb-4 flex flex-wrap items-center gap-3 rounded-2xl bg-subtle px-5 py-4">
        <div className="min-w-0 flex-1"><p className="text-[15px] font-semibold">Have your own designs?</p><p className="text-[13px] text-muted">Upload pictures you made yourself (PNG or JPG), or bring them in from Canva.</p></div>
        <Button variant="secondary" onClick={() => own.current?.click()}><Upload className="h-4 w-4" />Upload my own design</Button>
      </div>
      <div className="grid grid-cols-[minmax(0,1fr)_minmax(0,1.15fr)] gap-5">
        <section className="card space-y-5 p-6">
          {d.image ? (
            <div className="rounded-2xl bg-subtle p-4 text-[13.5px]">
              <p className="font-semibold">{d.own ? 'This is your own design' : 'This is your Canva design'}</p>
              <p className="mt-0.5 text-muted">It’s used just as it is. You can still make a post with it, or go back to a template.</p>
              <Button className="mt-3" size="sm" variant="secondary" onClick={() => set({ image: undefined, own: undefined })}><RotateCcw className="h-3.5 w-3.5" />Use a template instead</Button>
            </div>
          ) : (<>
            <div>
              <p className="label mb-2">Pick a style</p>
              <div className="grid grid-cols-4 gap-2">
                {DESIGN_TEMPLATES.map((t) => (
                  <button key={t.id} onClick={() => set({ template: t.id })} className={cn('overflow-hidden rounded-xl text-left ring-2 transition', d.template === t.id ? 'ring-ink' : 'ring-transparent hover:ring-line')}>
                    <DesignImage d={{ ...d, template: t.id, size: 'square', id: `style-${t.id}`, image: undefined }} className="aspect-square w-full rounded-none ring-0" scale={0.16} />
                    <span className="block truncate px-1.5 py-1 text-[11.5px] font-medium">{t.name}</span>
                  </button>
                ))}
              </div>
            </div>
            <label className="block"><span className="label mb-1 block">Big words</span><input value={d.headline} onChange={(e) => set({ headline: e.target.value })} className="h-11 w-full rounded-xl border border-line bg-surface px-3 text-[15px] outline-none focus:border-ink/40" /></label>
            <label className="block"><span className="label mb-1 block">Small words</span><textarea value={d.sub} onChange={(e) => set({ sub: e.target.value })} rows={2} className="w-full rounded-xl border border-line bg-surface p-3 text-[14px] outline-none focus:border-ink/40" /></label>
            <div className="flex flex-wrap items-center gap-2">
              {[0, 1, 2, 3].map((i) => { const p = palette(c.brand, i); return <button key={i} onClick={() => set({ scheme: i })} aria-label={`Colour set ${i + 1}`} className={cn('grid h-10 w-12 place-items-center rounded-xl text-[13px] font-bold ring-2', d.scheme === i ? 'ring-ink' : 'ring-transparent')} style={{ background: p.bg, color: p.ink }}>Aa</button> })}
              <span className="mx-1 h-6 w-px bg-line" />
              <input ref={file1} type="file" accept="image/*" className="hidden" onChange={(e) => { addPhoto(e.target.files?.[0], 'photo'); e.target.value = '' }} />
              <input ref={file2} type="file" accept="image/*" className="hidden" onChange={(e) => { addPhoto(e.target.files?.[0], 'photo2'); e.target.value = '' }} />
              <Button size="sm" variant="secondary" onClick={() => file1.current?.click()}><ImagePlus className="h-4 w-4" />{d.template === 'beforeafter' ? 'Before photo' : d.photo ? 'Change photo' : 'Add a photo'}</Button>
              {d.template === 'beforeafter' && <Button size="sm" variant="secondary" onClick={() => file2.current?.click()}><ImagePlus className="h-4 w-4" />After photo</Button>}
              {(d.photo || d.photo2) && <Button size="sm" variant="ghost" onClick={() => set({ photo: undefined, photo2: undefined })}><X className="h-4 w-4" />Remove</Button>}
            </div>
            <ShowMore label="More options">
              <p className="label mb-2 mt-1">Size</p>
              <div className="flex flex-wrap gap-2">
                {(Object.keys(SIZES) as DesignSize[]).map((k) => <button key={k} onClick={() => set({ size: k })} title={SIZES[k].use} className={cn('rounded-xl px-3 py-2 text-[13px] font-medium ring-1 ring-inset', d.size === k ? 'bg-ink text-bg ring-ink' : 'ring-line hover:bg-subtle')}>{SIZES[k].label}</button>)}
              </div>
              <label className="mt-3 block"><span className="label mb-1 block">Button words</span><input value={d.cta ?? ''} onChange={(e) => set({ cta: e.target.value })} placeholder={c.pb.cta} className="h-10 w-full rounded-xl border border-line bg-surface px-3 text-[14px] outline-none focus:border-ink/40" /></label>
            </ShowMore>
          </>)}
          <CanvaRow d={checked} set={set} saveNow={(x) => s.saveDesign(x)} />
          <ManagerNotes check={checked.check} />
          <div className="flex flex-wrap gap-2 border-t border-line pt-4">
            <Button variant="accent" onClick={toPost}><Send className="h-4 w-4" />{forPost ? 'Use for the post' : 'Make a post with it'}</Button>
            {!forPost && <Button variant="secondary" onClick={save}><Save className="h-4 w-4" />Save</Button>}
            <Button variant="ghost" onClick={async () => download(await renderDesign(checked, c.brand, b), fileName(d.headline, 'png'))}><Download className="h-4 w-4" />Download</Button>
          </div>
        </section>
        <section className="card p-6">
          <div className="mb-3 flex items-center justify-between"><h3 className="text-[16px] font-semibold">Preview</h3><span className="text-[12.5px] text-muted">{SIZES[d.size].label} · {SIZES[d.size].use}</span></div>
          <div className="grid place-items-center rounded-2xl bg-subtle p-4"><DesignImage d={checked} className="max-h-[560px] w-auto max-w-full" scale={0.5} /></div>
        </section>
      </div>
      <section className="card mt-5 p-6">
        <div className="mb-3 flex items-center gap-2"><h3 className="flex-1 text-[16px] font-semibold">Your designs</h3><PinStat id="design.month" /></div>
        {s.designs.length ? (
          <div className="grid grid-cols-8 gap-3">
            {s.designs.slice(0, 16).map((x) => (
              <div key={x.id} className="group relative">
                <button onClick={() => setParams({ tab: 'pictures', edit: x.id })} className="block w-full"><DesignImage d={x} className="aspect-square w-full" scale={0.18} /></button>
                {x.own && <span className="absolute left-1.5 top-1.5 rounded-md bg-surface/90 px-1.5 py-0.5 text-[10.5px] font-semibold shadow">Yours</span>}
                <button onClick={() => { s.removeDesign(x.id); toast('Design deleted') }} className="absolute right-1.5 top-1.5 rounded-lg bg-surface/90 p-1 opacity-0 shadow group-hover:opacity-100" aria-label="Delete design"><Trash2 className="h-3.5 w-3.5" /></button>
              </div>
            ))}
          </div>
        ) : <p className="text-[13.5px] text-muted">Designs you make or upload, and the pictures made for your posts, show here.</p>}
      </section>
    </div>
  )
}

/** Canva, through the Hub's linked account: edit this picture in Canva, bring it back, or start from a Canva design. */
function CanvaRow({ d, set, saveNow }: { d: Design; set: (p: Partial<Design>) => void; saveNow: (d: Design) => void }) {
  const st = useCanvaStatus()
  const b = useStore((x) => x.business)
  const c = useCtx()
  const [busy, setBusy] = useState('')
  const [picking, setPicking] = useState(false)
  const run = async (what: string, fn: () => Promise<void>) => { setBusy(what); try { await fn() } catch (e) { toast.error((e as Error).message) } finally { setBusy('') } }
  const size = SIZES[d.size]
  const file = useRef<HTMLInputElement>(null)

  // Linking isn't open yet: the same thing by hand, in their own Canva.
  if (!st.linked && st.checked && !st.ready && !st.error) {
    const bring = (f?: File) => f && run('bring', async () => {
      const url = await new Promise<string>((res, rej) => { const r = new FileReader(); r.onload = () => res(String(r.result)); r.onerror = () => rej(new Error('Couldn’t read that file.')); r.readAsDataURL(f) })
      const img = new Image()
      await new Promise((ok, no) => { img.onload = ok; img.onerror = () => no(new Error('That isn’t a picture we can use. Try a PNG or JPG.')); img.src = url })
      set({ image: await shrinkDataUrl(url), size: closestSize(img.width, img.height) })
      toast.success('Your Canva picture is in')
    })
    return (
      <div className="rounded-2xl bg-subtle px-4 py-3">
        <input ref={file} type="file" accept="image/png,image/jpeg" className="hidden" onChange={(e) => { bring(e.target.files?.[0]); e.target.value = '' }} />
        <div className="flex items-center gap-2"><CanvaMark size={22} /><span className="text-[13.5px] font-medium">Edit in your own Canva</span></div>
        <p className="mt-1 text-[13px] text-muted">This saves the picture to your computer and opens Canva. Drop the picture in, change it, download it as a PNG, then bring it back.</p>
        <div className="mt-2.5 flex flex-wrap gap-2">
          <Button size="sm" variant="secondary" disabled={!!busy} onClick={() => run('send', async () => { download(await renderDesign(d, c.brand, b), fileName(d.headline, 'png')); openCanva() })}><ExternalLink className="h-3.5 w-3.5" />Save and open Canva</Button>
          <Button size="sm" variant="secondary" disabled={!!busy} onClick={() => file.current?.click()}><Upload className="h-3.5 w-3.5" />Bring back from Canva</Button>
        </div>
      </div>
    )
  }
  if (!st.linked) {
    return (
      <div className="flex items-center gap-3 rounded-2xl bg-subtle px-4 py-3">
        <CanvaMark size={30} />
        <p className="flex-1 text-[13px] text-muted">Link Canva to edit this picture there, or use one of your Canva designs.</p>
        <Button size="sm" variant="secondary" loading={st.busy} onClick={() => run('link', async () => { await linkCanva(); toast.success('Canva linked') })}>Link Canva</Button>
      </div>
    )
  }
  const send = () => run('send', async () => {
    const png = await renderDesign(d, c.brand, b)
    const r = await editInCanva(png, { title: d.headline || b?.name || 'Design', width: size.w, height: size.h })
    const next = { ...d, canva: { id: r.id, edit: r.edit, title: d.headline } }
    set({ canva: next.canva }); saveNow(next)
    toast.success('Opened in Canva. Make your changes, then press “Bring back from Canva”.')
  })
  const back = () => run('back', async () => {
    const png = await canvaPicture(d.canva!.id, { width: size.w })
    set({ image: await shrinkDataUrl(png) })
    toast.success('Your Canva picture is in')
  })
  return (
    <div className="rounded-2xl bg-subtle px-4 py-3">
      <div className="flex items-center gap-2"><CanvaMark size={22} /><span className="text-[13.5px] font-medium">Canva{st.name ? ` · ${st.name}` : ''}</span></div>
      <div className="mt-2.5 flex flex-wrap gap-2">
        {d.canva
          ? <Button size="sm" variant="secondary" onClick={() => window.open(d.canva!.edit, '_blank')}><ExternalLink className="h-3.5 w-3.5" />Open in Canva</Button>
          : <Button size="sm" variant="secondary" disabled={!!busy} onClick={send}>{busy === 'send' ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <ExternalLink className="h-3.5 w-3.5" />}Edit in Canva</Button>}
        {d.canva && <Button size="sm" variant="secondary" disabled={!!busy} onClick={back}>{busy === 'back' && <Loader2 className="h-3.5 w-3.5 animate-spin" />}Bring back from Canva</Button>}
        <Button size="sm" variant="ghost" disabled={!!busy} onClick={() => setPicking(true)}><ImagePlus className="h-3.5 w-3.5" />Use a Canva design</Button>
      </div>
      <CanvaPicker open={picking} onClose={() => setPicking(false)} width={1080} onPick={async (png, cd) => {
        set({ image: await shrinkDataUrl(png), size: closestSize(cd.w, cd.h), canva: { id: cd.id, edit: cd.edit, title: cd.title }, headline: d.headline || cd.title })
        toast.success(`“${cd.title}” is in`)
      }} />
    </div>
  )
}
