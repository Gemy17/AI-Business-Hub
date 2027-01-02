import { create } from 'zustand'
import { desktop } from './system'
import { useStore } from './store'

/*
 * Canva, shared by every tool. The business links its own Canva account once (onboarding or Settings → Linked
 * accounts). Tools then use it with plain code, no AI and no credits:
 *  - bring one of the owner's Canva designs in as a picture (Marketing AI posts, the Visitor Pulse pop-up logo)
 *  - send a picture the Hub made to Canva, as a design of the same size, and open it there to edit
 *  - start an empty Canva design at the right size
 * The tokens stay in the desktop app (electron/canva.cjs), per business. A tool only ever reaches its own
 * business's Canva.
 */

type Res<T> = Promise<{ ok: true; result: T } | { ok: false; error: string }>
export interface CanvaDesign { id: string; title: string; edit: string; pages: number; w: number; h: number; updated: number; thumb: string }
export interface CanvaStatus { ready: boolean; linked: boolean; name: string; linkedAt: string; error: string }
interface Bridge {
  status: (o: { business: string }) => Res<CanvaStatus>
  connect: (o: { business: string }) => Res<{ name: string }>
  forget: (o: { business: string }) => Res<boolean>
  designs: (o: { business: string; query?: string; continuation?: string }) => Res<{ items: CanvaDesign[]; more: string }>
  exportPng: (o: { business: string; design: string; page?: number; width?: number }) => Res<string>
  send: (o: { business: string; image: string; title?: string; width: number; height: number }) => Res<{ id: string; edit: string }>
  blank: (o: { business: string; title?: string; width: number; height: number }) => Res<{ id: string; edit: string }>
}
export const canvaBridge = (desktop as unknown as { canva?: Bridge } | undefined)?.canva

/** Turns the desktop app's short error codes into plain words. */
export function canvaMessage(e: string) {
  if (e === 'NOT_READY') return 'Canva linking isn’t switched on yet. It will work as soon as the Hub’s Canva app is approved.'
  if (e === 'NO_INTERNET') return 'No internet connection right now. Try again in a moment.'
  if (/cancel/i.test(e)) return 'Linking was cancelled.'
  if (/No handler registered|not a function/i.test(e)) return 'Update the Hub to the latest version to use Canva.'
  return e
}

const unwrap = async <T,>(p: Res<T> | undefined): Promise<T> => {
  if (!p) throw new Error('Open the AI Business Hub desktop app to use Canva.')
  const r = await p.catch((e: Error) => ({ ok: false as const, error: e.message }))
  if (!r.ok) throw new Error(canvaMessage(r.error))
  return r.result
}

const bizId = () => useStore.getState().business?.id || ''

interface State extends CanvaStatus { business: string; checked: boolean; busy: boolean }
const blankState: State = { business: '', checked: false, busy: false, ready: false, linked: false, name: '', linkedAt: '', error: '' }
export const useCanva = create<State>(() => blankState)

/** Reads whether this business has Canva linked. Cheap: the desktop app answers from this computer. */
export async function refreshCanva(business = bizId()) {
  if (!canvaBridge) { useCanva.setState({ ...blankState, checked: true, error: 'Open the desktop app to link Canva.' }); return }
  if (!business) { useCanva.setState({ ...blankState, checked: true }); return }
  try {
    const s = await unwrap(canvaBridge.status({ business }))
    useCanva.setState({ ...s, business, checked: true })
  } catch (e) { useCanva.setState({ ...blankState, business, checked: true, error: (e as Error).message }) }
}

/** Opens Canva's own sign-in. The owner signs in and allows the Hub; that's the only step. */
export async function linkCanva(business = bizId()) {
  useCanva.setState({ busy: true })
  try {
    const r = await unwrap(canvaBridge?.connect({ business }))
    await refreshCanva(business)
    return r.name
  } finally { useCanva.setState({ busy: false }) }
}

/** Stops waiting for the sign-in in the browser. */
export const cancelCanva = () => (desktop as unknown as { marketing?: { cancel?: () => Promise<unknown> } } | undefined)?.marketing?.cancel?.()

export async function unlinkCanva(business = bizId()) {
  await unwrap(canvaBridge?.forget({ business }))
  await refreshCanva(business)
}

/** Removes every business's Canva link on this computer (used by "Delete everything" and a new account). */
export async function forgetAllCanva() { await canvaBridge?.forget({ business: '*' }).catch(() => {}) }

export const canvaDesigns = (query?: string, continuation?: string) => unwrap(canvaBridge?.designs({ business: bizId(), query, continuation }))
/** One page of a Canva design as a PNG data URL. */
export const canvaPicture = (design: string, o: { page?: number; width?: number } = {}) => unwrap(canvaBridge?.exportPng({ business: bizId(), design, ...o }))

/** Sends a picture to Canva and opens it there, ready to edit. Returns the Canva design. */
export async function editInCanva(image: string, o: { title?: string; width: number; height: number }) {
  const d = await unwrap(canvaBridge?.send({ business: bizId(), image: await toPngOrJpeg(image), ...o }))
  if (d.edit) window.open(d.edit, '_blank')
  return d
}

/** Starts an empty Canva design at this size and opens it. */
export async function newCanvaDesign(o: { title?: string; width: number; height: number }) {
  const d = await unwrap(canvaBridge?.blank({ business: bizId(), ...o }))
  if (d.edit) window.open(d.edit, '_blank')
  return d
}

/** Canva takes PNG or JPG. Anything else (e.g. WebP) is redrawn as a PNG first. */
async function toPngOrJpeg(src: string) {
  if (/^data:image\/(png|jpeg);base64,/.test(src)) return src
  const img = new Image()
  img.src = src
  await img.decode()
  const c = document.createElement('canvas'); c.width = img.naturalWidth; c.height = img.naturalHeight
  c.getContext('2d')!.drawImage(img, 0, 0)
  return c.toDataURL('image/png')
}

/** Common sizes, so every tool asks Canva for the right shape. */
export const CANVA_SIZES = {
  square: { w: 1080, h: 1080, label: 'Square post' },
  portrait: { w: 1080, h: 1350, label: 'Tall post' },
  story: { w: 1080, h: 1920, label: 'Story' },
  wide: { w: 1200, h: 630, label: 'Wide' },
  logo: { w: 1200, h: 400, label: 'Wide logo' },
} as const
