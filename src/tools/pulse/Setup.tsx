import { useEffect, useState } from 'react'
import { motion } from 'framer-motion'
import { CloudOff, Loader2 } from 'lucide-react'
import { Button } from '@/components/ui/Button'
import { useStore } from '@/lib/store'
import { useAccess } from '@/lib/access'
import { managerOn } from '@/lib/managers'
import { buildTheme, shrinkImage, textOn } from '@/lib/theme'
import type { Business } from '@/lib/types'
import { useSupport } from '@/tools/support/api'
import { api, blankConfig, DEFAULT_STYLE, useVp, type PulseConfig, type PulseSite, type PulseStyle } from './api'
import { suggestConfig } from './suggest'
import { refine, type ManagerCtx } from './manager'

/** The pop-up's look, taken from the business's own website design (no AI). */
export async function brandStyle(b?: Business): Promise<PulseStyle> {
  const s: PulseStyle = { ...DEFAULT_STYLE }
  const brand = b?.brand
  const theme = brand ? buildTheme(brand) : null
  if (theme) {
    const p = theme.light
    Object.assign(s, { accent: p.accent, accent_ink: p.accentInk, bg: p.surface, ink: p.sInk, muted: p.sMuted, button: p.btn, button_ink: p.btnInk, radius: Math.min(24, Math.max(6, theme.radius)) })
  } else if (brand?.accent || brand?.colors?.[0]) {
    s.accent = brand.accent || brand.colors[0]!
    s.accent_ink = textOn(s.accent)
  }
  s.font = brand?.design?.bodyFont?.family || brand?.font?.family || ''
  s.head_font = brand?.headFont?.family || s.font
  if (b?.logo) s.logo = (await shrinkImage(b.logo, 96)) ?? ''
  return s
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
  return suggestConfig({ business: b, types: a.types.filter((t) => !t.skipped), knowledge, siteUrl: a.siteUrl || b?.website?.url }, current)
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
      let config = suggestConfig({ business, types: useAccess.getState().types.filter((t) => !t.skipped), siteUrl: business?.website?.url }, blankConfig())
      let style = await brandStyle(business)
      let fixed: string[] = []
      if (managerOn('pulse')) ({ config, style, fixed } = refine(config, style, { siteUrl: business?.website?.url ?? '', names: [business?.name ?? '', ...useAccess.getState().types.map((t) => t.name)] }))
      const r = await api<{ owner_secret: string; site: PulseSite }>('site.create', { business_name: business?.name ?? '', site_url: business?.website?.url ?? '', config, style })
      useVp.getState().set({ secret: r.owner_secret, site: r.site, managerNote: fixed.length ? { at: new Date().toISOString(), fixed } : undefined })
    } catch (e) {
      setError((e as Error).message)
    } finally {
      setBusy(false)
    }
  }
  useEffect(() => { if (!secret) create() }, []) // eslint-disable-line react-hooks/exhaustive-deps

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
