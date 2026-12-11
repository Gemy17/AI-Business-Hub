import { useEffect, useState } from 'react'
import { motion } from 'framer-motion'
import { CloudOff, Loader2 } from 'lucide-react'
import { Button } from '@/components/ui/Button'
import { useStore } from '@/lib/store'
import { api, defaultStyle, useTa, type Site } from './api'

/**
 * Every Tutorial AI page sits inside this. The first time, it creates this
 * business's tutorial space on the backend (in the business's colour), then shows the page.
 */
export function EnsureSite({ children }: { children: React.ReactNode }) {
  const secret = useTa((s) => s.secret)
  const business = useStore((s) => s.business)
  const [error, setError] = useState<string>()
  const [busy, setBusy] = useState(false)

  const create = async () => {
    setBusy(true); setError(undefined)
    try {
      const r = await api<{ owner_secret: string; site: Site }>('site.create', {
        business_name: business?.name ?? '',
        site_url: business?.website?.url ?? '',
        style: defaultStyle(cssAccentHex()),
      })
      useTa.getState().set({ secret: r.owner_secret, site: r.site })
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
          <p className="mt-4 text-[17px] font-semibold">Couldn’t set up Tutorial AI yet</p>
          <p className="mt-1 max-w-md text-[14.5px] text-muted">{error}</p>
          <Button className="mt-6" loading={busy} onClick={create}>Try again</Button>
        </>
      ) : (
        <>
          <Loader2 className="h-7 w-7 animate-spin text-accent" />
          <p className="mt-4 text-[17px] font-semibold">Getting Tutorial AI ready…</p>
          <p className="mt-1 text-[14.5px] text-muted">This takes a few seconds.</p>
        </>
      )}
    </motion.div>
  )
}

export const withSite = (C: React.ComponentType) => function Guarded() { return <EnsureSite><C /></EnsureSite> }

export function cssAccentHex() {
  const v = getComputedStyle(document.documentElement).getPropertyValue('--accent').trim().split(/[\s,/]+/).map(Number)
  if (v.length < 3 || v.slice(0, 3).some((n) => Number.isNaN(n))) return undefined
  return '#' + v.slice(0, 3).map((n) => Math.round(n).toString(16).padStart(2, '0')).join('')
}
