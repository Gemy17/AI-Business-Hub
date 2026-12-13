import { useEffect, useMemo, useRef, useState } from 'react'
import widgetCode from '../../../widget/visitor-pulse.js?raw'
import { RotateCcw } from 'lucide-react'
import { useStore } from '@/lib/store'
import { desktop } from '@/lib/system'
import { useVp, type PulseConfig, type PulseStyle } from './api'

const W = 1100, H = 760

/**
 * The real pop-up, running inside the Hub with the owner's current (even unsaved) settings. It records nothing.
 * The pop-up's code ships with the Hub, so it looks exactly like it will on the website.
 */
export function PulseFrame({ config, style }: { config: PulseConfig; style: PulseStyle }) {
  const site = useVp((s) => s.site?.site_url) || useStore.getState().business?.website?.url || ''
  // In the desktop app, show the business's real website behind the pop-up.
  if (desktop?.pulseFrame && desktop.pulseInject && site) return <LiveFrame config={config} style={style} url={site} />
  return <SimpleFrame config={config} style={style} />
}

/**
 * The business's real website (its front page) with the pop-up on top. Picking a choice really goes to
 * that page, like a visitor would see it. Nothing is recorded.
 */
function LiveFrame({ config, style, url }: { config: PulseConfig; style: PulseStyle; url: string }) {
  const name = useStore((s) => s.business?.name ?? '')
  const [data, setData] = useState({ config, style: { ...style, name } })
  useEffect(() => { const t = setTimeout(() => setData({ config, style: { ...style, name } }), 450); return () => clearTimeout(t) }, [config, style, name])
  const box = useRef<HTMLDivElement>(null)
  const [scale, setScale] = useState(0.5)
  useEffect(() => {
    const el = box.current; if (!el) return
    const ro = new ResizeObserver(() => setScale(el.clientWidth / W))
    ro.observe(el); return () => ro.disconnect()
  }, [])
  const home = useMemo(() => { try { return new URL(/^https?:/i.test(url) ? url : 'https://' + url).origin + '/' } catch { return '' } }, [url])
  const [allowed, setAllowed] = useState(false)
  useEffect(() => { desktop!.pulseFrame!(home).then((r) => setAllowed(r.ok)).catch(() => {}) }, [home])
  const [run, setRun] = useState(0)
  const loads = useRef(0)
  const inject = (d = data) => {
    const code = `window.__visitorPulse=false;document.querySelectorAll('[data-visitor-pulse]').forEach(function(e){e.remove()});window.__vpPreview=${JSON.stringify({ ...d, live: true })};\n${widgetCode}\n;0`
    desktop!.pulseInject!(home, code).catch(() => {})
  }
  // New settings: show them again while the front page is still open.
  useEffect(() => { if (loads.current === 1) inject() }, [data]) // eslint-disable-line react-hooks/exhaustive-deps
  const onLoad = () => {
    loads.current++
    if (loads.current === 1) setTimeout(() => inject(), 1200)
  }
  return (
    <div className="space-y-2">
      <div ref={box} className="relative w-full overflow-hidden rounded-2xl border border-line bg-subtle" style={{ height: H * scale }}>
        {allowed && home && <iframe key={run} title="Your website with the pop-up" src={home} onLoad={onLoad} style={{ width: W, height: H, transform: `scale(${scale})`, transformOrigin: '0 0', border: 0 }} />}
      </div>
      <div className="flex items-center justify-between gap-3 text-[13px] text-muted">
        <span>Your real website. Pick a choice to see where it takes people. Nothing is recorded.</span>
        <button onClick={() => { loads.current = 0; setRun((n) => n + 1) }} className="inline-flex shrink-0 items-center gap-1.5 font-medium text-ink hover:text-accent"><RotateCcw className="h-3.5 w-3.5" />Start again</button>
      </div>
    </div>
  )
}

