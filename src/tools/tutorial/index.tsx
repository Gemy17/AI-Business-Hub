import { Code2, GraduationCap, ListChecks, Palette } from 'lucide-react'
import type { ToolDef } from '../types'
import { resetTutorial } from './reset'
import { withSite } from './Setup'
import { TutorialsPage } from './Tutorials'
import { LookPage } from './Look'
import { InstallPage } from './Install'
import { TutorialPreview } from './Preview'
import { FinishedWidget, SeenWidget } from './widgets'

export const tutorialTool: ToolDef = {
  id: 'tutorial',
  reset: resetTutorial,
  status: 'available',
  name: 'Tutorial AI',
  tagline: 'Step-by-step tours that show people how to use your site',
  icon: GraduationCap,
  description: 'When someone signs in to your website or web app for the first time, a friendly character walks them through it: the screen dims, a circle highlights each button, and it tells them what to do. It reads your site, asks you a few simple questions and writes the steps itself. You check them, pick your character, and paste one line into your site.',
  about: {
    highlights: [
      'Reads your website and spots your types of users',
      'Writes a tour for each type (e.g. Juniors, Parents, Posters)',
      'Dimmed screen, a highlight circle and your own character',
      'Preview it on your real site, and edit any step',
      'One line of code puts it on your website or web app',
      'Uses no AI credits at all, and learns your wording as you edit',
      'See who finished and who skipped',
    ],
    preview: TutorialPreview,
  },
  pages: [
    { slug: '', title: 'Tutorials', icon: ListChecks, component: withSite(TutorialsPage) },
    { slug: 'look', title: 'Character & look', icon: Palette, component: withSite(LookPage) },
    { slug: 'install', title: 'Install & settings', icon: Code2, component: withSite(InstallPage) },
  ],
  widgets: [
    { id: 'finished', title: 'Tutorials finished', component: FinishedWidget },
    { id: 'seen', title: 'People shown a tutorial', component: SeenWidget },
  ],
}
