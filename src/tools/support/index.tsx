import { BarChart3, BookOpen, Code2, LayoutDashboard, ListChecks, MessageCircle, UsersRound } from 'lucide-react'
import type { ToolDef } from '../types'
import { resetSupport } from './reset'
import { withBot } from './Setup'
import { SupportDashboard } from './Dashboard'
import { TeamInbox } from './TeamInbox'
import { KnowledgePage } from './Knowledge'
import { InstallPage } from './Install'
import { LearnedPage } from './Learned'
import { InsightsPage } from './Insights'
import { SupportPreview } from './Preview'
import { AnsweredWidget, QuestionsWidget, SatisfactionWidget, TeamNeededWidget } from './widgets'
import { startSupportNotifier } from './notifier'

startSupportNotifier()

export const supportTool: ToolDef = {
  id: 'support',
  reset: resetSupport,
  next: true,
  status: 'available',
  name: 'Support AI',
  tagline: 'Answers your customers on your website, day and night',
  icon: MessageCircle,
  description: 'A chat bubble for your website or app that knows your business. Customers ask things like “how do I sign up?” and get clear step-by-step answers straight away. When it doesn’t know, it says so and passes the chat to you, and you reply right from here.',
  about: {
    highlights: [
      'Answers questions instantly, 24/7, from what you teach it',
      'Can work out new answers from your own info, and learns the ones customers say helped',
      'Hands tricky chats to your team in a “Team needed” list',
      'Learns from your files, your website or notes you type',
      'One line of code puts it on your website or app',
      'See questions asked, and how many the AI answered',
    ],
    preview: SupportPreview,
  },
  pages: [
    { slug: '', title: 'Dashboard', icon: LayoutDashboard, component: withBot(SupportDashboard) },
    { slug: 'team', title: 'Team needed', icon: UsersRound, component: withBot(TeamInbox) },
    { slug: 'learned', title: 'Q&A list', icon: ListChecks, component: withBot(LearnedPage) },
    { slug: 'insights', title: 'Insights', icon: BarChart3, component: withBot(InsightsPage), wide: true },
    { slug: 'knowledge', title: 'Knowledge', icon: BookOpen, component: withBot(KnowledgePage) },
    { slug: 'install', title: 'Install & settings', icon: Code2, component: withBot(InstallPage), wide: true },
  ],
  widgets: [
    { id: 'questions', title: 'Questions asked', component: QuestionsWidget },
    { id: 'answered', title: 'Answered by AI', component: AnsweredWidget },
    { id: 'team', title: 'Team needed', component: TeamNeededWidget },
    { id: 'satisfaction', title: 'Customers helped', component: SatisfactionWidget },
  ],
}
