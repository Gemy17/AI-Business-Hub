import { Home, Inbox, LayoutDashboard, Mail, Megaphone, MessagesSquare, Settings, Sparkles, Star, Tag } from 'lucide-react'
import type { ToolDef } from '../types'
import { resetMarketing } from './reset'
import { MarketingDashboard } from './pages/Dashboard'
import { BrainPage } from './pages/Brain'
import { MarketingHome } from './pages/Home'
import { ChatPage } from './pages/Chat'
import { PostsPage } from './pages/Posts'
import { ReviewsHub } from './pages/ReviewsHub'
import { EmailPage } from './pages/Email'
import { OffersPage } from './pages/Offers'
import { LeadsPage } from './pages/Leads'
import { AdsPage } from './pages/Ads'
import { useMkt, type MainId } from './store'
import { MiniToolsPage } from './pages/MiniTools'
import { SocialPage } from './pages/Social'
import { MarketingSettings } from './pages/Settings'
import { withSetup } from './pages/Setup'
import { MarketingPreview } from './Preview'
import { ReadyWidget, WeekWidget } from './widgets'
import { startScheduler } from './social/api'

startScheduler()

const off = (id: MainId) => () => !!useMkt.getState().off[id]
const always = () => true

export const marketingTool: ToolDef = {
  id: 'marketing',
  reset: resetMarketing,
  status: 'available',
  name: 'Marketing AI',
  tagline: 'Finds what brings customers in, and does more of it every week',
  icon: Megaphone,
  description: 'Like having a marketing person. It works out your type of business and gives you a few simple jobs each week: posts with pictures made for you, review requests, emails, offers and following up enquiries. You approve posts (or let it post by itself) to Facebook, Instagram, Google, X, Reddit, YouTube and TikTok.',
  about: {
    highlights: [
      'Knows hundreds of business types and plans for yours',
      'Posts with branded pictures, made for you every week',
      'Chat to build and change posts in your own words',
      'Asks happy customers for Google reviews and helps you reply',
      'Emails and texts to your customers, offers and refer-a-friend',
      'Keeps track of every enquiry and reminds you to follow up',
      'Learns what brings you customers and does more of it',
      'Uses no AI credits',
    ],
    preview: MarketingPreview,
  },
  // 6 main tools (each can be switched off in Settings) + Home. The 13 built-in parts live inside these pages.
  pages: [
    { slug: '', title: 'Home', icon: Home, component: withSetup(MarketingHome), wide: true },
    { slug: 'chat', title: 'Chat', icon: MessagesSquare, component: withSetup(ChatPage), wide: true, hidden: off('posts') },
    { slug: 'dashboard', title: 'Dashboard', icon: LayoutDashboard, component: withSetup(MarketingDashboard), wide: true },
    { slug: 'approve', title: 'Posts', icon: Megaphone, component: withSetup(PostsPage), wide: true, hidden: off('posts') },
    { slug: 'reviews', title: 'Reviews', icon: Star, component: withSetup(ReviewsHub), wide: true, hidden: off('reviews') },
    { slug: 'email', title: 'Email & SMS', icon: Mail, component: withSetup(EmailPage), wide: true, hidden: off('email') },
    { slug: 'offers', title: 'Offers', icon: Tag, component: withSetup(OffersPage), wide: true, hidden: off('offers') },
    { slug: 'leads', title: 'Leads', icon: Inbox, component: withSetup(LeadsPage), wide: true, hidden: off('leads') },
    { slug: 'ads', title: 'Ads', icon: Sparkles, component: withSetup(AdsPage), wide: true, hidden: off('ads') },
    // Old links keep working.
    { slug: 'social', title: 'Accounts', icon: Megaphone, component: withSetup(SocialPage), wide: true, hidden: always },
    { slug: 'brain', title: 'Brain', icon: Megaphone, component: withSetup(BrainPage), wide: true, hidden: always },
    { slug: 'tools', title: 'Built-in', icon: Megaphone, component: withSetup(MiniToolsPage), wide: true, hidden: always },
    { slug: 'settings', title: 'Settings', icon: Settings, component: MarketingSettings },
  ],
  subscribe: (cb) => useMkt.subscribe((st, prev) => { if (st.off !== prev.off) cb() }),

  widgets: [
    { id: 'ready', title: 'Ready to approve', component: ReadyWidget },
    { id: 'week', title: 'Posts this week', component: WeekWidget },
  ],
}
