import { useState } from 'react'
import { Copy, Upload } from 'lucide-react'
import { Button } from '@/components/ui/Button'
import { toast } from '@/components/ui/Toast'
import { useCtx } from '../brain'
import { checkVideo } from '../managers'
import { mondayOf } from '../plan'
import { newId, useMkt, type Network } from '../store'
import { mkt } from '../social/api'
import { copyText, ManagerNotesList } from '../ui'
import { videoIdeas } from '../words'

/** Video Planner (built into Posts): simple video ideas with a shot list, then add your clip as a post. */
export function VideoPlanner() {
  const c = useCtx()
  const s = useMkt()
  const ideas = videoIdeas(c)
  const [captions, setCaptions] = useState(() => ideas.map((i) => i.caption))
  const addVideo = async (i: number) => {
    if (!mkt) return toast.error('Open the desktop app to pick a video file.')
    const r = await mkt.pickVideo()
    if (!r.ok || !r.result) return
    const nets: Network[] = ['tiktok', 'youtube']
    s.addPosts([{ id: newId(), createdAt: new Date().toISOString(), pillar: 'tip', text: captions[i], title: ideas[i].title, networks: nets, when: new Date(Math.max(Date.now() + 3_600_000, mondayOf().getTime())).toISOString(), status: 'waiting', video: r.result.path, from: 'video' }])
    toast.success('Video added. Approve it on “This week”.')
  }
  return (
    <div>
      <p className="mb-4 text-[14px] text-muted">Short videos get seen the most. Film one on your phone with these steps, then add it here and it goes out like any other post.</p>
      <div className="grid grid-cols-2 gap-4">
        {ideas.map((v, i) => (
          <section key={v.title} className="card p-5">
            <div className="flex items-center gap-2"><h3 className="flex-1 text-[15.5px] font-semibold">{v.title}</h3><span className="text-[12.5px] text-muted">{v.length}</span></div>
            <ol className="mt-2 list-decimal space-y-1 pl-5 text-[13.5px]">{v.shots.map((x) => <li key={x}>{x}</li>)}</ol>
            <label className="mt-3 block text-[12.5px] text-muted">Caption
              <textarea value={captions[i]} onChange={(e) => setCaptions(captions.map((x, k) => (k === i ? e.target.value : x)))} rows={2} className="mt-1 w-full rounded-xl border border-line bg-surface px-3 py-2 text-[13.5px] text-ink outline-none focus:border-ink/40" />
            </label>
            <ManagerNotesList notes={checkVideo(captions[i])} />
            <div className="mt-2 flex gap-2">
              <Button size="sm" variant="secondary" onClick={() => addVideo(i)}><Upload className="h-4 w-4" />Add my video</Button>
              <Button size="sm" variant="ghost" onClick={() => copyText(captions[i], 'Caption copied')}><Copy className="h-4 w-4" />Copy caption</Button>
            </div>
          </section>
        ))}
      </div>
    </div>
  )
}
