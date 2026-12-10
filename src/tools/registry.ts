import { BarChart3, Briefcase, FileText, GraduationCap, Hammer, Handshake, Inbox, Megaphone, PhoneCall, UserPlus, Users } from 'lucide-react'
import type { ToolDef } from './types'
import { support } from './support'
import { bookkeeping } from './bookkeeping'

const soon = (t: Omit<ToolDef, 'status' | 'pages'>): ToolDef => ({ ...t, status: 'coming-soon', pages: [] })

export const TOOLS: ToolDef[] = [
  support,
  bookkeeping,
  soon({ id: 'marketing', name: 'Marketing AI', tagline: 'Posts, ads and photos of your work', icon: Megaphone, price: 59, description: 'Turns your finished jobs into social posts, Google reviews requests and simple ads, written the way you talk.', features: ['Before & after posts from job photos', 'Asks happy clients for Google reviews', 'Monthly content calendar'] }),
  soon({ id: 'sales', name: 'Sales AI', tagline: 'Follows up every lead so none go cold', icon: Handshake, price: 59, description: 'Keeps track of every quote you send and follows up at the right time, so you win more jobs without chasing.', features: ['Lead pipeline', 'Automatic quote follow-ups', 'Win/loss insights'] }),
  soon({ id: 'paperwork', name: 'Paperwork AI', tagline: 'Quotes, contracts and variations', icon: FileText, price: 49, description: 'Drafts quotes, HIA-style contracts, variations and site forms using your prices and terms.', features: ['Quotes from a quick description', 'Variation forms', 'Keeps everything filed by job'] }),
  soon({ id: 'hiring', name: 'Hiring AI', tagline: 'Find and onboard tradies faster', icon: UserPlus, price: 39, description: 'Writes job ads, sorts applicants and sends new starters everything they need on day one.', features: ['Job ads in minutes', 'Applicant shortlists', 'New-starter checklists'] }),
  soon({ id: 'inbox', name: 'Inbox AI', tagline: 'Sorts and drafts your emails', icon: Inbox, price: 39, description: 'Sorts your inbox into what matters, and drafts replies to suppliers, clients and council for you to send.', features: ['Priority inbox', 'Draft replies', 'Pulls invoices into Bookkeeping'] }),
  soon({ id: 'receptionist', name: 'Receptionist AI', tagline: 'Answers your phone when you’re on site', icon: PhoneCall, price: 79, description: 'Picks up calls you miss, takes details, books site visits and texts you a summary.', features: ['24/7 call answering', 'Books site visits', 'Text summaries'] }),
  soon({ id: 'staff', name: 'Staff AI', tagline: 'Rosters, timesheets and leave', icon: Users, price: 49, description: 'Keeps rosters, timesheets, licences and leave in one place, and reminds people before tickets expire.', features: ['Timesheets', 'Licence & ticket reminders', 'Leave requests'] }),
  soon({ id: 'tutorial', name: 'Tutorial AI', tagline: 'Learn the app, and the business side', icon: GraduationCap, price: 0, description: 'Short, plain-English guides for using the hub and for running the business side of building.', features: ['Step-by-step guides', 'Ask anything', 'Free with any tool'] }),
  soon({ id: 'reporting', name: 'Reporting AI', tagline: 'Weekly summary of how you’re tracking', icon: BarChart3, price: 39, description: 'A plain-English report every Monday: cash, jobs, leads and anything that needs your attention.', features: ['Weekly report', 'Job profitability', 'Cash-flow outlook'] }),
  soon({ id: 'project', name: 'Project AI', tagline: 'Schedules, trades and site diaries', icon: Hammer, price: 69, description: 'Builds job schedules, books trades in order and keeps a site diary from quick voice notes.', features: ['Job schedules', 'Trade bookings', 'Voice-note site diary'] }),
  soon({ id: 'manager', name: 'Business Manager AI', tagline: 'One AI that sees the whole business', icon: Briefcase, price: 99, description: 'Talks to every other tool and tells you what to focus on this week, like a general manager.', features: ['Weekly priorities', 'Ask about anything in the business', 'Works across all tools'] }),
]

export const getTool = (id: string) => TOOLS.find((t) => t.id === id)
export const HUB_TOOL = { id: 'hub', name: 'AI Business Hub' }
