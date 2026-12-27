import type { Business } from '@/lib/types'
import type { BrandKit, DesignSize, FlyerSize } from './store'

/*
 * Draws branded pictures with the browser's own canvas: post designs (Design Studio) and print flyers
 * (Flyer & Poster Maker). Uses the business's colours, fonts and logo. Free: nothing leaves the computer.
 */

export const SIZES: Record<DesignSize, { w: number; h: number; label: string; use: string }> = {
  square: { w: 1080, h: 1080, label: 'Square post', use: 'Facebook, Instagram' },
  portrait: { w: 1080, h: 1350, label: 'Tall post', use: 'Instagram feed' },
  story: { w: 1080, h: 1920, label: 'Story', use: 'Stories, Reels cover, TikTok' },
  wide: { w: 1200, h: 630, label: 'Wide', use: 'Google Business, X, link previews' },
}
// 150 dots per inch is sharp enough for home and office printers, and print shops accept it for flyers.
export const PAPER: Record<FlyerSize, { w: number; h: number; mm: string }> = {
  A5: { w: 874, h: 1240, mm: '148 × 210 mm' },
  A4: { w: 1240, h: 1754, mm: '210 × 297 mm' },
  DL: { w: 585, h: 1240, mm: '99 × 210 mm' },
  A3: { w: 1754, h: 2480, mm: '297 × 420 mm' },
}

export const DESIGN_TEMPLATES: { id: string; name: string; needs?: 'photo' | 'two' }[] = [
  { id: 'headline', name: 'Big headline' },
  { id: 'offer', name: 'Offer' },
  { id: 'tip', name: 'Tip' },
  { id: 'quote', name: 'Happy customer' },
  { id: 'event', name: 'Coming up' },
  { id: 'photo', name: 'Photo with caption', needs: 'photo' },
  { id: 'beforeafter', name: 'Before and after', needs: 'two' },
  { id: 'announce', name: 'Announcement' },
]

