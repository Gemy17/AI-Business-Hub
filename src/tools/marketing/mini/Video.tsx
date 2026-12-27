import { useMemo, useState } from 'react'
import { Camera, Clapperboard, Copy, Lightbulb, MessageSquare, RefreshCw, Type, Upload } from 'lucide-react'
import { Button } from '@/components/ui/Button'
import { toast } from '@/components/ui/Toast'
import { cn } from '@/lib/cn'
import { useCtx } from '../brain'
import { checkVideo } from '../managers'
import { mondayOf } from '../plan'
import { newId, useMkt, type Network } from '../store'
import { mkt } from '../social/api'
import { copyText, ManagerNotesList } from '../ui'
import { videoScripts, type VideoScript } from '../words'

const asText = (v: VideoScript, caption: string) =>
  [`${v.title} (${v.length})`, '', ...v.scenes.map((s, i) => `${i + 1}. ${s.time}\n   Film: ${s.film}${s.say ? `\n   Say: ${s.say}` : ''}${s.text ? `\n   On screen: ${s.text}` : ''}`), '', `Caption: ${caption}`].join('\n')

/** Video Planner (built into Posts): full scripts, scene by scene, then add your clip as a post. */
export function VideoPlanner() {
  const c = useCtx()
  const s = useMkt()
  const [seed, setSeed] = useState(0)
  const scripts = useMemo(() => videoScripts(c, seed), [c, seed])
  const [pick, setPick] = useState(0)
  const v = scripts[Math.min(pick, scripts.length - 1)]
  const [captions, setCaptions] = useState<Record<string, string>>({})
  const caption = captions[v.id] ?? v.caption

  const addVideo = async () => {
    if (!mkt) return toast.error('Open the desktop app to pick a video file.')
    const r = await mkt.pickVideo()
    if (!r.ok || !r.result) return
    const nets: Network[] = ['tiktok', 'youtube', 'instagram', 'facebook']
    s.addPosts([{ id: newId(), createdAt: new Date().toISOString(), pillar: 'tip', text: caption, title: v.title, networks: nets, when: new Date(Math.max(Date.now() + 3_600_000, mondayOf().getTime())).toISOString(), status: 'waiting', video: r.result.path, from: 'video' }])
    toast.success('Video added. Approve it on “This week”.')
  }

  return (
    <div className="grid grid-cols-[minmax(0,0.8fr)_minmax(0,2fr)] gap-5">
      <section className="card p-3">
        <p className="label px-2 pb-2 pt-1">Pick a video to film</p>
        <div className="space-y-1">
          {scripts.map((x, i) => (
            <button key={x.id} onClick={() => setPick(i)} className={cn('block w-full rounded-xl px-3 py-2.5 text-left transition', i === pick ? 'bg-ink text-bg' : 'hover:bg-subtle')}>
              <p className="text-[14px] font-semibold">{x.title}</p>
              <p className={cn('text-[12px]', i === pick ? 'text-bg/70' : 'text-muted')}>{x.length}</p>
            </button>
          ))}
        </div>
        <Button className="mt-2 w-full" size="sm" variant="ghost" onClick={() => setSeed(seed + 1)}><RefreshCw className="h-4 w-4" />Different words</Button>
      </section>

      <section className="card p-6">
        <div className="flex flex-wrap items-start gap-3">
          <span className="grid h-11 w-11 place-items-center rounded-2xl bg-accent/10 text-accent"><Clapperboard className="h-5 w-5" /></span>
          <div className="min-w-0 flex-1"><h3 className="text-[19px] font-semibold tracking-tight">{v.title}</h3><p className="text-[13.5px] text-muted">{v.why} About {v.length}.</p></div>
          <Button size="sm" variant="ghost" onClick={() => copyText(asText(v, caption), 'Script copied')}><Copy className="h-4 w-4" />Copy script</Button>
        </div>

        <ol className="mt-5 space-y-3">
          {v.scenes.map((sc, i) => (
            <li key={i} className="grid grid-cols-[72px_minmax(0,1fr)] gap-4 rounded-2xl bg-subtle p-4">
              <div><p className="text-[12px] font-semibold text-muted">Scene {i + 1}</p><p className="text-[15px] font-semibold tabular-nums">{sc.time}</p></div>
              <div className="space-y-1.5 text-[14px]">
                <p className="flex gap-2"><Camera className="mt-0.5 h-4 w-4 shrink-0 text-muted" /><span><b>Film:</b> {sc.film}</span></p>
                {sc.say && <p className="flex gap-2"><MessageSquare className="mt-0.5 h-4 w-4 shrink-0 text-muted" /><span><b>Say:</b> {sc.say}</span></p>}
                {sc.text && <p className="flex gap-2"><Type className="mt-0.5 h-4 w-4 shrink-0 text-muted" /><span><b>On screen:</b> <span className="rounded-md bg-surface px-1.5 py-0.5 font-medium">{sc.text}</span></span></p>}
              </div>
            </li>
          ))}
        </ol>

        <div className="mt-4 rounded-2xl border border-line p-4">
          <p className="flex items-center gap-2 text-[13px] font-semibold"><Lightbulb className="h-4 w-4 text-accent" />Tips for filming</p>
          <ul className="mt-1.5 list-disc space-y-0.5 pl-5 text-[13px] text-muted">{v.tips.map((t) => <li key={t}>{t}</li>)}</ul>
        </div>

        <label className="mt-4 block text-[13px] font-semibold">Caption for the post
          <textarea value={caption} onChange={(e) => setCaptions({ ...captions, [v.id]: e.target.value })} rows={2} className="mt-1 w-full rounded-xl border border-line bg-surface px-3 py-2 text-[14px] font-normal outline-none focus:border-ink/40" />
        </label>
        <ManagerNotesList notes={checkVideo(caption)} />
        <div className="mt-3 flex flex-wrap gap-2">
          <Button variant="accent" onClick={addVideo}><Upload className="h-4 w-4" />I’ve filmed it: add my video</Button>
          <Button variant="ghost" onClick={() => copyText(caption, 'Caption copied')}><Copy className="h-4 w-4" />Copy caption</Button>
        </div>
      </section>
    </div>
  )
}
