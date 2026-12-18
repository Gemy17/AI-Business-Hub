import { useMemo, useState } from 'react'
import { Wand2 } from 'lucide-react'
import { Button } from '@/components/ui/Button'
import { Segmented, Switch } from '@/components/ui/Controls'
import { toast } from '@/components/ui/Toast'
import { useStore } from '@/lib/store'
import { FONTS, SYSTEM_FONTS, loadFonts } from '@/tools/tutorial/fonts'
import { configOf, styleOf, useVp, type PulseConfig, type PulseStyle, type When } from './api'
import { brandStyle, logoPng } from './Setup'
import { CanvaPicker, useCanvaStatus } from '@/components/Canva'
import { PulseFrame } from './Preview'
import { ManagerNote, saveWithManager, useKnownPages } from './SetupPage'

const COLOURS: [keyof PulseStyle, string][] = [
  ['accent', 'Brand colour'],
  ['accent_ink', 'Button text'],
  ['bg', 'Window'],
  ['ink', 'Text'],
]

/** How the pop-up looks and when it shows. Starts matched to the business's brand. */
export function DesignPage() {
  const site = useVp((s) => s.site)!
  const business = useStore((s) => s.business)
  const savedStyle = useMemo(() => styleOf(site), [site])
  const savedConfig = useMemo(() => configOf(site), [site])
  const [st, setSt] = useState<PulseStyle>(savedStyle)
  const [when, setWhen] = useState<When>(savedConfig.when)
  const [busy, setBusy] = useState('')
  const [canvaOpen, setCanvaOpen] = useState(false)
  const canva = useCanvaStatus()
  const pages = useKnownPages()
  loadFonts()
  const config: PulseConfig = { ...savedConfig, when }
  const dirty = JSON.stringify(st) !== JSON.stringify(savedStyle) || JSON.stringify(when) !== JSON.stringify(savedConfig.when)
  const up = (p: Partial<PulseStyle>) => setSt((x) => ({ ...x, ...p }))
  const upWhen = (p: Partial<When>) => setWhen((x) => ({ ...x, ...p }))
  const brandFonts = [business?.brand?.headFont?.family, business?.brand?.design?.bodyFont?.family, business?.brand?.font?.family].filter((f): f is string => !!f)
  const fontNames = [...new Set([...brandFonts, ...FONTS.map((f) => f.name), ...SYSTEM_FONTS])]

  const save = async () => {
    setBusy('save')
    try { const { site: s, fixed } = await saveWithManager(config, st); setSt(styleOf(s)); setWhen(configOf(s).when); toast.success(fixed.length ? 'Saved. Your manager tidied it first.' : 'Saved') } catch (e) { toast.error((e as Error).message) } finally { setBusy('') }
  }
  const match = async () => { setBusy('brand'); setSt(await brandStyle(business)); setBusy(''); toast.success('Matched to your brand. Save to use it.') }

  return (
    <div className="grid grid-cols-[minmax(0,1fr)_minmax(420px,0.9fr)] items-start gap-6">
      <div className="space-y-5">
        <section className="card p-6">
          <div className="flex items-start justify-between gap-4">
            <div>
              <h3 className="text-[17px] font-semibold tracking-tightish">Look</h3>
              <p className="mt-0.5 text-[14px] text-muted">Starts with your website’s colours and fonts.</p>
            </div>
            <Button variant="secondary" size="sm" loading={busy === 'brand'} onClick={match}><Wand2 className="h-4 w-4" />Match my brand</Button>
          </div>
          <div className="mt-5 grid grid-cols-3 gap-3">
            {COLOURS.map(([k, label]) => (
              <label key={k} className="flex items-center gap-3 rounded-xl border border-line p-2.5">
                <input type="color" value={String(st[k])} onChange={(e) => up({ [k]: e.target.value } as Partial<PulseStyle>)} className="h-9 w-9 shrink-0 cursor-pointer rounded-lg border-0 bg-transparent p-0" />
                <span className="min-w-0"><span className="block text-[13.5px] font-medium">{label}</span><span className="block font-mono text-[12px] uppercase text-muted">{String(st[k])}</span></span>
              </label>
            ))}
          </div>
          <div className="mt-5 grid grid-cols-2 gap-3">
            <FontPick label="Heading font" value={st.head_font} names={fontNames} onChange={(v) => up({ head_font: v })} />
            <FontPick label="Text font" value={st.font} names={fontNames} onChange={(v) => up({ font: v })} />
          </div>
          <div className="mt-5">
            <div className="flex items-center justify-between"><span className="label">Corners</span><span className="text-[13px] text-muted">{st.radius < 6 ? 'Square' : st.radius < 16 ? 'Soft' : 'Round'}</span></div>
            <input type="range" min={0} max={24} value={st.radius} onChange={(e) => up({ radius: Number(e.target.value) })} className="mt-2 w-full accent-[rgb(var(--accent))]" />
          </div>
          {(business?.logo || canva.linked) && (
            <div className="mt-5 rounded-2xl bg-subtle px-4 py-3.5">
              <div className="flex items-center justify-between gap-4">
                <div><p className="text-[14.5px] font-medium">Show my logo</p><p className="text-[13px] text-muted">Your logo at the top. When it’s off, your business name shows instead.</p></div>
                {business?.logo && <Switch label="Show my logo" checked={!!st.logo} onChange={async (v) => up({ logo: v ? (await brandStyle(business)).logo : '' })} />}
              </div>
              {canva.linked && (
                <div className="mt-3 flex flex-wrap gap-2 border-t border-line pt-3">
                  <Button size="sm" variant="secondary" onClick={() => setCanvaOpen(true)}>Use a Canva design as the logo</Button>
                  {business?.logo && st.logo && <Button size="sm" variant="ghost" onClick={async () => up({ logo: (await brandStyle(business)).logo })}>Back to my own logo</Button>}
                </div>
              )}
              <CanvaPicker open={canvaOpen} onClose={() => setCanvaOpen(false)} title="Pick a Canva design for the pop-up logo" width={1200} onPick={async (png) => {
                const l = await logoPng(png, 900)
                if (!l) throw new Error('Couldn’t read that picture.')
                up({ logo: l.url })
                toast.success('Logo updated. Press Save to put it on your website.')
              }} />
            </div>
          )}
        </section>

        <section className="card p-6">
          <h3 className="text-[17px] font-semibold tracking-tightish">When it shows</h3>
          <div className="mt-4">
            <div className="flex items-center justify-between"><span className="label">After</span><span className="text-[13px] font-medium">{when.delay} second{when.delay === 1 ? '' : 's'}</span></div>
            <input type="range" min={0} max={30} value={when.delay} onChange={(e) => upWhen({ delay: Number(e.target.value) })} className="mt-2 w-full accent-[rgb(var(--accent))]" />
          </div>
          <div className="mt-5 flex flex-wrap items-center justify-between gap-4">
            <span className="label">How often</span>
            <Segmented id="vp-often" value={when.how_often} onChange={(v) => upWhen({ how_often: v })} options={[{ value: 'once', label: 'Once per computer' }, { value: 'every_visit', label: 'Every visit' }]} />
          </div>
          <div className="mt-5 flex flex-wrap items-center justify-between gap-4">
            <span className="label">On which pages</span>
            <Segmented id="vp-pages" value={when.pages} onChange={(v) => upWhen({ pages: v })} options={[{ value: 'home', label: 'Front page' }, { value: 'all', label: 'Every page' }, { value: 'list', label: 'Some pages' }]} />
          </div>
          {when.pages === 'list' && (
            <div className="mt-3 max-h-56 space-y-1 overflow-y-auto rounded-xl border border-line p-2">
              {pages.length ? pages.map((p) => {
                const path = (() => { try { return new URL(p.url).pathname } catch { return p.url } })()
                const on = when.paths.includes(path)
                return (
                  <label key={p.url} className="flex cursor-pointer items-center gap-3 rounded-lg px-2.5 py-2 hover:bg-subtle">
                    <input type="checkbox" checked={on} onChange={() => upWhen({ paths: on ? when.paths.filter((x) => x !== path) : [...when.paths, path] })} className="h-4 w-4 accent-[rgb(var(--accent))]" />
                    <span className="min-w-0 flex-1 truncate text-[14px]">{p.title}</span><span className="text-[12.5px] text-muted">{path}</span>
                  </label>
                )
              }) : <p className="p-2 text-[13.5px] text-muted">Read your website in Settings → Business to pick pages.</p>}
            </div>
          )}
        </section>
      </div>

      <aside className="sticky top-4 space-y-3">
        <PulseFrame config={config} style={st} />
        <ManagerNote />
        <div className="flex gap-2">
          <Button className="flex-1" loading={busy === 'save'} disabled={!dirty} onClick={save}>{dirty ? 'Save' : 'Saved'}</Button>
          {dirty && <Button variant="secondary" onClick={() => { setSt(savedStyle); setWhen(savedConfig.when) }}>Undo</Button>}
        </div>
      </aside>
    </div>
  )
}

function FontPick({ label, value, names, onChange }: { label: string; value: string; names: string[]; onChange: (v: string) => void }) {
  return (
    <label className="block">
      <span className="label mb-1.5 block">{label}</span>
      <select value={value} onChange={(e) => onChange(e.target.value)} style={{ fontFamily: value ? `"${value}", system-ui` : undefined }} className="h-11 w-full rounded-xl border border-line bg-surface px-3 text-[15px] text-ink outline-none">
        <option value="">Clean system font</option>
        {names.map((n) => <option key={n} value={n} style={{ fontFamily: `"${n}"` }}>{n}</option>)}
      </select>
    </label>
  )
}
