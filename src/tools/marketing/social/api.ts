import { useCallback, useEffect, useState } from 'react'
import { useStore } from '@/lib/store'
import { desktop } from '@/lib/system'
import { contextFor, formatFor } from '../brain'
import { renderDesign } from '../draw'
import { checkSchedule } from '../managers'
import { ensureWeek, mondayOf, ymd } from '../plan'
import { claimJob, finishJob, syncNow } from '@/lib/sync'
import { NETWORK_NAME, useMkt, type Network, type Post, type PostResult } from '../store'

/*
 * Social Autopilot: linking accounts and posting, through the desktop app (electron/social.cjs).
 * Posts go out at their time while the Hub is open (or running in the tray). Approve-first accounts only post
 * what the owner approved; Autopilot accounts post what the Brain planned, once its manager has checked it.
 */

type Res<T> = Promise<{ ok: true; result: T } | { ok: false; error: string }>
interface Target { id: string; name: string; ig?: string }
export interface SocialStatus { ready: Partial<Record<Network, boolean>>; linked: Partial<Record<Network, { name?: string; target?: string; targets?: Target[] }>>; error: string }
interface Bridge {
  status: (o: { business: string }) => Res<SocialStatus>
  connect: (o: { business: string; platform: Network }) => Res<{ name: string; targets: Target[]; instagram?: string }>
  setTarget: (o: { business: string; platform: Network; target: string }) => Res<boolean>
  forget: (o: { business: string; platform: Network | 'all' }) => Res<boolean>
  post: (o: { business: string; platform: Network; text: string; title?: string; image?: string; video?: string; link?: string; target?: string }) => Res<{ url?: string }>
  cancel: () => Res<boolean>
  hasFile: (o: { path: string }) => Res<boolean>
  pickVideo: () => Res<{ path: string; name: string; size: number } | null>
  pdf: (o: { image: string; wmm: number; hmm: number; name: string }) => Res<string | null>
  keepRunning: (on: boolean) => Promise<boolean>
}
export const mkt = (desktop as unknown as { marketing?: Bridge } | undefined)?.marketing

/** What each platform needs from the Hub's owner (Gemy) before the Connect button works. */
export const PLATFORM_NEEDS: Record<Network, { app: string; time: string; note: string }> = {
  facebook: { app: 'A Meta developer app with Facebook Login, approved by Meta App Review, plus Meta business verification', time: 'Usually 1 to 4 weeks', note: 'Posts go to a Facebook Page (not a personal profile).' },
  instagram: { app: 'The same Meta app (Instagram content publishing permission)', time: 'Same review as Facebook', note: 'Needs an Instagram business or creator account linked to the Facebook Page.' },
  google: { app: 'A Google Cloud app with Business Profile API access (Google must approve it)', time: 'Usually a few days to 2 weeks', note: 'The Business Profile must be verified and active for 60+ days.' },
  youtube: { app: 'The same Google Cloud app with the YouTube Data API switched on, plus Google’s app verification for other businesses', time: 'Same day for your own channel', note: 'Until Google verifies the Hub, its sign-in page shows a warning first.' },
  x: { app: 'An X developer account and app (API access may cost money on X’s current plans)', time: 'Same day', note: 'Check X’s developer pricing before switching it on for everyone.' },
  reddit: { app: 'A Reddit “installed app” registered at reddit.com/prefs/apps', time: 'Same day', note: 'Only post where a group’s rules allow business posts.' },
  tiktok: { app: 'A TikTok developer app with the Content Posting API, plus TikTok’s audit', time: '1 to 4 weeks', note: 'Until TikTok audits the app, posts can only be private.' },
}

