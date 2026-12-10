import type { ComponentType } from 'react'
import type { LucideIcon } from 'lucide-react'

/*
 * The plug-in contract for tools.
 * A tool is a folder in src/tools/<id>/ that exports a ToolDef. To add a new
 * tool: write its pages, then add it to registry.ts. The hub handles the menu,
 * the "My tools / Other tools" lists, trials, and routing for you.
 *
 * Inside a page, a tool reads and writes shared business data with useStore()
 * and posts to the dashboard with useStore.getState().notify({ toolId, ... }).
 */

export interface ToolPage {
  /** URL piece after /tools/<id>/ — '' is the tool's home page. */
  slug: string
  title: string
  icon: LucideIcon
  component: ComponentType
}

export interface ToolDef {
  id: string
  name: string
  tagline: string
  description: string
  icon: LucideIcon
  /** early-access: can start a trial now. coming-soon: on the roadmap. */
  status: 'early-access' | 'coming-soon'
  /** Placeholder price in AUD per month after the free trial. */
  price: number
  features: string[]
  pages: ToolPage[]
}
