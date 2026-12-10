import type { ComponentType } from 'react'
import type { LucideIcon } from 'lucide-react'

/*
 * The plug-in contract for AI tools.
 * When a tool is built it lives in src/tools/<id>/ and fills in `pages`.
 * The hub then shows it in "My tools", opens it as an in-app section with
 * its own pages, and lets it post to the dashboard with useStore().notify().
 * Until a tool has pages, it shows as "Coming soon".
 */

export interface ToolPage {
  /** URL piece after /tools/<id>/ ('' is the tool's home page). */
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
  status: 'available' | 'coming-soon'
  /** The first tools being built get a "Next up" label. */
  next?: boolean
  pages: ToolPage[]
}
