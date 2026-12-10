import { useEffect } from 'react'
import { createPortal } from 'react-dom'
import { AnimatePresence, motion } from 'framer-motion'
import { X } from 'lucide-react'
import { cn } from '@/lib/cn'

/** A pop-up panel: bottom sheet on phones, centred dialog on bigger screens. */
export function Sheet({ open, onClose, children, className, title }: { open: boolean; onClose: () => void; children: React.ReactNode; className?: string; title?: string }) {
  useEffect(() => {
    if (!open) return
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && onClose()
    window.addEventListener('keydown', onKey)
    const prev = document.body.style.overflow
    document.body.style.overflow = 'hidden'
    return () => { window.removeEventListener('keydown', onKey); document.body.style.overflow = prev }
  }, [open, onClose])

  return createPortal(
    <AnimatePresence>
      {open && (
        <motion.div className="fixed inset-0 z-[90] flex items-end justify-center sm:items-center sm:p-6" initial={{ opacity: 1 }} exit={{ opacity: 1 }}>
          <motion.div
            className="absolute inset-0 bg-black/40 backdrop-blur-[2px]"
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            onClick={onClose}
          />
          <motion.div
            role="dialog"
            aria-modal="true"
            aria-label={title}
            initial={{ opacity: 0, y: 40, scale: 0.98 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: 30, scale: 0.98, transition: { duration: 0.18 } }}
            transition={{ type: 'spring', stiffness: 420, damping: 36 }}
            className={cn('relative max-h-[90vh] w-full overflow-y-auto rounded-t-3xl border border-line bg-surface p-6 pb-safe shadow-pop sm:max-w-lg sm:rounded-3xl sm:pb-6', className)}
          >
            <div className="mx-auto -mt-2 mb-4 h-1 w-10 rounded-full bg-line sm:hidden" />
            <button onClick={onClose} className="absolute right-4 top-4 rounded-full p-2 text-muted hover:bg-subtle hover:text-ink" aria-label="Close">
              <X className="h-4 w-4" />
            </button>
            {children}
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>,
    document.body,
  )
}
