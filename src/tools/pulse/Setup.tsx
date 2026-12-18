import { desktop } from '@/lib/system'
import { useEffect, useState } from 'react'
import { motion } from 'framer-motion'
import { CloudOff, Loader2 } from 'lucide-react'
import { Button } from '@/components/ui/Button'
import { useStore } from '@/lib/store'
import { useAccess } from '@/lib/access'
import { managerOn } from '@/lib/managers'
import { buildTheme, textOn } from '@/lib/theme'
import type { Business } from '@/lib/types'
import { useSupport } from '@/tools/support/api'
import { api, blankConfig, DEFAULT_FEATURES, configOf, DEFAULT_STYLE, saveSite, useVp, type PulseConfig, type PulseSite, type PulseStyle } from './api'
import { suggestConfig } from './suggest'
import { refine, type ManagerCtx } from './manager'

const hexOk = (h?: string | null): h is string => !!h && /^#[\da-f]{6}$/i.test(h)
const rgb = (h: string) => { const n = parseInt(h.slice(1), 16); return [n >> 16, (n >> 8) & 255, n & 255] as const }
const satOf = (h: string) => { const c = rgb(h); const mx = Math.max(...c), mn = Math.min(...c); return mx ? (mx - mn) / mx : 0 }
const lumOf = (h: string) => { const [r, g, b] = rgb(h); return (0.299 * r + 0.587 * g + 0.114 * b) / 255 }

/** Shrinks the logo but keeps it a PNG, so its see-through background and real colours stay. */
export function logoPng(dataUrl: string, maxW = 600): Promise<{ url: string; light: boolean } | null> {
  return new Promise((resolve) => {
    const img = new Image()
    img.onload = () => {
      const k = Math.min(1, maxW / img.naturalWidth)
      const c = document.createElement('canvas')
      c.width = Math.max(1, Math.round(img.naturalWidth * k)); c.height = Math.max(1, Math.round(img.naturalHeight * k))
      const g = c.getContext('2d'); if (!g) return resolve(null)
      g.drawImage(img, 0, 0, c.width, c.height)
      // Cut off empty or plain margins so the logo fills its band instead of sitting small in the middle.
      try {
        const W = c.width, H = c.height, px = g.getImageData(0, 0, W, H).data
        const bg = [px[0]!, px[1]!, px[2]!, px[3]!]
        const empty = (i: number) => px[i + 3]! < 24 || (bg[3]! > 200 && Math.abs(px[i]! - bg[0]!) + Math.abs(px[i + 1]! - bg[1]!) + Math.abs(px[i + 2]! - bg[2]!) < 30)
        let x0 = W, y0 = H, x1 = -1, y1 = -1
        for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) if (!empty((y * W + x) * 4)) { if (x < x0) x0 = x; if (x > x1) x1 = x; if (y < y0) y0 = y; if (y > y1) y1 = y }
        if (x1 > x0 && y1 > y0 && (x1 - x0 + 1) * (y1 - y0 + 1) < W * H * 0.95) {
          const cw = x1 - x0 + 1, ch = y1 - y0 + 1, part = g.getImageData(x0, y0, cw, ch)
          c.width = cw; c.height = ch; g.putImageData(part, 0, 0)
        }
      } catch { /* a logo from another site can't be read; keep it as it is */ }
      // Is the logo mostly white or very light? Then it needs a coloured band behind it, like on the website.
      let sum = 0, n = 0
      try {
        const d = g.getImageData(0, 0, c.width, c.height).data
        for (let i = 0; i < d.length; i += 16) if (d[i + 3]! > 160) { sum += (0.299 * d[i]! + 0.587 * d[i + 1]! + 0.114 * d[i + 2]!) / 255; n++ }
      } catch { /* fine */ }
      // The server keeps logos under 400 KB, so shrink a big one until it fits.
      let url = c.toDataURL('image/png')
      for (let i = 0; i < 4 && url.length > 380_000; i++) {
        const d = document.createElement('canvas'); d.width = Math.round(c.width * 0.7); d.height = Math.round(c.height * 0.7)
        d.getContext('2d')?.drawImage(c, 0, 0, d.width, d.height); c.width = d.width; c.height = d.height; c.getContext('2d')?.drawImage(d, 0, 0)
        url = c.toDataURL('image/png')
      }
      resolve({ url, light: n > 0 && sum / n > 0.72 })
    }
    img.onerror = () => resolve(null)
    img.src = dataUrl
  })
}

/** The website's wide header logo, read once from the live front page and kept. */
async function wordmark(url?: string): Promise<string> {
  if (!url) return ''
  const st = useVp.getState()
  if (st.wordmark && st.wordmarkFor === url) return st.wordmark
  if (!desktop?.siteWordmark) return ''
  try {
    const r = await desktop.siteWordmark(url)
    if (r.ok && r.result) { useVp.getState().set({ wordmark: r.result, wordmarkFor: url }); return r.result }
  } catch { /* use the saved logo */ }
  return ''
}

