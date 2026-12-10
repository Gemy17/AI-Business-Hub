import { motion } from 'framer-motion'
import { Check } from 'lucide-react'
import { cn } from '@/lib/cn'

export function Switch({ checked, onChange, label }: { checked: boolean; onChange: (v: boolean) => void; label?: string }) {
  return (
    <button
      role="switch"
      aria-checked={checked}
      aria-label={label}
      onClick={() => onChange(!checked)}
      className={cn('focus-ring relative h-[26px] w-[44px] shrink-0 rounded-full transition-colors duration-200', checked ? 'bg-accent' : 'bg-line')}
    >
      <motion.span
        layout
        transition={{ type: 'spring', stiffness: 700, damping: 35 }}
        className={cn('absolute top-[3px] h-5 w-5 rounded-full bg-white shadow-sm', checked ? 'right-[3px]' : 'left-[3px]')}
      />
    </button>
  )
}

export function Segmented<T extends string>({ value, onChange, options, id }: { value: T; onChange: (v: T) => void; options: { value: T; label: string; icon?: React.ReactNode }[]; id: string }) {
  return (
    <div className="inline-flex rounded-xl bg-subtle p-1 ring-1 ring-line">
      {options.map((o) => (
        <button
          key={o.value}
          onClick={() => onChange(o.value)}
          className={cn('relative flex h-8 items-center gap-1.5 rounded-lg px-3 text-[13px] font-medium transition-colors', value === o.value ? 'text-ink' : 'text-muted hover:text-ink')}
        >
          {value === o.value && (
            <motion.span layoutId={`seg-${id}`} className="absolute inset-0 rounded-lg bg-surface shadow-card ring-1 ring-line" transition={{ type: 'spring', stiffness: 500, damping: 38 }} />
          )}
          <span className="relative flex items-center gap-1.5">{o.icon}{o.label}</span>
        </button>
      ))}
    </div>
  )
}

/** Big tappable option used in onboarding. */
export function OptionCard({ selected, onClick, children, sub, icon, multi }: { selected: boolean; onClick: () => void; children: React.ReactNode; sub?: string; icon?: React.ReactNode; multi?: boolean }) {
  return (
    <motion.button
      type="button"
      whileTap={{ scale: 0.98 }}
      onClick={onClick}
      className={cn(
        'focus-ring group relative flex w-full items-center gap-3 rounded-2xl border bg-surface px-4 py-3.5 text-left transition-[border-color,background-color,box-shadow] duration-150',
        selected ? 'border-ink shadow-[0_0_0_1px_rgb(var(--ink))]' : 'border-line hover:border-ink/25',
      )}
    >
      {icon && <span className={cn('grid h-9 w-9 shrink-0 place-items-center rounded-xl transition-colors', selected ? 'bg-ink text-bg' : 'bg-subtle text-ink')}>{icon}</span>}
      <span className="min-w-0 flex-1">
        <span className="block text-[15px] font-medium tracking-tightish">{children}</span>
        {sub && <span className="block text-[13px] text-muted">{sub}</span>}
      </span>
      <span className={cn('grid h-5 w-5 shrink-0 place-items-center border transition-all duration-150', multi ? 'rounded-md' : 'rounded-full', selected ? 'border-accent bg-accent text-accent-ink' : 'border-line')}>
        {selected && <Check className="h-3 w-3" strokeWidth={3} />}
      </span>
    </motion.button>
  )
}

export function Badge({ children, tone = 'neutral', className }: { children: React.ReactNode; tone?: 'neutral' | 'accent' | 'good' | 'bad' | 'solid'; className?: string }) {
  const tones = {
    neutral: 'bg-subtle text-muted ring-line',
    accent: 'bg-accent/10 text-accent ring-accent/20',
    good: 'bg-good/10 text-good ring-good/20',
    bad: 'bg-bad/10 text-bad ring-bad/20',
    solid: 'bg-ink text-bg ring-ink',
  }
  return <span className={cn('inline-flex h-[22px] items-center gap-1 whitespace-nowrap rounded-full px-2 text-[12px] font-medium ring-1 ring-inset', tones[tone], className)}>{children}</span>
}

export function Avatar({ name, src, size = 36, className }: { name: string; src?: string; size?: number; className?: string }) {
  const init = name.split(/\s+/).filter(Boolean).slice(0, 2).map((p) => p[0]!.toUpperCase()).join('')
  return src ? (
    <img src={src} alt="" style={{ width: size, height: size }} className={cn('shrink-0 rounded-xl object-cover ring-1 ring-line', className)} />
  ) : (
    <span style={{ width: size, height: size, fontSize: size * 0.38 }} className={cn('grid shrink-0 place-items-center rounded-xl bg-ink font-semibold text-bg', className)}>{init || '?'}</span>
  )
}

export function Empty({ icon, title, body, action }: { icon: React.ReactNode; title: string; body: string; action?: React.ReactNode }) {
  return (
    <div className="flex flex-col items-center px-6 py-14 text-center">
      <div className="mb-4 grid h-12 w-12 place-items-center rounded-2xl bg-subtle text-muted ring-1 ring-line">{icon}</div>
      <p className="text-[15px] font-semibold tracking-tightish">{title}</p>
      <p className="mt-1 max-w-sm text-[14px] text-muted">{body}</p>
      {action && <div className="mt-5">{action}</div>}
    </div>
  )
}
