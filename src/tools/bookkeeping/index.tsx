import { useEffect, useMemo, useState } from 'react'
import { useSearchParams } from 'react-router-dom'
import { motion } from 'framer-motion'
import { ArrowDownLeft, ArrowUpRight, Calculator, FileBarChart, LayoutGrid, Receipt, Users, Wallet, Check, ChevronRight } from 'lucide-react'
import type { ToolDef } from '../types'
import { BarChart, PreviewBanner, Row, Section, Stat } from '@/components/Bits'
import { Avatar, Badge, Empty, Switch } from '@/components/ui/Controls'
import { Button } from '@/components/ui/Button'
import { Input } from '@/components/ui/Input'
import { Sheet } from '@/components/ui/Sheet'
import { toast } from '@/components/ui/Toast'
import { useStore } from '@/lib/store'
import { cn, money } from '@/lib/cn'
import type { Employee } from '@/lib/types'

export const missingFor = (e: Employee) => {
  const m: string[] = []
  if (!e.email) m.push('Email')
  if (!e.tfnProvided) m.push('Tax file number')
  if (!e.superFund) m.push('Super fund')
  if (!e.bankProvided) m.push('Bank details')
  return m
}

const invoices = [
  { id: 'INV-1042', client: 'Henderson renovation', amount: 8650, due: 'Overdue 21 days', status: 'overdue' },
  { id: 'INV-1047', client: 'Patel extension, stage 2', amount: 6200, due: 'Overdue 9 days', status: 'overdue' },
  { id: 'INV-1049', client: 'Nguyen granny flat', amount: 3600, due: 'Overdue 3 days', status: 'overdue' },
  { id: 'INV-1051', client: 'Wilson new home, frame stage', amount: 42800, due: 'Due in 6 days', status: 'due' },
  { id: 'INV-1038', client: 'Morgan bathroom reno', amount: 14250, due: 'Paid 2 Dec', status: 'paid' },
]

const transactions = [
  { name: 'Bunnings Trade', cat: 'Materials', amount: -2384.5, date: 'Today' },
  { name: 'Wilson, deposit', cat: 'Income', amount: 21400, date: 'Today' },
  { name: 'Hire Co. scaffolding', cat: 'Equipment hire', amount: -1180, date: 'Yesterday' },
  { name: 'Shell Coles Express', cat: 'Fuel', amount: -142.3, date: 'Yesterday' },
  { name: 'Morgan bathroom reno', cat: 'Income', amount: 14250, date: '2 Dec' },
  { name: 'Sparky Bros Electrical', cat: 'Subcontractors', amount: -6800, date: '1 Dec' },
]

function Overview() {
  const finances = useStore((s) => s.finances)
  const last = finances.at(-1)
  return (
    <>
      <PreviewBanner text="Bookkeeping AI is next on the list. Figures are sample data until you connect your accounts." />
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <Stat label="Money in (this month)" value={money(last?.revenue ?? 0)} trend={5.4} sub="vs last month" />
        <Stat label="Money out (this month)" value={money(last?.expenses ?? 0)} sub="materials, wages, subbies" delay={0.05} />
        <Stat label="You’re owed" value={money(18450)} sub="3 overdue invoices" delay={0.1} />
        <Stat label="GST to put aside" value={money(26700)} sub="next BAS 28 Jan" delay={0.15} />
      </div>
      <Section title="Money in, last 12 months" className="mt-5">
        <div className="p-5"><BarChart data={finances.map((f) => ({ label: new Date(f.month + '-01').toLocaleDateString('en-AU', { month: 'narrow' }), value: f.revenue }))} format={(n) => money(n, true)} /></div>
      </Section>
    </>
  )
}

