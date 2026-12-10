import { create } from 'zustand'
import { AnimatePresence, motion } from 'framer-motion'
import { Check, Info, X, AlertCircle } from 'lucide-react'

/*
 * Small black pop-ups ("toasts"). Call toast('Saved') or toast.success('…')
 * from anywhere. They stack at the bottom and slide away on their own.
 */

type Kind = 'default' | 'success' | 'error' | 'info'
interface Toast { id: number; message: string; kind: Kind; action?: { label: string; onClick: () => void } }

const useToasts = create<{ list: Toast[]; push: (t: Omit<Toast, 'id'>) => void; dismiss: (id: number) => void }>((set) => ({
  list: [],
  push: (t) => {
    const id = Date.now() + Math.random()
    set((s) => ({ list: [...s.list.slice(-2), { ...t, id }] }))
    setTimeout(() => set((s) => ({ list: s.list.filter((x) => x.id !== id) })), 3600)
  },
  dismiss: (id) => set((s) => ({ list: s.list.filter((x) => x.id !== id) })),
}))

type Opts = { action?: Toast['action'] }
export const toast = Object.assign((message: string, o?: Opts) => useToasts.getState().push({ message, kind: 'default', ...o }), {
  success: (message: string, o?: Opts) => useToasts.getState().push({ message, kind: 'success', ...o }),
  error: (message: string, o?: Opts) => useToasts.getState().push({ message, kind: 'error', ...o }),
  info: (message: string, o?: Opts) => useToasts.getState().push({ message, kind: 'info', ...o }),
})

const icons = {
  success: <span className="grid h-5 w-5 place-items-center rounded-full bg-accent text-black"><Check className="h-3 w-3" strokeWidth={3} /></span>,
  error: <AlertCircle className="h-[18px] w-[18px] text-red-400" />,
  info: <Info className="h-[18px] w-[18px] text-white/70" />,
  default: null,
}

export function Toaster() {
  const { list, dismiss } = useToasts()
  return (
    <div className="pointer-events-none fixed inset-x-0 bottom-[calc(env(safe-area-inset-bottom)+84px)] z-[100] flex flex-col items-center gap-2 px-4 md:bottom-6">
      <AnimatePresence initial={false}>
        {list.map((t) => (
          <motion.div
            key={t.id}
            layout
            initial={{ opacity: 0, y: 24, scale: 0.92 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: 8, scale: 0.96, transition: { duration: 0.18 } }}
            transition={{ type: 'spring', stiffness: 520, damping: 34 }}
            className="pointer-events-auto flex max-w-[92vw] items-center gap-2.5 rounded-full bg-[#0A0A0A] py-2.5 pl-3.5 pr-2 text-[14px] font-medium text-white shadow-pop ring-1 ring-white/10 dark:bg-[#1C1C1C]"
          >
            {icons[t.kind]}
            <span className="truncate pr-1">{t.message}</span>
            {t.action && (
              <button
                onClick={() => { t.action!.onClick(); dismiss(t.id) }}
                className="rounded-full px-2.5 py-1 text-[13px] font-semibold text-accent hover:bg-white/10"
              >
                {t.action.label}
              </button>
            )}
            <button onClick={() => dismiss(t.id)} className="rounded-full p-1 text-white/50 hover:bg-white/10 hover:text-white" aria-label="Dismiss">
              <X className="h-3.5 w-3.5" />
            </button>
          </motion.div>
        ))}
      </AnimatePresence>
    </div>
  )
}
