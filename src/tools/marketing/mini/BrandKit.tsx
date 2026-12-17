import { useNavigate } from 'react-router-dom'
import { Check, RefreshCw } from 'lucide-react'
import { Button } from '@/components/ui/Button'
import { Avatar } from '@/components/ui/Controls'
import { toast } from '@/components/ui/Toast'
import { useStore } from '@/lib/store'
import { cn } from '@/lib/cn'
import { applyVoice, defaultBrand, useCtx, writePost } from '../brain'
import { checkBrand } from '../managers'
import { useMkt, type BrandKit, type Design, type Voice } from '../store'
import { DesignImage, ManagerList, MiniHeader, PinStat } from '../ui'

const FONTS = ['Inter', 'Poppins', 'Montserrat', 'Nunito', 'Open Sans', 'Lato', 'Roboto', 'Quicksand', 'Fredoka', 'Baloo 2']
const VOICES: { id: Voice; name: string; sub: string }[] = [
  { id: 'friendly', name: 'Friendly', sub: 'Warm and simple, a few emojis' },
  { id: 'professional', name: 'Professional', sub: 'Clear and polished, no emojis' },
  { id: 'fun', name: 'Fun', sub: 'Playful, more emojis' },
  { id: 'calm', name: 'Calm', sub: 'Gentle and quiet, no exclamation marks' },
]
const COLOR_NAMES = ['Main colour', 'Second colour', 'Dark', 'Light']

export function BrandKitPage() {
  const nav = useNavigate()
  const b = useStore((s) => s.business)
  const c = useCtx()
  const s = useMkt()
  const kit = c.brand
  const set = (patch: Partial<BrandKit>) => s.set({ brand: { ...kit, ...patch, confirmed: patch.confirmed ?? false } })
  const fonts = [...new Set([kit.headFont, kit.bodyFont, b?.brand?.headFont?.family, b?.brand?.font?.family, ...FONTS].filter((x): x is string => !!x))]
  const sample: Design = { id: 'brand-sample', createdAt: '', template: 'headline', size: 'square', headline: b?.name || 'Your business', sub: kit.tagline || c.pb.cta, scheme: 0 }
  const sample2: Design = { ...sample, id: 'brand-sample-2', template: 'offer', headline: c.offer || c.pb.offers[0] || 'Special offer', sub: c.link, scheme: 1 }
  const example = applyVoice(writePost(c, 'service', { seed: 3 }).text, kit.voice)

  return (
    <div>
      <MiniHeader id="brand" />
      <div className="grid grid-cols-[minmax(0,1fr)_minmax(0,1fr)] gap-5">
        <div className="space-y-5">
          <section className="card p-6">
            <div className="flex items-center gap-4">
              <Avatar name={b?.name || '?'} src={b?.logo} size={64} />
              <div className="flex-1"><p className="text-[15px] font-semibold">{b?.name}</p><p className="text-[13px] text-muted">{b?.website?.url ? `Read from ${b.website.url.replace(/^https?:\/\//, '')}` : 'No website read yet'}</p></div>
              <Button variant="secondary" size="sm" onClick={() => nav('/settings/business')}><RefreshCw className="h-4 w-4" />Change logo or website</Button>
            </div>
          </section>
          <section className="card p-6">
            <div className="mb-3 flex items-center justify-between"><h3 className="text-[16px] font-semibold">Colours</h3><PinStat id="brand.status" /></div>
            <div className="grid grid-cols-4 gap-3">
              {kit.colors.map((col, i) => (
                <label key={i} className="block">
                  <span className="block aspect-[4/3] cursor-pointer rounded-xl ring-1 ring-inset ring-line" style={{ background: col }}><input type="color" value={col} onChange={(e) => set({ colors: kit.colors.map((x, k) => (k === i ? e.target.value.toUpperCase() : x)) })} className="h-full w-full cursor-pointer opacity-0" aria-label={COLOR_NAMES[i]} /></span>
                  <span className="mt-1.5 block text-[12.5px] font-medium">{COLOR_NAMES[i]}</span>
                  <span className="block text-[12px] text-muted">{col.toUpperCase()}</span>
                </label>
              ))}
            </div>
          </section>
          <section className="card p-6">
            <h3 className="mb-3 text-[16px] font-semibold">Fonts</h3>
            <div className="grid grid-cols-2 gap-3">
              {(['headFont', 'bodyFont'] as const).map((k) => (
                <label key={k} className="block"><span className="label mb-1 block">{k === 'headFont' ? 'Headings' : 'Body text'}</span>
                  <select value={kit[k]} onChange={(e) => set({ [k]: e.target.value })} className="h-11 w-full rounded-xl border border-line bg-surface px-3 text-[15px]" style={{ fontFamily: `"${kit[k]}", Inter` }}>
                    {fonts.map((f) => <option key={f} value={f}>{f}</option>)}
                  </select>
                </label>
              ))}
            </div>
          </section>
          <section className="card p-6">
            <h3 className="mb-3 text-[16px] font-semibold">Voice</h3>
            <div className="grid grid-cols-2 gap-2.5">
              {VOICES.map((v) => (
                <button key={v.id} onClick={() => set({ voice: v.id })} className={cn('rounded-xl p-3 text-left ring-1 ring-inset transition-colors', kit.voice === v.id ? 'bg-ink text-bg ring-ink' : 'ring-line hover:bg-subtle')}>
                  <p className="text-[14px] font-semibold">{v.name}</p><p className={cn('text-[12.5px]', kit.voice === v.id ? 'opacity-80' : 'text-muted')}>{v.sub}</p>
                </button>
              ))}
            </div>
            <p className="mt-3 rounded-xl bg-subtle p-3 text-[13.5px] leading-relaxed"><span className="label block">Example post</span>{example}</p>
            <label className="mt-3 block"><span className="label mb-1 block">Tagline (short line on designs)</span><input defaultValue={kit.tagline} onBlur={(e) => set({ tagline: e.target.value.trim() })} className="h-11 w-full rounded-xl border border-line bg-surface px-3 text-[15px] outline-none focus:border-ink/40" /></label>
          </section>
        </div>
        <div className="space-y-5">
          <section className="card p-6">
            <h3 className="mb-3 text-[16px] font-semibold">How it looks</h3>
            <div className="grid grid-cols-2 gap-3"><DesignImage d={sample} className="aspect-square w-full" /><DesignImage d={sample2} className="aspect-square w-full" /></div>
            <p className="mt-3 text-[13px] text-muted">Every post, flyer and design uses these automatically.</p>
            <div className="mt-4 flex gap-2">
              <Button variant="accent" onClick={() => { set({ confirmed: true }); toast.success('Brand Kit saved. Every mini-tool uses it now.') }}><Check className="h-4 w-4" />{kit.confirmed ? 'Saved' : 'This is right'}</Button>
              <Button variant="ghost" onClick={() => { s.set({ brand: defaultBrand(b) }); toast('Back to what was read from your website') }}>Reset to my website</Button>
            </div>
          </section>
          <ManagerList mini="brand" notes={checkBrand(c)} />
        </div>
      </div>
    </div>
  )
}
