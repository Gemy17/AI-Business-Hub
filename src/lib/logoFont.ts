// Works out which font a logo picture uses, for free (no AI): it draws the business
// name in a list of popular display fonts and keeps the one whose letter shapes
// line up best with the letters in the logo.
import { desktop } from './system'
import { useStore } from './store'
import { toast } from '@/components/ui/Toast'

/** Popular logo and heading fonts on Google Fonts (all free to use). */
export const LOGO_FONTS = [
  'Luckiest Guy', 'Titan One', 'Lilita One', 'Fredoka', 'Baloo 2', 'Bowlby One', 'Bangers', 'Chewy', 'Sniglet', 'Grandstander',
  'Rubik', 'Nunito', 'Poppins', 'Paytone One', 'Passion One', 'Bungee', 'Concert One', 'Changa One', 'Carter One', 'Righteous',
  'Russo One', 'Archivo Black', 'Anton', 'Bubblegum Sans', 'Rammetto One', 'Coiny', 'Mochiy Pop One', 'Dela Gothic One', 'Modak',
  'Gluten', 'Bagel Fat One', 'Chango', 'Shrikhand', 'Londrina Solid', 'Boogaloo', 'Knewave', 'Sigmar One', 'Rowdies', 'Montserrat',
  'Oswald', 'Lexend', 'Quicksand', 'Varela Round', 'Galindo', 'Ultra', 'Skranji', 'Spicy Rice', 'Days One', 'Bevan', 'Kanit',
  'Comfortaa', 'Balsamiq Sans', 'DynaPuff', 'Bakbak One', 'Sour Gummy', 'Alfa Slab One', 'Black Ops One', 'Permanent Marker',
  'Playfair Display', 'Raleway', 'Outfit', 'DM Sans', 'Bebas Neue', 'Abril Fatface', 'Pacifico', 'Lobster', 'Righteous',
]

const GW = 120, GH = 30

type Grid = { g: Float32Array; ar: number; ink: number }

/** Shrinks a 0/1 mask to a small grid around its letters (a few stray pixels are trimmed). */
function toGrid(m: Uint8Array, w: number, h: number): Grid | null {
  const cols = new Uint32Array(w), rows = new Uint32Array(h)
  let total = 0
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) if (m[y * w + x]) { cols[x]++; rows[y]++; total++ }
  if (total < 200) return null
  const cut = (a: Uint32Array) => {
    const skip = total * 0.003
    let lo = 0, s = 0
    while (lo < a.length && s + a[lo] <= skip) s += a[lo++]
    let hi = a.length - 1; s = 0
    while (hi > lo && s + a[hi] <= skip) s += a[hi--]
    return [lo, hi]
  }
  const [x0, x1] = cut(cols), [y0, y1] = cut(rows)
  const bw = x1 - x0 + 1, bh = y1 - y0 + 1
  if (bw < 20 || bh < 8) return null
  const g = new Float32Array(GW * GH)
  let ink = 0
  for (let gy = 0; gy < GH; gy++) for (let gx = 0; gx < GW; gx++) {
    let t = 0, n = 0
    const ya = y0 + Math.floor((gy * bh) / GH), yb = Math.max(ya + 1, y0 + Math.floor(((gy + 1) * bh) / GH))
    const xa = x0 + Math.floor((gx * bw) / GW), xb = Math.max(xa + 1, x0 + Math.floor(((gx + 1) * bw) / GW))
    for (let y = ya; y < yb; y++) for (let x = xa; x < xb; x++) { t += m[y * w + x]; n++ }
    g[gy * GW + gx] = t / n; ink += t / n
  }
  return { g, ar: bw / bh, ink }
}

/** Letter shapes in the logo: one mask per main colour, plus all colours together. */
async function logoMasks(logo: string): Promise<Grid[]> {
  const img = await new Promise<HTMLImageElement>((res, rej) => { const i = new Image(); i.onload = () => res(i); i.onerror = rej; i.src = logo })
  const scale = Math.min(1, 900 / img.naturalWidth)
  const w = Math.max(1, Math.round(img.naturalWidth * scale)), h = Math.max(1, Math.round(img.naturalHeight * scale))
  const c = document.createElement('canvas'); c.width = w; c.height = h
  const x = c.getContext('2d', { willReadFrequently: true })!
  x.drawImage(img, 0, 0, w, h)
  const d = x.getImageData(0, 0, w, h).data
  // Background: transparent, or the colour in the corners.
  const px = (i: number) => [d[i * 4], d[i * 4 + 1], d[i * 4 + 2], d[i * 4 + 3]]
  const corners = [0, w - 1, (h - 1) * w, h * w - 1].map(px)
  const bg = corners.every((p) => p[3] > 200) ? corners[0] : null
  const far = (p: number[], q: number[]) => Math.abs(p[0] - q[0]) + Math.abs(p[1] - q[1]) + Math.abs(p[2] - q[2]) > 90
  const key = new Int32Array(w * h).fill(-1)
  const count = new Map<number, number>()
  for (let i = 0; i < w * h; i++) {
    const p = px(i)
    if (p[3] < 128 || (bg && !far(p, bg))) continue
    // White and near-white are outlines or gaps in most logos, never the letters' colour.
    if (p[0] > 225 && p[1] > 225 && p[2] > 225) continue
    const k = ((p[0] >> 5) << 6) | ((p[1] >> 5) << 3) | (p[2] >> 5)
    key[i] = k; count.set(k, (count.get(k) || 0) + 1)
  }
  // Merge similar shades into groups, biggest first.
  const keys = [...count.entries()].sort((a, b) => b[1] - a[1])
  const groups: number[][] = []
  const rgb = (k: number) => [(k >> 6) & 7, (k >> 3) & 7, k & 7]
  for (const [k, n] of keys) {
    if (n < w * h * 0.002) continue
    const g = groups.find((gr) => { const a = rgb(gr[0]), b = rgb(k); return Math.abs(a[0] - b[0]) + Math.abs(a[1] - b[1]) + Math.abs(a[2] - b[2]) <= 2 })
    if (g) g.push(k); else if (groups.length < 3) groups.push([k])
  }
  const masks: Uint8Array[] = groups.map((gr) => { const s = new Set(gr), m = new Uint8Array(w * h); for (let i = 0; i < w * h; i++) if (s.has(key[i])) m[i] = 1; return m })
  const all = new Uint8Array(w * h); for (let i = 0; i < w * h; i++) if (key[i] >= 0) all[i] = 1
  masks.push(all)
  if (groups.length >= 2) { const m = new Uint8Array(w * h); for (let i = 0; i < w * h; i++) m[i] = masks[0][i] | masks[1][i]; masks.push(m) }
  return masks.map((m) => toGrid(m, w, h)).filter((g): g is Grid => !!g)
}

