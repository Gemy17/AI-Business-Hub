import type { ComponentType } from 'react'
import type { LucideIcon } from 'lucide-react'

/*
 * The plug-in contract for AI tools.
 *
 * A tool lives in src/tools/<id>/ and is listed in src/tools/registry.ts.
 * Set status: 'available' and give it pages, and the hub does the rest:
 *  - Tools page: shows it under "My tools" once the business starts it, or "Other tools" before.
 *  - /tools/<id>: before a trial starts, shows the tool's About page (description,
 *    `about.preview`, highlights, "Start 14-day free trial"). After, shows the
 *    tool's own header and tabs, one per page.
 *  - Widgets: small cards a tool shows on its own dashboard. Wrap each one in
 *    <ToolWidgetCard toolId widgetId /> and it gets a pin button; pinned widgets
 *    also appear on the main dashboard.
 *  - Notifications: useStore.getState().notify({ toolId, title, body, link }).
 *  - Shared business data: useStore((s) => s.business).
 *  - Reset: give `reset` and put <ResetToolCard toolId /> in the tool's settings page. The card asks first, then
 *    runs `reset`, clears the tool's pins and notifications and opens the tool's setup again.
 */

export interface ToolPage {
  /** URL piece after /tools/<id>/ ('' is the tool's home page). */
  slug: string
  title: string
  icon: LucideIcon
  component: ComponentType
  /** Use the full width of the window (for pages with lots of settings side by side). */
  wide?: boolean
  /** Hide this page's tab for now (e.g. extra pages behind a switch). Read again when `ToolDef.subscribe` fires. */
  hidden?: () => boolean
}

export interface WidgetProps {
  /** Where the widget is being shown. On the main dashboard keep it compact. */
  placement: 'tool' | 'dashboard'
}

export interface ToolWidget {
  id: string
  title: string
  component: ComponentType<WidgetProps>
  /** 'wide' takes two columns on the main dashboard. */
  size?: 'normal' | 'wide'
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
  /** Shown on the tool's About page before the business starts a trial. */
  about?: {
    highlights: string[]
    /** A picture or live demo of the tool, shown large on the About page. */
    preview?: ComponentType
  }
  widgets?: ToolWidget[]
  /**
   * "Reset tool": wipes this tool's data for this business only (on this computer and on the server), so the
   * owner goes back to the tool's setup. Never touches other tools, the shared sign-ins or other businesses.
   * `force` = carry on on this computer even if the online copy couldn't be removed.
   */
  reset?: (opts: { force: boolean }) => Promise<void>
  /** Lets the Hub redraw the tabs when a tool's own settings change which pages are hidden. */
  subscribe?: (onChange: () => void) => () => void
}
