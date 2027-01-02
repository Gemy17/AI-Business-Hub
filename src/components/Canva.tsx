import { useEffect, useState } from 'react'
import { Check, ExternalLink, Link2, Loader2, Search, Unlink } from 'lucide-react'
import { Button } from '@/components/ui/Button'
import { Sheet } from '@/components/ui/Sheet'
import { toast } from '@/components/ui/Toast'
import { cancelCanva, canvaDesigns, canvaPicture, linkCanva, refreshCanva, unlinkCanva, useCanva, type CanvaDesign } from '@/lib/canva'
import { useStore } from '@/lib/store'
import { cn } from '@/lib/cn'

/** A small round "C" badge in Canva's colours, so the owner spots it. Not Canva's logo. */
export function CanvaMark({ size = 36, className }: { size?: number; className?: string }) {
  return (
    <span className={cn('grid shrink-0 place-items-center rounded-full font-bold text-white', className)} style={{ width: size, height: size, fontSize: size * 0.5, background: 'linear-gradient(135deg,#00C4CC,#7D2AE8)' }} aria-hidden>C</span>
  )
}

/** Keeps the shared Canva status fresh for the current business. */
export function useCanvaStatus() {
  const biz = useStore((s) => s.business?.id || '')
  const st = useCanva()
  useEffect(() => { if (!st.checked || st.business !== biz) refreshCanva(biz) }, [biz]) // eslint-disable-line react-hooks/exhaustive-deps
  return st
}

/** Canva in the person's own web browser, where they may already be signed in. */
export const openCanva = () => { window.open('https://www.canva.com/', '_blank') }

const USES = [
  'Marketing AI: send any picture to Canva to edit, or use one of your Canva designs in a post',
  'Visitor Pulse AI: use a Canva design as the logo on your pop-up',
  'New tools will use it too, without you linking again',
]

/**
 * Link or unlink this business's Canva account. Used in onboarding and Settings → Linked accounts.
 * `business` lets onboarding link before the business is saved.
 */
export function CanvaLinkCard({ business, compact }: { business?: string; compact?: boolean }) {
  const saved = useStore((s) => s.business?.id || '')
  const biz = business || saved
  const st = useCanva()
  const [msg, setMsg] = useState('')
  useEffect(() => { refreshCanva(biz) }, [biz])
  const link = async () => {
    setMsg('')
    try { const name = await linkCanva(biz); toast.success(`Canva linked${name ? `: ${name}` : ''}`) } catch (e) { setMsg((e as Error).message) }
  }
  const unlink = async () => { try { await unlinkCanva(biz); toast('Canva unlinked') } catch (e) { toast.error((e as Error).message) } }
  const linked = st.business === biz && st.linked
  // The Hub isn't registered with Canva yet, so nobody can link. Their own Canva still works: download, then upload.
  const byHand = st.checked && !st.ready && !linked && !st.error

  return (
    <div className={cn('rounded-2xl border border-line bg-surface', compact ? 'p-5' : 'p-5')}>
      <div className="flex items-center gap-4">
        <CanvaMark size={44} />
        <div className="min-w-0 flex-1">
          <p className="text-[15.5px] font-semibold tracking-tightish">Canva</p>
          <p className="text-[13.5px] text-muted">
            {linked ? <span className="inline-flex items-center gap-1.5"><Check className="h-3.5 w-3.5 text-good" />Linked{st.name ? ` as ${st.name}` : ''}</span> : byHand ? 'Design in your own Canva, then bring the picture into the Hub. A free account is fine.' : 'Make and edit your pictures in your own Canva. A free account is fine.'}
          </p>
        </div>
        {linked
          ? <Button variant="ghost" size="sm" onClick={unlink}><Unlink className="h-3.5 w-3.5" />Unlink</Button>
          : byHand
            ? <Button variant="accent" onClick={openCanva}><ExternalLink className="h-4 w-4" />Open Canva</Button>
          : st.busy
            ? <Button variant="secondary" onClick={cancelCanva}><Loader2 className="h-4 w-4 animate-spin" />Cancel</Button>
            : <Button variant="accent" onClick={link}><Link2 className="h-4 w-4" />Link Canva</Button>}
      </div>
      {st.busy && <p className="mt-3 rounded-xl bg-subtle px-3.5 py-2.5 text-[13px] text-muted">Finish signing in to Canva in your web browser, then come back here.</p>}
      {msg && <p className="mt-3 rounded-xl bg-subtle px-3.5 py-2.5 text-[13px] text-muted">{msg}</p>}
      {byHand && (
        <ol className="mt-4 list-decimal space-y-1 border-t border-line pl-5 pt-4 text-[13px] text-muted">
          <li>Open Canva, sign in to your own account and make your picture.</li>
          <li>In Canva, press Share, then Download, and choose PNG.</li>
          <li>In Marketing AI, open Posts, then Pictures, and press “Upload my own design”.</li>
        </ol>
      )}
      {!compact && !byHand && (
        <ul className="mt-4 space-y-1.5 border-t border-line pt-4 text-[13px] text-muted">
          {USES.map((u) => <li key={u} className="flex gap-2"><Check className="mt-0.5 h-3.5 w-3.5 shrink-0 text-accent" />{u}</li>)}
          <li className="pt-1 text-[12.5px] text-faint">Only your business uses this link. It stays on this computer, locked with its own key. Teammates link their own Canva on their computers.</li>
        </ul>
      )}
    </div>
  )
}

