import { useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { AnimatePresence, motion } from 'framer-motion'
import { Check, CheckCheck, ExternalLink, MessagesSquare, Pencil, RotateCcw, Send, Trash2, Video } from 'lucide-react'
import { Button } from '@/components/ui/Button'
import { Empty } from '@/components/ui/Controls'
import { toast } from '@/components/ui/Toast'
import { cn } from '@/lib/cn'
import { formatFor, LIMITS, useCtx, type Ctx } from '../brain'
import { checkPost } from '../managers'
import { NETWORKS, NETWORK_NAME, useMkt, type Network, type Post } from '../store'
import { mkt, postYourself, publish, videoElsewhere } from '../social/api'
import { Chip, DesignImage, ManagerNotes, ShowMore, fmtWhen } from '../ui'

const toLocal = (iso: string) => { const d = new Date(iso); d.setMinutes(d.getMinutes() - d.getTimezoneOffset()); return d.toISOString().slice(0, 16) }

/** One post: picture, words, where and when, the manager's notes, and Approve. */
export function PostCard({ p, c, actions = true }: { p: Post; c: Ctx; actions?: boolean }) {
  const nav = useNavigate()
  const s = useMkt()
  const [editing, setEditing] = useState(false)
  const [text, setText] = useState(p.text)
  const design = s.designs.find((d) => d.id === p.designId)
  const save = (patch: Partial<Post>) => { const next = checkPost({ ...p, ...patch }, c, s.posts); s.updatePost(p.id, next); return next }
  const toggleNet = (n: Network) => { const nets = p.networks.includes(n) ? p.networks.filter((x) => x !== n) : [...p.networks, n]; if (nets.length) save({ networks: nets }) }
  const approve = () => { s.updatePost(p.id, { status: 'approved' }); toast.success(Object.values(s.accounts).some((a) => a?.linked) ? `Approved. It goes out ${fmtWhen(p.when)}.` : 'Approved. Link your accounts (Posts → Accounts) so it posts by itself.') }
  const pickVideo = async () => { const r = await mkt?.pickVideo(); if (r?.ok && r.result) { save({ video: r.result.path }); toast.success(`Added ${r.result.name}`) } else if (r && !r.ok) toast.error(r.error) }
  const unlinked = p.networks.filter((n) => !s.accounts[n]?.linked && !p.results?.some((r) => r.network === n && r.ok))

  return (
    <motion.div layout initial={{ opacity: 0, y: 6 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, height: 0 }} className="card flex gap-5 p-5">
      <div className="w-[170px] shrink-0">
        <button onClick={() => nav(`/tools/marketing/approve?tab=pictures&${design ? `edit=${design.id}` : `post=${p.id}`}`)} className="group relative block w-full" title={design ? 'Change picture' : 'Add picture'}>
          <DesignImage d={design} className="aspect-square w-full" scale={0.3} />
          <span className="absolute inset-x-2 bottom-2 rounded-lg bg-black/60 py-1 text-center text-[12px] font-medium text-white opacity-0 transition group-hover:opacity-100">{design ? 'Change picture' : 'Add picture'}</span>
        </button>
      </div>
      <div className="min-w-0 flex-1">
        <div className="flex flex-wrap items-center gap-2">
          <span className="text-[13.5px] font-semibold">{fmtWhen(p.when)}</span>
          {p.event && <Chip tone="accent">{p.event}</Chip>}
          {p.status !== 'waiting' && <Chip tone={p.status === 'posted' ? 'good' : p.status === 'failed' ? 'warn' : 'neutral'}>{{ approved: 'Approved', posted: 'Posted', failed: 'Didn’t go out', draft: 'Draft', skipped: 'Skipped', waiting: '' }[p.status]}</Chip>}
          {p.check?.verdict === 'unsure' && <Chip tone="warn">Have a look</Chip>}
        </div>
        {editing ? (
          <div className="mt-2">
            <textarea value={text} onChange={(e) => setText(e.target.value)} rows={4} className="w-full rounded-xl border border-line bg-surface p-3 text-[14.5px] leading-relaxed outline-none focus:border-ink/40" />
            <div className="mt-2 flex gap-2"><Button size="sm" variant="accent" onClick={() => { save({ text, edits: {} }); setEditing(false); toast.success('Saved') }}>Save</Button><Button size="sm" variant="ghost" onClick={() => { setText(p.text); setEditing(false) }}>Cancel</Button></div>
          </div>
        ) : <p className="mt-2 whitespace-pre-wrap text-[15px] leading-relaxed">{p.text}</p>}
        <p className="mt-2 text-[12.5px] text-muted">Goes to {p.networks.map((n) => NETWORK_NAME[n].replace(' (Twitter)', '')).join(', ')}</p>
        {p.check?.verdict === 'unsure' && <ManagerNotes check={p.check} />}
        {!!p.results?.length && (
          <div className="mt-2 space-y-1 text-[12.5px]">
            {p.results.map((r) => <p key={r.network} className={r.ok ? 'text-good' : 'text-bad'}>{NETWORK_NAME[r.network]}: {r.ok ? (r.manual ? 'you posted it yourself' : 'posted') : r.error}{r.url && <a href={r.url} target="_blank" rel="noreferrer" className="ml-1 inline-flex items-center gap-0.5 underline">open<ExternalLink className="h-3 w-3" /></a>}</p>)}
          </div>
        )}
        {actions && (
          <div className="mt-3 flex flex-wrap gap-2">
            {p.status === 'waiting' && <Button variant="accent" onClick={approve}><Check className="h-4 w-4" />Approve</Button>}
            {(p.status === 'approved' || p.status === 'failed') && p.networks.some((n) => s.accounts[n]?.linked) && <Button variant="accent" onClick={async () => { const r = await publish(p); if (!r.length && await videoElsewhere(p)) return toast.error('That video is on another computer. Press Change video to pick it here.'); toast(r.length ? (r.every((x) => x.ok) ? 'Posted' : 'Some didn’t go out. See below.') : 'Nothing to post to a linked account') }}><Send className="h-4 w-4" />Post now</Button>}
            {!editing && p.status !== 'posted' && <Button variant="secondary" onClick={() => setEditing(true)}><Pencil className="h-4 w-4" />Edit</Button>}
            {!editing && p.status !== 'posted' && <Button variant="ghost" onClick={() => nav(`/tools/marketing/chat?post=${p.id}`)}><MessagesSquare className="h-4 w-4" />Edit in chat</Button>}
            {p.status === 'approved' && <Button variant="ghost" onClick={() => s.updatePost(p.id, { status: 'waiting' })}><RotateCcw className="h-4 w-4" />Un-approve</Button>}
            {p.status !== 'posted' && <Button variant="ghost" onClick={() => { s.updatePost(p.id, { status: 'skipped' }); toast('Skipped') }}><Trash2 className="h-4 w-4" />Skip</Button>}
          </div>
        )}
        <ShowMore label="More options" className="mt-1">
          <p className="label mb-1.5">Where it goes</p>
          <div className="flex flex-wrap gap-1.5">
            {NETWORKS.map((n) => (
              <button key={n} onClick={() => toggleNet(n)} className={cn('rounded-full px-2.5 py-1 text-[12px] font-medium ring-1 ring-inset transition-colors', p.networks.includes(n) ? 'bg-ink text-bg ring-ink' : 'text-muted ring-line hover:bg-subtle')}>{NETWORK_NAME[n]}</button>
            ))}
          </div>
          <label className="mt-3 flex items-center gap-2 text-[13px]"><span className="label">When</span><input type="datetime-local" defaultValue={toLocal(p.when)} onBlur={(e) => e.target.value && save({ when: new Date(e.target.value).toISOString() })} className="h-9 rounded-lg border border-line bg-surface px-2 text-[13px]" /></label>
          {p.networks.some((n) => n === 'youtube' || n === 'tiktok') && <Button className="mt-2" size="sm" variant="secondary" onClick={pickVideo}><Video className="h-3.5 w-3.5" />{p.video ? 'Change video' : 'Add a video'}</Button>}
          {unlinked.length > 0 && p.status !== 'posted' && <p className="mt-3 text-[12.5px] text-muted">Not linked yet: {unlinked.map((n) => NETWORK_NAME[n]).join(', ')}. You can post it yourself below.</p>}
          <div className="mt-2 grid grid-cols-2 gap-3">
            {p.networks.map((n) => {
              const f = formatFor(n, p, c)
              return (
                <div key={n} className="rounded-xl bg-subtle p-3">
                  <p className="mb-1 flex items-center justify-between text-[12px] font-semibold text-muted">{NETWORK_NAME[n]}<span className={f.text.length > LIMITS[n] ? 'text-bad' : ''}>{f.text.length}/{LIMITS[n].toLocaleString()}</span></p>
                  {f.title && <p className="mb-1 text-[13px] font-semibold">{f.title}</p>}
                  <textarea defaultValue={f.text} rows={3} onBlur={(e) => { if (e.target.value !== f.text) { s.updatePost(p.id, { edits: { ...(p.edits || {}), [n]: e.target.value } }); toast.success(`Saved the ${NETWORK_NAME[n]} version`) } }} className="w-full resize-y rounded-lg border border-line bg-surface p-2 text-[13px] leading-relaxed outline-none" />
                  <Button size="sm" variant="ghost" onClick={() => postYourself(p, n)}><ExternalLink className="h-3.5 w-3.5" />Post it yourself</Button>
                </div>
              )
            })}
          </div>
          {p.check && p.check.verdict !== 'unsure' && <ManagerNotes check={p.check} compact />}
        </ShowMore>
      </div>
    </motion.div>
  )
}

export function ApprovePage() {
  const c = useCtx()
  const s = useMkt()
  const waiting = s.posts.filter((p) => p.status === 'waiting').sort((a, b) => a.when.localeCompare(b.when))
  const passed = waiting.filter((p) => !p.check || p.check.verdict !== 'unsure')
  const failed = s.posts.filter((p) => p.status === 'failed')
  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center gap-3">
        <div className="flex-1">
          <h2 className="text-[20px] font-semibold tracking-tight">Ready to approve{waiting.length ? ` (${waiting.length})` : ''}</h2>
          <p className="text-[14px] text-muted">Nothing goes out until you say yes.</p>
        </div>
        {passed.length > 1 && <Button variant="accent" onClick={() => { passed.forEach((p) => s.updatePost(p.id, { status: 'approved' })); toast.success(`Approved ${passed.length} posts`) }}><CheckCheck className="h-4 w-4" />Approve all {passed.length}</Button>}
      </div>
      {failed.length > 0 && <div className="space-y-3"><p className="text-[13px] font-semibold text-bad">Didn’t go out</p>{failed.map((p) => <PostCard key={p.id} p={p} c={c} />)}</div>}
      <AnimatePresence initial={false}>
        {waiting.map((p) => <PostCard key={p.id} p={p} c={c} />)}
      </AnimatePresence>
      {!waiting.length && !failed.length && <div className="card"><Empty icon={<CheckCheck className="h-6 w-6" />} title="All caught up" body="New posts show up here every Monday, or when you make one." /></div>}
    </div>
  )
}
