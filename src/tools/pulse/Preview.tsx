import { useEffect, useMemo, useState } from 'react'
import widgetCode from '../../../widget/visitor-pulse.js?raw'
import { useStore } from '@/lib/store'
import type { PulseConfig, PulseStyle } from './api'

/**
 * The real pop-up, running inside the Hub with the owner's current (even unsaved) settings. It records nothing.
 * The pop-up's code ships with the Hub, so it looks exactly like it will on the website.
 */
export function PulseFrame({ config, style, className }: { config: PulseConfig; style: PulseStyle; className?: string }) {
  const hero = useStore((s) => s.business?.brand?.design?.heroImage)
  const name = useStore((s) => s.business?.name ?? 'Your website')
  // Wait for typing to pause before reloading the preview.
  const [data, setData] = useState({ config, style })
  useEffect(() => { const t = setTimeout(() => setData({ config, style }), 450); return () => clearTimeout(t) }, [config, style])
  const html = useMemo(() => {
    const code = widgetCode.replace(/<\/script/gi, '<\\/script')
    const json = JSON.stringify(data).replace(/</g, '\\u003c')
    const bg = hero ? `background:#e9e9e6 url(${hero}) center/cover` : 'background:#f1f1ee'
    return `<!doctype html><html><head><meta charset="utf-8"><style>html,body{margin:0;height:100%;font-family:system-ui,sans-serif}body{${bg}}.bar{height:46px;background:rgba(255,255,255,.92);display:flex;align-items:center;padding:0 18px;font-weight:600;font-size:13px;color:#333;box-shadow:0 1px 3px rgba(0,0,0,.06)}.wash{position:fixed;inset:46px 0 0;background:rgba(255,255,255,${hero ? '.35' : '0'})}</style></head><body><div class="bar">${name.replace(/[<>&]/g, '')}</div><div class="wash"></div><script>window.__vpPreview=${json}</script><script data-preview="1">${code}</script></body></html>`
  }, [data, hero, name])
  return <iframe title="Pop-up preview" srcDoc={html} className={className ?? 'h-[560px] w-full rounded-2xl border border-line bg-subtle'} />
}

/** The picture on Visitor Pulse's About page: how the pop-up looks on a website. */
export function PulseAboutPreview() {
  return (
    <div className="relative aspect-[4/3] select-none overflow-hidden bg-[#f4f4f2] text-[11px] text-[#222]" aria-label="Example of the pop-up on a website">
      <div className="flex items-center gap-3 bg-white px-5 py-3 shadow-sm">
        <span className="h-5 w-5 rounded-md bg-[#222]" /><span className="font-semibold">Your website</span>
        <span className="ml-auto flex gap-4 text-[#666]"><span>Home</span><span>Services</span><span>Contact</span></span>
      </div>
      <div className="grid grid-cols-3 gap-3 p-5">{[0, 1, 2, 3, 4, 5].map((i) => <div key={i} className="h-16 rounded-xl bg-white shadow-sm" />)}</div>
      <div className="absolute bottom-5 left-5 w-[230px] overflow-hidden rounded-2xl bg-white shadow-pop">
        <div className="bg-accent px-3.5 py-3 text-[13px] font-bold text-accent-ink">Hi there, I’m here to help.</div>
        <div className="space-y-1.5 p-3.5">
          <p className="mb-2 text-[12px] font-semibold">What are you looking for today?</p>
          {['Get a quote', 'See our work', 'Contact us'].map((t) => <div key={t} className="rounded-lg bg-[#f2f2ef] px-2.5 py-2 font-semibold">{t}</div>)}
          <div className="rounded-lg border border-[#ddd] px-2.5 py-2 font-semibold">Other</div>
        </div>
      </div>
      <div className="absolute right-5 top-[70px] w-[170px] rounded-2xl bg-white p-3.5 shadow-pop">
        <p className="text-[10px] font-semibold uppercase tracking-wide text-[#999]">Why people visit</p>
        {[['Get a quote', 58], ['See our work', 27], ['Contact us', 15]].map(([t, n]) => (
          <div key={t} className="mt-2"><div className="flex justify-between"><span>{t}</span><span className="text-[#777]">{n}%</span></div><div className="mt-1 h-1.5 rounded-full bg-[#eee]"><div className="h-1.5 rounded-full bg-accent" style={{ width: `${n}%` }} /></div></div>
        ))}
      </div>
      <span className="absolute left-4 top-[58px] rounded-full bg-white px-2.5 py-1 text-[10.5px] font-semibold uppercase tracking-wide text-[#777]">Example</span>
    </div>
  )
}