function Invoices() {
  return (
    <>
      <PreviewBanner text="Invoices will sync from Xero or MYOB, or you can create them here." />
      <Section title="Invoices">
        {invoices.map((i) => (
          <Row key={i.id}>
            <span className="grid h-9 w-9 place-items-center rounded-xl bg-subtle ring-1 ring-line"><Receipt className="h-4 w-4 text-muted" /></span>
            <div className="min-w-0 flex-1"><p className="truncate text-[14px] font-medium">{i.client}</p><p className="text-[12.5px] text-muted">{i.id} · {i.due}</p></div>
            <Badge tone={i.status === 'overdue' ? 'bad' : i.status === 'paid' ? 'good' : 'neutral'}>{i.status === 'overdue' ? 'Overdue' : i.status === 'paid' ? 'Paid' : 'Due'}</Badge>
            <span className="w-24 text-right text-[14px] font-semibold tabular-nums">{money(i.amount)}</span>
          </Row>
        ))}
      </Section>
    </>
  )
}

function Transactions() {
  return (
    <>
      <PreviewBanner text="Bank transactions will come in automatically and be sorted for you." />
      <Section title="Recent transactions">
        {transactions.map((t, i) => (
          <Row key={i}>
            <span className={cn('grid h-9 w-9 place-items-center rounded-xl ring-1 ring-line', t.amount > 0 ? 'bg-good/10 text-good' : 'bg-subtle text-muted')}>
              {t.amount > 0 ? <ArrowDownLeft className="h-4 w-4" /> : <ArrowUpRight className="h-4 w-4" />}
            </span>
            <div className="min-w-0 flex-1"><p className="truncate text-[14px] font-medium">{t.name}</p><p className="text-[12.5px] text-muted">{t.cat} · {t.date}</p></div>
            <span className={cn('text-[14px] font-semibold tabular-nums', t.amount > 0 && 'text-good')}>{t.amount > 0 ? '+' : ''}{money(t.amount)}</span>
          </Row>
        ))}
      </Section>
    </>
  )
}

