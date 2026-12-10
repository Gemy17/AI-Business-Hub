import { Bell } from 'lucide-react'
import { getTool } from '@/tools/registry'
import { cn } from '@/lib/cn'
import { LogoMark } from './Logo'

export function ToolIcon({ id, size = 40, muted, className }: { id: string; size?: number; muted?: boolean; className?: string }) {
  if (id === 'hub') return <LogoMark size={size} className={className} />
  const t = getTool(id)
  const Icon = t?.icon ?? Bell
  return (
    <span
      style={{ width: size, height: size, borderRadius: size * 0.27 }}
      className={cn('grid shrink-0 place-items-center', muted ? 'bg-subtle text-muted ring-1 ring-inset ring-line' : 'bg-ink text-bg', className)}
    >
      <Icon style={{ width: size * 0.48, height: size * 0.48 }} strokeWidth={1.9} />
    </span>
  )
}
