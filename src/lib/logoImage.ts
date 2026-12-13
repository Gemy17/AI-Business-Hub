import type { Brand, Business, SiteDesign } from './types'

// Gets a logo ready for the Hub's square and round logo spots: trims empty edges,
// keeps the logo's own background colour (or puts light logos on a dark one),
// and scales it so the whole logo fits, even a wide one in a circle.

type Px = [number, number, number, number]

const load = (src: string) => new Promise<HTMLImageElement>((res, rej) => { const i = new Image(); i.onload = () => res(i); i.onerror = rej; i.src = src })
const lum = (p: Px) => (0.2126 * p[0] + 0.7152 * p[1] + 0.0722 * p[2]) / 255
const near = (a: Px, b: Px, t = 40) => Math.abs(a[0] - b[0]) + Math.abs(a[1] - b[1]) + Math.abs(a[2] - b[2]) <= t
const hex = (p: Px) => '#' + p.slice(0, 3).map((v) => Math.round(v).toString(16).padStart(2, '0')).join('')

export interface PreparedLogo {
  /** Square image with the whole logo inside, for avatars and logo circles. */
  logo: string
  /** The logo as uploaded (trimmed), wide logos stay wide. */
  logoWide: string
  /** The background it sits on. */
  background: string
}

export async function prepareLogo(src: string, size = 512): Promise<PreparedLogo | null> {
  try {
    const img = await load(src)
    const s = Math.min(1, 1600 / Math.max(img.naturalWidth, img.naturalHeight))
    const w = Math.max(1, Math.round(img.naturalWidth * s)), h = Math.max(1, Math.round(img.naturalHeight * s))
    const c = document.createElement('canvas'); c.width = w; c.height = h
    const x = c.getContext('2d', { willReadFrequently: true })!
    x.drawImage(img, 0, 0, w, h)
    const d = x.getImageData(0, 0, w, h).data
    const at = (i: number): Px => [d[i * 4], d[i * 4 + 1], d[i * 4 + 2], d[i * 4 + 3]]

    // Its own background: all four corners solid and the same colour.
    const corners = [at(0), at(w - 1), at((h - 1) * w), at(h * w - 1)]
    const solid = corners.every((p) => p[3] > 230) && corners.every((p) => near(p, corners[0]))
    const bg = solid ? corners[0] : null
    const empty = (p: Px) => p[3] < 24 || (!!bg && near(p, bg, 36))

    // Trim the empty edges.
    let x0 = w, y0 = h, x1 = -1, y1 = -1, ink = 0, light = 0
    for (let y = 0; y < h; y++) for (let xx = 0; xx < w; xx++) {
      const p = at(y * w + xx)
      if (empty(p)) continue
      if (xx < x0) x0 = xx; if (xx > x1) x1 = xx; if (y < y0) y0 = y; if (y > y1) y1 = y
      ink++; if (lum(p) > 0.72) light++
    }
    if (x1 < 0) return null
    const bw = x1 - x0 + 1, bh = y1 - y0 + 1

    // What it sits on: its own colour, a dark one for a light logo on see-through, else white.
    const background = bg ? hex(bg) : light / ink > 0.6 ? '#111111' : '#ffffff'

    // Wide version: trimmed, small margin, see-through kept.
    const m = Math.round(Math.max(bw, bh) * 0.04)
    const wc = document.createElement('canvas'); wc.width = bw + m * 2; wc.height = bh + m * 2
    const wx = wc.getContext('2d')!
    if (bg) { wx.fillStyle = background; wx.fillRect(0, 0, wc.width, wc.height) }
    wx.drawImage(c, x0, y0, bw, bh, m, m, bw, bh)

    // Square version: the whole logo fits inside the circle drawn in the square (its corners
    // stay inside the circle), so round and rounded spots never cut letters off.
    const sq = document.createElement('canvas'); sq.width = size; sq.height = size
    const sx = sq.getContext('2d')!
    sx.fillStyle = background; sx.fillRect(0, 0, size, size)
    const fit = (size * 0.86) / Math.hypot(bw, bh)
    const k = Math.min(fit, (size * 0.8) / Math.max(bw, bh))
    const dw = bw * k, dh = bh * k
    sx.imageSmoothingQuality = 'high'
    sx.drawImage(c, x0, y0, bw, bh, (size - dw) / 2, (size - dh) / 2, dw, dh)

    return { logo: sq.toDataURL('image/png'), logoWide: wc.toDataURL('image/png'), background }
  } catch { return null }
}

/** The main colours of a logo (most used first), for businesses whose website can't be read. */
export async function logoColors(src: string): Promise<string[]> {
  try {
    const img = await load(src)
    const s = Math.min(1, 300 / Math.max(img.naturalWidth, img.naturalHeight))
    const w = Math.max(1, Math.round(img.naturalWidth * s)), h = Math.max(1, Math.round(img.naturalHeight * s))
    const c = document.createElement('canvas'); c.width = w; c.height = h
    const x = c.getContext('2d', { willReadFrequently: true })!
    x.drawImage(img, 0, 0, w, h)
    const d = x.getImageData(0, 0, w, h).data
    const count = new Map<number, { n: number; r: number; g: number; b: number }>()
    for (let i = 0; i < w * h; i++) {
      const r = d[i * 4], g = d[i * 4 + 1], b = d[i * 4 + 2], a = d[i * 4 + 3]
      if (a < 128) continue
      const mx = Math.max(r, g, b), mn = Math.min(r, g, b)
      if (mx - mn < 40 || mx < 50) continue // greys, black and white aren't brand colours
      const k = ((r >> 5) << 6) | ((g >> 5) << 3) | (b >> 5)
      const e = count.get(k) ?? { n: 0, r: 0, g: 0, b: 0 }
      e.n++; e.r += r; e.g += g; e.b += b; count.set(k, e)
    }
    const min = w * h * 0.01
    return [...count.values()].filter((e) => e.n >= min).sort((a, b) => b.n - a.n).slice(0, 4)
      .map((e) => hex([e.r / e.n, e.g / e.n, e.b / e.n, 255]))
  } catch { return [] }
}

/** A simple business design made from the logo's colours: light page, white cards, the logo colour on the top bar and buttons. */
export function logoDesign(colors: string[], title = ''): SiteDesign {
  const main = colors[0]!
  return {
    areas: { '#f7f7f5': 10 }, firstScreen: { '#f7f7f5': 10 }, pairs: { '#f7f7f5|#111111': 10, '#ffffff|#111111': 6 },
    cards: [{ bg: '#ffffff', under: '#f7f7f5', radius: 16, shadow: true, border: null }],
    buttons: [{ bg: main, ink: null, radius: 12, h: 44, upper: false, weight: 600, top: true, under: '#f7f7f5' }],
    header: { bg: main, ink: null }, title, tagline: '', heroImage: null,
  }
}

/** Brand colours, and a design made from them, from the business's logo (used when its website can't be read). */
export async function brandFromLogo(b: Pick<Business, 'logo' | 'logoWide' | 'brand'> & { name?: string }): Promise<Brand | undefined> {
  const src = b.logoWide || b.logo
  const colors = src ? await logoColors(src) : []
  if (!colors.length) return undefined
  // Keep the owner's own picks that don't come from the website.
  return { colors, design: logoDesign(colors, b.name), fromLogo: true, headFont: b.brand?.headFont, headFontFrom: b.brand?.headFontFrom, roundness: b.brand?.roundness }
}

export const wallMessage = (name: string, wall: string) =>
  `${name}’s website needs a ${wall === 'a sign-in page' ? '' : wall + ' '}sign-in first, so we can’t see its design. Your colours come from your logo instead.`
