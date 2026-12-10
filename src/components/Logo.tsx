import { cn } from '@/lib/cn'

export function LogoMark({ size = 28, className }: { size?: number; className?: string }) {
  return (
    <svg width={size} height={size} viewBox="0 0 512 512" className={cn('shrink-0', className)} aria-hidden>
      <rect width="512" height="512" rx="120" className="fill-ink" />
      <g fill="none" strokeWidth="38" strokeLinejoin="round" strokeLinecap="round" className="stroke-bg">
        <path d="M136 250 L256 150 L376 250" />
        <path d="M168 232 V372 H344 V232" />
      </g>
      <circle cx="256" cy="300" r="36" className="fill-accent" />
    </svg>
  )
}

export function Logo({ className }: { className?: string }) {
  return (
    <span className={cn('inline-flex items-center gap-2.5', className)}>
      <LogoMark />
      <span className="text-[15px] font-semibold tracking-tighter2">AI Business Hub</span>
    </span>
  )
}