/**
 * The pop-up's look, taken from the business's real website (no AI): its own button colour and button text,
 * its body text colour, its header colour behind the full logo, and its fonts, on a clean white window.
 */
export async function brandStyle(b?: Business): Promise<PulseStyle> {
  const s: PulseStyle = { ...DEFAULT_STYLE }
  const brand = b?.brand
  const d = brand?.design
  const theme = brand ? buildTheme(brand) : null
  // Buttons the site really uses, scored like the Hub's theme (near the top and colourful count more).
  const score: Record<string, number> = {}
  for (const x of d?.buttons ?? []) if (hexOk(x.bg) && satOf(x.bg) > 0.25) score[x.bg.toLowerCase()] = (score[x.bg.toLowerCase()] ?? 0) + (x.top ? 3 : 1)
  const buttons = Object.entries(score).sort((x, y) => y[1] - x[1]).map(([c]) => c)
  const header = hexOk(d?.header?.bg) && satOf(d!.header!.bg) > 0.25 ? d!.header!.bg.toLowerCase() : ''
  // The brand's main colour: the header colour when the site has a coloured header and buttons in it, else its main button.
  const main = header && (buttons.includes(header) || !buttons.length) ? header : buttons[0] || header || brand?.accent || brand?.colors?.find((c) => hexOk(c) && satOf(c) > 0.25) || s.accent
  s.accent = main
  const btn = d?.buttons.find((x) => x.bg?.toLowerCase() === main && hexOk(x.ink))
  s.accent_ink = btn?.ink ?? textOn(main)
  // Body text: the darkest text the site puts on white or near-white.
  const inks = Object.entries(d?.pairs ?? {}).filter(([k]) => { const [bg, ink] = k.split('|'); return hexOk(bg) && hexOk(ink) && lumOf(bg!) > 0.9 && lumOf(ink!) < 0.35 }).sort((x, y) => y[1] - x[1]).map(([k]) => k.split('|')[1]!)
  s.ink = inks[0] ?? theme?.light.sInk ?? s.ink
  s.muted = '#' + rgb(s.ink).map((v) => Math.round(v + (255 - v) * 0.32).toString(16).padStart(2, '0')).join('')
  s.bg = '#FFFFFF'
  if (theme) s.radius = Math.min(20, Math.max(6, theme.radius))
  s.font = d?.bodyFont?.family || brand?.font?.family || ''
  s.head_font = brand?.headFont?.family || s.font
  // The pop-up shows the website's own wide header logo (like the top left of the site), not the square app icon.
  // A website behind a sign-in (e.g. Lovable's) shows the platform's logo, never the business's: use the owner's own logo then.
  const wide = b?.website?.wall || brand?.fromLogo ? '' : await wordmark(b?.website?.url)
  const logoSrc = wide || b?.logoWide || b?.logo
  if (logoSrc) {
    const l = await logoPng(logoSrc, 900)
    if (l) { s.logo = l.url; s.logo_bg = header || (l.light ? main : '') }
  } else s.logo_bg = header
  // The manager's design check keeps it readable and calm (white window, readable heading font).
  return refine({ ...blankConfig(), choices: [] }, s, { siteUrl: '', names: [] }).style
}

/** The current pop-up design: a clean centred window with icon cards. */
const DESIGN = 8
const OLD_TEXT = new Set(['Hi there, I’m here to help.', 'What are you looking for today?', 'Thanks for letting us know!'])

/**
 * Brings a business set up with the first design up to date once: brand look rebuilt for the new window,
 * icons and short lines added to its choices, and the new heading. The owner's own choices are kept.
 */
async function upgradeDesign() {
  const st = useVp.getState()
  if ((st.design ?? 1) >= DESIGN || !st.site) return
  try {
    const b = useStore.getState().business
    const old = configOf(st.site)
    // Read the website's sign-up page again (it now goes one step past a welcome page, to the sign-up).
    if ((st.design ?? 1) < 7) useVp.getState().set({ entryFor: '' })
    const fresh = await makeSuggestion(old)
    const key = (s: string) => s.toLowerCase().replace(/[^a-z]/g, '').replace(/s$/, '')
    // Matching choices take the new wording: a clear next step, a button showing where to go, and fixed names.
    const choices = old.choices.map((c) => { const f = fresh.choices.find((x) => key(x.label) === key(c.label)); return f ? { ...c, label: f.label, sub: f.sub, icon: c.icon || f.icon, action: 'go' as const, url: f.url || c.url, message: f.message, button: f.button, questions: [], lead: false } : { ...c, questions: [], lead: false } })
    // Gemy: show it on the front page only, once per computer.
    const config: PulseConfig = { ...old, features: { ...DEFAULT_FEATURES, handoff: old.features?.handoff ?? true }, thanks: OLD_TEXT.has(old.thanks) ? blankConfig().thanks : old.thanks, when: { ...old.when, pages: 'home', how_often: 'once' }, choices, other_note: fresh.other_note, question: OLD_TEXT.has(old.question) ? blankConfig().question : old.question, greeting: OLD_TEXT.has(old.greeting) ? blankConfig().greeting : old.greeting }
    const r = refine(config, await brandStyle(b), managerCtx())
    await saveSite({ config: r.config, style: r.style })
    useVp.getState().set({ design: DESIGN })
  } catch { /* tries again next time */ }
}