/** A plain page with the pop-up on it (used on the web, or before the website is known). */
function SimpleFrame({ config, style }: { config: PulseConfig; style: PulseStyle }) {
  const hero = useStore((s) => s.business?.brand?.design?.heroImage)
  const name = useStore((s) => s.business?.name ?? 'Your website')
  // Wait for typing to pause before reloading the preview.
  const [data, setData] = useState({ config, style: { ...style, name } })
  useEffect(() => { const t = setTimeout(() => setData({ config, style: { ...style, name } }), 450); return () => clearTimeout(t) }, [config, style, name])
  // The preview stands for a full desktop page (1100 x 760), shrunk to fit the space it has.
  const box = useRef<HTMLDivElement>(null)
  const [scale, setScale] = useState(0.5)
  useEffect(() => {
    const el = box.current; if (!el) return
    const ro = new ResizeObserver(() => setScale(el.clientWidth / W))
    ro.observe(el); return () => ro.disconnect()
  }, [])
  const html = useMemo(() => {
    const code = widgetCode.replace(/<\/script/gi, '<\\/script')
    const json = JSON.stringify(data).replace(/</g, '\\u003c')
    const bg = hero ? `background:#e9e9e6 url(${hero}) center/cover` : 'background:#f1f1ee'
    return `<!doctype html><html><head><meta charset="utf-8"><style>html,body{margin:0;height:100%;font-family:system-ui,sans-serif}body{${bg}}.bar{height:46px;background:rgba(255,255,255,.92);display:flex;align-items:center;padding:0 18px;font-weight:600;font-size:13px;color:#333;box-shadow:0 1px 3px rgba(0,0,0,.06)}.wash{position:fixed;inset:46px 0 0;background:rgba(255,255,255,${hero ? '.35' : '0'})}</style></head><body><div class="bar">${name.replace(/[<>&]/g, '')}</div><div class="wash"></div><script>window.__vpPreview=${json}</script><script data-preview="1">${code}</script></body></html>`
  }, [data, hero, name])
  return (
    <div ref={box} className="relative w-full overflow-hidden rounded-2xl border border-line bg-subtle" style={{ height: H * scale }}>
      <iframe title="Pop-up preview" srcDoc={html} style={{ width: W, height: H, transform: `scale(${scale})`, transformOrigin: '0 0', border: 0 }} />
    </div>
  )
}

/** The picture on Visitor Pulse's About page: how the pop-up looks on a website. */
export function PulseAboutPreview() {
  const opts: [string, string][] = [['Get a quote', 'Tell us about your job'], ['See our work', 'Homes we’ve built'], ['Book a visit', 'Pick a time'], ['Contact us', 'Talk to our team']]
  return (
    <div className="relative aspect-[4/3] select-none overflow-hidden bg-[#e9e9e6] text-[11px] text-[#222]" aria-label="Example of the pop-up on a website">
      <div className="flex items-center gap-3 bg-white px-5 py-3 shadow-sm">
        <span className="h-5 w-5 rounded-md bg-[#222]" /><span className="font-semibold">Your website</span>
        <span className="ml-auto flex gap-4 text-[#666]"><span>Home</span><span>Services</span><span>Contact</span></span>
      </div>
      <div className="absolute inset-0 top-[44px] bg-black/40" />
      <div className="absolute left-1/2 top-1/2 w-[78%] -translate-x-1/2 -translate-y-[44%] rounded-2xl bg-white px-6 pb-5 pt-6 text-center shadow-pop">
        <span className="mx-auto mb-2 block h-5 w-5 rounded-md bg-[#222]" />
        <p className="text-[19px] font-bold leading-tight tracking-tight">How can we help you today?</p>
        <p className="mt-1 text-[11.5px] text-[#666]">Choose what brings you here and we’ll take you to the right place.</p>
        <div className="mt-4 grid grid-cols-2 gap-2 text-left">
          {opts.map(([t, d]) => (
            <div key={t} className="flex items-center gap-2 rounded-xl border border-[#e3e3e0] p-2.5">
              <span className="h-7 w-7 shrink-0 rounded-lg bg-accent/15" />
              <span className="min-w-0 flex-1"><span className="block text-[11.5px] font-bold">{t}</span><span className="block text-[10px] text-[#777]">{d}</span></span>
              <span className="text-[#999]">›</span>
            </div>
          ))}
        </div>
        <p className="mt-3 text-[10.5px] text-[#555]">Not sure? <span className="font-semibold text-accent underline">Something else →</span></p>
      </div>
      <span className="absolute left-4 top-[58px] rounded-full bg-white px-2.5 py-1 text-[10.5px] font-semibold uppercase tracking-wide text-[#777]">Example</span>
    </div>
  )
}
