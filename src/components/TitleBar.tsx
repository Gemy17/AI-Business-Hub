import { Logo } from './Logo'
import { cn } from '@/lib/cn'

/** Drag strip for screens without the main nav (intro, sign in, onboarding). */
export function TitleBar({ children, className, logo = true }: { children?: React.ReactNode; className?: string; logo?: boolean }) {
  return (
    <div className={cn('drag tb-pad absolute inset-x-0 top-0 z-40 flex h-[60px] items-center gap-3', className)}>
      {logo && <Logo />}
      <div className="ml-auto flex items-center gap-2">{children}</div>
    </div>
  )
}
