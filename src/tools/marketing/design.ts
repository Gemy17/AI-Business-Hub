import { createElement } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { CalendarDays, Camera, Lightbulb, Megaphone, Quote, Sparkles, Tag, type LucideIcon } from 'lucide-react'
import type { Business } from '@/lib/types'
import type { BrandKit, Design } from './store'
import { SIZES, contrast, cover, font, inkOn, loadFonts, loadImage, mix, palette, rounded, star, wrap, type C2 } from './draw'

/*
 * Post pictures, drawn with the browser's canvas in the business's own colours, fonts, logo and website photo.
 * Each template is a proper layout: a top bar with the logo, a label, a big headline with one word picked out,
 * supporting text and a button-style call to action, over layered shapes. Free: nothing leaves the computer.
 */

const ICON: Record<string, LucideIcon> = { offer: Tag, tip: Lightbulb, quote: Quote, event: CalendarDays, announce: Megaphone, photo: Camera, headline: Sparkles, beforeafter: Camera }
const LABEL: Record<string, string> = { offer: 'Special offer', tip: 'Quick tip', quote: 'Happy customer', event: 'Coming up', announce: 'News', photo: '', headline: '', beforeafter: 'Before & after' }

const iconCache = new Map<string, Promise<HTMLImageElement | null>>()
function iconImage(Icon: LucideIcon, color: string, stroke = 1.6) {
  const key = `${Icon.displayName}|${color}|${stroke}`
  if (!iconCache.has(key)) {
    const svg = renderToStaticMarkup(createElement(Icon, { size: 256, color, strokeWidth: stroke }))
    iconCache.set(key, loadImage('data:image/svg+xml;charset=utf-8,' + encodeURIComponent(svg.includes('xmlns') ? svg : svg.replace('<svg', '<svg xmlns="http://www.w3.org/2000/svg"'))))
  }
  return iconCache.get(key)!
}

