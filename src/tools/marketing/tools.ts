import type { LucideIcon } from 'lucide-react'
import { BarChart3, CalendarDays, Clapperboard, FileText, Gift, Image, Inbox, Mail, MapPin, Megaphone, MessageCircle, Palette, Search, Send, Sparkles, Star, Tag, TrendingUp, Brain } from 'lucide-react'
import type { MainId, MiniId } from './store'

/** The 6 main tools: own page, on/off switch, own manager. */
export const MAIN: { id: MainId; name: string; desc: string; icon: LucideIcon; slug: string }[] = [
  { id: 'posts', name: 'Posts', desc: 'Posts with pictures, made for you every week and posted when you say yes.', icon: Megaphone, slug: 'approve' },
  { id: 'reviews', name: 'Reviews', desc: 'Ask happy customers for a Google review, and reply to reviews.', icon: Star, slug: 'reviews' },
  { id: 'email', name: 'Email & SMS', desc: 'Send your customers news, offers and reminders.', icon: Mail, slug: 'email' },
  { id: 'offers', name: 'Offers', desc: 'Make a deal, a refer-a-friend reward and a page for it.', icon: Tag, slug: 'offers' },
  { id: 'leads', name: 'Leads', desc: 'Keep track of everyone who gets in touch, and follow up.', icon: Inbox, slug: 'leads' },
  { id: 'ads', name: 'Ads', desc: 'Ad words ready to use. Making and running ads is coming soon.', icon: Sparkles, slug: 'ads' },
]

/** The 13 built-in parts: no switches, they just work inside the main tools. Each still has its own free manager. */
export const BUILT_IN: { id: MiniId; name: string; where: string; what: string; icon: LucideIcon }[] = [
  { id: 'brain', name: 'Marketing Brain', where: 'Home', what: 'Works out your business and plans this week’s jobs.', icon: Brain },
  { id: 'results', name: 'Results', where: 'Home', what: 'Counts new customers and shows what’s working.', icon: BarChart3 },
  { id: 'trends', name: 'Trends & Competitors', where: 'Home', what: 'What’s coming up, and the businesses you compete with.', icon: TrendingUp },
  { id: 'calendar', name: 'Calendar', where: 'Posts', what: 'Every post on a calendar, with holidays marked.', icon: CalendarDays },
  { id: 'design', name: 'Design Studio', where: 'Posts', what: 'Post pictures in your colours, fonts and logo.', icon: Image },
  { id: 'social', name: 'Social Autopilot', where: 'Posts', what: 'Links your accounts and posts at the right time.', icon: Send },
  { id: 'video', name: 'Video Planner', where: 'Posts', what: 'Simple video ideas with a shot list.', icon: Clapperboard },
  { id: 'comments', name: 'Comment Helper', where: 'Reviews', what: 'Replies ready for comments and messages.', icon: MessageCircle },
  { id: 'referrals', name: 'Referrals', where: 'Offers', what: 'A give-and-get reward when customers send friends.', icon: Gift },
  { id: 'pages', name: 'Page Writer', where: 'Offers', what: 'A simple web page for your offer or service.', icon: FileText },
  { id: 'brand', name: 'Brand Kit', where: 'Everywhere', what: 'Your colours, fonts and voice, used by everything.', icon: Palette },
  { id: 'google', name: 'Google Business', where: 'Tips on Home', what: 'Keeps your Google profile complete and fresh.', icon: MapPin },
  { id: 'seo', name: 'SEO Checker', where: 'Tips on Home', what: 'Checks your website so Google can find you.', icon: Search },
]

/** Bumped when the setup changes, so every business goes through the new one once. */
export const SETUP_VERSION = 3

/** How pinned numbers are grouped on the Marketing dashboard: by the tool the owner sees. */
export const GROUPS: { name: string; icon: LucideIcon; minis: MiniId[] }[] = [
  { name: 'Home', icon: BarChart3, minis: ['brain', 'results', 'goals', 'trends'] },
  { name: 'Posts', icon: Megaphone, minis: ['writer', 'calendar', 'design', 'social', 'video', 'google', 'posts'] },
  { name: 'Reviews', icon: Star, minis: ['reviews', 'comments'] },
  { name: 'Email & SMS', icon: Mail, minis: ['email'] },
  { name: 'Offers', icon: Tag, minis: ['offers', 'referrals', 'pages'] },
  { name: 'Leads', icon: Inbox, minis: ['leads'] },
  { name: 'Brand Kit', icon: Palette, minis: ['brand', 'seo', 'ads'] },
]
export const groupOf = (id: MiniId) => GROUPS.find((g) => g.minis.includes(id)) ?? GROUPS[0]
