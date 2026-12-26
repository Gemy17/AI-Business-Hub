import { useNavigate } from 'react-router-dom'
import { ExternalLink, Link2, Plus } from 'lucide-react'
import { Button } from '@/components/ui/Button'
import { toast } from '@/components/ui/Toast'
import { useCtx, writePost } from '../brain'
import { checkPost } from '../managers'
import { designForPost } from '../plan'
import { newId, useMkt, type Post } from '../store'
import { Chip, ManagerList, MiniHeader, PinStat, ShowMore } from '../ui'
import { PostCard } from '../pages/Approve'

export const CHECKS: { id: string; label: string; why: string }[] = [
  { id: 'verified', label: 'Profile is verified', why: 'Unverified profiles barely show up, and posting needs it.' },
  { id: 'category', label: 'Main category is right', why: 'The category decides which searches you show up in.' },
  { id: 'hours', label: 'Opening hours are correct (and holiday hours)', why: 'Wrong hours are the top complaint in reviews.' },
  { id: 'services', label: 'Services are listed', why: 'Google matches searches to your services list.' },
  { id: 'description', label: 'Description says what you do and where', why: 'Helps people and Google understand you.' },
  { id: 'photos', label: 'At least 10 real photos', why: 'Profiles with photos get far more calls and visits.' },
  { id: 'area', label: 'Service area or address is set', why: 'You only show up for people in your area.' },
  { id: 'website', label: 'Website and booking link are added', why: 'Sends searchers straight to you.' },
  { id: 'reviews', label: 'You reply to reviews', why: 'Replies show customers you care.' },
]

export function GooglePage() {
  const nav = useNavigate()
  const c = useCtx()
  const s = useMkt()
  const done = CHECKS.filter((x) => s.gbp.checklist[x.id]).length
  const updates = s.posts.filter((p) => p.networks.includes('google') && p.status !== 'skipped').sort((a, b) => b.when.localeCompare(a.when))
  const linked = s.accounts.google?.linked
  const add = () => {
    const pillar = (['service', 'offer', 'proof', 'tip'] as const)[updates.length % 4]
    const w = writePost(c, pillar, { seed: updates.length + 7, used: updates.map((u) => u.template || '') })
    const d = { ...designForPost(c, pillar, w.text, undefined, updates.length), size: 'wide' as const }
    s.saveDesign(d)
    const p: Post = checkPost({ id: newId(), createdAt: new Date().toISOString(), pillar, text: w.text, template: w.template, networks: ['google'], when: new Date(Date.now() + 2 * 3_600_000).toISOString(), status: 'waiting', designId: d.id, from: 'google' }, c, s.posts)
    s.addPosts([p])
    toast.success('Update written. It’s in Ready to approve.')
  }
  const notes = [
    ...(done < CHECKS.length ? [`${CHECKS.length - done} profile item${CHECKS.length - done > 1 ? 's' : ''} still to check. A complete profile shows up more in local searches.`] : []),
    ...(!updates.some((u) => Date.now() - new Date(u.when).getTime() < 8 * 86_400_000) ? ['No update in the last week. One a week keeps your profile fresh.'] : []),
    ...(!linked ? ['Google Business isn’t linked yet, so updates need “Post it yourself” for now.'] : []),
  ]

  return (
    <div>
      <MiniHeader id="google" />
      <div className="grid grid-cols-[minmax(0,1fr)_minmax(0,1.2fr)] gap-5">
        <div className="space-y-5">
          <section className="card p-6">
            <div className="flex items-center gap-2"><h3 className="flex-1 text-[16px] font-semibold">Profile check</h3><Chip tone={done === CHECKS.length ? 'good' : 'neutral'}>{done} of {CHECKS.length}</Chip></div>
            <div className="mt-2 h-2 rounded-full bg-subtle"><div className="h-2 rounded-full bg-accent" style={{ width: `${(done / CHECKS.length) * 100}%` }} /></div>
            <div className="mt-3 space-y-1">
              {CHECKS.map((x) => (
                <label key={x.id} className="flex cursor-pointer items-start gap-3 rounded-xl px-2 py-2 hover:bg-subtle">
                  <input type="checkbox" className="mt-1" checked={!!s.gbp.checklist[x.id]} onChange={(e) => s.set({ gbp: { ...s.gbp, checklist: { ...s.gbp.checklist, [x.id]: e.target.checked } } })} />
                  <span><span className="text-[14px] font-medium">{x.label}</span><span className="block text-[12.5px] text-muted">{x.why}</span></span>
                </label>
              ))}
            </div>
            <Button className="mt-3" variant="secondary" size="sm" onClick={() => window.open('https://business.google.com/', '_blank')}><ExternalLink className="h-4 w-4" />Open my Google Business Profile</Button>
          </section>
          <section className="card p-6">
            <h3 className="text-[16px] font-semibold">Connection</h3>
            <p className="mt-1 text-[14px] text-muted">{linked ? `Linked: ${s.accounts.google?.name}. Approved updates post by themselves.` : 'Not linked. Updates can still be posted yourself in one click.'}</p>
            <Button className="mt-3" size="sm" variant={linked ? 'ghost' : 'secondary'} onClick={() => nav('/tools/marketing/approve?tab=accounts')}><Link2 className="h-4 w-4" />{linked ? 'Manage' : 'Link Google Business'}</Button>
          </section>
          <ManagerList mini="google" notes={notes} />
        </div>
        <section className="card p-6">
          <div className="mb-3 flex items-center gap-2"><h3 className="flex-1 text-[16px] font-semibold">Weekly updates</h3><PinStat id="google.updates" /><Button size="sm" variant="accent" onClick={add}><Plus className="h-4 w-4" />New update</Button></div>
          <p className="mb-3 text-[13.5px] text-muted">The Brain adds one every Thursday morning. Updates show on your profile in Google Search and Maps.</p>
          {updates.length ? (
            <div className="space-y-3">
              {updates.slice(0, 2).map((p) => <PostCard key={p.id} p={p} c={c} />)}
              {updates.length > 2 && <ShowMore label={`Show ${updates.length - 2} more`}><div className="space-y-3">{updates.slice(2, 12).map((p) => <PostCard key={p.id} p={p} c={c} />)}</div></ShowMore>}
            </div>
          ) : <p className="rounded-xl bg-subtle p-4 text-[13.5px] text-muted">No updates yet. Press “New update”, or plan your week on the Brain page.</p>}
        </section>
      </div>
    </div>
  )
}
