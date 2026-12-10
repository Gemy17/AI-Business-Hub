import { motion } from 'framer-motion'
import { Construction } from 'lucide-react'
import { cn } from '@/lib/cn'

export function Stat({ label, value, sub, trend, className, delay = 0 }: { label: string; value: string; sub?: string; trend?: number; className?: string; delay?: number }) {
  return (
    <motion.div
      initial={{ opacity: 0, y: 10 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ delay, duration: 0.4, ease: [0.22, 1, 0.36, 1] }}
      className={cn('card p-4 sm:p-5', className)}
    >
      <p className="text-[13px] font-medium text-muted">{label}</p>
      <p className="mt-1.5 text-[26px] font-semibold leading-none tracking-tighter2 tabular-nums sm:text-[28px]">{value}</p>
      <p className="mt-2 flex items-center gap-1.5 text-[12.5px] text-muted">
        {trend !== undefined && (
          <span className={cn('font-semibold tabular-nums', trend >= 0 ? 'text-good' : 'text-bad')}>
            {trend >= 0 ? '↑' : '↓'} {Math.abs(trend).toFixed(1)}%
          </span>
        )}
        {sub}
      </p>
    </motion.div>
  )
}

export function PreviewBanner({ text }: { text: string }) {
  return (
    <div className="mb-5 flex items-start gap-3 rounded-2xl border border-dashed border-accent/40 bg-accent/[0.05] px-4 py-3 text-[13.5px]">
      <Construction className="mt-0.5 h-4 w-4 shrink-0 text-accent" />
      <p className="text-muted"><span className="font-semibold text-ink">Preview.</span> {text}</p>
    </div>
  )
}

export function Section({ title, action, children, className }: { title: string; action?: React.ReactNode; children: React.ReactNode; className?: string }) {
  return (
    <section className={cn('card overflow-hidden', className)}>
      <div className="flex items-center justify-between gap-3 border-b border-line px-5 py-3.5">
        <h3 className="text-[15px] font-semibold tracking-tightish">{title}</h3>
        {action}
      </div>
      {children}
    </section>
  )
}

export function Row({ children, className, onClick }: { children: React.ReactNode; className?: string; onClick?: () => void }) {
  return (
    <div onClick={onClick} className={cn('flex items-center gap-3 border-b border-line px-5 py-3.5 last:border-0', onClick && 'cursor-pointer transition-colors hover:bg-subtle', className)}>
      {children}
    </div>
  )
}

/** Simple 12-month bar chart. Current month in the accent colour. */
export function BarChart({ data, format }: { data: { label: string; value: number }[]; format: (n: number) => string }) {
  const max = Math.max(...data.map((d) => d.value)) * 1.1
  return (
    <div className="flex h-44 items-end gap-1.5 sm:gap-2">
      {data.map((d, i) => {
        const last = i === data.length - 1
        return (
          <div key={d.label} className="group relative flex h-full flex-1 flex-col items-center justify-end gap-2">
            <div className="pointer-events-none absolute -top-1 z-10 whitespace-nowrap rounded-md bg-ink px-1.5 py-0.5 text-[11px] font-medium text-bg opacity-0 transition-opacity group-hover:opacity-100">
              {format(d.value)}
            </div>
            <motion.div
              initial={{ height: 0 }}
              animate={{ height: `${(d.value / max) * 100}%` }}
              transition={{ delay: 0.15 + i * 0.03, duration: 0.6, ease: [0.22, 1, 0.36, 1] }}
              className={cn('w-full max-w-[28px] rounded-[5px] transition-colors', last ? 'bg-accent' : 'bg-ink/[0.12] group-hover:bg-ink/25 dark:bg-white/[0.14] dark:group-hover:bg-white/25')}
            />
            <span className={cn('text-[11px] tabular-nums', last ? 'font-semibold text-ink' : 'text-faint')}>{d.label}</span>
          </div>
        )
      })}
    </div>
  )
}
