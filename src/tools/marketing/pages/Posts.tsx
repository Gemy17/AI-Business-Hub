import { useNavigate } from 'react-router-dom'
import { CalendarDays, Clapperboard, Image, Link2, Megaphone, MessagesSquare, PenLine, Plus, RefreshCw } from 'lucide-react'
import { Button } from '@/components/ui/Button'
import { toast } from '@/components/ui/Toast'
import { useCtx, writePost } from '../brain'
import { checkPost } from '../managers'
import { designForPost, ensureWeek, mondayOf, postNetworks } from '../plan'
import { newId, useMkt, type Post } from '../store'
import { OffNote, ShowMore, SubTabs, useTab } from '../ui'
import { Embedded } from '../embed'
import { CalendarPage } from '../mini/Calendar'
import { DesignStudioPage } from '../mini/DesignStudio'
import { PostWriterPage } from '../mini/PostWriter'
import { VideoPlanner } from '../mini/Video'
import { CommentHelper } from '../mini/Comments'
import { SocialPage } from './Social'
import { ApprovePage, PostCard } from './Approve'

type Tab = 'week' | 'write' | 'calendar' | 'pictures' | 'videos' | 'comments' | 'accounts'
const TABS: { id: Tab; label: string; icon: typeof Megaphone }[] = [
  { id: 'week', label: 'This week', icon: Megaphone },
  { id: 'calendar', label: 'Calendar', icon: CalendarDays },
  { id: 'pictures', label: 'Pictures', icon: Image },
  { id: 'videos', label: 'Videos', icon: Clapperboard },
  { id: 'accounts', label: 'Accounts', icon: Link2 },
]

/** Posts (main tool). Built in: Calendar, Design Studio, Video Planner, Comment Helper, Social Autopilot. */
export function PostsPage() {
  const on = useMkt((s) => !s.off.posts)
  const [tab, setTab] = useTab<Tab>('week')
  if (!on) return <OffNote name="Posts" />
  return (
    <div>
      <SubTabs tabs={TABS} value={tab === 'write' ? 'week' : tab} onChange={setTab} />
      <Embedded.Provider value>
        {tab === 'week' && <WeekPosts onWrite={() => setTab('write')} />}
        {tab === 'write' && <PostWriterPage />}
        {tab === 'calendar' && <CalendarPage />}
        {tab === 'pictures' && <DesignStudioPage />}
        {tab === 'videos' && <VideoPlanner />}
        {tab === 'comments' && <CommentHelper />}
        {tab === 'accounts' && <SocialPage />}
      </Embedded.Provider>
    </div>
  )
}

function WeekPosts({ onWrite }: { onWrite: () => void }) {
  const nav = useNavigate()
  const c = useCtx()
  const s = useMkt()
  const upcoming = s.posts.filter((p) => p.status === 'approved').sort((a, b) => a.when.localeCompare(b.when))
  const posted = s.posts.filter((p) => p.status === 'posted').sort((a, b) => b.when.localeCompare(a.when))

  const makeOne = () => {
    const pillars = c.pb.pillars
    const pillar = pillars[s.posts.length % pillars.length]
    const w = writePost(c, pillar, { seed: s.posts.length + 3, used: s.posts.slice(-40).map((p) => p.template || '') })
    const d = designForPost(c, pillar, w.text, undefined, s.posts.length)
    s.saveDesign(d)
    const p: Post = checkPost({ id: newId(), createdAt: new Date().toISOString(), pillar, text: w.text, template: w.template, networks: postNetworks(c), when: new Date(Date.now() + 3 * 3_600_000).toISOString(), status: 'waiting', designId: d.id, from: 'writer' }, c, s.posts)
    s.addPosts([p])
    toast.success('New post made, with a picture')
  }
  const redo = () => { const n = ensureWeek(c, mondayOf(), true); toast.success(`Made ${n} fresh posts for this week`) }

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap gap-2">
        <Button variant="secondary" onClick={makeOne}><Plus className="h-4 w-4" />Make another post</Button>
        <Button variant="secondary" onClick={() => nav('/tools/marketing/chat?new=1')}><MessagesSquare className="h-4 w-4" />Build one by chatting</Button>
        <Button variant="ghost" onClick={onWrite}><PenLine className="h-4 w-4" />Write my own</Button>
      </div>
      <ApprovePage />
      {upcoming.length > 0 && (
        <section className="space-y-3">
          <h3 className="text-[16px] font-semibold">Going out next <span className="text-muted">({upcoming.length})</span></h3>
          {upcoming.slice(0, 3).map((p) => <PostCard key={p.id} p={p} c={c} />)}
          {upcoming.length > 3 && <ShowMore label={`Show ${upcoming.length - 3} more`}><div className="space-y-3">{upcoming.slice(3, 20).map((p) => <PostCard key={p.id} p={p} c={c} />)}</div></ShowMore>}
        </section>
      )}
      {posted.length > 0 && (
        <ShowMore label={`Show ${posted.length} posted`}><div className="space-y-3">{posted.slice(0, 15).map((p) => <PostCard key={p.id} p={p} c={c} actions={false} />)}</div></ShowMore>
      )}
      <button onClick={redo} className="inline-flex items-center gap-1.5 text-[13px] text-muted hover:text-ink"><RefreshCw className="h-3.5 w-3.5" />Don’t like this week’s posts? Make new ones</button>
    </div>
  )
}
