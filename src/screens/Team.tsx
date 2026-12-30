import { useCallback, useEffect, useState } from 'react'
import { AnimatePresence, motion } from 'framer-motion'
import { Check, Copy, LogOut, UserPlus, UsersRound, X } from 'lucide-react'
import { Page, PageHeader } from './AppShell'
import { Section, Row } from '@/components/Bits'
import { Button } from '@/components/ui/Button'
import { Avatar, Badge } from '@/components/ui/Controls'
import { Input } from '@/components/ui/Input'
import { Sheet } from '@/components/ui/Sheet'
import { toast } from '@/components/ui/Toast'
import { goOnline } from '@/lib/account'
import { useStore } from '@/lib/store'
import { leftTeam, syncNow, teamApi, useSyncState } from '@/lib/sync'

interface Member { id: string; name: string; email: string; role: 'owner' | 'member'; joined_at: string; seen_at: string }
interface Invite { code: string; expires_at: string }
interface TeamList { role: 'owner' | 'member'; members: Member[]; invites: Invite[] }

const pretty = (code: string) => `${code.slice(0, 4)}-${code.slice(4)}`
const day = (d: string) => new Date(d).toLocaleDateString('en-AU', { day: 'numeric', month: 'long' })
const active = (d: string) => (Date.now() - new Date(d).getTime() < 3 * 60_000 ? 'Active now' : `Last here ${day(d)}`)

export function TeamPage() {
  const online = useStore((s) => !!s.account?.token)
  return online ? <Team /> : <Page><PageHeader title="Team" /><TurnOn /></Page>
}

