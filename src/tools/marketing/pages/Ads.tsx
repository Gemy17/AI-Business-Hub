import { useState } from 'react'
import { Copy, ExternalLink, RefreshCw } from 'lucide-react'
import { Button } from '@/components/ui/Button'
import { useCtx } from '../brain'
import { checkAd } from '../managers'
import { useMkt } from '../store'
import { ComingSoon, copyText, EstimateNote, ManagerNotesList, OffNote, ShowMore, ToolTop } from '../ui'
import { adWords } from '../words'

/** Ads (main tool): the words for an ad, a rough idea of what a budget buys, and how to boost a post. Running ads from here is coming soon. */
export function AdsPage() {
  const c = useCtx()
  const off = useMkt((s) => s.off.ads)
  const [seed, setSeed] = useState(0)
  const w = adWords(c, seed)
  const [edits, setEdits] = useState<Record<string, string>>({})
  const [daily, setDaily] = useState(10)
  if (off) return <OffNote name="Ads" />
  // Very rough: what $1 a day usually reaches for local businesses on Facebook/Instagram (wide range on purpose).
  const reach = [Math.round(daily * 7 * 60), Math.round(daily * 7 * 250)]
  return (
    <div>
      <ToolTop title="Ads" sub="Paying to show your business to more people nearby. Start small: $5 to $10 a day is plenty to learn what works." />
      <div className="grid grid-cols-[minmax(0,1.3fr)_minmax(0,1fr)] gap-5">
        <section className="card p-6">
          <div className="mb-3 flex items-center gap-2"><h3 className="flex-1 text-[16px] font-semibold">Ad words, ready to use</h3><Button size="sm" variant="ghost" onClick={() => { setSeed(seed + 1); setEdits({}) }}><RefreshCw className="h-4 w-4" />Other words</Button></div>
          <p className="label">Headlines (short)</p>
          <div className="mt-1 space-y-2">{w.headlines.map((h, i) => {
            const v = edits[`h${i}`] ?? h
            return <div key={i} className="flex items-center gap-2"><input value={v} onChange={(e) => setEdits({ ...edits, [`h${i}`]: e.target.value })} className="h-10 flex-1 rounded-xl border border-line bg-surface px-3 text-[14px] font-medium outline-none focus:border-ink/40" /><span className="w-10 text-right text-[12px] text-muted">{v.length}/30</span><button onClick={() => copyText(v)} className="rounded-lg p-2 text-muted hover:bg-subtle" aria-label="Copy"><Copy className="h-4 w-4" /></button></div>
          })}</div>
          <p className="label mt-4">Main text</p>
          <div className="mt-1 space-y-2">{w.texts.map((t, i) => {
            const v = edits[`t${i}`] ?? t
            return (
              <div key={i} className="rounded-xl bg-subtle p-3">
                <textarea value={v} onChange={(e) => setEdits({ ...edits, [`t${i}`]: e.target.value })} rows={2} className="w-full resize-none bg-transparent text-[14px] outline-none" />
                <ManagerNotesList notes={checkAd(edits.h0 ?? w.headlines[0], v, w.link)} />
                <Button size="sm" variant="ghost" onClick={() => copyText(v)}><Copy className="h-4 w-4" />Copy</Button>
              </div>
            )
          })}</div>
        </section>
        <div className="space-y-5">
          <section className="card p-6">
            <h3 className="text-[16px] font-semibold">What a budget might reach</h3>
            <label className="mt-3 flex items-center gap-3 text-[14px]">$<input type="number" min={1} value={daily} onChange={(e) => setDaily(Math.max(1, Number(e.target.value) || 1))} className="h-10 w-24 rounded-xl border border-line bg-surface px-3 text-center font-semibold" /> a day for a week</label>
            <p className="mt-3 text-[22px] font-semibold">{reach[0].toLocaleString()} to {reach[1].toLocaleString()} <span className="text-[14px] font-normal text-muted">people nearby</span></p>
            <p className="text-[13px] text-muted">That’s ${daily * 7} for the week.</p>
            <EstimateNote className="mt-2" />
          </section>
          <section className="card p-6">
            <h3 className="text-[16px] font-semibold">The easiest way to start: boost a post</h3>
            <ol className="mt-2 list-decimal space-y-1 pl-5 text-[13.5px] text-muted">
              <li>Pick a post that already did well.</li>
              <li>On Facebook or Instagram, tap <b className="text-ink">Boost</b> under it.</li>
              <li>Choose people near you, $5 to $10 a day, for 7 days.</li>
              <li>Paste one of the headlines here if it asks for words.</li>
            </ol>
            <ShowMore className="mt-1"><p className="text-[13px] text-muted">Boosting uses your own Meta account and card. You choose the budget and can stop any time.</p></ShowMore>
            <Button className="mt-2" size="sm" variant="secondary" onClick={() => window.open('https://business.facebook.com/latest/ad_center', '_blank')}><ExternalLink className="h-4 w-4" />Open Meta’s ad centre</Button>
          </section>
          <ComingSoon what="Ad Builder (ad pictures and videos made for you)" />
          <ComingSoon what="Running ads from here" />
        </div>
      </div>
    </div>
  )
}