/**
 * Pick one of the owner's Canva designs and get it back as a PNG picture.
 * `width` asks Canva for that many pixels wide (keeps the shape).
 */
export function CanvaPicker({ open, onClose, onPick, width, title = 'Pick a Canva design' }: { open: boolean; onClose: () => void; onPick: (png: string, d: CanvaDesign) => void | Promise<void>; width?: number; title?: string }) {
  const st = useCanvaStatus()
  const [q, setQ] = useState('')
  const [items, setItems] = useState<CanvaDesign[]>([])
  const [more, setMore] = useState('')
  const [loading, setLoading] = useState(false)
  const [taking, setTaking] = useState('')
  const [err, setErr] = useState('')
  const load = async (query: string, cont = '') => {
    setLoading(true); setErr('')
    try { const r = await canvaDesigns(query || undefined, cont || undefined); setItems((x) => (cont ? [...x, ...r.items] : r.items)); setMore(r.more) } catch (e) { setErr((e as Error).message) } finally { setLoading(false) }
  }
  useEffect(() => { if (open && st.linked) load('') }, [open, st.linked]) // eslint-disable-line react-hooks/exhaustive-deps
  const take = async (d: CanvaDesign) => {
    setTaking(d.id)
    try { const png = await canvaPicture(d.id, { width }); await onPick(png, d); onClose() } catch (e) { toast.error((e as Error).message) } finally { setTaking('') }
  }

  return (
    <Sheet open={open} onClose={onClose} title={title} className="sm:max-w-3xl">
      <h3 className="pr-10 text-[18px] font-semibold tracking-tightish">{title}</h3>
      {!st.linked ? (
        <div className="mt-4"><CanvaLinkCard compact /></div>
      ) : (
        <>
          <form onSubmit={(e) => { e.preventDefault(); load(q) }} className="mt-4 flex gap-2">
            <label className="flex h-10 flex-1 items-center gap-2 rounded-xl border border-line bg-surface px-3"><Search className="h-4 w-4 text-muted" /><input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Search your designs" className="flex-1 bg-transparent text-[14px] outline-none" /></label>
            <Button type="submit" variant="secondary">Search</Button>
          </form>
          {err && <p className="mt-3 rounded-xl bg-subtle px-3.5 py-2.5 text-[13px] text-muted">{err}</p>}
          <div className="mt-4 grid grid-cols-3 gap-3 sm:grid-cols-4">
            {items.map((d) => (
              <button key={d.id} disabled={!!taking} onClick={() => take(d)} className="group relative text-left disabled:opacity-60">
                <div className="grid aspect-square place-items-center overflow-hidden rounded-xl bg-subtle ring-1 ring-line group-hover:ring-ink/40">
                  {d.thumb ? <img src={d.thumb} alt="" className="max-h-full max-w-full object-contain" /> : <CanvaMark size={28} />}
                  {taking === d.id && <span className="absolute inset-0 grid place-items-center rounded-xl bg-surface/70"><Loader2 className="h-5 w-5 animate-spin" /></span>}
                </div>
                <p className="mt-1.5 truncate text-[12.5px] font-medium">{d.title}</p>
              </button>
            ))}
          </div>
          {loading && <p className="mt-4 flex items-center gap-2 text-[13px] text-muted"><Loader2 className="h-4 w-4 animate-spin" />Getting your designs from Canva…</p>}
          {!loading && !err && !items.length && <p className="mt-4 text-[13.5px] text-muted">No designs found{q ? ` for “${q}”` : ''}. Make one in Canva, then come back.</p>}
          <div className="mt-4 flex items-center gap-2">
            {more && !loading && <Button variant="secondary" size="sm" onClick={() => load(q, more)}>Show more</Button>}
            <a href="https://www.canva.com/" target="_blank" rel="noreferrer" className="ml-auto inline-flex items-center gap-1 text-[13px] font-medium text-muted hover:text-ink">Open Canva<ExternalLink className="h-3.5 w-3.5" /></a>
          </div>
          <p className="mt-2 text-[12px] text-faint">Only the first page of a design comes in.</p>
        </>
      )}
    </Sheet>
  )
}