export function useSocial() {
  const biz = useStore((s) => s.business?.id || '')
  const [st, setSt] = useState<SocialStatus | null>(null)
  const refresh = useCallback(async () => {
    if (!mkt || !biz) { setSt({ ready: {}, linked: {}, error: mkt ? '' : 'Open the desktop app to link accounts.' }); return }
    const r = await mkt.status({ business: biz })
    const s = r.ok ? r.result : { ready: {}, linked: {}, error: r.error }
    setSt(s)
    // Keep Marketing AI's own list in step with what is really linked on this computer.
    const acc = useMkt.getState().accounts
    for (const n of Object.keys(NETWORK_NAME) as Network[]) {
      const l = !!s.linked[n]
      if (l !== !!acc[n]?.linked || (l && s.linked[n]?.name !== acc[n]?.name)) useMkt.getState().setAccount(n, { linked: l, name: s.linked[n]?.name, target: s.linked[n]?.target ?? acc[n]?.target })
    }
  }, [biz])
  useEffect(() => { refresh() }, [refresh])
  return { status: st, refresh, business: biz }
}

const MANUAL_URL: Record<Network, (t: string, title?: string) => string> = {
  facebook: () => 'https://www.facebook.com/',
  instagram: () => 'https://www.instagram.com/',
  google: () => 'https://business.google.com/',
  x: (t) => `https://x.com/intent/post?text=${encodeURIComponent(t)}`,
  reddit: (t, title) => `https://www.reddit.com/submit?type=TEXT&title=${encodeURIComponent(title || '')}&text=${encodeURIComponent(t)}`,
  youtube: () => 'https://studio.youtube.com/',
  tiktok: () => 'https://www.tiktok.com/upload',
}

/** The free way that always works: copy the words, save the picture, and open the site to post it yourself. */
export async function postYourself(p: Post, n: Network) {
  const s = useStore.getState()
  const c = contextFor(s.business)
  const f = formatFor(n, p, c)
  try { await navigator.clipboard.writeText(f.title ? `${f.title}\n\n${f.text}` : f.text) } catch { /* clipboard blocked */ }
  const d = p.designId ? useMkt.getState().designs.find((x) => x.id === p.designId) : undefined
  if (d) {
    const png = await renderDesign(d, c.brand, s.business)
    const a = document.createElement('a'); a.href = png; a.download = `${(s.business?.name || 'post').replace(/\W+/g, '-').toLowerCase()}-${NETWORK_NAME[n].split(' ')[0].toLowerCase()}.png`; a.click()
  }
  window.open(MANUAL_URL[n](f.text, f.title), '_blank')
  const res: PostResult = { network: n, ok: true, at: new Date().toISOString(), manual: true }
  const results = [...(p.results || []).filter((r) => r.network !== n), res]
  const done = p.networks.every((x) => results.some((r) => r.network === x && r.ok))
  useMkt.getState().updatePost(p.id, { results, status: done ? 'posted' : p.status })
}

const running = new Set<string>()
const needsVideo = (n: Network) => n === 'youtube' || n === 'tiktok'
const told = new Set<string>()
/** The post's video was picked on a teammate's computer, so only that computer can upload it. */
export async function videoElsewhere(p: Post) {
  if (!p.video || !p.networks.some(needsVideo) || !mkt?.hasFile) return false
  const r = await mkt.hasFile({ path: p.video }).catch(() => null)
  return !!r?.ok && !r.result
}