/** Where the website's own "Become a ..." / "Get started" button goes (read once from the live site and kept). */
export async function entryUrl(url?: string): Promise<string> {
  if (!url) return ''
  const st = useVp.getState()
  if (st.entryFor === url) return st.entry ?? ''
  if (!desktop?.siteEntries) return ''
  try {
    const r = await desktop.siteEntries(url)
    if (r.ok) { const e = r.result[0]?.url ?? ''; useVp.getState().set({ entry: e, entryFor: url }); return e }
  } catch { /* fine without it */ }
  return ''
}

/** What the manager needs to know about the business. */
export function managerCtx(): ManagerCtx {
  const b = useStore.getState().business
  const site = useVp.getState().site
  return { siteUrl: site?.site_url || b?.website?.url || '', names: [b?.name ?? '', ...useAccess.getState().types.map((t) => t.name)].filter(Boolean) }
}

/** Free suggestions from the website, user types and Support AI's knowledge. */
export async function makeSuggestion(current?: PulseConfig) {
  const b = useStore.getState().business
  const a = useAccess.getState()
  let knowledge = ''
  const supportSecret = useSupport.getState().secret
  if (supportSecret && useVp.getState().secret) {
    try { knowledge = (await api<{ text: string }>('owner.known', { support_secret: supportSecret })).text } catch { /* fine without it */ }
  }
  const entry = await entryUrl(b?.website?.url || a.siteUrl)
  return suggestConfig({ business: b, types: a.types.filter((t) => !t.skipped), knowledge, siteUrl: a.siteUrl || b?.website?.url, loginUrl: a.method?.loginUrl, entryUrl: entry }, current)
}

/**
 * Every Visitor Pulse page sits inside this. The first time, it suggests the question and choices from the
 * website, styles the pop-up like the business's brand, lets the manager tidy it, and saves it online.
 */
export function EnsureSite({ children }: { children: React.ReactNode }) {
  const secret = useVp((s) => s.secret)
  const business = useStore((s) => s.business)
  const [error, setError] = useState<string>()
  const [busy, setBusy] = useState(false)

  const create = async () => {
    setBusy(true); setError(undefined)
    try {
      let config = suggestConfig({ business, types: useAccess.getState().types.filter((t) => !t.skipped), siteUrl: business?.website?.url, loginUrl: useAccess.getState().method?.loginUrl, entryUrl: await entryUrl(business?.website?.url) }, blankConfig())
      let style = await brandStyle(business)
      let fixed: string[] = []
      if (managerOn('pulse')) ({ config, style, fixed } = refine(config, style, { siteUrl: business?.website?.url ?? '', names: [business?.name ?? '', ...useAccess.getState().types.map((t) => t.name)] }))
      const r = await api<{ owner_secret: string; site: PulseSite }>('site.create', { business_name: business?.name ?? '', site_url: business?.website?.url ?? '', config, style })
      useVp.getState().set({ secret: r.owner_secret, site: r.site, design: DESIGN, managerNote: fixed.length ? { at: new Date().toISOString(), fixed } : undefined })
    } catch (e) {
      setError((e as Error).message)
    } finally {
      setBusy(false)
    }
  }
  useEffect(() => { if (!secret) create(); else upgradeDesign() }, []) // eslint-disable-line react-hooks/exhaustive-deps

  if (secret) return <>{children}</>
  return (
    <motion.div initial={{ opacity: 0 }} animate={{ opacity: 1 }} className="card grid place-items-center px-8 py-20 text-center">
      {error ? (
        <>
          <span className="grid h-12 w-12 place-items-center rounded-2xl bg-subtle text-muted"><CloudOff className="h-6 w-6" /></span>
          <p className="mt-4 text-[17px] font-semibold">Couldn’t set up Visitor Pulse yet</p>
          <p className="mt-1 max-w-md text-[14.5px] text-muted">{error}</p>
          <Button className="mt-6" loading={busy} onClick={create}>Try again</Button>
        </>
      ) : (
        <>
          <Loader2 className="h-7 w-7 animate-spin text-accent" />
          <p className="mt-4 text-[17px] font-semibold">Getting Visitor Pulse ready…</p>
          <p className="mt-1 text-[14.5px] text-muted">Reading your website and matching your brand.</p>
        </>
      )}
    </motion.div>
  )
}

export const withSite = (C: React.ComponentType) => function Guarded() { return <EnsureSite><C /></EnsureSite> }
