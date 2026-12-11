import { useState } from 'react'
import { Check, Copy } from 'lucide-react'
import { Button } from '@/components/ui/Button'
import { Input } from '@/components/ui/Input'
import { toast } from '@/components/ui/Toast'
import { api, embedCode, hostOf, useTa, useTutorials, type Site } from './api'

/** The one line to paste into the website, and how to tell it who's signed in. */
export function InstallPage() {
  const site = useTa((s) => s.site)!
  const { list } = useTutorials()
  const [copied, setCopied] = useState('')
  const [url, setUrl] = useState(site.site_url)
  const code = embedCode(site.public_key)
  const types = [...new Set((list ?? []).map((t) => t.user_type).filter(Boolean))]
  const identify = `window.TutorialAI.identify({ id: user.id, type: user.type })`
  const copy = async (text: string, what: string) => { await navigator.clipboard.writeText(text); setCopied(what); toast.success('Copied'); setTimeout(() => setCopied(''), 2000) }
  const saveUrl = async () => { try { const r = await api<{ site: Site }>('owner.update', { patch: { site_url: url.trim() } }); useTa.getState().set({ site: r.site }); toast.success('Saved') } catch (e) { toast.error((e as Error).message) } }
  return (
    <div className="grid grid-cols-[minmax(0,1fr)_340px] items-start gap-5">
      <div className="space-y-5">
        <section className="card p-6">
          <h3 className="text-[17px] font-semibold tracking-tightish">Put it on your website</h3>
          <p className="mt-1 text-[14.5px] text-muted">Paste this one line into your site, just before <code className="rounded bg-subtle px-1 py-0.5 text-[13px]">&lt;/body&gt;</code>. It’s the same for every tutorial: turning one on or off, or editing it here, updates your site by itself.</p>
          <Code text={code} copied={copied === 'line'} onCopy={() => copy(code, 'line')} />
          <div className="mt-5 grid grid-cols-2 gap-3 text-[13.5px]">
            {[
              ['Your own web app (React, Vite, plain HTML)', 'Paste it into index.html before </body>. If you also use Support AI, put the two lines next to each other.'],
              ['WordPress', 'Use a plugin like “WPCode”: Code Snippets → Add Snippet → paste it → set it to the footer.'],
              ['Wix / Squarespace', 'Settings → Custom code (Wix) or Code Injection (Squarespace) → paste into the footer.'],
              ['Shopify', 'Online Store → Themes → Edit code → theme.liquid → paste before </body>.'],
            ].map(([t, d]) => <div key={t} className="rounded-xl border border-line p-3.5"><p className="font-semibold">{t}</p><p className="mt-1 text-muted">{d}</p></div>)}
          </div>
        </section>

        <section className="card p-6">
          <h3 className="text-[17px] font-semibold tracking-tightish">Who sees which tutorial</h3>
          <p className="mt-1 text-[14.5px] text-muted">It works straight away: each tutorial starts when someone lands on its start page (for example a Junior’s home page), and it remembers who has finished or skipped it on that device.</p>
          <p className="mt-3 text-[14.5px] text-muted"><span className="font-medium text-ink">Better, if your site has logins:</span> after someone signs in, run this line in your app. Then each person only ever sees their tutorial once, on any device{types.length ? `, and the type picks the right one (${types.map((t) => `“${t}”`).join(', ')})` : ''}.</p>
          <Code text={identify} copied={copied === 'id'} onCopy={() => copy(identify, 'id')} />
          <p className="mt-3 text-[13.5px] text-muted">To let people watch it again, add a “Show me around” button that runs <code className="rounded bg-subtle px-1 py-0.5 text-[12.5px]">window.TutorialAI.start()</code>, or link to any page with <code className="rounded bg-subtle px-1 py-0.5 text-[12.5px]">?tutorial=start</code> on the end.</p>
        </section>
      </div>
      <section className="card sticky top-4 p-6">
        <h3 className="text-[17px] font-semibold tracking-tightish">Your website</h3>
        <p className="mt-1 text-[13.5px] text-muted">Used for previews and for reading your pages.</p>
        <Input className="mt-3" value={url} onChange={(e) => setUrl(e.target.value)} placeholder="mywebsite.com.au" />
        <Button full className="mt-3" disabled={url.trim() === site.site_url || !url.trim()} onClick={saveUrl}>Save</Button>
        {site.site_url && <p className="mt-3 text-[12.5px] text-muted">Tutorials only show on {hostOf(site.site_url)} once the line is pasted in and the site is published.</p>}
        <p className="mt-4 border-t border-line pt-4 text-[12.5px] text-muted">Tutorial AI never uses AI credits: building and showing tutorials is all done by its own built-in writer.</p>
      </section>
    </div>
  )
}

function Code({ text, copied, onCopy }: { text: string; copied: boolean; onCopy: () => void }) {
  return (
    <div className="relative mt-4 overflow-hidden rounded-xl bg-ink text-bg">
      <pre className="overflow-x-auto whitespace-pre-wrap break-all p-4 pr-28 font-mono text-[13px] leading-relaxed">{text}</pre>
      <div className="absolute right-3 top-3"><Button size="sm" variant="accent" onClick={onCopy}>{copied ? <Check className="h-4 w-4" /> : <Copy className="h-4 w-4" />}{copied ? 'Copied' : 'Copy'}</Button></div>
    </div>
  )
}
