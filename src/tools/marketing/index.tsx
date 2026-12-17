import { Brain, CheckCheck, LayoutDashboard, LayoutGrid, Megaphone, Send, Settings } from 'lucide-react'
import type { ToolDef } from '../types'
import { resetMarketing } from './reset'
import { MarketingDashboard } from './pages/Dashboard'
import { BrainPage } from './pages/Brain'
import { ApprovePage } from './pages/Approve'
import { MiniToolsPage } from './pages/MiniTools'
import { SocialPage } from './pages/Social'
import { MarketingSettings } from './pages/Settings'
import { withSetup } from './pages/Setup'
import { MarketingPreview } from './Preview'
import { ReadyWidget, WeekWidget } from './widgets'
import { startScheduler } from './social/api'

startScheduler()

export const marketingTool: ToolDef = {
  id: 'marketing',
  reset: resetMarketing,
  status: 'available',
  name: 'Marketing AI',
  tagline: 'Plans, makes and posts your marketing every week',
  icon: Megaphone,
  description: 'Like having a marketing person. It reads your website, works out your type of business, and plans every week: posts, pictures, flyers, Google updates and review requests. You approve them (or let it post by itself) to Facebook, Instagram, Google, X, Reddit, YouTube and TikTok.',
  about: {
    highlights: [
      'Knows hundreds of business types and plans for yours',
      'Writes posts and makes branded pictures and flyers',
      'Posts for you, or waits for your OK first',
      'Asks happy customers for Google reviews',
      'A dashboard you arrange with the numbers you care about',
      'Each mini-tool has its own free Refining AI manager',
      'Uses no AI credits',
    ],
    preview: MarketingPreview,
  },
  pages: [
    { slug: '', title: 'Dashboard', icon: LayoutDashboard, component: withSetup(MarketingDashboard), wide: true },
    { slug: 'brain', title: 'Brain', icon: Brain, component: withSetup(BrainPage), wide: true },
    { slug: 'approve', title: 'Ready to approve', icon: CheckCheck, component: withSetup(ApprovePage), wide: true },
    { slug: 'tools', title: 'Mini-tools', icon: LayoutGrid, component: withSetup(MiniToolsPage), wide: true },
    { slug: 'social', title: 'Social Autopilot', icon: Send, component: withSetup(SocialPage), wide: true },
    { slug: 'settings', title: 'Settings', icon: Settings, component: MarketingSettings },
  ],
  widgets: [
    { id: 'ready', title: 'Ready to approve', component: ReadyWidget },
    { id: 'week', title: 'Posts this week', component: WeekWidget },
  ],
}
