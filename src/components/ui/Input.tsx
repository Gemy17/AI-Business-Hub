import { forwardRef, useState } from 'react'
import { Eye, EyeOff } from 'lucide-react'
import { AnimatePresence, motion } from 'framer-motion'
import { cn } from '@/lib/cn'

export interface InputProps extends React.InputHTMLAttributes<HTMLInputElement> {
  label?: string
  hint?: string
  error?: string
  large?: boolean
}

export const Input = forwardRef<HTMLInputElement, InputProps>(function Input(
  { label, hint, error, large, className, type, id, ...rest },
  ref,
) {
  const [show, setShow] = useState(false)
  const isPw = type === 'password'
  const inputId = id ?? (label ? label.toLowerCase().replace(/\W+/g, '-') : undefined)
  return (
    <label htmlFor={inputId} className="block">
      {label && <span className="label mb-1.5 block">{label}</span>}
      <span className="relative block">
        <input
          ref={ref}
          id={inputId}
          type={isPw && show ? 'text' : type}
          className={cn(
            'w-full rounded-xl border bg-surface text-ink placeholder:text-faint outline-none transition-[border-color,box-shadow] duration-150',
            'focus:border-ink/40 focus:ring-4 focus:ring-ink/[0.06] dark:focus:ring-white/[0.06]',
            large ? 'h-14 px-4 text-[18px] font-medium tracking-tightish' : 'h-11 px-3.5 text-[15px]',
            error ? 'border-bad/60' : 'border-line',
            isPw && 'pr-11',
            className,
          )}
          {...rest}
        />
        {isPw && (
          <button
            type="button"
            tabIndex={-1}
            onClick={() => setShow((s) => !s)}
            className="absolute right-2 top-1/2 -translate-y-1/2 rounded-lg p-1.5 text-faint hover:text-ink"
            aria-label={show ? 'Hide password' : 'Show password'}
          >
            {show ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
          </button>
        )}
      </span>
      <AnimatePresence initial={false}>
        {(error || hint) && (
          <motion.span
            key={error ?? hint}
            initial={{ opacity: 0, height: 0 }}
            animate={{ opacity: 1, height: 'auto' }}
            exit={{ opacity: 0, height: 0 }}
            className={cn('block overflow-hidden pt-1.5 text-[13px]', error ? 'text-bad' : 'text-muted')}
          >
            {error ?? hint}
          </motion.span>
        )}
      </AnimatePresence>
    </label>
  )
})

export function Textarea({ label, className, ...rest }: React.TextareaHTMLAttributes<HTMLTextAreaElement> & { label?: string }) {
  return (
    <label className="block">
      {label && <span className="label mb-1.5 block">{label}</span>}
      <textarea
        className={cn(
          'w-full rounded-xl border border-line bg-surface px-3.5 py-3 text-[15px] text-ink placeholder:text-faint outline-none transition-[border-color,box-shadow] focus:border-ink/40 focus:ring-4 focus:ring-ink/[0.06]',
          className,
        )}
        {...rest}
      />
    </label>
  )
}
