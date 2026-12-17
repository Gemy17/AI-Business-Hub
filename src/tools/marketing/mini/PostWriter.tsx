import { useMemo, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { RefreshCw, Send } from 'lucide-react'
import { Button } from '@/components/ui/Button'
import { toast } from '@/components/ui/Toast'
import { cn } from '@/lib/cn'
import { useCtx, writePost, formatFor, LIMITS } from '../brain'
import { PILLAR_NAME, type Pillar } from '../kb/playbooks'
import { upcoming } from '../kb/seasons'
import { checkPost } from '../managers'
import { designForPost, postNetworks } from '../plan'
import { NETWORKS, NETWORK_NAME, newId, useMkt, type Network, type Post } from '../store'
import { ComingSoon, DesignImage, ManagerNotes, MiniHeader, PinStat, ShowMore } from '../ui'
import { PostCard } from '../pages/Approve'

const ALL: Pillar[] = ['service', 'proof', 'tip', 'offer', 'intro', 'behind', 'faq', 'seasonal', 'team', 'question', 'local', 'cta']

/** The next good time to post for this kind of business. */
function nextSlot(times: [number, number][]) {
  const now = new Date()
  for (let k = 0; k < 14; k++) {
    const d = new Date(now.getFullYear(), now.getMonth(), now.getDate() + k)
    const t = times.find(([day]) => day === d.getDay())
    if (t) { d.setHours(t[1], 0, 0, 0); if (d.getTime() > now.getTime() + 30 * 60_000) return d }
  }
  return new Date(now.getTime() + 3_600_000)
}

export function PostWriterPage() {
  const nav = useNavigate()
  const c = useCtx()
  const s = useMkt()
  const events = useMemo(() => upcoming(new Date(), 30, c.b?.state !== 'INTL').filter((e) => !e.quiet && !['spring', 'summer', 'autumn', 'winter', 'taxtime'].includes(e.id)), [c.b?.state])
  const [pillar, setPillar] = useState<Pillar>(c.pb.pillars[0])
  const [nets, setNets] = useState<Network[]>(postNetworks(c))
  const [event, setEvent] = useState(events[0]?.hook || '')
  const [seed, setSeed] = useState(1)
  const options = useMemo(() => {
    const used: string[] = []
    return [0, 1, 2].map((i) => { const w = writePost(c, pillar, { seed: seed * 3 + i, event, used }); used.push(w.template); return w })
  }, [c, pillar, seed, event])
  const [pick, setPick] = useState(0)
  const [text, setText] = useState<string | null>(null)
  const body = text ?? options[pick]?.text ?? ''
  const draft: Post = { id: 'draft', createdAt: '', pillar, text: body, networks: nets, when: nextSlot(c.pb.times).toISOString(), status: 'draft', from: 'writer' }
  const checked = checkPost(draft, c, s.posts)
  const evName = pillar === 'seasonal' ? events.find((e) => e.hook === event)?.name : undefined
  const preview = useMemo(() => designForPost(c, pillar, checked.text, evName, seed), [c, pillar, checked.text, evName, seed]) // eslint-disable-line react-hooks/exhaustive-deps
  const mine = s.posts.filter((p) => p.from === 'writer').sort((a, b) => b.createdAt.localeCompare(a.createdAt)).slice(0, 5)

  const add = () => {
    const ev = evName
    const design = { ...preview, id: newId(), createdAt: new Date().toISOString() }
    s.saveDesign(design)
    const p: Post = { ...checked, id: newId(), createdAt: new Date().toISOString(), status: 'waiting', designId: design.id, template: options[pick]?.template, event: ev }
    s.addPosts([p])
    setText(null); setSeed((x) => x + 1)
    toast.success('Added to Ready to approve, with a matching picture', { action: { label: 'Open', onClick: () => nav('/tools/marketing/approve') } })
  }

  return (
    <div>
      <MiniHeader id="writer" />
      <div className="grid grid-cols-[minmax(0,1.2fr)_minmax(0,1fr)] gap-5">
        <section className="card p-6">
          <h3 className="text-[16px] font-semibold">New post</h3>
          <p className="label mb-2 mt-4">What is it about?</p>
          <div className="flex flex-wrap gap-1.5">
            {[...c.pb.pillars, ...ALL.filter((x) => !c.pb.pillars.includes(x))].map((x) => <button key={x} onClick={() => { setPillar(x); setText(null); setPick(0) }} className={cn('rounded-full px-3 py-1.5 text-[13px] font-medium ring-1 ring-inset', pillar === x ? 'bg-ink text-bg ring-ink' : 'ring-line hover:bg-subtle')}>{PILLAR_NAME[x]}</button>)}
          </div>
          {pillar === 'seasonal' && (
            <label className="mt-3 block"><span className="label mb-1 block">Which event?</span>
              <select value={event} onChange={(e) => { setEvent(e.target.value); setText(null) }} className="h-10 w-full rounded-xl border border-line bg-surface px-3 text-[14px]">
                {events.map((e) => <option key={e.id + e.name} value={e.hook}>{e.name} ({e.start.toLocaleDateString('en-AU', { day: 'numeric', month: 'short' })})</option>)}
              </select>
            </label>
          )}
          <p className="label mb-2 mt-4">Where?</p>
          <div className="flex flex-wrap gap-1.5">
            {NETWORKS.map((n) => <button key={n} onClick={() => setNets((x) => (x.includes(n) ? (x.length > 1 ? x.filter((y) => y !== n) : x) : [...x, n]))} className={cn('rounded-full px-3 py-1.5 text-[13px] font-medium ring-1 ring-inset', nets.includes(n) ? 'bg-ink text-bg ring-ink' : 'ring-line hover:bg-subtle')}>{NETWORK_NAME[n]}</button>)}
          </div>
          <div className="mb-2 mt-5 flex items-center justify-between"><p className="label">Pick a version</p><Button size="sm" variant="ghost" onClick={() => { setSeed((x) => x + 1); setText(null); setPick(0) }}><RefreshCw className="h-3.5 w-3.5" />More versions</Button></div>
          <div className="space-y-2">
            {options.map((o, i) => <button key={i} onClick={() => { setPick(i); setText(null) }} className={cn('block w-full rounded-xl p-3 text-left text-[14px] leading-relaxed ring-1 ring-inset', pick === i && text === null ? 'bg-accent/5 ring-accent' : 'ring-line hover:bg-subtle')}>{o.text}</button>)}
          </div>
          <label className="mt-4 block"><span className="label mb-1 block">Change the words (optional)</span>
            <textarea value={body} onChange={(e) => setText(e.target.value)} rows={4} className="w-full rounded-xl border border-line bg-surface p-3 text-[14.5px] leading-relaxed outline-none focus:border-ink/40" />
          </label>
          <ManagerNotes check={checked.check} />
          <div className="mt-4 flex flex-wrap gap-2">
            <Button variant="accent" onClick={add} disabled={body.trim().length < 5}><Send className="h-4 w-4" />Add to Ready to approve</Button>
          </div>
          <ComingSoon className="mt-4" what="“Write it for me” (AI writing)" />
        </section>
        <div className="space-y-5">
          <section className="card p-6">
            <h3 className="mb-3 text-[16px] font-semibold">Preview</h3>
            <DesignImage d={preview} className="aspect-square w-full max-w-[320px]" scale={0.3} />
            <div className="mt-4 space-y-3">
              {nets.slice(0, 2).map((n) => { const f = formatFor(n, checked, c); return <div key={n} className="rounded-xl bg-subtle p-3"><p className="mb-1 flex justify-between text-[12px] font-semibold text-muted">{NETWORK_NAME[n]}<span>{f.text.length}/{LIMITS[n].toLocaleString()}</span></p>{f.title && <p className="text-[13px] font-semibold">{f.title}</p>}<p className="whitespace-pre-wrap text-[13px] leading-relaxed">{f.text}</p></div> })}
            </div>
            {nets.length > 2 && <ShowMore label={`See the other ${nets.length - 2}`}><div className="space-y-3">{nets.slice(2).map((n) => { const f = formatFor(n, checked, c); return <div key={n} className="rounded-xl bg-subtle p-3"><p className="mb-1 text-[12px] font-semibold text-muted">{NETWORK_NAME[n]}</p><p className="whitespace-pre-wrap text-[13px]">{f.text}</p></div> })}</div></ShowMore>}
          </section>
          <section className="card p-6">
            <div className="mb-2 flex items-center justify-between"><h3 className="text-[16px] font-semibold">Your recent posts</h3><div className="flex gap-1"><PinStat id="writer.month" /><PinStat id="writer.posted" /></div></div>
            {mine.length ? <ShowMore label={`Show ${mine.length}`}><div className="space-y-3">{mine.map((p) => <PostCard key={p.id} p={p} c={c} />)}</div></ShowMore> : <p className="text-[13.5px] text-muted">Posts you write here show up in Ready to approve.</p>}
          </section>
        </div>
      </div>
    </div>
  )
}
