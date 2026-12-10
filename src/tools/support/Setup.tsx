import { useEffect, useState } from 'react'
import { motion } from 'framer-motion'
import { CloudOff, Loader2 } from 'lucide-react'
import { Button } from '@/components/ui/Button'
import { useStore } from '@/lib/store'
import { api, backendReady, isJuniorJobs, useSupport, type Bot } from './api'

/**
 * Every Support AI page sits inside this. The first time, it creates this
 * business's assistant on the backend (pre-loaded with Junior Jobs' knowledge
 * for Junior Jobs), then shows the page.
 */
export function EnsureBot({ children }: { children: React.ReactNode }) {
  const secret = useSupport((s) => s.secret)
  const business = useStore((s) => s.business)
  const [error, setError] = useState<string>()
  const [busy, setBusy] = useState(false)

  const create = async () => {
    setBusy(true); setError(undefined)
    try {
      const name = business?.name ?? ''
      const r = await api<{ owner_secret: string; bot: Bot }>('bot.create', {
        business_name: name,
        template: isJuniorJobs(name) ? 'junior-jobs' : undefined,
      })
      useSupport.getState().set({ secret: r.owner_secret, bot: r.bot })
    } catch (e) {
      setError((e as Error).message)
    } finally {
      setBusy(false)
    }
  }

  useEffect(() => { if (!secret && backendReady) create() }, []) // eslint-disable-line react-hooks/exhaustive-deps

  if (secret) return <>{children}</>
  return (
    <motion.div initial={{ opacity: 0 }} animate={{ opacity: 1 }} className="card grid place-items-center px-8 py-20 text-center">
      {error || !backendReady ? (
        <>
          <span className="grid h-12 w-12 place-items-center rounded-2xl bg-subtle text-muted"><CloudOff className="h-6 w-6" /></span>
          <p className="mt-4 text-[17px] font-semibold">Couldn’t set up your assistant yet</p>
          <p className="mt-1 max-w-md text-[14.5px] text-muted">{error ?? 'Support AI’s online service is being switched on. Check back soon.'}</p>
          {backendReady && <Button className="mt-6" loading={busy} onClick={create}>Try again</Button>}
        </>
      ) : (
        <>
          <Loader2 className="h-7 w-7 animate-spin text-accent" />
          <p className="mt-4 text-[17px] font-semibold">Setting up your assistant…</p>
          <p className="mt-1 text-[14.5px] text-muted">{isJuniorJobs(business?.name) ? 'Loading everything it knows about Junior Jobs.' : 'This takes a few seconds.'}</p>
        </>
      )}
    </motion.div>
  )
}

/** Wraps a page component so it only shows once the assistant exists. */
export const withBot = (C: React.ComponentType) => function Guarded() { return <EnsureBot><C /></EnsureBot> }
