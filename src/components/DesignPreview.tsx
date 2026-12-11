import { motion } from 'framer-motion'
import { Check } from 'lucide-react'
import { cn } from '@/lib/cn'
import { HUB, isBold, darken, textOn, type Palette, type Theme } from '@/lib/theme'
/** A small drawing of the Hub in a given palette, for choosing a design. */
export function MiniHub({ p, radius = 18, btnRadius = 12, font, name, logo, banner = true }: { p: Palette; radius?: number; btnRadius?: number; font?: string; name: string; logo?: string; banner?: boolean }) {
  const r = Math.max(2, radius / 2.6)
  const br = btnRadius >= 999 ? 99 : Math.max(2, btnRadius / 2.6)
  let band = isBold(p.nav) ? p.nav : isBold(p.bg) ? p.bg : p.accent
  if (band === p.bg) band = darken(band, 0.12)
  const bandInk = textOn(band)
  return (
    <div className="pointer-events-none select-none overflow-hidden rounded-xl text-left ring-1 ring-inset ring-black/10" style={{ background: p.bg }} aria-hidden>
      <div className="flex h-7 items-center gap-1.5 px-2.5" style={{ background: p.nav, color: p.navInk, borderBottom: `1px solid ${p.navLine}` }}>
        {logo ? <img src={logo} alt="" className="h-3.5 w-3.5 rounded-[3px] object-cover" /> : <span className="h-3.5 w-3.5 rounded-[3px]" style={{ background: p.accent }} />}
        <span className="truncate text-[8.5px] font-semibold" style={{ fontFamily: font }}>{name}</span>
        <span className="ml-auto flex gap-1">
          {[0, 1, 2].map((i) => <span key={i} className="h-2 w-6 rounded-full" style={{ background: i === 0 ? p.surface : p.navSubtle }} />)}
        </span>
      </div>
      <div className="space-y-2 p-2.5">
        <div className="flex h-11 items-center gap-2 px-2.5" style={banner ? { background: band, color: bandInk, borderRadius: r } : { color: p.ink, paddingLeft: 2 }}>
          <span className="h-5 w-5 shrink-0 rounded-[4px]" style={{ background: banner ? 'rgb(255 255 255 / 0.25)' : p.ink }} />
          <span className="min-w-0">
            <span className="block h-1 w-10 rounded-full opacity-60" style={{ background: banner ? bandInk : p.muted }} />
            <span className="mt-1 block truncate text-[10px] font-semibold leading-none" style={{ fontFamily: font }}>{name}</span>
          </span>
        </div>
        <div className="grid grid-cols-2 gap-2">
          {[0, 1].map((i) => (
            <div key={i} className="space-y-1.5 p-2" style={{ background: p.surface, borderRadius: r, border: `1px solid ${p.sLine}` }}>
              <span className="block h-1.5 w-12 rounded-full" style={{ background: p.sInk }} />
              <span className="block h-1 w-16 rounded-full" style={{ background: p.sFaint }} />
              {i === 0
                ? <span className="mt-1 inline-block h-3.5 w-12" style={{ background: p.btn, borderRadius: br }} />
                : <span className="mt-1 flex items-center gap-1"><span className="h-2 w-2 rounded-full" style={{ background: p.sAccent }} /><span className="h-1 w-8 rounded-full" style={{ background: p.sMuted }} /></span>}
            </div>
          ))}
        </div>
      </div>
    </div>
  )
}


/** "Your business's design" or "AI Business Hub look", side by side. */
export function DesignChoice({ theme, value, onChange, name, logo }: { theme: Theme; value?: 'business' | 'hub'; onChange: (v: 'business' | 'hub') => void; name: string; logo?: string }) {
  const f = theme.headFont
  const opts = [
    { v: 'business' as const, title: `${name}’s design`, sub: 'Your colours, fonts, buttons and banner', p: theme[theme.native], radius: theme.radius, btnRadius: theme.btnRadius, banner: !!theme.banner, font: f ? `"Preview Head", "${f.family.replace(/["\;{}<>]/g, '')}", system-ui, sans-serif` : undefined },
    { v: 'hub' as const, title: 'Standard look', sub: 'Clean black and white', p: HUB.light, radius: 18, btnRadius: 12, font: undefined, banner: false },
  ]
  return (
    <div className="grid grid-cols-2 gap-3">
      {f?.data && <style>{`@font-face{font-family:"Preview Head";src:url(${f.data});font-weight:100 900}`}</style>}
      {opts.map((o, i) => {
        const on = value === o.v
        return (
          <motion.button key={o.v} type="button" initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: i * 0.06 }} whileTap={{ scale: 0.98 }} onClick={() => onChange(o.v)}
            className={cn('focus-ring rounded-2xl border bg-surface p-2.5 text-left transition-[border-color,box-shadow]', on ? 'border-ink shadow-[0_0_0_1px_rgb(var(--ink))]' : 'border-line hover:border-ink/25')}>
            <MiniHub p={o.p} radius={o.radius} btnRadius={o.btnRadius} font={o.font} name={name} logo={logo} banner={o.banner} />
            <span className="mt-3 flex items-start gap-2.5 px-1 pb-1">
              <span className="min-w-0 flex-1"><span className="block truncate text-[14.5px] font-semibold tracking-tightish">{o.title}</span><span className="block text-[12.5px] text-muted">{o.sub}</span></span>
              <span className={cn('mt-0.5 grid h-5 w-5 shrink-0 place-items-center rounded-full border transition-colors', on ? 'border-accent bg-accent text-accent-ink' : 'border-line')}>{on && <Check className="h-3 w-3" strokeWidth={3} />}</span>
            </span>
          </motion.button>
        )
      })}
    </div>
  )
}
