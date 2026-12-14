import { useState } from 'react'
import { useStore } from '@/lib/store'
import { cn } from '@/lib/cn'

/*
 * Where to paste a tool's one line, for every common way websites are built.
 * The business's own builder (when its web address shows it) comes first.
 */
const GUIDES: { id: string; name: string; host?: RegExp; how: string }[] = [
  { id: 'ai', name: 'Lovable, Bolt, Base44, Replit or another AI builder', host: /(lovable\.app|lovableproject\.com|bolt\.host|base44\.app|replit\.app|repl\.co)$/i, how: 'Ask the builder’s chat: “Add this script tag to index.html, just before </body>, exactly as written”, paste the line, then publish again.' },
  { id: 'code', name: 'Your own web app (React, Vite, Next.js, plain HTML)', how: 'Paste it into index.html (or your main layout) just before </body>, then deploy.' },
  { id: 'wordpress', name: 'WordPress', host: /wordpress\.com$/i, how: 'Install the free “WPCode” plugin: Code Snippets → Add Snippet → paste it → set it to the footer. (WordPress.com needs the Business plan for plugins.)' },
  { id: 'wix', name: 'Wix', host: /(wixsite\.com|wix\.com)$/i, how: 'Settings → Custom code → Add Custom Code → paste it → All pages → Body - end. (Needs a paid Wix plan with a connected domain.)' },
  { id: 'squarespace', name: 'Squarespace', host: /squarespace\.com$/i, how: 'Settings → Developer tools → Code injection → paste it into Footer → Save. (Needs a Core plan or higher.)' },
  { id: 'shopify', name: 'Shopify', host: /myshopify\.com$/i, how: 'Online Store → Themes → … → Edit code → theme.liquid → paste just before </body> → Save.' },
  { id: 'webflow', name: 'Webflow', host: /webflow\.io$/i, how: 'Site settings → Custom code → Footer code → paste it → Save, then Publish.' },
  { id: 'framer', name: 'Framer', host: /(framer\.app|framer\.website)$/i, how: 'Site Settings → General → Custom Code → End of <body> tag → paste it, then Publish.' },
  { id: 'godaddy', name: 'GoDaddy, Weebly, Square Online, Carrd', host: /(godaddysites\.com|weebly\.com|square\.site|carrd\.co)$/i, how: 'Add an “HTML” or “Embed code” section to your pages and paste it in. Carrd needs Pro for embeds.' },
  { id: 'bubble', name: 'Bubble', host: /bubbleapps\.io$/i, how: 'Settings → SEO / metatags → “Script/meta tags in body” → paste it, then deploy.' },
  { id: 'google', name: 'Google Sites', host: /sites\.google\.com$/i, how: 'Google Sites doesn’t allow scripts that run on every page, so this can’t be added there. A different website builder is needed.' },
]

export function WhereToPaste({ extra }: { extra?: string }) {
  const site = useStore((s) => s.business?.website?.url)
  const [all, setAll] = useState(false)
  let host = ''
  try { host = site ? new URL(site).hostname : '' } catch { /* no site */ }
  const mine = GUIDES.find((g) => g.host && host && g.host.test(host))
  const list = mine ? [mine, ...GUIDES.filter((g) => g !== mine)] : GUIDES
  const shown = all ? list : list.slice(0, mine ? 3 : 4)
  return (
    <div>
      <div className="grid grid-cols-2 gap-3 text-[13.5px]">
        {shown.map((g) => (
          <div key={g.id} className={cn('rounded-xl border p-3.5', g === mine ? 'border-accent' : 'border-line')}>
            <p className="font-semibold">{g.name}{g === mine && <span className="ml-1.5 text-[12px] font-medium text-accent">Your site</span>}</p>
            <p className="mt-1 text-muted">{g.how}{g.id === 'code' && extra ? ` ${extra}` : ''}</p>
          </div>
        ))}
      </div>
      {!all && <button onClick={() => setAll(true)} className="mt-2 text-[13px] font-medium text-accent hover:underline">Show more website builders</button>}
    </div>
  )
}
