import type { Brand } from './types'

/*
 * Brand theming. The app keeps its black and white base; the business's
 * brand colour replaces the orange accent and its font is used for headings.
 */

const hexToRgb = (h: string) => {
  const m = h.replace('#', '').match(/^([\da-f]{6})$/i)
  if (!m) return null
  return [0, 2, 4].map((i) => parseInt(m[1]!.slice(i, i + 2), 16)) as [number, number, number]
}
const lum = ([r, g, b]: number[]) => {
  const f = (v: number) => { v /= 255; return v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4 }
  return 0.2126 * f(r!) + 0.7152 * f(g!) + 0.0722 * f(b!)
}

let styleEl: HTMLStyleElement | null = null

export function applyBrand(brand?: Brand) {
  const root = document.documentElement
  const accent = brand?.accent ?? brand?.colors[0]
  const rgb = accent ? hexToRgb(accent) : null
  if (rgb) {
    const v = rgb.join(' ')
    root.style.setProperty('--accent', v)
    root.style.setProperty('--accent-ink', lum(rgb) > 0.45 ? '10 10 10' : '255 255 255')
  } else {
    root.style.removeProperty('--accent')
    root.style.removeProperty('--accent-ink')
  }
  if (!styleEl) { styleEl = document.createElement('style'); document.head.appendChild(styleEl) }
  const f = brand?.font
  styleEl.textContent = f
    ? `${f.data ? `@font-face{font-family:"Brand ${f.family}";src:url(${f.data}) format("woff2");font-weight:100 900;font-display:swap}` : ''}
       h1,h2,.brand-font{font-family:"Brand ${f.family}","${f.family}",var(--font-sans,inherit)}`
    : ''
}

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
