import { useState } from 'react'
import { Link2, Loader2, RefreshCw, Unlink } from 'lucide-react'
import { Button } from '@/components/ui/Button'
import { Segmented, Switch } from '@/components/ui/Controls'
import { toast } from '@/components/ui/Toast'
import { useCtx } from '../brain'
import { NETWORKS, NETWORK_NAME, useMkt, type Network, type PostMode } from '../store'
import { PLATFORM_NEEDS, mkt, useSocial } from '../social/api'
import { Chip, ComingSoon, MiniHeader, PinStat, ShowMore } from '../ui'
import { PostCard } from './Approve'
import { CanvaLinkCard } from '@/components/Canva'

const NOTE: Record<Network, string> = {
  facebook: 'Posts to your Facebook Page.',
  instagram: 'Posts to the Instagram business account linked to your Facebook Page. Every post needs a picture.',
  google: 'Weekly updates on your Google Business Profile.',
  x: 'Short posts, up to 280 characters.',
  reddit: 'Only in groups whose rules allow business posts.',
  youtube: 'Uploads videos you pick. Text-only posts are skipped.',
  tiktok: 'Uploads videos you pick. Private until TikTok approves the Hub.',
}

export function SocialPage() {
  const c = useCtx()
  const s = useMkt()
  const { status, refresh, business } = useSocial()
  const [busy, setBusy] = useState<Network | null>(null)
  const [why, setWhy] = useState<Network | null>(null)

  const connect = async (n: Network) => {
    if (!mkt) return toast.error('Open the AI Business Hub desktop app to link accounts.')
    setBusy(n)
    const r = await mkt.connect({ business, platform: n })
    setBusy((b) => (b === n ? null : b))
    if (!r.ok) {
      if (r.error.includes('NOT_READY')) { setWhy(n); refresh() }
      else if (r.error.includes('NO_INTERNET')) toast.error('No internet connection. Try again when you’re back online.')
      else if (!/closed|cancel/i.test(r.error)) toast.error(r.error)
      return
    }
    const t = r.result.targets[0]
    s.setAccount(n, { linked: true, name: r.result.name, target: s.accounts[n]?.target || t?.id, linkedAt: new Date().toISOString(), error: undefined })
    if (n === 'facebook' && r.result.instagram) s.setAccount('instagram', { linked: true, name: r.result.instagram, linkedAt: new Date().toISOString() })
    toast.success(`${NETWORK_NAME[n]} linked`)
    refresh()
  }
  const forget = async (n: Network) => {
    if (mkt) await mkt.forget({ business, platform: n })
    s.setAccount(n, { linked: false, name: undefined, target: undefined })
    refresh()
  }
  const setTarget = async (n: Network, target: string) => {
    s.setAccount(n, { target })
    if (mkt) await mkt.setTarget({ business, platform: n, target })
  }

  const upcoming = s.posts.filter((p) => (p.status === 'approved' || p.status === 'failed') && p.networks.length).sort((a, b) => a.when.localeCompare(b.when))
  const posted = s.posts.filter((p) => p.status === 'posted').sort((a, b) => b.when.localeCompare(a.when))
  const notReady = NETWORKS.filter((n) => status && !status.ready[n])

  return (
    <div>
      <MiniHeader id="social"><PinStat id="social.linked" /></MiniHeader>
      <div className="grid grid-cols-[minmax(0,1.1fr)_minmax(0,1fr)] gap-5">
        <div className="space-y-5">
          <section className="card p-6">
            <div className="mb-1 flex items-center gap-2">
              <h3 className="flex-1 text-[16px] font-semibold">Your accounts</h3>
              <Button size="sm" variant="ghost" onClick={refresh}><RefreshCw className="h-4 w-4" />Check again</Button>
            </div>
            <p className="mb-4 text-[13.5px] text-muted">Link an account and choose: <b className="text-ink">Approve first</b> (nothing goes out until you approve it) or <b className="text-ink">Autopilot</b> (planned posts go out by themselves once they’re checked).</p>
            {status?.error && <p className="mb-3 rounded-xl bg-subtle px-4 py-3 text-[13px] text-muted">{status.error}</p>}
            <div className="divide-y divide-line">
              {NETWORKS.map((n) => {
                const a = s.accounts[n]
                const live = status?.linked[n]
                const ready = !!status?.ready[n]
                return (
                  <div key={n} className="py-3">
                    <div className="flex flex-wrap items-center gap-3">
                      <div className="min-w-0 flex-1">
                        <div className="flex items-center gap-2 text-[14.5px] font-semibold">{NETWORK_NAME[n]}{a?.linked ? <Chip tone="good">Linked</Chip> : !ready && status ? <Chip>Post it yourself for now</Chip> : null}</div>
                        <p className="text-[12.5px] text-muted">{a?.linked && a.name ? `${a.name}. ` : ''}{NOTE[n]}</p>
                      </div>
                      {a?.linked ? (
                        <>
                          <Segmented<PostMode> id={`mode-${n}`} value={a.mode} onChange={(v) => s.setAccount(n, { mode: v })} options={[{ value: 'approve', label: 'Approve first' }, { value: 'auto', label: 'Autopilot' }]} />
                          <Button size="sm" variant="ghost" onClick={() => forget(n)} aria-label={`Unlink ${NETWORK_NAME[n]}`}><Unlink className="h-4 w-4" /></Button>
                        </>
                      ) : n === 'instagram' ? (
                        <span className="text-[12.5px] text-muted">Links with Facebook</span>
                      ) : status && !ready ? (
                        <Button size="sm" variant="ghost" onClick={() => setWhy(why === n ? null : n)}>Why not yet?</Button>
                      ) : (
                        <Button size="sm" variant="secondary" onClick={() => (busy === n ? mkt?.cancel() : connect(n))}>{busy === n ? <Loader2 className="h-4 w-4 animate-spin" /> : <Link2 className="h-4 w-4" />}{busy === n ? 'Cancel' : 'Link'}</Button>
                      )}
                    </div>
                    {busy === n && n !== 'facebook' && <p className="mt-2 rounded-xl bg-subtle px-4 py-3 text-[13px] text-muted">Finish signing in to {NETWORK_NAME[n]} in your web browser, then come back here.{n === 'youtube' ? ' Google may say it hasn’t verified the Hub yet: click Advanced, then go on, and tick every box.' : ''}</p>}
                    {why === n && !a?.linked && (
                      <div className="mt-2 rounded-xl bg-subtle px-4 py-3 text-[13px] text-muted">
                        <p><b className="text-ink">Linking {NETWORK_NAME[n]} isn’t open yet.</b> {NETWORK_NAME[n]} has to approve the AI Business Hub before it can post for you. Until then, each post has a <b className="text-ink">Post it yourself</b> button: it copies the words, saves the picture and opens {NETWORK_NAME[n]} for you.</p>
                        <p className="mt-1.5">What’s needed: {PLATFORM_NEEDS[n].app}. {PLATFORM_NEEDS[n].time}.</p>
                      </div>
                    )}
                    {a?.linked && (live?.targets?.length || 0) > 1 && (
                      <label className="mt-2 flex items-center gap-2 text-[13px] text-muted">Post to
                        <select className="h-8 rounded-lg border border-line bg-surface px-2 text-[13px] text-ink" value={a.target || ''} onChange={(e) => setTarget(n, e.target.value)}>
                          {live!.targets!.map((t) => <option key={t.id} value={t.id}>{t.name}</option>)}
                        </select>
                      </label>
                    )}
                    {a?.linked && n === 'reddit' && (
                      <label className="mt-2 flex items-center gap-2 text-[13px] text-muted">Group (subreddit)
                        <input className="h-8 w-48 rounded-lg border border-line bg-surface px-2 text-[13px] text-ink" placeholder="e.g. r/sydney" defaultValue={a.target || ''} onBlur={(e) => setTarget(n, e.target.value.replace(/^\/?r\//, '').trim())} />
                      </label>
                    )}
                  </div>
                )
              })}
            </div>
            <div className="border-t border-line pt-3"><CanvaLinkCard business={business} compact /></div>
            <ComingSoon className="mt-3" what="Meta ads (paid ads on Facebook and Instagram)" />
            {notReady.length > 0 && (
              <ShowMore className="mt-3" label="Why can’t I link some accounts yet?">
                <p className="mb-2 text-[13px] text-muted">Each network has to approve the AI Business Hub before it can post for you. Until then, every post has a “Post it yourself” button: it copies the words, saves the picture and opens the site.</p>
                <ul className="space-y-2 text-[13px]">
                  {notReady.map((n) => <li key={n}><b>{NETWORK_NAME[n]}:</b> <span className="text-muted">{PLATFORM_NEEDS[n].app}. {PLATFORM_NEEDS[n].time}. {PLATFORM_NEEDS[n].note}</span></li>)}
                </ul>
              </ShowMore>
            )}
          </section>
          <section className="card p-6">
            <div className="flex items-center gap-3">
              <div className="flex-1">
                <h3 className="text-[15px] font-semibold">Keep posting when the window is closed</h3>
                <p className="text-[13px] text-muted">Scheduled posts only go out while the Hub is running. With this on, closing the window keeps it in the tray until the last post is out.</p>
              </div>
              <Switch label="Keep running in the tray" checked={s.keepRunning} onChange={(v) => s.set({ keepRunning: v })} />
            </div>
          </section>
        </div>
        <div className="space-y-5">
          <section className="card p-6">
            <h3 className="mb-3 text-[16px] font-semibold">Going out next <span className="text-muted">({upcoming.length})</span></h3>
            {upcoming.length ? <div className="space-y-3">{upcoming.slice(0, 3).map((p) => <PostCard key={p.id} p={p} c={c} />)}
              {upcoming.length > 3 && <ShowMore label={`Show ${upcoming.length - 3} more`}><div className="space-y-3">{upcoming.slice(3, 20).map((p) => <PostCard key={p.id} p={p} c={c} />)}</div></ShowMore>}</div>
              : <p className="rounded-xl bg-subtle p-4 text-[13.5px] text-muted">Nothing scheduled. Approve posts on the Posts page and they’ll show here.</p>}
          </section>
          {posted.length > 0 && (
            <section className="card p-6">
              <div className="mb-3 flex items-center gap-2"><h3 className="flex-1 text-[16px] font-semibold">Posted</h3><PinStat id="social.posted" /></div>
              <ShowMore label={`Show ${posted.length} posted`}><div className="space-y-3">{posted.slice(0, 15).map((p) => <PostCard key={p.id} p={p} c={c} actions={false} />)}</div></ShowMore>
            </section>
          )}
        </div>
      </div>
    </div>
  )
}