const alpha = (hex: string, a: number) => { const n = parseInt(hex.replace('#', ''), 16); return `rgba(${(n >> 16) & 255},${(n >> 8) & 255},${n & 255},${a})` }
const darker = (hex: string, t: number) => mix(hex, '#000000', t)
const siteOf = (b?: Business) => (b?.website?.url || '').replace(/^https?:\/\//, '').replace(/^www\./, '').replace(/\/.*$/, '')

/** Lays the headline out in lines that fit, largest size first. */
function fitLines(ctx: C2, text: string, maxW: number, maxH: number, size: number, min: number, fam: string, weight = 800, lh = 1.04, maxLines = 4) {
  for (let s = size; s >= min; s -= 2) {
    ctx.font = font(weight, s, fam)
    const lines = wrap(ctx, text, maxW)
    if (lines.length <= maxLines && lines.length * s * lh <= maxH) return { lines, size: s, h: lines.length * s * lh }
  }
  ctx.font = font(weight, min, fam)
  const lines = wrap(ctx, text, maxW).slice(0, maxLines)
  return { lines, size: min, h: lines.length * min * lh }
}

/** Draws headline lines; the last word is in the highlight colour when that is readable. */
function drawHeadline(ctx: C2, t: ReturnType<typeof fitLines>, x: number, y: number, ink: string, hi: string | null, fam: string, align: CanvasTextAlign = 'left', w = 0, lh = 1.04) {
  ctx.textBaseline = 'top'; ctx.textAlign = 'left'
  ctx.font = font(800, t.size, fam)
  t.lines.forEach((line, i) => {
    const last = i === t.lines.length - 1 && hi && t.lines.join(' ').split(' ').length > 1
    const words = line.split(' ')
    const lead = last && words.length > 1 ? words.slice(0, -1).join(' ') + ' ' : last ? '' : line
    const tail = last ? words[words.length - 1] : ''
    const full = ctx.measureText(line).width
    const sx = align === 'center' ? x + (w - full) / 2 : x
    ctx.fillStyle = ink; ctx.fillText(lead, sx, y + i * t.size * lh)
    if (tail) { ctx.fillStyle = hi!; ctx.fillText(tail, sx + ctx.measureText(lead).width, y + i * t.size * lh) }
  })
}

function para(ctx: C2, text: string, x: number, y: number, maxW: number, size: number, fam: string, color: string, maxLines = 3, align: CanvasTextAlign = 'left', w = 0, weight = 500) {
  if (!text) return 0
  ctx.font = font(weight, size, fam); ctx.fillStyle = color; ctx.textBaseline = 'top'; ctx.textAlign = align
  const lines = wrap(ctx, text, maxW).slice(0, maxLines)
  const ax = align === 'center' ? x + w / 2 : x
  lines.forEach((l, i) => ctx.fillText(l, ax, y + i * size * 1.35))
  return lines.length * size * 1.35
}

function pill(ctx: C2, text: string, x: number, y: number, size: number, bg: string, ink: string, fam: string, align: 'left' | 'center' = 'left', w = 0, upper = true) {
  const t = upper ? text.toUpperCase() : text
  ctx.font = font(700, size, fam)
  ;(ctx as C2 & { letterSpacing?: string }).letterSpacing = upper ? `${size * 0.08}px` : '0px'
  // Some canvases ignore letter spacing when measuring, so allow for it on top.
  const pw = ctx.measureText(t).width + size * 2.2 + (upper ? t.length * size * 0.08 : 0), ph = size * 2.3
  const px = align === 'center' ? x + (w - pw) / 2 : x
  rounded(ctx, px, y, pw, ph, ph / 2); ctx.fillStyle = bg; ctx.fill()
  ctx.fillStyle = ink; ctx.textBaseline = 'middle'; ctx.textAlign = 'left'
  ctx.fillText(t, px + size * 1.1, y + ph / 2 + 1)
  ;(ctx as C2 & { letterSpacing?: string }).letterSpacing = '0px'
  return { w: pw, h: ph }
}

async function logoBadge(ctx: C2, b: Business | undefined, x: number, y: number, s: number, ink: string, fam: string, onDark: boolean) {
  const img = await loadImage(b?.logo)
  let tx = x
  if (img) {
    ctx.save(); rounded(ctx, x, y, s, s, s * 0.26); ctx.fillStyle = '#FFFFFF'; ctx.fill(); ctx.clip()
    const k = Math.min(s / img.width, s / img.height) * 0.86
    ctx.drawImage(img, x + (s - img.width * k) / 2, y + (s - img.height * k) / 2, img.width * k, img.height * k)
    ctx.restore()
    if (onDark) { ctx.strokeStyle = alpha('#FFFFFF', 0.25); ctx.lineWidth = 2; rounded(ctx, x, y, s, s, s * 0.26); ctx.stroke() }
    tx = x + s + s * 0.32
  }
  ctx.font = font(700, s * 0.36, fam); ctx.fillStyle = ink; ctx.textBaseline = 'middle'; ctx.textAlign = 'left'
  ctx.fillText(b?.name || '', tx, y + s / 2)
}

function dots(ctx: C2, x: number, y: number, cols: number, rows: number, gap: number, r: number, color: string) {
  ctx.fillStyle = color
  for (let i = 0; i < cols; i++) for (let j = 0; j < rows; j++) { ctx.beginPath(); ctx.arc(x + i * gap, y + j * gap, r, 0, Math.PI * 2); ctx.fill() }
}

function paraH(ctx: C2, text: string, maxW: number, size: number, fam: string, maxLines: number) {
  if (!text) return 0
  ctx.font = font(500, size, fam)
  return Math.min(maxLines, wrap(ctx, text, maxW).length) * size * 1.35
}

/** Draws a post design and returns it as a PNG data URL. */
export async function renderDesign(d: Design, brand: BrandKit, b: Business | undefined, scale = 1): Promise<string> {
  await loadFonts(b, brand)
  const { w, h } = SIZES[d.size]
  const cv = document.createElement('canvas'); cv.width = Math.round(w * scale); cv.height = Math.round(h * scale)
  const ctx = cv.getContext('2d')!; ctx.scale(scale, scale)
  const p = palette(brand, d.scheme)
  const head = brand.headFont, body = brand.bodyFont
  const m = Math.min(w, h), u = m / 100
  const pad = Math.round(u * 7.5)
  const innerW = w - pad * 2
  const site = siteOf(b)
  const cta = d.cta || (site ? site : '')
  const tall = h / w > 1.2, wide = w / h > 1.5

  // A finished picture (the owner's own, or from Canva) is the whole design.
  if (d.image) {
    const img = await loadImage(d.image)
    if (img) { ctx.fillStyle = '#fff'; ctx.fillRect(0, 0, w, h); const k = Math.max(w / img.width, h / img.height); ctx.drawImage(img, (w - img.width * k) / 2, (h - img.height * k) / 2, img.width * k, img.height * k); return cv.toDataURL('image/png') }
  }

  const hero = b?.brand?.design?.heroImage || undefined
  const photo = await loadImage(d.photo || (d.template === 'photo' ? hero : undefined))
  const photo2 = await loadImage(d.photo2)
  const hiOn = (bg: string) => (contrast(p.accent, bg) >= 2.2 && p.accent.toLowerCase() !== bg.toLowerCase() ? p.accent : null)

  // Background: a soft gradient of the main colour with layered shapes.
  const bgFill = (base: string) => {
    const g = ctx.createLinearGradient(0, 0, w, h); g.addColorStop(0, mix(base, '#FFFFFF', inkOn(base) === '#FFFFFF' ? 0.06 : 0)); g.addColorStop(1, darker(base, inkOn(base) === '#FFFFFF' ? 0.22 : 0.06))
    ctx.fillStyle = g; ctx.fillRect(0, 0, w, h)
  }
  const shapes = (_base: string, ink: string) => {
    ctx.save()
    ctx.fillStyle = alpha(ink, 0.06); ctx.beginPath(); ctx.arc(w * 0.92, h * 0.12, m * 0.42, 0, Math.PI * 2); ctx.fill()
    ctx.strokeStyle = alpha(ink, 0.09); ctx.lineWidth = u * 1.2; ctx.beginPath(); ctx.arc(w * 0.92, h * 0.12, m * 0.56, 0, Math.PI * 2); ctx.stroke()
    ctx.fillStyle = alpha(ink, 0.05); ctx.beginPath(); ctx.arc(w * 0.02, h * 1.02, m * 0.34, 0, Math.PI * 2); ctx.fill()
    dots(ctx, w - pad - u * 14, h - pad - u * 30, 5, 4, u * 3.6, u * 0.55, alpha(ink, 0.18))
    ctx.restore()
  }
  const bigIcon = async (ink: string, x: number, y: number, s: number, a: number) => {
    const img = await iconImage(ICON[d.template] || Sparkles, ink, 1.4)
    if (img) { ctx.globalAlpha = a; ctx.drawImage(img, x, y, s, s); ctx.globalAlpha = 1 }
  }
  const footer = (ink: string, btnBg: string, btnInk: string) => {
    const fs = u * 3.4
    const y = h - pad - fs * 2.3
    let used = 0
    if (cta) used = pill(ctx, cta, pad, y, fs, btnBg, btnInk, body, 'left', 0, false).w
    if (site && cta !== site) { ctx.font = font(600, fs * 0.92, body); ctx.fillStyle = alpha(ink === '#FFFFFF' ? '#FFFFFF' : '#111111', 0.75); ctx.textAlign = 'right'; ctx.textBaseline = 'middle'; ctx.fillText(site, w - pad, y + fs * 1.15); void used }
  }
  const top = async (ink: string, onDark: boolean) => logoBadge(ctx, b, pad, pad, u * 9, ink, body, onDark)
  const footerTop = h - pad - u * 3.4 * 2.3 - u * 4

  switch (d.template) {
    case 'photo': {
      if (photo) {
        cover(ctx, photo, 0, 0, w, h)
        const g = ctx.createLinearGradient(0, h * 0.25, 0, h); g.addColorStop(0, 'rgba(0,0,0,0)'); g.addColorStop(0.55, 'rgba(0,0,0,0.55)'); g.addColorStop(1, 'rgba(0,0,0,0.85)')
        ctx.fillStyle = g; ctx.fillRect(0, 0, w, h)
        const gt = ctx.createLinearGradient(0, 0, 0, h * 0.25); gt.addColorStop(0, 'rgba(0,0,0,0.45)'); gt.addColorStop(1, 'rgba(0,0,0,0)'); ctx.fillStyle = gt; ctx.fillRect(0, 0, w, h * 0.25)
        await top('#FFFFFF', true)
        const sub = d.sub && d.sub !== b?.name ? d.sub : ''
        ctx.font = font(500, u * 4, body)
        const subH = sub ? Math.min(2, wrap(ctx, sub, innerW).length) * u * 4 * 1.35 : 0
        const t = fitLines(ctx, d.headline, innerW, h * 0.3, u * 11, u * 6, head)
        const yb = h - pad - u * 8 - u * 4 - subH - t.h
        ctx.fillStyle = p.accent; ctx.fillRect(pad, yb - u * 3.2, u * 10, u * 1)
        drawHeadline(ctx, t, pad, yb, '#FFFFFF', contrast(p.accent, '#000000') > 4 ? p.accent : null, head)
        para(ctx, sub, pad, yb + t.h + u * 2, innerW, u * 4, body, alpha('#FFFFFF', 0.88), 2)
        footer('#FFFFFF', p.accent, p.accentInk)
        break
      }
      // No photo yet: fall through to the headline layout.
    }
    // eslint-disable-next-line no-fallthrough
    case 'headline':
    case 'announce':
    default: {
      bgFill(p.bg); shapes(p.bg, p.ink)
      await bigIcon(p.ink, w - pad - u * 30, wide ? pad : h * 0.36, u * 30, 0.07)
      await top(p.ink, p.ink === '#FFFFFF')
      let y = pad + u * 9 + u * (tall ? 16 : 8)
      const label = LABEL[d.template] || ''
      if (label) { y += pill(ctx, label, pad, y, u * 2.6, p.accent, p.accentInk, body).h + u * 3.5 }
      const subH = paraH(ctx, d.sub, innerW * 0.86, u * 4.3, body, tall ? 4 : 2)
      const t = fitLines(ctx, d.headline, wide ? innerW * 0.8 : innerW * 0.92, Math.min(h * (tall ? 0.38 : 0.36), footerTop - y - subH - u * 3), u * 13, u * 5, head)
      drawHeadline(ctx, t, pad, y, p.ink, hiOn(p.bg), head)
      y += t.h + u * 3
      para(ctx, d.sub, pad, y, innerW * 0.86, u * 4.3, body, alpha(p.ink === '#FFFFFF' ? '#FFFFFF' : '#111111', 0.82), tall ? 4 : 2)
      footer(p.ink, p.accent, p.accentInk)
      break
    }
    case 'offer': {
      bgFill(p.bg); shapes(p.bg, p.ink)
      await top(p.ink, p.ink === '#FFFFFF')
      const cy = pad + u * 15, cH = h - cy - pad - u * 12
      const cx = pad, cW = innerW
      ctx.save(); ctx.shadowColor = 'rgba(0,0,0,0.18)'; ctx.shadowBlur = u * 4; ctx.shadowOffsetY = u * 1.2
      rounded(ctx, cx, cy, cW, cH, u * 4); ctx.fillStyle = '#FFFFFF'; ctx.fill(); ctx.restore()
      // ticket notches and a tear line
      const ty = cy + cH * 0.7
      ctx.fillStyle = darker(p.bg, 0.1); ;[cx, cx + cW].forEach((x) => { ctx.beginPath(); ctx.arc(x, ty, u * 3, 0, Math.PI * 2); ctx.fill() })
      ctx.strokeStyle = '#D6D6D6'; ctx.lineWidth = u * 0.4; ctx.setLineDash([u * 1.6, u * 1.4]); ctx.beginPath(); ctx.moveTo(cx + u * 5, ty); ctx.lineTo(cx + cW - u * 5, ty); ctx.stroke(); ctx.setLineDash([])
      const acc = contrast(p.accent, '#FFFFFF') >= 2.5 ? p.accent : contrast(p.bg, '#FFFFFF') >= 2.5 ? p.bg : '#111111'
      pill(ctx, 'Special offer', cx + u * 6, cy + u * 6, u * 2.5, acc, inkOn(acc), body)
      await bigIcon(acc, cx + cW - u * 19, cy + u * 3, u * 15, 0.12)
      const t = fitLines(ctx, d.headline, cW - u * 12, ty - cy - u * 22, u * 12, u * 6, head, 800, 1.02, 3)
      drawHeadline(ctx, t, cx + u * 6, cy + u * 16, '#111111', acc === '#111111' ? null : acc, head, 'left', 0, 1.02)
      para(ctx, d.sub, cx + u * 6, ty + u * 4, cW - u * 12, u * 3.8, body, '#444444', 2)
      footer(p.ink, p.accent === '#FFFFFF' ? '#111111' : p.accent, p.accent === '#FFFFFF' ? '#FFFFFF' : p.accentInk)
      break
    }
    case 'tip': {
      const base = mix(p.bg, '#FFFFFF', inkOn(p.bg) === '#FFFFFF' ? 0.9 : 0.4)
      ctx.fillStyle = base; ctx.fillRect(0, 0, w, h)
      ctx.fillStyle = p.bg; ctx.fillRect(0, 0, w, u * 2.2)
      dots(ctx, w - pad - u * 14, pad + u * 14, 5, 4, u * 3.6, u * 0.55, alpha('#111111', 0.12))
      await top('#111111', false)
      const acc = contrast(p.bg, base) >= 2.2 ? p.bg : contrast(p.accent, base) >= 2.2 ? p.accent : '#111111'
      const cs = u * 15, y0 = pad + u * 9 + u * (tall ? 18 : 9)
      ctx.fillStyle = acc; ctx.beginPath(); ctx.arc(pad + cs / 2, y0 + cs / 2, cs / 2, 0, Math.PI * 2); ctx.fill()
      const ic = await iconImage(Lightbulb, inkOn(acc), 2)
      if (ic) ctx.drawImage(ic, pad + cs * 0.22, y0 + cs * 0.22, cs * 0.56, cs * 0.56)
      ctx.font = font(800, u * 4.2, head); ctx.fillStyle = acc; ctx.textBaseline = 'middle'; ctx.textAlign = 'left'
      ctx.fillText((d.headline || 'Quick tip').toUpperCase(), pad + cs + u * 4, y0 + cs / 2)
      const t = fitLines(ctx, d.sub || d.headline, innerW, h - y0 - cs - pad - u * 20, u * 7.5, u * 4.4, head, 700, 1.18, 6)
      drawHeadline(ctx, t, pad, y0 + cs + u * 6, '#111111', null, head, 'left', 0, 1.18)
      footer('#111111', acc, inkOn(acc))
      break
    }
    case 'quote': {
      const base = mix(p.bg, '#FFFFFF', inkOn(p.bg) === '#FFFFFF' ? 0.92 : 0.5)
      ctx.fillStyle = base; ctx.fillRect(0, 0, w, h)
      const acc = contrast(p.bg, base) >= 2.2 ? p.bg : contrast(p.accent, base) >= 2.2 ? p.accent : '#111111'
      ctx.fillStyle = alpha(acc, 0.1); ctx.beginPath(); ctx.arc(w, 0, m * 0.5, 0, Math.PI * 2); ctx.fill()
      await top('#111111', false)
      const qy = pad + u * (tall ? 22 : 14)
      const qi = await iconImage(Quote, acc, 2.2)
      if (qi) ctx.drawImage(qi, pad - u * 1, qy - u * 2, u * 14, u * 14)
      const sy = qy + u * 18
      for (let i = 0; i < 5; i++) star(ctx, pad + u * 3 + i * u * 7, sy, u * 2.8, '#F5B301')
      const t = fitLines(ctx, d.headline, innerW, h * 0.34, u * 9.5, u * 5, head, 800, 1.1, 5)
      drawHeadline(ctx, t, pad, sy + u * 6, '#111111', null, head, 'left', 0, 1.1)
      para(ctx, d.sub ? '— ' + d.sub : '', pad, sy + u * 9 + t.h, innerW, u * 3.8, body, '#555555', 2, 'left', 0, 600)
      footer('#111111', acc, inkOn(acc))
      break
    }
    case 'event': {
      bgFill(p.bg); shapes(p.bg, p.ink)
      await top(p.ink, p.ink === '#FFFFFF')
      const bs = u * (wide ? 12 : 15), by = pad + u * 9 + u * (tall ? 16 : 5)
      ctx.save(); ctx.shadowColor = 'rgba(0,0,0,0.15)'; ctx.shadowBlur = u * 2
      rounded(ctx, pad, by, bs, bs, u * 3); ctx.fillStyle = '#FFFFFF'; ctx.fill(); ctx.restore()
      rounded(ctx, pad, by, bs, bs * 0.3, u * 3); ctx.fillStyle = p.accent === '#FFFFFF' ? '#E53935' : p.accent; ctx.fill(); ctx.fillRect(pad, by + bs * 0.18, bs, bs * 0.12)
      const ic = await iconImage(CalendarDays, '#111111', 1.8)
      if (ic) ctx.drawImage(ic, pad + bs * 0.27, by + bs * 0.38, bs * 0.46, bs * 0.46)
      const y = by + bs + u * 5
      pill(ctx, 'Coming up', pad, y, u * 2.5, p.accent, p.accentInk, body)
      const subH = paraH(ctx, d.sub, innerW * 0.86, u * 4.2, body, 2)
      const t = fitLines(ctx, d.headline, innerW * 0.92, Math.min(h * 0.3, footerTop - y - u * 12 - subH), u * 13, u * 5, head)
      drawHeadline(ctx, t, pad, y + u * 9, p.ink, hiOn(p.bg), head)
      para(ctx, d.sub, pad, y + u * 12 + t.h, innerW * 0.86, u * 4.2, body, alpha(p.ink === '#FFFFFF' ? '#FFFFFF' : '#111111', 0.82), 2)
      footer(p.ink, p.accent, p.accentInk)
      break
    }
    case 'beforeafter': {
      bgFill(p.bg)
      await top(p.ink, p.ink === '#FFFFFF')
      const t = fitLines(ctx, d.headline, innerW, u * 16, u * 8, u * 5, head, 800, 1.04, 2)
      drawHeadline(ctx, t, pad, pad + u * 13, p.ink, hiOn(p.bg), head)
      const tp = pad + u * 15 + t.h, gap = u * 2.5
      const vertical = tall
      const boxW = vertical ? innerW : (innerW - gap) / 2, boxH = vertical ? (h - tp - pad - u * 12 - gap) / 2 : h - tp - pad - u * 12
      ;[photo, photo2].forEach((img, i) => {
        const x = vertical ? pad : pad + i * (boxW + gap), y = vertical ? tp + i * (boxH + gap) : tp
        ctx.save(); rounded(ctx, x, y, boxW, boxH, u * 3); ctx.clip()
        if (img) cover(ctx, img, x, y, boxW, boxH); else { ctx.fillStyle = alpha(p.ink, 0.1); ctx.fillRect(x, y, boxW, boxH); ctx.font = font(500, u * 3.2, body); ctx.fillStyle = alpha(p.ink, 0.6); ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.fillText(i ? 'Add the after photo' : 'Add the before photo', x + boxW / 2, y + boxH / 2) }
        ctx.restore()
        pill(ctx, i ? 'After' : 'Before', x + u * 2.5, y + u * 2.5, u * 2.6, i ? p.accent : '#111111', i ? p.accentInk : '#FFFFFF', body)
      })
      footer(p.ink, p.accent, p.accentInk)
      break
    }
  }
  return cv.toDataURL('image/png')
}
