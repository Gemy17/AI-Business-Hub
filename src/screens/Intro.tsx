import { useEffect, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { AnimatePresence, motion, type PanInfo } from 'framer-motion'
import { ArrowRight, Calculator, MessageCircle, Megaphone, PhoneCall, FileText, Hammer, Building2, Users, MapPin, Check } from 'lucide-react'
import { Logo } from '@/components/Logo'
import { Button } from '@/components/ui/Button'
import { useStore } from '@/lib/store'
import { cn } from '@/lib/cn'

const slides = [
  { title: 'Your AI team for your building business', body: 'Bookkeeping, customer enquiries, paperwork and more. Each job handled by an AI that knows building.' },
  { title: 'Every tool knows your business', body: 'Tell us about your business once. Every tool shares the same info, so nothing gets typed twice.' },
  { title: 'It tells you what needs doing', body: 'No digging through apps. Your dashboard shows what each tool needs from you, in plain English.' },
]

const ease = [0.22, 1, 0.36, 1] as const

function VisualTeam() {
  const icons = [MessageCircle, Calculator, Megaphone, PhoneCall, FileText, Hammer]
  return (
    <div className="grid grid-cols-3 gap-3.5">
      {icons.map((Icon, i) => (
        <motion.div
          key={i}
          initial={{ opacity: 0, scale: 0.6, y: 20 }}
          animate={{ opacity: 1, scale: 1, y: 0 }}
          transition={{ delay: 0.08 * i, type: 'spring', stiffness: 380, damping: 22 }}
          className={cn('grid h-[76px] w-[76px] place-items-center rounded-[22px] shadow-pop', i === 1 ? 'bg-accent text-accent-ink' : 'bg-ink text-bg')}
        >
          <Icon className="h-8 w-8" strokeWidth={1.8} />
        </motion.div>
      ))}
    </div>
  )
}

function VisualShared() {
  const facts = [
    { icon: Building2, text: 'Harbour Line Homes' },
    { icon: MapPin, text: 'NSW · New homes, extensions' },
    { icon: Users, text: '6 staff' },
  ]
  return (
    <div className="relative w-[280px]">
      <motion.div initial={{ opacity: 0, y: 16 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.5, ease }} className="card p-4 shadow-pop">
        <p className="mb-3 text-[11px] font-semibold uppercase tracking-[0.08em] text-faint">Your business</p>
        {facts.map((f, i) => (
          <motion.div key={f.text} initial={{ opacity: 0, x: -10 }} animate={{ opacity: 1, x: 0 }} transition={{ delay: 0.2 + i * 0.1, ease }} className="flex items-center gap-2.5 py-1.5 text-[14px]">
            <f.icon className="h-4 w-4 text-muted" /> {f.text}
          </motion.div>
        ))}
      </motion.div>
      <div className="mt-4 flex justify-center gap-3">
        {[MessageCircle, Calculator, FileText].map((Icon, i) => (
          <motion.div key={i} initial={{ opacity: 0, y: -14 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: 0.5 + i * 0.1, type: 'spring', stiffness: 300, damping: 20 }} className="flex flex-col items-center">
            <motion.span initial={{ scaleY: 0 }} animate={{ scaleY: 1 }} transition={{ delay: 0.45 + i * 0.1, duration: 0.3 }} className="mb-1 h-4 w-px origin-top bg-accent" />
            <span className="grid h-12 w-12 place-items-center rounded-2xl bg-ink text-bg shadow-pop"><Icon className="h-5 w-5" /></span>
          </motion.div>
        ))}
      </div>
    </div>
  )
}

function VisualNotes() {
  const notes = [
    { icon: Calculator, tool: 'Bookkeeping', text: 'Please add the rest of John’s details', action: true },
    { icon: MessageCircle, tool: 'Support', text: '4 new enquiries from your website' },
    { icon: Check, tool: 'Bookkeeping', text: 'Henderson paid $8,650' },
  ]
  return (
    <div className="w-[300px] space-y-2.5">
      {notes.map((n, i) => (
        <motion.div key={i} initial={{ opacity: 0, y: 24, scale: 0.95 }} animate={{ opacity: 1, y: 0, scale: 1 }} transition={{ delay: 0.12 * i, type: 'spring', stiffness: 320, damping: 26 }} className="card flex items-center gap-3 p-3 shadow-pop">
          <span className="grid h-9 w-9 shrink-0 place-items-center rounded-xl bg-ink text-bg"><n.icon className="h-4 w-4" /></span>
          <div className="min-w-0 flex-1">
            <p className="text-[11.5px] font-medium text-muted">{n.tool}</p>
            <p className="truncate text-[13.5px] font-medium">{n.text}</p>
          </div>
          {n.action && <span className="h-2 w-2 shrink-0 rounded-full bg-accent" />}
        </motion.div>
      ))}
    </div>
  )
}

const visuals = [VisualTeam, VisualShared, VisualNotes]

export function Intro() {
  const nav = useNavigate()
  const seeIntro = useStore((s) => s.seeIntro)
  const [[i, dir], setI] = useState<[number, number]>([0, 1])
  const go = (n: number) => setI(([c]) => [Math.max(0, Math.min(slides.length - 1, n)), n > c ? 1 : -1])

  useEffect(() => {
    const k = (e: KeyboardEvent) => { if (e.key === 'ArrowRight') go(i + 1); if (e.key === 'ArrowLeft') go(i - 1) }
    window.addEventListener('keydown', k)
    return () => window.removeEventListener('keydown', k)
  })

  const onDragEnd = (_: unknown, info: PanInfo) => {
    if (info.offset.x < -60 || info.velocity.x < -400) go(i + 1)
    else if (info.offset.x > 60 || info.velocity.x > 400) go(i - 1)
  }

  const Visual = visuals[i]!
  const last = i === slides.length - 1

  return (
    <motion.div initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} className="flex min-h-full flex-col bg-bg lg:flex-row">
      {/* Visual */}
      <motion.div drag="x" dragConstraints={{ left: 0, right: 0 }} dragElastic={0.18} onDragEnd={onDragEnd} className="relative flex flex-1 cursor-grab touch-pan-y items-center justify-center overflow-hidden bg-subtle px-6 pb-8 pt-20 active:cursor-grabbing lg:pt-8">
        <div className="absolute left-6 top-6"><Logo /></div>
        <div className="pointer-events-none absolute inset-0 opacity-[0.5] [background-image:radial-gradient(rgb(var(--line))_1px,transparent_1px)] [background-size:22px_22px]" />
        <AnimatePresence mode="wait" custom={dir}>
          <motion.div key={i} custom={dir} initial={{ opacity: 0, x: dir * 40 }} animate={{ opacity: 1, x: 0 }} exit={{ opacity: 0, x: dir * -40 }} transition={{ duration: 0.35, ease }} className="relative flex min-h-[300px] items-center">
            <Visual />
          </motion.div>
        </AnimatePresence>
      </motion.div>

      {/* Copy + actions */}
      <div className="flex flex-col justify-between px-6 pb-[max(env(safe-area-inset-bottom),24px)] pt-8 lg:w-[480px] lg:px-12 lg:py-12">
        <div className="lg:mt-auto">
          <AnimatePresence mode="wait" custom={dir}>
            <motion.div key={i} initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y: -6 }} transition={{ duration: 0.3, ease }}>
              <h1 className="text-[30px] font-semibold leading-[1.1] tracking-tighter2 sm:text-[34px]">{slides[i]!.title}</h1>
              <p className="mt-3 text-[16px] leading-relaxed text-muted">{slides[i]!.body}</p>
            </motion.div>
          </AnimatePresence>
          <div className="mt-7 flex gap-1.5">
            {slides.map((_, n) => (
              <button key={n} onClick={() => go(n)} aria-label={`Slide ${n + 1}`} className="py-2">
                <motion.span animate={{ width: n === i ? 24 : 8, opacity: n === i ? 1 : 0.25 }} transition={{ type: 'spring', stiffness: 500, damping: 35 }} className="block h-2 rounded-full bg-ink" />
              </button>
            ))}
          </div>
        </div>
        <div className="mt-8 space-y-2.5 lg:mb-auto lg:mt-10">
          {last ? (
            <Button size="lg" full onClick={() => { seeIntro(); nav('/signup') }}>Get started <ArrowRight className="h-4 w-4" /></Button>
          ) : (
            <Button size="lg" full onClick={() => go(i + 1)}>Next <ArrowRight className="h-4 w-4" /></Button>
          )}
          <Button size="lg" variant="ghost" full onClick={() => { seeIntro(); nav('/login') }}>I already have an account</Button>
        </div>
      </div>
    </motion.div>
  )
}
