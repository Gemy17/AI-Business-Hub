import { useEffect, useMemo, useRef, useState } from 'react'
import { useNavigate, useSearchParams } from 'react-router-dom'
import { Download, ImagePlus, Save, Send, Trash2, X } from 'lucide-react'
import { Button } from '@/components/ui/Button'
import { toast } from '@/components/ui/Toast'
import { useStore } from '@/lib/store'
import { cn } from '@/lib/cn'
import { useCtx, writePost } from '../brain'
import { DESIGN_TEMPLATES, SIZES, download, fileName, palette, renderDesign, shrinkPhoto } from '../draw'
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
    return { id: newId(), createdAt: new Date().toISOString(), template: 'headline', size: 'square', headline: h.headline, sub: h.sub, scheme: 0 }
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
    if (forPost) { s.updatePost(forPost, { designId: final.id }); setParams({}); toast.success('Picture added to the post'); nav('/tools/marketing/approve'); return final }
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
  const monthCount = s.designs.filter((x) => new Date(x.createdAt).getMonth() === new Date().getMonth()).length

  return (
    <div>
      <MiniHeader id="design" />
      <div className="grid grid-cols-[minmax(0,1fr)_minmax(0,1.15fr)] gap-5">
        <section className="card space-y-4 p-6">
          <div>
            <p className="label mb-2">Template</p>
            <div className="grid grid-cols-4 gap-2">
              {DESIGN_TEMPLATES.map((t) => <button key={t.id} onClick={() => set({ template: t.id })} className={cn('rounded-xl px-2 py-2.5 text-[12.5px] font-medium ring-1 ring-inset', d.template === t.id ? 'bg-ink text-bg ring-ink' : 'ring-line hover:bg-subtle')}>{t.name}</button>)}
            </div>
          </div>
          <div>
            <p className="label mb-2">Size</p>
            <div className="flex flex-wrap gap-2">
              {(Object.keys(SIZES) as DesignSize[]).map((k) => <button key={k} onClick={() => set({ size: k })} title={SIZES[k].use} className={cn('rounded-xl px-3 py-2 text-[13px] font-medium ring-1 ring-inset', d.size === k ? 'bg-ink text-bg ring-ink' : 'ring-line hover:bg-subtle')}>{SIZES[k].label}</button>)}
            </div>
          </div>
          <label className="block"><span className="label mb-1 block">Headline</span><input value={d.headline} onChange={(e) => set({ headline: e.target.value })} className="h-11 w-full rounded-xl border border-line bg-surface px-3 text-[15px] outline-none focus:border-ink/40" /></label>
          <label className="block"><span className="label mb-1 block">Small text</span><textarea value={d.sub} onChange={(e) => set({ sub: e.target.value })} rows={2} className="w-full rounded-xl border border-line bg-surface p-3 text-[14px] outline-none focus:border-ink/40" /></label>
          <div>
            <p className="label mb-2">Colours</p>
            <div className="flex gap-2">
              {[0, 1, 2, 3].map((i) => { const p = palette(c.brand, i); return <button key={i} onClick={() => set({ scheme: i })} aria-label={`Colour set ${i + 1}`} className={cn('grid h-11 w-14 place-items-center rounded-xl text-[13px] font-bold ring-2', d.scheme === i ? 'ring-ink' : 'ring-transparent')} style={{ background: p.bg, color: p.ink }}>Aa</button> })}
            </div>
          </div>
          <div className="flex flex-wrap gap-2">
            <input ref={file1} type="file" accept="image/*" className="hidden" onChange={(e) => { addPhoto(e.target.files?.[0], 'photo'); e.target.value = '' }} />
            <input ref={file2} type="file" accept="image/*" className="hidden" onChange={(e) => { addPhoto(e.target.files?.[0], 'photo2'); e.target.value = '' }} />
            <Button variant="secondary" onClick={() => file1.current?.click()}><ImagePlus className="h-4 w-4" />{d.template === 'beforeafter' ? 'Before photo' : d.photo ? 'Change photo' : 'Add a photo'}</Button>
            {d.template === 'beforeafter' && <Button variant="secondary" onClick={() => file2.current?.click()}><ImagePlus className="h-4 w-4" />After photo</Button>}
            {(d.photo || d.photo2) && <Button variant="ghost" onClick={() => set({ photo: undefined, photo2: undefined })}><X className="h-4 w-4" />Remove photos</Button>}
          </div>
          <ManagerNotes check={checked.check} />
          <div className="flex flex-wrap gap-2 border-t border-line pt-4">
            <Button variant="accent" onClick={toPost}><Send className="h-4 w-4" />{forPost ? 'Use for the post' : 'Make a post with it'}</Button>
            {!forPost && <Button variant="secondary" onClick={save}><Save className="h-4 w-4" />Save</Button>}
            <Button variant="ghost" onClick={async () => download(await renderDesign(checked, c.brand, b), fileName(d.headline, 'png'))}><Download className="h-4 w-4" />Download</Button>
          </div>
        </section>
        <section className="card p-6">
          <div className="mb-3 flex items-center justify-between"><h3 className="text-[16px] font-semibold">Preview</h3><span className="text-[12.5px] text-muted">{SIZES[d.size].w} × {SIZES[d.size].h} · {SIZES[d.size].use}</span></div>
          <div className="grid place-items-center rounded-2xl bg-subtle p-4"><DesignImage d={checked} className="max-h-[520px] w-auto max-w-full" scale={0.5} /></div>
        </section>
      </div>
      <section className="card mt-5 p-6">
        <div className="mb-3 flex items-center gap-2"><h3 className="flex-1 text-[16px] font-semibold">Your designs</h3><span className="text-[13px] text-muted">{monthCount} made this month</span><PinStat id="design.month" /></div>
        {s.designs.length ? (
          <ShowMore label={`Show all ${s.designs.length}`}>
            <div className="grid grid-cols-6 gap-3">
              {s.designs.map((x) => (
                <div key={x.id} className="group relative">
                  <button onClick={() => setParams({ edit: x.id })} className="block w-full"><DesignImage d={x} className="aspect-square w-full" scale={0.18} /></button>
                  <button onClick={() => { s.removeDesign(x.id); toast('Design deleted') }} className="absolute right-1.5 top-1.5 rounded-lg bg-surface/90 p-1 opacity-0 shadow group-hover:opacity-100" aria-label="Delete design"><Trash2 className="h-3.5 w-3.5" /></button>
                </div>
              ))}
            </div>
          </ShowMore>
        ) : <p className="text-[13.5px] text-muted">Designs you make, and the pictures the Brain makes for your posts, show here.</p>}
      </section>
    </div>
  )
}