function Team() {
  const me = useStore((s) => s.account!.user)
  const business = useStore((s) => s.business!.name)
  const teamId = useStore((s) => s.account?.team?.businessId)
  const syncError = useSyncState((s) => s.error)
  const [data, setData] = useState<TeamList>()
  const [error, setError] = useState('')
  const [invite, setInvite] = useState<Invite>()
  const [busy, setBusy] = useState('')
  const [sure, setSure] = useState<Member | 'leave'>()

  const load = useCallback(async () => {
    try { setData(await teamApi<TeamList>('team.list')); setError('') } catch (e) { setError((e as Error).message) }
  }, [])
  useEffect(() => { if (!teamId) return; load(); const t = setInterval(load, 10_000); return () => clearInterval(t) }, [load, teamId])
  // The code was used: whoever has it is in.
  useEffect(() => {
    if (invite && data && !data.invites.some((i) => i.code === invite.code) && data.members.length > 1) { setInvite(undefined); toast.success('They’ve joined your team') }
  }, [data]) // eslint-disable-line react-hooks/exhaustive-deps

  const run = async (name: string, fn: () => Promise<unknown>) => {
    setBusy(name)
    try { await fn() } catch (e) { toast.error((e as Error).message) } finally { setBusy('') }
  }
  const newInvite = () => run('invite', async () => {
    // Everything is saved online first, so the new person sees it all straight away.
    if (!(await syncNow())) throw new Error('Your business is still being saved online. Try again in a moment.')
    const inv = await teamApi<Invite>('team.invite')
    setData((d) => d && { ...d, invites: [inv, ...d.invites] })
    setInvite(inv)
  })
  const copy = (code: string) => navigator.clipboard.writeText(pretty(code)).then(() => toast.success('Code copied'), () => toast.error('Couldn’t copy it. Type it out instead.'))
  const owner = data?.role === 'owner'

  return (
    <Page>
      <PageHeader title="Team" sub={`Everyone here sees and edits the same ${business} Hub.`} action={owner && <Button size="lg" variant="accent" loading={busy === 'invite'} onClick={newInvite}><UserPlus className="h-4 w-4" /> Invite</Button>} />
      <div className="space-y-5">
        {(error || syncError) && <p className="rounded-xl bg-bad/10 px-4 py-3 text-[14px] text-bad">{error || syncError}</p>}
        <Section title="People" action={data && <span className="text-[13px] text-muted">{data.members.length}</span>}>
          {!data && !error && <Row><span className="text-[14px] text-muted">Loading your team…</span></Row>}
          {data?.members.map((m) => (
            <Row key={m.id}>
              <Avatar name={m.name} size={40} className="!rounded-full" />
              <div className="min-w-0 flex-1">
                <p className="truncate text-[15px] font-semibold">{m.name}{m.id === me.id && <span className="font-normal text-muted"> (you)</span>}</p>
                <p className="truncate text-[13px] text-muted">{m.email} · {active(m.seen_at)}</p>
              </div>
              <Badge tone={m.role === 'owner' ? 'accent' : 'neutral'}>{m.role === 'owner' ? 'Owner' : 'Team member'}</Badge>
              {owner && m.role !== 'owner' && <Button size="sm" variant="danger" onClick={() => setSure(m)}>Remove</Button>}
              {!owner && m.id === me.id && <Button size="sm" variant="secondary" onClick={() => setSure('leave')}><LogOut className="h-3.5 w-3.5" /> Leave</Button>}
            </Row>
          ))}
        </Section>
        {owner && data!.invites.length > 0 && (
          <Section title="Codes waiting to be used">
            {data!.invites.map((i) => (
              <Row key={i.code}>
                <p className="flex-1 font-mono text-[16px] font-semibold tracking-wider">{pretty(i.code)}</p>
                <span className="text-[13px] text-muted">Works until {day(i.expires_at)}</span>
                <Button size="sm" variant="secondary" onClick={() => copy(i.code)}><Copy className="h-3.5 w-3.5" /> Copy</Button>
                <Button size="sm" variant="ghost" aria-label="Cancel this code" onClick={() => run('cancel', async () => { await teamApi('team.cancel', { code: i.code }); setData((d) => d && { ...d, invites: d.invites.filter((x) => x.code !== i.code) }) })}><X className="h-4 w-4" /></Button>
              </Row>
            ))}
          </Section>
        )}
      </div>

      <Sheet open={!!invite} onClose={() => setInvite(undefined)} title="Invite someone">
        <h2 className="text-[20px] font-semibold tracking-tightish">Give them this code</h2>
        <p className="mt-1.5 text-[14.5px] text-muted">On their computer they create an account, click <b className="text-ink">I’m part of a team</b> and type it in.</p>
        {invite && (
          <button onClick={() => copy(invite.code)} className="focus-ring mt-6 flex w-full items-center justify-center gap-3 rounded-2xl bg-subtle py-7 font-mono text-[36px] font-semibold tracking-[0.08em] ring-1 ring-inset ring-line">
            {pretty(invite.code)} <Copy className="h-5 w-5 text-muted" />
          </button>
        )}
        <p className="mt-3 text-center text-[13px] text-muted">Works once, for 7 days.</p>
        <Button full size="lg" className="mt-6" onClick={() => setInvite(undefined)}>Done</Button>
      </Sheet>

      <Sheet open={!!sure} onClose={() => setSure(undefined)} title="Are you sure?">
        <h2 className="text-[18px] font-semibold tracking-tightish">{sure === 'leave' ? 'Leave this team?' : `Remove ${sure?.name}?`}</h2>
        <p className="mt-1.5 text-[14px] text-muted">{sure === 'leave' ? 'You’ll need a new code to come back.' : `They won’t be able to open ${business} any more, and it’s cleared from their computer when their Hub is next online.`}</p>
        <div className="mt-6 flex gap-2">
          <Button variant="secondary" full onClick={() => setSure(undefined)}>Cancel</Button>
          <Button full className="!bg-bad !text-white" loading={busy === 'remove'} onClick={() => run('remove', async () => {
            if (sure === 'leave') { await syncNow(); await teamApi('team.leave'); await leftTeam(`You’ve left ${business}’s team.`); return }
            await teamApi('team.remove', { id: sure!.id })
            await syncNow() // picks up the tools' new private keys
            await load(); setSure(undefined); toast.success(`${(sure as Member).name} was removed`)
          })}>{sure === 'leave' ? 'Leave' : 'Remove'}</Button>
        </div>
      </Sheet>
    </Page>
  )
}