function textGrid(family: string, text: string): Grid | null {
  const W = 1400, H = 260
  const c = document.createElement('canvas'); c.width = W; c.height = H
  const x = c.getContext('2d', { willReadFrequently: true })!
  x.font = `bold 150px "${family}"`
  x.textBaseline = 'middle'
  x.fillText(text, 16, H / 2)
  const d = x.getImageData(0, 0, W, H).data
  const m = new Uint8Array(W * H)
  for (let i = 0; i < W * H; i++) m[i] = d[i * 4 + 3] > 128 ? 1 : 0
  return toGrid(m, W, H)
}

function similar(a: Grid, b: Grid) {
  let both = 0, either = 0
  for (let i = 0; i < a.g.length; i++) { both += Math.min(a.g[i], b.g[i]); either += Math.max(a.g[i], b.g[i]) }
  return (both / either) * Math.sqrt(Math.min(a.ar, b.ar) / Math.max(a.ar, b.ar))
}

/** The words a logo might show: the whole name and each longer word, in capitals and as written. */
function texts(name: string) {
  const clean = name.replace(/[^\p{L}\p{N} &'-]/gu, ' ').replace(/\s+/g, ' ').trim()
  const words = clean.split(' ').filter((w) => w.length >= 3)
  const out = new Set<string>()
  for (const t of [clean, ...words].filter(Boolean)) { out.add(t.toUpperCase()); out.add(t) }
  return [...out].slice(0, 8)
}

export type LogoFontResult = { family: string; data: string; score: number }

/**
 * Finds the font in the logo. Returns null when nothing matches well enough
 * (for example a logo that's only a picture). Takes about 10–30 seconds.
 */
export async function matchLogoFont(logo: string, name: string, onProgress?: (done: number, total: number) => void): Promise<LogoFontResult | null> {
  if (!desktop?.getFont || !logo || !name.trim()) return null
  const masks = await logoMasks(logo).catch(() => [] as Grid[])
  if (!masks.length) return null
  const words = texts(name)
  const fonts = [...new Set(LOGO_FONTS)]
  let best: LogoFontResult | null = null, second = 0, done = 0
  const one = async (family: string) => {
    try {
      const r = await desktop!.getFont!(family)
      if (!r.ok) return
      const face = new FontFace(`ABH Match ${family}`, `url(${r.result.data})`, { weight: '100 900' })
      await face.load()
      document.fonts.add(face)
      let top = 0
      for (const t of words) {
        const g = textGrid(`ABH Match ${family}`, t)
        if (!g) continue
        for (const m of masks) top = Math.max(top, similar(m, g))
      }
      document.fonts.delete(face)
      if (!best || top > best.score) { second = Math.max(second, best?.score ?? 0); best = { family, data: r.result.data, score: top } }
      else second = Math.max(second, top)
    } catch {} finally { onProgress?.(++done, fonts.length) }
  }
  // A few at a time, so it stays quick without flooding Google Fonts.
  const queue = [...fonts]
  await Promise.all(Array.from({ length: 6 }, async () => { while (queue.length) await one(queue.shift()!) }))
  const b = best as LogoFontResult | null
  // Only a clear match counts: close to the logo's shapes and well ahead of the rest.
  return b && b.score >= 0.82 && b.score - second >= 0.04 ? b : null
}

let running = false

/**
 * Once per logo: if the business design has no heading font of its own yet,
 * look for the logo's font and use it for headings. Runs quietly in the background.
 */
export async function autoLogoFont() {
  const b = useStore.getState().business
  if (running || !desktop?.getFont || !b?.brand || !b.logo || b.brand.headFont || b.brand.logoChecked) return
  if (!b.logoReady) return // wait until the logo has been fitted (logoWide is the one to read)
  running = true
  try {
    const r = await matchLogoFont(b.logoWide || b.logo, b.name)
    const cur = useStore.getState().business
    if (!cur?.brand || cur.brand.headFont) return
    useStore.getState().updateBusiness({
      brand: { ...cur.brand, logoChecked: true, ...(r ? { headFont: { family: r.family, data: r.data }, headFontFrom: 'logo' as const } : {}) },
    })
    if (r && useStore.getState().settings.design === 'business') toast.success(`Found your logo’s font: ${r.family}`)
  } finally { running = false }
}
