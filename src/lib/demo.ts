import type { Employee, MonthFigure, Notification } from './types'

// Realistic sample data so the app looks alive before real data is connected.

const ago = (mins: number) => new Date(Date.now() - mins * 60_000).toISOString()
const id = () => Math.random().toString(36).slice(2, 10)

export const demoEmployees = (): Employee[] => [
  { id: 'e1', name: 'John Carter', role: 'Site supervisor', phone: '0412 555 019', startDate: '2026-11-24' },
  { id: 'e2', name: 'Mia Nguyen', role: 'Carpenter', email: 'mia@example.com', phone: '0423 555 104', startDate: '2024-03-04', tfnProvided: true, superFund: 'Cbus', bankProvided: true },
  { id: 'e3', name: 'Liam O’Brien', role: 'Apprentice carpenter', email: 'liam@example.com', phone: '0431 555 288', startDate: '2025-02-10', tfnProvided: true, superFund: 'Cbus', bankProvided: true },
  { id: 'e4', name: 'Sofia Rossi', role: 'Office manager', email: 'sofia@example.com', phone: '0402 555 731', startDate: '2023-08-21', tfnProvided: true, superFund: 'AustralianSuper', bankProvided: true },
  { id: 'e5', name: 'Jack Wilson', role: 'Labourer', email: 'jack@example.com', phone: '0455 555 612', startDate: '2025-09-01', tfnProvided: true, superFund: 'Cbus', bankProvided: true },
  { id: 'e6', name: 'Ava Thompson', role: 'Project manager', email: 'ava@example.com', phone: '0409 555 340', startDate: '2022-05-16', tfnProvided: true, superFund: 'HESTA', bankProvided: true },
]

export const demoFinances = (): MonthFigure[] => {
  const base = [182, 196, 171, 205, 224, 238, 219, 247, 262, 251, 279, 294]
  const now = new Date()
  return base.map((k, i) => {
    const d = new Date(now.getFullYear(), now.getMonth() - (11 - i), 1)
    const month = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`
    return { month, revenue: k * 1000, expenses: Math.round(k * 1000 * (0.68 + ((i * 7) % 5) / 100)) }
  })
}

export const demoNotifications = (tools: string[], firstName: string): Notification[] => {
  const list: Notification[] = []
  if (tools.includes('bookkeeping')) {
    list.push(
      { id: id(), toolId: 'bookkeeping', title: 'Please add the rest of John’s details', body: 'John Carter started 2 weeks ago. His tax file number, super fund and bank details are still missing, so he can’t be paid yet.', createdAt: ago(12), read: false, link: '/tools/bookkeeping/staff?focus=e1', kind: 'action' },
      { id: id(), toolId: 'bookkeeping', title: '3 invoices are overdue', body: 'You’re owed $18,450 across 3 invoices. The oldest is 21 days late (Henderson renovation).', createdAt: ago(190), read: false, link: '/tools/bookkeeping/invoices', kind: 'action' },
    )
  }
  if (tools.includes('support')) {
    list.push(
      { id: id(), toolId: 'support', title: '4 new enquiries from your website', body: 'Two are asking for quotes on extensions, one on a knockdown rebuild and one on a bathroom reno. All four got an instant reply.', createdAt: ago(45), read: false, link: '/tools/support/conversations', kind: 'info' },
      { id: id(), toolId: 'support', title: 'A customer asked something I couldn’t answer', body: '“Do you handle council approvals for granny flats?” Add the answer once and I’ll remember it for next time.', createdAt: ago(320), read: true, link: '/tools/support/knowledge', kind: 'action' },
    )
  }
  list.push({ id: id(), toolId: 'hub', title: `Welcome aboard, ${firstName}`, body: 'Your business is set up. Add more about how you work in Settings → Business, and every tool will use it.', createdAt: ago(25), read: false, link: '/settings/business', kind: 'success' })
  return list.sort((a, b) => b.createdAt.localeCompare(a.createdAt))
}