// ---- colour helpers ----
export const rgb = (hex: string) => { const n = parseInt(hex.replace('#', ''), 16); return [(n >> 16) & 255, (n >> 8) & 255, n & 255] }
const lum = (hex: string) => { const [r, g, b] = rgb(hex).map((v) => { const c = v / 255; return c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4 }); return 0.2126 * r + 0.7152 * g + 0.0722 * b }
export function contrast(a?: string, b?: string) { if (!a || !b || !/^#[0-9a-f]{6}$/i.test(a) || !/^#[0-9a-f]{6}$/i.test(b)) return 21; const x = lum(a), y = lum(b); return (Math.max(x, y) + 0.05) / (Math.min(x, y) + 0.05) }
export const inkOn = (bg: string) => (contrast(bg, '#FFFFFF') >= contrast(bg, '#111111') ? '#FFFFFF' : '#111111')
export const mix = (a: string, b: string, t: number) => { const A = rgb(a), B = rgb(b); return '#' + A.map((v, i) => Math.round(v + (B[i] - v) * t).toString(16).padStart(2, '0')).join('') }

/** Background, accent and text colours for a scheme, always readable. */
export function palette(brand: BrandKit, scheme: number) {
  const [main, second, dark, light] = brand.colors
  const bg = [main, second, dark, light][scheme] || main
  const accent = [second, main, main, main][scheme] || second
  const ink = inkOn(bg)
  const accentOk = contrast(accent, bg) >= 1.6 ? accent : ink
  return { bg, accent: accentOk, ink, soft: mix(bg, ink, 0.12), accentInk: inkOn(accentOk) }
}

// ---- fonts and images ----
const loaded = new Set<string>()
export async function loadFonts(b?: Business, brand?: BrandKit) {
  const fams: { family: string; data?: string | null }[] = [
    { family: brand?.headFont || 'Inter', data: b?.brand?.headFont?.family === brand?.headFont ? b?.brand?.headFont?.data : b?.brand?.font?.family === brand?.headFont ? b?.brand?.font?.data : null },
    { family: brand?.bodyFont || 'Inter', data: b?.brand?.font?.family === brand?.bodyFont ? b?.brand?.font?.data : b?.brand?.design?.bodyFont?.family === brand?.bodyFont ? b?.brand?.design?.bodyFont?.data : null },
  ]
  for (const f of fams) {
    if (f.data && !loaded.has(f.family)) {
      try { const ff = new FontFace(f.family, `url(${f.data})`); await ff.load(); document.fonts.add(ff); loaded.add(f.family) } catch { /* falls back to Inter */ }
    }
    try { await document.fonts.load(`700 40px "${f.family}"`); await document.fonts.load(`400 20px "${f.family}"`) } catch { /* ignore */ }
  }
}
const imgCache = new Map<string, Promise<HTMLImageElement | null>>()
export function loadImage(src?: string): Promise<HTMLImageElement | null> {
  if (!src) return Promise.resolve(null)
  if (!imgCache.has(src)) imgCache.set(src, new Promise((res) => { const i = new Image(); i.onload = () => res(i); i.onerror = () => res(null); i.src = src }))
  return imgCache.get(src)!
}

/** Turns a picture from Canva into a JPEG small enough to keep on this computer. */
export async function shrinkDataUrl(src: string, max = 1920): Promise<string> {
  const img = await loadImage(src)
  imgCache.delete(src)
  if (!img) throw new Error('Couldn’t read the picture from Canva.')
  const k = Math.min(1, max / Math.max(img.width, img.height))
  const c = document.createElement('canvas'); c.width = Math.round(img.width * k); c.height = Math.round(img.height * k)
  const g = c.getContext('2d')!; g.fillStyle = '#fff'; g.fillRect(0, 0, c.width, c.height); g.drawImage(img, 0, 0, c.width, c.height)
  return c.toDataURL('image/jpeg', 0.88)
}

/** The size that best fits a picture's shape. */
export function closestSize(w: number, h: number): DesignSize {
  if (!w || !h) return 'square'
  const r = w / h
  return (Object.keys(SIZES) as DesignSize[]).reduce((best, k) => (Math.abs(Math.log(SIZES[k].w / SIZES[k].h / r)) < Math.abs(Math.log(SIZES[best].w / SIZES[best].h / r)) ? k : best), 'square' as DesignSize)
}

/** Shrinks a photo the owner picked, so it can be saved on this computer. */
export async function shrinkPhoto(file: File, max = 1400): Promise<string> {
  const url = URL.createObjectURL(file)
  try {
    const img = await loadImage(url)
    if (!img) throw new Error('That file isn’t a picture.')
    const k = Math.min(1, max / Math.max(img.width, img.height))
    const c = document.createElement('canvas'); c.width = Math.round(img.width * k); c.height = Math.round(img.height * k)
    c.getContext('2d')!.drawImage(img, 0, 0, c.width, c.height)
    return c.toDataURL('image/jpeg', 0.82)
  } finally { URL.revokeObjectURL(url); imgCache.delete(url) }
}

// ---- drawing helpers ----
export type C2 = CanvasRenderingContext2D
export const font = (weight: number, size: number, fam: string) => `${weight} ${size}px "${fam}", Inter, "Segoe UI", sans-serif`

export function wrap(ctx: C2, text: string, max: number): string[] {
  const out: string[] = []
  for (const para of text.split('\n')) {
    let line = ''
    for (const w of para.split(/\s+/)) {
      const test = line ? line + ' ' + w : w
      if (ctx.measureText(test).width > max && line) { out.push(line); line = w } else line = test
    }
    if (line) out.push(line)
  }
  return out
}

/** Draws text that shrinks until it fits the box. Returns the height used. */
export function fitText(ctx: C2, text: string, x: number, y: number, maxW: number, maxH: number, o: { size: number; min: number; weight: number; fam: string; color: string; align?: CanvasTextAlign; lh?: number; maxLines?: number }) {
  let size = o.size
  let lines: string[] = []
  for (; size >= o.min; size -= 2) {
    ctx.font = font(o.weight, size, o.fam)
    lines = wrap(ctx, text, maxW)
    if (lines.length * size * (o.lh ?? 1.12) <= maxH && lines.length <= (o.maxLines ?? 99)) break
  }
  ctx.fillStyle = o.color
  ctx.textAlign = o.align ?? 'left'
  ctx.textBaseline = 'top'
  const lh = size * (o.lh ?? 1.12)
  const ax = o.align === 'center' ? x + maxW / 2 : o.align === 'right' ? x + maxW : x
  lines.slice(0, o.maxLines ?? 99).forEach((l, i) => ctx.fillText(l, ax, y + i * lh))
  return Math.min(lines.length, o.maxLines ?? 99) * lh
}

export function rounded(ctx: C2, x: number, y: number, w: number, h: number, r: number) { ctx.beginPath(); ctx.roundRect(x, y, w, h, r) }

export function cover(ctx: C2, img: HTMLImageElement, x: number, y: number, w: number, h: number) {
  const k = Math.max(w / img.width, h / img.height)
  const sw = w / k, sh = h / k
  ctx.drawImage(img, (img.width - sw) / 2, (img.height - sh) / 2, sw, sh, x, y, w, h)
}

export async function drawLogo(ctx: C2, b: Business | undefined, x: number, y: number, s: number, bg: string) {
  const img = await loadImage(b?.logo)
  if (!img) return
  ctx.save(); rounded(ctx, x, y, s, s, s * 0.22); ctx.fillStyle = mix(bg, inkOn(bg), 0.08); ctx.fill(); ctx.clip()
  ctx.drawImage(img, x, y, s, s); ctx.restore()
}

export { renderDesign } from './design'

export function star(ctx: C2, cx: number, cy: number, r: number, color: string) {
  ctx.beginPath()
  for (let i = 0; i < 10; i++) { const a = -Math.PI / 2 + (i * Math.PI) / 5; const rr = i % 2 ? r * 0.45 : r; ctx.lineTo(cx + Math.cos(a) * rr, cy + Math.sin(a) * rr) }
  ctx.closePath(); ctx.fillStyle = color; ctx.fill()
}

export function download(dataUrl: string, name: string) {
  const a = document.createElement('a'); a.href = dataUrl; a.download = name; document.body.appendChild(a); a.click(); a.remove()
}
export const fileName = (s: string, ext: string) => `${s.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '').slice(0, 40) || 'design'}.${ext}`
