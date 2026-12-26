import { Navigate, useParams } from 'react-router-dom'
import type { MiniId } from '../store'
import { BrandKitPage } from '../mini/BrandKit'
import { GoalsPage } from '../mini/Goals'
import { CalendarPage } from '../mini/Calendar'
import { PostWriterPage } from '../mini/PostWriter'
import { DesignStudioPage } from '../mini/DesignStudio'
import { ReviewsPage } from '../mini/Reviews'
import { GooglePage } from '../mini/GoogleBusiness'

/** Built-in parts opened on their own (from a tip or an old link). There's no list any more: they live inside the main tools. */
const PAGES: Partial<Record<MiniId, React.ComponentType>> = {
  brand: BrandKitPage, goals: GoalsPage, calendar: CalendarPage, writer: PostWriterPage, design: DesignStudioPage, reviews: ReviewsPage, google: GooglePage,
}

export function MiniToolsPage() {
  const { '*': rest = '' } = useParams()
  const sub = rest.split('/')[1] as MiniId | undefined
  const Page = sub ? PAGES[sub] : undefined
  return Page ? <Page /> : <Navigate to="/tools/marketing" replace />
}
