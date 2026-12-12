import { useEffect, useRef, useState } from 'react'
import { ImagePlus, Smile, Trash2 } from 'lucide-react'
import { Button } from '@/components/ui/Button'
import { Input } from '@/components/ui/Input'
import { Segmented } from '@/components/ui/Controls'
import { toast } from '@/components/ui/Toast'
import { cn } from '@/lib/cn'
import { useStore } from '@/lib/store'
import { api, styleOf, useTa, type Site, type Step, type TaStyle } from './api'
import { CHARACTERS, characterUrl } from './characters'
import { FONTS, SYSTEM_FONTS, loadFonts } from './fonts'

const COLOURS = ['#FF6B1A', '#00ACF0', '#FFB200', '#16A34A', '#7C3AED', '#E11D48', '#0A0A0A']

/** The character and colours of the tutorial on the business's website. No AI. */
export function LookPage() {
  const site = useTa((s) => s.site)
  const brand = useStore((s) => s.business?.brand)
  const [st, setSt] = useState<TaStyle>(() => styleOf(site))
  const [busy, setBusy] = useState(false)
  const file = useRef<HTMLInputElement>(null)
  useEffect(loadFonts, [])
  // The website's own fonts (its logo font, like Luckiest Guy, and its text font), first in the list.
  const siteFonts = [brand?.headFont, brand?.font].filter((f, i, a): f is { family: string; data: string | null } => !!f?.family && a.findIndex((x) => x?.family === f.family) === i)
  useEffect(() => {
    const css = siteFonts.filter((f) => f.data).map((f) => `@font-face{font-family:'${f.family.replace(/'/g, '')}';src:url(${f.data})}`).join('')
    if (!css) return
    const st = document.createElement('style'); st.textContent = css; document.head.appendChild(st)
    return () => st.remove()
  }, [brand?.headFont?.family, brand?.font?.family]) // eslint-disable-line react-hooks/exhaustive-deps
  // A built-in character takes the button colour.
  const setAccent = (accent: string) => setSt({ ...st, accent, ...(st.character_id ? { character: characterUrl(st.character_id, accent) } : {}) })
  useEffect(() => { api<{ site: Site }>('owner.site').then((r) => { useTa.getState().set({ site: r.site }); setSt(styleOf(r.site)) }).catch(() => {}) }, [])
  const dirty = JSON.stringify(st) !== JSON.stringify(styleOf(site))
  const colours = [...new Set([...(brand?.accent ? [brand.accent] : []), ...(brand?.colors ?? []).slice(0, 3), ...COLOURS])].slice(0, 9)

  const upload = async (f?: File) => {
    if (!f) return
    if (!/^image\//.test(f.type)) return toast.error('Choose a picture (PNG, JPG, WebP or GIF)')
    try { setSt({ ...st, character: await shrink(f), character_id: undefined }) } catch { toast.error('Couldn’t read that picture') }
  }
  const save = async () => {
    setBusy(true)
    try { const r = await api<{ site: Site }>('owner.update', { patch: { style: st } }); useTa.getState().set({ site: r.site }); setSt(styleOf(r.site)); toast.success('Saved. Your website updates within a few minutes.') } catch (e) { toast.error((e as Error).message) } finally { setBusy(false) }
  }
  const example: Step = { id: 'x', path: '', target: null, title: 'Find your first job', text: 'Tap Jobs to see jobs near you. You can apply in two taps.', action: 'next' }

  return (
    <div className="grid grid-cols-[minmax(0,1fr)_400px] items-start gap-5">
      <div className="space-y-5">
        <section className="card p-6">
          <h3 className="text-[17px] font-semibold tracking-tightish">Character</h3>
          <p className="mt-1 text-[14.5px] text-muted">Pick one, or upload your own mascot (a PNG with a see-through background looks best).</p>
          <div className="mt-4 grid grid-cols-6 gap-2">
            {CHARACTERS.map((c) => {
              const on = st.character_id === c.id || (!st.character && c.id === 'sunny')
              return (
                <button key={c.id} onClick={() => setSt({ ...st, character: characterUrl(c.id, st.accent), character_id: c.id })} className={cn('flex flex-col items-center gap-1 rounded-xl border p-2 transition-colors', on ? 'border-ink bg-surface' : 'border-line hover:border-ink/25')}>
                  <img src={characterUrl(c.id, st.accent)} alt="" className="h-12 w-12" />
                  <span className="text-[12px] font-medium">{c.name}</span>
                </button>
              )
            })}
          </div>
          <div className="mt-4 flex items-center gap-4">
            <div className="grid h-24 w-24 place-items-center rounded-2xl bg-subtle ring-1 ring-line">
              {st.character && st.character !== 'none' ? <img src={st.character} alt="" className="max-h-20 max-w-20 object-contain" /> : st.character === 'none' ? <span className="text-[12px] text-muted">None</span> : <Smile className="h-12 w-12" style={{ color: st.accent }} />}
            </div>
            <div className="flex flex-wrap gap-2">
              <Button variant="accent" onClick={() => file.current?.click()}><ImagePlus className="h-4 w-4" />Upload a picture</Button>
              {st.character && st.character !== 'none' && !st.character_id && <Button variant="ghost" onClick={() => setSt({ ...st, character: '', character_id: undefined })}><Trash2 className="h-4 w-4" />Remove</Button>}
              <Button variant="ghost" onClick={() => setSt({ ...st, character: st.character === 'none' ? '' : 'none', character_id: undefined })}>{st.character === 'none' ? 'Use the smiley' : 'No character'}</Button>
            </div>
            <input ref={file} type="file" accept="image/png,image/jpeg,image/webp,image/gif" className="hidden" onChange={(e) => { upload(e.target.files?.[0]); e.target.value = '' }} />
          </div>
          <div className="mt-5 grid grid-cols-2 gap-4">
            <Input label="Character’s name (optional)" placeholder="e.g. Sunny" value={st.character_name} maxLength={40} onChange={(e) => setSt({ ...st, character_name: e.target.value })} />
            <div>
              <span className="label mb-1.5 block">Stands on the</span>
              <Segmented id="ta-side" value={st.side} onChange={(side) => setSt({ ...st, side })} options={[{ value: 'left', label: 'Left' }, { value: 'right', label: 'Right' }]} />
            </div>
          </div>
        </section>

        <section className="card p-6">
          <h3 className="text-[17px] font-semibold tracking-tightish">Colours and font</h3>
          <div className="mt-4">
            <span className="label mb-1.5 block">Button colour</span>
            <div className="flex flex-wrap gap-2">
              {colours.map((c) => <button key={c} onClick={() => setAccent(c)} className={cn('h-8 w-8 rounded-full ring-offset-2 ring-offset-surface transition-shadow', st.accent.toLowerCase() === c.toLowerCase() ? 'ring-2 ring-ink' : 'ring-1 ring-line')} style={{ background: c }} aria-label={c} />)}
            </div>
            {brand?.accent && <p className="mt-2 text-[12.5px] text-muted">The first colours are from your website.</p>}
          </div>
          <div className="mt-5 grid grid-cols-2 gap-4">
            <div>
              <span className="label mb-1.5 block">Message box</span>
              <Segmented id="ta-theme" value={st.theme} onChange={(theme) => setSt({ ...st, theme })} options={[{ value: 'light', label: 'Light' }, { value: 'dark', label: 'Dark' }]} />
            </div>
            <div>
              <span className="label mb-1.5 block">Background dimming</span>
              <Segmented id="ta-dim" value={String(st.dim)} onChange={(v) => setSt({ ...st, dim: Number(v) })} options={[{ value: '0.45', label: 'Light' }, { value: '0.6', label: 'Medium' }, { value: '0.75', label: 'Dark' }]} />
            </div>
          </div>
          <div className="mt-5">
            <span className="label mb-1.5 block">Font</span>
            <div className="grid grid-cols-3 gap-2">
              {['', ...siteFonts.map((f) => f.family), ...FONTS.map((f) => f.name).filter((n) => !siteFonts.some((x) => x.family === n)), ...SYSTEM_FONTS].map((f) => (
                <button key={f || 'site'} onClick={() => setSt({ ...st, font: f })} className={cn('truncate rounded-xl border px-3 py-2 text-left text-[14px] transition-colors', (st.font || '') === f ? 'border-ink bg-surface' : 'border-line hover:border-ink/25')} style={{ fontFamily: f ? `'${f}', sans-serif` : brand?.font?.family ? `'${brand.font.family}', sans-serif` : undefined }}>
                  {f || 'Same as my website'}{f && f === brand?.headFont?.family ? ' (your logo)' : f && f === brand?.font?.family ? ' (your website)' : ''}
                </button>
              ))}
            </div>
          </div>
        </section>
      </div>

      <section className="card sticky top-4 p-6">
        <h3 className="text-[17px] font-semibold tracking-tightish">How it looks</h3>
        <div className="relative mt-4 overflow-hidden rounded-2xl p-5" style={{ background: `rgba(0,0,0,${st.dim})` }}>
          <StepBubble style={st} step={example} index={1} total={6} />
        </div>
        <Button full className="mt-5" loading={busy} disabled={!dirty} onClick={save}>Save</Button>
      </section>
    </div>
  )
}

/** A still picture of one step's message, in the tutorial's style. */
export function StepBubble({ style, step, index, total }: { style: TaStyle; step: Step; index: number; total: number }) {
  const dark = style.theme === 'dark'
  const ink = contrast(style.accent)
  return (
    <div className={cn('flex items-end gap-2.5', style.side === 'right' && 'flex-row-reverse')} style={{ fontFamily: style.font ? `'${style.font}', sans-serif` : undefined }}>
      {style.character !== 'none' && (
        <div className="grid h-[64px] w-[64px] shrink-0 place-items-end">
          {style.character ? <img src={style.character} alt="" className="max-h-[64px] max-w-[64px] object-contain drop-shadow-lg" /> : <Smiley accent={style.accent} />}
        </div>
      )}
      <div className="relative min-w-0 flex-1 rounded-2xl p-3.5 shadow-pop" style={{ background: dark ? '#16161A' : '#fff', color: dark ? '#F4F4F5' : '#111114' }}>
        {style.character_name && <p className="text-[11.5px] font-semibold" style={{ color: style.accent }}>{style.character_name}</p>}
        <p className="pr-12 text-[15px] font-bold leading-snug">{step.title || 'Untitled step'}</p>
        <span className="absolute right-3 top-3 text-[11px] font-semibold opacity-60">Skip tour</span>
        <p className="mt-1 whitespace-pre-wrap text-[13px] leading-relaxed opacity-90">{step.text || '…'}</p>
        <div className="mt-3 flex items-center gap-2">
          <span className="mr-auto text-[11.5px] opacity-60">{index + 1} of {total}</span>
          {index > 0 && <span className="px-2 text-[12.5px] font-semibold opacity-60">Back</span>}
          <span className="rounded-full px-3.5 py-1.5 text-[12.5px] font-semibold" style={{ background: style.accent, color: ink }}>{index === total - 1 ? 'Done' : 'Next'}</span>
        </div>
      </div>
    </div>
  )
}

function Smiley({ accent }: { accent: string }) {
  return (
    <svg viewBox="0 0 84 84" className="h-[60px] w-[60px] drop-shadow-lg"><circle cx="42" cy="44" r="36" fill={accent} /><circle cx="30" cy="40" r="5" fill="#fff" /><circle cx="54" cy="40" r="5" fill="#fff" /><circle cx="31" cy="41" r="2.4" fill="#111" /><circle cx="55" cy="41" r="2.4" fill="#111" /><path d="M30 55q12 10 24 0" stroke="#fff" strokeWidth="4" fill="none" strokeLinecap="round" /></svg>
  )
}

function contrast(hex: string) {
  const m = /^#?([\da-f]{2})([\da-f]{2})([\da-f]{2})$/i.exec(hex || '')
  if (!m) return '#fff'
  const l = [m[1], m[2], m[3]].map((h) => { const c = parseInt(h, 16) / 255; return c <= 0.03928 ? c / 12.92 : Math.pow((c + 0.055) / 1.055, 2.4) })
  return 0.2126 * l[0] + 0.7152 * l[1] + 0.0722 * l[2] > 0.4 ? '#111114' : '#ffffff'
}

/** Makes the picture small (max 256px) so it loads fast on the website. */
function shrink(f: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const img = new Image()
    const url = URL.createObjectURL(f)
    img.onload = () => {
      const k = Math.min(1, 256 / Math.max(img.width, img.height))
      const c = document.createElement('canvas')
      c.width = Math.round(img.width * k); c.height = Math.round(img.height * k)
      c.getContext('2d')!.drawImage(img, 0, 0, c.width, c.height)
      URL.revokeObjectURL(url)
      let out = c.toDataURL('image/webp', 0.9)
      if (!out.startsWith('data:image/webp')) out = c.toDataURL('image/png')
      resolve(out)
    }
    img.onerror = reject
    img.src = url
  })
}
