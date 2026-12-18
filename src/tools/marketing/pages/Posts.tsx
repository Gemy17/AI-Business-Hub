import { Plus, RefreshCw } from 'lucide-react'
import { Button } from '@/components/ui/Button'
import { toast } from '@/components/ui/Toast'
import { useCtx, writePost } from '../brain'
import { checkPost } from '../managers'
import { designForPost, ensureWeek, mondayOf, postNetworks } from '../plan'
import { newId, useMkt, type Post } from '../store'
import { ComingSoon, ShowMore } from '../ui'
import { ApprovePage, PostCard } from './Approve'

/** Basic plan: posts made for you each week, ready to approve, then what's going out and what went out. */
export function PostsPage() {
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
        <Button variant="ghost" onClick={redo}><RefreshCw className="h-4 w-4" />Remake this week’s posts</Button>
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
      <ComingSoon what="Ad Builder (AI pictures and videos for ads)" />
    </div>
  )
}
