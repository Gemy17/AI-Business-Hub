import { Code2, LayoutDashboard, ListChecks, Palette, Radar, Settings } from 'lucide-react'
import type { ToolDef } from '../types'
import { resetPulse } from './reset'
import { withSite } from './Setup'
import { PulseDashboard } from './Dashboard'
import { SetupPage } from './SetupPage'
import { DesignPage } from './DesignPage'
import { InstallPage, SettingsPage } from './InstallPage'
import { PulseAboutPreview } from './Preview'
import { AnsweredWidget, TopReasonWidget } from './widgets'
import { startPulseNotifier } from './notifier'

startPulseNotifier()

export const pulseTool: ToolDef = {
  id: 'pulse',
  reset: resetPulse,
  status: 'available',
  name: 'Visitor Pulse AI',
  tagline: 'Find out why people visit your website',
  icon: Radar,
  description: 'A friendly pop-up on your website says hi and asks visitors what they’re looking for. They tap a choice (or type their own), and it takes them to the right page or tells them about it. Every answer goes into your dashboard, so you can see what people really come for.',
  about: {
    highlights: [
      'Suggests the question and choices from your website',
      'Matches your brand’s colours, fonts and logo',
      'Takes visitors to the right page, or tells them about it',
      'An “Other” choice so people can say it in their own words',
      'A dashboard of what visitors came for, and how it changes',
      'A Refining AI manager that checks and improves it',
      'One line of code, and it uses no AI credits at all',
    ],
    preview: PulseAboutPreview,
  },
  pages: [
    { slug: '', title: 'Dashboard', icon: LayoutDashboard, component: withSite(PulseDashboard) },
    { slug: 'setup', title: 'Setup', icon: ListChecks, component: withSite(SetupPage), wide: true },
    { slug: 'design', title: 'Design', icon: Palette, component: withSite(DesignPage), wide: true },
    { slug: 'install', title: 'Install', icon: Code2, component: withSite(InstallPage) },
    { slug: 'settings', title: 'Settings', icon: Settings, component: withSite(SettingsPage) },
  ],
  widgets: [
    { id: 'answered', title: 'Visitors who answered', component: AnsweredWidget },
    { id: 'top', title: 'Top reason for visiting', component: TopReasonWidget },
  ],
}
