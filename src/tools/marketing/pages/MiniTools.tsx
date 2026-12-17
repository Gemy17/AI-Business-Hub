import { useNavigate, useParams } from 'react-router-dom'
import { motion } from 'framer-motion'
import { ShieldCheck } from 'lucide-react'
import { Button } from '@/components/ui/Button'
import { Switch } from '@/components/ui/Controls'
import { cn } from '@/lib/cn'
import { LATER, MINIS } from '../minis'
import { useMkt, type MiniId } from '../store'
import { Chip, ShowMore } from '../ui'
import { BrandKitPage } from '../mini/BrandKit'
import { GoalsPage } from '../mini/Goals'
import { CalendarPage } from '../mini/Calendar'
import { PostWriterPage } from '../mini/PostWriter'
import { DesignStudioPage } from '../mini/DesignStudio'
import { FlyerPage } from '../mini/Flyer'
import { ReviewsPage } from '../mini/Reviews'
import { GooglePage } from '../mini/GoogleBusiness'

const PAGES: Partial<Record<MiniId, React.ComponentType>> = {
  brand: BrandKitPage, goals: GoalsPage, calendar: CalendarPage, writer: PostWriterPage, design: DesignStudioPage, flyer: FlyerPage, reviews: ReviewsPage, google: GooglePage,
}

export function MiniToolsPage() {
  const nav = useNavigate()
  const { '*': rest = '' } = useParams()
  const sub = rest.split('/')[1] as MiniId | undefined
  const s = useMkt()
  const Page = sub ? PAGES[sub] : undefined
  if (Page) return <Page />

  return (
    <div>
      <div className="mb-4 flex flex-wrap items-center gap-2 text-[13px] text-muted">
        <Chip tone="good">Free</Chip> Every mini-tool here works with no AI credits. Switch off the ones you don’t need.
      </div>
      <div className="grid grid-cols-3 gap-4">
        {MINIS.map((m, i) => {
          const on = !s.off[m.id]
          const mgr = !s.managerOff[m.id]
          return (
            <motion.div key={m.id} initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: i * 0.03 }} className={cn('card flex flex-col p-5', !on && 'opacity-70')}>
              <div className="flex items-center gap-3">
                <span className="grid h-9 w-9 place-items-center rounded-xl bg-accent/10 text-accent"><m.icon className="h-[18px] w-[18px]" /></span>
                <p className="min-w-0 flex-1 text-[15px] font-semibold">{m.name}</p>
                <Switch label={`${m.name} on or off`} checked={on} onChange={(v) => s.toggleMini(m.id, v)} />
              </div>
              <p className="mt-2.5 flex-1 text-[13.5px] leading-relaxed text-muted">{m.desc}</p>
              <div className="mt-4 flex items-center gap-2">
                <Chip tone="good">{m.free}</Chip>
                <span className={cn('inline-flex items-center gap-1 text-[12px]', mgr ? 'text-good' : 'text-faint')} title="This mini-tool’s own Refining AI manager"><ShieldCheck className="h-3.5 w-3.5" />{mgr ? 'Manager on' : 'Manager off'}</span>
                <span className="flex-1" />
                <Button size="sm" variant="secondary" onClick={() => nav(`/tools/marketing/${m.path}`)}>Open</Button>
              </div>
            </motion.div>
          )
        })}
      </div>
      <ShowMore label={`Coming later (${LATER.length} more mini-tools)`} className="mt-6">
        <div className="grid grid-cols-3 gap-2">
          {LATER.map((l) => <div key={l.name} className="rounded-xl border border-dashed border-line px-3 py-2.5"><p className="text-[13.5px] font-medium">{l.name}</p><p className="text-[12px] text-muted">Coming soon · {l.why}</p></div>)}
        </div>
      </ShowMore>
    </div>
  )
}
