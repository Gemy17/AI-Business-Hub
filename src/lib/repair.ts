// One-off fixes for businesses set up with an older Hub. Each runs once, quietly.
import { useEffect } from 'react'
import { useStore } from './store'
import { brandFromLogo, prepareLogo, wallMessage } from './logoImage'
import { toast } from '@/components/ui/Toast'

const NAMES = 'Lovable|Vercel|Netlify|Replit|Bubble|Webflow|Framer|Wix|Squarespace|Base44|Bolt|Zite|Cloudflare'
const WALL = new RegExp(`\\b(sign|log)\\s?in\\s(to|with)\\s(${NAMES})\\b|\\bcontinue with (${NAMES})\\b|vercel authentication|password[- ]protected`, 'i')

/** The platform whose sign-in page an older scan read instead of the business's site, or null. */
function savedWall(url: string, pages: { title: string; text: string }[]) {
  let label = ''
  try { label = new URL(url).hostname.replace(/^www\./, '').split('.')[0]!.toLowerCase() } catch {}
  for (const p of pages.slice(0, 2)) {
    const head = `${p.title} ${p.text.slice(0, 1200)}`
    const m = head.match(WALL)
    if (m) return (m[0].match(new RegExp(NAMES, 'i'))?.[0] ?? 'a sign-in page').replace(/^./, (c) => c.toUpperCase())
    const t = p.title.trim().toLowerCase()
    const plat = NAMES.split('|').find((n) => n.toLowerCase() === t)
    if (plat && label !== t) return plat
  }
  return null
}

let busy = false
export function useBusinessRepairs() {
  const business = useStore((s) => s.business)
  useEffect(() => {
    if (busy || !business) return
    busy = true
    ;(async () => {
      const { updateBusiness, setSetting } = useStore.getState()
      // 1) Fit the logo for the square and round spots (whole logo visible, right background).
      if (business.logo && !business.logoReady) {
        const p = await prepareLogo(business.logoWide || business.logo)
        updateBusiness(p ? { logo: p.logo, logoWide: p.logoWide, logoReady: true } : { logoReady: true })
      }
      // 2) A scan that only saw a platform's sign-in page: drop its colours and text.
      const w = business.website
      const wall = w && w.pages.length ? savedWall(w.url, w.pages) : null
      if (w && wall) {
        const cur = useStore.getState().business!
        updateBusiness({ brand: await brandFromLogo(cur), website: { ...w, description: '', pages: [] } })
        setSetting('design', 'hub')
        toast.info(wallMessage(cur.name, wall))
      }
    })().finally(() => { busy = false })
  }, [business?.logo, business?.logoReady, business?.website?.scannedAt])
}