/** Posts one item to every linked network that hasn't had it yet. */
export async function publish(p: Post): Promise<PostResult[]> {
  const s = useStore.getState()
  const biz = s.business?.id
  if (!mkt || !biz || running.has(p.id)) return []
  running.add(p.id)
  try {
    const c = contextFor(s.business)
    const acc = useMkt.getState().accounts
    const d = p.designId ? useMkt.getState().designs.find((x) => x.id === p.designId) : undefined
    const image = d ? await renderDesign(d, c.brand, s.business) : undefined
    const out: PostResult[] = []
    const elsewhere = await videoElsewhere(p)
    for (const n of p.networks) {
      if (p.results?.some((r) => r.network === n && r.ok)) continue
      if (!acc[n]?.linked) continue
      if (elsewhere && needsVideo(n)) {
        // Leave it for the computer that has the video. Still waiting after 15 minutes: say how to fix it.
        if (Date.now() - new Date(p.when).getTime() > 15 * 60_000 && !told.has(p.id)) {
          told.add(p.id)
          s.notify({ toolId: 'marketing', title: `A video for ${NETWORK_NAME[n]} is waiting`, body: 'The video file is on another computer. Open the Hub there with this account linked, or press Change video on the post to pick it here.', kind: 'action', link: '/tools/marketing/approve' })
        }
        continue
      }
      // With a team, two Hubs can be open at once: only one of them sends it.
      const job = `post:${p.id}:${n}`
      if (!(await claimJob(job))) continue
      const f = formatFor(n, p, c)
      const link = c.link ? (c.link.startsWith('http') ? c.link : `https://${c.link}`) : undefined
      const r = await mkt.post({ business: biz, platform: n, text: f.text, title: f.title, image, video: p.video, link, target: acc[n]?.target }).catch((e: Error) => ({ ok: false as const, error: e.message }))
      await finishJob(job, r.ok)
      out.push(r.ok ? { network: n, ok: true, url: r.result.url, at: new Date().toISOString() } : { network: n, ok: false, error: r.error, at: new Date().toISOString() })
    }
    if (out.length) {
      const now = useMkt.getState().posts.find((x) => x.id === p.id) ?? p
      const results = [...(now.results || []).filter((r) => !out.some((o) => o.network === r.network)), ...out]
      const allDone = p.networks.every((n) => results.some((r) => r.network === n && r.ok))
      const anyFail = out.some((r) => !r.ok)
      useMkt.getState().updatePost(p.id, { results, status: allDone ? 'posted' : anyFail ? 'failed' : p.status })
      const ok = out.filter((r) => r.ok).map((r) => NETWORK_NAME[r.network])
      const bad = out.filter((r) => !r.ok)
      if (ok.length) s.notify({ toolId: 'marketing', title: `Posted to ${ok.join(' and ')}`, body: p.text.slice(0, 120), kind: 'success', link: '/tools/marketing/approve?tab=accounts' })
      if (bad.length) s.notify({ toolId: 'marketing', title: `A post didn’t go out on ${bad.map((r) => NETWORK_NAME[r.network]).join(' and ')}`, body: bad[0].error || 'Open Posts, then Accounts, to try again.', kind: 'action', link: '/tools/marketing/approve?tab=accounts' })
    }
    return out
  } finally { running.delete(p.id) }
}

/** Every minute: send what is due. Started once, when the tool loads. */
let started = false
export function startScheduler() {
  if (started) return
  started = true
  const tick = async () => {
    if (!useStore.getState().signedIn) return
    // Get the team's latest first, so a post someone else already sent or changed isn't sent from here.
    if (!(await syncNow())) return
    const st = useStore.getState()
    if (!st.subscriptions.some((x) => x.toolId === 'marketing') || !st.business) return
    const m = useMkt.getState()
    if (m.off.social) return
    const c = contextFor(st.business)
    const now = Date.now()
    // "Do it all for me": plan this week by itself if it hasn't been planned yet.
    const week = 'plan:' + mondayOf().toDateString()
    if (m.auto && !m.off.brain && !m.planned.includes(ymd(mondayOf())) && (await claimJob(week))) { ensureWeek(c); await finishJob(week, true) }
    for (const p of m.posts) {
      if (p.status !== 'approved' || new Date(p.when).getTime() > now) continue
      if (new Date(p.when).getTime() < now - 3 * 86_400_000) continue
      // The Social Autopilot manager looks at the schedule one last time before anything goes out.
      const { post, notes } = checkSchedule(p, c, m.posts)
      if (post.when !== p.when) { useMkt.getState().updatePost(p.id, { when: post.when }); if (notes.length) st.notify({ toolId: 'marketing', title: 'The manager moved a post', body: notes[0], kind: 'info', link: '/tools/marketing/approve?tab=accounts' }); continue }
      await publish(p)
    }
  }
  setTimeout(tick, 8000)
  setInterval(tick, 60_000)
  // Keep the Hub in the tray while there are posts waiting to go out, if the owner allows it.
  const sync = () => { const m = useMkt.getState(); const pending = m.posts.some((p) => p.status === 'approved' && new Date(p.when).getTime() > Date.now()); mkt?.keepRunning(m.keepRunning && pending).catch(() => {}) }
  sync()
  useMkt.subscribe(sync)
}
