// One-off fixes for businesses set up with an older Hub. Each runs once, quietly.
import { useEffect } from 'react'
import { useStore } from './store'
import { brandFromLogo, prepareLogo, wallMessage } from './logoImage'
import { toast } from '@/components/ui/Toast'
import { buildTheme } from './theme'

const NAMES = 'Lovable|Vercel|Netlify|Replit|Bubble|Webflow|Framer|Wix|Squarespace|Base44|Bolt|Zite|Cloudflare'
const WALL = new RegExp(`\\b(sign|log)\\s?in\\s(to|with)\\s(${NAMES})\\b|\\bcontinue with (${NAMES})\\b|vercel authentication|password[- ]protected`, 'i')

/** The platform whose sign-in page an older scan read instead of the business's site, or null. */
function savedWall(url: string, pages: { title: string; text: string }[]) {
  let host = '', label = ''
  try { host = new URL(url).hostname.replace(/^www\./, '').toLowerCase(); label = host.split('.')[0]! } catch {}
  // The owner gave the platform's own link (like lovable.dev/projects/...), which only shows its sign-in.
  const onPlatform = PLATFORM_HOST.exec(host)
  if (onPlatform) return onPlatform[2]!.replace(/^./, (c) => c.toUpperCase())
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

const PLATFORM_HOST = /(^|\.)(lovable|vercel|netlify|replit|bubble|webflow|framer|base44|zite)\.(dev|com|io)$/

/** Switch the Hub to the design made from the logo, if there is one. */
export function applyLogoLook() {
  const { business, setSetting, setTheme } = useStore.getState()
  const t = business?.brand?.design ? buildTheme(business.brand) : null
  if (t) { setSetting('design', 'business'); setTheme(t.native) } else setSetting('design', 'hub')
  return !!t
}

let busy = false
export function useBusinessRepairs() {
  const business = useStore((s) => s.business)
  useEffect(() => {
    if (busy || !business) return
    busy = true
    ;(async () => {
      const { updateBusiness } = useStore.getState()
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
        updateBusiness({ brand: await brandFromLogo(cur), website: { ...w, description: '', pages: [], wall } })
        applyLogoLook()
        toast.info(wallMessage(cur.name, wall))
        return
      }
      // 3) No website design (it couldn't be read): make one from the logo's colours, once.
      const cur = useStore.getState().business!
      if ((cur.logoWide || cur.logo) && !cur.brand?.design && !cur.brand?.fromLogo) {
        const brand = await brandFromLogo(cur)
        updateBusiness({ brand: brand ?? { ...(cur.brand ?? { colors: [] }), fromLogo: true } })
        // Switch the look only for a website we couldn't read; otherwise it waits in Settings → Appearance.
        if (brand && cur.website && !cur.website.pages.length) applyLogoLook()
      }
    })().finally(() => { busy = false })
  }, [business?.logo, business?.logoReady, business?.website?.scannedAt])
}