function Staff() {
  const employees = useStore((s) => s.employees)
  const [params, setParams] = useSearchParams()
  const focus = params.get('focus')
  const [editing, setEditing] = useState<Employee | null>(null)

  useEffect(() => {
    if (focus) {
      const e = employees.find((x) => x.id === focus)
      if (e && missingFor(e).length) setTimeout(() => setEditing(e), 450)
    }
    // only on arrival
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [focus])

  return (
    <>
      <PreviewBanner text="Your team is shared across every tool. Bookkeeping uses it for pay; Support AI and others can see who does what." />
      <Section title={`Team (${employees.length})`}>
        {employees.map((e) => {
          const missing = missingFor(e)
          return (
            <motion.div
              key={e.id}
              animate={focus === e.id && missing.length ? { backgroundColor: ['rgb(var(--accent) / 0)', 'rgb(var(--accent) / 0.08)', 'rgb(var(--accent) / 0)'] } : {}}
              transition={{ duration: 1.6, repeat: 1 }}
            >
              <Row onClick={() => setEditing(e)}>
                <Avatar name={e.name} size={36} className="!rounded-full" />
                <div className="min-w-0 flex-1">
                  <p className="text-[14px] font-medium">{e.name}</p>
                  <p className="truncate text-[12.5px] text-muted">{e.role}</p>
                </div>
                {missing.length ? <Badge tone="accent">{missing.length} details missing</Badge> : <Badge tone="good"><Check className="h-3 w-3" /> Ready for pay</Badge>}
                <ChevronRight className="h-4 w-4 text-faint" />
              </Row>
            </motion.div>
          )
        })}
      </Section>
      <EmployeeSheet employee={editing} onClose={() => { setEditing(null); if (focus) setParams({}, { replace: true }) }} />
    </>
  )
}

function EmployeeSheet({ employee, onClose }: { employee: Employee | null; onClose: () => void }) {
  const update = useStore((s) => s.updateEmployee)
  const [draft, setDraft] = useState<Employee | null>(employee)
  useEffect(() => setDraft(employee), [employee])
  const missing = useMemo(() => (draft ? missingFor(draft) : []), [draft])

  const save = () => {
    if (!draft) return
    const wasMissing = employee ? missingFor(employee).length : 0
    update(draft.id, draft)
    const st = useStore.getState()
    if (wasMissing && !missingFor(draft).length) {
      // Clear the matching dashboard notification and post a new one.
      st.notifications.filter((n) => n.link?.includes(`focus=${draft.id}`)).forEach((n) => st.markRead(n.id))
      st.notify({ toolId: 'bookkeeping', title: `${draft.name.split(' ')[0]} is ready to be paid`, body: 'All payroll details are in. They’ll be included in the next pay run.', kind: 'success', link: '/tools/bookkeeping/staff' })
      toast.success(`${draft.name.split(' ')[0]}’s details are complete`)
    } else toast.success('Saved')
    onClose()
  }

  return (
    <Sheet open={!!employee} onClose={onClose} title="Employee details">
      {draft && (
        <div>
          <div className="flex items-center gap-3">
            <Avatar name={draft.name} size={44} className="!rounded-full" />
            <div><p className="text-[17px] font-semibold tracking-tightish">{draft.name}</p><p className="text-[13px] text-muted">{draft.role}</p></div>
          </div>
          {missing.length > 0 && (
            <p className="mt-4 rounded-xl bg-accent/[0.07] px-3.5 py-2.5 text-[13px] text-ink ring-1 ring-inset ring-accent/20">Still needed for pay: <span className="font-medium">{missing.join(', ')}</span></p>
          )}
          <div className="mt-5 space-y-4">
            <Input label="Email" type="email" placeholder="name@email.com" value={draft.email ?? ''} onChange={(e) => setDraft({ ...draft, email: e.target.value })} />
            <Input label="Super fund" placeholder="e.g. Cbus" value={draft.superFund ?? ''} onChange={(e) => setDraft({ ...draft, superFund: e.target.value })} />
            <div className="flex items-center justify-between rounded-xl border border-line px-4 py-3">
              <div><p className="text-[14px] font-medium">Tax file number received</p><p className="text-[12.5px] text-muted">From their TFN declaration</p></div>
              <Switch checked={!!draft.tfnProvided} onChange={(v) => setDraft({ ...draft, tfnProvided: v })} label="TFN received" />
            </div>
            <div className="flex items-center justify-between rounded-xl border border-line px-4 py-3">
              <div><p className="text-[14px] font-medium">Bank details received</p><p className="text-[12.5px] text-muted">BSB and account number</p></div>
              <Switch checked={!!draft.bankProvided} onChange={(v) => setDraft({ ...draft, bankProvided: v })} label="Bank details received" />
            </div>
          </div>
          <div className="mt-6 flex gap-2">
            <Button variant="secondary" full onClick={onClose}>Cancel</Button>
            <Button full onClick={save}>Save</Button>
          </div>
        </div>
      )}
    </Sheet>
  )
}

function Reports() {
  return (
    <>
      <PreviewBanner text="Profit & loss, BAS and job costing reports will be generated here." />
      <div className="card"><Empty icon={<FileBarChart className="h-5 w-5" />} title="Reports are coming" body="Once your accounts are connected, Bookkeeping AI will prepare your P&L, BAS and job costing reports in plain English." /></div>
    </>
  )
}

export const bookkeeping: ToolDef = {
  id: 'bookkeeping',
  name: 'Bookkeeping AI',
  tagline: 'Invoices, payroll and BAS, sorted',
  description: 'Keeps your books up to date as you go. It sorts transactions, chases overdue invoices, keeps staff details ready for pay, and tells you what to put aside for tax.',
  icon: Calculator,
  status: 'early-access',
  price: 79,
  features: ['Works with Xero and MYOB', 'Chases overdue invoices for you', 'Keeps payroll details complete', 'Tells you what to set aside for GST'],
  pages: [
    { slug: '', title: 'Overview', icon: LayoutGrid, component: Overview },
    { slug: 'invoices', title: 'Invoices', icon: Receipt, component: Invoices },
    { slug: 'transactions', title: 'Transactions', icon: Wallet, component: Transactions },
    { slug: 'staff', title: 'Staff', icon: Users, component: Staff },
    { slug: 'reports', title: 'Reports', icon: FileBarChart, component: Reports },
  ],
}
