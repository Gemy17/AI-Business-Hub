import QRCode from 'qrcode'
import type { Business } from '@/lib/types'
import type { BrandKit, Design, DesignSize, Flyer, FlyerSize } from './store'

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
const rgb = (hex: string) => { const n = parseInt(hex.replace('#', ''), 16); return [(n >> 16) & 255, (n >> 8) & 255, n & 255] }
const lum = (hex: string) => { const [r, g, b] = rgb(hex).map((v) => { const c = v / 255; return c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4 }); return 0.2126 * r + 0.7152 * g + 0.0722 * b }
export function contrast(a?: string, b?: string) { if (!a || !b || !/^#[0-9a-f]{6}$/i.test(a) || !/^#[0-9a-f]{6}$/i.test(b)) return 21; const x = lum(a), y = lum(b); return (Math.max(x, y) + 0.05) / (Math.min(x, y) + 0.05) }
export const inkOn = (bg: string) => (contrast(bg, '#FFFFFF') >= contrast(bg, '#111111') ? '#FFFFFF' : '#111111')
const mix = (a: string, b: string, t: number) => { const A = rgb(a), B = rgb(b); return '#' + A.map((v, i) => Math.round(v + (B[i] - v) * t).toString(16).padStart(2, '0')).join('') }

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
type C2 = CanvasRenderingContext2D
const font = (weight: number, size: number, fam: string) => `${weight} ${size}px "${fam}", Inter, "Segoe UI", sans-serif`

function wrap(ctx: C2, text: string, max: number): string[] {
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
function fitText(ctx: C2, text: string, x: number, y: number, maxW: number, maxH: number, o: { size: number; min: number; weight: number; fam: string; color: string; align?: CanvasTextAlign; lh?: number; maxLines?: number }) {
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

function rounded(ctx: C2, x: number, y: number, w: number, h: number, r: number) { ctx.beginPath(); ctx.roundRect(x, y, w, h, r) }

function cover(ctx: C2, img: HTMLImageElement, x: number, y: number, w: number, h: number) {
  const k = Math.max(w / img.width, h / img.height)
  const sw = w / k, sh = h / k
  ctx.drawImage(img, (img.width - sw) / 2, (img.height - sh) / 2, sw, sh, x, y, w, h)
}

async function drawLogo(ctx: C2, b: Business | undefined, x: number, y: number, s: number, bg: string) {
  const img = await loadImage(b?.logo)
  if (!img) return
  ctx.save(); rounded(ctx, x, y, s, s, s * 0.22); ctx.fillStyle = mix(bg, inkOn(bg), 0.08); ctx.fill(); ctx.clip()
  ctx.drawImage(img, x, y, s, s); ctx.restore()
}

/** Draws a post design and returns it as a PNG data URL. */
export async function renderDesign(d: Design, brand: BrandKit, b: Business | undefined, scale = 1): Promise<string> {
  await loadFonts(b, brand)
  const { w, h } = SIZES[d.size]
  const cv = document.createElement('canvas'); cv.width = Math.round(w * scale); cv.height = Math.round(h * scale)
  const ctx = cv.getContext('2d')!; ctx.scale(scale, scale)
  const p = palette(brand, d.scheme)
  const head = brand.headFont, body = brand.bodyFont
  const pad = Math.round(Math.min(w, h) * 0.08)
  const site = (b?.website?.url || '').replace(/^https?:\/\//, '').replace(/^www\./, '').replace(/\/$/, '')
  ctx.fillStyle = p.bg; ctx.fillRect(0, 0, w, h)
  // A picture made in Canva is the whole design: fill the size with it (cropping the edges if the shape differs).
  if (d.image) {
    const img = await loadImage(d.image)
    if (img) { const k = Math.max(w / img.width, h / img.height); ctx.drawImage(img, (w - img.width * k) / 2, (h - img.height * k) / 2, img.width * k, img.height * k); return cv.toDataURL('image/png') }
  }
  const photo = await loadImage(d.photo)
  const photo2 = await loadImage(d.photo2)
  const footer = async (ink: string, bg: string) => {
    const s = Math.round(Math.min(w, h) * 0.085)
    await drawLogo(ctx, b, pad, h - pad - s, s, bg)
    ctx.font = font(600, Math.round(s * 0.36), body); ctx.fillStyle = ink; ctx.textBaseline = 'middle'; ctx.textAlign = 'left'
    ctx.fillText(b?.name || '', pad + (b?.logo ? s + s * 0.3 : 0), h - pad - s / 2 - (site ? s * 0.18 : 0))
    if (site) { ctx.font = font(400, Math.round(s * 0.3), body); ctx.globalAlpha = 0.8; ctx.fillText(site, pad + (b?.logo ? s + s * 0.3 : 0), h - pad - s / 2 + s * 0.24); ctx.globalAlpha = 1 }
  }
  const innerW = w - pad * 2
  const big = Math.round(Math.min(w, h) * 0.11)

  switch (d.template) {
    case 'offer': {
      ctx.fillStyle = p.soft; ctx.beginPath(); ctx.arc(w * 0.85, h * 0.2, Math.min(w, h) * 0.38, 0, Math.PI * 2); ctx.fill()
      const tagH = Math.round(big * 0.7)
      ctx.font = font(700, Math.round(tagH * 0.5), body)
      const tag = 'SPECIAL OFFER'; const tw = ctx.measureText(tag).width + tagH
      rounded(ctx, pad, pad, tw, tagH, tagH / 2); ctx.fillStyle = p.accent; ctx.fill()
      ctx.fillStyle = p.accentInk; ctx.textBaseline = 'middle'; ctx.fillText(tag, pad + tagH / 2, pad + tagH / 2)
      const used = fitText(ctx, d.headline, pad, pad + tagH * 1.8, innerW, h * 0.45, { size: Math.round(big * 1.25), min: 36, weight: 800, fam: head, color: p.ink, lh: 1.05 })
      fitText(ctx, d.sub, pad, pad + tagH * 1.8 + used + big * 0.4, innerW, h * 0.18, { size: Math.round(big * 0.42), min: 20, weight: 500, fam: body, color: p.ink })
      await footer(p.ink, p.bg)
      break
    }
    case 'tip': {
      ctx.font = font(800, Math.round(big * 2.6), head); ctx.fillStyle = p.accent; ctx.globalAlpha = 0.9; ctx.textBaseline = 'top'; ctx.textAlign = 'left'
      ctx.fillText('“', pad - big * 0.15, pad - big * 0.6); ctx.globalAlpha = 1
      const used = fitText(ctx, d.headline, pad, pad + big * 1.3, innerW, h * 0.15, { size: Math.round(big * 0.6), min: 24, weight: 800, fam: head, color: p.accent, maxLines: 2 })
      fitText(ctx, d.sub || d.headline, pad, pad + big * 1.5 + used, innerW, h * 0.48, { size: Math.round(big * 0.62), min: 24, weight: 600, fam: body, color: p.ink, lh: 1.25 })
      await footer(p.ink, p.bg)
      break
    }
    case 'quote': {
      for (let i = 0; i < 5; i++) star(ctx, pad + i * big * 0.75 + big * 0.3, pad + big * 0.4, big * 0.32, p.accent)
      const used = fitText(ctx, d.headline, pad, pad + big * 1.2, innerW, h * 0.4, { size: Math.round(big * 1.05), min: 32, weight: 800, fam: head, color: p.ink, lh: 1.08 })
      fitText(ctx, d.sub, pad, pad + big * 1.5 + used, innerW, h * 0.2, { size: Math.round(big * 0.45), min: 20, weight: 500, fam: body, color: p.ink })
      await footer(p.ink, p.bg)
      break
    }
    case 'event': {
      ctx.fillStyle = p.accent; ctx.fillRect(0, 0, w, Math.round(h * 0.06))
      const used = fitText(ctx, d.headline, pad, pad + h * 0.06, innerW, h * 0.42, { size: Math.round(big * 1.3), min: 36, weight: 800, fam: head, color: p.ink, lh: 1.02 })
      ctx.fillStyle = p.accent; ctx.fillRect(pad, pad + h * 0.06 + used + big * 0.3, big * 1.2, big * 0.12)
      fitText(ctx, d.sub, pad, pad + h * 0.06 + used + big * 0.8, innerW, h * 0.2, { size: Math.round(big * 0.46), min: 20, weight: 500, fam: body, color: p.ink })
      await footer(p.ink, p.bg)
      break
    }
    case 'photo': {
      const ph = Math.round(h * 0.62)
      if (photo) cover(ctx, photo, 0, 0, w, ph)
      else { ctx.fillStyle = p.soft; ctx.fillRect(0, 0, w, ph); ctx.font = font(500, 34, body); ctx.fillStyle = p.ink; ctx.globalAlpha = 0.6; ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.fillText('Add a photo', w / 2, ph / 2); ctx.globalAlpha = 1 }
      ctx.fillStyle = p.accent; ctx.fillRect(0, ph, w, Math.round(h * 0.012))
      const used = fitText(ctx, d.headline, pad, ph + pad * 0.6, innerW, h * 0.13, { size: Math.round(big * 0.75), min: 26, weight: 800, fam: head, color: p.ink, maxLines: 2 })
      fitText(ctx, d.sub, pad, ph + pad * 0.6 + used + 8, innerW, h * 0.07, { size: Math.round(big * 0.36), min: 18, weight: 500, fam: body, color: p.ink, maxLines: 2 })
      if (h - ph > pad * 3.4) await footer(p.ink, p.bg)
      break
    }
    case 'beforeafter': {
      const top = Math.round(h * 0.16)
      fitText(ctx, d.headline, pad, pad * 0.7, innerW, top - pad * 0.7, { size: Math.round(big * 0.7), min: 24, weight: 800, fam: head, color: p.ink, maxLines: 1 })
      const gap = Math.round(pad * 0.3), boxW = (w - pad * 2 - gap) / 2, boxH = h - top - pad * 2.4
      ;[photo, photo2].forEach((img, i) => {
        const x = pad + i * (boxW + gap)
        ctx.save(); rounded(ctx, x, top, boxW, boxH, 24); ctx.clip()
        if (img) cover(ctx, img, x, top, boxW, boxH); else { ctx.fillStyle = p.soft; ctx.fillRect(x, top, boxW, boxH) }
        ctx.restore()
        const lbl = i ? 'AFTER' : 'BEFORE'
        ctx.font = font(800, 30, body); const lw = ctx.measureText(lbl).width + 36
        rounded(ctx, x + 20, top + 20, lw, 52, 26); ctx.fillStyle = i ? p.accent : '#111111'; ctx.fill()
        ctx.fillStyle = i ? p.accentInk : '#FFFFFF'; ctx.textBaseline = 'middle'; ctx.textAlign = 'left'; ctx.fillText(lbl, x + 38, top + 46)
      })
      await footer(p.ink, p.bg)
      break
    }
    case 'announce': {
      ctx.fillStyle = p.accent; ctx.beginPath(); ctx.moveTo(0, h * 0.72); ctx.lineTo(w, h * 0.58); ctx.lineTo(w, h); ctx.lineTo(0, h); ctx.closePath(); ctx.fill()
      ctx.font = font(700, Math.round(big * 0.32), body); ctx.fillStyle = p.ink; ctx.textAlign = 'left'; ctx.textBaseline = 'top'; ctx.globalAlpha = 0.85
      ctx.fillText('NEWS FROM ' + (b?.name || '').toUpperCase(), pad, pad); ctx.globalAlpha = 1
      const used = fitText(ctx, d.headline, pad, pad + big * 0.8, innerW, h * 0.36, { size: Math.round(big * 1.1), min: 34, weight: 800, fam: head, color: p.ink, lh: 1.05 })
      fitText(ctx, d.sub, pad, pad + big * 1.1 + used, innerW, h * 0.14, { size: Math.round(big * 0.42), min: 20, weight: 500, fam: body, color: p.ink })
      await footer(p.accentInk, p.accent)
      break
    }
    default: {
      ctx.fillStyle = p.soft; ctx.fillRect(w * 0.62, 0, w * 0.38, h)
      ctx.fillStyle = p.accent; ctx.fillRect(pad, pad, big * 1.1, big * 0.14)
      const used = fitText(ctx, d.headline, pad, pad + big * 0.6, innerW * 0.92, h * 0.5, { size: Math.round(big * 1.3), min: 36, weight: 800, fam: head, color: p.ink, lh: 1.02 })
      fitText(ctx, d.sub, pad, pad + big * 0.9 + used, innerW * 0.85, h * 0.2, { size: Math.round(big * 0.44), min: 20, weight: 500, fam: body, color: p.ink })
      await footer(p.ink, p.bg)
    }
  }
  return cv.toDataURL('image/png')
}

function star(ctx: C2, cx: number, cy: number, r: number, color: string) {
  ctx.beginPath()
  for (let i = 0; i < 10; i++) { const a = -Math.PI / 2 + (i * Math.PI) / 5; const rr = i % 2 ? r * 0.45 : r; ctx.lineTo(cx + Math.cos(a) * rr, cy + Math.sin(a) * rr) }
  ctx.closePath(); ctx.fillStyle = color; ctx.fill()
}

/** Draws a print flyer and returns it as a PNG data URL (150 dpi). */
export async function renderFlyer(f: Flyer, brand: BrandKit, b: Business | undefined, scale = 1): Promise<string> {
  await loadFonts(b, brand)
  const { w, h } = PAPER[f.size]
  const cv = document.createElement('canvas'); cv.width = Math.round(w * scale); cv.height = Math.round(h * scale)
  const ctx = cv.getContext('2d')!; ctx.scale(scale, scale)
  const p = palette(brand, f.scheme)
  const head = brand.headFont, body = brand.bodyFont
  // Keep words 5 mm from the edge so printers don't cut them off.
  const pad = Math.round(w * 0.07)
  const innerW = w - pad * 2
  const u = w / 100
  ctx.fillStyle = '#FFFFFF'; ctx.fillRect(0, 0, w, h)
  const topH = Math.round(h * (f.photo ? 0.5 : 0.42))
  ctx.fillStyle = p.bg; ctx.fillRect(0, 0, w, topH)
  const photo = await loadImage(f.photo)
  if (photo) { cover(ctx, photo, 0, 0, w, topH); const g = ctx.createLinearGradient(0, topH * 0.35, 0, topH); g.addColorStop(0, 'rgba(0,0,0,0)'); g.addColorStop(1, 'rgba(0,0,0,0.65)'); ctx.fillStyle = g; ctx.fillRect(0, 0, w, topH) }
  const headInk = photo ? '#FFFFFF' : p.ink
  const ls = Math.round(u * 13)
  await drawLogo(ctx, b, pad, pad, ls, p.bg)
  ctx.font = font(700, Math.round(u * 4.2), body); ctx.fillStyle = headInk; ctx.textBaseline = 'middle'; ctx.textAlign = 'left'
  ctx.fillText(b?.name || '', pad + (b?.logo ? ls + u * 3 : 0), pad + ls / 2)
  const hh = topH - pad - ls - pad * 1.2
  const headSize = Math.round(u * 11)
  ctx.font = font(800, headSize, head)
  const lines = wrap(ctx, f.headline, innerW)
  const est = Math.min(hh, lines.length * headSize * 1.05)
  fitText(ctx, f.headline, pad, topH - pad * 0.8 - est, innerW, hh, { size: headSize, min: Math.round(u * 6), weight: 800, fam: head, color: headInk, lh: 1.05 })

  let y = topH + pad * 0.8
  const bullet = Math.round(u * 5.2)
  for (const pt of f.points.slice(0, 4)) {
    ctx.fillStyle = p.accent === '#FFFFFF' ? p.bg : p.accent; ctx.beginPath(); ctx.arc(pad + bullet * 0.4, y + bullet * 0.55, bullet * 0.4, 0, Math.PI * 2); ctx.fill()
    ctx.strokeStyle = inkOn(ctx.fillStyle as string); ctx.lineWidth = u * 0.7; ctx.beginPath(); ctx.moveTo(pad + bullet * 0.22, y + bullet * 0.55); ctx.lineTo(pad + bullet * 0.36, y + bullet * 0.72); ctx.lineTo(pad + bullet * 0.6, y + bullet * 0.38); ctx.stroke()
    const used = fitText(ctx, pt, pad + bullet * 1.2, y + bullet * 0.08, innerW - bullet * 1.2, bullet * 2.3, { size: Math.round(bullet * 0.9), min: Math.round(u * 3.2), weight: 600, fam: body, color: '#1A1A1A', maxLines: 2 })
    y += Math.max(bullet * 1.15, used) + u * 2.4
  }
  const qrS = Math.round(Math.min(w * 0.3, h * 0.17))
  const bottom = h - pad
  if (f.offer) {
    const oh = Math.round(u * 15)
    const oy = Math.min(y + u * 2, bottom - qrS - oh - u * 4)
    rounded(ctx, pad, oy, innerW, oh, u * 3); ctx.fillStyle = p.accent === '#FFFFFF' ? p.bg : p.accent; ctx.fill()
    fitText(ctx, f.offer, pad + u * 4, oy + u * 3, innerW - u * 8, oh - u * 6, { size: Math.round(u * 6), min: Math.round(u * 3.2), weight: 800, fam: head, color: inkOn(ctx.fillStyle as string), align: 'center', maxLines: 2 })
  }
  const qx = w - pad - qrS, qy = bottom - qrS
  if (f.qr) {
    try {
      const data = await QRCode.toDataURL(f.qr, { margin: 1, width: qrS * 2, errorCorrectionLevel: 'M', color: { dark: '#111111', light: '#FFFFFF' } })
      const qi = await loadImage(data)
      if (qi) ctx.drawImage(qi, qx, qy, qrS, qrS)
      ctx.font = font(600, Math.round(u * 2.8), body); ctx.fillStyle = '#333333'; ctx.textAlign = 'center'; ctx.textBaseline = 'bottom'
      ctx.fillText('Scan me', qx + qrS / 2, qy - u)
    } catch { /* bad link: the manager flags it */ }
  }
  const cw = f.qr ? innerW - qrS - u * 4 : innerW
  ctx.textAlign = 'left'
  fitText(ctx, f.contact, pad, qy + u, cw, qrS - u * 2, { size: Math.round(u * 4.6), min: Math.round(u * 2.8), weight: 700, fam: body, color: '#111111', lh: 1.3 })
  return cv.toDataURL('image/png')
}

/** Saves a picture to the computer (the desktop app asks where). */
export function download(dataUrl: string, name: string) {
  const a = document.createElement('a'); a.href = dataUrl; a.download = name; document.body.appendChild(a); a.click(); a.remove()
}
export const fileName = (s: string, ext: string) => `${s.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '').slice(0, 40) || 'design'}.${ext}`
