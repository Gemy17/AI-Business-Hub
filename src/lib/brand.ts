import type { Brand, ScanResult } from './types'
import { shrinkImage } from './theme'

/** The brand record saved from a website scan. Keeps the owner's earlier tweaks. */
export async function brandFromScan(site: ScanResult, prev?: Brand): Promise<Brand | undefined> {
  if (site.wall || (!site.colors.length && !site.font && !site.design)) return prev
  const design = site.design ? { ...site.design, heroImage: site.design.heroImage ? await shrinkImage(site.design.heroImage) : null } : undefined
  return {
    colors: site.colors,
    accent: prev?.accent && site.colors.includes(prev.accent) ? prev.accent : undefined,
    font: site.font ?? undefined,
    design, roundness: prev?.roundness, headFont: prev?.headFont, headFontFrom: prev?.headFontFrom, fonts: prev?.fonts, banner: prev?.banner,
  }
}


// Guesses from the website's text. The full theme lives in theme.ts.

/** Best guess at the kind of business from its website text. Only pre-fills; the owner confirms. */
export function guessIndustry(text: string): string {
  const t = text.toLowerCase()
  const score: [string, RegExp][] = [
    ['Building & construction', /\b(builder|building|construction|renovat|extension|new home|carpentry|knockdown)/g],
    ['Trades & home services', /\b(plumb|electric|tradie|landscap|cleaning|painting|roofing|handyman|hvac)/g],
    ['Online platform or marketplace', /\b(platform|marketplace|sign up|create an account|download the app|connect|post a job|find work|book online)/g],
    ['Retail & online store', /\b(shop now|add to cart|checkout|our products|free shipping|store)/g],
    ['Hospitality & food', /\b(menu|restaurant|cafe|café|bar|catering|reservation|dine)/g],
    ['Professional services', /\b(accounting|accountant|lawyer|legal|consult|advisory|agency|marketing agency)/g],
    ['Health & wellness', /\b(clinic|physio|health|wellness|dental|therapy|gym|fitness)/g],
  ]
  let best = '', n = 0
  for (const [k, re] of score) { const c = (t.match(re) || []).length; if (c > n) { best = k; n = c } }
  return n >= 2 ? best : ''
}

/** A short "what we do" from the site, for the onboarding question. */
export function guessAbout(description: string, firstPageText: string): string {
  if (description && description.length > 30) return description.trim().slice(0, 400)
  const para = firstPageText.split('\n').map((l) => l.trim()).find((l) => l.length > 60 && l.length < 400)
  return para ?? ''
}
