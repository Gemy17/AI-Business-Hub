import { BarChart3, Briefcase, Calculator, FileText, GraduationCap, Hammer, Handshake, Inbox, Megaphone, MessageCircle, PhoneCall, UserPlus, Users } from 'lucide-react'
import type { ToolDef } from './types'

const soon = (t: Omit<ToolDef, 'status' | 'pages'>): ToolDef => ({ ...t, status: 'coming-soon', pages: [] })

// Every planned tool. None are built yet, so none can be opened.
export const TOOLS: ToolDef[] = [
  soon({ id: 'support', next: true, name: 'Support AI', tagline: 'Answers customers on your website, day and night', icon: MessageCircle, description: 'A chat on your website that knows your business. It answers questions straight away, takes down new leads with their job details, and only asks you when it really needs to.' }),
  soon({ id: 'bookkeeping', next: true, name: 'Bookkeeping AI', tagline: 'Invoices, payroll and BAS, kept up to date', icon: Calculator, description: 'Keeps your books up to date as you go: sorts transactions, chases overdue invoices, keeps staff details ready for pay, and tells you what to put aside for tax. Works with Xero and MYOB.' }),
  soon({ id: 'marketing', name: 'Marketing AI', tagline: 'Posts, reviews and ads from your finished jobs', icon: Megaphone, description: 'Turns finished jobs into social posts, asks happy clients for Google reviews, and writes simple ads in the way you talk.' }),
  soon({ id: 'sales', name: 'Sales AI', tagline: 'Follows up every lead so none go cold', icon: Handshake, description: 'Tracks every quote you send and follows up at the right time, so you win more jobs without chasing.' }),
  soon({ id: 'paperwork', name: 'Paperwork AI', tagline: 'Quotes, contracts and variations', icon: FileText, description: 'Drafts quotes, contracts, variations and site forms using your prices and terms.' }),
  soon({ id: 'hiring', name: 'Hiring AI', tagline: 'Find and onboard tradies faster', icon: UserPlus, description: 'Writes job ads, sorts applicants and sends new starters everything they need on day one.' }),
  soon({ id: 'inbox', name: 'Inbox AI', tagline: 'Sorts your email and drafts replies', icon: Inbox, description: 'Sorts your inbox into what matters and drafts replies to suppliers, clients and council for you to check and send.' }),
  soon({ id: 'receptionist', name: 'Receptionist AI', tagline: 'Answers your phone when you’re on site', icon: PhoneCall, description: 'Picks up calls you miss, takes details, books site visits and texts you a summary.' }),
  soon({ id: 'staff', name: 'Staff AI', tagline: 'Rosters, timesheets, tickets and leave', icon: Users, description: 'Keeps rosters, timesheets, licences and leave in one place, and reminds people before tickets expire.' }),
  soon({ id: 'project', name: 'Project AI', tagline: 'Schedules, trades and site diaries', icon: Hammer, description: 'Builds job schedules, books trades in order and keeps a site diary from quick voice notes.' }),
  soon({ id: 'reporting', name: 'Reporting AI', tagline: 'A plain-English summary every Monday', icon: BarChart3, description: 'A weekly report on cash, jobs and leads, and anything that needs your attention.' }),
  soon({ id: 'tutorial', name: 'Tutorial AI', tagline: 'Learn the app and the business side', icon: GraduationCap, description: 'Short, plain-English guides for using the hub and running the business side of building.' }),
  soon({ id: 'manager', name: 'Business Manager AI', tagline: 'One AI that sees the whole business', icon: Briefcase, description: 'Works across every other tool and tells you what to focus on this week, like a general manager.' }),
]

export const getTool = (id: string) => TOOLS.find((t) => t.id === id)
export const HUB_TOOL = { id: 'hub', name: 'AI Business Hub' }
