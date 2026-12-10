import { useEffect, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { AnimatePresence, motion } from 'framer-motion'
import { ArrowRight, Calculator, MessageCircle, Megaphone, PhoneCall, FileText, Hammer, Users, Building2, MapPin, HardHat } from 'lucide-react'
import { LogoMark } from '@/components/Logo'
import { TitleBar } from '@/components/TitleBar'
import { Button } from '@/components/ui/Button'
import { useStore } from '@/lib/store'

const slides = [
  { kicker: 'AI Business Hub', title: 'Your AI team for your business', body: 'Customer questions, bookkeeping, paperwork and more, each handled by an AI that learns how your business works.' },
  { kicker: 'One business profile', title: 'Tell it once. Every tool knows.', body: 'Your business details live in one place, so every tool already knows how you work. Nothing gets typed twice.' },
  { kicker: 'One dashboard', title: 'It tells you what needs doing', body: 'No digging through apps. Your dashboard shows what each tool needs from you, in plain English.' },
]
const DURATION = 6000
const ease = [0.22, 1, 0.36, 1] as const

function Tile({ icon: Icon, accent, delay, className }: { icon: typeof MessageCircle; accent?: boolean; delay: number; className?: string }) {
  return (
    <motion.div
      initial={{ opacity: 0, scale: 0.5 }}
      animate={{ opacity: 1, scale: 1, y: [0, -6, 0] }}
      transition={{ opacity: { delay, duration: 0.4 }, scale: { delay, type: 'spring', stiffness: 300, damping: 18 }, y: { delay: delay + 0.5, duration: 4 + delay * 2, repeat: Infinity, ease: 'easeInOut' } }}
      className={`absolute grid h-[68px] w-[68px] place-items-center rounded-[20px] ${accent ? 'bg-[#FF6B1A] text-black shadow-[0_20px_50px_-12px_rgba(255,107,26,0.6)]' : 'bg-white/[0.07] text-white ring-1 ring-inset ring-white/10 backdrop-blur'} ${className}`}
    >
      <Icon className="h-7 w-7" strokeWidth={1.7} />
    </motion.div>
  )
}

function VisualTeam() {
  return (
    <div className="relative h-[340px] w-[400px]">
      <div className="absolute inset-0 grid place-items-center">
      <motion.div initial={{ scale: 0.7, opacity: 0 }} animate={{ scale: 1, opacity: 1 }} transition={{ type: 'spring', stiffness: 200, damping: 18 }}>
        <div className="grid h-[104px] w-[104px] place-items-center rounded-[30px] bg-white shadow-[0_30px_80px_-20px_rgba(255,255,255,0.25)]">
          <svg viewBox="0 0 512 512" className="h-14 w-14"><g fill="none" stroke="#0A0A0A" strokeWidth="40" strokeLinejoin="round" strokeLinecap="round"><path d="M136 250 L256 150 L376 250" /><path d="M168 232 V372 H344 V232" /></g><circle cx="256" cy="300" r="38" fill="#FF6B1A" /></svg>
        </div>
      </motion.div>
      </div>
      <Tile icon={MessageCircle} delay={0.15} className="left-[40px] top-[30px]" />
      <Tile icon={Calculator} accent delay={0.25} className="right-[50px] top-[10px]" />
      <Tile icon={Megaphone} delay={0.35} className="right-[0px] top-[150px]" />
      <Tile icon={FileText} delay={0.45} className="bottom-[10px] right-[90px]" />
      <Tile icon={PhoneCall} delay={0.55} className="bottom-[30px] left-[60px]" />
      <Tile icon={Hammer} delay={0.65} className="left-[0px] top-[150px]" />
    </div>
  )
}

function VisualShared() {
  const rows = [{ icon: Building2, k: 'Business', v: 'Your business name' }, { icon: MapPin, k: 'Builds in', v: 'Your state' }, { icon: HardHat, k: 'Does', v: 'What your business does' }, { icon: Users, k: 'Team', v: 'Your crew' }]
  return (
    <div className="relative w-[380px]">
      <motion.div initial={{ opacity: 0, y: 20 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.6, ease }} className="rounded-3xl bg-white p-5 text-[#0A0A0A] shadow-[0_40px_100px_-30px_rgba(0,0,0,0.8)]">
        <div className="flex items-center gap-3 border-b border-black/[0.07] pb-4">
          <span className="grid h-10 w-10 place-items-center rounded-xl bg-[#0A0A0A] text-[13px] font-semibold text-white">YB</span>
          <div><p className="text-[15px] font-semibold tracking-tight">Business profile</p><p className="text-[12.5px] text-black/50">Shared with every tool</p></div>
        </div>
        {rows.map((r, i) => (
          <motion.div key={r.k} initial={{ opacity: 0, x: -10 }} animate={{ opacity: 1, x: 0 }} transition={{ delay: 0.25 + i * 0.08, ease }} className="flex items-center gap-3 py-2.5 text-[14px]">
            <r.icon className="h-4 w-4 text-black/40" /><span className="w-20 text-black/50">{r.k}</span><span className="font-medium">{r.v}</span>
          </motion.div>
        ))}
      </motion.div>
      <div className="mt-5 flex justify-center gap-4">
        {[MessageCircle, Calculator, FileText, Megaphone].map((Icon, i) => (
          <motion.div key={i} initial={{ opacity: 0, y: -10 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: 0.6 + i * 0.08, type: 'spring', stiffness: 300, damping: 20 }} className="flex flex-col items-center">
            <motion.span initial={{ scaleY: 0 }} animate={{ scaleY: 1 }} transition={{ delay: 0.55 + i * 0.08, duration: 0.3 }} className="h-5 w-px origin-top bg-[#FF6B1A]" />
            <span className="grid h-12 w-12 place-items-center rounded-2xl bg-white/[0.07] text-white ring-1 ring-inset ring-white/10"><Icon className="h-5 w-5" strokeWidth={1.8} /></span>
          </motion.div>
        ))}
      </div>
    </div>
  )
}

function VisualNotes() {
  const notes = [
    { icon: MessageCircle, tool: 'Support AI', text: 'A customer question needs your answer', dot: true },
    { icon: Calculator, tool: 'Bookkeeping AI', text: 'A new starter needs their super fund added', dot: true },
    { icon: FileText, tool: 'Paperwork AI', text: 'Variation ready for you to check' },
  ]
  return (
    <div className="w-[380px] space-y-3">
      {notes.map((n, i) => (
        <motion.div key={i} initial={{ opacity: 0, y: 30, scale: 0.94 }} animate={{ opacity: 1, y: 0, scale: 1 }} transition={{ delay: 0.12 * i, type: 'spring', stiffness: 260, damping: 24 }}
          className="flex items-center gap-3.5 rounded-2xl bg-white p-4 text-[#0A0A0A] shadow-[0_30px_80px_-30px_rgba(0,0,0,0.8)]" style={{ opacity: 1 - i * 0.12 }}>
          <span className="grid h-10 w-10 shrink-0 place-items-center rounded-xl bg-[#0A0A0A] text-white"><n.icon className="h-[18px] w-[18px]" /></span>
          <div className="min-w-0 flex-1"><p className="text-[12px] font-medium text-black/50">{n.tool}</p><p className="truncate text-[14px] font-semibold tracking-tight">{n.text}</p></div>
          {n.dot && <span className="h-2.5 w-2.5 shrink-0 rounded-full bg-[#FF6B1A]" />}
        </motion.div>
      ))}
    </div>
  )
}

const visuals = [VisualTeam, VisualShared, VisualNotes]

export function Intro() {
  const nav = useNavigate()
  const seeIntro = useStore((s) => s.seeIntro)
  const [i, setI] = useState(0)
  const [paused, setPaused] = useState(false)

  useEffect(() => {
    if (paused) return
    const t = setTimeout(() => setI((n) => (n + 1) % slides.length), DURATION)
    return () => clearTimeout(t)
  }, [i, paused])
  useEffect(() => {
    const k = (e: KeyboardEvent) => {
      if (e.key === 'ArrowRight') setI((n) => Math.min(n + 1, slides.length - 1))
      if (e.key === 'ArrowLeft') setI((n) => Math.max(n - 1, 0))
    }
    window.addEventListener('keydown', k)
    return () => window.removeEventListener('keydown', k)
  }, [])

  const Visual = visuals[i]!
  const start = (to: string) => { seeIntro(); nav(to) }

  return (
    <motion.div initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} className="relative flex h-full bg-bg">
      {/* Picture side: always dark */}
      <div className="relative hidden flex-[1.15] overflow-hidden bg-[#0A0A0A] lg:block" onMouseEnter={() => setPaused(true)} onMouseLeave={() => setPaused(false)}>
        <div className="absolute inset-0 opacity-60 [background-image:radial-gradient(rgba(255,255,255,0.07)_1px,transparent_1px)] [background-size:24px_24px]" />
        <div className="absolute -left-40 -top-40 h-[520px] w-[520px] rounded-full bg-[#FF6B1A]/[0.12] blur-[120px]" />
        <div className="absolute inset-0 flex items-center justify-center">
          <AnimatePresence mode="wait">
            <motion.div key={i} initial={{ opacity: 0, scale: 0.97 }} animate={{ opacity: 1, scale: 1 }} exit={{ opacity: 0, scale: 1.02 }} transition={{ duration: 0.45, ease }}>
              <Visual />
            </motion.div>
          </AnimatePresence>
        </div>
      </div>

      {/* Words side */}
      <div className="relative flex flex-1 flex-col">
        <TitleBar logo={false} />
        <div className="flex flex-1 flex-col justify-center px-10 pt-14 xl:px-16">
          <div className="w-full max-w-[440px]">
            <LogoMark size={40} />
            <div className="mt-10 flex gap-1.5">
              {slides.map((_, n) => (
                <button key={n} onClick={() => setI(n)} aria-label={`Slide ${n + 1}`} className="no-drag h-1 flex-1 overflow-hidden rounded-full bg-line">
                  <motion.span
                    key={`${i}-${n}`}
                    className="block h-full rounded-full bg-ink"
                    initial={{ width: n < i ? '100%' : '0%' }}
                    animate={{ width: n < i ? '100%' : n === i ? '100%' : '0%' }}
                    transition={n === i && !paused ? { duration: DURATION / 1000, ease: 'linear' } : { duration: 0 }}
                  />
                </button>
              ))}
            </div>
            <AnimatePresence mode="wait">
              <motion.div key={i} initial={{ opacity: 0, y: 12 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y: -8 }} transition={{ duration: 0.35, ease }} className="mt-8 min-h-[220px]">
                <p className="text-[13px] font-semibold text-accent">{slides[i]!.kicker}</p>
                <h1 className="mt-3 text-balance text-[40px] font-semibold leading-[1.05] tracking-[-0.03em]">{slides[i]!.title}</h1>
                <p className="mt-4 text-[16.5px] leading-relaxed text-muted">{slides[i]!.body}</p>
              </motion.div>
            </AnimatePresence>
            <div className="mt-6 space-y-2.5">
              <Button size="lg" full onClick={() => start('/signup')}>Create your account <ArrowRight className="h-4 w-4" /></Button>
              <Button size="lg" variant="secondary" full onClick={() => start('/login')}>Log in</Button>
            </div>
          </div>
        </div>
        <p className="px-10 pb-6 text-[12.5px] text-faint xl:px-16">Made for Australian businesses.</p>
      </div>
    </motion.div>
  )
}
