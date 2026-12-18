import { useEffect, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { AnimatePresence, motion } from 'framer-motion'
import { ArrowLeft, ChevronDown, Info, Pin, ShieldCheck, Sparkles } from 'lucide-react'
import { Switch } from '@/components/ui/Controls'
import { useStore } from '@/lib/store'
import { cn } from '@/lib/cn'
import { renderDesign } from './draw'
import { useCtx } from './brain'
import { useMkt, type Check, type Design, type MiniId } from './store'
import { MINIS } from './minis'

/** Extra details, hidden until the owner wants them. */
export function ShowMore({ children, label = 'Show more', className }: { children: React.ReactNode; label?: string; className?: string }) {
  const [open, setOpen] = useState(false)
  return (
    <div className={className}>
      <button onClick={() => setOpen((o) => !o)} className="inline-flex items-center gap-1 rounded-lg py-1 text-[13.5px] font-medium text-muted hover:text-ink" aria-expanded={open}>
        <ChevronDown className={cn('h-4 w-4 transition-transform', open && 'rotate-180')} />{open ? 'Show less' : label}
      </button>
      <AnimatePresence initial={false}>
        {open && <motion.div initial={{ height: 0, opacity: 0 }} animate={{ height: 'auto', opacity: 1 }} exit={{ height: 0, opacity: 0 }} className="overflow-hidden"><div className="pt-2">{children}</div></motion.div>}
      </AnimatePresence>
    </div>
  )
}

/** The note under every prediction. */
export function EstimateNote({ className }: { className?: string }) {
  return (
    <p className={cn('mt-2 flex gap-1.5 text-[12px] leading-snug text-muted', className)}>
      <Info className="mt-[1px] h-3.5 w-3.5 shrink-0" />
      <span>This is only an estimate of what Marketing AI thinks could happen, not what will happen. Real results depend on many things and it could be completely wrong.</span>
    </p>
  )
}

export function Chip({ children, tone = 'neutral', className }: { children: React.ReactNode; tone?: 'neutral' | 'good' | 'warn' | 'accent' | 'solid'; className?: string }) {
  const t = { neutral: 'bg-subtle text-muted ring-1 ring-inset ring-line', good: 'bg-good/10 text-good', warn: 'bg-amber-500/15 text-amber-700 dark:text-amber-300', accent: 'bg-accent/10 text-accent', solid: 'bg-ink text-bg' }[tone]
  return <span className={cn('inline-flex items-center gap-1 whitespace-nowrap rounded-full px-2 py-0.5 text-[12px] font-semibold', t, className)}>{children}</span>
}

/** What a mini-tool's manager said about one item. */
export function ManagerNotes({ check, compact }: { check?: Check; compact?: boolean }) {
  if (!check) return null
  const label = check.verdict === 'good' ? 'Manager checked it: all good' : check.verdict === 'fixed' ? 'Manager fixed a few things' : 'Manager wants you to look'
  const tone = check.verdict === 'unsure' ? 'text-amber-700 dark:text-amber-300' : 'text-good'
  return (
    <div className="mt-2">
      <p className={cn('flex items-center gap-1.5 text-[12.5px] font-medium', tone)}><ShieldCheck className="h-3.5 w-3.5" />{label}</p>
      {!!check.notes.length && (compact ? (
        <ShowMore label="What it checked"><ul className="space-y-1 text-[12.5px] text-muted">{check.notes.map((n) => <li key={n}>• {n}</li>)}</ul></ShowMore>
      ) : <ul className="mt-1 space-y-1 text-[12.5px] text-muted">{check.notes.map((n) => <li key={n}>• {n}</li>)}</ul>)}
    </div>
  )
}

export function ManagerList({ notes, mini }: { notes: string[]; mini: MiniId }) {
  const on = useMkt((s) => !s.managerOff[mini])
  if (!on) return null
  return (
    <div className="rounded-2xl bg-subtle p-4 ring-1 ring-inset ring-line">
      <p className="flex items-center gap-1.5 text-[13.5px] font-semibold"><ShieldCheck className="h-4 w-4 text-accent" />{notes.length ? 'Your manager noticed' : 'Your manager checked this: all good'}</p>
      {!!notes.length && <ul className="mt-1.5 space-y-1 text-[13px] text-muted">{notes.map((n) => <li key={n}>• {n}</li>)}</ul>}
    </div>
  )
}

/** A post design, drawn in the brand's colours. */
export function DesignImage({ d, className, scale = 0.4 }: { d?: Design; className?: string; scale?: number }) {
  const ctx = useCtx()
  const b = useStore((s) => s.business)
  const [src, setSrc] = useState('')
  const key = d ? `${d.id}|${d.template}|${d.headline}|${d.sub}|${d.scheme}|${d.size}|${(d.photo || '').length}|${(d.photo2 || '').length}|${(d.image || '').length}|${ctx.brand.colors.join()}|${ctx.brand.headFont}|${ctx.brand.bodyFont}` : ''
  useEffect(() => {
    let live = true
    if (d) renderDesign(d, ctx.brand, b, scale).then((u) => live && setSrc(u)).catch(() => {})
    return () => { live = false }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key, scale])
  if (!d) return <div className={cn('grid place-items-center rounded-xl bg-subtle text-[12px] text-muted', className)}>No picture</div>
  return src ? <img src={src} alt={d.headline} className={cn('rounded-xl object-cover ring-1 ring-line', className)} /> : <div className={cn('animate-pulse rounded-xl bg-subtle', className)} />
}

/** The top of every mini-tool page: name, on/off, and its manager switch. */
export function MiniHeader({ id, children }: { id: MiniId; children?: React.ReactNode }) {
  const nav = useNavigate()
  const m = MINIS.find((x) => x.id === id)!
  const on = useMkt((s) => !s.off[id])
  const mgr = useMkt((s) => !s.managerOff[id])
  const pro = useMkt((s) => s.pro)
  const s = useMkt.getState()
  // Basic plan: just the name. Switches and the mini-tools list are for the full (Pro) view; managers keep working.
  if (!pro) {
    const top = id === 'flyer' || id === 'reviews' || id === 'social'
    return (
      <div className="mb-6">
        {!top && <button onClick={() => nav(-1)} className="-ml-2 mb-3 inline-flex items-center gap-1.5 rounded-lg px-2 py-1 text-[13.5px] font-medium text-muted hover:bg-subtle hover:text-ink"><ArrowLeft className="h-4 w-4" />Back</button>}
        <h2 className="text-[22px] font-semibold tracking-tight">{id === 'social' ? 'Accounts' : m.name}</h2>
        <p className="text-[14px] text-muted">{m.desc}</p>
      </div>
    )
  }
  return (
    <div className="mb-6">
      <button onClick={() => nav('/tools/marketing/tools')} className="-ml-2 mb-3 inline-flex items-center gap-1.5 rounded-lg px-2 py-1 text-[13.5px] font-medium text-muted hover:bg-subtle hover:text-ink"><ArrowLeft className="h-4 w-4" />All mini-tools</button>
      <div className="flex flex-wrap items-center gap-3">
        <span className="grid h-10 w-10 place-items-center rounded-xl bg-accent/10 text-accent"><m.icon className="h-5 w-5" /></span>
        <div className="min-w-0 flex-1">
          <h2 className="text-[22px] font-semibold tracking-tight">{m.name}</h2>
          <p className="text-[14px] text-muted">{m.desc}</p>
        </div>
        <label className="flex items-center gap-2 text-[13px] text-muted" title="This mini-tool’s own Refining AI manager (free)"><ShieldCheck className="h-4 w-4" />Manager<Switch label={`${m.name} manager`} checked={mgr} onChange={(v) => s.toggleManager(id, v)} /></label>
        <label className="flex items-center gap-2 text-[13px] text-muted">{on ? 'On' : 'Off'}<Switch label={`${m.name} on or off`} checked={on} onChange={(v) => s.toggleMini(id, v)} /></label>
        {children}
      </div>
      {!on && <p className="mt-3 rounded-xl bg-subtle px-4 py-3 text-[13.5px] text-muted">This mini-tool is switched off, so the Brain won’t use it. Switch it on to use it again.</p>}
    </div>
  )
}

/** A part that needs a paid AI service: shown, but not working yet. */
export function ComingSoon({ what, className }: { what: string; className?: string }) {
  return (
    <div className={cn('flex items-center gap-3 rounded-xl border border-dashed border-line px-4 py-3 text-[13.5px] text-muted', className)}>
      <Sparkles className="h-4 w-4 shrink-0" /><span><b className="font-semibold text-ink">{what}</b> is coming soon. It needs an AI service, so it isn’t switched on yet. Everything else here is free.</span>
    </div>
  )
}

/** "Pin to my Marketing dashboard" for a stat. */
export function PinStat({ id }: { id: string }) {
  const pins = useMkt((s) => s.pins)
  const pro = useMkt((s) => s.pro)
  if (!pro) return null
  const pinned = pins.some((p) => p.id === id)
  return (
    <button
      onClick={() => useMkt.getState().setPins(pinned ? pins.filter((p) => p.id !== id) : [...pins, { id, size: 's' }])}
      className={cn('inline-flex h-7 items-center gap-1 rounded-lg px-2 text-[12px] font-medium transition-colors', pinned ? 'bg-accent/10 text-accent' : 'text-muted hover:bg-subtle hover:text-ink')}
      aria-pressed={pinned}
      title={pinned ? 'Unpin from the Marketing dashboard' : 'Pin to the Marketing dashboard'}
    >
      <Pin className={cn('h-3 w-3', pinned && 'fill-current')} />{pinned ? 'Pinned' : 'Pin'}
    </button>
  )
}

export const fmtWhen = (iso: string) => new Date(iso).toLocaleString('en-AU', { weekday: 'short', day: 'numeric', month: 'short', hour: 'numeric', minute: '2-digit' })
export const fmtDay = (iso: string) => new Date(iso).toLocaleDateString('en-AU', { weekday: 'short', day: 'numeric', month: 'short' })
