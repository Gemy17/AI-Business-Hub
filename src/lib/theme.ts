import type { Brand, SiteDesign } from './types'

/*
 * Turns what the website scanner saw into a full theme for the Hub: page
 * background, card colour, text colours, accent, buttons, top bar, corner
 * roundness, fonts and a dashboard banner. Pure code, no AI.
 *
 * Every text colour is checked against what it sits on, so the result stays
 * readable even when the website itself has low-contrast text.
 */

type RGB = [number, number, number]
const hex = (h: string): RGB | null => {
  const m = String(h).trim().match(/^#?([\da-f]{6}|[\da-f]{3})$/i)
  if (!m) return null
  let x = m[1]!
  if (x.length === 3) x = x.split('').map((c) => c + c).join('')
  return [0, 2, 4].map((i) => parseInt(x.slice(i, i + 2), 16)) as RGB
}
const toHex = (c: RGB) => '#' + c.map((v) => Math.max(0, Math.min(255, Math.round(v))).toString(16).padStart(2, '0')).join('')
const lum = (h: string) => {
  const c = hex(h); if (!c) return 1
  const f = (v: number) => { v /= 255; return v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4 }
  return 0.2126 * f(c[0]) + 0.7152 * f(c[1]) + 0.0722 * f(c[2])
}
export const contrast = (a: string, b: string) => { const x = lum(a), y = lum(b); return (Math.max(x, y) + 0.05) / (Math.min(x, y) + 0.05) }
const mix = (a: string, b: string, t: number) => { const x = hex(a)!, y = hex(b)!; return toHex([0, 1, 2].map((i) => x[i]! + (y[i]! - x[i]!) * t) as RGB) }
const sat = (h: string) => { const c = hex(h); if (!c) return 0; const mx = Math.max(...c), mn = Math.min(...c); return mx === 0 ? 0 : (mx - mn) / mx }
const dist = (a: string, b: string) => { const x = hex(a)!, y = hex(b)!; return Math.hypot(x[0] - y[0], x[1] - y[1], x[2] - y[2]) }
const isColour = (h: string | null | undefined): h is string => !!h && !!hex(h)

const BLACK = '#0A0A0A', WHITE = '#FFFFFF'

/** Pick the first candidate that is readable on bg, else a deep or light tint of bg that is. */
function readable(bg: string, candidates: (string | null | undefined)[], min = 4.5) {
  for (const c of candidates) if (isColour(c) && contrast(c, bg) >= min) return c
  const dark = mix(bg, '#000000', 0.82), light = mix(bg, '#FFFFFF', 0.94)
  for (const c of [dark, light, BLACK, WHITE]) if (contrast(c, bg) >= min) return c
  return contrast(BLACK, bg) > contrast(WHITE, bg) ? BLACK : WHITE
}
/** Nudge a colour lighter or darker until it stands out enough from bg (keeps its hue). */
function standOut(c: string, bg: string, min: number) {
  if (contrast(c, bg) >= min) return c
  const toward = lum(bg) > 0.4 ? '#000000' : '#FFFFFF'
  for (let t = 0.06; t <= 0.9; t += 0.06) { const x = mix(c, toward, t); if (contrast(x, bg) >= min) return x }
  return toward === '#000000' ? BLACK : WHITE
}
/** Softer text: as far toward bg as it can go while still readable. */
function soften(ink: string, bg: string, t: number, min: number) {
  for (let k = t; k > 0; k -= 0.04) { const x = mix(ink, bg, k); if (contrast(x, bg) >= min) return x }
  return ink
}

export interface Palette {
  bg: string; subtle: string; line: string; ink: string; muted: string; faint: string
  surface: string; sSubtle: string; sLine: string; sInk: string; sMuted: string; sFaint: string
  accent: string; accentInk: string; sAccent: string; sAccentInk: string
  btn: string; btnInk: string
  nav: string; navInk: string; navMuted: string; navLine: string; navSubtle: string
}
export interface Theme {
  native: 'light' | 'dark'
  light: Palette
  dark: Palette
  radius: number
  btnRadius: number
  btnUpper: boolean
  shadow: boolean
  headFont?: { family: string; data: string | null }
  bodyFont?: { family: string; data: string | null }
  banner?: { image: string | null; title: string; tagline: string }
  /** Colours the owner can pick as the accent. */
  accents: string[]
}

const top = (o: Record<string, number>) => Object.entries(o).filter(([k]) => k !== 'image' && isColour(k)).sort((a, b) => b[1] - a[1])

type Hint = (string | null | undefined)[]
function palette(p: { bg: string; surface: string; inkHint: Hint; sInkHint: Hint; accent: string; btn: string; btnInkHint: Hint; nav: string; navInkHint: Hint }): Palette {
  const ink = readable(p.bg, p.inkHint)
  const sInk = readable(p.surface, p.sInkHint)
  const nav = p.nav
  const navInk = readable(nav, p.navInkHint)
  const accent = p.accent
  const sAccent = standOut(accent, p.surface, 2.2)
  const btn = contrast(p.btn, p.surface) >= 1.35 || contrast(p.btn, p.bg) >= 1.35 ? p.btn : standOut(p.btn, p.surface, 2.2)
  return {
    bg: p.bg, ink, muted: soften(ink, p.bg, 0.4, 4.5), faint: soften(ink, p.bg, 0.62, 2.4),
    line: mix(p.bg, ink, 0.12), subtle: mix(p.bg, ink, 0.045),
    surface: p.surface, sInk, sMuted: soften(sInk, p.surface, 0.4, 4.5), sFaint: soften(sInk, p.surface, 0.62, 2.4),
    sLine: mix(p.surface, sInk, 0.1), sSubtle: mix(p.surface, sInk, 0.04),
    accent, accentInk: readable(accent, [...p.btnInkHint, WHITE, BLACK]),
    sAccent, sAccentInk: readable(sAccent, [WHITE, BLACK]),
    btn, btnInk: readable(btn, p.btnInkHint),
    nav, navInk, navMuted: soften(navInk, nav, 0.35, 4.5), navLine: mix(nav, navInk, 0.12), navSubtle: mix(nav, navInk, 0.07),
  }
}

export function buildTheme(brand: Brand): Theme | null {
  const d: SiteDesign | undefined = brand.design
  if (!d) return null
  const all = top(d.areas)
  const first = top(d.firstScreen)
  const total = Object.values(d.areas).reduce((a, b) => a + b, 0) || 1
  const firstTotal = Object.values(d.firstScreen).reduce((a, b) => a + b, 0) || 1

  // Page background: the site's own background, or its brand colour when that
  // fills most of the first screen or a big part of the whole site.
  let bg = all[0]?.[0] ?? WHITE
  const bold = [...first, ...all].find(([c]) => sat(c) > 0.3)
  if (bold) {
    const share = Math.max((d.firstScreen[bold[0]] ?? 0) / firstTotal, (d.areas[bold[0]] ?? 0) / total * 1.6)
    if (share >= 0.5) bg = bold[0]
  }
  const native: 'light' | 'dark' = lum(bg) < 0.18 ? 'dark' : 'light'

  // Text the site puts on each colour, most used first
  const inkOn = (b: string) => Object.entries(d.pairs).filter(([k]) => k.startsWith(b + '|')).sort((x, y) => y[1] - x[1]).map(([k]) => k.split('|')[1]!)
  const siteInks = Object.entries(d.pairs).sort((x, y) => y[1] - x[1]).map(([k]) => k.split('|')[1]!).filter((c) => sat(c) < 0.25)
  const darkest = [...new Set(siteInks)].sort((a, b) => lum(a) - lum(b))

  // Cards: the colour of boxes on the site (usually white), else a step from bg
  const cardCounts: Record<string, number> = {}
  for (const c of d.cards) if (isColour(c.bg) && dist(c.bg, bg) > 30) cardCounts[c.bg] = (cardCounts[c.bg] ?? 0) + 1
  const cardTop = top(cardCounts)[0]?.[0]
  const surface = cardTop ?? (sat(bg) > 0.3 ? WHITE : lum(bg) > 0.5 ? (lum(bg) > 0.97 ? WHITE : mix(bg, WHITE, 0.7)) : mix(bg, WHITE, 0.06))

  // Buttons: the site's main button, favouring ones near the top of the page
  const btnScore: Record<string, number> = {}
  for (const b of d.buttons) if (isColour(b.bg)) btnScore[b.bg] = (btnScore[b.bg] ?? 0) + (b.top ? 3 : 1) + (sat(b.bg) > 0.3 ? 2 : 0)
  const mainBtnColour = top(btnScore)[0]?.[0]
  const mainBtn = d.buttons.find((b) => b.bg === mainBtnColour)

  // Accent: owner's pick, else the main button colour, else the brand colours, as long as it stands apart from bg
  const accents = [...new Set([mainBtnColour, ...brand.colors, ...all.map(([c]) => c)].filter((c): c is string => isColour(c) && sat(c) > 0.3))].slice(0, 6)
  const pick = [brand.accent, ...accents].filter(isColour)
  const accent = pick.find((c) => dist(c, bg) > 70 && dist(c, surface) > 70) ?? pick.find((c) => dist(c, bg) > 70) ?? (sat(bg) > 0.3 ? bg : '#FF6B1A')

  const btnColour = mainBtnColour && dist(mainBtnColour, bg) > 40 ? mainBtnColour : accent
  const btnInkHint = [mainBtn?.ink, ...darkest, WHITE, BLACK]

  // Top bar: the site's header colour when it's a solid colour
  const nav = d.header && isColour(d.header.bg) ? d.header.bg : bg

  const nativePal = palette({
    bg, surface, accent, btn: btnColour, nav,
    inkHint: [...inkOn(bg), ...darkest], sInkHint: [...darkest, ...inkOn(surface)], btnInkHint,
    navInkHint: [d.header?.ink, ...inkOn(nav), WHITE, BLACK],
  })

  // The other mode, made from the same brand colours
  const tint = sat(bg) > 0.3 ? bg : accent
  const otherPal = native === 'light'
    ? palette({
        bg: mix('#0A0A0A', tint, 0.07), surface: mix('#161616', tint, 0.08), accent, btn: btnColour,
        nav: sat(nav) > 0.3 ? mix(nav, '#000000', 0.35) : mix('#0A0A0A', tint, 0.07),
        inkHint: ['#F5F5F4'], sInkHint: ['#F5F5F4'], btnInkHint, navInkHint: [WHITE],
      })
    : palette({
        bg: mix('#FFFFFF', tint, 0.04), surface: WHITE, accent, btn: btnColour,
        nav: sat(nav) > 0.3 ? nav : mix('#FFFFFF', tint, 0.04),
        inkHint: [BLACK], sInkHint: [BLACK], btnInkHint, navInkHint: [WHITE, BLACK],
      })

  // Shape
  const radii = d.cards.map((c) => c.radius).filter((r) => r >= 0 && r < 60).sort((a, b) => a - b)
  const siteRadius = radii.length ? radii[Math.floor(radii.length / 2)]! : mainBtn ? Math.min(mainBtn.radius * 1.4, 28) : 18
  const round = { square: 4, soft: 12, round: 22 } as const
  const radius = brand.roundness && brand.roundness !== 'site' ? round[brand.roundness] : Math.max(0, Math.min(siteRadius, 30))
  const pill = mainBtn ? mainBtn.radius >= mainBtn.h / 2 - 1 : false
  const btnRadius = brand.roundness && brand.roundness !== 'site' ? Math.round(radius * 0.7) : pill ? 999 : Math.max(0, Math.min(mainBtn?.radius ?? radius * 0.7, 24))

  const fonts = brand.fonts !== false
  return {
    native,
    light: native === 'light' ? nativePal : otherPal,
    dark: native === 'dark' ? nativePal : otherPal,
    radius, btnRadius,
    btnUpper: !!mainBtn?.upper,
    shadow: d.cards.length ? d.cards.filter((c) => c.shadow).length >= d.cards.length / 2 : true,
    headFont: brand.headFont ?? (fonts ? brand.font : undefined),
    bodyFont: fonts ? d.bodyFont ?? undefined : undefined,
    banner: brand.banner === false ? undefined : { image: d.heroImage, title: d.title, tagline: d.tagline },
    accents,
  }
}

/** Black or white text (or a tint) that reads well on this colour. */
export const textOn = (c: string) => readable(c, [WHITE, BLACK])
export const isBold = (c: string) => sat(c) > 0.3
export const darken = (c: string, t: number) => mix(c, '#000000', t)

/** The standard AI Business Hub look, for side-by-side previews. */
export const HUB: Record<'light' | 'dark', Palette> = {
  light: { bg: '#FFFFFF', subtle: '#F7F7F6', line: '#E8E8E6', ink: BLACK, muted: '#6B6B68', faint: '#A3A3A0', surface: '#FFFFFF', sSubtle: '#F7F7F6', sLine: '#E8E8E6', sInk: BLACK, sMuted: '#6B6B68', sFaint: '#A3A3A0', accent: '#FF6B1A', accentInk: WHITE, sAccent: '#FF6B1A', sAccentInk: WHITE, btn: BLACK, btnInk: WHITE, nav: '#FFFFFF', navInk: BLACK, navMuted: '#6B6B68', navLine: '#E8E8E6', navSubtle: '#F7F7F6' },
  dark: { bg: BLACK, subtle: '#111111', line: '#262626', ink: '#F5F5F4', muted: '#A1A19E', faint: '#6B6B68', surface: '#141414', sSubtle: '#1A1A1A', sLine: '#262626', sInk: '#F5F5F4', sMuted: '#A1A19E', sFaint: '#6B6B68', accent: '#FF7A30', accentInk: BLACK, sAccent: '#FF7A30', sAccentInk: BLACK, btn: '#F5F5F4', btnInk: BLACK, nav: BLACK, navInk: '#F5F5F4', navMuted: '#A1A19E', navLine: '#262626', navSubtle: '#111111' },
}

const rgb = (h: string) => (hex(h) ?? [0, 0, 0]).join(' ')

function vars(p: Palette) {
  return `--bg:${rgb(p.bg)};--subtle:${rgb(p.subtle)};--line:${rgb(p.line)};--ink:${rgb(p.ink)};--muted:${rgb(p.muted)};--faint:${rgb(p.faint)};`
    + `--surface:${rgb(p.surface)};--accent:${rgb(p.accent)};--accent-ink:${rgb(p.accentInk)};--btn:${rgb(p.btn)};--btn-ink:${rgb(p.btnInk)};--nav:${rgb(p.nav)};`
    + `--s-ink:${rgb(p.sInk)};--s-muted:${rgb(p.sMuted)};--s-faint:${rgb(p.sFaint)};--s-line:${rgb(p.sLine)};--s-subtle:${rgb(p.sSubtle)};--s-accent:${rgb(p.sAccent)};--s-accent-ink:${rgb(p.sAccentInk)};`
    + `--n-ink:${rgb(p.navInk)};--n-muted:${rgb(p.navMuted)};--n-line:${rgb(p.navLine)};--n-subtle:${rgb(p.navSubtle)};`
}

const fontFace = (name: string, f: { family: string; data: string | null }) =>
  f.data ? `@font-face{font-family:"${name}";src:url(${f.data});font-weight:100 900;font-display:swap}` : ''
const safeFamily = (s: string) => s.replace(/["\\;{}<>]/g, '')

/** The CSS for a theme. Scoped to html.brand-on so turning it off is one class. */
export function themeCss(t: Theme, scope = 'html.brand-on') {
  const r = t.radius
  const head = t.headFont ? safeFamily(t.headFont.family) : ''
  const body = t.bodyFont ? safeFamily(t.bodyFont.family) : ''
  return [
    t.headFont ? fontFace('Brand Head', t.headFont) : '',
    t.bodyFont ? fontFace('Brand Body', t.bodyFont) : '',
    `${scope}:not(.dark){${vars(t.light)}color-scheme:light}`,
    `${scope}.dark{${vars(t.dark)}color-scheme:dark}`,
    `${scope}{--r-xl:${Math.round(r * 0.78)}px;--r-2xl:${r}px;--r-3xl:${Math.round(r * 1.33)}px;--r-btn:${t.btnRadius}px;--btn-case:${t.btnUpper ? 'uppercase' : 'none'}}`,
    head ? `${scope} h1,${scope} h2,${scope} .brand-font{font-family:"Brand Head","${head}",${body ? '"Brand Body",' : ''}-apple-system,BlinkMacSystemFont,"Segoe UI Variable Text","Segoe UI",Roboto,sans-serif}` : '',
    body ? `${scope}{--font-body:"Brand Body","${body}"}` : '',
    t.shadow ? '' : `${scope} .card{box-shadow:none}`,
  ].join('\n')
}

/** The same theme as inline CSS variables, for a small preview box. */
export function previewVars(t: Theme, mode: 'light' | 'dark') {
  const p = t[mode]
  const o: Record<string, string> = {}
  for (const part of vars(p).split(';')) { const [k, v] = part.split(':'); if (k && v) o[k] = v }
  return o as React.CSSProperties
}

let styleEl: HTMLStyleElement | null = null
/** Apply (or remove, with null) the business theme. Returns the top bar colours for the window controls. */
export function applyTheme(t: Theme | null, dark: boolean) {
  const root = document.documentElement
  if (!styleEl) { styleEl = document.createElement('style'); styleEl.id = 'brand-theme'; document.head.appendChild(styleEl) }
  styleEl.textContent = t ? themeCss(t) : ''
  root.classList.toggle('brand-on', !!t)
  if (!t) return null
  const p = dark ? t.dark : t.light
  return { color: p.nav, symbol: p.navInk }
}

/** Shrink a big photo so it fits in the app's storage. */
export function shrinkImage(dataUrl: string, maxW = 1600): Promise<string | null> {
  return new Promise((resolve) => {
    const img = new Image()
    img.onload = () => {
      const s = Math.min(1, maxW / img.naturalWidth)
      const c = document.createElement('canvas')
      c.width = Math.round(img.naturalWidth * s); c.height = Math.round(img.naturalHeight * s)
      const g = c.getContext('2d'); if (!g) return resolve(null)
      g.fillStyle = '#fff'; g.fillRect(0, 0, c.width, c.height)
      g.drawImage(img, 0, 0, c.width, c.height)
      resolve(c.toDataURL('image/jpeg', 0.8))
    }
    img.onerror = () => resolve(null)
    img.src = dataUrl
  })
}
