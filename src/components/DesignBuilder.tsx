import { useEffect, useRef, useState } from 'react'
import { AnimatePresence, motion } from 'framer-motion'
import { Check } from 'lucide-react'
import { desktop } from '@/lib/system'
import { cn } from '@/lib/cn'
import type { ScanProgress, ScanResult } from '@/lib/types'

const STEPS = ['Opening your website', 'Reading your pages', 'Taking your colours, fonts and logo', 'Styling your buttons, cards and banner', 'Putting your Hub together']

/**
 * Full-screen "building your design" moment. Reads the website, then calls
 * onDone with the result. No AI and no credits: it is all done by the app.
 */
export function DesignBuilder({ url, name, onDone, onFail }: { url: string; name: string; onDone: (site: ScanResult) => void | Promise<void>; onFail: () => void }) {
  const [at, setAt] = useState(0)
  const [pages, setPages] = useState(0)
  const ran = useRef(false)
  useEffect(() => {
    if (ran.current) return
    ran.current = true
    ;(async () => {
      if (!desktop?.scanWebsite) return onFail()
      const off = desktop.onScanProgress?.((p: ScanProgress) => {
        if (p.step === 'reading') { setAt(1); setPages(p.pages ?? 0) }
        if (p.step === 'brand') setAt(2)
      })
      const r = await desktop.scanWebsite(url)
      off?.()
      if (!r.ok) return onFail()
      setAt(3); await wait(650)
      setAt(4); await wait(650)
      await onDone(r.result)
      setAt(5); await wait(500)
    })()
  }, [url, onDone, onFail])

  return (
    <motion.div initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} className="fixed inset-0 z-[90] flex flex-col items-center justify-center bg-[#0A0A0A] px-6 text-white">
      <div className="drag absolute inset-x-0 top-0 h-[60px]" />
      <div className="absolute left-1/2 top-1/2 h-[420px] w-[420px] -translate-x-1/2 -translate-y-1/2 rounded-full bg-[#FF6B1A]/[0.12] blur-[120px]" />
      <motion.div initial={{ scale: 0.9, opacity: 0 }} animate={{ scale: 1, opacity: 1 }} className="relative grid h-16 w-16 place-items-center rounded-[20px] bg-white/10">
        <motion.span className="h-7 w-7 rounded-lg bg-[#FF6B1A]" animate={{ rotate: [0, 90, 180, 270, 360], borderRadius: ['8px', '50%', '8px', '50%', '8px'] }} transition={{ duration: 3, repeat: Infinity, ease: 'easeInOut' }} />
      </motion.div>
      <h1 className="relative mt-7 text-center text-[26px] font-semibold tracking-[-0.02em]">Building {name}’s design</h1>
      <p className="relative mt-2 text-[14px] text-white/50">{url.replace(/^https?:\/\//, '').replace(/\/$/, '')}</p>
      <div className="relative mt-8 w-full max-w-[340px] space-y-3.5">
        {STEPS.map((t, i) => (
          <motion.div key={t} initial={{ opacity: 0, y: 6 }} animate={{ opacity: i <= at ? 1 : 0.35, y: 0 }} transition={{ delay: i * 0.06 }} className="flex items-center gap-3 text-[14.5px]">
            <span className={cn('grid h-5 w-5 shrink-0 place-items-center rounded-full transition-colors duration-300', i < at ? 'bg-[#FF6B1A] text-black' : 'border border-white/25')}>
              <AnimatePresence>{i < at && <motion.span initial={{ scale: 0 }} animate={{ scale: 1 }}><Check className="h-3 w-3" strokeWidth={3} /></motion.span>}</AnimatePresence>
              {i === at && <span className="h-1.5 w-1.5 animate-pulse rounded-full bg-white" />}
            </span>
            {i === 1 && pages > 0 ? `${t} (${pages})` : t}
          </motion.div>
        ))}
      </div>
    </motion.div>
  )
}

const wait = (ms: number) => new Promise((r) => setTimeout(r, ms))
