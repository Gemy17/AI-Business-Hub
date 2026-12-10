import { useState } from 'react'
import { AnimatePresence } from 'framer-motion'
import { Bell, CheckCheck } from 'lucide-react'
import { Page, PageHeader } from './AppShell'
import { NotificationItem } from '@/components/NotificationItem'
import { Button } from '@/components/ui/Button'
import { Empty, Segmented } from '@/components/ui/Controls'
import { toast } from '@/components/ui/Toast'
import { useStore } from '@/lib/store'

export function NotificationsPage() {
  const all = useStore((s) => s.notifications)
  const markAllRead = useStore((s) => s.markAllRead)
  const [filter, setFilter] = useState<'all' | 'unread'>('all')
  const list = filter === 'unread' ? all.filter((n) => !n.read) : all
  const unread = all.filter((n) => !n.read).length

  return (
    <Page>
      <PageHeader
        title="Notifications"
        sub="Everything your tools need from you, in one place."
        action={<Button variant="secondary" size="sm" disabled={!unread} onClick={() => { markAllRead(); toast.success('All marked as read') }}><CheckCheck className="h-4 w-4" /> Mark all read</Button>}
      />
      <div className="mb-4">
        <Segmented id="nf" value={filter} onChange={setFilter} options={[{ value: 'all', label: 'All' }, { value: 'unread', label: `Unread${unread ? ` (${unread})` : ''}` }]} />
      </div>
      <div className="card overflow-hidden">
        {list.length ? (
          <ul><AnimatePresence initial={false}>{list.map((n, i) => <NotificationItem key={n.id} n={n} index={i} />)}</AnimatePresence></ul>
        ) : (
          <Empty icon={<Bell className="h-5 w-5" />} title="Nothing new" body="You’ve read everything. Nice." />
        )}
      </div>
    </Page>
  )
}
