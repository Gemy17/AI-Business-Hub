import { useMemo } from 'react'
import { cn } from '@/lib/cn'
import { Sheet } from '@/components/ui/Sheet'
import widgetCode from '../../../widget/support-ai.js?raw'
import { API_URL, useSupport } from './api'

/**
 * Lets the owner try the real website chat bubble inside the hub, with their real settings
 * (history, Save switch, New chat), without publishing their website. The bubble's code ships with the hub.
 */
export function TryChat({ open, onClose }: { open: boolean; onClose: () => void }) {
  const bot = useSupport((s) => s.bot)
  const html = useMemo(() => {
    if (!bot) return ''
    const code = widgetCode.replace(/<\/script/gi, '<\\/script')
    return `<!doctype html><html><head><meta charset="utf-8"><style>html,body{margin:0;height:100%;background:#f4f4f2;font-family:system-ui,sans-serif}p{margin:0;padding:18px 20px;color:#777;font-size:13px}</style></head><body><p>This is your real chat bubble, exactly as customers see it.</p><script data-bot="${bot.public_key}" data-api="${API_URL}" data-user="hub-test" data-preview="1280x800" data-user-name="You (testing in the Hub)">${code}</script><script>setTimeout(function(){window.SupportAI&&window.SupportAI.open()},600)</script></body></html>`
  }, [bot])
  return (
    <Sheet open={open} onClose={onClose} title={`Try ${bot?.bot_name ?? 'your assistant'}`} className="sm:max-w-5xl">
      <p className="pb-3 text-[13px] text-muted">This is the real chat bubble with your current settings, in the spot you picked, so you can test it without publishing your website. Test chats show in your inbox as “You (testing in the Hub)”.</p>
      {open && html && <iframe title="Chat bubble test" srcDoc={html} className="h-[min(64vh,620px)] w-full rounded-2xl border border-line bg-subtle" />}
    </Sheet>
  )
}

export function Bubble({ role, children, who }: { role: string; children: React.ReactNode; who?: string }) {
  const mine = role === 'visitor'
  return (
    <div className={cn('flex flex-col', mine ? 'items-end' : 'items-start')}>
      {who && <span className="mb-1 px-1 text-[11.5px] font-medium text-muted">{who}</span>}
      <div className={cn('max-w-[85%] whitespace-pre-wrap break-words rounded-2xl px-3.5 py-2.5 text-[14.5px] leading-relaxed',
        mine ? 'rounded-br-md bg-ink text-bg' : role === 'team' ? 'rounded-bl-md bg-accent/10 text-ink ring-1 ring-inset ring-accent/25' : 'rounded-bl-md border border-line bg-surface')}>
        {children}
      </div>
    </div>
  )
}