/** For accounts made before they were online: one password, once. */
function TurnOn() {
  const [pw, setPw] = useState('')
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)
  const submit = async (e: React.FormEvent) => {
    e.preventDefault()
    setBusy(true); setError('')
    try { await goOnline(pw); toast.success('Your team is ready') } catch (x) { setError((x as Error).message) } finally { setBusy(false) }
  }
  return (
    <form onSubmit={submit} className="card max-w-lg p-7">
      <span className="grid h-11 w-11 place-items-center rounded-xl bg-accent/10 text-accent"><UsersRound className="h-5 w-5" /></span>
      <h2 className="mt-4 text-[20px] font-semibold tracking-tightish">Share your Hub with your team</h2>
      <p className="mb-5 mt-1.5 text-[14.5px] text-muted">Type your Hub password once. Your business is then saved online, so people you invite see the same Hub.</p>
      <Input label="Your Hub password" type="password" autoComplete="current-password" value={pw} error={error} onChange={(e) => { setPw(e.target.value); setError('') }} />
      <Button type="submit" size="lg" full className="mt-5" loading={busy} disabled={!pw}>Turn on team</Button>
    </form>
  )
}

/** The code screen in "What's your business?". */
export function JoinTeam({ onBack, onJoin }: { onBack: () => void; onJoin: (code: string) => Promise<void> }) {
  const waiting = useStore((s) => s.account?.team)
  const [code, setCode] = useState('')
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)
  const clean = code.toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 8)
  const submit = async () => {
    if (busy || (!waiting && clean.length !== 8)) return
    setBusy(true); setError('')
    try { await onJoin(clean) } catch (e) {
      if ((e as { code?: string }).code === 'NO_TEAM') useStore.setState((s) => ({ account: s.account && { ...s.account, team: undefined } }))
      setError((e as Error).message); setBusy(false)
    }
  }
  // Already let in (for example the internet dropped before it finished loading): just open it.
  useEffect(() => { if (waiting) submit() }, []) // eslint-disable-line react-hooks/exhaustive-deps
  return (
    <motion.form initial={{ opacity: 0, y: 14 }} animate={{ opacity: 1, y: 0 }} onSubmit={(e) => { e.preventDefault(); submit() }} className="m-auto w-full max-w-[420px] px-6">
      <h1 className="text-[32px] font-semibold leading-[1.1] tracking-[-0.025em]">{waiting ? `Opening ${waiting.businessName}` : 'Join your team'}</h1>
      <p className="mb-8 mt-2.5 text-[16px] text-muted">{waiting ? 'Loading everything your team has set up.' : 'Type the code from the business owner. They get it from Team, then Invite.'}</p>
      {!waiting && <Input large autoFocus aria-label="Team code" placeholder="ABCD-EFGH" className="!h-16 text-center font-mono !text-[26px] tracking-[0.1em]" value={clean.length > 4 ? pretty(clean) : clean} onChange={(e) => { setCode(e.target.value); setError('') }} />}
      <AnimatePresence>{error && <motion.p initial={{ opacity: 0 }} animate={{ opacity: 1 }} className="mt-3 text-[14px] text-bad">{error}</motion.p>}</AnimatePresence>
      <Button type="submit" size="lg" full className="mt-6" loading={busy} disabled={!waiting && clean.length !== 8}>{waiting ? 'Try again' : <><Check className="h-4 w-4" /> Join team</>}</Button>
      {!waiting && <Button type="button" variant="ghost" size="lg" full className="mt-2" onClick={onBack}>Back</Button>}
    </motion.form>
  )
}
