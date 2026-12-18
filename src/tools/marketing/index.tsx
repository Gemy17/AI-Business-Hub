import { Brain, Home, LayoutDashboard, LayoutGrid, Link2, Megaphone, Printer, Settings, Star } from 'lucide-react'
import type { ToolDef } from '../types'
import { resetMarketing } from './reset'
import { MarketingDashboard } from './pages/Dashboard'
import { BrainPage } from './pages/Brain'
import { MarketingHome } from './pages/Home'
import { PostsPage } from './pages/Posts'
import { FlyerPage } from './mini/Flyer'
import { ReviewsPage } from './mini/Reviews'
import { useMkt } from './store'
import { MiniToolsPage } from './pages/MiniTools'
import { SocialPage } from './pages/Social'
import { MarketingSettings } from './pages/Settings'
import { withSetup } from './pages/Setup'
import { MarketingPreview } from './Preview'
import { ReadyWidget, WeekWidget } from './widgets'
import { startScheduler } from './social/api'

startScheduler()

const notPro = () => !useMkt.getState().pro

export const marketingTool: ToolDef = {
  id: 'marketing',
  reset: resetMarketing,
  status: 'available',
  name: 'Marketing AI',
  tagline: 'Finds what brings customers in, and does it every week',
  icon: Megaphone,
  description: 'Like having a marketing person. It reads your website, works out your type of business, and plans every week: posts, pictures, flyers, Google updates and review requests. You approve them (or let it post by itself) to Facebook, Instagram, Google, X, Reddit, YouTube and TikTok.',
  about: {
    highlights: [
      'Knows hundreds of business types and plans for yours',
      'Writes posts and makes branded pictures and flyers',
      'Posts for you, or waits for your OK first',
      'Asks happy customers for Google reviews',
      'Learns what brings you customers and does more of it',
      'Print-ready flyers with a QR code',
      'Uses no AI credits',
    ],
    preview: MarketingPreview,
  },
  // Basic: Home, Posts, Flyers, Reviews, Accounts. "Show all tools" in Settings adds the rest (later the Pro plan).
  pages: [
    { slug: '', title: 'Home', icon: Home, component: withSetup(MarketingHome), wide: true },
    { slug: 'approve', title: 'Posts', icon: Megaphone, component: withSetup(PostsPage), wide: true },
    { slug: 'flyers', title: 'Flyers', icon: Printer, component: withSetup(FlyerPage), wide: true },
    { slug: 'reviews', title: 'Reviews', icon: Star, component: withSetup(ReviewsPage), wide: true },
    { slug: 'social', title: 'Accounts', icon: Link2, component: withSetup(SocialPage), wide: true },
    { slug: 'dashboard', title: 'Dashboard', icon: LayoutDashboard, component: withSetup(MarketingDashboard), wide: true, hidden: notPro },
    { slug: 'brain', title: 'Brain', icon: Brain, component: withSetup(BrainPage), wide: true, hidden: notPro },
    { slug: 'tools', title: 'All tools', icon: LayoutGrid, component: withSetup(MiniToolsPage), wide: true, hidden: notPro },
    { slug: 'settings', title: 'Settings', icon: Settings, component: MarketingSettings },
  ],
  subscribe: (cb) => useMkt.subscribe((st, prev) => { if (st.pro !== prev.pro) cb() }),

  widgets: [
    { id: 'ready', title: 'Ready to approve', component: ReadyWidget },
    { id: 'week', title: 'Posts this week', component: WeekWidget },
  ],
}
